import { ForbiddenException, Inject, Injectable, Logger, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { compare, hash } from 'bcryptjs';
import { randomBytes } from 'crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { AuthenticationMethod, type AuthClientOptions } from '@bookorbit/types';

import { authConfig } from '../../../config/config';
import { AuthService } from '../auth.service';
import { isDirectLocalRequest } from './local-request';
import { SINGLE_USER_USERNAME } from './single-user.constants';
import { SingleUserRepository } from './single-user.repository';

const BCRYPT_ROUNDS = 12;

/**
 * One owner and no account form. The owner is an ordinary administrator account that signs in through the
 * ordinary login, so every existing permission, session and lockout rule keeps applying, and turning
 * SINGLE_USER off leaves a normal account behind.
 */
@Injectable()
export class SingleUserService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SingleUserService.name);
  private ownerId: number | null = null;

  constructor(
    private readonly authService: AuthService,
    private readonly repository: SingleUserRepository,
    @Inject(authConfig.KEY) private readonly auth: ConfigType<typeof authConfig>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.auth.singleUser) return;
    const passwordRequired = Boolean(this.auth.singleUserPassword);

    this.ownerId = await this.repository.withOwnerLock(async (tx) => {
      const record = await this.repository.findRecord(tx);
      if (!record) {
        if ((await this.repository.countUsers(tx)) > 0) {
          throw new Error(
            'SINGLE_USER only works on an install that has no accounts yet. This one already has accounts, and they were left as they are. Set SINGLE_USER=false to start it as before.',
          );
        }
        const ownerId = await this.repository.createOwner(tx, await this.newPasswordHash(), passwordRequired);
        this.logger.log(`[auth.single_user] [end] userId=${ownerId} passwordRequired=${passwordRequired} - owner created`);
        return ownerId;
      }

      const owner = await this.repository.findUser(tx, record.userId);
      if (!owner?.active || !owner.isSuperuser || owner.username !== SINGLE_USER_USERNAME) {
        throw new Error(
          `SINGLE_USER cannot start: its owner account "${SINGLE_USER_USERNAME}" was removed, renamed, deactivated or is no longer an administrator. Set SINGLE_USER=false to sign in with another account.`,
        );
      }
      if (record.passwordRequired !== passwordRequired || !(await this.isCurrentPassword(owner.passwordHash))) {
        await this.repository.replacePasswordAndSignOut(tx, owner.id, await this.newPasswordHash(), passwordRequired);
        this.logger.log(
          `[auth.single_user] [end] userId=${owner.id} passwordRequired=${passwordRequired} - password setting changed, every device signed out`,
        );
      }
      return owner.id;
    });
  }

  async openSession(options: AuthClientOptions, req: FastifyRequest, reply: FastifyReply) {
    if (!this.auth.singleUser || this.ownerId === null) throw new NotFoundException();
    if (this.auth.singleUserPassword) throw new ForbiddenException('A password is required');
    if (!isDirectLocalRequest(req)) {
      this.logger.warn('[auth.single_user_session] [fail] reason="not a direct local request" - session refused');
      throw new ForbiddenException('Without a password, only a browser on this computer can open the app');
    }
    return this.authService.issueTokensForUser(this.ownerId, reply, AuthenticationMethod.Password, options);
  }

  private async isCurrentPassword(passwordHash: string): Promise<boolean> {
    return !this.auth.singleUserPassword || compare(this.auth.singleUserPassword, passwordHash);
  }

  /** Without a password nobody may guess one either, so the account gets a random one that is never shown. */
  private newPasswordHash(): Promise<string> {
    return hash(this.auth.singleUserPassword ?? randomBytes(32).toString('hex'), BCRYPT_ROUNDS);
  }
}
