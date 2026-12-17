import {
  IOrderRepository,
  PedidoExpedicaoWithItems,
} from '../../interfaces/repositories/i-order.repository';
import { IProductRepository } from '../../interfaces/repositories/i-product.repository';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import { IClientRepository } from '../../interfaces/repositories/i-client.repository';
import { CreateOrderDto } from '../../../infrastructure/http/dtos/create-order.dto';
import {
  DomainException,
  NotFoundException,
} from '../../exceptions/domain.exception';

export class CreateOrderUseCase {
  constructor(
    private readonly orderRepository: IOrderRepository,
    private readonly productRepository: IProductRepository,
    private readonly batchRepository?: IBatchRepository,
    private readonly clientRepository?: IClientRepository,
  ) {}

  async execute(data: CreateOrderDto): Promise<PedidoExpedicaoWithItems> {
    // Validar cliente opcional (quando clienteId informado)
    if (data.clienteId !== undefined && data.clienteId !== null) {
      if (this.clientRepository) {
        const cliente = await this.clientRepository.findById(data.clienteId);
        if (!cliente) {
          throw new NotFoundException(
            `Cliente com ID ${data.clienteId} não encontrado.`,
          );
        }
        if (!cliente.ativo) {
          throw new DomainException(
            `Cliente "${cliente.nome}" (ID ${cliente.id}) está inativo.`,
          );
        }
      }
    }

    const agora = new Date();

    // Validar produtos e lotes opcionais
    for (const item of data.itens) {
      const produto = await this.productRepository.findById(item.produtoId);
      if (!produto) {
        throw new NotFoundException(
          `Produto com ID ${item.produtoId} não encontrado.`,
        );
      }

      if (item.loteId !== undefined && item.loteId !== null) {
        if (this.batchRepository) {
          const lote = await this.batchRepository.findById(item.loteId);
          if (!lote) {
            throw new NotFoundException(
              `Lote com ID ${item.loteId} não encontrado.`,
            );
          }
          if (lote.produtoId !== item.produtoId) {
            throw new DomainException(
              `Lote "${lote.numeroLote}" (ID ${lote.id}) não pertence ao produto ID ${item.produtoId}.`,
            );
          }
          if (lote.ativo === false) {
            throw new DomainException(
              `Lote "${lote.numeroLote}" (ID ${lote.id}) está inativo.`,
            );
          }
          if (lote.validade && lote.validade < agora) {
            throw new DomainException(
              `RN-EXP-007: Lote "${lote.numeroLote}" (ID ${lote.id}) está vencido. Expedição de itens vencidos é proibida.`,
            );
          }
        }
      }
    }

    const destino = data.destino?.trim() || null;

    return await this.orderRepository.create({
      codigoPedido: data.codigoPedido,
      ...(data.clienteId !== undefined ? { clienteId: data.clienteId } : {}),
      ...(destino !== null ? { destino } : {}),
      itens: data.itens,
    });
  }
}
