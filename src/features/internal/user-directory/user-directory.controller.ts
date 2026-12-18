import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ArrayMaxSize, IsArray, IsEmail, IsUUID } from 'class-validator';
import { normalizeEmail } from '../../../domain/identity';
import { PrismaService } from '../../../infra/prisma.service';
import { UserDirectoryTokenGuard } from './user-directory-token.guard';

export class UserLookupDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  ids: string[] = [];

  @IsArray()
  @ArrayMaxSize(100)
  @IsEmail({}, { each: true })
  emails: string[] = [];
}

export interface DirectoryUserDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

/**
 * Annuaire pour l'API-CORE (hors contrat app) : noms et e-mails des co-propriétaires d'un chien, compte
 * destinataire d'une invitation. L'API-CORE ne garde que l'identifiant des comptes (E8).
 * Route interne : jamais routée depuis l'extérieur.
 */
@Controller('internal/users')
@UseGuards(UserDirectoryTokenGuard)
@SkipThrottle()
export class UserDirectoryController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('lookup')
  @HttpCode(200)
  async lookup(@Body() body: UserLookupDto): Promise<{ items: DirectoryUserDto[] }> {
    if (body.ids.length === 0 && body.emails.length === 0) return { items: [] };
    const users = await this.prisma.userAccount.findMany({
      where: {
        OR: [
          { id: { in: body.ids.map((id) => id.toLowerCase()) } },
          { email: { in: body.emails.map(normalizeEmail), mode: 'insensitive' } },
        ],
      },
      select: { id: true, firstName: true, lastName: true, email: true },
    });
    return { items: users };
  }
}
