-- ADR-141: where the homepage promo banners sit ("after-hero", "after-categories" or "bottom").
ALTER TABLE `HomeHero` ADD COLUMN `promoPosition` VARCHAR(20) NOT NULL DEFAULT 'bottom';
