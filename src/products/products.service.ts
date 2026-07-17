import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductPriceDto } from './dto/update-product-price.dto';
import { JwtPayload } from '../auth/jwt-payload.interface';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async create(dto: CreateProductDto, adminUser: JwtPayload) {
    const existing = await this.prisma.product.findFirst({
      where: { name: { equals: dto.name, mode: 'insensitive' } },
    });
    if (existing) {
      throw new ConflictException(`Product "${dto.name}" already exists (id: ${existing.id})`);
    }

    const product = await this.prisma.product.create({
      data: {
        name: dto.name,
        unit: dto.unit ?? 'piece',
        // sellingPrice intentionally left null at creation — admin must set it
        // explicitly via PATCH /products/:id/price before it can be sold.
      },
    });

    await this.auditLog.record({
      performedById: adminUser.sub,
      entityType: 'Product',
      entityId: product.id,
      action: 'PRODUCT_CREATED',
      details: `Product "${product.name}" (${product.unit}) created. No selling price set yet.`,
    });

    return product;
  }

  async findAll() {
    return this.prisma.product.findMany({ orderBy: { name: 'asc' } });
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  /**
   * Admin-only: set or update the authoritative selling price.
   * SalesService reads this value server-side — the seller's device never
   * supplies a price, so this is the only way to change what customers are charged.
   */
  async updatePrice(id: string, dto: UpdateProductPriceDto, adminUser: JwtPayload) {
    const product = await this.findOne(id);
    const oldPrice = product.sellingPrice?.toString() ?? 'unset';

    const updated = await this.prisma.product.update({
      where: { id },
      data: { sellingPrice: new Prisma.Decimal(dto.sellingPrice) },
    });

    await this.auditLog.record({
      performedById: adminUser.sub,
      entityType: 'Product',
      entityId: id,
      action: 'PRODUCT_PRICE_UPDATED',
      details: `Selling price for "${product.name}" changed from ${oldPrice} → ${dto.sellingPrice}.`,
    });

    return updated;
  }

  async stockSummary(productId: string) {
    await this.findOne(productId);

    const batches = await this.prisma.stockBatch.groupBy({
      by: ['shop'],
      where: { productId },
      _sum: { quantityRemaining: true },
    });

    return batches.map((b) => ({
      shop: b.shop,
      quantityRemaining: b._sum.quantityRemaining ?? 0,
    }));
  }
}
