import { IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';

export class RegisterAddressDto {
  @IsString()
  @IsNotEmpty()
  codigo: string;

  @IsString()
  @IsNotEmpty()
  zona: string;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  capacidade: number;
}
