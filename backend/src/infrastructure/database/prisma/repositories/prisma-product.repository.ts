import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { IProductRepository } from '../../../../core/interfaces/repositories/i-product.repository';
import { Produto } from '@prisma/client';

@Injectable()
export class PrismaProductRepository implements IProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    data: Omit<Produto, 'id' | 'custoMedio' | 'ativo' | 'curvaAbc'>,
  ): Promise<Produto> {
    return this.prisma.produto.create({
      data,
    });
  }

  async findById(id: number): Promise<Produto | null> {
    return this.prisma.produto.findUnique({
      where: { id },
    });
  }

  async findBySku(sku: string): Promise<Produto | null> {
    return this.prisma.produto.findUnique({
      where: { sku },
    });
  }

  async updateCustoMedio(id: number, novoCusto: number): Promise<Produto> {
    return this.prisma.produto.update({
      where: { id },
      data: { custoMedio: novoCusto },
    });
  }

  async updateCurvaAbc(id: number, curva: string): Promise<Produto> {
    return this.prisma.produto.update({
      where: { id },
      data: { curvaAbc: curva },
    });
  }

  async updateCurvaAbcBatch(ids: number[], curva: string): Promise<void> {
    if (ids.length === 0) return;
    await this.prisma.produto.updateMany({
      where: { id: { in: ids } },
      data: { curvaAbc: curva },
    });
  }

  async disable(id: number): Promise<Produto> {
    return this.prisma.produto.update({
      where: { id },
      data: { ativo: false },
    });
  }

  async findAll(): Promise<Produto[]> {
    return this.prisma.produto.findMany({
      where: { ativo: true },
      orderBy: { sku: 'asc' },
    });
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
