export interface Cliente {
  id: number;
  nome: string;
  documento: string | null;
  telefone: string | null;
  email: string | null;
  cidade: string | null;
  ativo: boolean;
  criadoEm: Date;
}

export interface CreateClientData {
  nome: string;
  documento?: string | null;
  telefone?: string | null;
  email?: string | null;
  cidade?: string | null;
}

export interface UpdateClientData {
  nome?: string;
  documento?: string | null;
  telefone?: string | null;
  email?: string | null;
  cidade?: string | null;
  ativo?: boolean;
}

export interface ListClientsFilter {
  search?: string;
  ativo?: boolean;
  page: number;
  limit: number;
}

export interface IClientRepository {
  findPaginated(
    filter: ListClientsFilter,
  ): Promise<{ data: Cliente[]; total: number }>;
  findById(id: number): Promise<Cliente | null>;
  findByDocumento(documento: string): Promise<Cliente | null>;
  create(data: CreateClientData): Promise<Cliente>;
  update(id: number, data: UpdateClientData): Promise<Cliente>;
  disable(id: number): Promise<Cliente>;
}
