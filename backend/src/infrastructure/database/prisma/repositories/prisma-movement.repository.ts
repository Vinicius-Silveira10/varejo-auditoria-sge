import { Injectable } from '@nestjs/common';
import type { Movimentacao as PrismaMovimentacao } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import {
  IMovementRepository,
  LoteAddressAllocation,
  Movimentacao,
} from '../../../../core/interfaces/repositories/i-movement.repository';
import { HashService } from '../../../security/hash.service';
import { roundKg, toKgDecimal, toKgNumber } from '../utils/kg-decimal.util';

/** Nome da tabela auditada para identificar o ChainPointer */
const CHAIN_KEY = 'Movimentacao';

@Injectable()
export class PrismaMovementRepository implements IMovementRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hashService: HashService,
  ) {}

  private mapToDomain(raw: PrismaMovimentacao): Movimentacao {
    const { pedidoId, quantidade, ...rest } = raw;
    // Preserva compatibilidade da cadeia SHA-256: omitir pedidoId quando null
    if (pedidoId === null || pedidoId === undefined) {
      return {
        ...rest,
        quantidade: toKgNumber(quantidade),
      };
    }
    return {
      ...rest,
      pedidoId,
      quantidade: toKgNumber(quantidade),
    };
  }

  async create(
    data: Omit<Movimentacao, 'id' | 'criadoEm' | 'hash' | 'previousHash'>,
    existingTx?: any,
  ): Promise<Movimentacao> {
    const execute = async (tx: PrismaService): Promise<Movimentacao> => {
      // Gênese sem P2002: garante linha do ChainPointer antes do SELECT ... FOR UPDATE
      if (typeof tx.$executeRawUnsafe === 'function') {
        await tx.$executeRawUnsafe(
          `INSERT INTO "ChainPointer" ("tabela", "lastHash", "updatedAt") VALUES ($1, NULL, NOW()) ON CONFLICT ("tabela") DO NOTHING`,
          CHAIN_KEY,
        );
      }

      const rows = await tx.$queryRawUnsafe<Array<{ lastHash: string | null }>>(
        `SELECT "lastHash" FROM "ChainPointer" WHERE tabela = $1 FOR UPDATE`,
        CHAIN_KEY,
      );

      const previousHash = rows && rows.length > 0 ? rows[0].lastHash : null;

      // Payload determinístico para hash: quantidade arredondada em kg e sem pedidoId quando null
      const normalizedQuantity = roundKg(data.quantidade);
      const hashPayload: Record<string, unknown> = {
        ...data,
        quantidade: normalizedQuantity,
      };
      if (hashPayload.pedidoId === null || hashPayload.pedidoId === undefined) {
        delete hashPayload.pedidoId;
      }

      const hash = this.hashService.generateHash(hashPayload, previousHash);

      if (rows && rows.length > 0) {
        await tx.chainPointer.update({
          where: { tabela: CHAIN_KEY },
          data: { lastHash: hash },
        });
      } else {
        await tx.chainPointer.upsert({
          where: { tabela: CHAIN_KEY },
          update: { lastHash: hash },
          create: { tabela: CHAIN_KEY, lastHash: hash },
        });
      }

      const created = await tx.movimentacao.create({
        data: {
          ...data,
          quantidade: toKgDecimal(normalizedQuantity),
          pedidoId: data.pedidoId ?? null,
          hash,
          previousHash,
        },
      });
      return this.mapToDomain(created);
    };

    if (existingTx) return execute(existingTx as PrismaService);
    if (typeof this.prisma.$transaction !== 'function') {
      return execute(this.prisma);
    }
    return this.prisma.$transaction((tx) => execute(tx as PrismaService));
  }

  async findByLote(loteId: number): Promise<Movimentacao[]> {
    const list = await this.prisma.movimentacao.findMany({
      where: { loteId },
      orderBy: { criadoEm: 'desc' },
    });
    return list.map((item) => this.mapToDomain(item));
  }

  async findAllOrdered(): Promise<Movimentacao[]> {
    const list = await this.prisma.movimentacao.findMany({
      orderBy: { id: 'asc' },
      take: 1000,
    });
    return list.map((item) => this.mapToDomain(item));
  }

  async findPaginatedOrdered(
    skip: number,
    take: number,
  ): Promise<Movimentacao[]> {
    const list = await this.prisma.movimentacao.findMany({
      skip,
      take: Math.min(Math.max(1, take), 1000),
      orderBy: { id: 'asc' },
    });
    return list.map((item) => this.mapToDomain(item));
  }

  async findCursorOrdered(
    afterId: number,
    take: number,
  ): Promise<Movimentacao[]> {
    const list = await this.prisma.movimentacao.findMany({
      where: { id: { gt: afterId } },
      take: Math.min(Math.max(1, take), 1000),
      orderBy: { id: 'asc' },
    });
    return list.map((item) => this.mapToDomain(item));
  }

  async countAll(): Promise<number> {
    return this.prisma.movimentacao.count();
  }

  async getMovementQuantitiesByProduct(
    dias: number,
  ): Promise<Array<{ produtoId: number; quantidadeTotal: number }>> {
    const cutOffDate = new Date();
    cutOffDate.setDate(cutOffDate.getDate() - dias);

    const result: any[] = await this.prisma.$queryRaw`
      SELECT l."produtoId", SUM(m."quantidade") as "quantidadeTotal"
      FROM "Movimentacao" m
      JOIN "Lote" l ON m."loteId" = l.id
      WHERE m.tipo IN ('SAIDA', 'EXPEDICAO')
        AND m."criadoEm" >= ${cutOffDate}
      GROUP BY l."produtoId"
    `;

    return result.map((r) => ({
      produtoId: Number(r.produtoId),
      quantidadeTotal: toKgNumber(r.quantidadeTotal),
    }));
  }

  async purgeBefore(date: Date): Promise<number> {
    const result = await this.prisma.movimentacao.deleteMany({
      where: {
        criadoEm: { lt: date },
      },
    });
    return result.count;
  }

  /**
   * ADR-001: Calcula a posição física atual de um lote por endereço.
   */
  async findAllocationByLote(loteId: number): Promise<LoteAddressAllocation[]> {
    const rows: Array<{ enderecoId: bigint; quantidadeAlocada: unknown }> =
      await this.prisma.$queryRaw`
        SELECT
          "enderecoId",
          SUM(quantidade) AS "quantidadeAlocada"
        FROM (
          SELECT "enderecoDestinoId" AS "enderecoId", quantidade
          FROM "Movimentacao"
          WHERE "loteId" = ${loteId} AND tipo = 'ARMAZENAGEM' AND "enderecoDestinoId" IS NOT NULL

          UNION ALL

          SELECT "enderecoOrigemId" AS "enderecoId", -quantidade
          FROM "Movimentacao"
          WHERE "loteId" = ${loteId} AND tipo = 'EXPEDICAO' AND "enderecoOrigemId" IS NOT NULL
        ) movs
        GROUP BY "enderecoId"
        HAVING SUM(quantidade) > 0
        ORDER BY SUM(quantidade) DESC
      `;

    return rows.map((r) => ({
      enderecoId: Number(r.enderecoId),
      quantidadeAlocada: toKgNumber(r.quantidadeAlocada as any),
    }));
  }
}
