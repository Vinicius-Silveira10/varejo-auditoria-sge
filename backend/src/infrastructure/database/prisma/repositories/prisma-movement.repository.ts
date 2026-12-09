import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { IMovementRepository, LoteAddressAllocation } from '../../../../core/interfaces/repositories/i-movement.repository';
import { Movimentacao } from '@prisma/client';

import { HashService } from '../../../security/hash.service';

/** Nome da tabela auditada para identificar o ChainPointer */
const CHAIN_KEY = 'Movimentacao';

@Injectable()
export class PrismaMovementRepository implements IMovementRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hashService: HashService,
  ) {}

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
      const hash = this.hashService.generateHash(data, previousHash);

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

      return tx.movimentacao.create({
        data: { ...data, hash, previousHash },
      });
    };

    if (existingTx) return execute(existingTx as PrismaService);
    if (typeof this.prisma.$transaction !== 'function') {
      return execute(this.prisma);
    }
    return this.prisma.$transaction((tx) => execute(tx as PrismaService));
  }

  async findByLote(loteId: number): Promise<Movimentacao[]> {
    return this.prisma.movimentacao.findMany({
      where: { loteId },
      orderBy: { criadoEm: 'desc' },
    });
  }

  async findAllOrdered(): Promise<Movimentacao[]> {
    return this.prisma.movimentacao.findMany({
      orderBy: { id: 'asc' },
      take: 1000,
    });
  }

  async findPaginatedOrdered(
    skip: number,
    take: number,
  ): Promise<Movimentacao[]> {
    return this.prisma.movimentacao.findMany({
      skip,
      take: Math.min(Math.max(1, take), 1000),
      orderBy: { id: 'asc' },
    });
  }

  async findCursorOrdered(
    afterId: number,
    take: number,
  ): Promise<Movimentacao[]> {
    return this.prisma.movimentacao.findMany({
      where: { id: { gt: afterId } },
      take: Math.min(Math.max(1, take), 1000),
      orderBy: { id: 'asc' },
    });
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
      quantidadeTotal: Number(r.quantidadeTotal),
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
   *
   * Fórmula:
   *   Alocado(lote, endereço) = SUM(ARMAZENAGEM onde enderecoDestinoId = endereço)
   *                            - SUM(EXPEDICAO onde enderecoOrigemId = endereço)
   *
   * Apenas endereços com alocação positiva são retornados (já esvaziados são excluídos).
   * Retorno ordenado por quantidadeAlocada DESC para que o PickOrderUseCase
   * esvazie endereços na ordem de maior alocação primeiro (menos fragmentação).
   */
  async findAllocationByLote(loteId: number): Promise<LoteAddressAllocation[]> {
    const rows: Array<{ enderecoId: bigint; quantidadeAlocada: bigint }> =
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
      quantidadeAlocada: Number(r.quantidadeAlocada),
    }));
  }
}
