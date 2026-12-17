import { ListAddressesUseCase } from './list-addresses.use-case';
import { IAddressRepository } from '../../interfaces/repositories/i-address.repository';

describe('ListAddressesUseCase (T-029)', () => {
  let addressRepo: jest.Mocked<Required<IAddressRepository>>;
  let useCase: ListAddressesUseCase;

  beforeEach(() => {
    addressRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      findByCodigo: jest.fn(),
      findAvailableByZona: jest.fn(),
      disable: jest.fn(),
      updateOcupacao: jest.fn(),
      updateOcupacaoDelta: jest.fn(),
      findAll: jest.fn(),
      findPaginated: jest.fn(),
      bloquear: jest.fn(),
      desbloquear: jest.fn(),
      aggregateOccupationByZone: jest.fn(),
    };
    useCase = new ListAddressesUseCase(addressRepo);
  });

  it('deve retornar capacidade, ocupado e disponivel em kg com teto limit <= 100', async () => {
    addressRepo.findPaginated.mockResolvedValue({
      data: [
        {
          id: 1,
          codigo: 'A-01-01',
          zona: 'Zona A',
          tipoZona: 'SECO',
          capacidade: 50,
          ocupado: 12.375,
          ativo: true,
          bloqueado: false,
        },
      ],
      total: 1,
    });

    const res = await useCase.execute({
      search: 'A-01',
      page: 1,
      limit: 500,
    });

    expect(addressRepo.findPaginated.mock.calls[0]?.[0]).toEqual({
      search: 'A-01',
      ativo: true,
      page: 1,
      limit: 100,
    });
    expect(res.data[0]).toMatchObject({
      capacidade: 50,
      ocupado: 12.375,
      disponivel: 37.625,
    });
  });
});
