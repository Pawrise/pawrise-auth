import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { ENV, type Env } from '../../../config/env';
import { UnauthorizedError } from '../../../domain/errors';

/**
 * Annuaire (service à service, API-CORE uniquement) : `Authorization: Bearer <USER_DIRECTORY_TOKEN>`.
 * Fermé si le jeton n'est pas configuré. Le jeton n'est jamais journalisé.
 */
@Injectable()
export class UserDirectoryTokenGuard implements CanActivate {
  private readonly expected?: Buffer;

  constructor(@Inject(ENV) env: Env) {
    this.expected = env.USER_DIRECTORY_TOKEN ? digest(env.USER_DIRECTORY_TOKEN) : undefined;
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const presented = /^Bearer (\S+)$/i.exec(req.header('authorization') ?? '')?.[1];
    if (!this.expected || !presented || !timingSafeEqual(digest(presented), this.expected)) {
      throw new UnauthorizedError();
    }
    return true;
  }
}

const digest = (value: string) => createHash('sha256').update(value).digest();
