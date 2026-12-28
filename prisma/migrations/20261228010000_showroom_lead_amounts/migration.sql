-- ADR-154: add optional sale amount and advance (whole Taka) to Sold showroom leads.
-- Additive and idempotent: safe on MariaDB 11.4 and leaves every existing lead untouched (NULL).
ALTER TABLE `ShowroomLead`
  ADD COLUMN IF NOT EXISTS `amount` INTEGER NULL,
  ADD COLUMN IF NOT EXISTS `advance` INTEGER NULL;
