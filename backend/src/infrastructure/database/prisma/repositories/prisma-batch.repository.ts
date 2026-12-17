import { Injectable } from '@nestjs/common';
import type {
  Lote as PrismaLote,
  Movimentacao as PrismaMovimentacao,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma.service';
import {
  BatchWithProduct,
  IBatchRepository,
  ListBatchesFilter,
  Lote,
} from '../../../../core/interfaces/repositories/i-batch.repository';
import { DomainException } from '../../../../core/exceptions/domain.exception';
import { toKgDecimal, toKgNumber } from '../utils/kg-decimal.util';

@Injectable()
export class PrismaBatchRepository implements IBatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  private mapToDomain(
    raw: PrismaLote & { movimentacoes?: PrismaMovimentacao[] },
  ): Lote {
    const { movimentacoes, quantidade, ...rest } = raw;
    const mapped: Lote & {
      movimentacoes?: Array<
        Omit<PrismaMovimentacao, 'quantidade'> & { quantidade: number }
      >;
    } = {
      ...rest,
      quantidade: toKgNumber(quantidade),
      ...(Array.isArray(movimentacoes)
        ? {
            movimentacoes: movimentacoes.map((m) => ({
              ...m,
              quantidade: toKgNumber(m.quantidade),
            })),
          }
        : {}),
    };
    return mapped;
  }

  async create(data: Omit<Lote, 'id'>): Promise<Lote> {
    const created = await this.prisma.lote.create({
      data: {
        ...data,
        quantidade: toKgDecimal(data.quantidade),
      },
    });
    return this.mapToDomain(created);
  }

  async findById(id: number): Promise<Lote | null> {
    const found = await this.prisma.lote.findUnique({
      where: { id },
    });
    return found ? this.mapToDomain(found) : null;
  }

  async findByNumeroLote(numeroLote: string): Promise<Lote | null> {
    const found = await this.prisma.lote.findFirst({
      where: { numeroLote },
    });
    return found ? this.mapToDomain(found) : null;
  }

  async findAvailableByProduct(produtoId: number): Promise<Lote[]> {
    const list = await this.prisma.lote.findMany({
      where: {
        produtoId,
        quantidade: { gt: 0 },
        ativo: true,
        emInventario: false,
        // RN-EXP-007 (Parte B): exclui lotes com validade passada na origem.
        // Lotes sem validade (null) são não-perecíveis — sempre permitidos.
        OR: [{ validade: null }, { validade: { gte: new Date() } }],
      },
      orderBy: { validade: 'asc' }, // FEFO base ordering
    });
    return list.map((item) => this.mapToDomain(item));
  }

  async updateQuantidade(id: number, novaQuantidade: number): Promise<Lote> {
    const updated = await this.prisma.lote.update({
      where: { id },
      data: { quantidade: toKgDecimal(novaQuantidade) },
    });
    return this.mapToDomain(updated);
  }

  async updateQuantidadeDelta(id: number, delta: number): Promise<Lote> {
    const loteRaw = await this.prisma.lote.update({
      where: { id },
      data: { quantidade: { increment: toKgDecimal(delta) } },
    });
    const loteDb = this.mapToDomain(loteRaw);
    if (loteDb.quantidade < 0) {
      throw new DomainException('RN-TRV-002: Saldo insuficiente no lote.');
    }
    return loteDb;
  }

  async updateInventarioStatus(id: number, status: boolean): Promise<Lote> {
    const updated = await this.prisma.lote.update({
      where: { id },
      data: { emInventario: status },
    });
    return this.mapToDomain(updated);
  }

  async countByNotaFiscal(notaFiscalId: number): Promise<number> {
    return this.prisma.lote.count({
      where: { notaFiscalId },
    });
  }

  async findExpiring(days: number): Promise<Lote[]> {
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() + days);

    const list = await this.prisma.lote.findMany({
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
    return list.map((item) => this.mapToDomain(item));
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
      result.set(row.produtoId, toKgNumber(row._sum.quantidade));
    }
    return result;
  }

  async findActiveWithBalance(): Promise<Lote[]> {
    const list = await this.prisma.lote.findMany({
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
      orderBy: { id: 'desc' },
    });
    return list.map((item) => this.mapToDomain(item));
  }

  async findPaginated(
    filter: ListBatchesFilter,
  ): Promise<{ data: BatchWithProduct[]; total: number }> {
    const safePage = Math.max(1, filter.page);
    const safeLimit = Math.min(Math.max(1, filter.limit), 100);
    const skip = (safePage - 1) * safeLimit;
    const trimmedSearch = filter.search?.trim();

    const where: Prisma.LoteWhereInput = {
      ...(filter.produtoId !== undefined ? { produtoId: filter.produtoId } : {}),
      ...(filter.onlyAvailable
        ? { ativo: true, quantidade: { gt: 0 } }
        : {}),
      ...(trimmedSearch
        ? {
            OR: [
              { numeroLote: { contains: trimmedSearch, mode: 'insensitive' } },
              {
                produto: {
                  sku: { contains: trimmedSearch, mode: 'insensitive' },
                },
              },
              {
                produto: {
                  descricao: { contains: trimmedSearch, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.lote.findMany({
        where,
        include: {
          produto: {
            select: {
              id: true,
              sku: true,
              descricao: true,
              categoria: true,
              tipoZonaRequerida: true,
            },
          },
        },
        orderBy: [{ validade: 'asc' }, { id: 'desc' }],
        skip,
        take: safeLimit,
      }),
      this.prisma.lote.count({ where }),
    ]);

    return {
      data: items.map((item) => {
        const { produto, ...loteRaw } = item;
        return {
          ...this.mapToDomain(loteRaw),
          produto,
        };
      }),
      total,
    };
  }
}
