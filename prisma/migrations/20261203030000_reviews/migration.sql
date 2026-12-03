-- ADR-104: customer reviews, moderated before they show.
CREATE TABLE `Review` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(60) NOT NULL,
    `productId` INTEGER NULL,
    `rating` TINYINT NOT NULL,
    `message` VARCHAR(1000) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `source` VARCHAR(10) NOT NULL,
    `ipHash` CHAR(16) NULL,
    `approvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Review_status_approvedAt_idx`(`status`, `approvedAt`),
    INDEX `Review_status_isFeatured_idx`(`status`, `isFeatured`),
    INDEX `Review_productId_status_idx`(`productId`, `status`),
    INDEX `Review_ipHash_createdAt_idx`(`ipHash`, `createdAt`),
    INDEX `Review_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Review` ADD CONSTRAINT `Review_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
