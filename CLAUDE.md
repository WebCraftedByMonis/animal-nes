# Environment & safety

This is a **LIVE e-commerce site** (animalwellness.shop) with real customers and orders. Not a demo.

## Production server

- **VPS:** 72.60.43.24, SSH port 2222
- **Stack:** Nginx → PM2 (Next.js), release directories under `/var/www/animalwellness`
- **Deploy:** ONLY via `bash /root/deploy-zero-downtime.sh` from committed `main`. Never deploy uncommitted code.
- `/var/www/animalwellness` is NOT a git repo — build elsewhere, then copy.

## Production database

- **Aiven MySQL** (connection string in the server `.env`).
- Always **back up affected rows/tables** before any write.
- **Dry run + user's GO** before bulk writes. No silent mass-updates.

## Images & services

- Images served from VPS: `/var/www/animalwellness/animal-nes/uploads/media` (not Cloudinary).
- Redis is optional.

## Hard rules

- **Never** delete data, drop tables, run migrations, restart/stop services, change Nginx config, or change DNS without asking first.
- **Never** print secrets in chat output.
- **Never** commit `.env` files, SQL dumps, or files containing credentials.
- **"Verified"** means pasted raw output (`curl -I`, SQL counts, build log), not a summary or paraphrase.
- If an action is **blocked or denied**, **STOP and ask**. Never retry it by another route (different command, file upload, script).
- **Never** write test data into the production database. Verify with unit tests, or through the real website/UI.
