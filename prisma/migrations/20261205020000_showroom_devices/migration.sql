-- ADR-116: salesmen, their connected phones (one-time code → token), and failed code attempts.
CREATE TABLE `ShowroomSalesman` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(60) NOT NULL,
    `nameKey` VARCHAR(60) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ShowroomSalesman_nameKey_key`(`nameKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ShowroomDevice` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `salesmanId` INTEGER NOT NULL,
    `codeHash` CHAR(64) NULL,
    `codeExpiresAt` DATETIME(3) NULL,
    `tokenHash` CHAR(64) NULL,
    `label` VARCHAR(60) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `pairedAt` DATETIME(3) NULL,
    `lastUsedAt` DATETIME(3) NULL,

    UNIQUE INDEX `ShowroomDevice_codeHash_key`(`codeHash`),
    UNIQUE INDEX `ShowroomDevice_tokenHash_key`(`tokenHash`),
    INDEX `ShowroomDevice_salesmanId_idx`(`salesmanId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ShowroomPairFailure` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ShowroomPairFailure_at_idx`(`at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ShowroomDevice` ADD CONSTRAINT `ShowroomDevice_salesmanId_fkey` FOREIGN KEY (`salesmanId`) REFERENCES `ShowroomSalesman`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
