import {
  Cliente,
  CreateClientData,
  IClientRepository,
  ListClientsFilter,
  UpdateClientData,
} from '../../interfaces/repositories/i-client.repository';
import {
  ConflictException,
  DomainException,
  NotFoundException,
} from '../../exceptions/domain.exception';

export interface PaginatedClientsResult {
  data: Cliente[];
  total: number;
  page: number;
  limit: number;
}

function normalizeOptionalString(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export class ListClientsUseCase {
  constructor(private readonly clientRepository: IClientRepository) {}

  async execute(params: {
    search?: string;
    ativo?: boolean;
    page?: number;
    limit?: number;
  }): Promise<PaginatedClientsResult> {
    const safePage = Math.max(1, params.page ?? 1);
    const safeLimit = Math.min(Math.max(1, params.limit ?? 20), 100);

    const filter: ListClientsFilter = {
      search: params.search?.trim() || undefined,
      ativo: params.ativo,
      page: safePage,
      limit: safeLimit,
    };

    const { data, total } = await this.clientRepository.findPaginated(filter);
    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }
}

export class CreateClientUseCase {
  constructor(private readonly clientRepository: IClientRepository) {}

  async execute(data: CreateClientData): Promise<Cliente> {
    const nome = data.nome?.trim();
    if (!nome) {
      throw new DomainException('O nome do cliente é obrigatório.');
    }

    const documento = normalizeOptionalString(data.documento) ?? null;
    if (documento) {
      const existing = await this.clientRepository.findByDocumento(documento);
      if (existing) {
        throw new ConflictException(
          `Já existe um cliente cadastrado com o documento "${documento}".`,
        );
      }
    }

    return this.clientRepository.create({
      nome,
      documento,
      telefone: normalizeOptionalString(data.telefone) ?? null,
      email: normalizeOptionalString(data.email) ?? null,
      cidade: normalizeOptionalString(data.cidade) ?? null,
    });
  }
}

export class UpdateClientUseCase {
  constructor(private readonly clientRepository: IClientRepository) {}

  async execute(id: number, data: UpdateClientData): Promise<Cliente> {
    const current = await this.clientRepository.findById(id);
    if (!current) {
      throw new NotFoundException(`Cliente com ID ${id} não encontrado.`);
    }

    const payload: UpdateClientData = {};

    if (data.nome !== undefined) {
      const nome = data.nome.trim();
      if (!nome) {
        throw new DomainException('O nome do cliente não pode ser vazio.');
      }
      payload.nome = nome;
    }

    if (data.documento !== undefined) {
      const documento = normalizeOptionalString(data.documento) ?? null;
      if (documento && documento !== current.documento) {
        const existing = await this.clientRepository.findByDocumento(documento);
        if (existing && existing.id !== id) {
          throw new ConflictException(
            `Já existe um cliente cadastrado com o documento "${documento}".`,
          );
        }
      }
      payload.documento = documento;
    }

    if (data.telefone !== undefined) {
      payload.telefone = normalizeOptionalString(data.telefone) ?? null;
    }
    if (data.email !== undefined) {
      payload.email = normalizeOptionalString(data.email) ?? null;
    }
    if (data.cidade !== undefined) {
      payload.cidade = normalizeOptionalString(data.cidade) ?? null;
    }
    if (data.ativo !== undefined) {
      payload.ativo = data.ativo;
    }

    return this.clientRepository.update(id, payload);
  }
}

export class DisableClientUseCase {
  constructor(private readonly clientRepository: IClientRepository) {}

  async execute(id: number): Promise<Cliente> {
    const current = await this.clientRepository.findById(id);
    if (!current) {
      throw new NotFoundException(`Cliente com ID ${id} não encontrado.`);
    }
    return this.clientRepository.disable(id);
  }
}
