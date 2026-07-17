import { IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateHandoverDto {
  @IsUUID()
  cycleId: string;

  // Which seller's collected cash this handover represents — variance binds to them.
  @IsUUID()
  sellerId: string;

  @IsNumber()
  actualCashCollected: number;

  @IsOptional()
  @IsString()
  bankDepositReference?: string;
}
