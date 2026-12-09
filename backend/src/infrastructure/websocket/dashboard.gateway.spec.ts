import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { DashboardGateway } from './dashboard.gateway';
import { PrismaService } from '../database/prisma/prisma.service';

/**
 * dashboard.gateway.spec.ts
 *
 * Testa a lógica de autenticação do WebSocket Gateway.
 *
 * ESTRATÉGIA TDD:
 * O DashboardGateway só tem lógica real em handleConnection().
 * Criamos mocks de Socket com diferentes combinações de token
 * e verificamos que client.disconnect() é chamado nos casos inválidos
 * e NÃO é chamado nos casos válidos.
 *
 * Para demonstrar RED→GREEN:
 * Os testes testam a lógica de handleConnection isolada com mocks.
 * Se a lógica de validação fosse removida do gateway, os testes falhariam.
 */

// ─── Helper: cria um Socket mock com as propriedades necessárias ────────────
function makeSocket(opts: {
  cookie?: string;
  authToken?: string;
  authorizationHeader?: string;
  id?: string;
}): any {
  return {
    id: opts.id ?? 'test-socket-id',
    handshake: {
      headers: {
        ...(opts.cookie ? { cookie: opts.cookie } : {}),
        ...(opts.authorizationHeader
          ? { authorization: opts.authorizationHeader }
          : {}),
      },
      auth: opts.authToken ? { token: opts.authToken } : {},
    },
    data: {},
    disconnect: jest.fn(),
  };
}

// ─── Helper: gera um JWT válido para testes ─────────────────────────────────
function makeValidToken(
  jwtService: JwtService,
  payload = { sub: 1, email: 'test@sge.com', perfil: 'ADMIN', tokenVersion: 0 },
): string {
  return jwtService.sign(payload, { secret: 'test-secret', expiresIn: '1h' });
}

describe('DashboardGateway — Autenticação WebSocket', () => {
  let gateway: DashboardGateway;
  let jwtService: JwtService;
  let mockPrismaService: { usuario: { findUnique: jest.Mock } };

  let middleware: (socket: any, next: (err?: any) => void) => Promise<void> | void;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'test-secret';

    mockPrismaService = {
      usuario: {
        findUnique: jest.fn().mockImplementation(async ({ where }) => ({
          id: where.id,
          ativo: true,
          tokenVersion: 0,
          perfil: 'ADMIN',
          email: where.id === 1 ? 'cookie@sge.com' : 'test@sge.com',
        })),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardGateway,
        {
          provide: JwtService,
          useValue: new JwtService({ secret: 'test-secret' }),
        },
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    gateway = module.get<DashboardGateway>(DashboardGateway);
    jwtService = module.get<JwtService>(JwtService);

    // Arranjo do Middleware
    const mockServer = { use: jest.fn(), emit: jest.fn() };
    (gateway as any).server = mockServer;
    gateway.afterInit(mockServer as any);
    middleware = mockServer.use.mock.calls[0]?.[0];
  });

  afterEach(() => {
    jest.clearAllMocks();
    delete process.env.JWT_SECRET;
  });

  // ──────────────────────────────────────────────────────────────────────────
  // GRUPO 1 — Rejeições: sem token (nenhuma das três fontes)
  // ──────────────────────────────────────────────────────────────────────────

  describe('Rejeição por ausência de token', () => {
    it('deve rejeitar cliente sem cookie, sem auth.token, sem Authorization header', () => {
      const client = makeSocket({});
      const next = jest.fn();

      middleware(client, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(client.data.user).toBeUndefined();
    });

    it('deve rejeitar cliente com cookie que não contém campo "token="', () => {
      const client = makeSocket({ cookie: 'session=xyz; other=abc' });
      const next = jest.fn();

      middleware(client, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it('deve rejeitar cliente com cookie vazio', () => {
      const client = makeSocket({ cookie: '' });
      const next = jest.fn();

      middleware(client, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // GRUPO 2 — Rejeições: token inválido / expirado / forjado
  // ──────────────────────────────────────────────────────────────────────────

  describe('Rejeição por token inválido', () => {
    it('deve rejeitar cliente com token JWT malformado no cookie', () => {
      const client = makeSocket({ cookie: 'token=isto.nao.e.um.jwt' });
      const next = jest.fn();

      middleware(client, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(client.data.user).toBeUndefined();
    });

    it('deve rejeitar cliente com token JWT assinado com secret DIFERENTE (forjado)', () => {
      const forgedToken = jwtService.sign(
        { sub: 99, email: 'hacker@evil.com', perfil: 'ADMIN' },
        { secret: 'wrong-secret' },
      );
      const client = makeSocket({ authToken: forgedToken });
      const next = jest.fn();

      middleware(client, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it('deve rejeitar cliente com token JWT expirado', () => {
      const expiredToken = jwtService.sign(
        { sub: 1, email: 'test@sge.com', perfil: 'ADMIN' },
        { secret: 'test-secret', expiresIn: '-1s' },
      );
      const client = makeSocket({ authToken: expiredToken });
      const next = jest.fn();

      middleware(client, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it('deve rejeitar cliente com token vazio no campo auth', () => {
      const client = makeSocket({});
      client.handshake.auth = { token: '' };
      const next = jest.fn();

      middleware(client, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // GRUPO 3 — Aceitações: token válido por cada uma das 3 fontes
  // ──────────────────────────────────────────────────────────────────────────

  describe('Aceitação de token válido', () => {
    it('deve aceitar conexão com JWT válido no cookie httpOnly', async () => {
      mockPrismaService.usuario.findUnique.mockResolvedValueOnce({
        ativo: true,
        tokenVersion: 0,
        perfil: 'ADMIN',
        email: 'test@sge.com',
      });
      const token = makeValidToken(jwtService);
      const client = makeSocket({ cookie: `token=${token}` });
      const next = jest.fn();

      await middleware(client, next);

      expect(next).toHaveBeenCalledWith(); // next sem erro
      expect(client.data.user).toBeDefined();
      expect(client.data.user.email).toBe('test@sge.com');
    });

    it('deve aceitar conexão com JWT válido em handshake.auth.token', async () => {
      const token = makeValidToken(jwtService);
      const client = makeSocket({ authToken: token });
      const next = jest.fn();

      await middleware(client, next);

      expect(next).toHaveBeenCalledWith();
      expect(client.data.user).toBeDefined();
      expect(client.data.user.perfil).toBe('ADMIN');
    });

    it('deve aceitar conexão com JWT válido em Authorization header', async () => {
      const token = makeValidToken(jwtService);
      const client = makeSocket({ authorizationHeader: `Bearer ${token}` });
      const next = jest.fn();

      await middleware(client, next);

      expect(next).toHaveBeenCalledWith();
      expect(client.data.user).toBeDefined();
    });

    it('deve priorizar cookie sobre auth.token quando ambos presentes', async () => {
      const validToken = makeValidToken(jwtService, {
        sub: 1,
        email: 'cookie@sge.com',
        perfil: 'ADMIN',
        tokenVersion: 0,
      });
      const otherToken = makeValidToken(jwtService, {
        sub: 2,
        email: 'auth@sge.com',
        perfil: 'OPERADOR',
        tokenVersion: 0,
      });

      const client = makeSocket({
        cookie: `token=${validToken}`,
        authToken: otherToken,
      });
      const next = jest.fn();

      await middleware(client, next);

      expect(next).toHaveBeenCalledWith();
      expect(client.data.user.email).toBe('cookie@sge.com');
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // GRUPO 4 — emitDashboardUpdate
  // ──────────────────────────────────────────────────────────────────────────

  describe('emitDashboardUpdate', () => {
    it('não deve lançar erro se server ainda não foi inicializado', () => {
      // server é undefined antes de afterInit ser chamado
      (gateway as any).server = undefined;

      expect(() => gateway.emitDashboardUpdate('kpi:update', { data: 1 })).not.toThrow();
    });

    it('deve emitir evento dashboard:update ao servidor quando inicializado', () => {
      const mockEmit = jest.fn();
      (gateway as any).server = { emit: mockEmit };

      gateway.emitDashboardUpdate('kpi:update', { valor: 42 });

      expect(mockEmit).toHaveBeenCalledWith('dashboard:update', {
        type: 'kpi:update',
        payload: { valor: 42 },
      });
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // GRUPO 5 — Hardening T-013: token revogado, usuario inativo e JWT_SECRET ausente
  // ──────────────────────────────────────────────────────────────────────────

  describe('Hardening T-013: tokenVersion, ativo e JWT_SECRET', () => {
    const runMiddleware = (client: unknown): Promise<Error | undefined> =>
      new Promise((resolve) => {
        void middleware(client, (err?: Error) => resolve(err));
      });

    it('deve rejeitar token revogado (tokenVersion divergente do banco)', async () => {
      mockPrismaService.usuario.findUnique.mockResolvedValueOnce({
        ativo: true,
        tokenVersion: 2,
        perfil: 'ADMIN',
        email: 'revoked@sge.com',
      });
      const token = makeValidToken(jwtService, {
        sub: 1,
        email: 'revoked@sge.com',
        perfil: 'ADMIN',
        tokenVersion: 0,
      });
      const client = makeSocket({ authToken: token }) as {
        data: { user?: unknown };
      };

      const err = await runMiddleware(client);

      expect(err).toBeInstanceOf(Error);
      expect(client.data.user).toBeUndefined();
    });

    it('deve rejeitar usuario inativo (ativo: false)', async () => {
      mockPrismaService.usuario.findUnique.mockResolvedValueOnce({
        ativo: false,
        tokenVersion: 0,
        perfil: 'ADMIN',
        email: 'inactive@sge.com',
      });
      const token = makeValidToken(jwtService);
      const client = makeSocket({ authToken: token }) as {
        data: { user?: unknown };
      };

      const err = await runMiddleware(client);

      expect(err).toBeInstanceOf(Error);
      expect(client.data.user).toBeUndefined();
    });

    it('deve rejeitar quando usuario nao existe no banco', async () => {
      mockPrismaService.usuario.findUnique.mockResolvedValueOnce(null);
      const token = makeValidToken(jwtService);
      const client = makeSocket({ authToken: token }) as {
        data: { user?: unknown };
      };

      const err = await runMiddleware(client);

      expect(err).toBeInstanceOf(Error);
      expect(client.data.user).toBeUndefined();
    });

    it('deve rejeitar fail-closed quando JWT_SECRET estiver ausente sem consultar banco', async () => {
      const token = makeValidToken(jwtService);
      delete process.env.JWT_SECRET;
      const client = makeSocket({ authToken: token }) as {
        data: { user?: unknown };
      };

      const err = await runMiddleware(client);

      expect(err).toBeInstanceOf(Error);
      expect(mockPrismaService.usuario.findUnique).not.toHaveBeenCalled();
      expect(client.data.user).toBeUndefined();
    });
  });
});
