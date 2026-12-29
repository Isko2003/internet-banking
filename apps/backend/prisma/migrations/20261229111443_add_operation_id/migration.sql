-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "operationId" UUID;

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "operationId" UUID;

-- AlterTable
ALTER TABLE "Transfer" ADD COLUMN     "operationId" UUID;

-- AlterTable
ALTER TABLE "UserTransfer" ADD COLUMN     "operationId" UUID;

-- CreateIndex
CREATE INDEX "Transaction_operationId_idx" ON "Transaction"("operationId");
