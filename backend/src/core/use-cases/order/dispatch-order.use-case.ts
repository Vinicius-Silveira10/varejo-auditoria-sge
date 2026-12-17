import { PickOrderUseCase, PickingResult } from './pick-order.use-case';

/**
 * Despacho direto em 1 passo atômico (picking + fechamento para EXPEDIDO).
 * Executa sob a mesma transação e hierarquia de locks do PickOrderUseCase.
 */
export class DispatchOrderUseCase {
  constructor(private readonly pickOrderUseCase: PickOrderUseCase) {}

  async execute(pedidoId: number, operadorId: number): Promise<PickingResult> {
    return this.pickOrderUseCase.execute(pedidoId, operadorId, {
      finalStatus: 'EXPEDIDO',
    });
  }
}
