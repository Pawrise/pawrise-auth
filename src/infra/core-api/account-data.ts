import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENV, type Env } from '../../config/env';
import { Errors } from '../../domain/errors';

/**
 * Données d'un compte gardées hors de ce service (chiens, photos, colliers… dans l'APP-DB de l'API-CORE).
 * Effacées avant le compte lui-même (D17) : en cas d'échec, le compte reste et l'utilisateur peut réessayer,
 * plutôt que de laisser des données qu'aucun compte ne permettrait plus jamais de supprimer.
 */
export abstract class AccountData {
  /**
   * Efface tout, ou lève : 409 `CHIEF_TRANSFER_REQUIRED` (rien n'est effacé),
   * 503 `ACCOUNT_DELETION_UNAVAILABLE` (API-CORE injoignable, en erreur ou mal configurée).
   */
  abstract purge(userId: string, requestId?: string): Promise<void>;
}

const TIMEOUT_MS = 10_000;

/** `DELETE {API_CORE_INTERNAL_URL}/owners/{userId}`, jeton de service en `Authorization: Bearer`. */
@Injectable()
export class HttpAccountData extends AccountData {
  private readonly logger = new Logger(HttpAccountData.name);

  constructor(@Inject(ENV) private readonly env: Env) {
    super();
  }

  async purge(userId: string, requestId?: string): Promise<void> {
    const token = this.env.ACCOUNT_PURGE_TOKEN;
    if (!token) {
      this.logger.error('ACCOUNT_PURGE_TOKEN absent : suppression de compte impossible (données API-CORE).');
      throw Errors.accountDeletionUnavailable();
    }
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    if (requestId) headers['X-Request-Id'] = requestId;

    let res: Response;
    try {
      res = await fetch(`${this.env.API_CORE_INTERNAL_URL}/owners/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.warn(`Purge API-CORE impossible [${requestId ?? '-'}] : ${(error as Error).name}`);
      throw Errors.accountDeletionUnavailable();
    }

    if (res.status === 204) return;
    const problem = await readProblem(res);
    if (res.status === 409 && problem?.code === 'CHIEF_TRANSFER_REQUIRED') {
      throw Errors.chiefTransferRequired(typeof problem.detail === 'string' ? problem.detail : undefined);
    }
    // 401 = jetons différents des deux côtés ; tout le reste : panne de l'API-CORE. Jamais le jeton au journal.
    const code = typeof problem?.code === 'string' ? ` ${problem.code}` : '';
    this.logger.warn(`Purge API-CORE refusée [${requestId ?? '-'}] : HTTP ${res.status}${code}`);
    throw Errors.accountDeletionUnavailable();
  }
}

async function readProblem(res: Response): Promise<{ code?: unknown; detail?: unknown } | undefined> {
  try {
    const body: unknown = await res.json();
    return body && typeof body === 'object' ? (body as { code?: unknown; detail?: unknown }) : undefined;
  } catch {
    return undefined;
  }
}
