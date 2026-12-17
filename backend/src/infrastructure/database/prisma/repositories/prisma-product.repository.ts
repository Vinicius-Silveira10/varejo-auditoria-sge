import { Injectable } from '@nestjs/common';
import type { Prisma, Produto as PrismaProduto } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import {
  IProductRepository,
  ListProductsFilter,
  Produto,
} from '../../../../core/interfaces/repositories/i-product.repository';
import { toKgDecimal, toOptionalKgNumber } from '../utils/kg-decimal.util';

@Injectable()
export class PrismaProductRepository implements IProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  private mapToDomain(raw: PrismaProduto): Produto {
    return {
      ...raw,
      estoqueMinimo: toOptionalKgNumber(raw.estoqueMinimo),
    };
  }

  async create(
    data: Omit<Produto, 'id' | 'custoMedio' | 'ativo' | 'curvaAbc'>,
  ): Promise<Produto> {
    const created = await this.prisma.produto.create({
      data: {
        ...data,
        ...(data.estoqueMinimo !== undefined && data.estoqueMinimo !== null
          ? { estoqueMinimo: toKgDecimal(data.estoqueMinimo) }
          : { estoqueMinimo: null }),
      },
    });
    return this.mapToDomain(created);
  }

  async findById(id: number): Promise<Produto | null> {
    const found = await this.prisma.produto.findUnique({
      where: { id },
    });
    return found ? this.mapToDomain(found) : null;
  }

  async findBySku(sku: string): Promise<Produto | null> {
    const found = await this.prisma.produto.findUnique({
      where: { sku },
    });
    return found ? this.mapToDomain(found) : null;
  }

  async updateCustoMedio(id: number, novoCusto: number): Promise<Produto> {
    const updated = await this.prisma.produto.update({
      where: { id },
      data: { custoMedio: novoCusto },
    });
    return this.mapToDomain(updated);
  }

  async updateCurvaAbc(id: number, curva: string): Promise<Produto> {
    const updated = await this.prisma.produto.update({
      where: { id },
      data: { curvaAbc: curva },
    });
    return this.mapToDomain(updated);
  }

  async updateCurvaAbcBatch(ids: number[], curva: string): Promise<void> {
    if (ids.length === 0) return;
    await this.prisma.produto.updateMany({
      where: { id: { in: ids } },
      data: { curvaAbc: curva },
    });
  }

  async disable(id: number): Promise<Produto> {
    const updated = await this.prisma.produto.update({
      where: { id },
      data: { ativo: false },
    });
    return this.mapToDomain(updated);
  }

  async findAll(): Promise<Produto[]> {
    const list = await this.prisma.produto.findMany({
      where: { ativo: true },
      orderBy: { sku: 'asc' },
    });
    return list.map((item) => this.mapToDomain(item));
  }

  async findPaginated(
    filter: ListProductsFilter,
  ): Promise<{ data: Produto[]; total: number }> {
    const safePage = Math.max(1, filter.page);
    const safeLimit = Math.min(Math.max(1, filter.limit), 100);
    const skip = (safePage - 1) * safeLimit;
    const trimmedSearch = filter.search?.trim();

    const where: Prisma.ProdutoWhereInput = {
      ...(filter.ativo !== undefined ? { ativo: filter.ativo } : {}),
      ...(trimmedSearch
        ? {
            OR: [
              { sku: { contains: trimmedSearch, mode: 'insensitive' } },
              { descricao: { contains: trimmedSearch, mode: 'insensitive' } },
              { categoria: { contains: trimmedSearch, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.produto.findMany({
        where,
        orderBy: [{ ativo: 'desc' }, { sku: 'asc' }],
        skip,
        take: safeLimit,
      }),
      this.prisma.produto.count({ where }),
    ]);

    return {
      data: items.map((item) => this.mapToDomain(item)),
      total,
    };
  }

  async getRupturesKpi(): Promise<{
    totalCurvaA: number;
    rupturasCurvaA: number;
    porcentagem: number;
  }> {
    const rows = await this.prisma.$queryRaw<
      Array<{ totalCurvaA: bigint; rupturasCurvaA: bigint }>
    >`
      SELECT
        COUNT(*)::bigint AS "totalCurvaA",
        COUNT(*) FILTER (
          WHERE NOT EXISTS (
            SELECT 1
            FROM "Lote" l
            WHERE l."produtoId" = p.id
              AND l.ativo = true
              AND l.quantidade > 0
          )
        )::bigint AS "rupturasCurvaA"
      FROM "Produto" p
      WHERE p."curvaAbc" = 'A'
        AND p.ativo = true
    `;

    const totalCurvaA = Number(rows[0]?.totalCurvaA ?? 0);
    if (totalCurvaA === 0) {
      return { totalCurvaA: 0, rupturasCurvaA: 0, porcentagem: 0 };
    }

    const rupturasCurvaA = Number(rows[0]?.rupturasCurvaA ?? 0);
    const porcentagem = Math.round((rupturasCurvaA / totalCurvaA) * 100);

    return {
      totalCurvaA,
      rupturasCurvaA,
      porcentagem,
    };
  }
}
