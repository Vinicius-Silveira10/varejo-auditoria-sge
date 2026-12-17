export interface Endereco {
  id: number;
  codigo: string;
  zona: string;
  tipoZona: string;
  capacidade: number;
  ocupado: number;
  ativo: boolean;
  bloqueado: boolean;
}

export interface ListAddressesFilter {
  search?: string;
  ativo?: boolean;
  page: number;
  limit: number;
}

export interface IAddressRepository {
  create(
    data: Omit<Endereco, 'id' | 'ocupado' | 'ativo' | 'bloqueado'>,
  ): Promise<Endereco>;
  findById(id: number): Promise<Endereco | null>;
  findByCodigo(codigo: string): Promise<Endereco | null>;
  findAvailableByZona(tipoZona: string): Promise<Endereco[]>;
  disable(id: number): Promise<Endereco>;
  updateOcupacao(id: number, novaOcupacao: number): Promise<Endereco>;
  updateOcupacaoDelta(id: number, delta: number): Promise<Endereco>;
  findAll(): Promise<Endereco[]>;
  findPaginated?(
    filter: ListAddressesFilter,
  ): Promise<{ data: Endereco[]; total: number }>;
  bloquear(id: number): Promise<Endereco>;
  desbloquear(id: number): Promise<Endereco>;
  aggregateOccupationByZone(): Promise<
    Array<{
      tipoZona: string;
      capacidadeTotal: number;
      ocupacaoTotal: number;
    }>
  >;
}
