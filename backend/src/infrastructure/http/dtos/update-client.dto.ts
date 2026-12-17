import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateClientDto {
  @ApiPropertyOptional({ example: 'Tintas Fortal Ltda' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  nome?: string;

  @ApiPropertyOptional({ example: '12.345.678/0001-99' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  documento?: string | null;

  @ApiPropertyOptional({ example: '(85) 99999-0000' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  telefone?: string | null;

  @ApiPropertyOptional({ example: 'compras@tintasfortal.com.br' })
  @IsOptional()
  @IsEmail({}, { message: 'E-mail do cliente inválido.' })
  @MaxLength(160)
  email?: string | null;

  @ApiPropertyOptional({ example: 'Fortaleza - CE' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  cidade?: string | null;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  ativo?: boolean;
}
