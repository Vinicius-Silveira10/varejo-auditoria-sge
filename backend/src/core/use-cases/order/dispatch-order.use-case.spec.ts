import { DispatchOrderUseCase } from './dispatch-order.use-case';
import { PickOrderUseCase, PickingResult } from './pick-order.use-case';

describe('DispatchOrderUseCase (T-030)', () => {
  it('deve delegar para PickOrderUseCase em 1 passo atomico com finalStatus EXPEDIDO', async () => {
    const mockResult: PickingResult = {
      pedidoId: 42,
      pickingList: [],
      totalMovimentacoes: 1,
    };
    const executeMock = jest.fn().mockResolvedValue(mockResult);
    const pickOrderUseCase = {
      execute: executeMock,
    } as unknown as PickOrderUseCase;

    const useCase = new DispatchOrderUseCase(pickOrderUseCase);
    const result = await useCase.execute(42, 7);

    expect(executeMock).toHaveBeenCalledWith(42, 7, {
      finalStatus: 'EXPEDIDO',
    });
    expect(result).toEqual(mockResult);
  });
});
