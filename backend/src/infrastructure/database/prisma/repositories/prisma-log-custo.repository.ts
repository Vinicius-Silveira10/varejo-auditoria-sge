import { Injectable } from '@nestjs/common';
import type { LogCusto as PrismaLogCusto } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import {
  ILogCustoRepository,
  LogCusto,
} from '../../../../core/interfaces/repositories/i-log-custo.repository';
import { HashService } from '../../../security/hash.service';
import { roundKg, toKgDecimal, toKgNumber } from '../utils/kg-decimal.util';

const CHAIN_KEY = 'LogCusto';

@Injectable()
export class PrismaLogCustoRepository implements ILogCustoRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hashService: HashService,
  ) {}

  private mapToDomain(raw: PrismaLogCusto): LogCusto {
    return {
      ...raw,
      quantidadeAnterior: toKgNumber(raw.quantidadeAnterior),
      quantidadeNova: toKgNumber(raw.quantidadeNova),
      motivo: raw.motivo ?? undefined,
    };
  }

  async create(
    log: Omit<LogCusto, 'id' | 'criadoEm' | 'hash' | 'previousHash'>,
    existingTx?: any,
  ): Promise<LogCusto> {
    const execute = async (tx: any) => {
      // Gênese sem P2002: garante linha do ChainPointer antes do SELECT ... FOR UPDATE
      if (typeof tx.$executeRawUnsafe === 'function') {
        await tx.$executeRawUnsafe(
          `INSERT INTO "ChainPointer" ("tabela", "lastHash", "updatedAt") VALUES ($1, NULL, NOW()) ON CONFLICT ("tabela") DO NOTHING`,
          CHAIN_KEY,
        );
      }

      const rows = (await tx.$queryRawUnsafe(
        `SELECT "lastHash" FROM "ChainPointer" WHERE tabela = $1 FOR UPDATE`,
        CHAIN_KEY,
      )) as { lastHash: string | null }[];

      const previousHash = rows && rows.length > 0 ? rows[0].lastHash : null;

      const normalizedLog = {
        ...log,
        quantidadeAnterior: roundKg(log.quantidadeAnterior),
        quantidadeNova: roundKg(log.quantidadeNova),
      };

      const hash = this.hashService.generateHash(normalizedLog, previousHash);

      if (rows && rows.length > 0) {
        await (tx as any).chainPointer.update({
          where: { tabela: CHAIN_KEY },
          data: { lastHash: hash },
        });
      } else {
        await (tx as any).chainPointer.upsert({
          where: { tabela: CHAIN_KEY },
          update: { lastHash: hash },
          create: { tabela: CHAIN_KEY, lastHash: hash },
        });
      }

      const created = await (tx as any).logCusto.create({
        data: {
          produtoId: log.produtoId,
          custoAnterior: log.custoAnterior,
          custoNovo: log.custoNovo,
          quantidadeAnterior: toKgDecimal(normalizedLog.quantidadeAnterior),
          quantidadeNova: toKgDecimal(normalizedLog.quantidadeNova),
          motivo: log.motivo,
          hash,
          previousHash,
        },
      });

      return this.mapToDomain(created);
    };

    if (existingTx) return execute(existingTx);
    if (typeof this.prisma.$transaction !== 'function')
      return execute(this.prisma);
    return this.prisma.$transaction(execute);
  }

  async findByProdutoId(produtoId: number): Promise<LogCusto[]> {
    const logs = await this.prisma.logCusto.findMany({
      where: { produtoId },
      orderBy: { criadoEm: 'desc' },
      take: 100,
    });

    return logs.map((log) => this.mapToDomain(log));
  }

  async findAllOrdered(): Promise<LogCusto[]> {
    const logs = await this.prisma.logCusto.findMany({
      orderBy: { id: 'asc' },
      take: 1000,
    });

    return logs.map((log) => this.mapToDomain(log));
  }

  async findPaginatedOrdered(skip: number, take: number): Promise<LogCusto[]> {
    const logs = await this.prisma.logCusto.findMany({
      skip,
      take: Math.min(Math.max(1, take), 1000),
      orderBy: { id: 'asc' },
    });

    return logs.map((log) => this.mapToDomain(log));
  }

  async findCursorOrdered(afterId: number, take: number): Promise<LogCusto[]> {
    const logs = await this.prisma.logCusto.findMany({
      where: { id: { gt: afterId } },
      take: Math.min(Math.max(1, take), 1000),
      orderBy: { id: 'asc' },
    });

    return logs.map((log) => this.mapToDomain(log));
  }

  async countAll(): Promise<number> {
    return this.prisma.logCusto.count();
  }

  async purgeBefore(date: Date): Promise<number> {
    const result = await this.prisma.logCusto.deleteMany({
      where: {
        criadoEm: { lt: date },
      },
    });
    return result.count;
  }
}
