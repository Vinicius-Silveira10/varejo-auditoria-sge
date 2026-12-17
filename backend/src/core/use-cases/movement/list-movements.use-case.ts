import {
  IMovementRepository,
  RecentMovementItem,
} from '../../interfaces/repositories/i-movement.repository';

export interface ListMovementsParams {
  tipo?: string;
  clienteId?: number;
  page?: number;
  limit?: number;
}

export interface PaginatedMovementsResult {
  data: RecentMovementItem[];
  total: number;
  page: number;
  limit: number;
}

export class ListMovementsUseCase {
  constructor(private readonly movementRepository: IMovementRepository) {}

  async execute(
    params: ListMovementsParams,
  ): Promise<PaginatedMovementsResult> {
    const safePage = Math.max(1, params.page ?? 1);
    const safeLimit = Math.min(Math.max(1, params.limit ?? 20), 100);
    const trimmedTipo = params.tipo?.trim().toUpperCase() || undefined;

    if (typeof this.movementRepository.findRecentPaginated === 'function') {
      const { data, total } = await this.movementRepository.findRecentPaginated(
        {
          tipo: trimmedTipo,
          clienteId: params.clienteId,
          page: safePage,
          limit: safeLimit,
        },
      );
      return {
        data,
        total,
        page: safePage,
        limit: safeLimit,
      };
    }

    const skip = (safePage - 1) * safeLimit;
    const [data, total] = await Promise.all([
      this.movementRepository.findPaginatedOrdered(skip, safeLimit),
      this.movementRepository.countAll(),
    ]);

    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }
}
