import {
  Endereco,
  IAddressRepository,
} from '../../interfaces/repositories/i-address.repository';
import { roundKg } from '../../domain/utils/quantity.util';

export interface AddressListItem extends Endereco {
  disponivel: number;
}

export interface ListAddressesParams {
  search?: string;
  ativo?: boolean;
  page?: number;
  limit?: number;
}

export interface PaginatedAddressesResult {
  data: AddressListItem[];
  total: number;
  page: number;
  limit: number;
}

export class ListAddressesUseCase {
  constructor(private readonly addressRepository: IAddressRepository) {}

  private enrich(address: Endereco): AddressListItem {
    return {
      ...address,
      capacidade: roundKg(address.capacidade),
      ocupado: roundKg(address.ocupado),
      disponivel: roundKg(Math.max(0, address.capacidade - address.ocupado)),
    };
  }

  async execute(
    params: ListAddressesParams,
  ): Promise<PaginatedAddressesResult> {
    const safePage = Math.max(1, params.page ?? 1);
    const safeLimit = Math.min(Math.max(1, params.limit ?? 20), 100);
    const ativoFilter = params.ativo !== undefined ? params.ativo : true;
    const trimmedSearch = params.search?.trim() || undefined;

    if (typeof this.addressRepository.findPaginated === 'function') {
      const { data, total } = await this.addressRepository.findPaginated({
        search: trimmedSearch,
        ativo: ativoFilter,
        page: safePage,
        limit: safeLimit,
      });
      return {
        data: data.map((a) => this.enrich(a)),
        total,
        page: safePage,
        limit: safeLimit,
      };
    }

    const all = await this.addressRepository.findAll();
    const skip = (safePage - 1) * safeLimit;
    return {
      data: all.slice(skip, skip + safeLimit).map((a) => this.enrich(a)),
      total: all.length,
      page: safePage,
      limit: safeLimit,
    };
  }
}
