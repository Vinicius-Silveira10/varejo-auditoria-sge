import { Module } from '@nestjs/common';
import { ProductController } from './controllers/product.controller';
import { RegisterProductUseCase } from '../../core/use-cases/product/register-product.use-case';
import { DisableProductUseCase } from '../../core/use-cases/product/disable-product.use-case';
import { ClassifyAbcUseCase } from '../../core/use-cases/product/classify-abc.use-case';
import { ListProductsUseCase } from '../../core/use-cases/product/list-products.use-case';
import { IProductRepository } from '../../core/interfaces/repositories/i-product.repository';
import { IMovementRepository } from '../../core/interfaces/repositories/i-movement.repository';
import { IBatchRepository } from '../../core/interfaces/repositories/i-batch.repository';
import { PrismaModule } from '../database/prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [ProductController],
  providers: [
    {
      provide: RegisterProductUseCase,
      useFactory: (productRepo: IProductRepository) => {
        return new RegisterProductUseCase(productRepo);
      },
      inject: ['IProductRepository'],
    },
    {
      provide: DisableProductUseCase,
      useFactory: (productRepo: IProductRepository) => {
        return new DisableProductUseCase(productRepo);
      },
      inject: ['IProductRepository'],
    },
    {
      provide: ClassifyAbcUseCase,
      useFactory: (
        productRepo: IProductRepository,
        movementRepo: IMovementRepository,
      ) => {
        return new ClassifyAbcUseCase(productRepo, movementRepo);
      },
      inject: ['IProductRepository', 'IMovementRepository'],
    },
    {
      provide: ListProductsUseCase,
      useFactory: (
        productRepo: IProductRepository,
        batchRepo: IBatchRepository,
      ) => {
        return new ListProductsUseCase(productRepo, batchRepo);
      },
      inject: ['IProductRepository', 'IBatchRepository'],
    },
  ],
})
export class ProductModule {}
