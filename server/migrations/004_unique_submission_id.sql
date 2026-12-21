-- Keep the first lead for each submission ID.
-- Preserve any older duplicate leads, but remove their duplicate IDs.
UPDATE leads
SET submission_id = NULL
WHERE submission_id IS NOT NULL
  AND id NOT IN (
    SELECT MIN(id)
    FROM leads
    WHERE submission_id IS NOT NULL
    GROUP BY submission_id
  );

-- Prevent the same submission ID from being inserted more than once.
-- NULL submission IDs are still allowed.
CREATE UNIQUE INDEX idx_leads_submission_id
ON leads (submission_id)
WHERE submission_id IS NOT NULL;