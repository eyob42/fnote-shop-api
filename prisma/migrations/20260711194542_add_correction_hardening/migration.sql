/*
  Warnings:

  - Added the required column `sellerId` to the `CashHandoverLedger` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "CashHandoverLedger" ADD COLUMN     "sellerId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "InventoryDiscrepancyLog" ADD COLUMN     "resolutionNote" TEXT;

-- AlterTable
ALTER TABLE "SaleBatchConsumption" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "SaleBatchReversal" (
    "id" TEXT NOT NULL,
    "correctionId" TEXT NOT NULL,
    "originalConsumptionId" TEXT NOT NULL,
    "quantityReturned" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SaleBatchReversal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CorrectionBatchConsumption" (
    "id" TEXT NOT NULL,
    "correctionLineItemId" TEXT NOT NULL,
    "stockBatchId" TEXT NOT NULL,
    "quantityTaken" INTEGER NOT NULL,
    "unitCostAtTime" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "CorrectionBatchConsumption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SaleBatchReversal_originalConsumptionId_key" ON "SaleBatchReversal"("originalConsumptionId");

-- CreateIndex
CREATE INDEX "SaleBatchReversal_correctionId_idx" ON "SaleBatchReversal"("correctionId");

-- CreateIndex
CREATE INDEX "CorrectionBatchConsumption_correctionLineItemId_idx" ON "CorrectionBatchConsumption"("correctionLineItemId");

-- CreateIndex
CREATE INDEX "CorrectionBatchConsumption_stockBatchId_idx" ON "CorrectionBatchConsumption"("stockBatchId");

-- CreateIndex
CREATE INDEX "CashHandoverLedger_sellerId_cycleId_idx" ON "CashHandoverLedger"("sellerId", "cycleId");

-- AddForeignKey
ALTER TABLE "CashHandoverLedger" ADD CONSTRAINT "CashHandoverLedger_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleBatchReversal" ADD CONSTRAINT "SaleBatchReversal_correctionId_fkey" FOREIGN KEY ("correctionId") REFERENCES "SaleCorrection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleBatchReversal" ADD CONSTRAINT "SaleBatchReversal_originalConsumptionId_fkey" FOREIGN KEY ("originalConsumptionId") REFERENCES "SaleBatchConsumption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectionBatchConsumption" ADD CONSTRAINT "CorrectionBatchConsumption_correctionLineItemId_fkey" FOREIGN KEY ("correctionLineItemId") REFERENCES "CorrectionLineItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectionBatchConsumption" ADD CONSTRAINT "CorrectionBatchConsumption_stockBatchId_fkey" FOREIGN KEY ("stockBatchId") REFERENCES "StockBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
