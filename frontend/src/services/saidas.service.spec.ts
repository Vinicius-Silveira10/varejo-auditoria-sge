import { apiFetch } from '@/lib/api';
import {
  cancelExitOrder,
  createExitOrder,
  dispatchExitOrder,
  generateOrderCode,
  listAvailableBatchesForProduct,
  listClientsForExit,
  listExitOrders,
  listProductsForExit,
} from './saidas.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('saidas.service (T-035)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('generateOrderCode gera codigo no padrao SAI-YYYYMMDD-HHMM', () => {
    const code = generateOrderCode(new Date(2026, 11, 22, 9, 5));
    expect(code).toBe('SAI-20261222-0905');
  });

  it('consulta clientes, produtos e lotes disponiveis por produto', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 1, nome: 'Tintas Fortal' }],
    });
    const clients = await listClientsForExit('Fortal');
    expect(apiFetch).toHaveBeenCalledWith(
      '/clients?search=Fortal&ativo=true&limit=50',
    );
    expect(clients).toHaveLength(1);

    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 10, sku: 'PIG-01', descricao: 'Pigmento Azul', saldoTotal: 12.5 }],
    });
    const products = await listProductsForExit('Azul');
    expect(apiFetch).toHaveBeenCalledWith('/products?search=Azul&limit=50');
    expect(products).toHaveLength(1);

    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 42, numeroLote: 'L-42', quantidade: 5.25 }],
    });
    const batches = await listAvailableBatchesForProduct(10);
    expect(apiFetch).toHaveBeenCalledWith(
      '/batches?produtoId=10&onlyAvailable=true&limit=50',
    );
    expect(batches[0].numeroLote).toBe('L-42');
  });

  it('lista pedidos por status, cria pedido, faz despacho direto e cancela pendente', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 5, codigoPedido: 'SAI-1', status: 'PENDENTE', itens: [] }],
    });
    const orders = await listExitOrders('PENDENTE');
    expect(apiFetch).toHaveBeenCalledWith('/orders?status=PENDENTE&limit=50');
    expect(orders).toHaveLength(1);

    (apiFetch as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: { id: 6, codigoPedido: 'SAI-2', status: 'PENDENTE', itens: [] },
    });
    await createExitOrder({
      codigoPedido: 'SAI-2',
      clienteId: 1,
      destino: 'Fortaleza',
      itens: [{ produtoId: 10, loteId: 42, quantidadeSolicitada: 2.5 }],
    });
    expect(apiFetch).toHaveBeenCalledWith('/orders', {
      method: 'POST',
      body: JSON.stringify({
        codigoPedido: 'SAI-2',
        clienteId: 1,
        destino: 'Fortaleza',
        itens: [{ produtoId: 10, loteId: 42, quantidadeSolicitada: 2.5 }],
      }),
    });

    (apiFetch as jest.Mock).mockResolvedValueOnce({ message: 'ok', data: {} });
    await dispatchExitOrder(6);
    expect(apiFetch).toHaveBeenCalledWith('/orders/6/dispatch', {
      method: 'POST',
    });

    (apiFetch as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: { id: 6, cancelled: true },
    });
    await cancelExitOrder(6);
    expect(apiFetch).toHaveBeenCalledWith('/orders/6', {
      method: 'DELETE',
    });
  });
});
