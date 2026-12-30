-- Solo agrega. La condición de la oferta («2x1», «socio»…); null si no se conoce.
ALTER TABLE "TicketItem" ADD COLUMN "promo" TEXT;

-- Nombres que se unieron mal y se separaron a mano (npm run products:separar).
CREATE TABLE "ProductSplit" (
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductSplit_pkey" PRIMARY KEY ("name")
);
