import { IsInt, IsNumber, IsPositive, Min } from 'class-validator';

export class ExecutePutawayDto {
  @IsInt()
  @IsPositive()
  loteId: number;

  @IsInt()
  @IsPositive()
  enderecoDestinoId: number;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantidade: number;
}
