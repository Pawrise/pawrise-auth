import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AccountData } from '../../../infra/core-api/account-data';
import { PrismaService } from '../../../infra/prisma.service';

/**
 * S25 Détruire le compte (US-35, US-36, D17). D'abord les données gardées par l'API-CORE (chiens, photos,
 * colliers…), puis le compte et, en cascade, ses sessions, consentements, identités Apple / Google et liens
 * en attente. Si la purge échoue (409 `CHIEF_TRANSFER_REQUIRED`, 503), le compte n'est pas touché : jamais de
 * données orphelines. Si la suppression du compte échoue après la purge, réessayer suffit (purge idempotente).
 */
@Injectable()
export class DeleteAccountHandler {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accountData: AccountData,
  ) {}

  async delete(userId: string, requestId?: string): Promise<void> {
    await this.accountData.purge(userId, requestId);
    try {
      await this.prisma.userAccount.delete({ where: { id: userId } });
    } catch (e) {
      // Deux demandes simultanées : l'autre a déjà supprimé le compte, le résultat est le même.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') return;
      throw e;
    }
  }
}
