-- ADR-129: per-product sales activity card ("30 units sold in the last 30 days"), admin-controlled.
ALTER TABLE `Product` ADD COLUMN `showSalesCount` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `salesCount` INTEGER NOT NULL DEFAULT 0;
