/*
  Warnings:

  - You are about to drop the column `limitAmount` on the `budgets` table. All the data in the column will be lost.
  - You are about to drop the column `currentAmount` on the `financial_goals` table. All the data in the column will be lost.
  - You are about to drop the column `targetAmount` on the `financial_goals` table. All the data in the column will be lost.
  - Added the required column `limitAmountCents` to the `budgets` table without a default value. This is not possible if the table is not empty.
  - Added the required column `targetAmountCents` to the `financial_goals` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "RecurrenceFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY');

-- AlterTable
ALTER TABLE "budgets" DROP COLUMN "limitAmount",
ADD COLUMN     "limitAmountCents" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "financial_goals" DROP COLUMN "currentAmount",
DROP COLUMN "targetAmount",
ADD COLUMN     "currentAmountCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "targetAmountCents" INTEGER NOT NULL,
ALTER COLUMN "deadline" SET DATA TYPE DATE;

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "transferGroupId" TEXT,
ALTER COLUMN "categoryId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "recurring_transactions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "type" "TransactionType" NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "frequency" "RecurrenceFrequency" NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "nextRunDate" DATE NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recurring_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "recurring_transactions_userId_isActive_idx" ON "recurring_transactions"("userId", "isActive");

-- CreateIndex
CREATE INDEX "recurring_transactions_nextRunDate_isActive_idx" ON "recurring_transactions"("nextRunDate", "isActive");

-- CreateIndex
CREATE INDEX "transactions_userId_transferGroupId_idx" ON "transactions"("userId", "transferGroupId");

-- AddForeignKey
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "financial_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
