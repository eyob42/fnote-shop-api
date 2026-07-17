import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductPriceDto } from './dto/update-product-price.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  create(@Body() dto: CreateProductDto, @CurrentUser() admin: JwtPayload) {
    return this.productsService.create(dto, admin);
  }

  // All authenticated roles can list products (Sellers need product IDs + prices for UI display).
  @Get()
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTING, UserRole.PURCHASING, UserRole.SELLER)
  findAll() {
    return this.productsService.findAll();
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTING, UserRole.PURCHASING, UserRole.SELLER)
  findOne(@Param('id') id: string) {
    return this.productsService.findOne(id);
  }

  // ADMIN-only: set or change the authoritative selling price.
  // This is the only way to change what the system charges — the seller's
  // device never supplies a price at sale time.
  @Patch(':id/price')
  @Roles(UserRole.ADMIN)
  updatePrice(
    @Param('id') id: string,
    @Body() dto: UpdateProductPriceDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.productsService.updatePrice(id, dto, admin);
  }

  @Get(':id/stock')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTING, UserRole.PURCHASING)
  stockSummary(@Param('id') id: string) {
    return this.productsService.stockSummary(id);
  }
}
