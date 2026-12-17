import {
  IsString,
  IsArray,
  ValidateNested,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

class CreateOrderItemDto {
  @IsInt()
  produtoId: number;

  @IsOptional()
  @IsInt()
  @IsPositive()
  loteId?: number;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantidadeSolicitada: number;
}

export class CreateOrderDto {
  @IsString()
  codigoPedido: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  clienteId?: number;

  @IsOptional()
  @IsString()
  destino?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  itens: CreateOrderItemDto[];
}
