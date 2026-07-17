import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsPositive,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CorrectionReason } from '@prisma/client';

export class CorrectionLineItemDto {
  @IsString()
  productId: string;

  @IsInt()
  @IsPositive()
  quantity: number;
}

export class CreateCorrectionDto {
  @IsEnum(CorrectionReason)
  reason: CorrectionReason;

  // Admin must explain what was wrong — blank notes are not allowed.
  @IsString()
  @MinLength(10, { message: 'adminNote must describe what was incorrect (min 10 chars)' })
  adminNote: string;

  // The corrected line items — what the sale SHOULD have been.
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CorrectionLineItemDto)
  correctedLineItems: CorrectionLineItemDto[];
}
