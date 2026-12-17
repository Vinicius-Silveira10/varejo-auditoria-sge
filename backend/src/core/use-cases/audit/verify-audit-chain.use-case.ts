import { HashService } from '../../../infrastructure/security/hash.service';

export interface AuditRecord {
  id?: number;
  hash?: string;
  previousHash?: string | null;
  [key: string]: any;
}

export interface AuditVerificationResult {
  tabela: string;
  totalRegistros: number;
  integridadeOk: boolean;
  falhas: AuditFailure[];
}

export interface AuditFailure {
  registroId: number;
  hashArmazenado: string;
  hashRecalculado: string;
  previousHashArmazenado: string | null;
  previousHashEsperado: string | null;
}

export interface IPaginatedRepository {
  findPaginatedOrdered(skip: number, take: number): Promise<AuditRecord[]>;
  countAll(): Promise<number>;
  findCursorOrdered?(afterId: number, take: number): Promise<AuditRecord[]>;
}

export class VerifyAuditChainUseCase {
  constructor(private readonly hashService: HashService) {}

  private verifyChunk(
    records: AuditRecord[],
    lastHash: string | null,
    falhas: AuditFailure[],
  ): string | null {
    for (let i = 0; i < records.length; i++) {
      const record = records[i];

      const expectedPreviousHash =
        i === 0 ? lastHash : (records[i - 1].hash ?? null);

      // Extrai os campos de dados (sem id, hash, previousHash, criadoEm, atualizadoEm)
      const { id, hash, previousHash, criadoEm, atualizadoEm, ...payload } =
        record;
      void criadoEm;
      void atualizadoEm;

      // Guarda defensiva T-027: omite pedidoId quando null/undefined para compatibilidade SHA-256
      if (payload.pedidoId === null || payload.pedidoId === undefined) {
        delete payload.pedidoId;
      }

      const recalculatedHash = this.hashService.generateHash(
        payload,
        expectedPreviousHash,
      );

      const hashMatch = recalculatedHash === hash;
      const previousHashMatch = (previousHash ?? null) === expectedPreviousHash;

      if (!hashMatch || !previousHashMatch) {
        falhas.push({
          registroId: id ?? -1,
          hashArmazenado: hash ?? 'AUSENTE',
          hashRecalculado: recalculatedHash,
          previousHashArmazenado: previousHash ?? null,
          previousHashEsperado: expectedPreviousHash,
        });
      }
    }

    return records.length > 0
      ? (records[records.length - 1].hash ?? null)
      : lastHash;
  }

  async verify(
    tabela: string,
    repository: IPaginatedRepository,
  ): Promise<AuditVerificationResult> {
    const falhas: AuditFailure[] = [];
    const chunkSize = 1000;
    let lastHash: string | null = null;
    let totalRegistros = 0;

    if (typeof repository.findCursorOrdered === 'function') {
      let lastId = 0;
      while (true) {
        const records = await repository.findCursorOrdered(lastId, chunkSize);
        if (records.length === 0) break;

        totalRegistros += records.length;
        lastHash = this.verifyChunk(records, lastHash, falhas);

        const nextLastId = records[records.length - 1].id;
        if (nextLastId === undefined || records.length < chunkSize) break;
        lastId = nextLastId;
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    } else {
      totalRegistros = await repository.countAll();
      for (let skip = 0; skip < totalRegistros; skip += chunkSize) {
        const records = await repository.findPaginatedOrdered(skip, chunkSize);
        lastHash = this.verifyChunk(records, lastHash, falhas);
        if (skip + chunkSize < totalRegistros) {
          await new Promise<void>((resolve) => setImmediate(resolve));
        }
      }
    }

    return {
      tabela,
      totalRegistros,
      integridadeOk: falhas.length === 0,
      falhas,
    };
  }
}
