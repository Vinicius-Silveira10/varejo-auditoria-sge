import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import {
  INotaFiscalRepository,
  CreateNotaFiscalData,
  NotaFiscal,
  ItemNfe,
} from '../../../../core/interfaces/repositories/i-nota-fiscal.repository';
import { StatusNfe } from '@prisma/client';
import type {
  ItemNfe as PrismaItemNfe,
  NotaFiscal as PrismaNotaFiscal,
} from '@prisma/client';
import { toKgDecimal, toKgNumber } from '../utils/kg-decimal.util';

@Injectable()
export class PrismaNotaFiscalRepository implements INotaFiscalRepository {
  constructor(private readonly prisma: PrismaService) {}

  private mapItemToDomain(raw: PrismaItemNfe): ItemNfe {
    return {
      ...raw,
      quantidade: toKgNumber(raw.quantidade),
    };
  }

  private mapWithItems(
    raw: PrismaNotaFiscal & { itensNfe?: PrismaItemNfe[] },
  ): NotaFiscal & { itensNfe: ItemNfe[] } {
    return {
      ...raw,
      itensNfe: Array.isArray(raw.itensNfe)
        ? raw.itensNfe.map((item) => this.mapItemToDomain(item))
        : [],
    };
  }

  async create(
    data: CreateNotaFiscalData,
  ): Promise<NotaFiscal & { itensNfe: ItemNfe[] }> {
    const created = await this.prisma.notaFiscal.create({
      data: {
        chaveAcesso: data.chaveAcesso,
        numero: data.numero,
        serie: data.serie,
        cnpjEmitente: data.cnpjEmitente,
        dataEmissao: data.dataEmissao,
        valorTotal: data.valorTotal,
        xmlOriginal: data.xmlOriginal,
        status: data.status as StatusNfe,
        divergencias: data.divergencias,
        itensNfe: {
          create: data.itensNfe.map((item) => ({
            ...item,
            quantidade: toKgDecimal(item.quantidade),
          })),
        },
      },
      include: {
        itensNfe: true,
      },
    });
    return this.mapWithItems(created);
  }

  async findByChaveAcesso(chaveAcesso: string): Promise<NotaFiscal | null> {
    return this.prisma.notaFiscal.findUnique({
      where: { chaveAcesso },
    });
  }

  async updateStatus(
    id: number,
    status: string,
    divergencias?: string,
  ): Promise<NotaFiscal> {
    return this.prisma.notaFiscal.update({
      where: { id },
      data: { status: status as StatusNfe, divergencias },
    });
  }

  async findById(
    id: number,
  ): Promise<(NotaFiscal & { itensNfe: ItemNfe[] }) | null> {
    const found = await this.prisma.notaFiscal.findUnique({
      where: { id },
      include: {
        itensNfe: true,
      },
    });
    return found ? this.mapWithItems(found) : null;
  }

  async findDivergent(): Promise<NotaFiscal[]> {
    return this.prisma.notaFiscal.findMany({
      where: { status: 'DIVERGENTE' },
      orderBy: { dataEmissao: 'desc' },
      take: 100,
    });
  }
}
