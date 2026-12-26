-- ADR-150: showroom leads keep three statuses: sold, follow_up, lost. Data only, no table changes.
--   advance  → the lead is deleted (its history with it) and comes off its salesman's day, exactly
--              as deleting it in the admin would.
--   hot      → follow_up, waiting for "other" unless an answer is already stored.
--   browsing → lost, reason "comparing" (Just comparing).
-- Every converted lead gets a history row (by = 'system') that keeps its old status.
-- One transaction: a failure part-way leaves nothing changed, so it can safely run again.
START TRANSACTION;

-- Advance paid: take the customers off the day counts, never below that day's other leads.
UPDATE `ShowroomVisit` v
JOIN (
    SELECT `day`, `salesmanKey`,
           SUM(CASE WHEN `status` = 'advance' THEN `visitors` ELSE 0 END) AS gone,
           SUM(CASE WHEN `status` = 'advance' THEN 0 ELSE `visitors` END) AS kept
    FROM `ShowroomLead`
    GROUP BY `day`, `salesmanKey`
    HAVING gone > 0
) l ON l.`day` = v.`day` AND l.`salesmanKey` = v.`salesmanKey`
SET v.`visitors` = GREATEST(CAST(v.`visitors` AS SIGNED) - l.gone, l.kept, 0),
    v.`updatedAt` = CURRENT_TIMESTAMP(3);

-- A day left with no customers is removed.
DELETE v FROM `ShowroomVisit` v
JOIN `ShowroomLead` l ON l.`day` = v.`day` AND l.`salesmanKey` = v.`salesmanKey` AND l.`status` = 'advance'
WHERE v.`visitors` = 0;

-- The leads themselves; ShowroomLeadEvent rows go with them (ON DELETE CASCADE).
DELETE FROM `ShowroomLead` WHERE `status` = 'advance';

-- Hot and Just browsing: record the change, then convert.
INSERT INTO `ShowroomLeadEvent` (`leadId`, `fromStatus`, `toStatus`, `by`, `at`)
SELECT `id`, `status`, CASE `status` WHEN 'hot' THEN 'follow_up' ELSE 'lost' END, 'system', CURRENT_TIMESTAMP(3)
FROM `ShowroomLead`
WHERE `status` IN ('hot', 'browsing');

UPDATE `ShowroomLead`
SET `details` = CASE
        WHEN COALESCE(JSON_VALUE(`details`, '$.waitingFor'), JSON_VALUE(`details`, '$.followUp.waitingFor')) IS NULL
        THEN JSON_SET(`details`, '$.waitingFor', 'other')
        ELSE `details`
    END,
    `status` = 'follow_up',
    `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `status` = 'hot';

UPDATE `ShowroomLead`
SET `lostReason` = COALESCE(`lostReason`, 'comparing'),
    `status` = 'lost',
    `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `status` = 'browsing';

COMMIT;
