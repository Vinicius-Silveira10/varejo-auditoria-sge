import { apiFetch } from '@/lib/api';
import {
  createAddress,
  createClient,
  createProduct,
  disableAddress,
  disableClient,
  disableProduct,
  formatKg,
  getClientShipments,
  listAddresses,
  listClients,
  listProducts,
  updateClient,
} from './cadastros.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('cadastros.service (T-032)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('formatKg formata valores decimais em pt-BR com ate 3 casas decimais', () => {
    expect(formatKg(12.5)).toBe('12,5 kg');
    expect(formatKg(1.375)).toBe('1,375 kg');
    expect(formatKg(0)).toBe('0 kg');
  });

  it('consome endpoints de produtos (GET, POST com estoqueMinimo, PATCH disable)', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 1, sku: 'PIG-01', saldoTotal: 2.5, estoqueBaixo: true }],
      total: 1,
      page: 1,
      limit: 50,
    });

    const list = await listProducts('pig');
    expect(apiFetch).toHaveBeenCalledWith('/products?search=pig&page=1&limit=50');
    expect(list.data).toHaveLength(1);

    (apiFetch as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: { id: 2 },
    });
    await createProduct({
      sku: 'PIG-02',
      descricao: 'Pigmento Azul',
      categoria: 'Pigmentos',
      perecivel: false,
      tipoZonaRequerida: 'SECO',
      estoqueMinimo: 2.5,
    });
    expect(apiFetch).toHaveBeenCalledWith('/products', {
      method: 'POST',
      body: JSON.stringify({
        sku: 'PIG-02',
        descricao: 'Pigmento Azul',
        categoria: 'Pigmentos',
        perecivel: false,
        tipoZonaRequerida: 'SECO',
        estoqueMinimo: 2.5,
      }),
    });

    (apiFetch as jest.Mock).mockResolvedValueOnce({ data: { id: 2, ativo: false } });
    await disableProduct(2);
    expect(apiFetch).toHaveBeenCalledWith('/products/2/disable', {
      method: 'PATCH',
    });
  });

  it('consome endpoints de clientes (GET, POST, PATCH, disable) e lotes enviados (GET /movements?clienteId=)', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 1, nome: 'Tintas Fortal' }],
      total: 1,
      page: 1,
      limit: 50,
    });
    const clients = await listClients('Fortal');
    expect(apiFetch).toHaveBeenCalledWith(
      '/clients?search=Fortal&ativo=true&page=1&limit=50',
    );
    expect(clients.data).toHaveLength(1);

    (apiFetch as jest.Mock).mockResolvedValueOnce({ data: { id: 3 } });
    await createClient({ nome: 'Novo Cliente', cidade: 'Fortaleza' });
    expect(apiFetch).toHaveBeenCalledWith('/clients', {
      method: 'POST',
      body: JSON.stringify({ nome: 'Novo Cliente', cidade: 'Fortaleza' }),
    });

    (apiFetch as jest.Mock).mockResolvedValueOnce({ data: { id: 3 } });
    await updateClient(3, { cidade: 'Caucaia' });
    expect(apiFetch).toHaveBeenCalledWith('/clients/3', {
      method: 'PATCH',
      body: JSON.stringify({ cidade: 'Caucaia' }),
    });

    (apiFetch as jest.Mock).mockResolvedValueOnce({ data: { id: 3, ativo: false } });
    await disableClient(3);
    expect(apiFetch).toHaveBeenCalledWith('/clients/3/disable', {
      method: 'PATCH',
    });

    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 99, quantidade: 1.375 }],
    });
    const shipments = await getClientShipments(3);
    expect(apiFetch).toHaveBeenCalledWith('/movements?clienteId=3&limit=50');
    expect(shipments).toHaveLength(1);
  });

  it('consome endpoints de enderecos (GET, POST com capacidade decimal kg, PATCH disable)', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 1, codigo: 'A-01', capacidade: 50.5, ocupado: 10.25, disponivel: 40.25 }],
      total: 1,
      page: 1,
      limit: 50,
    });
    const list = await listAddresses('A-01');
    expect(apiFetch).toHaveBeenCalledWith('/addresses?search=A-01&page=1&limit=50');
    expect(list.data[0].disponivel).toBe(40.25);

    (apiFetch as jest.Mock).mockResolvedValueOnce({ data: { id: 2 } });
    await createAddress({ codigo: 'B-01', zona: 'Zona B', capacidade: 75.5 });
    expect(apiFetch).toHaveBeenCalledWith('/addresses', {
      method: 'POST',
      body: JSON.stringify({ codigo: 'B-01', zona: 'Zona B', capacidade: 75.5 }),
    });

    (apiFetch as jest.Mock).mockResolvedValueOnce({ data: { id: 2, ativo: false } });
    await disableAddress(2);
    expect(apiFetch).toHaveBeenCalledWith('/addresses/2/disable', {
      method: 'PATCH',
    });
  });
});
