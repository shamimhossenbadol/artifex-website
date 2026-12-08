-- ADR-125: one-time review links from the salesmen's app, and the coupons they earn.
ALTER TABLE `SiteSetting` ADD COLUMN `reviewCouponsEnabled` BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE `ReviewInvite` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tokenHash` CHAR(64) NOT NULL,
    `salesman` VARCHAR(60) NOT NULL,
    `deviceId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `reviewId` INTEGER NULL,

    UNIQUE INDEX `ReviewInvite_tokenHash_key`(`tokenHash`),
    UNIQUE INDEX `ReviewInvite_reviewId_key`(`reviewId`),
    INDEX `ReviewInvite_deviceId_createdAt_idx`(`deviceId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ReviewCoupon` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(16) NOT NULL,
    `percent` TINYINT NOT NULL,
    `inviteId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revealedAt` DATETIME(3) NULL,

    UNIQUE INDEX `ReviewCoupon_code_key`(`code`),
    UNIQUE INDEX `ReviewCoupon_inviteId_key`(`inviteId`),
    INDEX `ReviewCoupon_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ReviewInvite` ADD CONSTRAINT `ReviewInvite_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `ShowroomDevice`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `ReviewInvite` ADD CONSTRAINT `ReviewInvite_reviewId_fkey` FOREIGN KEY (`reviewId`) REFERENCES `Review`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `ReviewCoupon` ADD CONSTRAINT `ReviewCoupon_inviteId_fkey` FOREIGN KEY (`inviteId`) REFERENCES `ReviewInvite`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
