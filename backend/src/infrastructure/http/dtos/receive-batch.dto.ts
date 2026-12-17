import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';

export class ReceiveBatchDto {
  @IsString()
  @IsNotEmpty()
  numeroLote: string;

  @IsInt()
  @IsPositive()
  produtoId: number;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantidade: number;

  @IsNumber()
  @IsPositive()
  custoAquisicao: number;

  @IsDateString()
  @IsOptional()
  validade?: string;

  @IsString()
  @IsOptional()
  evidenciaUrl?: string;

  @IsInt()
  @IsOptional()
  notaFiscalId?: number;
}
