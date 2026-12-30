-- Solo agrega. La categoría se guarda para poder paginar desde la base.
-- Los productos que ya existen la reciben con `npm run products:regroup`; mientras, salen en «Otros».
ALTER TABLE "Product" ADD COLUMN "category" TEXT;
CREATE INDEX "Product_category_idx" ON "Product"("category");
