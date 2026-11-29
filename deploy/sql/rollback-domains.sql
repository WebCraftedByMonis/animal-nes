-- Reverse migration: only targets /api/admin/media/serve/ URLs (our app images)
UPDATE ProductImage SET url = REPLACE(url, 'https://animalwellness.shop/api/admin/media/serve/', 'https://app.animalwellness.shop/api/admin/media/serve/') WHERE url LIKE 'https://animalwellness.shop/api/admin/media/serve/%';
UPDATE CompanyImage SET url = REPLACE(url, 'https://animalwellness.shop/api/admin/media/serve/', 'https://app.animalwellness.shop/api/admin/media/serve/') WHERE url LIKE 'https://animalwellness.shop/api/admin/media/serve/%';
UPDATE PartnerImage SET url = REPLACE(url, 'https://animalwellness.shop/api/admin/media/serve/', 'https://app.animalwellness.shop/api/admin/media/serve/') WHERE url LIKE 'https://animalwellness.shop/api/admin/media/serve/%';
