import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsIn,
  Min,
} from 'class-validator';

export class RegisterMovementDto {
  @IsString()
  @IsNotEmpty()
  @IsIn(['ENTRADA', 'SAIDA', 'AJUSTE', 'INVENTARIO', 'EXPEDICAO'])
  tipo: string;

  @IsInt()
  @IsPositive()
  loteId: number;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantidade: number;

  @IsString()
  @IsOptional()
  motivo?: string;

  @IsInt()
  @IsOptional()
  enderecoOrigemId?: number;

  @IsInt()
  @IsOptional()
  enderecoDestinoId?: number;

  @IsInt()
  @IsPositive()
  @IsOptional()
  pedidoId?: number;
}
