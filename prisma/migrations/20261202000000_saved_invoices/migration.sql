-- Saved invoices and quotations, reopened from the invoice maker (ADR-094).

-- CreateTable
CREATE TABLE `Invoice` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kind` VARCHAR(10) NOT NULL,
    `number` VARCHAR(6) NULL,
    `customerName` VARCHAR(80) NOT NULL,
    `customerPhone` VARCHAR(30) NULL,
    `issuedOn` DATE NOT NULL,
    `subtotal` DECIMAL(12, 2) NOT NULL,
    `due` DECIMAL(12, 2) NOT NULL,
    `draft` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Invoice_kind_createdAt_idx`(`kind`, `createdAt`),
    INDEX `Invoice_updatedAt_idx`(`updatedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
