import { DisableAddressUseCase } from './disable-address.use-case';
import { IAddressRepository } from '../../interfaces/repositories/i-address.repository';
import { DomainException, NotFoundException } from '../../exceptions/domain.exception';

describe('DisableAddressUseCase', () => {
  let useCase: DisableAddressUseCase;
  let mockRepository: jest.Mocked<IAddressRepository>;

  beforeEach(() => {
    mockRepository = {
      create: jest.fn(),
      findById: jest.fn(),
      findByCodigo: jest.fn(),
      disable: jest.fn(),
      updateOcupacao: jest.fn(),
      updateOcupacaoDelta: jest.fn(),
      findAvailableByZona: jest.fn(),
      findAll: jest.fn(),
      bloquear: jest.fn(),
      desbloquear: jest.fn(),
      aggregateOccupationByZone: jest.fn(),
    };
    useCase = new DisableAddressUseCase(mockRepository);
  });

  it('deve desativar um endereco existente', async () => {
    const mockAddress = {
      id: 1,
      codigo: 'A-01',
      zona: 'Seca',
      tipoZona: 'SECO',
      capacidade: 100,
      ocupado: 0,
      ativo: true,
      bloqueado: false,
    };
    const mockDisabled = { ...mockAddress, ativo: false };

    mockRepository.findById.mockResolvedValue(mockAddress);
    mockRepository.disable.mockResolvedValue(mockDisabled);

    const result = await useCase.execute(1);

    expect(mockRepository.findById).toHaveBeenCalledWith(1);
    expect(mockRepository.disable).toHaveBeenCalledWith(1);
    expect(result.ativo).toBe(false);
  });

  it('deve falhar se o endereco nao for encontrado', async () => {
    mockRepository.findById.mockResolvedValue(null);
    await expect(useCase.execute(99)).rejects.toBeInstanceOf(NotFoundException);
    await expect(useCase.execute(99)).rejects.toThrow(
      'RN-ARM-002: Endereço com ID 99 não encontrado',
    );
  });

  it('deve falhar se o endereco ja estiver desativado', async () => {
    const mockAddress = {
      id: 1,
      codigo: 'A-01',
      zona: 'Seca',
      tipoZona: 'SECO',
      capacidade: 100,
      ocupado: 0,
      ativo: false,
      bloqueado: false,
    };
    mockRepository.findById.mockResolvedValue(mockAddress);

    await expect(useCase.execute(1)).rejects.toBeInstanceOf(DomainException);
    await expect(useCase.execute(1)).rejects.toThrow(
      'RN-ARM-003: O endereço com ID 1 já está desativado',
    );
  });
});

