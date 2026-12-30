-- Solo agrega: dónde se compró, si fue en línea, si la lectura cuadró y qué se leyó.
ALTER TABLE "Ticket" ADD COLUMN "city" TEXT;
ALTER TABLE "Ticket" ADD COLUMN "cityKey" TEXT;
ALTER TABLE "Ticket" ADD COLUMN "online" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Ticket" ADD COLUMN "readMatched" BOOLEAN;
ALTER TABLE "TicketItem" ADD COLUMN "readName" TEXT;
CREATE INDEX "Ticket_cityKey_idx" ON "Ticket"("cityKey");
CREATE INDEX "TicketItem_readName_idx" ON "TicketItem"("readName");
