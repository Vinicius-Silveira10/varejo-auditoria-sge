import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class RegisterProductDto {
  @IsString()
  @IsNotEmpty()
  sku: string;

  @IsString()
  @IsNotEmpty()
  descricao: string;

  @IsString()
  @IsNotEmpty()
  categoria: string;

  @IsBoolean()
  @IsOptional()
  perecivel?: boolean;

  @IsString()
  @IsOptional()
  tipoZonaRequerida?: string; // 'SECO' | 'REFRIGERADO' | 'CONGELADO' — padrão: 'SECO'

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @IsOptional()
  estoqueMinimo?: number;
}
