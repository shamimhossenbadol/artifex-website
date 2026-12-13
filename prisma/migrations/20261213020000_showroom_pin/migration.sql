-- ADR-143: a 6-digit PIN (bcrypt) locks the admin Showroom report; the version invalidates unlocks.
ALTER TABLE `SiteSetting` ADD COLUMN `showroomPinHash` VARCHAR(100) NULL,
    ADD COLUMN `showroomPinVersion` INTEGER NOT NULL DEFAULT 1;
