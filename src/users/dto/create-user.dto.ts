import { IsBoolean, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { ShopLocation, UserRole } from '@prisma/client';

export class CreateUserDto {
  // Must follow the prefix convention enforced at login:
  //   admin.*   → ADMIN
  //   useracc.* → ACCOUNTING
  //   usergz.*  → PURCHASING
  //   shop.*    → SELLER
  @IsString()
  username: string;

  @IsEnum(UserRole)
  role: UserRole;

  @IsString()
  fullName: string;

  @IsOptional()
  @IsEnum(ShopLocation)
  homeShop?: ShopLocation;

  @IsString()
  @MinLength(8)
  password: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
