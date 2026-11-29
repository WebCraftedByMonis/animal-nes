-- Dry-run counts
SELECT 'ProductImage' AS tbl, COUNT(*) AS rows_to_update FROM ProductImage WHERE url LIKE '%app.animalwellness.shop%';
SELECT 'CompanyImage' AS tbl, COUNT(*) AS rows_to_update FROM CompanyImage WHERE url LIKE '%app.animalwellness.shop%';
SELECT 'PartnerImage' AS tbl, COUNT(*) AS rows_to_update FROM PartnerImage WHERE url LIKE '%app.animalwellness.shop%';

-- Execute migration
UPDATE ProductImage SET url = REPLACE(url, 'https://app.animalwellness.shop', 'https://animalwellness.shop') WHERE url LIKE '%app.animalwellness.shop%';
UPDATE CompanyImage SET url = REPLACE(url, 'https://app.animalwellness.shop', 'https://animalwellness.shop') WHERE url LIKE '%app.animalwellness.shop%';
UPDATE PartnerImage SET url = REPLACE(url, 'https://app.animalwellness.shop', 'https://animalwellness.shop') WHERE url LIKE '%app.animalwellness.shop%';

-- Verify zero remaining
SELECT 'ProductImage (remaining app.)' AS tbl, COUNT(*) AS should_be_zero FROM ProductImage WHERE url LIKE '%app.animalwellness.shop%';
SELECT 'CompanyImage (remaining app.)' AS tbl, COUNT(*) AS should_be_zero FROM CompanyImage WHERE url LIKE '%app.animalwellness.shop%';
SELECT 'PartnerImage (remaining app.)' AS tbl, COUNT(*) AS should_be_zero FROM PartnerImage WHERE url LIKE '%app.animalwellness.shop%';
