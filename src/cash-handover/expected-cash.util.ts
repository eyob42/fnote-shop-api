import { Prisma } from '@prisma/client';

type PrismaLike = {
  salesTransaction: { aggregate: (args: any) => Promise<any> };
  saleCorrection: { findMany: (args: any) => Promise<any> };
};

/**
 * The single source of truth for "what a seller's sales should total,
 * accounting for any corrections" within one cycle. Used by:
 *   - CashHandoverService.createHandover() (initial computation)
 *   - CashHandoverService.reapplyCorrections() (retroactive update)
 *   - test/sales.e2e-spec.ts (assertions) — imported directly, not
 *     reimplemented, so the test can never silently drift from production.
 */
export async function computeSellerExpectedCash(
  prisma: PrismaLike,
  sellerId: string,
  cycleId: string,
): Promise<Prisma.Decimal> {
  const salesAgg = await prisma.salesTransaction.aggregate({
    where: { sellerId, cycleId },
    _sum: { totalAmount: true },
  });
  const rawTotal: Prisma.Decimal = salesAgg._sum.totalAmount ?? new Prisma.Decimal(0);

  const corrections = await prisma.saleCorrection.findMany({
    where: { originalTransaction: { sellerId, cycleId } },
    include: { correctedLineItems: true, originalTransaction: true },
  });

  const delta = corrections.reduce((sum: Prisma.Decimal, c: any) => {
    const correctedTotal = c.correctedLineItems.reduce(
      (s: Prisma.Decimal, li: any) => s.plus(li.lineTotal),
      new Prisma.Decimal(0),
    );
    return sum.plus(correctedTotal.minus(c.originalTransaction.totalAmount));
  }, new Prisma.Decimal(0));

  return rawTotal.plus(delta);
}
