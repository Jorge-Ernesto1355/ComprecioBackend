-- Solo agrega: el nombre de cada renglón, para poder reagrupar productos sin perder nada.
ALTER TABLE "TicketItem" ADD COLUMN "name" TEXT;

UPDATE "TicketItem" i SET "name" = p."name" FROM "Product" p WHERE i."productId" = p."id";
