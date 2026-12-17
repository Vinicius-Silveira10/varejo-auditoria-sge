export interface Produto {
  id: number;
  sku: string;
  descricao: string;
  categoria: string;
  perecivel: boolean;
  tipoZonaRequerida: string;
  custoMedio: number;
  ativo: boolean;
  curvaAbc: string;
  estoqueMinimo?: number | null;
}

export interface ListProductsFilter {
  search?: string;
  ativo?: boolean;
  page: number;
  limit: number;
}

export interface IProductRepository {
  create(
    data: Omit<Produto, 'id' | 'custoMedio' | 'ativo' | 'curvaAbc'>,
  ): Promise<Produto>;
  findById(id: number): Promise<Produto | null>;
  findBySku(sku: string): Promise<Produto | null>;
  updateCustoMedio(id: number, novoCusto: number): Promise<Produto>;
  updateCurvaAbc(id: number, curva: string): Promise<Produto>;
  updateCurvaAbcBatch?(ids: number[], curva: string): Promise<void>;
  disable(id: number): Promise<Produto>;
  findAll(): Promise<Produto[]>;
  findPaginated?(
    filter: ListProductsFilter,
  ): Promise<{ data: Produto[]; total: number }>;
  getRupturesKpi(): Promise<{
    totalCurvaA: number;
    rupturasCurvaA: number;
    porcentagem: number;
  }>;
}
