import {
  Controller,
  Post,
  Body,
  Patch,
  Param,
  ParseIntPipe,
  BadRequestException,
  HttpCode,
  HttpStatus,
  UseGuards,
  Get,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../security/jwt-auth.guard';
import { CurrentUser } from '../../security/current-user.decorator';
import { RegisterAddressUseCase } from '../../../core/use-cases/address/register-address.use-case';
import { DisableAddressUseCase } from '../../../core/use-cases/address/disable-address.use-case';
import { RegisterAddressDto } from '../dtos/register-address.dto';
import { ExecutePutawayDto } from '../dtos/execute-putaway.dto';
import { SuggestPutawayUseCase } from '../../../core/use-cases/address/suggest-putaway.use-case';
import { ExecutePutawayUseCase } from '../../../core/use-cases/address/execute-putaway.use-case';
import { GetAddressCapacityAlertsUseCase } from '../../../core/use-cases/address/get-address-capacity-alerts.use-case';
import { ListAddressesUseCase } from '../../../core/use-cases/address/list-addresses.use-case';
import { Roles, Role } from '../../security/roles.decorator';
import { getErrorMessage } from '../utils/error.util';


@ApiTags('Endereços')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('addresses')
export class AddressController {
  constructor(
    private readonly registerAddressUseCase: RegisterAddressUseCase,
    private readonly disableAddressUseCase: DisableAddressUseCase,
    private readonly suggestPutawayUseCase: SuggestPutawayUseCase,
    private readonly executePutawayUseCase: ExecutePutawayUseCase,
    private readonly getAddressCapacityAlertsUseCase: GetAddressCapacityAlertsUseCase,
    private readonly listAddressesUseCase: ListAddressesUseCase,
  ) {}

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Get()
  @ApiOperation({
    summary: 'Listar endereços com capacidade, ocupado e disponível em kg',
  })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'ativo', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({ status: 200, description: 'Endereços listados com sucesso.' })
  async listAddresses(
    @Query('search') search?: string,
    @Query('ativo') ativo?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedPage = page ? parseInt(page, 10) : 1;
    const parsedLimit = limit ? parseInt(limit, 10) : 20;
    const ativoFilter =
      ativo === 'false' ? false : ativo === 'all' ? undefined : true;

    return this.listAddressesUseCase.execute({
      search,
      ativo: ativoFilter,
      page: Number.isNaN(parsedPage) ? 1 : parsedPage,
      limit: Number.isNaN(parsedLimit) ? 20 : parsedLimit,
    });
  }

  @Roles(Role.GESTOR, Role.ADMIN)
  @Get('alerts/capacity')
  @ApiOperation({ summary: 'Obter alertas de endereços com alta ocupação' })
  @ApiQuery({
    name: 'threshold',
    required: false,
    description: 'Percentual de ocupação (ex: 0.9 para 90%)',
  })
  @ApiResponse({ status: 200, description: 'Alertas recuperados com sucesso.' })
  async getCapacityAlerts(@Query('threshold') threshold?: string) {
    const result = await this.getAddressCapacityAlertsUseCase.execute(
      threshold ? +threshold : 0.9,
    );
    return {
      data: result,
    };
  }

  @Roles(Role.GESTOR, Role.ADMIN)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Registrar um novo endereço logístico' })
  @ApiResponse({ status: 201, description: 'Endereço registrado com sucesso.' })
  @ApiResponse({
    status: 400,
    description: 'Código de endereço já existe (RN-ARM-001).',
  })
  async registerAddress(@Body() dto: RegisterAddressDto) {
    try {
      const result = await this.registerAddressUseCase.execute(dto);
      return {
        message: 'Endereço registrado com sucesso',
        data: result,
      };
    } catch (error: unknown) {
      const msg = getErrorMessage(error);
      if (msg.includes('RN-ARM-001')) {
        throw new BadRequestException(msg);
      }
      throw error;
    }
  }

  @Roles(Role.GESTOR, Role.ADMIN)
  @Patch(':id/disable')
  @ApiOperation({ summary: 'Desativar um endereço' })
  @ApiParam({ name: 'id', description: 'ID do endereço' })
  @ApiResponse({ status: 200, description: 'Endereço desativado com sucesso.' })
  @ApiResponse({
    status: 400,
    description: 'Endereço possui saldo (RN-ARM-002) ou é o último da zona.',
  })
  async disableAddress(@Param('id', ParseIntPipe) id: number) {
    try {
      const result = await this.disableAddressUseCase.execute(id);
      return {
        message: 'Endereço desativado com sucesso',
        data: result,
      };
    } catch (error: unknown) {
      const msg = getErrorMessage(error);
      if (msg.includes('RN-ARM-002') || msg.includes('RN-ARM-003')) {
        throw new BadRequestException(msg);
      }
      throw error;
    }
  }

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Get('suggest-putaway')
  @ApiOperation({ summary: 'Sugerir endereços para armazenagem de um produto' })
  @ApiQuery({ name: 'produtoId', description: 'ID do produto' })
  @ApiQuery({ name: 'quantidade', description: 'Quantidade a armazenar' })
  @ApiResponse({ status: 200, description: 'Sugestões calculadas.' })
  async suggestPutaway(
    @Query('produtoId') produtoId: string,
    @Query('quantidade') quantidade: string,
  ) {
    try {
      const dto = {
        produtoId: parseInt(produtoId, 10),
        quantidade: parseFloat(quantidade),
      };
      if (
        isNaN(dto.produtoId) ||
        isNaN(dto.quantidade) ||
        dto.quantidade <= 0
      ) {
        throw new BadRequestException(
          'produtoId e quantidade devem ser números válidos maiores que zero.',
        );
      }

      const result = await this.suggestPutawayUseCase.execute(dto);
      return {
        message: 'Sugestões de armazenagem calculadas com sucesso',
        data: result,
      };
    } catch (error: unknown) {
      const msg = getErrorMessage(error);
      if (msg.includes('RN-ARM-002')) {
        throw new BadRequestException(msg);
      }
      throw error;
    }
  }

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Post('putaway')
  @ApiOperation({ summary: 'Efetivar armazenagem física de um lote (putaway)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        loteId: { type: 'number', example: 1 },
        enderecoDestinoId: { type: 'number', example: 5 },
        quantidade: { type: 'number', example: 10 }
      },
      required: ['loteId', 'enderecoDestinoId', 'quantidade']
    }
  })
  @ApiResponse({ status: 201, description: 'Lote armazenado com sucesso.' })
  @ApiResponse({ status: 400, description: 'Falha de validação ou capacidade.' })
  async executePutaway(
    @Body() body: ExecutePutawayDto,
    @CurrentUser('userId') usuarioId: number,
  ) {
    const movimentacao = await this.executePutawayUseCase.execute({
      loteId: body.loteId,
      enderecoDestinoId: body.enderecoDestinoId,
      quantidade: body.quantidade,
      usuarioId,
    });
    return { data: movimentacao };
  }
}
