-- Solo agrega. Cuentas opcionales, reportes y moderación que se puede deshacer.
CREATE TYPE "Role" AS ENUM ('USER', 'MODERATOR', 'ADMIN');

CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "recoveryHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "blockedAt" TIMESTAMP(3),
    "mutedBy" TEXT,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Account_username_key" ON "Account"("username");

ALTER TABLE "Device" ADD COLUMN "accountId" TEXT,
    ADD COLUMN "signedInAt" TIMESTAMP(3),
    ADD COLUMN "mutedBy" TEXT;
CREATE INDEX "Device_accountId_idx" ON "Device"("accountId");
ALTER TABLE "Device" ADD CONSTRAINT "Device_accountId_fkey"
    FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- La acción de moderación que lo ocultó; null si está a la vista.
ALTER TABLE "TicketItem" ADD COLUMN "hiddenBy" TEXT;
ALTER TABLE "Product" ADD COLUMN "hiddenBy" TEXT;

CREATE TABLE "PriceReport" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "storeKey" TEXT NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedBy" TEXT,

    CONSTRAINT "PriceReport_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PriceReport_deviceId_productId_storeKey_price_key"
    ON "PriceReport"("deviceId", "productId", "storeKey", "price");
CREATE INDEX "PriceReport_resolvedBy_idx" ON "PriceReport"("resolvedBy");
ALTER TABLE "PriceReport" ADD CONSTRAINT "PriceReport_deviceId_fkey"
    FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PriceReport" ADD CONSTRAINT "PriceReport_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Quién moderó qué. Sobrevive a la cuenta: el nombre queda escrito.
CREATE TABLE "ModerationAction" (
    "id" TEXT NOT NULL,
    "moderator" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "productId" TEXT,
    "storeKey" TEXT,
    "price" DECIMAL(12,2),
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undoneAt" TIMESTAMP(3),
    "undoneBy" TEXT,

    CONSTRAINT "ModerationAction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ModerationAction_createdAt_idx" ON "ModerationAction"("createdAt");
