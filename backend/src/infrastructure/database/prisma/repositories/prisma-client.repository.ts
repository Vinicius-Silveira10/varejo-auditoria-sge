import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import {
  Cliente,
  CreateClientData,
  IClientRepository,
  ListClientsFilter,
  UpdateClientData,
} from '../../../../core/interfaces/repositories/i-client.repository';

@Injectable()
export class PrismaClientRepository implements IClientRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPaginated(
    filter: ListClientsFilter,
  ): Promise<{ data: Cliente[]; total: number }> {
    const safePage = Math.max(1, filter.page);
    const safeLimit = Math.min(Math.max(1, filter.limit), 100);
    const skip = (safePage - 1) * safeLimit;
    const trimmedSearch = filter.search?.trim();

    const where: Prisma.ClienteWhereInput = {
      ...(filter.ativo !== undefined ? { ativo: filter.ativo } : {}),
      ...(trimmedSearch
        ? {
            OR: [
              { nome: { contains: trimmedSearch, mode: 'insensitive' } },
              { documento: { contains: trimmedSearch, mode: 'insensitive' } },
              { cidade: { contains: trimmedSearch, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.cliente.findMany({
        where,
        orderBy: [{ ativo: 'desc' }, { nome: 'asc' }],
        skip,
        take: safeLimit,
      }),
      this.prisma.cliente.count({ where }),
    ]);

    return { data, total };
  }

  async findById(id: number): Promise<Cliente | null> {
    return this.prisma.cliente.findUnique({ where: { id } });
  }

  async findByDocumento(documento: string): Promise<Cliente | null> {
    return this.prisma.cliente.findUnique({ where: { documento } });
  }

  async create(data: CreateClientData): Promise<Cliente> {
    return this.prisma.cliente.create({
      data: {
        nome: data.nome,
        documento: data.documento ?? null,
        telefone: data.telefone ?? null,
        email: data.email ?? null,
        cidade: data.cidade ?? null,
      },
    });
  }

  async update(id: number, data: UpdateClientData): Promise<Cliente> {
    return this.prisma.cliente.update({
      where: { id },
      data: {
        ...(data.nome !== undefined ? { nome: data.nome } : {}),
        ...(data.documento !== undefined ? { documento: data.documento } : {}),
        ...(data.telefone !== undefined ? { telefone: data.telefone } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.cidade !== undefined ? { cidade: data.cidade } : {}),
        ...(data.ativo !== undefined ? { ativo: data.ativo } : {}),
      },
    });
  }

  async disable(id: number): Promise<Cliente> {
    return this.prisma.cliente.update({
      where: { id },
      data: { ativo: false },
    });
  }
}
