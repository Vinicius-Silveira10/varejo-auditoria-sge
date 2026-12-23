import {
  IProductRepository,
  Produto,
} from '../../interfaces/repositories/i-product.repository';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import { roundKg } from '../../domain/utils/quantity.util';

export const DEFAULT_MIN_STOCK_KG = 5;

export interface ProductListItem extends Produto {
  saldoTotal: number;
  estoqueMinimo: number | null;
  estoqueBaixo: boolean;
}

export interface ListProductsParams {
  search?: string;
  ativo?: boolean;
  lowStock?: boolean;
  page?: number;
  limit?: number;
}

export interface PaginatedProductsResult {
  data: ProductListItem[];
  total: number;
  page: number;
  limit: number;
}

export class ListProductsUseCase {
  constructor(
    private readonly productRepository: IProductRepository,
    private readonly batchRepository: IBatchRepository,
  ) {}

  private async getSaldosMap(): Promise<Map<number, number>> {
    if (
      typeof this.batchRepository.sumAvailableQuantitiesByProduct === 'function'
    ) {
      return this.batchRepository.sumAvailableQuantitiesByProduct();
    }
    const lotes = await this.batchRepository.findActiveWithBalance();
    const map = new Map<number, number>();
    for (const lote of lotes) {
      map.set(
        lote.produtoId,
        roundKg((map.get(lote.produtoId) ?? 0) + lote.quantidade),
      );
    }
    return map;
  }

  private enrich(
    product: Produto,
    saldos: Map<number, number>,
  ): ProductListItem {
    const saldoTotal = roundKg(saldos.get(product.id) ?? 0);
    const estoqueMinimo = product.estoqueMinimo ?? null;
    const limiar = estoqueMinimo ?? DEFAULT_MIN_STOCK_KG;
    return {
      ...product,
      saldoTotal,
      estoqueMinimo,
      estoqueBaixo: saldoTotal < limiar,
    };
  }

  async execute(params: ListProductsParams): Promise<PaginatedProductsResult> {
    const safePage = Math.max(1, params.page ?? 1);
    const safeLimit = Math.min(Math.max(1, params.limit ?? 20), 100);
    const ativoFilter = params.ativo !== undefined ? params.ativo : true;
    const trimmedSearch = params.search?.trim() || undefined;
    const saldos = await this.getSaldosMap();

    if (params.lowStock === true) {
      // Quando lowStock=true, paginamos em lotes de 100 até cobrir todos os produtos correspondentes
      const allMatching: Produto[] = [];
      if (typeof this.productRepository.findPaginated === 'function') {
        const BATCH_SIZE = 100;
        const MAX_PAGES = 100;
        let currentPage = 1;
        while (currentPage <= MAX_PAGES) {
          const { data: pageData, total } =
            await this.productRepository.findPaginated({
              search: trimmedSearch,
              ativo: ativoFilter,
              page: currentPage,
              limit: BATCH_SIZE,
            });
          allMatching.push(...pageData);
          if (pageData.length < BATCH_SIZE || allMatching.length >= total) {
            break;
          }
          currentPage += 1;
        }
      } else {
        allMatching.push(...(await this.productRepository.findAll()));
      }

      const lowStockItems = allMatching
        .map((p) => this.enrich(p, saldos))
        .filter((item) => item.estoqueBaixo);

      const skip = (safePage - 1) * safeLimit;
      return {
        data: lowStockItems.slice(skip, skip + safeLimit),
        total: lowStockItems.length,
        page: safePage,
        limit: safeLimit,
      };
    }

    if (typeof this.productRepository.findPaginated === 'function') {
      const { data, total } = await this.productRepository.findPaginated({
        search: trimmedSearch,
        ativo: ativoFilter,
        page: safePage,
        limit: safeLimit,
      });
      return {
        data: data.map((p) => this.enrich(p, saldos)),
        total,
        page: safePage,
        limit: safeLimit,
      };
    }

    const fallbackAll = await this.productRepository.findAll();
    const skip = (safePage - 1) * safeLimit;
    return {
      data: fallbackAll
        .slice(skip, skip + safeLimit)
        .map((p) => this.enrich(p, saldos)),
      total: fallbackAll.length,
      page: safePage,
      limit: safeLimit,
    };
  }
}
