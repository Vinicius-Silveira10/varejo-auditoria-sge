export interface Lote {
  id: number;
  numeroLote: string;
  produtoId: number;
  quantidade: number;
  validade: Date | null;
  ativo: boolean;
  emInventario: boolean;
  notaFiscalId: number | null;
  evidenciaUrl: string | null;
}

export interface BatchProductSummary {
  id: number;
  sku: string;
  descricao: string;
  categoria: string;
  tipoZonaRequerida: string;
}

export interface BatchWithProduct extends Lote {
  produto?: BatchProductSummary;
}

export interface ListBatchesFilter {
  produtoId?: number;
  search?: string;
  onlyAvailable?: boolean;
  page: number;
  limit: number;
}

export interface IBatchRepository {
  create(data: Omit<Lote, 'id'>): Promise<Lote>;
  findById(id: number): Promise<Lote | null>;
  findAvailableByProduct(produtoId: number): Promise<Lote[]>;
  updateQuantidade(id: number, novaQuantidade: number): Promise<Lote>;
  updateQuantidadeDelta(id: number, delta: number): Promise<Lote>;
  updateInventarioStatus(id: number, status: boolean): Promise<Lote>;
  countByNotaFiscal(notaFiscalId: number): Promise<number>;
  findExpiring(days: number): Promise<Lote[]>;
  getDeadStockKpi(): Promise<{
    totalAtivos: number;
    parados90Dias: number;
    porcentagem: number;
  }>;
  findActiveWithBalance(): Promise<Lote[]>;
  findByNumeroLote(numeroLote: string): Promise<Lote | null>;
  sumAvailableQuantitiesByProduct?(): Promise<Map<number, number>>;
  findPaginated?(
    filter: ListBatchesFilter,
  ): Promise<{ data: BatchWithProduct[]; total: number }>;
}
