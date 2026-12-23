import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  ParseIntPipe,
  Query,
  BadRequestException,
  HttpCode,
  HttpStatus,
  UseGuards,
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
import { Roles, Role } from '../../security/roles.decorator';
import { RegisterProductUseCase } from '../../../core/use-cases/product/register-product.use-case';
import { DisableProductUseCase } from '../../../core/use-cases/product/disable-product.use-case';
import { ClassifyAbcUseCase } from '../../../core/use-cases/product/classify-abc.use-case';
import { ListProductsUseCase } from '../../../core/use-cases/product/list-products.use-case';
import { RegisterProductDto } from '../dtos/register-product.dto';
import { getErrorMessage } from '../utils/error.util';

@ApiTags('Produtos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles(Role.GESTOR, Role.ADMIN)
@Controller('products')
export class ProductController {
  constructor(
    private readonly registerProductUseCase: RegisterProductUseCase,
    private readonly disableProductUseCase: DisableProductUseCase,
    private readonly classifyAbcUseCase: ClassifyAbcUseCase,
    private readonly listProductsUseCase: ListProductsUseCase,
  ) {}

  @Roles(Role.OPERADOR, Role.GESTOR, Role.ADMIN)
  @Get()
  @ApiOperation({
    summary: 'Listar produtos com saldo total em kg e flag de estoque baixo',
  })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'ativo', required: false })
  @ApiQuery({ name: 'lowStock', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiResponse({ status: 200, description: 'Produtos listados com sucesso.' })
  async listProducts(
    @Query('search') search?: string,
    @Query('ativo') ativo?: string,
    @Query('lowStock') lowStock?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedPage = page ? parseInt(page, 10) : 1;
    const parsedLimit = limit ? parseInt(limit, 10) : 20;
    const ativoFilter =
      ativo === 'false' ? false : ativo === 'all' ? undefined : true;

    return this.listProductsUseCase.execute({
      search,
      ativo: ativoFilter,
      lowStock: lowStock === 'true',
      page: Number.isNaN(parsedPage) ? 1 : parsedPage,
      limit: Number.isNaN(parsedLimit) ? 20 : parsedLimit,
    });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Registrar um novo produto' })
  @ApiResponse({ status: 201, description: 'Produto registrado com sucesso.' })
  @ApiResponse({ status: 400, description: 'SKU já cadastrado (RN-PROD-001).' })
  async registerProduct(@Body() dto: RegisterProductDto) {
    try {
      const result = await this.registerProductUseCase.execute({
        ...dto,
        perecivel: dto.perecivel ?? false,
        tipoZonaRequerida: dto.tipoZonaRequerida ?? 'SECO',
      });
      return {
        message: 'Produto registrado com sucesso',
        data: result,
      };
    } catch (error: unknown) {
      const msg = getErrorMessage(error);
      if (msg.includes('RN-PROD-001')) {
        throw new BadRequestException(msg);
      }
      throw error;
    }
  }

  @Patch(':id/disable')
  @ApiOperation({ summary: 'Desativar um produto' })
  @ApiParam({ name: 'id', description: 'ID do produto' })
  @ApiResponse({ status: 200, description: 'Produto desativado com sucesso.' })
  @ApiResponse({
    status: 400,
    description:
      'Produto possui saldo em estoque (RN-PROD-002) ou não encontrado.',
  })
  async disableProduct(@Param('id', ParseIntPipe) id: number) {
    try {
      const result = await this.disableProductUseCase.execute(id);
      return {
        message: 'Produto desativado com sucesso',
        data: result,
      };
    } catch (error: unknown) {
      const msg = getErrorMessage(error);
      if (msg.includes('RN-PROD-002') || msg.includes('RN-PROD-003')) {
        throw new BadRequestException(msg);
      }
      throw error;
    }
  }

  @Post('classify-abc')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Calcular e atualizar a classificação da Curva ABC dos produtos',
  })
  @ApiResponse({
    status: 200,
    description: 'Classificação ABC recalculada com sucesso.',
  })
  async classifyAbc(@Body() body: { dias?: number }) {
    const result = await this.classifyAbcUseCase.execute({ dias: body?.dias });
    return {
      message: 'Classificação ABC recalculada com sucesso',
      data: result,
    };
  }
}
