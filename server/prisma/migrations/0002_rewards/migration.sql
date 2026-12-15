-- AlterTable
ALTER TABLE "User" ADD COLUMN     "adReceipts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "weeklyDamage" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "checkoutAt" TIMESTAMP(3),
ADD COLUMN     "droppedCardId" INTEGER;

-- CreateTable
CREATE TABLE "Season" (
    "monday" TEXT NOT NULL,

    CONSTRAINT "Season_pkey" PRIMARY KEY ("monday")
);

