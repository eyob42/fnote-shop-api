-- CreateEnum
CREATE TYPE "CorrectionReason" AS ENUM ('WRONG_QUANTITY', 'WRONG_PRODUCT', 'DUPLICATE_ENTRY', 'OTHER');

-- CreateTable
CREATE TABLE "SaleCorrection" (
    "id" TEXT NOT NULL,
    "originalTransactionId" TEXT NOT NULL,
    "reason" "CorrectionReason" NOT NULL,
    "adminNote" TEXT NOT NULL,
    "correctedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SaleCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CorrectionLineItem" (
    "id" TEXT NOT NULL,
    "correctionId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "lineTotal" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "CorrectionLineItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SaleCorrection_originalTransactionId_key" ON "SaleCorrection"("originalTransactionId");

-- CreateIndex
CREATE INDEX "SaleCorrection_correctedById_idx" ON "SaleCorrection"("correctedById");

-- CreateIndex
CREATE INDEX "CorrectionLineItem_correctionId_idx" ON "CorrectionLineItem"("correctionId");

-- AddForeignKey
ALTER TABLE "SaleCorrection" ADD CONSTRAINT "SaleCorrection_originalTransactionId_fkey" FOREIGN KEY ("originalTransactionId") REFERENCES "SalesTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleCorrection" ADD CONSTRAINT "SaleCorrection_correctedById_fkey" FOREIGN KEY ("correctedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectionLineItem" ADD CONSTRAINT "CorrectionLineItem_correctionId_fkey" FOREIGN KEY ("correctionId") REFERENCES "SaleCorrection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
