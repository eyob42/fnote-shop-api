import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ShopLocation, UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { SalesService } from './sales.service';
import { CreateSaleDto } from './dto/create-sale.dto';
import { CreateCorrectionDto } from './dto/create-correction.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  // Sellers only: the "one Enter key posts the whole cart" endpoint.
  @Post()
  @Roles(UserRole.SELLER)
  create(@Body() dto: CreateSaleDto, @CurrentUser() user: JwtPayload) {
    return this.salesService.createSale(dto, user);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTING, UserRole.PURCHASING)
  findAll(
    @Query('shop') shop?: ShopLocation,
    @Query('cycleId') cycleId?: string,
    @Query('sellerId') sellerId?: string,
  ) {
    return this.salesService.findAll({ shop, cycleId, sellerId });
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTING, UserRole.PURCHASING)
  findOne(@Param('id') id: string) {
    return this.salesService.findOne(id);
  }

  // ADMIN-only: record what a sale SHOULD have been without editing the
  // original row. One correction per transaction maximum.
  @Post(':id/correction')
  @Roles(UserRole.ADMIN)
  createCorrection(
    @Param('id') id: string,
    @Body() dto: CreateCorrectionDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.salesService.createCorrection(id, dto, admin);
  }
}
