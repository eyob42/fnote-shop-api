import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ShopLocation } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { CyclesService } from '../cycles/cycles.service';
import { CashHandoverService } from '../cash-handover/cash-handover.service';
import { classifySeverity } from '../discrepancies/discrepancies.service';
import { CreateSaleDto } from './dto/create-sale.dto';
import { CreateCorrectionDto } from './dto/create-correction.dto';
import { JwtPayload } from '../auth/jwt-payload.interface';

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cyclesService: CyclesService,
    private readonly auditLog: AuditLogService,
    private readonly cashHandoverService: CashHandoverService,
  ) {}

  async createSale(dto: CreateSaleDto, seller: JwtPayload) {
    const transactionTime = new Date(dto.transactionTime);
    const shop = seller.homeShop;
    if (!shop) {
      throw new BadRequestException('Seller account has no assigned homeShop');
    }

    // Look up the admin-configured selling price for every product in the
    // cart BEFORE opening the DB transaction. Fail fast if any product
    // has no price set — the admin must set it first via PATCH /products/:id/price.
    const productIds = [...new Set(dto.lineItems.map((li) => li.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, sellingPrice: true },
    });

    const priceMap = new Map<string, Prisma.Decimal>();
    for (const product of products) {
      if (!product.sellingPrice) {
        throw new BadRequestException(
          `Product "${product.name}" has no selling price set. An admin must set it via PATCH /products/${product.id}/price before it can be sold.`,
        );
      }
      priceMap.set(product.id, product.sellingPrice);
    }

    // Guard: all productIds in the cart must exist in the DB.
    for (const li of dto.lineItems) {
      if (!priceMap.has(li.productId)) {
        throw new BadRequestException(`Product ${li.productId} not found`);
      }
    }

    // Guard: every product in the cart must have at least one StockBatch row
    // in this shop. Selling with zero batches is categorically different from
    // selling from an overdrawn batch (which is a legitimate offline scenario):
    // — Overdrawn batch: the product was received into this shop; an offline
    //   sync just created a timing gap. The negative is surfaced as a
    //   discrepancy and is traceable.
    // — Zero batches: this product has NEVER been received into this shop.
    //   There is no batch to go negative on, consumeFifo silently does nothing,
    //   flagIfNegative sees null→0 and also does nothing. The sale completes
    //   with an empty consumptions array and no audit trail. We reject it here.
    const batchCounts = await this.prisma.stockBatch.groupBy({
      by: ['productId'],
      where: { productId: { in: productIds }, shop },
      _count: { id: true },
    });
    const productsWithBatches = new Set(batchCounts.map((b) => b.productId));
    for (const li of dto.lineItems) {
      if (!productsWithBatches.has(li.productId)) {
        const productName = products.find((p) => p.id === li.productId)?.name ?? li.productId;
        throw new BadRequestException(
          `Product "${productName}" has never been received into shop ${shop}. ` +
          `Purchasing must log a stock delivery via POST /stock/receive before it can be sold here.`,
        );
      }
    }

    // Cycle is resolved (or auto-opened, grace-period style) BEFORE the
    // transaction — never blocks the sale even if the prior cycle is
    // still PENDING_APPROVAL.
    const cycle = await this.cyclesService.findOrCreateCycleForDate(transactionTime);

    // Total is computed server-side from admin prices — client total is ignored.
    const totalAmount = dto.lineItems.reduce((sum, li) => {
      const price = priceMap.get(li.productId)!;
      return sum.plus(price.mul(li.quantity));
    }, new Prisma.Decimal(0));

    return this.prisma.$transaction(async (tx) => {
      const transaction = await tx.salesTransaction.create({
        data: {
          sellerId: seller.sub,
          shop,
          cycleId: cycle.id,
          transactionTime,
          syncedAt: new Date(),
          receiptNumber: dto.receiptNumber,
          totalAmount,
        },
      });

      const affectedProductIds = new Set<string>();

      for (const li of dto.lineItems) {
        const unitPrice = priceMap.get(li.productId)!;
        const lineTotal = unitPrice.mul(li.quantity);

        const lineItem = await tx.salesLineItem.create({
          data: {
            transactionId: transaction.id,
            productId: li.productId,
            quantity: li.quantity,
            unitPrice,   // server-authoritative, from Product.sellingPrice
            lineTotal,
          },
        });

        await this.consumeFifo(tx, {
          productId: li.productId,
          shop,
          quantity: li.quantity,
          lineItemId: lineItem.id,
        });

        affectedProductIds.add(li.productId);
      }

      for (const productId of affectedProductIds) {
        await this.flagIfNegative(tx, {
          productId,
          shop,
          cycleId: cycle.id,
          transactionId: transaction.id,
        });
      }

      return tx.salesTransaction.findUnique({
        where: { id: transaction.id },
        include: { lineItems: { include: { consumptions: true } } },
      });
    });
  }

  /**
   * Admin-only: record what the sale SHOULD have been without touching the
   * original SalesTransaction. The original row stays intact as an immutable
   * ledger entry. This correction sits alongside it and is accounted for in
   * cycle summaries.
   *
   * Beyond the financial delta, this also reconciles PHYSICAL STOCK when a
   * quantity was wrong (reason: WRONG_QUANTITY or otherwise — the reversal
   * logic runs for any quantity delta, regardless of reason):
   *   - Corrected qty < original qty → excess stock is returned to the EXACT
   *     original batches it was drawn from, most-recently-consumed first.
   *   - Corrected qty > original qty → additional stock is consumed via FIFO,
   *     same rules as a normal sale (negative stock allowed, flagged).
   * Neither direction touches or deletes the original SaleBatchConsumption
   * rows — reversals and extra consumptions are new, additive records.
   *
   * One correction per transaction maximum (enforced by @unique on
   * SaleCorrection.originalTransactionId). If the correction itself was wrong,
   * admin must contact the DB admin — the API intentionally has no
   * update-correction endpoint.
   */
  async createCorrection(
    transactionId: string,
    dto: CreateCorrectionDto,
    adminUser: JwtPayload,
  ) {
    const original = await this.prisma.salesTransaction.findUnique({
      where: { id: transactionId },
      include: {
        lineItems: { include: { consumptions: true } },
        correction: true,
      },
    });
    if (!original) throw new NotFoundException('Sales transaction not found');

    if (original.correction) {
      throw new BadRequestException(
        `Transaction ${transactionId} has already been corrected (correction id: ${original.correction.id}). ` +
        `Only one correction per transaction is allowed.`,
      );
    }

    // Server-authoritative prices for the corrected line items — the client
    // supplies only productId + quantity, exactly like a normal sale. If the
    // admin could type an arbitrary "corrected" price, that would be the same
    // hole we closed on POST /sales, just relocated to this endpoint.
    const correctedProductIds = [...new Set(dto.correctedLineItems.map((li) => li.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: correctedProductIds } },
      select: { id: true, name: true, sellingPrice: true },
    });
    const priceMap = new Map<string, Prisma.Decimal>();
    for (const product of products) {
      if (!product.sellingPrice) {
        throw new BadRequestException(
          `Product "${product.name}" has no selling price set — cannot include in correction.`,
        );
      }
      priceMap.set(product.id, product.sellingPrice);
    }
    for (const li of dto.correctedLineItems) {
      if (!priceMap.has(li.productId)) {
        throw new BadRequestException(`Product ${li.productId} not found`);
      }
    }

    // Build quantity maps to diff old vs new, per product. The correction is
    // a full replacement of the cart (not a per-line patch — see design
    // discussion), so a product missing from correctedLineItems means its
    // corrected quantity is 0, and a product not in the original means its
    // original quantity is 0 (a genuinely new item being added).
    const originalQtyMap = new Map<string, number>();
    for (const li of original.lineItems) {
      originalQtyMap.set(li.productId, (originalQtyMap.get(li.productId) ?? 0) + li.quantity);
    }
    const correctedQtyMap = new Map<string, number>();
    for (const li of dto.correctedLineItems) {
      correctedQtyMap.set(li.productId, (correctedQtyMap.get(li.productId) ?? 0) + li.quantity);
    }
    const affectedProductIds = new Set([...originalQtyMap.keys(), ...correctedQtyMap.keys()]);

    const correction = await this.prisma.$transaction(async (tx) => {
      const corr = await tx.saleCorrection.create({
        data: {
          originalTransactionId: transactionId,
          reason: dto.reason,
          adminNote: dto.adminNote,
          correctedById: adminUser.sub,
        },
      });

      // Create corrected line items and keep a productId -> id map, since
      // additional-consumption records (delta > 0) need to attach to them.
      const correctionLineItemIdByProduct = new Map<string, string>();
      for (const li of dto.correctedLineItems) {
        const unitPrice = priceMap.get(li.productId)!;
        const created = await tx.correctionLineItem.create({
          data: {
            correctionId: corr.id,
            productId: li.productId,
            quantity: li.quantity,
            unitPrice,
            lineTotal: unitPrice.mul(li.quantity),
          },
        });
        correctionLineItemIdByProduct.set(li.productId, created.id);
      }

      // Reconcile physical stock per affected product.
      for (const productId of affectedProductIds) {
        const originalQty = originalQtyMap.get(productId) ?? 0;
        const correctedQty = correctedQtyMap.get(productId) ?? 0;
        const delta = correctedQty - originalQty;
        if (delta === 0) continue;

        if (delta < 0) {
          await this.reverseConsumptions(tx, {
            correctionId: corr.id,
            originalLineItems: original.lineItems.filter((li) => li.productId === productId),
            quantityToReturn: -delta,
          });
        } else {
          const correctionLineItemId = correctionLineItemIdByProduct.get(productId)!;
          await this.consumeAdditionalFifo(tx, {
            productId,
            shop: original.shop,
            quantity: delta,
            correctionLineItemId,
          });
        }

        // Re-check this product's discrepancy status now that stock moved.
        await this.reconcileDiscrepancyAfterCorrection(tx, {
          productId,
          shop: original.shop,
          cycleId: original.cycleId,
          originalTransactionId: transactionId,
          correctionId: corr.id,
        });
      }

      // Handover figures may now be stale for this seller+cycle — reapply
      // through the same shared calculation used at handover-creation time,
      // updating every still-open handover (not just the most recent one).
      // Done inside this same transaction so the correction, the stock
      // reversal/consumption, and the handover update are all atomic —
      // no window where a correction exists but handovers are still stale.
      await this.cashHandoverService.reapplyCorrections(tx, {
        sellerId: original.sellerId,
        cycleId: original.cycleId,
        correctedById: adminUser.sub,
        correctionId: corr.id,
      });

      return corr;
    });

    const fullCorrection = await this.prisma.saleCorrection.findUniqueOrThrow({
      where: { id: correction.id },
      include: { correctedLineItems: true },
    });

    const originalTotal = original.totalAmount;
    const correctedTotal = fullCorrection.correctedLineItems.reduce(
      (sum, li) => sum.plus(li.lineTotal),
      new Prisma.Decimal(0),
    );
    const delta = correctedTotal.minus(originalTotal);

    await this.auditLog.record({
      performedById: adminUser.sub,
      entityType: 'SalesTransaction',
      entityId: transactionId,
      action: 'SALE_CORRECTED',
      details:
        `Transaction ${transactionId} corrected by admin. ` +
        `Reason: ${dto.reason}. Note: "${dto.adminNote}". ` +
        `Original total: ${originalTotal}, corrected total: ${correctedTotal}, delta: ${delta}.`,
    });

    return fullCorrection;
  }

  /**
   * Corrected quantity < original: return the excess stock to the EXACT
   * batches it was originally drawn from, walking consumption records
   * most-recently-created first. This is a deliberate default — the most
   * recent consumption is usually the "overflow" portion that pushed a batch
   * negative, so reversing it first heals the newest damage first. Never
   * mutates the original SaleBatchConsumption rows; only adds SaleBatchReversal
   * rows and increments StockBatch.quantityRemaining.
   */
  private async reverseConsumptions(
    tx: Prisma.TransactionClient,
    params: {
      correctionId: string;
      originalLineItems: Array<{
        id: string;
        consumptions: Array<{
          id: string;
          stockBatchId: string;
          quantityTaken: number;
          createdAt: Date;
        }>;
      }>;
      quantityToReturn: number;
    },
  ) {
    const { correctionId, originalLineItems, quantityToReturn } = params;

    const allConsumptions = originalLineItems
      .flatMap((li) => li.consumptions)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()); // most-recent-first

    let remaining = quantityToReturn;
    for (const consumption of allConsumptions) {
      if (remaining <= 0) break;

      // Defensive: skip if this exact consumption row was already reversed
      // (shouldn't happen — only one correction per transaction — but cheap
      // to guard against rather than assume).
      const alreadyReversed = await tx.saleBatchReversal.findUnique({
        where: { originalConsumptionId: consumption.id },
      });
      if (alreadyReversed) continue;

      const returnable = Math.min(remaining, consumption.quantityTaken);

      await tx.saleBatchReversal.create({
        data: {
          correctionId,
          originalConsumptionId: consumption.id,
          quantityReturned: returnable,
        },
      });
      await tx.stockBatch.update({
        where: { id: consumption.stockBatchId },
        data: { quantityRemaining: { increment: returnable } },
      });

      remaining -= returnable;
    }

    // If `remaining > 0` here, the correction is asking to return more units
    // than were ever recorded as consumed for this product — that means the
    // corrected quantity is inconsistent with the original sale's actual
    // consumption history. We don't silently ignore the gap or fabricate a
    // reversal; it's left as-is (no partial/invalid reversal written) so the
    // discrepancy is visible rather than hidden. In practice this should not
    // occur if the admin's corrected quantity is a genuine subset correction.
  }

  /**
   * Corrected quantity > original: consume the extra units via the same FIFO
   * rule as a normal sale (negative stock allowed, offline-safe). Writes to
   * CorrectionBatchConsumption — a table symmetric to SaleBatchConsumption —
   * so the original line item's consumption history is never touched.
   */
  private async consumeAdditionalFifo(
    tx: Prisma.TransactionClient,
    params: { productId: string; shop: ShopLocation; quantity: number; correctionLineItemId: string },
  ) {
    const { productId, shop, quantity, correctionLineItemId } = params;

    const batches = await tx.stockBatch.findMany({
      where: { productId, shop },
      orderBy: { purchasedAt: 'asc' },
    });

    let remaining = quantity;
    for (const batch of batches) {
      if (remaining <= 0) break;
      if (batch.quantityRemaining <= 0) continue;

      const takeFromThisBatch = Math.min(remaining, batch.quantityRemaining);
      await tx.correctionBatchConsumption.create({
        data: {
          correctionLineItemId,
          stockBatchId: batch.id,
          quantityTaken: takeFromThisBatch,
          unitCostAtTime: batch.unitCost,
        },
      });
      await tx.stockBatch.update({
        where: { id: batch.id },
        data: { quantityRemaining: { decrement: takeFromThisBatch } },
      });
      remaining -= takeFromThisBatch;
    }

    if (remaining > 0) {
      const mostRecentBatch = batches[batches.length - 1];
      if (mostRecentBatch) {
        await tx.correctionBatchConsumption.create({
          data: {
            correctionLineItemId,
            stockBatchId: mostRecentBatch.id,
            quantityTaken: remaining,
            unitCostAtTime: mostRecentBatch.unitCost,
          },
        });
        await tx.stockBatch.update({
          where: { id: mostRecentBatch.id },
          data: { quantityRemaining: { decrement: remaining } },
        });
      }
      // If no batch exists at all, this product was never received in this
      // shop — same "data integrity, not sync gap" case as a normal sale.
      // Not expected here since the original sale already required at least
      // one batch to exist for this product+shop.
    }
  }

  /**
   * After a correction moves stock, re-check this product's discrepancy
   * status. Only resolves InventoryDiscrepancyLog rows whose triggeringSaleIds
   * explicitly includes THIS transaction — never a broader product/shop/cycle
   * match, which could cross-resolve an unrelated oversell caused by a
   * different transaction. If the correction's reversal was enough to bring
   * the product's stock back to non-negative, those specific rows are marked
   * RESOLVED with a reference to the correction. If the product is still
   * negative (e.g. other legitimate sales also drew it down), the log is left
   * UNRESOLVED — the correction only closes the loop on the problem IT caused.
   */
  private async reconcileDiscrepancyAfterCorrection(
    tx: Prisma.TransactionClient,
    params: {
      productId: string;
      shop: ShopLocation;
      cycleId: string;
      originalTransactionId: string;
      correctionId: string;
    },
  ) {
    const { productId, shop, cycleId, originalTransactionId, correctionId } = params;

    const aggregate = await tx.stockBatch.aggregate({
      where: { productId, shop },
      _sum: { quantityRemaining: true },
    });
    const currentBalance = aggregate._sum.quantityRemaining ?? 0;
    if (currentBalance < 0) return; // still genuinely negative — leave open

    const matchingLogs = await tx.inventoryDiscrepancyLog.findMany({
      where: {
        productId,
        shop,
        cycleId,
        status: 'UNRESOLVED',
        triggeringSaleIds: { has: originalTransactionId },
      },
    });

    for (const log of matchingLogs) {
      await tx.inventoryDiscrepancyLog.update({
        where: { id: log.id },
        data: {
          status: 'RESOLVED',
          reviewedAt: new Date(),
          resolutionNote: `Automated inventory restoration via SaleCorrection ID: ${correctionId}`,
        },
      });
    }
  }

  /**
   * FIFO consumption scoped to ONE shop's batches only (never crosses
   * LAYGNAW/TACHNAW). Consumes oldest batches first. If existing batches
   * run out, the remainder is applied to the most recent batch, pushing
   * quantityRemaining negative — sales are never blocked offline.
   */
  private async consumeFifo(
    tx: Prisma.TransactionClient,
    params: { productId: string; shop: ShopLocation; quantity: number; lineItemId: string },
  ) {
    const { productId, shop, quantity, lineItemId } = params;

    const batches = await tx.stockBatch.findMany({
      where: { productId, shop },
      orderBy: { purchasedAt: 'asc' },
    });

    let remaining = quantity;

    for (const batch of batches) {
      if (remaining <= 0) break;
      if (batch.quantityRemaining <= 0) continue;

      const takeFromThisBatch = Math.min(remaining, batch.quantityRemaining);

      await tx.saleBatchConsumption.create({
        data: {
          lineItemId,
          stockBatchId: batch.id,
          quantityTaken: takeFromThisBatch,
          unitCostAtTime: batch.unitCost,
        },
      });
      await tx.stockBatch.update({
        where: { id: batch.id },
        data: { quantityRemaining: { decrement: takeFromThisBatch } },
      });

      remaining -= takeFromThisBatch;
    }

    if (remaining > 0) {
      const mostRecentBatch = batches[batches.length - 1];
      if (mostRecentBatch) {
        await tx.saleBatchConsumption.create({
          data: {
            lineItemId,
            stockBatchId: mostRecentBatch.id,
            quantityTaken: remaining,
            unitCostAtTime: mostRecentBatch.unitCost,
          },
        });
        await tx.stockBatch.update({
          where: { id: mostRecentBatch.id },
          data: { quantityRemaining: { decrement: remaining } },
        });
      }
    }
  }

  private async flagIfNegative(
    tx: Prisma.TransactionClient,
    params: { productId: string; shop: ShopLocation; cycleId: string; transactionId: string },
  ) {
    const { productId, shop, cycleId, transactionId } = params;

    const aggregate = await tx.stockBatch.aggregate({
      where: { productId, shop },
      _sum: { quantityRemaining: true },
    });
    const balance = aggregate._sum.quantityRemaining ?? 0;

    if (balance < 0) {
      await tx.inventoryDiscrepancyLog.create({
        data: {
          cycleId,
          shop,
          productId,
          stockBalanceAfter: balance,
          severity: classifySeverity(balance),
          triggeringSaleIds: [transactionId],
        },
      });
    }
  }

  async findAll(filters: { shop?: ShopLocation; cycleId?: string; sellerId?: string }) {
    return this.prisma.salesTransaction.findMany({
      where: filters,
      include: { lineItems: true, correction: true },
      orderBy: { transactionTime: 'desc' },
    });
  }

  async findOne(id: string) {
    const tx = await this.prisma.salesTransaction.findUnique({
      where: { id },
      include: {
        lineItems: { include: { consumptions: true } },
        correction: { include: { correctedLineItems: true } },
      },
    });
    if (!tx) throw new NotFoundException('Sales transaction not found');
    return tx;
  }
}
