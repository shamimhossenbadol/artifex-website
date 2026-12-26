-- ADR-153: amounts and advances are deleted from the showroom leads, for good (the forms stopped
-- asking them in ADR-151). Safe to run again after a failure part-way.

-- The advance, and the amount kept inside the oldest Sold leads (ADR-112), live in the JSON.
UPDATE `ShowroomLead`
SET `details` = JSON_REMOVE(`details`, '$.advance', '$.sold.amount')
WHERE JSON_EXISTS(`details`, '$.advance') OR JSON_EXISTS(`details`, '$.sold.amount');

ALTER TABLE `ShowroomLead` DROP COLUMN IF EXISTS `amount`;
