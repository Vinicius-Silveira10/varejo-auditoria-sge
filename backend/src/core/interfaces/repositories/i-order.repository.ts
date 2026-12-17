export interface ItemPedido {
  id: number;
  pedidoId: number;
  produtoId: number;
  loteId?: number | null;
  quantidadeSolicitada: number;
  quantidadeSeparada: number;
}

export interface PedidoExpedicao {
  id: number;
  codigoPedido: string;
  status: string;
  valorTotal: number;
  clienteId?: number | null;
  destino?: string | null;
  conferente1Id: number | null;
  conferente2Id: number | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

// Representação de um Pedido completo com seus itens
export type PedidoExpedicaoWithItems = PedidoExpedicao & {
  itens: ItemPedido[];
};

export interface IOrderRepository {
  create(data: {
    codigoPedido: string;
    valorTotal?: number;
    clienteId?: number | null;
    destino?: string | null;
    itens: Array<{
      produtoId: number;
      loteId?: number | null;
      quantidadeSolicitada: number;
    }>;
  }): Promise<PedidoExpedicaoWithItems>;

  findById(id: number): Promise<PedidoExpedicaoWithItems | null>;

  updateStatus(id: number, status: string): Promise<PedidoExpedicao>;

  updateConferentes(
    id: number,
    conferente1Id: number,
    conferente2Id?: number,
  ): Promise<PedidoExpedicao>;

  findAll(): Promise<PedidoExpedicaoWithItems[]>;

  /** Lista pedidos por status com suporte a paginação offset (Feature Picking) */
  findByStatus(
    status: string,
    page: number,
    limit: number,
  ): Promise<{ data: PedidoExpedicaoWithItems[]; total: number }>;

  /** Atualiza a quantidade separada de um item específico do pedido (GAP-002) */
  updateItemSeparado(
    itemPedidoId: number,
    quantidadeSeparada: number,
  ): Promise<void>;

  countPendingPicking(): Promise<number>;
}
