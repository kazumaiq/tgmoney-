-- CreateEnum
CREATE TYPE "CardSlot" AS ENUM ('WEAPON', 'ARMOR', 'GADGET', 'DRONE');

-- CreateEnum
CREATE TYPE "CardRarity" AS ENUM ('COMMON', 'RARE', 'EPIC', 'LEGENDARY');

-- CreateEnum
CREATE TYPE "RaidStatus" AS ENUM ('ACTIVE', 'WON', 'EXPIRED');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('PENDING', 'PAID', 'FAILED');

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "telegramId" BIGINT NOT NULL,
    "username" TEXT,
    "firstName" TEXT NOT NULL,
    "photoUrl" TEXT,
    "level" INTEGER NOT NULL DEFAULT 1,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "currentBossOrder" INTEGER NOT NULL DEFAULT 1,
    "energy" INTEGER NOT NULL DEFAULT 100,
    "maxEnergy" INTEGER NOT NULL DEFAULT 100,
    "energyUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "credits" BIGINT NOT NULL DEFAULT 500,
    "passiveIncomePerHour" INTEGER NOT NULL DEFAULT 50,
    "lastPassiveClaimAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vipUntil" TIMESTAMP(3),
    "starterPackBought" BOOLEAN NOT NULL DEFAULT false,
    "critBuffHitsLeft" INTEGER NOT NULL DEFAULT 0,
    "adsWatchedToday" INTEGER NOT NULL DEFAULT 0,
    "lastAdResetDate" TEXT NOT NULL DEFAULT '',
    "referrerId" BIGINT,
    "clanId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Card" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slot" "CardSlot" NOT NULL,
    "rarity" "CardRarity" NOT NULL,
    "baseDps" INTEGER NOT NULL,
    "baseCritChance" DOUBLE PRECISION NOT NULL,
    "baseUpgradeCost" INTEGER NOT NULL,
    "svgType" TEXT NOT NULL,

    CONSTRAINT "Card_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserCard" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "cardId" INTEGER NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 1,
    "copies" INTEGER NOT NULL DEFAULT 1,
    "isEquipped" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "UserCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Boss" (
    "id" SERIAL NOT NULL,
    "levelOrder" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "isElite" BOOLEAN NOT NULL DEFAULT false,
    "maxHp" BIGINT NOT NULL,
    "timeLimitSec" INTEGER NOT NULL,
    "rewardCredits" BIGINT NOT NULL,
    "rewardXp" INTEGER NOT NULL,
    "cardDropChance" DOUBLE PRECISION NOT NULL,
    "svgType" TEXT NOT NULL,

    CONSTRAINT "Boss_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActiveRaid" (
    "id" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "bossId" INTEGER NOT NULL,
    "creatorId" INTEGER NOT NULL,
    "currentHp" BIGINT NOT NULL,
    "maxHp" BIGINT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "status" "RaidStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActiveRaid_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaidParticipant" (
    "id" SERIAL NOT NULL,
    "raidId" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "damageDealt" BIGINT NOT NULL DEFAULT 0,
    "hitsCount" INTEGER NOT NULL DEFAULT 0,
    "freeAllyStrikeUsed" BOOLEAN NOT NULL DEFAULT false,
    "rewardClaimed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "RaidParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Clan" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "totalWeeklyDamage" BIGINT NOT NULL DEFAULT 0,
    "maxMembers" INTEGER NOT NULL DEFAULT 20,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Clan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "payload" TEXT NOT NULL,
    "itemSlug" TEXT NOT NULL,
    "starsAmount" INTEGER NOT NULL,
    "telegramPaymentChargeId" TEXT,
    "status" "TransactionStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_telegramId_key" ON "User"("telegramId");

-- CreateIndex
CREATE INDEX "User_clanId_idx" ON "User"("clanId");

-- CreateIndex
CREATE INDEX "User_referrerId_idx" ON "User"("referrerId");

-- CreateIndex
CREATE UNIQUE INDEX "Card_slug_key" ON "Card"("slug");

-- CreateIndex
CREATE INDEX "UserCard_userId_idx" ON "UserCard"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserCard_userId_cardId_key" ON "UserCard"("userId", "cardId");

-- CreateIndex
CREATE UNIQUE INDEX "Boss_levelOrder_key" ON "Boss"("levelOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ActiveRaid_inviteCode_key" ON "ActiveRaid"("inviteCode");

-- CreateIndex
CREATE INDEX "ActiveRaid_creatorId_status_idx" ON "ActiveRaid"("creatorId", "status");

-- CreateIndex
CREATE INDEX "ActiveRaid_status_expiresAt_idx" ON "ActiveRaid"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "RaidParticipant_userId_idx" ON "RaidParticipant"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "RaidParticipant_raidId_userId_key" ON "RaidParticipant"("raidId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Clan_name_key" ON "Clan"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Clan_tag_key" ON "Clan"("tag");

-- CreateIndex
CREATE UNIQUE INDEX "Clan_ownerId_key" ON "Clan"("ownerId");

-- CreateIndex
CREATE INDEX "Clan_totalWeeklyDamage_idx" ON "Clan"("totalWeeklyDamage" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_payload_key" ON "Transaction"("payload");

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_telegramPaymentChargeId_key" ON "Transaction"("telegramPaymentChargeId");

-- CreateIndex
CREATE INDEX "Transaction_userId_idx" ON "Transaction"("userId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_clanId_fkey" FOREIGN KEY ("clanId") REFERENCES "Clan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserCard" ADD CONSTRAINT "UserCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserCard" ADD CONSTRAINT "UserCard_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "Card"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActiveRaid" ADD CONSTRAINT "ActiveRaid_bossId_fkey" FOREIGN KEY ("bossId") REFERENCES "Boss"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActiveRaid" ADD CONSTRAINT "ActiveRaid_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaidParticipant" ADD CONSTRAINT "RaidParticipant_raidId_fkey" FOREIGN KEY ("raidId") REFERENCES "ActiveRaid"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaidParticipant" ADD CONSTRAINT "RaidParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Clan" ADD CONSTRAINT "Clan_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

