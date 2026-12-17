import {
  BatchWithProduct,
  IBatchRepository,
} from '../../interfaces/repositories/i-batch.repository';
import {
  IMovementRepository,
  LoteAddressAllocationDetail,
} from '../../interfaces/repositories/i-movement.repository';

export interface BatchAllocationView {
  enderecoId: number;
  codigo?: string;
  zona?: string;
  quantidadeAlocada: number;
}

export interface BatchListItem extends BatchWithProduct {
  alocacoes: BatchAllocationView[];
}

export interface ListBatchesParams {
  produtoId?: number;
  search?: string;
  onlyAvailable?: boolean;
  page?: number;
  limit?: number;
}

export interface PaginatedBatchesResult {
  data: BatchListItem[];
  total: number;
  page: number;
  limit: number;
}

export class ListBatchesUseCase {
  constructor(
    private readonly batchRepository: IBatchRepository,
    private readonly movementRepository: IMovementRepository,
  ) {}

  async execute(params: ListBatchesParams): Promise<PaginatedBatchesResult> {
    const safePage = Math.max(1, params.page ?? 1);
    const safeLimit = Math.min(Math.max(1, params.limit ?? 20), 100);
    const trimmedSearch = params.search?.trim() || undefined;

    let batches: BatchWithProduct[] = [];
    let total = 0;

    if (typeof this.batchRepository.findPaginated === 'function') {
      const paginated = await this.batchRepository.findPaginated({
        produtoId: params.produtoId,
        search: trimmedSearch,
        onlyAvailable: params.onlyAvailable,
        page: safePage,
        limit: safeLimit,
      });
      batches = paginated.data;
      total = paginated.total;
    } else {
      const active = await this.batchRepository.findActiveWithBalance();
      const skip = (safePage - 1) * safeLimit;
      batches = active.slice(skip, skip + safeLimit);
      total = active.length;
    }

    const loteIds = batches.map((b) => b.id);
    const allocationsMap = new Map<number, BatchAllocationView[]>();

    if (loteIds.length > 0) {
      if (
        typeof this.movementRepository.findAllocationsByLotes === 'function'
      ) {
        const rows: LoteAddressAllocationDetail[] =
          await this.movementRepository.findAllocationsByLotes(loteIds);
        for (const row of rows) {
          const list = allocationsMap.get(row.loteId) ?? [];
          list.push({
            enderecoId: row.enderecoId,
            codigo: row.codigo,
            zona: row.zona,
            quantidadeAlocada: row.quantidadeAlocada,
          });
          allocationsMap.set(row.loteId, list);
        }
      } else {
        for (const loteId of loteIds) {
          const allocs =
            await this.movementRepository.findAllocationByLote(loteId);
          allocationsMap.set(
            loteId,
            allocs.map((a) => ({
              enderecoId: a.enderecoId,
              quantidadeAlocada: a.quantidadeAlocada,
            })),
          );
        }
      }
    }

    return {
      data: batches.map((batch) => ({
        ...batch,
        alocacoes: allocationsMap.get(batch.id) ?? [],
      })),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }
}
