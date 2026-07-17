-- CreateEnum
CREATE TYPE "ShopLocation" AS ENUM ('LAYGNAW', 'TACHNAW');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'ACCOUNTING', 'PURCHASING', 'SELLER');

-- CreateEnum
CREATE TYPE "CycleStatus" AS ENUM ('OPEN', 'PENDING_APPROVAL', 'LOCKED');

-- CreateEnum
CREATE TYPE "DiscrepancyStatus" AS ENUM ('UNRESOLVED', 'REVIEWED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "DiscrepancySeverity" AS ENUM ('INFO', 'WARN', 'CRITICAL');

-- CreateEnum
CREATE TYPE "VarianceStatus" AS ENUM ('UNRESOLVED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "WriteOffReason" AS ENUM ('DAMAGED', 'BROKEN', 'EXPIRED_UNSOLD', 'OTHER');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "fullName" TEXT NOT NULL,
    "homeShop" "ShopLocation",
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'piece',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockBatch" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "shop" "ShopLocation" NOT NULL,
    "unitCost" DECIMAL(12,2) NOT NULL,
    "quantityOriginal" INTEGER NOT NULL,
    "quantityRemaining" INTEGER NOT NULL,
    "receivedById" TEXT NOT NULL,
    "purchasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CycleBucket" (
    "id" TEXT NOT NULL,
    "ethiopianYear" INTEGER NOT NULL,
    "ethiopianMonth" INTEGER NOT NULL,
    "cycleNumber" INTEGER NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" "CycleStatus" NOT NULL DEFAULT 'OPEN',
    "lockedById" TEXT,
    "lockedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CycleBucket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesTransaction" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "shop" "ShopLocation" NOT NULL,
    "cycleId" TEXT NOT NULL,
    "transactionTime" TIMESTAMP(3) NOT NULL,
    "syncedAt" TIMESTAMP(3),
    "receiptNumber" INTEGER NOT NULL,
    "totalAmount" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "SalesTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesLineItem" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "lineTotal" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "SalesLineItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaleBatchConsumption" (
    "id" TEXT NOT NULL,
    "lineItemId" TEXT NOT NULL,
    "stockBatchId" TEXT NOT NULL,
    "quantityTaken" INTEGER NOT NULL,
    "unitCostAtTime" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "SaleBatchConsumption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashHandoverLedger" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "shop" "ShopLocation" NOT NULL,
    "reportedById" TEXT NOT NULL,
    "systemExpectedCash" DECIMAL(12,2) NOT NULL,
    "actualCashCollected" DECIMAL(12,2) NOT NULL,
    "variance" DECIMAL(12,2) NOT NULL,
    "bankDepositReference" TEXT,
    "handedOverAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashHandoverLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashVarianceAudit" (
    "id" TEXT NOT NULL,
    "handoverId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "varianceAmount" DECIMAL(12,2) NOT NULL,
    "status" "VarianceStatus" NOT NULL DEFAULT 'UNRESOLVED',
    "resolutionNote" TEXT,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashVarianceAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryDiscrepancyLog" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "shop" "ShopLocation" NOT NULL,
    "productId" TEXT NOT NULL,
    "stockBalanceAfter" INTEGER NOT NULL,
    "severity" "DiscrepancySeverity" NOT NULL,
    "triggeringSaleIds" TEXT[],
    "status" "DiscrepancyStatus" NOT NULL DEFAULT 'UNRESOLVED',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "flaggedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryDiscrepancyLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryWriteOff" (
    "id" TEXT NOT NULL,
    "stockBatchId" TEXT NOT NULL,
    "shop" "ShopLocation" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" "WriteOffReason" NOT NULL,
    "note" TEXT,
    "costImpact" DECIMAL(12,2) NOT NULL,
    "reportedById" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryWriteOff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseEntry" (
    "id" TEXT NOT NULL,
    "shop" "ShopLocation" NOT NULL,
    "cycleId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "note" TEXT,
    "reportedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "performedById" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_homeShop_idx" ON "User"("homeShop");

-- CreateIndex
CREATE INDEX "Product_name_idx" ON "Product"("name");

-- CreateIndex
CREATE INDEX "StockBatch_productId_shop_purchasedAt_idx" ON "StockBatch"("productId", "shop", "purchasedAt");

-- CreateIndex
CREATE INDEX "StockBatch_shop_idx" ON "StockBatch"("shop");

-- CreateIndex
CREATE INDEX "CycleBucket_status_idx" ON "CycleBucket"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CycleBucket_ethiopianYear_ethiopianMonth_cycleNumber_key" ON "CycleBucket"("ethiopianYear", "ethiopianMonth", "cycleNumber");

-- CreateIndex
CREATE INDEX "SalesTransaction_cycleId_idx" ON "SalesTransaction"("cycleId");

-- CreateIndex
CREATE INDEX "SalesTransaction_shop_transactionTime_idx" ON "SalesTransaction"("shop", "transactionTime");

-- CreateIndex
CREATE INDEX "SalesTransaction_sellerId_idx" ON "SalesTransaction"("sellerId");

-- CreateIndex
CREATE INDEX "SalesLineItem_transactionId_idx" ON "SalesLineItem"("transactionId");

-- CreateIndex
CREATE INDEX "SalesLineItem_productId_idx" ON "SalesLineItem"("productId");

-- CreateIndex
CREATE INDEX "SaleBatchConsumption_lineItemId_idx" ON "SaleBatchConsumption"("lineItemId");

-- CreateIndex
CREATE INDEX "SaleBatchConsumption_stockBatchId_idx" ON "SaleBatchConsumption"("stockBatchId");

-- CreateIndex
CREATE INDEX "CashHandoverLedger_cycleId_shop_idx" ON "CashHandoverLedger"("cycleId", "shop");

-- CreateIndex
CREATE UNIQUE INDEX "CashVarianceAudit_handoverId_key" ON "CashVarianceAudit"("handoverId");

-- CreateIndex
CREATE INDEX "CashVarianceAudit_status_idx" ON "CashVarianceAudit"("status");

-- CreateIndex
CREATE INDEX "CashVarianceAudit_sellerId_idx" ON "CashVarianceAudit"("sellerId");

-- CreateIndex
CREATE INDEX "InventoryDiscrepancyLog_status_idx" ON "InventoryDiscrepancyLog"("status");

-- CreateIndex
CREATE INDEX "InventoryDiscrepancyLog_severity_idx" ON "InventoryDiscrepancyLog"("severity");

-- CreateIndex
CREATE INDEX "InventoryDiscrepancyLog_shop_cycleId_idx" ON "InventoryDiscrepancyLog"("shop", "cycleId");

-- CreateIndex
CREATE INDEX "InventoryWriteOff_cycleId_shop_idx" ON "InventoryWriteOff"("cycleId", "shop");

-- CreateIndex
CREATE INDEX "ExpenseEntry_cycleId_shop_idx" ON "ExpenseEntry"("cycleId", "shop");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_performedById_idx" ON "AuditLog"("performedById");

-- AddForeignKey
ALTER TABLE "StockBatch" ADD CONSTRAINT "StockBatch_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockBatch" ADD CONSTRAINT "StockBatch_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CycleBucket" ADD CONSTRAINT "CycleBucket_lockedById_fkey" FOREIGN KEY ("lockedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTransaction" ADD CONSTRAINT "SalesTransaction_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesTransaction" ADD CONSTRAINT "SalesTransaction_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "CycleBucket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesLineItem" ADD CONSTRAINT "SalesLineItem_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "SalesTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesLineItem" ADD CONSTRAINT "SalesLineItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleBatchConsumption" ADD CONSTRAINT "SaleBatchConsumption_lineItemId_fkey" FOREIGN KEY ("lineItemId") REFERENCES "SalesLineItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleBatchConsumption" ADD CONSTRAINT "SaleBatchConsumption_stockBatchId_fkey" FOREIGN KEY ("stockBatchId") REFERENCES "StockBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashHandoverLedger" ADD CONSTRAINT "CashHandoverLedger_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "CycleBucket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashHandoverLedger" ADD CONSTRAINT "CashHandoverLedger_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashVarianceAudit" ADD CONSTRAINT "CashVarianceAudit_handoverId_fkey" FOREIGN KEY ("handoverId") REFERENCES "CashHandoverLedger"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashVarianceAudit" ADD CONSTRAINT "CashVarianceAudit_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashVarianceAudit" ADD CONSTRAINT "CashVarianceAudit_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryDiscrepancyLog" ADD CONSTRAINT "InventoryDiscrepancyLog_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "CycleBucket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryDiscrepancyLog" ADD CONSTRAINT "InventoryDiscrepancyLog_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryDiscrepancyLog" ADD CONSTRAINT "InventoryDiscrepancyLog_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryWriteOff" ADD CONSTRAINT "InventoryWriteOff_stockBatchId_fkey" FOREIGN KEY ("stockBatchId") REFERENCES "StockBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryWriteOff" ADD CONSTRAINT "InventoryWriteOff_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryWriteOff" ADD CONSTRAINT "InventoryWriteOff_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "CycleBucket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseEntry" ADD CONSTRAINT "ExpenseEntry_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "CycleBucket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseEntry" ADD CONSTRAINT "ExpenseEntry_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
