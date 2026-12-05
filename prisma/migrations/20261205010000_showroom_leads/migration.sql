-- ADR-112: showroom visitor leads and their status history.
CREATE TABLE `ShowroomLead` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clientId` VARCHAR(36) NULL,
    `day` DATE NOT NULL,
    `salesman` VARCHAR(60) NOT NULL,
    `salesmanKey` VARCHAR(60) NOT NULL,
    `visitors` INTEGER NOT NULL,
    `name` VARCHAR(80) NULL,
    `phone` VARCHAR(11) NULL,
    `interests` JSON NOT NULL,
    `productId` INTEGER NULL,
    `productName` VARCHAR(150) NULL,
    `status` VARCHAR(12) NOT NULL,
    `amount` INTEGER NULL,
    `lostReason` VARCHAR(20) NULL,
    `followUpAt` DATE NULL,
    `source` VARCHAR(12) NULL,
    `budget` VARCHAR(12) NULL,
    `details` JSON NOT NULL,
    `note` VARCHAR(500) NULL,
    `createdBy` VARCHAR(10) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ShowroomLead_clientId_key`(`clientId`),
    INDEX `ShowroomLead_day_idx`(`day`),
    INDEX `ShowroomLead_salesmanKey_day_idx`(`salesmanKey`, `day`),
    INDEX `ShowroomLead_status_followUpAt_idx`(`status`, `followUpAt`),
    INDEX `ShowroomLead_productId_idx`(`productId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ShowroomLeadEvent` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `leadId` INTEGER NOT NULL,
    `fromStatus` VARCHAR(12) NULL,
    `toStatus` VARCHAR(12) NOT NULL,
    `by` VARCHAR(10) NOT NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ShowroomLeadEvent_leadId_idx`(`leadId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ShowroomLead` ADD CONSTRAINT `ShowroomLead_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `ShowroomLeadEvent` ADD CONSTRAINT `ShowroomLeadEvent_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `ShowroomLead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
