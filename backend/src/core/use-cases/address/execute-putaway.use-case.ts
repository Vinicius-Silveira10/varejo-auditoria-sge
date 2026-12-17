import type {
  IBatchRepository,
  Lote,
} from '../../interfaces/repositories/i-batch.repository';
import type { IAddressRepository } from '../../interfaces/repositories/i-address.repository';
import type { IProductRepository } from '../../interfaces/repositories/i-product.repository';
import type { Movimentacao } from '../../interfaces/repositories/i-movement.repository';
import type { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import {
  DomainException,
  NotFoundException,
} from '../../exceptions/domain.exception';
import { roundKg } from '../../domain/utils/quantity.util';
import { Injectable } from '@nestjs/common';

export interface ExecutePutawayRequest {
  loteId: number;
  enderecoDestinoId: number;
  quantidade: number;
  usuarioId: number;
}

interface MovimentacaoResumoAdr001 {
  tipo: string;
  quantidade: number;
  enderecoOrigemId?: number | null;
}

function calcularPendenteAdr001(
  quantidadeLote: number,
  movimentacoes: ReadonlyArray<MovimentacaoResumoAdr001>,
): number {
  const sumArmazenagem = movimentacoes
    .filter((m) => m.tipo === 'ARMAZENAGEM')
    .reduce((sum, m) => sum + m.quantidade, 0);

  const sumExpedicaoDeEndereco = movimentacoes
    .filter(
      (m) =>
        m.tipo === 'EXPEDICAO' &&
        m.enderecoOrigemId !== null &&
        m.enderecoOrigemId !== undefined,
    )
    .reduce((sum, m) => sum + m.quantidade, 0);

  return roundKg(quantidadeLote - sumArmazenagem + sumExpedicaoDeEndereco);
}

@Injectable()
export class ExecutePutawayUseCase {
  constructor(
    private readonly batchRepository: IBatchRepository,
    private readonly addressRepository: IAddressRepository,
    private readonly productRepository: IProductRepository,
    private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute(request: ExecutePutawayRequest): Promise<Movimentacao> {
    if (request.quantidade <= 0) {
      throw new DomainException(
        'A quantidade a armazenar deve ser maior que zero.',
      );
    }

    // Pré-checagens fail-fast (nunca reutilizar ocupado/pendente lidos fora do lock para escrita)
    const lote = await this.batchRepository.findById(request.loteId);
    if (!lote) {
      throw new NotFoundException('Lote não encontrado.');
    }

    if (lote.ativo === false) {
      throw new DomainException('Não é possível movimentar um lote inativo.');
    }

    if (lote.emInventario) {
      throw new DomainException(
        'RN-INV-006: Lote bloqueado para contagem de inventário.',
      );
    }

    const loteComMovs = lote as Lote & {
      movimentacoes?: MovimentacaoResumoAdr001[];
    };
    const pendentePrevia = Array.isArray(loteComMovs.movimentacoes)
      ? calcularPendenteAdr001(lote.quantidade, loteComMovs.movimentacoes)
      : lote.quantidade;

    if (request.quantidade > pendentePrevia) {
      throw new DomainException(
        `Quantidade excede o saldo pendente de armazenagem. Pendente: ${pendentePrevia}, Solicitado: ${request.quantidade}.`,
      );
    }

    const endereco = await this.addressRepository.findById(
      request.enderecoDestinoId,
    );
    if (!endereco) {
      throw new NotFoundException('Endereço de destino não encontrado.');
    }

    if (endereco.ativo === false) {
      throw new DomainException(
        'Endereço de destino inativo. Armazenagem não permitida.',
      );
    }

    if (endereco.bloqueado) {
      throw new DomainException(
        'RN-INV-006: Endereço bloqueado para contagem de inventário.',
      );
    }

    if (roundKg(endereco.ocupado + request.quantidade) > endereco.capacidade) {
      throw new DomainException(
        `RN-ARM-001: Capacidade excedida. Endereço suporta ${endereco.capacidade}, ocupação atual: ${endereco.ocupado}, tentativa: +${request.quantidade}.`,
      );
    }

    const produto = await this.productRepository.findById(lote.produtoId);
    if (produto) {
      if (produto.ativo === false) {
        throw new DomainException(
          'Produto inativo. Armazenagem não permitida.',
        );
      }
      if (produto.tipoZonaRequerida !== endereco.tipoZona) {
        throw new DomainException(
          `RN-ARM-003: Incompatibilidade térmica. Produto requer zona ${produto.tipoZonaRequerida}, mas o endereço é ${endereco.tipoZona}.`,
        );
      }
    }

    return await this.unitOfWork.execute(async (ctx) => {
      // 1. Ordem global determinística de locks: Lote -> Endereco -> ChainPointer
      await ctx.lockForUpdate('Lote', request.loteId);
      await ctx.lockForUpdate('Endereco', request.enderecoDestinoId);

      // 2. Releitura e revalidação pós-lock do Lote
      const loteAtual = await ctx.loteRepository.findById(request.loteId);
      if (!loteAtual) {
        throw new NotFoundException('Lote não encontrado.');
      }

      if (loteAtual.ativo === false) {
        throw new DomainException('Não é possível movimentar um lote inativo.');
      }

      if (loteAtual.emInventario) {
        throw new DomainException(
          'RN-INV-006: Lote bloqueado para contagem de inventário.',
        );
      }

      // 3. Cálculo da pendência real ADR-001 sob lock
      const movs = await ctx.movementRepository.findByLote(loteAtual.id);
      const pendenteAtual = calcularPendenteAdr001(loteAtual.quantidade, movs);

      if (request.quantidade > pendenteAtual) {
        throw new DomainException(
          `Quantidade excede o saldo pendente de armazenagem. Pendente: ${pendenteAtual}, Solicitado: ${request.quantidade}.`,
        );
      }

      // 4. Releitura e revalidação pós-lock do Endereço e Produto
      const enderecoAtual = await ctx.addressRepository.findById(
        request.enderecoDestinoId,
      );
      if (!enderecoAtual) {
        throw new NotFoundException('Endereço de destino não encontrado.');
      }

      if (enderecoAtual.ativo === false) {
        throw new DomainException(
          'Endereço de destino inativo. Armazenagem não permitida.',
        );
      }

      if (enderecoAtual.bloqueado) {
        throw new DomainException(
          'RN-INV-006: Endereço bloqueado para contagem de inventário.',
        );
      }

      if (
        roundKg(enderecoAtual.ocupado + request.quantidade) >
        enderecoAtual.capacidade
      ) {
        throw new DomainException(
          `RN-ARM-001: Capacidade excedida. Endereço suporta ${enderecoAtual.capacidade}, ocupação atual: ${enderecoAtual.ocupado}, tentativa: +${request.quantidade}.`,
        );
      }

      const produtoAtual = await ctx.produtoRepository.findById(
        loteAtual.produtoId,
      );
      if (produtoAtual) {
        if (produtoAtual.ativo === false) {
          throw new DomainException(
            'Produto inativo. Armazenagem não permitida.',
          );
        }
        if (produtoAtual.tipoZonaRequerida !== enderecoAtual.tipoZona) {
          throw new DomainException(
            `RN-ARM-003: Incompatibilidade térmica. Produto requer zona ${produtoAtual.tipoZonaRequerida}, mas o endereço é ${enderecoAtual.tipoZona}.`,
          );
        }
      }

      // 5. Atualização atômica da ocupação via delta antes de ChainPointer
      await ctx.addressRepository.updateOcupacaoDelta(
        enderecoAtual.id,
        request.quantidade,
      );

      // 6. Registro da movimentação ARMAZENAGEM por último (adquire lock de ChainPointer)
      return await ctx.movementRepository.create({
        tipo: 'ARMAZENAGEM',
        loteId: loteAtual.id,
        quantidade: request.quantidade,
        motivo: 'Putaway / Armazenagem',
        enderecoOrigemId: null,
        enderecoDestinoId: enderecoAtual.id,
        usuarioId: request.usuarioId,
      });
    });
  }
}
