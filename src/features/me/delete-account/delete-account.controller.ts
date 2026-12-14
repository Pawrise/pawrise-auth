import { Controller, Delete, HttpCode, Req, UseGuards } from '@nestjs/common';
import type { UserAccount } from '@prisma/client';
import type { Request } from 'express';
import { AuthGuard, CurrentUser } from '../../shared/auth.guard';
import { DeleteAccountHandler } from './delete-account.handler';

/**
 * S25 Détruire le compte (US-35, US-36). 204 ; 409 `CHIEF_TRANSFER_REQUIRED` si je suis chef d'un chien
 * partagé (rien n'est supprimé) ; 503 `ACCOUNT_DELETION_UNAVAILABLE` si l'API-CORE ne peut pas effacer
 * mes données (rien n'est supprimé, réessayer plus tard).
 */
@Controller('me')
@UseGuards(AuthGuard)
export class DeleteAccountController {
  constructor(private readonly handler: DeleteAccountHandler) {}

  @Delete()
  @HttpCode(204)
  async delete(@CurrentUser() user: UserAccount, @Req() req: Request): Promise<void> {
    await this.handler.delete(user.id, req.requestId);
  }
}
