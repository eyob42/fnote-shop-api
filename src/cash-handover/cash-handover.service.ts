import { Injectable, NotFoundException } from '@nestjs/common';
import { CycleStatus, Prisma, VarianceStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { CreateHandoverDto } from './dto/create-handover.dto';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { computeSellerExpectedCash } from './expected-cash.util';

@Injectable()
export class CashHandoverService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async createHandover(dto: CreateHandoverDto, reportingUser: JwtPayload) {
    const seller = await this.prisma.user.findUnique({ where: { id: dto.sellerId } });
    if (!seller || !seller.homeShop) {
      throw new NotFoundException('Seller not found or has no assigned shop');
    }

    const systemExpectedCash = await computeSellerExpectedCash(
      this.prisma,
      dto.sellerId,
      dto.cycleId,
    );
    const actual = new Prisma.Decimal(dto.actualCashCollected);
    const variance = actual.minus(systemExpectedCash);
    const shop = seller.homeShop!; // guaranteed non-null by the guard above

    const result = await this.prisma.$transaction(async (tx) => {
      const handover = await tx.cashHandoverLedger.create({
        data: {
          cycleId: dto.cycleId,
          shop,
          sellerId: dto.sellerId,
          reportedById: reportingUser.sub,
          systemExpectedCash,
          actualCashCollected: actual,
          variance,
          bankDepositReference: dto.bankDepositReference,
        },
      });

      // Record-and-flag: the handover always completes. A non-zero variance
      // creates an audit row, never a block.
      if (!variance.isZero()) {
        await tx.cashVarianceAudit.create({
          data: {
            handoverId: handover.id,
            sellerId: dto.sellerId,
            varianceAmount: variance,
            status: VarianceStatus.UNRESOLVED,
          },
        });
      }

      return tx.cashHandoverLedger.findUnique({
        where: { id: handover.id },
        include: { varianceAudit: true },
      });
    });

    await this.auditLog.record({
      performedById: reportingUser.sub,
      entityType: 'CashHandoverLedger',
      entityId: result!.id,
      action: variance.isZero() ? 'CASH_HANDOVER_CLEAN' : 'CASH_HANDOVER_VARIANCE_FLAGGED',
      details:
        `Seller "${seller.username}" (${shop}) handed over ${actual} birr. ` +
        `System expected: ${systemExpectedCash}. Variance: ${variance}.`,
    });

    return result;
  }

  /**
   * Called by SalesService.createCorrection() after a correction changes what
   * a seller's sales should total. Re-scores ONLY handovers that are still
   * "open" — no resolved variance and the cycle isn't locked yet. A handover
   * that's already been reconciled and the cycle closed is left untouched,
   * as a frozen historical snapshot — mutating a closed financial record
   * after the fact would be worse than leaving a stale-but-superseded one
   * alone (that case shouldn't arise anyway, since cycles can't lock while
   * an unresolved variance exists — see CyclesService.lockCycle).
   *
   * Every matching open handover gets updated (not just the most recent) —
   * otherwise two open handovers for the same seller+cycle could show two
   * different "total expected" numbers with no way to tell which is current.
   */
  async reapplyCorrections(
    tx: Prisma.TransactionClient,
    params: { sellerId: string; cycleId: string; correctedById: string; correctionId: string },
  ) {
    const { sellerId, cycleId, correctedById, correctionId } = params;

    const openHandovers = await tx.cashHandoverLedger.findMany({
      where: {
        sellerId,
        cycleId,
        cycle: { status: { not: CycleStatus.LOCKED } },
        OR: [
          { varianceAudit: null }, // was already clean, may now have a variance
          { varianceAudit: { status: { not: VarianceStatus.RESOLVED } } },
        ],
      },
      include: { varianceAudit: true },
    });

    for (const handover of openHandovers) {
      const newExpectedCash = await computeSellerExpectedCash(tx, sellerId, cycleId);
      const newVariance = handover.actualCashCollected.minus(newExpectedCash);

      await tx.cashHandoverLedger.update({
        where: { id: handover.id },
        data: { systemExpectedCash: newExpectedCash, variance: newVariance },
      });

      if (handover.varianceAudit) {
        await tx.cashVarianceAudit.update({
          where: { id: handover.varianceAudit.id },
          data: {
            varianceAmount: newVariance,
            status: newVariance.isZero() ? VarianceStatus.RESOLVED : VarianceStatus.UNRESOLVED,
          },
        });
      } else if (!newVariance.isZero()) {
        await tx.cashVarianceAudit.create({
          data: {
            handoverId: handover.id,
            sellerId,
            varianceAmount: newVariance,
            status: VarianceStatus.UNRESOLVED,
          },
        });
      }

      await this.auditLog.record({
        performedById: correctedById,
        entityType: 'CashHandoverLedger',
        entityId: handover.id,
        action: 'CASH_HANDOVER_REVISED_BY_CORRECTION',
        details:
          `Handover revised due to SaleCorrection ${correctionId}. ` +
          `New expected cash: ${newExpectedCash}. New variance: ${newVariance}.`,
      });
    }

    return openHandovers.length;
  }

  async findAll(filters: { cycleId?: string }) {
    return this.prisma.cashHandoverLedger.findMany({
      where: filters,
      include: { varianceAudit: true },
      orderBy: { handedOverAt: 'desc' },
    });
  }

  async resolveVariance(varianceId: string, accountantId: string, resolutionNote: string) {
    const updated = await this.prisma.cashVarianceAudit.update({
      where: { id: varianceId },
      data: {
        status: VarianceStatus.RESOLVED,
        resolutionNote,
        resolvedById: accountantId,
        resolvedAt: new Date(),
      },
    });

    await this.auditLog.record({
      performedById: accountantId,
      entityType: 'CashVarianceAudit',
      entityId: varianceId,
      action: 'CASH_VARIANCE_RESOLVED',
      details: `Variance resolved. Note: "${resolutionNote}".`,
    });

    return updated;
  }
}
