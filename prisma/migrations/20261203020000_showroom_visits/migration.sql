-- ADR-105: showroom walk-ins, one row per salesman per Dhaka day.
CREATE TABLE `ShowroomVisit` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `day` DATE NOT NULL,
    `salesman` VARCHAR(60) NOT NULL,
    `salesmanKey` VARCHAR(60) NOT NULL,
    `visitors` INTEGER NOT NULL,
    `source` VARCHAR(10) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ShowroomVisit_day_salesmanKey_key`(`day`, `salesmanKey`),
    INDEX `ShowroomVisit_day_idx`(`day`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
