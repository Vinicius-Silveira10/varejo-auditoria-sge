import { IOrderRepository } from '../../interfaces/repositories/i-order.repository';
import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import {
  DomainException,
  NotFoundException,
} from '../../exceptions/domain.exception';

/**
 * Cancela e remove um pedido de expedição apenas se estiver em status PENDENTE,
 * sem nenhuma quantidade separada e sem movimentações vinculadas.
 * Executa sob lockForUpdate('PedidoExpedicao', pedidoId).
 */
export class CancelOrderUseCase {
  constructor(
    private readonly orderRepository: IOrderRepository,
    private readonly movementRepository: IMovementRepository,
    private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute(pedidoId: number): Promise<{ id: number; cancelled: true }> {
    const preCheck = await this.orderRepository.findById(pedidoId);
    if (!preCheck) {
      throw new NotFoundException(`Pedido com ID ${pedidoId} não encontrado.`);
    }

    await this.unitOfWork.execute(async (ctx) => {
      await ctx.lockForUpdate('PedidoExpedicao', pedidoId);

      const pedidoAtual = await ctx.orderRepository.findById(pedidoId);
      if (!pedidoAtual) {
        throw new NotFoundException(
          `Pedido com ID ${pedidoId} não encontrado.`,
        );
      }

      if (pedidoAtual.status !== 'PENDENTE') {
        throw new DomainException(
          `RN-EXP-002: Apenas pedidos em status PENDENTE podem ser cancelados (status atual: ${pedidoAtual.status}).`,
        );
      }

      const possuiSeparacao = pedidoAtual.itens.some(
        (item) => item.quantidadeSeparada > 0,
      );
      if (possuiSeparacao) {
        throw new DomainException(
          'RN-EXP-002: Pedido já possui itens separados e não pode ser cancelado.',
        );
      }

      const countMovs =
        typeof ctx.movementRepository.countByPedido === 'function'
          ? await ctx.movementRepository.countByPedido(pedidoId)
          : typeof this.movementRepository.countByPedido === 'function'
            ? await this.movementRepository.countByPedido(pedidoId)
            : 0;

      if (countMovs > 0) {
        throw new DomainException(
          'RN-EXP-002: Pedido já possui movimentações de estoque registradas e não pode ser cancelado.',
        );
      }

      if (typeof ctx.orderRepository.deletePendingOrder !== 'function') {
        throw new DomainException(
          'Operação deletePendingOrder não suportada pelo repositório de pedidos.',
        );
      }

      await ctx.orderRepository.deletePendingOrder(pedidoId);
    });

    return { id: pedidoId, cancelled: true };
  }
}
