import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import PutawayPage from './page';
import { apiFetch, getUser } from '@/lib/api';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
  getUser: jest.fn(),
  removeUser: jest.fn(),
  API_URL: 'http://localhost:3333',
}));

const mockPush = jest.fn();
const mockRouter = {
  push: mockPush,
};
jest.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/putaway',
}));

const sampleBatches = [
  {
    loteId: 10,
    numeroLote: 'LOTE-SEC-01',
    produtoId: 50,
    produtoSku: 'SKU-50',
    produtoDescricao: 'Café Torrado 500g',
    quantidadeTotal: 100,
    quantidadePendente: 60,
    validade: '2027-08-10T00:00:00.000Z',
  },
  {
    loteId: 11,
    numeroLote: 'LOTE-REF-02',
    produtoId: 51,
    produtoSku: 'SKU-51',
    produtoDescricao: 'Iogurte Natural',
    quantidadeTotal: 40,
    quantidadePendente: 40,
    validade: null,
  },
];

const sampleSuggestions = [
  {
    enderecoId: 5,
    codigo: 'A-01-01',
    zona: 'ZONA-A',
    tipoZona: 'SECO',
    score: 98,
  },
  {
    enderecoId: 8,
    codigo: 'A-02-03',
    zona: 'ZONA-A',
    tipoZona: 'SECO',
    score: 84,
  },
];

describe('PutawayPage (/putaway)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Operador',
      perfil: 'OPERADOR',
    });
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/batches/pending-putaway') {
        return Promise.resolve({ data: sampleBatches });
      }
      if (endpoint.startsWith('/addresses/suggest-putaway')) {
        return Promise.resolve({
          data: { sugestoes: sampleSuggestions, aviso: '' },
        });
      }
      return Promise.resolve({});
    });
  });

  it('redireciona para /login quando não há usuário autenticado', async () => {
    (getUser as jest.Mock).mockReturnValue(null);

    await act(async () => {
      render(<PutawayPage />);
    });

    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  it('exibe estado loading inicial, fila de lotes pendentes e filtro de busca rápida', async () => {
    let resolvePending!: (value: unknown) => void;
    (apiFetch as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePending = resolve;
        }),
    );

    render(<PutawayPage />);
    expect(screen.getByText('Carregando lotes pendentes...')).toBeInTheDocument();

    await act(async () => {
      resolvePending({ data: sampleBatches });
    });

    expect(
      screen.getByRole('heading', { name: 'Armazenagem' }),
    ).toBeInTheDocument();
    expect(screen.getByText('LOTE-SEC-01')).toBeInTheDocument();
    expect(screen.getByText('Café Torrado 500g')).toBeInTheDocument();
    expect(screen.getByText('LOTE-REF-02')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Busca rápida');
    fireEvent.change(searchInput, { target: { value: 'Iogurte' } });

    expect(screen.queryByText('LOTE-SEC-01')).not.toBeInTheDocument();
    expect(screen.getByText('LOTE-REF-02')).toBeInTheDocument();
  });

  it('trata estado error (com Tentar novamente) e estado empty com link para Recebimento', async () => {
    let shouldFail = true;
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/batches/pending-putaway') {
        if (shouldFail) {
          return Promise.reject(new Error('Falha ao buscar fila'));
        }
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({});
    });

    await act(async () => {
      render(<PutawayPage />);
    });

    await waitFor(() => {
      expect(screen.getByText('Falha ao buscar fila')).toBeInTheDocument();
    });

    shouldFail = false;
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Tentar novamente' }),
      );
    });

    await waitFor(() => {
      expect(
        screen.getByText('Nenhum lote pendente de armazenagem'),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole('link', { name: /Registrar novo lote em Recebimento/i }),
    ).toHaveAttribute('href', '/');
  });

  it('seleciona lote, carrega sugestões, recalcula ao alterar quantidade e efetiva putaway com sucesso', async () => {
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/batches/pending-putaway') {
          return Promise.resolve({ data: sampleBatches });
        }
        if (endpoint.startsWith('/addresses/suggest-putaway')) {
          return Promise.resolve({
            data: { sugestoes: sampleSuggestions, aviso: '' },
          });
        }
        if (endpoint === '/addresses/putaway' && options?.method === 'POST') {
          return Promise.resolve({
            message: 'Lote armazenado com sucesso.',
            data: { ok: true },
          });
        }
        return Promise.resolve({});
      },
    );

    const dispatchSpy = jest.spyOn(window, 'dispatchEvent');

    await act(async () => {
      render(<PutawayPage />);
    });

    const armazenarButtons = screen.getAllByRole('button', {
      name: 'Armazenar',
    });
    await act(async () => {
      fireEvent.click(armazenarButtons[0]);
    });

    expect(apiFetch).toHaveBeenCalledWith(
      '/addresses/suggest-putaway?produtoId=50&quantidade=60',
    );
    expect(screen.getByText('A-01-01')).toBeInTheDocument();

    const sugButton = screen.getByRole('button', { name: /A-01-01/i });
    fireEvent.click(sugButton);
    expect(sugButton).toHaveAttribute('aria-pressed', 'true');
    expect(
      (screen.getByLabelText('Endereço Destino (ID)') as HTMLInputElement)
        .value,
    ).toBe('5');

    fireEvent.change(screen.getByLabelText('Quantidade'), {
      target: { value: '25' },
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Recalcular sugestões' }),
      );
    });
    expect(apiFetch).toHaveBeenCalledWith(
      '/addresses/suggest-putaway?produtoId=50&quantidade=25',
    );

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirmar Armazenagem' }),
      );
    });

    expect(apiFetch).toHaveBeenCalledWith('/addresses/putaway', {
      method: 'POST',
      body: JSON.stringify({
        loteId: 10,
        enderecoDestinoId: 5,
        quantidade: 25,
      }),
    });

    const toastEvent = dispatchSpy.mock.calls.find(
      (call) => call[0].type === 'custom-toast',
    );
    expect(toastEvent).toBeDefined();
    expect(
      screen.getByText('Nenhum lote selecionado'),
    ).toBeInTheDocument();
  });

  it('exibe alerta âmbar quando não há sugestões com aviso e preserva dados ao falhar RN-ARM/RN-INV/RN-TRV', async () => {
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/batches/pending-putaway') {
          return Promise.resolve({ data: [sampleBatches[0]] });
        }
        if (endpoint.startsWith('/addresses/suggest-putaway')) {
          return Promise.resolve({
            data: {
              sugestoes: [],
              aviso: 'Nenhum endereço com capacidade livre na zona compatível.',
            },
          });
        }
        if (endpoint === '/addresses/putaway' && options?.method === 'POST') {
          const parsed = JSON.parse(String(options.body));
          if (parsed.enderecoDestinoId === 99) {
            return Promise.reject(
              new Error(
                'RN-ARM-003: Zona térmica incompatível com o produto.',
              ),
            );
          }
          if (parsed.enderecoDestinoId === 98) {
            return Promise.reject(
              new Error('RN-INV-006: Endereço bloqueado em inventário.'),
            );
          }
          return Promise.reject(
            new Error('RN-TRV-002: Saldo pendente insuficiente.'),
          );
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<PutawayPage />);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Armazenar' }));
    });

    const alertBox = screen.getByRole('alert');
    expect(alertBox).toHaveTextContent(
      'Nenhum endereço com capacidade livre na zona compatível.',
    );

    const enderecoInput = screen.getByLabelText(
      'Endereço Destino (ID)',
    ) as HTMLInputElement;
    const qtdInput = screen.getByLabelText('Quantidade') as HTMLInputElement;

    fireEvent.change(enderecoInput, { target: { value: '99' } });
    fireEvent.change(qtdInput, { target: { value: '20' } });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirmar Armazenagem' }),
      );
    });

    expect(screen.getByText(/RN-ARM-003/)).toBeInTheDocument();
    expect(enderecoInput.value).toBe('99');
    expect(qtdInput.value).toBe('20');

    fireEvent.change(enderecoInput, { target: { value: '98' } });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirmar Armazenagem' }),
      );
    });
    expect(screen.getByText(/RN-INV-006/)).toBeInTheDocument();

    fireEvent.change(enderecoInput, { target: { value: '97' } });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirmar Armazenagem' }),
      );
    });
    expect(screen.getByText(/RN-TRV-002/)).toBeInTheDocument();
  });

  it('valida quantidade acima da pendencia, trata erro em suggest-putaway e limpa selecao ao clicar em Cancelar', async () => {
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/batches/pending-putaway') {
        return Promise.resolve({ data: [sampleBatches[0]] });
      }
      if (endpoint.startsWith('/addresses/suggest-putaway')) {
        return Promise.reject(new Error('Serviço de sugestão indisponível'));
      }
      return Promise.resolve({});
    });

    await act(async () => {
      render(<PutawayPage />);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Armazenar' }));
    });

    expect(
      screen.getByText('Serviço de sugestão indisponível'),
    ).toBeInTheDocument();

    const enderecoInput = screen.getByLabelText('Endereço Destino (ID)');
    const qtdInput = screen.getByLabelText('Quantidade');

    fireEvent.change(enderecoInput, { target: { value: '5' } });
    fireEvent.change(qtdInput, { target: { value: '61' } });

    const form = enderecoInput.closest('form');
    expect(form).not.toBeNull();
    await act(async () => {
      fireEvent.submit(form!);
    });

    expect(
      screen.getByText('A quantidade deve ser maior que 0 e no máximo 60.'),
    ).toBeInTheDocument();
    const postCalls = (apiFetch as jest.Mock).mock.calls.filter(
      (call) => call[0] === '/addresses/putaway',
    );
    expect(postCalls).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByText('Nenhum lote selecionado')).toBeInTheDocument();
  });

  it('aceita quantidade decimal em kg ao efetivar armazenagem (T-038)', async () => {
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/batches/pending-putaway') {
        return Promise.resolve({ data: [sampleBatches[0]] });
      }
      if (endpoint.startsWith('/addresses/suggest-putaway')) {
        return Promise.resolve({ sugestoes: [] });
      }
      if (endpoint === '/addresses/putaway') {
        return Promise.resolve({ message: 'Armazenado' });
      }
      return Promise.resolve({});
    });

    await act(async () => {
      render(<PutawayPage />);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Armazenar' }));
    });

    const enderecoInput = screen.getByLabelText('Endereço Destino (ID)');
    const qtdInput = screen.getByLabelText('Quantidade');
    fireEvent.change(enderecoInput, { target: { value: '5' } });
    fireEvent.change(qtdInput, { target: { value: '12.5' } });

    const form = enderecoInput.closest('form');
    expect(form).not.toBeNull();
    await act(async () => {
      fireEvent.submit(form!);
    });

    expect(apiFetch).toHaveBeenCalledWith(
      '/addresses/putaway',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          loteId: sampleBatches[0].loteId,
          enderecoDestinoId: 5,
          quantidade: 12.5,
        }),
      }),
    );
  });
});
