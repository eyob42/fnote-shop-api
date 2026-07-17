import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ShopLocation } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { CreateStockBatchDto } from './dto/create-stock-batch.dto';
import { JwtPayload } from '../auth/jwt-payload.interface';

@Injectable()
export class StockService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async receiveStock(dto: CreateStockBatchDto, purchasingUser: JwtPayload) {
    // Confirm the product exists — prevent phantom batches.
    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
    if (!product) throw new NotFoundException('Product not found');

    const batch = await this.prisma.stockBatch.create({
      data: {
        productId: dto.productId,
        shop: dto.shop,
        unitCost: new Prisma.Decimal(dto.unitCost),
        quantityOriginal: dto.quantity,
        quantityRemaining: dto.quantity,
        receivedById: purchasingUser.sub,
        purchasedAt: dto.purchasedAt ? new Date(dto.purchasedAt) : new Date(),
      },
      include: { product: true },
    });

    await this.auditLog.record({
      performedById: purchasingUser.sub,
      entityType: 'StockBatch',
      entityId: batch.id,
      action: 'STOCK_RECEIVED',
      details: `${dto.quantity} × ${product.name} @ ${dto.unitCost} received into ${dto.shop}.`,
    });

    return batch;
  }

  async findAll(filters: { productId?: string; shop?: ShopLocation }) {
    return this.prisma.stockBatch.findMany({
      where: {
        productId: filters.productId,
        shop: filters.shop,
      },
      include: { product: true },
      orderBy: { purchasedAt: 'desc' },
    });
  }

  /**
   * Full stock-on-hand snapshot across both shops.
   * Groups by product + shop, sums quantityRemaining.
   * Negative values surface here — they indicate offline discrepancies
   * that haven't been resolved yet.
   */
  async stockOnHand() {
    const result = await this.prisma.stockBatch.groupBy({
      by: ['productId', 'shop'],
      _sum: { quantityRemaining: true },
      orderBy: [{ productId: 'asc' }, { shop: 'asc' }],
    });

    // Enrich with product names in one extra query.
    const productIds = [...new Set(result.map((r) => r.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, unit: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    return result.map((r) => ({
      product: productMap.get(r.productId),
      shop: r.shop,
      quantityOnHand: r._sum.quantityRemaining ?? 0,
    }));
  }
}
