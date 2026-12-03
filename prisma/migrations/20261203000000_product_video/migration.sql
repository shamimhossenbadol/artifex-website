-- ADR-102: one optional YouTube video per product (the 11-character ID only).
ALTER TABLE `Product` ADD COLUMN `youtubeVideoId` CHAR(11) NULL;
