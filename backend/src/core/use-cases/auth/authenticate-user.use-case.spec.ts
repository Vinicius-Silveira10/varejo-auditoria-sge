import { AuthenticateUserUseCase } from './authenticate-user.use-case';
import { IUserRepository } from '../../interfaces/repositories/i-user.repository';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { DomainException } from '../../exceptions/domain.exception';

jest.mock('bcrypt');

describe('AuthenticateUserUseCase', () => {
  let useCase: AuthenticateUserUseCase;
  let mockRepository: jest.Mocked<IUserRepository>;
  let mockJwtService: jest.Mocked<JwtService>;

  beforeEach(() => {
    mockRepository = {
      create: jest.fn(),
      findByEmail: jest.fn(),
      findById: jest.fn(),
      updateUltimoAcesso: jest.fn().mockResolvedValue({} as any),
      disable: jest.fn(),
      updatePassword: jest.fn(),
    };
    mockJwtService = {
      sign: jest.fn().mockReturnValue('mocked-jwt-token'),
    } as any;

    useCase = new AuthenticateUserUseCase(mockRepository, mockJwtService);
    jest.clearAllMocks();
    (bcrypt.hash as jest.Mock).mockResolvedValue('$2b$10$mockedFallbackHash');
  });

  it('deve autenticar um usuario com sucesso e retornar o token', async () => {
    const request = { email: 'admin@test.com', senhaBruta: '123456' };
    const mockUser = {
      id: 1,
      nome: 'Admin',
      email: request.email,
      senha: 'hashed-password',
      perfil: 'ADMIN',
      ativo: true,
      criadoEm: new Date(),
      ultimoAcesso: null,
      tokenVersion: 0,
    };

    mockRepository.findByEmail.mockResolvedValue(mockUser as any);
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);

    const result = await useCase.execute(request);

    expect(mockRepository.findByEmail).toHaveBeenCalledWith(request.email);
    expect(bcrypt.compare).toHaveBeenCalledWith(
      request.senhaBruta,
      mockUser.senha,
    );
    expect(mockJwtService.sign).toHaveBeenCalledWith({
      sub: mockUser.id,
      email: mockUser.email,
      perfil: mockUser.perfil,
      tokenVersion: mockUser.tokenVersion,
    });
    expect(result.accessToken).toBe('mocked-jwt-token');
    expect(result.user.email).toBe(request.email);
  });

  it('deve falhar se o email nao existir', async () => {
    const request = { email: 'wrong@test.com', senhaBruta: '123456' };
    mockRepository.findByEmail.mockResolvedValue(null);

    await expect(useCase.execute(request)).rejects.toBeInstanceOf(DomainException);
    await expect(useCase.execute(request)).rejects.toThrow(
      'RN-USR-002: Credenciais inválidas',
    );
  });

  it('deve falhar se a senha estiver incorreta', async () => {
    const request = { email: 'admin@test.com', senhaBruta: 'wrongpassword' };
    const mockUser = {
      id: 1,
      nome: 'Admin',
      email: request.email,
      senha: 'hashed-password',
      perfil: 'ADMIN',
      ativo: true,
      criadoEm: new Date(),
      ultimoAcesso: null,
      tokenVersion: 0,
    };

    mockRepository.findByEmail.mockResolvedValue(mockUser as any);
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);

    await expect(useCase.execute(request)).rejects.toBeInstanceOf(DomainException);
    await expect(useCase.execute(request)).rejects.toThrow(
      'RN-USR-002: Credenciais inválidas',
    );
  });

  it('deve falhar se o usuario estiver inativo', async () => {
    const request = { email: 'admin@test.com', senhaBruta: '123456' };
    const mockUser = {
      id: 1,
      nome: 'Admin',
      email: request.email,
      senha: 'hashed-password',
      perfil: 'ADMIN',
      ativo: false,
      criadoEm: new Date(),
      ultimoAcesso: null,
      tokenVersion: 0,
    };

    mockRepository.findByEmail.mockResolvedValue(mockUser as any);

    await expect(useCase.execute(request)).rejects.toBeInstanceOf(DomainException);
    await expect(useCase.execute(request)).rejects.toThrow(
      'RN-USR-003: Usuário inativo ou bloqueado',
    );
  });

  it('deve usar bcrypt.hash assincrono em cache compartilhado (sem hashSync) quando AUTH_DUMMY_HASH estiver ausente', async () => {
    const prevDummyHash = process.env.AUTH_DUMMY_HASH;
    delete process.env.AUTH_DUMMY_HASH;
    (
      AuthenticateUserUseCase as unknown as {
        cachedDummyHashPromise: Promise<string> | null;
      }
    ).cachedDummyHashPromise = null;

    const hashMock = bcrypt.hash as jest.Mock;
    const hashSyncMock = bcrypt.hashSync as jest.Mock;
    const compareMock = bcrypt.compare as jest.Mock;
    hashMock.mockResolvedValue('$2b$10$asyncCachedDummyHash');
    compareMock.mockResolvedValue(false);
    mockRepository.findByEmail.mockResolvedValue(null);

    try {
      const [r1, r2] = await Promise.allSettled([
        useCase.execute({ email: 'missing1@test.com', senhaBruta: '123' }),
        useCase.execute({ email: 'missing2@test.com', senhaBruta: '456' }),
      ]);

      expect(r1.status).toBe('rejected');
      expect(r2.status).toBe('rejected');
      expect(hashSyncMock).not.toHaveBeenCalled();
      expect(hashMock).toHaveBeenCalledTimes(1);
      expect(compareMock).toHaveBeenCalledWith(
        '123',
        '$2b$10$asyncCachedDummyHash',
      );
      expect(compareMock).toHaveBeenCalledWith(
        '456',
        '$2b$10$asyncCachedDummyHash',
      );
    } finally {
      if (prevDummyHash !== undefined) {
        process.env.AUTH_DUMMY_HASH = prevDummyHash;
      }
    }
  });
});
