import {
  Controller,
  Post,
  Body,
  BadRequestException,
  HttpCode,
  HttpStatus,
  UseGuards,
  Get,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../security/jwt-auth.guard';
import { CurrentUser } from '../../security/current-user.decorator';
import { Roles, Role } from '../../security/roles.decorator';
import { RegisterMovementUseCase } from '../../../core/use-cases/movement/register-movement.use-case';
import { GetBatchMovementsUseCase } from '../../../core/use-cases/movement/get-batch-movements.use-case';
import { ListMovementsUseCase } from '../../../core/use-cases/movement/list-movements.use-case';
import { DashboardGateway } from '../../websocket/dashboard.gateway';
import { RegisterMovementDto } from '../dtos/register-movement.dto';
import { getErrorMessage } from '../utils/error.util';

@ApiTags('Movimentações')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('movements')
export class MovementController {
  constructor(
    private readonly registerMovementUseCase: RegisterMovementUseCase,
    private readonly getBatchMovementsUseCase: GetBatchMovementsUseCase,
    private readonly listMovementsUseCase: ListMovementsUseCase,
    private readonly dashboardGateway: DashboardGateway,
  ) {}

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Get()
  @ApiOperation({
    summary: 'Listar movimentações recentes ordenadas por data decrescente',
  })
  @ApiQuery({ name: 'tipo', required: false })
  @ApiQuery({ name: 'clienteId', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({
    status: 200,
    description: 'Movimentações listadas com sucesso.',
  })
  async listMovements(
    @Query('tipo') tipo?: string,
    @Query('clienteId') clienteId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedClienteId = clienteId ? parseInt(clienteId, 10) : undefined;
    const parsedPage = page ? parseInt(page, 10) : 1;
    const parsedLimit = limit ? parseInt(limit, 10) : 20;

    return this.listMovementsUseCase.execute({
      tipo,
      clienteId:
        parsedClienteId !== undefined &&
        !Number.isNaN(parsedClienteId) &&
        parsedClienteId > 0
          ? parsedClienteId
          : undefined,
      page: Number.isNaN(parsedPage) ? 1 : parsedPage,
      limit: Number.isNaN(parsedLimit) ? 20 : parsedLimit,
    });
  }

  @Roles(Role.GESTOR, Role.ADMIN)
  @Get('batch/:id')
  @ApiOperation({ summary: 'Listar movimentações de um lote específico' })
  @ApiParam({ name: 'id', description: 'ID do lote', type: Number })
  @ApiResponse({
    status: 200,
    description: 'Movimentações retornadas com sucesso.',
  })
  @ApiResponse({ status: 401, description: 'Não autorizado.' })
  @ApiResponse({ status: 403, description: 'Perfil sem permissão.' })
  async getBatchMovements(@Param('id', ParseIntPipe) id: number) {
    const result = await this.getBatchMovementsUseCase.execute(id);
    return {
      data: result,
    };
  }

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Registrar nova movimentação de estoque (entrada, saída ou transferência)',
  })
  @ApiResponse({
    status: 201,
    description: 'Movimentação registrada e evento emitido em tempo real.',
  })
  @ApiResponse({
    status: 400,
    description:
      'Dados inválidos ou regra de negócio violada (RN-TRV-002, RN-EXP-001).',
  })
  @ApiResponse({ status: 401, description: 'Não autorizado.' })
  async registerMovement(@Body() dto: RegisterMovementDto, @CurrentUser('userId') usuarioId: number) {
    try {
      const result = await this.registerMovementUseCase.execute({
        ...dto,
        usuarioId: usuarioId,
        motivo: dto.motivo ?? null,
        enderecoOrigemId: dto.enderecoOrigemId ?? null,
        enderecoDestinoId: dto.enderecoDestinoId ?? null,
      });

      // Notificar o dashboard em tempo real (F-06 / GAP-008)
      this.dashboardGateway.emitDashboardUpdate('movement:registered', result);

      return {
        message: 'Movimentação registrada com sucesso',
        data: result,
      };
    } catch (error: unknown) {
      const msg = getErrorMessage(error);
      if (
        msg.includes('RN-TRV-002') ||
        msg.includes('RN-EXP-001') ||
        msg.includes('não encontrado')
      ) {
        throw new BadRequestException(msg);
      }
      throw error;
    }
  }
}
