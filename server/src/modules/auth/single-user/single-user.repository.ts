import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { APP_SETTING_KEYS } from '../../../common/constants/app-settings.constants';
import { DB } from '../../../db/db.module';
import * as schema from '../../../db/schema';
import { SINGLE_USER_NAME, SINGLE_USER_SETTING_KEY, SINGLE_USER_USERNAME } from './single-user.constants';

type Db = NodePgDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface OwnerRecord {
  userId: number;
  passwordRequired: boolean;
}

const OWNER_LOCK_KEY = 'sahife:single-user-owner';

@Injectable()
export class SingleUserRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Runs in one transaction that a second server starting on the same database has to wait for. */
  withOwnerLock<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${OWNER_LOCK_KEY})::bigint)`);
      return work(tx);
    });
  }

  async findRecord(tx: Tx): Promise<OwnerRecord | null> {
    const setting = await tx.query.appSettings.findFirst({ where: eq(schema.appSettings.key, SINGLE_USER_SETTING_KEY) });
    return setting ? (JSON.parse(setting.value) as OwnerRecord) : null;
  }

  countUsers(tx: Tx): Promise<number> {
    return tx.$count(schema.users);
  }

  findUser(tx: Tx, userId: number) {
    return tx.query.users.findFirst({ where: eq(schema.users.id, userId) });
  }

  async createOwner(tx: Tx, passwordHash: string, passwordRequired: boolean): Promise<number> {
    const [owner] = await tx
      .insert(schema.users)
      .values({ username: SINGLE_USER_USERNAME, name: SINGLE_USER_NAME, passwordHash, isSuperuser: true })
      .returning({ id: schema.users.id });
    await tx
      .insert(schema.appSettings)
      .values({ key: APP_SETTING_KEYS.INITIAL_SETUP_COMPLETED_AT, value: new Date().toISOString() })
      .onConflictDoNothing({ target: schema.appSettings.key });
    const record: OwnerRecord = { userId: owner.id, passwordRequired };
    await tx.insert(schema.appSettings).values({ key: SINGLE_USER_SETTING_KEY, value: JSON.stringify(record) });
    return owner.id;
  }

  async replacePasswordAndSignOut(tx: Tx, userId: number, passwordHash: string, passwordRequired: boolean): Promise<void> {
    await tx
      .update(schema.users)
      .set({
        passwordHash,
        isDefaultPassword: false,
        tokenVersion: sql`${schema.users.tokenVersion} + 1`,
        failedLoginAttempts: 0,
        lockedUntil: null,
      })
      .where(eq(schema.users.id, userId));
    await tx
      .update(schema.refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(schema.refreshTokens.userId, userId), isNull(schema.refreshTokens.revokedAt)));
    const record: OwnerRecord = { userId, passwordRequired };
    await tx
      .update(schema.appSettings)
      .set({ value: JSON.stringify(record) })
      .where(eq(schema.appSettings.key, SINGLE_USER_SETTING_KEY));
  }
}
