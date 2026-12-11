import { apiFetch } from '@/lib/api';
import {
  closeOrder,
  createOrder,
  fetchOrders,
  pickOrder,
  verifyOrder,
} from './picking.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('picking.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('busca pedidos por status em GET /orders', async () => {
    const orders = [{ id: 10, status: 'PENDENTE', createdAt: '', itens: [] }];
    (apiFetch as jest.Mock).mockResolvedValue({ data: orders });

    const result = await fetchOrders('PENDENTE', 1, 20);

    expect(apiFetch).toHaveBeenCalledWith(
      '/orders?status=PENDENTE&page=1&limit=20',
    );
    expect(result).toEqual(orders);
  });

  it('retorna array vazio quando data de /orders não for array', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({});

    const result = await fetchOrders('SEPARACAO');

    expect(result).toEqual([]);
  });

  it('envia POST /orders ao chamar createOrder', async () => {
    const payload = {
      codigoPedido: 'PED-100',
      itens: [{ produtoId: 5, quantidadeSolicitada: 10 }],
    };
    (apiFetch as jest.Mock).mockResolvedValue({
      message: 'Pedido criado com sucesso',
      data: { id: 1, ...payload, status: 'PENDENTE', createdAt: '' },
    });

    const result = await createOrder(payload);

    expect(apiFetch).toHaveBeenCalledWith('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    expect(result.data.id).toBe(1);
  });

  it('envia POST /orders/:id/pick ao chamar pickOrder', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({
      message: 'Picking realizado',
      data: {},
    });

    await pickOrder(42);

    expect(apiFetch).toHaveBeenCalledWith('/orders/42/pick', {
      method: 'POST',
    });
  });

  it('envia PATCH /orders/:id/verify ao chamar verifyOrder', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({
      message: 'Conferido',
      data: {},
    });

    await verifyOrder(42, { conferente1Id: 10, conferente2Id: 20 });

    expect(apiFetch).toHaveBeenCalledWith('/orders/42/verify', {
      method: 'PATCH',
      body: JSON.stringify({ conferente1Id: 10, conferente2Id: 20 }),
    });
  });

  it('envia PATCH /orders/:id/close ao chamar closeOrder', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({
      message: 'Expedido',
      data: {},
    });

    await closeOrder(42);

    expect(apiFetch).toHaveBeenCalledWith('/orders/42/close', {
      method: 'PATCH',
    });
  });
});
