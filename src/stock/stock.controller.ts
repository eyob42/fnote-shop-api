import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ShopLocation, UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { StockService } from './stock.service';
import { CreateStockBatchDto } from './dto/create-stock-batch.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('stock')
export class StockController {
  constructor(private readonly stockService: StockService) {}

  // Purchasing logs a new delivery into a shop.
  @Post('receive')
  @Roles(UserRole.PURCHASING)
  receive(@Body() dto: CreateStockBatchDto, @CurrentUser() user: JwtPayload) {
    return this.stockService.receiveStock(dto, user);
  }

  // Full list of raw batches (Accounting / Admin / Purchasing).
  @Get('batches')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTING, UserRole.PURCHASING)
  findAll(
    @Query('productId') productId?: string,
    @Query('shop') shop?: ShopLocation,
  ) {
    return this.stockService.findAll({ productId, shop });
  }

  // Aggregated on-hand view — most useful for the Purchasing inventory screen.
  @Get('on-hand')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTING, UserRole.PURCHASING)
  onHand() {
    return this.stockService.stockOnHand();
  }
}
