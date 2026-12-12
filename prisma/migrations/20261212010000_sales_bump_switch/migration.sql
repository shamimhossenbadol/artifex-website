-- ADR-137: on/off switch for the daily sales bump (Settings -> Business).
ALTER TABLE `SiteSetting` ADD COLUMN `salesBumpEnabled` BOOLEAN NOT NULL DEFAULT true;
