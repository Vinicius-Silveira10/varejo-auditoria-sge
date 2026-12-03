import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { IAddressRepository } from '../../../../core/interfaces/repositories/i-address.repository';
import { DomainException } from '../../../../core/exceptions/domain.exception';
import { Endereco } from '@prisma/client';

@Injectable()
export class PrismaAddressRepository implements IAddressRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    data: Omit<Endereco, 'id' | 'ocupado' | 'ativo' | 'bloqueado'>,
  ): Promise<Endereco> {
    return this.prisma.endereco.create({
      data,
    });
  }

  async findById(id: number): Promise<Endereco | null> {
    return this.prisma.endereco.findUnique({
      where: { id },
    });
  }

  async findByCodigo(codigo: string): Promise<Endereco | null> {
    return this.prisma.endereco.findUnique({
      where: { codigo },
    });
  }

  async disable(id: number): Promise<Endereco> {
    return this.prisma.endereco.update({
      where: { id },
      data: { ativo: false },
    });
  }

  async findAvailableByZona(tipoZona: string): Promise<Endereco[]> {
    return this.prisma.endereco.findMany({
      where: {
        tipoZona,
        ativo: true,
        bloqueado: false,
      },
      orderBy: { ocupado: 'asc' }, // Less occupied first (more space available)
    });
  }

  async updateOcupacao(id: number, novaOcupacao: number): Promise<Endereco> {
    return this.prisma.endereco.update({
      where: { id },
      data: { ocupado: novaOcupacao },
    });
  }

  async updateOcupacaoDelta(id: number, delta: number): Promise<Endereco> {
    const enderecoDb = await this.prisma.endereco.update({
      where: { id },
      data: { ocupado: { increment: delta } },
    });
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
    return this.prisma.endereco.update({
      where: { id },
      data: { bloqueado: true },
    });
  }

  async desbloquear(id: number): Promise<Endereco> {
    return this.prisma.endereco.update({
      where: { id },
      data: { bloqueado: false },
    });
  }

  async findAll(): Promise<Endereco[]> {
    return this.prisma.endereco.findMany({
      where: { ativo: true },
    });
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
      capacidadeTotal: agg._sum.capacidade || 0,
      ocupacaoTotal: agg._sum.ocupado || 0,
    }));
  }
}
