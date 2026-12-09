import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../database/prisma/prisma.service';

@Injectable()
@WebSocketGateway({
  maxHttpBufferSize: 64 * 1024,
  pingTimeout: 20_000,
  pingInterval: 25_000,
  cors: {
    origin: (process.env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    credentials: true,
  },
})
export class DashboardGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(DashboardGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  afterInit(server: Server) {
    this.logger.log('Dashboard WebSocket Gateway Initialized');

    server.use((client: Socket, next) => {
      void this.authenticateSocket(client, next);
    });
  }

  private async authenticateSocket(
    client: Socket,
    next: (err?: Error) => void,
  ): Promise<void> {
    let token: string | null = null;

    if (client.handshake.headers.cookie) {
      const cookies = client.handshake.headers.cookie
        .split(';')
        .map((c) => c.trim());
      const tokenCookie = cookies.find((c) => c.startsWith('token='));
      if (tokenCookie) {
        token = tokenCookie.slice('token='.length);
      }
    }

    if (
      !token &&
      typeof client.handshake.auth?.token === 'string' &&
      client.handshake.auth.token
    ) {
      token = client.handshake.auth.token;
    }

    if (!token && typeof client.handshake.headers?.authorization === 'string') {
      const authHeader = client.handshake.headers.authorization;
      if (authHeader.startsWith('Bearer ')) {
        token = authHeader.slice('Bearer '.length).trim();
      }
    }

    if (!token) {
      this.logger.warn(`Client ${client.id} rejected: no JWT token`);
      return next(new Error('Authentication error'));
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      this.logger.error(
        'JWT_SECRET não configurado para autenticação WebSocket',
      );
      return next(new Error('Authentication error'));
    }

    try {
      const payload = this.jwtService.verify<{
        sub: number;
        email?: string;
        perfil?: string;
        tokenVersion?: number;
      }>(token, { secret });

      const user = await this.prisma.usuario.findUnique({
        where: { id: payload.sub },
        select: {
          ativo: true,
          tokenVersion: true,
          perfil: true,
          email: true,
        },
      });

      if (!user || !user.ativo || user.tokenVersion !== payload.tokenVersion) {
        this.logger.warn(
          `Client ${client.id} rejected: inactive or revoked token`,
        );
        return next(new Error('Authentication error'));
      }

      (
        client.data as {
          user?: { userId: number; email: string; perfil: string };
        }
      ).user = {
        userId: payload.sub,
        email: user.email,
        perfil: user.perfil,
      };
      next();
    } catch {
      this.logger.warn(`Client ${client.id} rejected: invalid JWT`);
      next(new Error('Authentication error'));
    }
  }

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id} (user: ${client.data.user?.email})`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  emitDashboardUpdate(type: string, payload?: any) {
    if (this.server) {
      this.server.emit('dashboard:update', { type, payload });
      this.logger.log(`Emitted dashboard:update for event type: ${type}`);
    }
  }
}
