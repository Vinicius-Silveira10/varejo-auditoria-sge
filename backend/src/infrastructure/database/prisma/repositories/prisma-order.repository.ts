import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import {
  IOrderRepository,
  ItemPedido,
  PedidoExpedicao,
  PedidoExpedicaoWithItems,
} from '../../../../core/interfaces/repositories/i-order.repository';
import { StatusPedido } from '@prisma/client';
import type {
  ItemPedido as PrismaItemPedido,
  PedidoExpedicao as PrismaPedidoExpedicao,
} from '@prisma/client';
import { toKgDecimal, toKgNumber } from '../utils/kg-decimal.util';

@Injectable()
export class PrismaOrderRepository implements IOrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  private mapItemToDomain(
    raw: PrismaItemPedido & {
      produto?: { id: number; sku: string; descricao: string };
      lote?: { id: number; numeroLote: string; validade: Date | null } | null;
    },
  ): ItemPedido {
    return {
      ...raw,
      quantidadeSolicitada: toKgNumber(raw.quantidadeSolicitada),
      quantidadeSeparada: toKgNumber(raw.quantidadeSeparada),
    };
  }

  private mapOrderWithItems(
    raw: PrismaPedidoExpedicao & {
      cliente?: {
        id: number;
        nome: string;
        documento: string | null;
        cidade: string | null;
      } | null;
      itens?: Array<
        PrismaItemPedido & {
          produto?: { id: number; sku: string; descricao: string };
          lote?: {
            id: number;
            numeroLote: string;
            validade: Date | null;
          } | null;
        }
      >;
    },
  ): PedidoExpedicaoWithItems {
    return {
      ...raw,
      itens: Array.isArray(raw.itens)
        ? raw.itens.map((item) => this.mapItemToDomain(item))
        : [],
    };
  }

  async create(data: {
    codigoPedido: string;
    valorTotal?: number;
    clienteId?: number | null;
    destino?: string | null;
    itens: Array<{
      produtoId: number;
      loteId?: number | null;
      quantidadeSolicitada: number;
    }>;
  }): Promise<PedidoExpedicaoWithItems> {
    const created = await this.prisma.pedidoExpedicao.create({
      data: {
        codigoPedido: data.codigoPedido,
        status: 'PENDENTE',
        valorTotal: data.valorTotal || 0.0,
        clienteId: data.clienteId ?? null,
        destino: data.destino ?? null,
        itens: {
          create: data.itens.map((item) => ({
            produtoId: item.produtoId,
            loteId: item.loteId ?? null,
            quantidadeSolicitada: toKgDecimal(item.quantidadeSolicitada),
            quantidadeSeparada: toKgDecimal(0),
          })),
        },
      },
      include: {
        itens: true,
      },
    });
    return this.mapOrderWithItems(created);
  }

  async findById(id: number): Promise<PedidoExpedicaoWithItems | null> {
    const found = await this.prisma.pedidoExpedicao.findUnique({
      where: { id },
      include: {
        itens: true,
      },
    });
    return found ? this.mapOrderWithItems(found) : null;
  }

  async updateStatus(id: number, status: string): Promise<PedidoExpedicao> {
    return this.prisma.pedidoExpedicao.update({
      where: { id },
      data: { status: status as StatusPedido },
    });
  }

  async updateConferentes(
    id: number,
    conferente1Id: number,
    conferente2Id?: number,
  ): Promise<PedidoExpedicao> {
    return this.prisma.pedidoExpedicao.update({
      where: { id },
      data: {
        conferente1Id,
        conferente2Id: conferente2Id || null,
        status: 'CONFERIDO',
      },
    });
  }

  async findAll(): Promise<PedidoExpedicaoWithItems[]> {
    const list = await this.prisma.pedidoExpedicao.findMany({
      include: {
        itens: true,
      },
      orderBy: { criadoEm: 'desc' },
      take: 100,
    });
    return list.map((order) => this.mapOrderWithItems(order));
  }

  async findByStatus(
    status: string,
    page: number,
    limit: number,
  ): Promise<{ data: PedidoExpedicaoWithItems[]; total: number }> {
    const safePage = Math.max(1, Number.isFinite(page) ? Math.trunc(page) : 1);
    const safeLimit = Math.min(
      Math.max(1, Number.isFinite(limit) ? Math.trunc(limit) : 20),
      100,
    );
    const skip = (safePage - 1) * safeLimit;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.pedidoExpedicao.findMany({
        where: { status: status as StatusPedido },
        include: {
          cliente: {
            select: {
              id: true,
              nome: true,
              documento: true,
              cidade: true,
            },
          },
          itens: {
            include: {
              produto: {
                select: {
                  id: true,
                  sku: true,
                  descricao: true,
                },
              },
              lote: {
                select: {
                  id: true,
                  numeroLote: true,
                  validade: true,
                },
              },
            },
          },
        },
        orderBy: { criadoEm: 'desc' },
        skip,
        take: safeLimit,
      }),
      this.prisma.pedidoExpedicao.count({
        where: { status: status as StatusPedido },
      }),
    ]);
    return {
      data: data.map((order) => this.mapOrderWithItems(order)),
      total,
    };
  }

  async updateItemSeparado(
    itemPedidoId: number,
    quantidadeSeparada: number,
  ): Promise<void> {
    await this.prisma.itemPedido.update({
      where: { id: itemPedidoId },
      data: { quantidadeSeparada: toKgDecimal(quantidadeSeparada) },
    });
  }

  async countPendingPicking(): Promise<number> {
    return this.prisma.pedidoExpedicao.count({
      where: {
        status: { in: ['PENDENTE', 'SEPARACAO'] },
      },
    });
  }

  async deletePendingOrder(id: number): Promise<void> {
    await this.prisma.itemPedido.deleteMany({
      where: { pedidoId: id },
    });
    await this.prisma.pedidoExpedicao.delete({
      where: { id },
    });
  }
}
