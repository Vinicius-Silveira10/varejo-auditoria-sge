import { Module } from '@nestjs/common';
import { OrderController } from './controllers/order.controller';
import { CloseOrderUseCase } from '../../core/use-cases/order/close-order.use-case';
import { VerifyOrderUseCase } from '../../core/use-cases/order/verify-order.use-case';
import { CreateOrderUseCase } from '../../core/use-cases/order/create-order.use-case';
import { PickOrderUseCase } from '../../core/use-cases/order/pick-order.use-case';
import { DispatchOrderUseCase } from '../../core/use-cases/order/dispatch-order.use-case';
import { CancelOrderUseCase } from '../../core/use-cases/order/cancel-order.use-case';
import { GetOtifDashboardUseCase } from '../../core/use-cases/order/get-otif-dashboard.use-case';
import { ListPendingOrdersUseCase } from '../../core/use-cases/order/list-pending-orders.use-case';
import { IOrderRepository } from '../../core/interfaces/repositories/i-order.repository';
import { IBatchRepository } from '../../core/interfaces/repositories/i-batch.repository';
import { IProductRepository } from '../../core/interfaces/repositories/i-product.repository';
import { IClientRepository } from '../../core/interfaces/repositories/i-client.repository';
import { IMovementRepository } from '../../core/interfaces/repositories/i-movement.repository';
import { IAddressRepository } from '../../core/interfaces/repositories/i-address.repository';
import { IUnitOfWork } from '../../core/interfaces/repositories/i-unit-of-work';
import { PrismaModule } from '../database/prisma/prisma.module';
import { PrismaOrderRepository } from '../database/prisma/repositories/prisma-order.repository';
import { PrismaBatchRepository } from '../database/prisma/repositories/prisma-batch.repository';
import { PrismaProductRepository } from '../database/prisma/repositories/prisma-product.repository';
import { PrismaMovementRepository } from '../database/prisma/repositories/prisma-movement.repository';

@Module({
  imports: [PrismaModule],
  controllers: [OrderController],
  providers: [
    {
      provide: CloseOrderUseCase,
      useFactory: (orderRepo: IOrderRepository, unitOfWork: IUnitOfWork) => {
        return new CloseOrderUseCase(orderRepo, unitOfWork);
      },
      inject: ['IOrderRepository', 'IUnitOfWork'],
    },
    {
      provide: VerifyOrderUseCase,
      useFactory: (orderRepo: IOrderRepository, unitOfWork: IUnitOfWork) => {
        return new VerifyOrderUseCase(orderRepo, unitOfWork);
      },
      inject: ['IOrderRepository', 'IUnitOfWork'],
    },
    {
      provide: CreateOrderUseCase,
      useFactory: (
        orderRepo: IOrderRepository,
        productRepo: IProductRepository,
        batchRepo: IBatchRepository,
        clientRepo: IClientRepository,
      ) => {
        return new CreateOrderUseCase(
          orderRepo,
          productRepo,
          batchRepo,
          clientRepo,
        );
      },
      inject: [
        'IOrderRepository',
        'IProductRepository',
        'IBatchRepository',
        'IClientRepository',
      ],
    },
    {
      provide: PickOrderUseCase,
      useFactory: (
        orderRepo: PrismaOrderRepository,
        batchRepo: PrismaBatchRepository,
        movRepo: PrismaMovementRepository,
        unitOfWork: IUnitOfWork,
        addressRepo: IAddressRepository,
      ) => {
        return new PickOrderUseCase(orderRepo, batchRepo, movRepo, unitOfWork, addressRepo);
      },
      inject: [
        'IOrderRepository',
        'IBatchRepository',
        'IMovementRepository',
        'IUnitOfWork',
        'IAddressRepository',
      ],
    },
    {
      provide: GetOtifDashboardUseCase,
      useFactory: (orderRepo: IOrderRepository) => {
        return new GetOtifDashboardUseCase(orderRepo);
      },
      inject: ['IOrderRepository'],
    },
    {
      provide: ListPendingOrdersUseCase,
      useFactory: (orderRepo: IOrderRepository) => {
        return new ListPendingOrdersUseCase(orderRepo);
      },
      inject: ['IOrderRepository'],
    },
    {
      provide: DispatchOrderUseCase,
      useFactory: (pickOrderUseCase: PickOrderUseCase) => {
        return new DispatchOrderUseCase(pickOrderUseCase);
      },
      inject: [PickOrderUseCase],
    },
    {
      provide: CancelOrderUseCase,
      useFactory: (
        orderRepo: IOrderRepository,
        movementRepo: IMovementRepository,
        unitOfWork: IUnitOfWork,
      ) => {
        return new CancelOrderUseCase(orderRepo, movementRepo, unitOfWork);
      },
      inject: ['IOrderRepository', 'IMovementRepository', 'IUnitOfWork'],
    },
  ],
})
export class OrderModule {}
