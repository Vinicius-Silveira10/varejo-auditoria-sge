import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { IBatchRepository } from '../../../../core/interfaces/repositories/i-batch.repository';
import { DomainException } from '../../../../core/exceptions/domain.exception';
import { Lote } from '@prisma/client';

@Injectable()
export class PrismaBatchRepository implements IBatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Omit<Lote, 'id' | 'criadoEm'>): Promise<Lote> {
    return this.prisma.lote.create({
      data,
    });
  }

  async findById(id: number): Promise<Lote | null> {
    return this.prisma.lote.findUnique({
      where: { id },
    });
  }

  async findByNumeroLote(numeroLote: string): Promise<Lote | null> {
    return this.prisma.lote.findFirst({
      where: { numeroLote },
    });
  }

  async findAvailableByProduct(produtoId: number): Promise<Lote[]> {
    return this.prisma.lote.findMany({
      where: {
        produtoId,
        quantidade: { gt: 0 },
        ativo: true,
        emInventario: false,
        // RN-EXP-007 (Parte B): exclui lotes com validade passada na origem.
        // Lotes sem validade (null) são não-perecíveis — sempre permitidos.
        OR: [
          { validade: null },
          { validade: { gte: new Date() } },
        ],
      },
      orderBy: { validade: 'asc' }, // FEFO base ordering
    });
  }

  async updateQuantidade(id: number, novaQuantidade: number): Promise<Lote> {
    return this.prisma.lote.update({
      where: { id },
      data: { quantidade: novaQuantidade },
    });
  }

  async updateQuantidadeDelta(id: number, delta: number): Promise<Lote> {
    const loteDb = await this.prisma.lote.update({
      where: { id },
      data: { quantidade: { increment: delta } },
    });
    if (loteDb.quantidade < 0) {
      throw new DomainException('RN-TRV-002: Saldo insuficiente no lote.');
    }
    return loteDb;
  }

  async updateInventarioStatus(id: number, status: boolean): Promise<Lote> {
    return this.prisma.lote.update({
      where: { id },
      data: { emInventario: status },
    });
  }

  async countByNotaFiscal(notaFiscalId: number): Promise<number> {
    return this.prisma.lote.count({
      where: { notaFiscalId },
    });
  }

  async findExpiring(days: number): Promise<Lote[]> {
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() + days);

    return this.prisma.lote.findMany({
      where: {
        quantidade: { gt: 0 },
        ativo: true,
        validade: {
          lte: limitDate,
          gte: new Date(), // Apenas os que não venceram ainda ou vencem hoje
        },
      },
      orderBy: { validade: 'asc' },
      take: 100,
      include: {
        produto: true,
      } as any,
    });
  }

  async getDeadStockKpi(): Promise<{
    totalAtivos: number;
    parados90Dias: number;
    porcentagem: number;
  }> {
    const cutOffDate = new Date();
    cutOffDate.setDate(cutOffDate.getDate() - 90);

    const rows = await this.prisma.$queryRaw<
      Array<{ totalAtivos: bigint; parados90Dias: bigint }>
    >`
      SELECT
        COUNT(*)::bigint AS "totalAtivos",
        COUNT(*) FILTER (
          WHERE NOT EXISTS (
            SELECT 1
            FROM "Movimentacao" m
            WHERE m."loteId" = l.id
              AND m."criadoEm" >= ${cutOffDate}
          )
        )::bigint AS "parados90Dias"
      FROM "Lote" l
      WHERE l.ativo = true
        AND l.quantidade > 0
    `;

    const totalAtivos = Number(rows[0]?.totalAtivos ?? 0);
    if (totalAtivos === 0) {
      return { totalAtivos: 0, parados90Dias: 0, porcentagem: 0 };
    }

    const parados90Dias = Number(rows[0]?.parados90Dias ?? 0);
    const porcentagem = Math.round((parados90Dias / totalAtivos) * 100);

    return {
      totalAtivos,
      parados90Dias,
      porcentagem,
    };
  }

  async sumAvailableQuantitiesByProduct(): Promise<Map<number, number>> {
    const grouped = await this.prisma.lote.groupBy({
      by: ['produtoId'],
      where: {
        quantidade: { gt: 0 },
        ativo: true,
        emInventario: false,
        OR: [{ validade: null }, { validade: { gte: new Date() } }],
      },
      _sum: {
        quantidade: true,
      },
    });

    const result = new Map<number, number>();
    for (const row of grouped) {
      result.set(row.produtoId, row._sum.quantidade ?? 0);
    }
    return result;
  }

  async findActiveWithBalance(): Promise<Lote[]> {
    return this.prisma.lote.findMany({
      where: {
        ativo: true,
        quantidade: { gt: 0 },
      },
      take: 500,
      include: {
        produto: true,
        // ADR-001: inclui apenas ARMAZENAGEM e EXPEDICAO com origemId preenchido
        // para que GetPendingPutawayBatchesUseCase calcule a fórmula corretamente
        // sem N+1 queries adicionais.
        movimentacoes: {
          where: {
            OR: [
              { tipo: 'ARMAZENAGEM' },
              {
                tipo: 'EXPEDICAO',
                enderecoOrigemId: { not: null },
              },
            ],
          },
          select: {
            tipo: true,
            quantidade: true,
            enderecoOrigemId: true,
          },
        },
      } as any,
    });
  }
}
