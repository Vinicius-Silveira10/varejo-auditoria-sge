import {
  CreateClientUseCase,
  DisableClientUseCase,
  ListClientsUseCase,
  UpdateClientUseCase,
} from './manage-clients.use-case';
import {
  Cliente,
  IClientRepository,
} from '../../interfaces/repositories/i-client.repository';
import {
  ConflictException,
  NotFoundException,
} from '../../exceptions/domain.exception';

describe('Client Use Cases (T-029)', () => {
  let repo: jest.Mocked<IClientRepository>;

  const makeCliente = (overrides: Partial<Cliente> = {}): Cliente => ({
    id: 1,
    nome: 'Tintas Fortal Ltda',
    documento: '12.345.678/0001-99',
    telefone: '(85) 99999-0000',
    email: 'compras@tintasfortal.com.br',
    cidade: 'Fortaleza',
    ativo: true,
    criadoEm: new Date('2026-12-17T00:00:00Z'),
    ...overrides,
  });

  beforeEach(() => {
    repo = {
      findPaginated: jest.fn(),
      findById: jest.fn(),
      findByDocumento: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      disable: jest.fn(),
    };
  });

  it('ListClientsUseCase deve aplicar teto limit <= 100 e encaminhar filtros', async () => {
    const useCase = new ListClientsUseCase(repo);
    const cliente = makeCliente();
    repo.findPaginated.mockResolvedValue({ data: [cliente], total: 1 });

    const res = await useCase.execute({
      search: '  Fortal ',
      ativo: true,
      page: 0,
      limit: 500,
    });

    expect(repo.findPaginated.mock.calls[0]?.[0]).toEqual({
      search: 'Fortal',
      ativo: true,
      page: 1,
      limit: 100,
    });
    expect(res).toEqual({ data: [cliente], total: 1, page: 1, limit: 100 });
  });

  it('CreateClientUseCase deve criar cliente e bloquear documento duplicado com ConflictException', async () => {
    const useCase = new CreateClientUseCase(repo);
    const cliente = makeCliente();

    repo.findByDocumento.mockResolvedValueOnce(null);
    repo.create.mockResolvedValueOnce(cliente);

    const created = await useCase.execute({
      nome: ' Tintas Fortal Ltda ',
      documento: '12.345.678/0001-99',
      cidade: 'Fortaleza',
    });
    expect(created).toEqual(cliente);

    repo.findByDocumento.mockResolvedValueOnce(cliente);
    await expect(
      useCase.execute({
        nome: 'Outro Cliente',
        documento: '12.345.678/0001-99',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('UpdateClientUseCase deve atualizar dados e validar existencia e documento unico', async () => {
    const useCase = new UpdateClientUseCase(repo);
    const current = makeCliente();

    repo.findById.mockResolvedValueOnce(null);
    await expect(useCase.execute(99, { nome: 'X' })).rejects.toBeInstanceOf(
      NotFoundException,
    );

    repo.findById.mockResolvedValueOnce(current);
    repo.findByDocumento.mockResolvedValueOnce(makeCliente({ id: 2 }));
    await expect(
      useCase.execute(1, { documento: '99.999.999/0001-00' }),
    ).rejects.toBeInstanceOf(ConflictException);

    repo.findById.mockResolvedValueOnce(current);
    repo.update.mockResolvedValueOnce(makeCliente({ cidade: 'Caucaia' }));
    const updated = await useCase.execute(1, { cidade: 'Caucaia' });
    expect(updated.cidade).toBe('Caucaia');
  });

  it('DisableClientUseCase deve desativar cliente existente e lançar NotFoundException se ausente', async () => {
    const useCase = new DisableClientUseCase(repo);

    repo.findById.mockResolvedValueOnce(null);
    await expect(useCase.execute(404)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    repo.findById.mockResolvedValueOnce(makeCliente());
    repo.disable.mockResolvedValueOnce(makeCliente({ ativo: false }));
    const disabled = await useCase.execute(1);
    expect(disabled.ativo).toBe(false);
  });
});
