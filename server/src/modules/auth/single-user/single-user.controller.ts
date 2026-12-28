import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { InteractiveOnly } from '../../../common/decorators/api-key-policy.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { AuthClientDto } from '../dto/auth-client.dto';
import { SingleUserService } from './single-user.service';

@Controller('auth/single-user')
@InteractiveOnly()
export class SingleUserController {
  constructor(private readonly singleUser: SingleUserService) {}

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('session')
  @HttpCode(HttpStatus.OK)
  openSession(@Body() dto: AuthClientDto, @Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    return this.singleUser.openSession(dto, req, reply);
  }
}
