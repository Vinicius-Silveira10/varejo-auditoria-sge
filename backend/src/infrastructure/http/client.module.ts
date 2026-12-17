import { Module } from '@nestjs/common';
import { ClientController } from './controllers/client.controller';
import {
  CreateClientUseCase,
  DisableClientUseCase,
  ListClientsUseCase,
  UpdateClientUseCase,
} from '../../core/use-cases/client/manage-clients.use-case';
import { IClientRepository } from '../../core/interfaces/repositories/i-client.repository';
import { PrismaModule } from '../database/prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [ClientController],
  providers: [
    {
      provide: ListClientsUseCase,
      useFactory: (clientRepo: IClientRepository) =>
        new ListClientsUseCase(clientRepo),
      inject: ['IClientRepository'],
    },
    {
      provide: CreateClientUseCase,
      useFactory: (clientRepo: IClientRepository) =>
        new CreateClientUseCase(clientRepo),
      inject: ['IClientRepository'],
    },
    {
      provide: UpdateClientUseCase,
      useFactory: (clientRepo: IClientRepository) =>
        new UpdateClientUseCase(clientRepo),
      inject: ['IClientRepository'],
    },
    {
      provide: DisableClientUseCase,
      useFactory: (clientRepo: IClientRepository) =>
        new DisableClientUseCase(clientRepo),
      inject: ['IClientRepository'],
    },
  ],
})
export class ClientModule {}
