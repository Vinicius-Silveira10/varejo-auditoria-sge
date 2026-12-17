import { Injectable } from '@nestjs/common';
import type { Endereco as PrismaEndereco, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import {
  Endereco,
  IAddressRepository,
  ListAddressesFilter,
} from '../../../../core/interfaces/repositories/i-address.repository';
import { DomainException } from '../../../../core/exceptions/domain.exception';
import { toKgDecimal, toKgNumber } from '../utils/kg-decimal.util';

@Injectable()
export class PrismaAddressRepository implements IAddressRepository {
  constructor(private readonly prisma: PrismaService) {}

  private mapToDomain(raw: PrismaEndereco): Endereco {
    return {
      ...raw,
      capacidade: toKgNumber(raw.capacidade),
      ocupado: toKgNumber(raw.ocupado),
    };
  }

  async create(
    data: Omit<Endereco, 'id' | 'ocupado' | 'ativo' | 'bloqueado'>,
  ): Promise<Endereco> {
    const created = await this.prisma.endereco.create({
      data: {
        ...data,
        capacidade: toKgDecimal(data.capacidade),
      },
    });
    return this.mapToDomain(created);
  }

  async findById(id: number): Promise<Endereco | null> {
    const found = await this.prisma.endereco.findUnique({
      where: { id },
    });
    return found ? this.mapToDomain(found) : null;
  }

  async findByCodigo(codigo: string): Promise<Endereco | null> {
    const found = await this.prisma.endereco.findUnique({
      where: { codigo },
    });
    return found ? this.mapToDomain(found) : null;
  }

  async disable(id: number): Promise<Endereco> {
    const updated = await this.prisma.endereco.update({
      where: { id },
      data: { ativo: false },
    });
    return this.mapToDomain(updated);
  }

  async findAvailableByZona(tipoZona: string): Promise<Endereco[]> {
    const list = await this.prisma.endereco.findMany({
      where: {
        tipoZona,
        ativo: true,
        bloqueado: false,
      },
      orderBy: { ocupado: 'asc' }, // Less occupied first (more space available)
    });
    return list.map((item) => this.mapToDomain(item));
  }

  async updateOcupacao(id: number, novaOcupacao: number): Promise<Endereco> {
    const updated = await this.prisma.endereco.update({
      where: { id },
      data: { ocupado: toKgDecimal(novaOcupacao) },
    });
    return this.mapToDomain(updated);
  }

  async updateOcupacaoDelta(id: number, delta: number): Promise<Endereco> {
    const enderecoRaw = await this.prisma.endereco.update({
      where: { id },
      data: { ocupado: { increment: toKgDecimal(delta) } },
    });
    const enderecoDb = this.mapToDomain(enderecoRaw);
    if (enderecoDb.ocupado < 0) {
      throw new DomainException(
        `RN-ARM-001: Ocupação negativa não permitida no endereço ${enderecoDb.codigo}.`,
      );
    }
    if (enderecoDb.ocupado > enderecoDb.capacidade) {
      throw new DomainException(
        `RN-ARM-001: Capacidade excedida no endereço ${enderecoDb.codigo}. Capacidade: ${enderecoDb.capacidade}, ocupação resultante: ${enderecoDb.ocupado}.`,
      );
    }
    return enderecoDb;
  }

  async bloquear(id: number): Promise<Endereco> {
    const updated = await this.prisma.endereco.update({
      where: { id },
      data: { bloqueado: true },
    });
    return this.mapToDomain(updated);
  }

  async desbloquear(id: number): Promise<Endereco> {
    const updated = await this.prisma.endereco.update({
      where: { id },
      data: { bloqueado: false },
    });
    return this.mapToDomain(updated);
  }

  async findAll(): Promise<Endereco[]> {
    const list = await this.prisma.endereco.findMany({
      where: { ativo: true },
    });
    return list.map((item) => this.mapToDomain(item));
  }

  async findPaginated(
    filter: ListAddressesFilter,
  ): Promise<{ data: Endereco[]; total: number }> {
    const safePage = Math.max(1, filter.page);
    const safeLimit = Math.min(Math.max(1, filter.limit), 100);
    const skip = (safePage - 1) * safeLimit;
    const trimmedSearch = filter.search?.trim();

    const where: Prisma.EnderecoWhereInput = {
      ...(filter.ativo !== undefined ? { ativo: filter.ativo } : {}),
      ...(trimmedSearch
        ? {
            OR: [
              { codigo: { contains: trimmedSearch, mode: 'insensitive' } },
              { zona: { contains: trimmedSearch, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.endereco.findMany({
        where,
        orderBy: [{ ativo: 'desc' }, { codigo: 'asc' }],
        skip,
        take: safeLimit,
      }),
      this.prisma.endereco.count({ where }),
    ]);

    return {
      data: items.map((item) => this.mapToDomain(item)),
      total,
    };
  }

  async aggregateOccupationByZone(): Promise<
    Array<{
      tipoZona: string;
      capacidadeTotal: number;
      ocupacaoTotal: number;
    }>
  > {
    const aggregations = await this.prisma.endereco.groupBy({
      by: ['tipoZona'],
      where: { ativo: true },
      _sum: {
        capacidade: true,
        ocupado: true,
      },
    });

    return aggregations.map((agg) => ({
      tipoZona: agg.tipoZona,
      capacidadeTotal: toKgNumber(agg._sum.capacidade),
      ocupacaoTotal: toKgNumber(agg._sum.ocupado),
    }));
  }
}
