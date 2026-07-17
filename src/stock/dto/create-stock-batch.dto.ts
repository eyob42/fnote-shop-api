import { IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsPositive, IsString, IsUUID } from 'class-validator';
import { ShopLocation } from '@prisma/client';

export class CreateStockBatchDto {
  @IsUUID()
  productId: string;

  @IsEnum(ShopLocation)
  shop: ShopLocation;

  @IsNumber()
  @IsPositive()
  unitCost: number;

  @IsInt()
  @IsPositive()
  quantity: number;

  // Optional: if omitted, defaults to now() on the DB. Purchasing can
  // backdate if they are recording a batch received earlier offline.
  @IsOptional()
  @IsDateString()
  purchasedAt?: string;
}
