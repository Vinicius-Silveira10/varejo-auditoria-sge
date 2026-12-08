import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { Public } from '../../security/public.decorator';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';

export const HEALTH_DB_TIMEOUT_MS = 2500;

@ApiTags('Health Check')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Verificar saúde da aplicação e conectividade com o banco',
  })
  @ApiResponse({ status: 200, description: 'Aplicação saudável' })
  @ApiResponse({ status: 503, description: 'Serviço indisponível' })
  async check() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('Database healthcheck timeout'));
      }, HEALTH_DB_TIMEOUT_MS);
    });

    try {
      // Ping Database com timeout curto para não pendurar probes
      await Promise.race([this.prisma.$queryRaw`SELECT 1`, timeoutPromise]);

      return {
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        checks: {
          database: 'up',
        },
      };
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        timestamp: new Date().toISOString(),
        checks: {
          database: 'down',
        },
      });
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }
}
