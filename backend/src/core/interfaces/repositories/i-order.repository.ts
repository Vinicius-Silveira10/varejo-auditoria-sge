export interface ItemPedido {
  id: number;
  pedidoId: number;
  produtoId: number;
  loteId?: number | null;
  quantidadeSolicitada: number;
  quantidadeSeparada: number;
  produto?: {
    id: number;
    sku: string;
    descricao: string;
  };
  lote?: {
    id: number;
    numeroLote: string;
    validade: Date | null;
  } | null;
}

export interface PedidoExpedicao {
  id: number;
  codigoPedido: string;
  status: string;
  valorTotal: number;
  clienteId?: number | null;
  destino?: string | null;
  cliente?: {
    id: number;
    nome: string;
    documento: string | null;
    cidade: string | null;
  } | null;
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

  deletePendingOrder?(id: number): Promise<void>;
}
