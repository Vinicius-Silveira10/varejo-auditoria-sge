import { Module, Global } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { DashboardGateway } from './dashboard.gateway';
import { PrismaModule } from '../database/prisma/prisma.module';

@Global()
@Module({
  imports: [JwtModule.register({}), PrismaModule],
  providers: [DashboardGateway],
  exports: [DashboardGateway],
})
export class WebsocketModule {}
