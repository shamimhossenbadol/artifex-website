-- ADR-103: price options (e.g. sofa sets 3+2+1). The product's price columns hold the cheapest option.
ALTER TABLE `Product` ADD COLUMN `hasPriceOptions` BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE `ProductPriceOption` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `productId` INTEGER NOT NULL,
    `label` VARCHAR(40) NOT NULL,
    `price` INTEGER NOT NULL,
    `discountPrice` INTEGER NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `ProductPriceOption_productId_sortOrder_idx`(`productId`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ProductPriceOption` ADD CONSTRAINT `ProductPriceOption_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
