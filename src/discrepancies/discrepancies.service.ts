import { Injectable } from '@nestjs/common';
import { DiscrepancySeverity, DiscrepancyStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';

// Sensitive thresholds, as agreed: INFO up to -2, WARN up to -9, CRITICAL -10+.
// (The -5 boundary mentioned for WARN left a gap up to -10; WARN is treated
// as covering -3..-9 so every magnitude maps to exactly one tier — flagged
// as an assumption worth a quick confirm.)
export function classifySeverity(stockBalanceAfter: number): DiscrepancySeverity {
  const magnitude = Math.abs(stockBalanceAfter);
  if (magnitude <= 2) return DiscrepancySeverity.INFO;
  if (magnitude <= 9) return DiscrepancySeverity.WARN;
  return DiscrepancySeverity.CRITICAL;
}

@Injectable()
export class DiscrepanciesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async findAll(filters: { status?: DiscrepancyStatus; severity?: DiscrepancySeverity }) {
    return this.prisma.inventoryDiscrepancyLog.findMany({
      where: filters,
      include: { product: true },
      orderBy: { flaggedAt: 'desc' },
    });
  }

  async review(id: string, reviewerId: string, resolve: boolean) {
    const log = await this.prisma.inventoryDiscrepancyLog.update({
      where: { id },
      data: {
        status: resolve ? DiscrepancyStatus.RESOLVED : DiscrepancyStatus.REVIEWED,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
      },
    });

    await this.auditLog.record({
      performedById: reviewerId,
      entityType: 'InventoryDiscrepancyLog',
      entityId: id,
      action: resolve ? 'DISCREPANCY_RESOLVED' : 'DISCREPANCY_REVIEWED',
      details: `Discrepancy on product ${log.productId} (${log.shop}) marked ${log.status}.`,
    });

    return log;
  }
}
