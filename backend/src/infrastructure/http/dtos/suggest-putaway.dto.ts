import { IsInt, IsNotEmpty, IsNumber, Min } from 'class-validator';

export class SuggestPutawayDto {
  @IsInt()
  @IsNotEmpty()
  produtoId: number;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @IsNotEmpty()
  quantidade: number;
}
