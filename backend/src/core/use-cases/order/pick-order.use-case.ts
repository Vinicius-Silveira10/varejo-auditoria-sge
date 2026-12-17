import { IOrderRepository } from '../../interfaces/repositories/i-order.repository';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';
import { IAddressRepository } from '../../interfaces/repositories/i-address.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import { DomainException, NotFoundException } from '../../exceptions/domain.exception';
import { roundKg } from '../../domain/utils/quantity.util';

export interface PickSuggestion {
  itemPedidoId: number;
  loteId: number;
  numeroLote: string;
  quantidadeSeparada: number;
  validade: Date | null;
}

export interface ItemPicking {
  produtoId: number;
  quantidadeTotalSolicitada: number;
  sugestoes: PickSuggestion[];
}

export interface PickingResult {
  pedidoId: number;
  pickingList: ItemPicking[];
  totalMovimentacoes: number;
}

/**
 * ADR-001: Representa de onde exatamente uma quantidade será retirada durante um pick.
 * - enderecoOrigemId: preenchido quando o estoque está fisicamente alocado num endereço.
 *   null quando o estoque ainda não passou por putaway (cross-docking).
 * - quantidadePegar: a quantidade a retirar deste endereço (ou do cais, se null).
 */
interface PickSource {
  loteId: number;
  itemPedidoId: number;
  quantidadePegar: number;
  enderecoOrigemId: number | null;
}

export interface PickOrderOptions {
  finalStatus?: 'SEPARACAO' | 'EXPEDIDO';
}

export class PickOrderUseCase {
  constructor(
    private readonly orderRepository: IOrderRepository,
    private readonly batchRepository: IBatchRepository,
    private readonly movementRepository: IMovementRepository,
    private readonly unitOfWork: IUnitOfWork,
    private readonly addressRepository: IAddressRepository,
  ) {}

  async execute(
    pedidoId: number,
    operadorId: number,
    options?: PickOrderOptions,
  ): Promise<PickingResult> {
    const finalStatus = options?.finalStatus ?? 'SEPARACAO';
    const pedido = await this.orderRepository.findById(pedidoId);

    if (!pedido) {
      throw new NotFoundException(`Pedido com ID ${pedidoId} não encontrado.`);
    }

    if (pedido.status !== 'PENDENTE') {
      throw new DomainException(
        `RN-EXP-002: Pedido ${pedidoId} não está em status PENDENTE (status atual: ${pedido.status}).`,
      );
    }

    const pickingList: ItemPicking[] = [];
    // Lista plana de operações atômicas a executar na transação
    const pickSources: PickSource[] = [];
    let totalMovimentacoes = 0;

    const produtoEsperadoPorLote = new Map<number, number>();

    for (const item of pedido.itens) {
      let lotesOrdenados;

      if (item.loteId !== undefined && item.loteId !== null) {
        const loteEspecifico = await this.batchRepository.findById(item.loteId);
        if (!loteEspecifico) {
          throw new NotFoundException(
            `Lote com ID ${item.loteId} não encontrado.`,
          );
        }
        if (loteEspecifico.produtoId !== item.produtoId) {
          throw new DomainException(
            `Lote "${loteEspecifico.numeroLote}" (ID ${loteEspecifico.id}) não pertence ao produto ID ${item.produtoId}.`,
          );
        }
        if (loteEspecifico.ativo === false) {
          throw new DomainException(
            `Lote "${loteEspecifico.numeroLote}" (ID ${loteEspecifico.id}) está inativo. Expedição bloqueada.`,
          );
        }
        if (loteEspecifico.emInventario) {
          throw new DomainException(
            `RN-INV-006: Lote "${loteEspecifico.numeroLote}" (ID ${loteEspecifico.id}) bloqueado para contagem de inventário.`,
          );
        }
        produtoEsperadoPorLote.set(loteEspecifico.id, item.produtoId);
        lotesOrdenados = [loteEspecifico];
      } else {
        const lotes = await this.batchRepository.findAvailableByProduct(
          item.produtoId,
        );

        // RN-EXP-001: FEFO — lotes COM validade (mais próximos) primeiro, sem validade por último
        lotesOrdenados = lotes.sort((a, b) => {
          if (!a.validade && !b.validade) return 0;
          if (!a.validade) return 1;
          if (!b.validade) return -1;
          return a.validade.getTime() - b.validade.getTime();
        });
      }

      let quantidadeRestante = roundKg(
        item.quantidadeSolicitada - item.quantidadeSeparada,
      );
      const sugestoes: PickSuggestion[] = [];

      for (const lote of lotesOrdenados) {
        if (quantidadeRestante <= 0) break;

        // RN-EXP-007 (Parte A — segunda linha de defesa):
        // O repositório já filtra lotes vencidos na query (Parte B),
        // mas esta validação protege contra race conditions (TOCTOU)
        // onde o lote pode ter vencido entre a leitura e o processamento.
        if (lote.validade && lote.validade < new Date()) {
          throw new DomainException(
            `RN-EXP-007: Lote "${lote.numeroLote}" (ID ${lote.id}) está vencido ` +
            `(validade: ${lote.validade.toISOString().split('T')[0]}). ` +
            `Expedição de itens vencidos é proibida.`,
          );
        }

        const qtdDoLote = Math.min(lote.quantidade, quantidadeRestante);

        sugestoes.push({
          itemPedidoId: item.id,
          loteId: lote.id,
          numeroLote: lote.numeroLote,
          quantidadeSeparada: qtdDoLote,
          validade: lote.validade,
        });

        // ADR-001: Determinar a posição física do estoque deste lote.
        // Retorna endereços com alocação positiva, ordenados por maior alocado primeiro
        // (estratégia "esvaziar primeiro" — menos fragmentação de endereços).
        const alocacoes = await this.movementRepository.findAllocationByLote(lote.id);

        const totalAlocado = roundKg(
          alocacoes.reduce((acc, a) => acc + a.quantidadeAlocada, 0),
        );

        // Quantidade desta sugestão que precisa ser "desalocada" de endereços físicos.
        // Caso totalAlocado < qtdDoLote, o restante é cross-docking (sem endereço físico).
        let qtdARestirardosEnderecos = Math.min(qtdDoLote, totalAlocado);

        for (const alocacao of alocacoes) {
          if (qtdARestirardosEnderecos <= 0) break;

          const qtdDesteEndereco = Math.min(
            alocacao.quantidadeAlocada,
            qtdARestirardosEnderecos,
          );

          pickSources.push({
            loteId: lote.id,
            itemPedidoId: item.id,
            quantidadePegar: qtdDesteEndereco,
            enderecoOrigemId: alocacao.enderecoId,
          });

          qtdARestirardosEnderecos = roundKg(
            qtdARestirardosEnderecos - qtdDesteEndereco,
          );
        }

        // Estoque em cross-docking (restante que não tinha endereço físico)
        const qtdCrossDocking = roundKg(
          qtdDoLote - Math.min(qtdDoLote, totalAlocado),
        );
        if (qtdCrossDocking > 0) {
          pickSources.push({
            loteId: lote.id,
            itemPedidoId: item.id,
            quantidadePegar: qtdCrossDocking,
            enderecoOrigemId: null,
          });
        }

        quantidadeRestante = roundKg(quantidadeRestante - qtdDoLote);
      }

      if (quantidadeRestante > 0) {
        throw new DomainException(
          `RN-EXP-004: Saldo insuficiente para o produto ID ${item.produtoId} no pedido ${pedido.id}. Faltam ${quantidadeRestante} unidades.`,
        );
      }

      pickingList.push({
        produtoId: item.produtoId,
        quantidadeTotalSolicitada: item.quantidadeSolicitada,
        sugestoes,
      });
    }

    // Efetivação atômica: locks determinísticos, revalidações pós-lock, mutações e ChainPointer por último
    await this.unitOfWork.execute(async (ctx) => {
      // 1. Ordem global determinística de locks:
      //    PedidoExpedicao -> Lote(s) id ASC -> Endereco(s) id ASC -> ChainPointer (movementRepository.create)
      await ctx.lockForUpdate('PedidoExpedicao', pedidoId);

      const uniqueLoteIds = [...new Set(pickSources.map((s) => s.loteId))].sort(
        (a, b) => a - b,
      );
      for (const loteId of uniqueLoteIds) {
        await ctx.lockForUpdate('Lote', loteId);
      }

      const uniqueEnderecoIds = [
        ...new Set(
          pickSources
            .map((s) => s.enderecoOrigemId)
            .filter((id): id is number => id !== null),
        ),
      ].sort((a, b) => a - b);
      for (const enderecoId of uniqueEnderecoIds) {
        await ctx.lockForUpdate('Endereco', enderecoId);
      }

      // 2. Releitura e revalidação pós-lock do Pedido (RN-EXP-002)
      const pedidoAtual = await ctx.orderRepository.findById(pedidoId);
      if (!pedidoAtual) {
        throw new NotFoundException(
          `Pedido com ID ${pedidoId} não encontrado.`,
        );
      }
      if (pedidoAtual.status !== 'PENDENTE') {
        throw new DomainException(
          `RN-EXP-002: Pedido ${pedidoId} não está em status PENDENTE (status atual: ${pedidoAtual.status}).`,
        );
      }

      // Agregar totais planejados por lote, por (lote, endereço), cross-docking e por endereço
      const totalPorLote = new Map<number, number>();
      const porLoteEndereco = new Map<number, Map<number, number>>();
      const crossDockPorLote = new Map<number, number>();
      const decrementoPorEndereco = new Map<number, number>();

      for (const source of pickSources) {
        totalPorLote.set(
          source.loteId,
          roundKg(
            (totalPorLote.get(source.loteId) ?? 0) + source.quantidadePegar,
          ),
        );

        if (source.enderecoOrigemId !== null) {
          let mapaEnd = porLoteEndereco.get(source.loteId);
          if (!mapaEnd) {
            mapaEnd = new Map<number, number>();
            porLoteEndereco.set(source.loteId, mapaEnd);
          }
          mapaEnd.set(
            source.enderecoOrigemId,
            roundKg(
              (mapaEnd.get(source.enderecoOrigemId) ?? 0) +
                source.quantidadePegar,
            ),
          );

          decrementoPorEndereco.set(
            source.enderecoOrigemId,
            roundKg(
              (decrementoPorEndereco.get(source.enderecoOrigemId) ?? 0) +
                source.quantidadePegar,
            ),
          );
        } else {
          crossDockPorLote.set(
            source.loteId,
            roundKg(
              (crossDockPorLote.get(source.loteId) ?? 0) +
                source.quantidadePegar,
            ),
          );
        }
      }

      // 3. Releitura e revalidação pós-lock de cada Lote e suas alocações físicas (ADR-001)
      const agora = new Date();
      for (const loteId of uniqueLoteIds) {
        const loteAtual = await ctx.loteRepository.findById(loteId);
        if (!loteAtual) {
          throw new NotFoundException(`Lote com ID ${loteId} não encontrado.`);
        }
        const produtoEsperado = produtoEsperadoPorLote.get(loteId);
        if (
          produtoEsperado !== undefined &&
          loteAtual.produtoId !== produtoEsperado
        ) {
          throw new DomainException(
            `Lote "${loteAtual.numeroLote}" (ID ${loteAtual.id}) não pertence ao produto ID ${produtoEsperado}.`,
          );
        }
        if (loteAtual.ativo === false) {
          throw new DomainException(
            `Lote "${loteAtual.numeroLote}" (ID ${loteAtual.id}) está inativo. Expedição bloqueada.`,
          );
        }
        if (loteAtual.emInventario) {
          throw new DomainException(
            `RN-INV-006: Lote "${loteAtual.numeroLote}" (ID ${loteAtual.id}) bloqueado para contagem de inventário.`,
          );
        }
        if (loteAtual.validade && loteAtual.validade < agora) {
          throw new DomainException(
            `RN-EXP-007: Lote "${loteAtual.numeroLote}" (ID ${loteAtual.id}) está vencido ` +
              `(validade: ${loteAtual.validade.toISOString().split('T')[0]}). ` +
              `Expedição de itens vencidos é proibida.`,
          );
        }

        const totalDoLote = totalPorLote.get(loteId) ?? 0;
        if (loteAtual.quantidade < totalDoLote) {
          throw new DomainException(
            `RN-TRV-002: Saldo insuficiente no lote ${loteId} (Oversell evitado no commit).`,
          );
        }

        const alocacoesAtuais =
          await ctx.movementRepository.findAllocationByLote(loteId);
        const alocacaoPorEndereco = new Map<number, number>(
          alocacoesAtuais.map((a) => [a.enderecoId, a.quantidadeAlocada]),
        );

        const retiradasFisicas = porLoteEndereco.get(loteId);
        if (retiradasFisicas) {
          for (const [enderecoId, qtdRetirar] of retiradasFisicas.entries()) {
            const alocadoAtual = alocacaoPorEndereco.get(enderecoId) ?? 0;
            if (alocadoAtual < qtdRetirar) {
              throw new DomainException(
                `RN-ARM-001: Alocação física insuficiente do lote ${loteId} no endereço ${enderecoId} (disponível: ${alocadoAtual}, solicitado: ${qtdRetirar}).`,
              );
            }
          }
        }

        const qtdCrossDock = crossDockPorLote.get(loteId) ?? 0;
        if (qtdCrossDock > 0) {
          const totalAlocadoAtual = roundKg(
            alocacoesAtuais.reduce((acc, a) => acc + a.quantidadeAlocada, 0),
          );
          const saldoDocaAtual = roundKg(
            loteAtual.quantidade - totalAlocadoAtual,
          );
          if (saldoDocaAtual < qtdCrossDock) {
            throw new DomainException(
              `RN-ARM-001: Saldo em doca insuficiente para cross-docking do lote ${loteId} (disponível em doca: ${saldoDocaAtual}, solicitado: ${qtdCrossDock}).`,
            );
          }
        }
      }

      // 4. Releitura e revalidação pós-lock de cada Endereço
      for (const enderecoId of uniqueEnderecoIds) {
        const enderecoAtual = await ctx.addressRepository.findById(enderecoId);
        if (!enderecoAtual) {
          throw new NotFoundException(
            `Endereço com ID ${enderecoId} não encontrado.`,
          );
        }
        if (enderecoAtual.ativo === false) {
          throw new DomainException(
            `Endereço ID ${enderecoId} está inativo. Expedição bloqueada.`,
          );
        }
        if (enderecoAtual.bloqueado) {
          throw new DomainException(
            `RN-INV-006: Endereço ID ${enderecoId} bloqueado para contagem de inventário.`,
          );
        }
        const decremento = decrementoPorEndereco.get(enderecoId) ?? 0;
        if (enderecoAtual.ocupado < decremento) {
          throw new DomainException(
            `RN-ARM-001: Ocupação insuficiente no endereço ${enderecoId} (ocupado: ${enderecoAtual.ocupado}, tentativa: -${decremento}).`,
          );
        }
      }

      // 5. Debitar lotes atomicamente (com trava defensiva pós-updateQuantidadeDelta)
      for (const loteId of uniqueLoteIds) {
        const totalDoLote = totalPorLote.get(loteId) ?? 0;
        const loteDb = await ctx.loteRepository.updateQuantidadeDelta(
          loteId,
          -totalDoLote,
        );

        if (loteDb && loteDb.quantidade < 0) {
          throw new DomainException(
            `RN-TRV-002: Saldo insuficiente no lote ${loteId} (Oversell evitado no commit).`,
          );
        }

        if (loteDb && loteDb.validade && loteDb.validade < new Date()) {
          throw new DomainException(
            `RN-EXP-007: Lote "${loteDb.numeroLote}" (ID ${loteDb.id}) venceu durante a operação (TOCTOU interceptado no lock). Expedição bloqueada.`,
          );
        }
      }

      // 6. Decrementar ocupação de cada endereço atomicamente via delta (antes de ChainPointer)
      for (const enderecoId of uniqueEnderecoIds) {
        const decremento = decrementoPorEndereco.get(enderecoId) ?? 0;
        if (decremento > 0) {
          await ctx.addressRepository.updateOcupacaoDelta(
            enderecoId,
            -decremento,
          );
        }
      }

      // 7. Agregar quantidadeSeparada por itemPedidoId (suporta múltiplos lotes por item)
      const separadoPorItem = new Map<number, number>();
      for (const itemPicking of pickingList) {
        for (const sugestao of itemPicking.sugestoes) {
          separadoPorItem.set(
            sugestao.itemPedidoId,
            roundKg(
              (separadoPorItem.get(sugestao.itemPedidoId) ?? 0) +
                sugestao.quantidadeSeparada,
            ),
          );
        }
      }

      for (const [itemPedidoId, qtdAdicional] of separadoPorItem.entries()) {
        const qtdPrevia =
          pedidoAtual.itens.find((i) => i.id === itemPedidoId)
            ?.quantidadeSeparada ?? 0;
        await ctx.orderRepository.updateItemSeparado(
          itemPedidoId,
          roundKg(qtdPrevia + qtdAdicional),
        );
      }

      await ctx.orderRepository.updateStatus(pedidoId, finalStatus);

      // 8. Registrar movimentações de EXPEDICAO por último (adquire lock de ChainPointer)
      for (const source of pickSources) {
        await ctx.movementRepository.create({
          tipo: 'EXPEDICAO',
          loteId: source.loteId,
          quantidade: source.quantidadePegar,
          motivo: `Picking do Pedido #${pedidoId}`,
          enderecoOrigemId: source.enderecoOrigemId, // null para cross-docking
          enderecoDestinoId: null,
          pedidoId,
          usuarioId: operadorId,
        });

        totalMovimentacoes++;
      }
    });

    return {
      pedidoId,
      pickingList,
      totalMovimentacoes,
    };
  }
}
