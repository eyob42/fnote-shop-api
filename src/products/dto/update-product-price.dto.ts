import { IsNumber, IsPositive } from 'class-validator';

export class UpdateProductPriceDto {
  @IsNumber()
  @IsPositive()
  sellingPrice: number;
}
