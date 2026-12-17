import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateClientDto {
  @ApiProperty({ example: 'Tintas Fortal Ltda' })
  @IsString()
  @IsNotEmpty({ message: 'O nome do cliente é obrigatório.' })
  @MaxLength(160)
  nome: string;

  @ApiPropertyOptional({ example: '12.345.678/0001-99' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  documento?: string;

  @ApiPropertyOptional({ example: '(85) 99999-0000' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  telefone?: string;

  @ApiPropertyOptional({ example: 'compras@tintasfortal.com.br' })
  @IsOptional()
  @IsEmail({}, { message: 'E-mail do cliente inválido.' })
  @MaxLength(160)
  email?: string;

  @ApiPropertyOptional({ example: 'Fortaleza - CE' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  cidade?: string;
}
