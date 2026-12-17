export interface Movimentacao {
  id: number;
  tipo: string;
  loteId: number;
  quantidade: number;
  motivo: string | null;
  enderecoOrigemId: number | null;
  enderecoDestinoId: number | null;
  pedidoId?: number | null;
  usuarioId: number;
  criadoEm: Date;
  hash: string;
  previousHash: string | null;
}

/**
 * Representa a alocação física de um lote em um endereço específico.
 * quantidadeAlocada = SUM(ARMAZENAGEM.quantidade onde enderecoDestinoId = enderecoId)
 *                   - SUM(EXPEDICAO.quantidade onde enderecoOrigemId = enderecoId)
 * Apenas endereços com quantidadeAlocada > 0 são retornados.
 */
export interface LoteAddressAllocation {
  enderecoId: number;
  quantidadeAlocada: number;
}

export interface LoteAddressAllocationDetail extends LoteAddressAllocation {
  loteId: number;
  codigo: string;
  zona: string;
}

export interface RecentMovementItem extends Movimentacao {
  lote?: {
    id: number;
    numeroLote: string;
    produto?: {
      id: number;
      sku: string;
      descricao: string;
    };
  };
  pedido?: {
    id: number;
    codigoPedido: string;
    destino: string | null;
    cliente?: {
      id: number;
      nome: string;
    } | null;
  } | null;
}

export interface ListMovementsFilter {
  tipo?: string;
  clienteId?: number;
  page: number;
  limit: number;
}

export interface IMovementRepository {
  create(
    data: Omit<Movimentacao, 'id' | 'criadoEm' | 'hash' | 'previousHash'>,
    tx?: any,
  ): Promise<Movimentacao>;
  findByLote(loteId: number): Promise<Movimentacao[]>;
  findAllOrdered(): Promise<Movimentacao[]>;
  findPaginatedOrdered(skip: number, take: number): Promise<Movimentacao[]>;
  findCursorOrdered?(afterId: number, take: number): Promise<Movimentacao[]>;
  countAll(): Promise<number>;
  getMovementQuantitiesByProduct(
    dias: number,
  ): Promise<Array<{ produtoId: number; quantidadeTotal: number }>>;
  purgeBefore(date: Date): Promise<number>;
  /**
   * Retorna a posição física atual de um lote, agrupada por endereço.
   * Utilizado pelo PickOrderUseCase para saber de qual(is) endereço(s) decrementar
   * o campo `ocupado` ao expedir, e pelo get-pending-putaway para calcular a pendência.
   */
  findAllocationByLote(loteId: number): Promise<LoteAddressAllocation[]>;
  findAllocationsByLotes?(
    loteIds: number[],
  ): Promise<LoteAddressAllocationDetail[]>;
  findRecentPaginated?(
    filter: ListMovementsFilter,
  ): Promise<{ data: RecentMovementItem[]; total: number }>;
  countByPedido?(pedidoId: number): Promise<number>;
}
