import {
  Controller,
  Post,
  Body,
  BadRequestException,
  HttpCode,
  HttpStatus,
  UseGuards,
  Get,
  Query,
  Param,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../security/jwt-auth.guard';
import { CurrentUser } from '../../security/current-user.decorator';
import { Roles, Role } from '../../security/roles.decorator';
import { ReceiveBatchUseCase } from '../../../core/use-cases/batch/receive-batch.use-case';
import { GetExpiryAlertsUseCase } from '../../../core/use-cases/batch/get-expiry-alerts.use-case';
import { DashboardGateway } from '../../websocket/dashboard.gateway';
import { ReceiveBatchDto } from '../dtos/receive-batch.dto';
import { GetPendingPutawayBatchesUseCase } from '../../../core/use-cases/batch/get-pending-putaway.use-case';
import { GetBatchByNumberUseCase } from '../../../core/use-cases/batch/get-batch-by-number.use-case';
import { ListBatchesUseCase } from '../../../core/use-cases/batch/list-batches.use-case';
import { getErrorMessage } from '../utils/error.util';

@ApiTags('Lotes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles(Role.GESTOR, Role.ADMIN)
@Controller('batches')
export class BatchController {
  constructor(
    private readonly receiveBatchUseCase: ReceiveBatchUseCase,
    private readonly getExpiryAlertsUseCase: GetExpiryAlertsUseCase,
    private readonly dashboardGateway: DashboardGateway,
    private readonly getPendingPutawayBatchesUseCase: GetPendingPutawayBatchesUseCase,
    private readonly getBatchByNumberUseCase: GetBatchByNumberUseCase,
    private readonly listBatchesUseCase: ListBatchesUseCase,
  ) {}

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Get()
  @ApiOperation({
    summary: 'Listar lotes com produto, saldo em kg e alocações atuais',
  })
  @ApiQuery({ name: 'produtoId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'onlyAvailable', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({ status: 200, description: 'Lotes listados com sucesso.' })
  async listBatches(
    @Query('produtoId') produtoId?: string,
    @Query('search') search?: string,
    @Query('onlyAvailable') onlyAvailable?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedProdutoId = produtoId ? parseInt(produtoId, 10) : undefined;
    const parsedPage = page ? parseInt(page, 10) : 1;
    const parsedLimit = limit ? parseInt(limit, 10) : 20;

    return this.listBatchesUseCase.execute({
      produtoId:
        parsedProdutoId !== undefined && !Number.isNaN(parsedProdutoId)
          ? parsedProdutoId
          : undefined,
      search,
      onlyAvailable: onlyAvailable === 'true',
      page: Number.isNaN(parsedPage) ? 1 : parsedPage,
      limit: Number.isNaN(parsedLimit) ? 20 : parsedLimit,
    });
  }

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Get('pending-putaway')
  @ApiOperation({ summary: 'Listar lotes pendentes de armazenagem (putaway)' })
  @ApiResponse({ status: 200, description: 'Lotes pendentes recuperados com sucesso.' })
  async getPendingPutawayBatches() {
    const result = await this.getPendingPutawayBatchesUseCase.execute();
    return { data: result };
  }

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Get('number/:batchNumber')
  @ApiOperation({ summary: 'Buscar um lote pelo seu número (etiqueta física)' })
  @ApiResponse({ status: 200, description: 'Lote encontrado com sucesso.' })
  @ApiResponse({ status: 404, description: 'Lote não encontrado.' })
  async getBatchByNumber(@Param('batchNumber') batchNumber: string) {
    const result = await this.getBatchByNumberUseCase.execute(batchNumber);
    return { data: result };
  }

  @Roles(Role.GESTOR, Role.ADMIN, Role.OPERADOR) // Operadores também precisam saber o que vai vencer
  @Get('alerts/expiry')
  @ApiOperation({ summary: 'Obter alertas de lotes próximos ao vencimento' })
  @ApiQuery({
    name: 'days',
    required: false,
    description: 'Número de dias para o vencimento (default: 30)',
  })
  @ApiResponse({ status: 200, description: 'Alertas recuperados com sucesso.' })
  async getExpiryAlerts(@Query('days') days?: string) {
    const result = await this.getExpiryAlertsUseCase.execute(days ? +days : 30);
    return {
      data: result,
    };
  }

  @Post()
  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Receber um novo lote de produto' })
  @ApiResponse({
    status: 201,
    description: 'Lote recebido e estoque atualizado.',
  })
  @ApiResponse({
    status: 400,
    description: 'Produto não encontrado ou dados inválidos.',
  })
  async receiveBatch(@Body() dto: ReceiveBatchDto, @CurrentUser('userId') usuarioId: number) {
    try {
      const validadeDate = dto.validade ? new Date(dto.validade) : undefined;
      const result = await this.receiveBatchUseCase.execute({
        ...dto,
        validade: validadeDate,
        usuarioId: usuarioId,
      });

      // Notificar o dashboard em tempo real (F-06 / GAP-008)
      this.dashboardGateway.emitDashboardUpdate('batch:received', result);

      return {
        message: 'Lote recebido com sucesso',
        data: result,
      };
    } catch (error: unknown) {
      const msg = getErrorMessage(error);
      if (msg.includes('RN-BAT-001') || msg.includes('RN-BAT-002')) {
        throw new BadRequestException(msg);
      }
      throw error;
    }
  }
}
