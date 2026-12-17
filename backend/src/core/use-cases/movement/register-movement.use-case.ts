import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import {
  IMovementRepository,
  Movimentacao,
} from '../../interfaces/repositories/i-movement.repository';
import { IAddressRepository } from '../../interfaces/repositories/i-address.repository';
import { IProductRepository } from '../../interfaces/repositories/i-product.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import { DomainException, NotFoundException } from '../../exceptions/domain.exception';
import { roundKg } from '../../domain/utils/quantity.util';

export class RegisterMovementUseCase {
  constructor(
    private readonly batchRepository: IBatchRepository,
    private readonly movementRepository: IMovementRepository,
    private readonly addressRepository: IAddressRepository,
    private readonly productRepository: IProductRepository,
    private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute(
    data: Omit<Movimentacao, 'id' | 'criadoEm' | 'hash' | 'previousHash'>,
  ): Promise<Movimentacao> {
    const isEntrada = data.tipo === 'ENTRADA';
    const isSaidaOuExpedicao =
      data.tipo === 'SAIDA' || data.tipo === 'EXPEDICAO';
    const isInventarioOuAjuste =
      data.tipo === 'INVENTARIO' || data.tipo === 'AJUSTE';
    const afetaOcupacao = isEntrada || isSaidaOuExpedicao;

    // Fallback para tipos não mapeados (registro sem efeito no saldo — apenas auditoria)
    if (!isEntrada && !isSaidaOuExpedicao && !isInventarioOuAjuste) {
      return await this.movementRepository.create(data);
    }

    // Pré-checagens fail-fast (nunca reutilizar quantidade/ocupado lidos fora do lock)
    // RN-MOV-001: Validação de Rastreabilidade (Origem/Destino Obrigatórios e distintos)
    if (isSaidaOuExpedicao && !data.enderecoOrigemId) {
      throw new DomainException(
        'RN-MOV-001: Movimentação de saída exige um endereço de origem válido.',
      );
    }

    if (isEntrada && !data.enderecoDestinoId) {
      throw new DomainException(
        'RN-MOV-001: Movimentação de entrada exige um endereço de destino válido.',
      );
    }

    if (
      data.enderecoOrigemId &&
      data.enderecoDestinoId &&
      data.enderecoOrigemId === data.enderecoDestinoId
    ) {
      throw new DomainException(
        'RN-MOV-001: Endereço de origem e destino não podem ser iguais.',
      );
    }

    if (afetaOcupacao && data.quantidade <= 0) {
      throw new DomainException(
        'RN-MOV-001: Quantidade da movimentação deve ser maior que zero.',
      );
    }

    const deltaLote = isEntrada
      ? data.quantidade
      : isSaidaOuExpedicao
        ? -data.quantidade
        : data.quantidade;

    // Pré-checagem fail-fast de Lote ANTES de Endereco (preservando compatibilidade de testes)
    const lotePreCheck = await this.batchRepository.findById(data.loteId);
    if (!lotePreCheck) {
      throw new NotFoundException('Lote não encontrado.');
    }

    if (lotePreCheck.ativo === false) {
      throw new DomainException('Lote inativo. Movimentação não permitida.');
    }

    if (lotePreCheck.emInventario) {
      throw new DomainException(
        'RN-INV-006: Lote bloqueado para contagem de inventário. Todas as movimentações estão suspensas.',
      );
    }

    if (roundKg(lotePreCheck.quantidade + deltaLote) < 0) {
      throw new DomainException(
        'RN-TRV-002: Saldo insuficiente para a movimentação.',
      );
    }

    // Pré-checagem fail-fast de Endereço(s) e Produto (sem reutilizar saldo/ocupação na escrita)
    if (data.enderecoOrigemId) {
      const origemPreCheck = await this.addressRepository.findById(
        data.enderecoOrigemId,
      );
      if (!origemPreCheck) {
        throw new NotFoundException('Endereço de origem não encontrado.');
      }
      if (origemPreCheck.ativo === false) {
        throw new DomainException(
          'Endereço de origem inativo. Movimentação não permitida.',
        );
      }
      if (origemPreCheck.bloqueado) {
        throw new DomainException(
          'RN-INV-006: Endereço de origem bloqueado para contagem de inventário. Movimentações de saída suspensas neste endereço.',
        );
      }
    }

    if (data.enderecoDestinoId) {
      const destinoPreCheck = await this.addressRepository.findById(
        data.enderecoDestinoId,
      );
      if (!destinoPreCheck) {
        throw new NotFoundException('Endereço de destino não encontrado.');
      }
      if (destinoPreCheck.ativo === false) {
        throw new DomainException(
          'Endereço de destino inativo. Movimentação não permitida.',
        );
      }
      if (destinoPreCheck.bloqueado) {
        throw new DomainException(
          'RN-INV-006: Endereço bloqueado para contagem de inventário. Movimentações de entrada suspensas neste endereço.',
        );
      }
      if (
        afetaOcupacao &&
        roundKg(destinoPreCheck.ocupado + data.quantidade) >
          destinoPreCheck.capacidade
      ) {
        throw new DomainException(
          `RN-ARM-001: Capacidade excedida. Endereço ${destinoPreCheck.codigo} suporta ${destinoPreCheck.capacidade}, ocupação atual: ${destinoPreCheck.ocupado}, tentativa: +${data.quantidade}.`,
        );
      }

      const produtoPreCheck = await this.productRepository.findById(
        lotePreCheck.produtoId,
      );
      if (produtoPreCheck) {
        if (produtoPreCheck.ativo === false) {
          throw new DomainException(
            'Produto inativo. Movimentação para endereço de destino não permitida.',
          );
        }
        if (produtoPreCheck.tipoZonaRequerida !== destinoPreCheck.tipoZona) {
          throw new DomainException(
            `RN-ARM-003: Incompatibilidade térmica. Produto requer zona ${produtoPreCheck.tipoZonaRequerida}, mas o endereço é ${destinoPreCheck.tipoZona}.`,
          );
        }
      }
    }

    // Execução atômica sob locks determinísticos (ordem global: Lote -> Endereco(s) id ASC -> ChainPointer)
    return await this.unitOfWork.execute(async (ctx) => {
      // 1. Locks na ordem global determinística
      await ctx.lockForUpdate('Lote', data.loteId);

      const uniqueEnderecoIds = [
        ...new Set(
          [data.enderecoOrigemId, data.enderecoDestinoId].filter(
            (id): id is number => typeof id === 'number' && id > 0,
          ),
        ),
      ].sort((a, b) => a - b);

      for (const enderecoId of uniqueEnderecoIds) {
        await ctx.lockForUpdate('Endereco', enderecoId);
      }

      // 2. Releitura pós-lock e validações atômicas de Lote
      const loteAtual = await ctx.loteRepository.findById(data.loteId);
      if (!loteAtual) {
        throw new NotFoundException('Lote não encontrado.');
      }

      if (loteAtual.ativo === false) {
        throw new DomainException('Lote inativo. Movimentação não permitida.');
      }

      if (loteAtual.emInventario) {
        throw new DomainException(
          'RN-INV-006: Lote bloqueado para contagem de inventário. Todas as movimentações estão suspensas.',
        );
      }

      if (roundKg(loteAtual.quantidade + deltaLote) < 0) {
        throw new DomainException(
          'RN-TRV-002: Saldo insuficiente para a movimentação.',
        );
      }

      if (data.tipo === 'EXPEDICAO') {
        const lotesDisponiveis =
          await ctx.loteRepository.findAvailableByProduct(loteAtual.produtoId);

        // RN-EXP-001: Lotes sem validade têm prioridade MÍNIMA (saem por último)
        const olderBatch = lotesDisponiveis.find((l) => {
          if (l.id === loteAtual.id) return false;
          if (l.validade && !loteAtual.validade) return true;
          if (l.validade && loteAtual.validade) {
            return l.validade.getTime() < loteAtual.validade.getTime();
          }
          return false;
        });

        if (olderBatch) {
          throw new DomainException(
            'RN-EXP-001: Violação de FEFO. Existe um lote com validade mais próxima a expirar.',
          );
        }
      }

      // 3. Releitura pós-lock e validações atômicas de endereço de origem
      if (data.enderecoOrigemId) {
        const origemAtual = await ctx.addressRepository.findById(
          data.enderecoOrigemId,
        );
        if (!origemAtual) {
          throw new NotFoundException('Endereço de origem não encontrado.');
        }
        if (origemAtual.ativo === false) {
          throw new DomainException(
            'Endereço de origem inativo. Movimentação não permitida.',
          );
        }
        if (origemAtual.bloqueado) {
          throw new DomainException(
            'RN-INV-006: Endereço de origem bloqueado para contagem de inventário. Movimentações de saída suspensas neste endereço.',
          );
        }
        if (
          afetaOcupacao &&
          roundKg(origemAtual.ocupado - data.quantidade) < 0
        ) {
          throw new DomainException(
            `RN-ARM-001: Ocupação insuficiente no endereço de origem ${origemAtual.codigo}. Ocupação atual: ${origemAtual.ocupado}, tentativa: -${data.quantidade}.`,
          );
        }
      }

      // 4. Releitura pós-lock e validações atômicas de endereço de destino e produto
      if (data.enderecoDestinoId) {
        const destinoAtual = await ctx.addressRepository.findById(
          data.enderecoDestinoId,
        );
        if (!destinoAtual) {
          throw new NotFoundException('Endereço de destino não encontrado.');
        }
        if (destinoAtual.ativo === false) {
          throw new DomainException(
            'Endereço de destino inativo. Movimentação não permitida.',
          );
        }
        if (destinoAtual.bloqueado) {
          throw new DomainException(
            'RN-INV-006: Endereço bloqueado para contagem de inventário. Movimentações de entrada suspensas neste endereço.',
          );
        }
        if (
          afetaOcupacao &&
          roundKg(destinoAtual.ocupado + data.quantidade) >
            destinoAtual.capacidade
        ) {
          throw new DomainException(
            `RN-ARM-001: Capacidade excedida. Endereço ${destinoAtual.codigo} suporta ${destinoAtual.capacidade}, ocupação atual: ${destinoAtual.ocupado}, tentativa: +${data.quantidade}.`,
          );
        }

        const produtoAtual = await ctx.produtoRepository.findById(
          loteAtual.produtoId,
        );
        if (produtoAtual) {
          if (produtoAtual.ativo === false) {
            throw new DomainException(
              'Produto inativo. Movimentação para endereço de destino não permitida.',
            );
          }
          if (produtoAtual.tipoZonaRequerida !== destinoAtual.tipoZona) {
            throw new DomainException(
              `RN-ARM-003: Incompatibilidade térmica. Produto requer zona ${produtoAtual.tipoZonaRequerida}, mas o endereço é ${destinoAtual.tipoZona}.`,
            );
          }
        }
      }

      // 5. Atualizações atômicas via delta
      const loteDb = await ctx.loteRepository.updateQuantidadeDelta(
        loteAtual.id,
        deltaLote,
      );
      if (loteDb && loteDb.quantidade < 0) {
        throw new DomainException(
          'RN-TRV-002: Saldo insuficiente no lote após tentar movimentar.',
        );
      }

      if (afetaOcupacao && data.enderecoOrigemId) {
        await ctx.addressRepository.updateOcupacaoDelta(
          data.enderecoOrigemId,
          -data.quantidade,
        );
      }

      if (afetaOcupacao && data.enderecoDestinoId) {
        await ctx.addressRepository.updateOcupacaoDelta(
          data.enderecoDestinoId,
          data.quantidade,
        );
      }

      // 6. Por último: registrar Movimentação (adquire lock de ChainPointer)
      return await ctx.movementRepository.create(data);
    });
  }
}
