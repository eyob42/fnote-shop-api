import { IsEnum, IsInt, IsOptional, IsPositive, IsString, IsUUID } from 'class-validator';
import { WriteOffReason } from '@prisma/client';

export class CreateWriteOffDto {
  @IsUUID()
  stockBatchId: string;

  @IsUUID()
  cycleId: string;

  @IsInt()
  @IsPositive()
  quantity: number;

  @IsEnum(WriteOffReason)
  reason: WriteOffReason;

  @IsOptional()
  @IsString()
  note?: string;
}
