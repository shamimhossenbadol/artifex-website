-- ADR-132: the Dhaka day the daily sales-count bump last ran (claimed once per day).
ALTER TABLE `SiteSetting` ADD COLUMN `salesBumpedOn` CHAR(10) NULL;
