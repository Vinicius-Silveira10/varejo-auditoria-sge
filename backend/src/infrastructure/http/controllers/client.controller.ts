import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../security/jwt-auth.guard';
import { Role, Roles } from '../../security/roles.decorator';
import {
  CreateClientUseCase,
  DisableClientUseCase,
  ListClientsUseCase,
  UpdateClientUseCase,
} from '../../../core/use-cases/client/manage-clients.use-case';
import { CreateClientDto } from '../dtos/create-client.dto';
import { UpdateClientDto } from '../dtos/update-client.dto';

function parseOptionalBoolean(value?: string): boolean | undefined {
  if (value === undefined || value === '') return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

function parsePositiveId(rawId: string): number {
  const id = parseInt(rawId, 10);
  if (Number.isNaN(id) || id <= 0) {
    throw new BadRequestException('ID de cliente inválido.');
  }
  return id;
}

@ApiTags('Clientes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('clients')
export class ClientController {
  constructor(
    private readonly listClientsUseCase: ListClientsUseCase,
    private readonly createClientUseCase: CreateClientUseCase,
    private readonly updateClientUseCase: UpdateClientUseCase,
    private readonly disableClientUseCase: DisableClientUseCase,
  ) {}

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Get()
  @ApiOperation({ summary: 'Listar clientes com busca e paginação' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'ativo', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({ status: 200, description: 'Clientes listados com sucesso.' })
  async listClients(
    @Query('search') search?: string,
    @Query('ativo') ativo?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedPage = page ? parseInt(page, 10) : 1;
    const parsedLimit = limit ? parseInt(limit, 10) : 20;

    return this.listClientsUseCase.execute({
      search,
      ativo: parseOptionalBoolean(ativo),
      page: Number.isNaN(parsedPage) ? 1 : parsedPage,
      limit: Number.isNaN(parsedLimit) ? 20 : parsedLimit,
    });
  }

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cadastrar novo cliente' })
  @ApiResponse({ status: 201, description: 'Cliente cadastrado com sucesso.' })
  @ApiResponse({ status: 409, description: 'Documento já cadastrado.' })
  async createClient(@Body() dto: CreateClientDto) {
    const data = await this.createClientUseCase.execute(dto);
    return {
      message: 'Cliente cadastrado com sucesso',
      data,
    };
  }

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar dados de um cliente' })
  @ApiParam({ name: 'id', description: 'ID do cliente' })
  @ApiResponse({ status: 200, description: 'Cliente atualizado com sucesso.' })
  async updateClient(@Param('id') id: string, @Body() dto: UpdateClientDto) {
    const data = await this.updateClientUseCase.execute(
      parsePositiveId(id),
      dto,
    );
    return {
      message: 'Cliente atualizado com sucesso',
      data,
    };
  }

  @Roles(Role.GESTOR, Role.ADMIN)
  @Patch(':id/disable')
  @ApiOperation({ summary: 'Desativar um cliente (soft delete)' })
  @ApiParam({ name: 'id', description: 'ID do cliente' })
  @ApiResponse({ status: 200, description: 'Cliente desativado com sucesso.' })
  async disableClient(@Param('id') id: string) {
    const data = await this.disableClientUseCase.execute(parsePositiveId(id));
    return {
      message: 'Cliente desativado com sucesso',
      data,
    };
  }
}
