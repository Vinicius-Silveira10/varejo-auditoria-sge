import {
  IOrderRepository,
  PedidoExpedicao,
} from '../../interfaces/repositories/i-order.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import {
  DomainException,
  NotFoundException,
} from '../../exceptions/domain.exception';
import { isSingleUserMode } from '../../domain/utils/single-user-mode.util';

export interface VerifyOrderRequest {
  pedidoId: number;
  conferente1Id: number;
  conferente2Id?: number;
}

export class VerifyOrderUseCase {
  private readonly LIMIAR_ALTO_VALOR = 10000.0; // Parametrizado como 10 mil para RN-EXP-003

  constructor(
    private readonly orderRepository: IOrderRepository,
    private readonly unitOfWork: IUnitOfWork,
  ) {}

  private validateOrder(
    pedido: PedidoExpedicao | null,
    request: VerifyOrderRequest,
  ): asserts pedido is PedidoExpedicao {
    if (!pedido) {
      throw new NotFoundException(
        `Pedido com ID ${request.pedidoId} não encontrado.`,
      );
    }

    if (pedido.status === 'CONFERIDO' || pedido.status === 'EXPEDIDO') {
      throw new DomainException(`Pedido já está com status ${pedido.status}.`);
    }

    // Validação RN-EXP-003: Conferência dupla seletiva (flexibilizada em SINGLE_USER_MODE=true)
    if (!isSingleUserMode() && pedido.valorTotal >= this.LIMIAR_ALTO_VALOR) {
      if (!request.conferente2Id) {
        throw new DomainException(
          'RN-EXP-003: Pedidos de alto valor (>= 10000) exigem um segundo conferente obrigatório.',
        );
      }

      // Segregation of Duties (SoD) - O segundo conferente não pode ser a mesma pessoa do primeiro
      if (request.conferente1Id === request.conferente2Id) {
        throw new DomainException(
          'RN-EXP-003: O primeiro e o segundo conferente não podem ser a mesma pessoa.',
        );
      }
    }
  }

  async execute(request: VerifyOrderRequest): Promise<PedidoExpedicao> {
    // Pré-checagem fail-fast fora do UnitOfWork
    const pedido = await this.orderRepository.findById(request.pedidoId);
    this.validateOrder(pedido, request);

    return await this.unitOfWork.execute(async (ctx) => {
      await ctx.lockForUpdate('PedidoExpedicao', request.pedidoId);

      const pedidoAtual = await ctx.orderRepository.findById(request.pedidoId);
      this.validateOrder(pedidoAtual, request);

      return await ctx.orderRepository.updateConferentes(
        request.pedidoId,
        request.conferente1Id,
        request.conferente2Id,
      );
    });
  }
}
