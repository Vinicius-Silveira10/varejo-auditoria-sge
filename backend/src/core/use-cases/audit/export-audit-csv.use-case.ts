import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';
import { ILogCustoRepository } from '../../interfaces/repositories/i-log-custo.repository';
import * as crypto from 'crypto';

const CSV_HEADER =
  'TipoLog,Data,TargetId,Quantidade,CustoMedio,UsuarioAnonimizado,Hash,HashAnterior';
const SALT_LGPD = 'SGE_SALT_LGPD_2026';

export class ExportAuditCsvUseCase {
  constructor(
    private readonly movementRepo: IMovementRepository,
    private readonly logCustoRepo: ILogCustoRepository,
  ) {}

  async *generateCsvChunks(chunkSize = 1000): AsyncGenerator<string> {
    yield CSV_HEADER;

    const safeChunkSize = Math.min(Math.max(1, chunkSize), 1000);

    // 1. Stream de movimentações por cursor (com fallback para mocks legados)
    if (typeof this.movementRepo.findCursorOrdered === 'function') {
      let lastId = 0;
      while (true) {
        const movements = await this.movementRepo.findCursorOrdered(
          lastId,
          safeChunkSize,
        );
        if (movements.length === 0) break;

        const lines: string[] = [];
        for (const m of movements) {
          const userEmail = (m as { usuario?: { email?: string } }).usuario
            ?.email;
          const userRaw = userEmail || `USER_ID_${m.usuarioId}`;
          const userHash = crypto
            .createHash('sha256')
            .update(userRaw + SALT_LGPD)
            .digest('hex')
            .substring(0, 16);

          lines.push(
            [
              `MOVIMENTACAO_${m.tipo}`,
              m.criadoEm.toISOString(),
              `Lote ${m.loteId}`,
              m.quantidade,
              'n/a',
              userHash,
              m.hash,
              m.previousHash || '',
            ].join(','),
          );
        }

        yield '\n' + lines.join('\n');
        lastId = movements[movements.length - 1].id;
        if (movements.length < safeChunkSize) break;
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    } else {
      const movements = await this.movementRepo.findAllOrdered();
      if (movements.length > 0) {
        const lines: string[] = [];
        for (const m of movements) {
          const userEmail = (m as { usuario?: { email?: string } }).usuario
            ?.email;
          const userRaw = userEmail || `USER_ID_${m.usuarioId}`;
          const userHash = crypto
            .createHash('sha256')
            .update(userRaw + SALT_LGPD)
            .digest('hex')
            .substring(0, 16);

          lines.push(
            [
              `MOVIMENTACAO_${m.tipo}`,
              m.criadoEm.toISOString(),
              `Lote ${m.loteId}`,
              m.quantidade,
              'n/a',
              userHash,
              m.hash,
              m.previousHash || '',
            ].join(','),
          );
        }
        yield '\n' + lines.join('\n');
      }
    }

    // 2. Stream de logs de custos por cursor (com fallback para mocks legados)
    if (typeof this.logCustoRepo.findCursorOrdered === 'function') {
      let lastId = 0;
      while (true) {
        const costLogs = await this.logCustoRepo.findCursorOrdered(
          lastId,
          safeChunkSize,
        );
        if (costLogs.length === 0) break;

        const lines: string[] = [];
        for (const c of costLogs) {
          const createdTime = c.criadoEm
            ? c.criadoEm.toISOString()
            : new Date().toISOString();
          lines.push(
            [
              'CUSTO_UPDATE',
              createdTime,
              `Produto ${c.produtoId}`,
              c.quantidadeNova,
              c.custoNovo,
              'SISTEMA',
              c.hash,
              c.previousHash || '',
            ].join(','),
          );
        }

        yield '\n' + lines.join('\n');
        const nextLastId = costLogs[costLogs.length - 1].id;
        if (nextLastId === undefined || costLogs.length < safeChunkSize) break;
        lastId = nextLastId;
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    } else {
      const costLogs = await this.logCustoRepo.findAllOrdered();
      if (costLogs.length > 0) {
        const lines: string[] = [];
        for (const c of costLogs) {
          const createdTime = c.criadoEm
            ? c.criadoEm.toISOString()
            : new Date().toISOString();
          lines.push(
            [
              'CUSTO_UPDATE',
              createdTime,
              `Produto ${c.produtoId}`,
              c.quantidadeNova,
              c.custoNovo,
              'SISTEMA',
              c.hash,
              c.previousHash || '',
            ].join(','),
          );
        }
        yield '\n' + lines.join('\n');
      }
    }
  }

  async execute(): Promise<string> {
    let csv = '';
    for await (const chunk of this.generateCsvChunks()) {
      csv += chunk;
    }
    return csv;
  }
}
