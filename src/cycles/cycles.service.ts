import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CycleStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { cycleWindowBounds, resolveCycleForDate } from '../common/ethiopian-calendar.util';

const Decimal = Prisma.Decimal;

@Injectable()
export class CyclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  /**
   * Core "grace period" rule: sales must never be blocked by an unlocked
   * previous cycle. If no CycleBucket exists yet for the Ethiopian window
   * that `date` falls into, create it as OPEN — the old cycle simply stays
   * in whatever status it was (OPEN or PENDING_APPROVAL) until Accounting
   * locks it separately. Cycle assignment always follows device time.
   */
  async findOrCreateCycleForDate(date: Date) {
    const { ethiopianYear, ethiopianMonth, cycleNumber } = resolveCycleForDate(date);

    const existing = await this.prisma.cycleBucket.findUnique({
      where: {
        ethiopianYear_ethiopianMonth_cycleNumber: {
          ethiopianYear,
          ethiopianMonth,
          cycleNumber,
        },
      },
    });
    if (existing) return existing;

    const { startDate, endDate } = cycleWindowBounds(ethiopianYear, ethiopianMonth, cycleNumber as 1 | 2);

    return this.prisma.cycleBucket.create({
      data: {
        ethiopianYear,
        ethiopianMonth,
        cycleNumber,
        startDate,
        endDate,
        status: CycleStatus.OPEN,
      },
    });
  }

  async findAll() {
    return this.prisma.cycleBucket.findMany({ orderBy: { startDate: 'desc' } });
  }

  async findOne(id: string) {
    const cycle = await this.prisma.cycleBucket.findUnique({ where: { id } });
    if (!cycle) throw new NotFoundException('Cycle not found');
    return cycle;
  }

  /** Marks a cycle PENDING_APPROVAL — typically called by a scheduled job at the 15/30-day boundary. */
  async markPendingApproval(id: string) {
    const cycle = await this.findOne(id);
    if (cycle.status !== CycleStatus.OPEN) {
      throw new BadRequestException('Only an OPEN cycle can move to PENDING_APPROVAL');
    }
    return this.prisma.cycleBucket.update({
      where: { id },
      data: { status: CycleStatus.PENDING_APPROVAL },
    });
  }

  /**
   * Accounting locks a cycle only after reconciliation (see CashHandoverService).
   * This does not touch sales, stock, or discrepancies — those are independent
   * of lock status by design (rule 1 & 3 from the architecture discussion).
   */
  async lockCycle(id: string, accountantUserId: string) {
    const cycle = await this.findOne(id);
    if (cycle.status === CycleStatus.LOCKED) {
      throw new BadRequestException('Cycle is already locked');
    }

    const unresolvedVariances = await this.prisma.cashVarianceAudit.count({
      where: { status: 'UNRESOLVED', handover: { cycleId: id } },
    });
    if (unresolvedVariances > 0) {
      throw new BadRequestException(
        'Cannot lock: unresolved cash variances exist for this cycle. Resolve them first.',
      );
    }

    const locked = await this.prisma.cycleBucket.update({
      where: { id },
      data: { status: CycleStatus.LOCKED, lockedById: accountantUserId, lockedAt: new Date() },
    });

    await this.auditLog.record({
      performedById: accountantUserId,
      entityType: 'CycleBucket',
      entityId: id,
      action: 'CYCLE_LOCK',
      details: `Cycle ${cycle.ethiopianYear}/${cycle.ethiopianMonth}/${cycle.cycleNumber} locked after reconciliation.`,
    });

    return locked;
  }

  /**
   * Powers the Accounting Reconciliation Board: expected cash, total expenses,
   * and calculated net profit = Sales - COGS(FIFO) - Expenses - Write-Offs.
   *
   * Corrections are accounted for explicitly: the raw sales total is shown
   * alongside the correction delta so accounting can see both numbers.
   * The corrected total (not raw) is used for expectedCash and netProfit.
   */
  async computeCycleSummary(cycleId: string) {
    await this.findOne(cycleId); // 404s if not found

    const salesAgg = await this.prisma.salesTransaction.aggregate({
      where: { cycleId },
      _sum: { totalAmount: true },
    });
    const rawSalesTotal = salesAgg._sum.totalAmount ?? new Decimal(0);

    // Fetch all corrections for transactions in this cycle and sum their
    // corrected line item totals. The delta = correctedTotal - originalTotal
    // per correction. We show both raw and corrected so accounting can see
    // exactly what was changed and by how much.
    const corrections = await this.prisma.saleCorrection.findMany({
      where: { originalTransaction: { cycleId } },
      include: { correctedLineItems: true, originalTransaction: true },
    });

    let correctionDelta = new Decimal(0);
    const correctionBreakdown = corrections.map((c) => {
      const correctedTotal = c.correctedLineItems.reduce(
        (sum, li) => sum.plus(li.lineTotal),
        new Decimal(0),
      );
      const delta = correctedTotal.minus(c.originalTransaction.totalAmount);
      correctionDelta = correctionDelta.plus(delta);
      return {
        correctionId: c.id,
        originalTransactionId: c.originalTransactionId,
        reason: c.reason,
        originalTotal: c.originalTransaction.totalAmount,
        correctedTotal,
        delta,
      };
    });

    // expectedCash = what accounting should actually collect, after corrections
    const adjustedSalesTotal = rawSalesTotal.plus(correctionDelta);

    const expensesAgg = await this.prisma.expenseEntry.aggregate({
      where: { cycleId },
      _sum: { amount: true },
    });
    const totalExpenses = expensesAgg._sum.amount ?? new Decimal(0);

    const writeOffsAgg = await this.prisma.inventoryWriteOff.aggregate({
      where: { cycleId },
      _sum: { costImpact: true },
    });
    const totalWriteOffCost = writeOffsAgg._sum.costImpact ?? new Decimal(0);

    // COGS(FIFO): sum of quantityTaken * unitCostAtTime across every batch
    // consumption belonging to a line item whose parent transaction is in
    // this cycle. Computed in application code (not a single SQL aggregate)
    // because it spans a multiplication across two joined tables.
    const consumptions = await this.prisma.saleBatchConsumption.findMany({
      where: { lineItem: { transaction: { cycleId } } },
      select: { quantityTaken: true, unitCostAtTime: true },
    });
    const cogs = consumptions.reduce(
      (sum, c) => sum.plus(c.unitCostAtTime.mul(c.quantityTaken)),
      new Decimal(0),
    );

    const netProfit = adjustedSalesTotal.minus(cogs).minus(totalExpenses).minus(totalWriteOffCost);

    return {
      cycleId,
      // Raw total from SalesTransaction rows — never modified
      rawSalesTotal,
      // Delta applied by admin corrections this cycle
      correctionDelta,
      correctionBreakdown,
      // Adjusted total = what accounting should actually collect
      expectedCash: adjustedSalesTotal,
      totalExpenses,
      totalWriteOffCost,
      cogs,
      netProfit,
    };
  }
}
