import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { PrismaBatchRepository } from './repositories/prisma-batch.repository';
import { PrismaMovementRepository } from './repositories/prisma-movement.repository';
import { PrismaProductRepository } from './repositories/prisma-product.repository';
import { PrismaAddressRepository } from './repositories/prisma-address.repository';
import { PrismaUserRepository } from './repositories/prisma-user.repository';
import { PrismaAdjustmentRepository } from './repositories/prisma-adjustment.repository';
import { PrismaLogCustoRepository } from './repositories/prisma-log-custo.repository';
import { PrismaInventoryCountRepository } from './repositories/prisma-inventory-count.repository';
import { PrismaNotaFiscalRepository } from './repositories/prisma-nota-fiscal.repository';
import { PrismaOrderRepository } from './repositories/prisma-order.repository';
import { PrismaClientRepository } from './repositories/prisma-client.repository';
import { HashService } from '../../security/hash.service';
import { PrismaUnitOfWork } from './prisma-unit-of-work';

@Global()
@Module({
  providers: [
    PrismaService,
    HashService,
    {
      provide: 'IUnitOfWork',
      useClass: PrismaUnitOfWork,
    },
    {
      provide: 'IBatchRepository',
      useClass: PrismaBatchRepository,
    },
    {
      provide: 'IMovementRepository',
      useClass: PrismaMovementRepository,
    },
    {
      provide: 'IProductRepository',
      useClass: PrismaProductRepository,
    },
    {
      provide: 'IAddressRepository',
      useClass: PrismaAddressRepository,
    },
    {
      provide: 'IUserRepository',
      useClass: PrismaUserRepository,
    },
    {
      provide: 'IAdjustmentRepository',
      useClass: PrismaAdjustmentRepository,
    },
    {
      provide: 'ILogCustoRepository',
      useClass: PrismaLogCustoRepository,
    },
    {
      provide: 'IInventoryCountRepository',
      useClass: PrismaInventoryCountRepository,
    },
    {
      provide: 'INotaFiscalRepository',
      useClass: PrismaNotaFiscalRepository,
    },
    {
      provide: 'IOrderRepository',
      useClass: PrismaOrderRepository,
    },
    {
      provide: 'IClientRepository',
      useClass: PrismaClientRepository,
    },
  ],
  exports: [
    PrismaService,
    HashService,
    'IUnitOfWork',
    'IBatchRepository',
    'IMovementRepository',
    'IProductRepository',
    'IAddressRepository',
    'IUserRepository',
    'IAdjustmentRepository',
    'ILogCustoRepository',
    'IInventoryCountRepository',
    'INotaFiscalRepository',
    'IOrderRepository',
    'IClientRepository',
  ],
})
export class PrismaModule {}
