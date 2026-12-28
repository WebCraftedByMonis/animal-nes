# Domain Migration Runbook
## animalwellness.shop: app subdomain -> root domain

**Date prepared:** 2026-11-29
**Expected downtime:** ~10-30 seconds (pm2 swap + Nginx reload)
**Backups at:** /root/backups/2026-11-29-precutover/

**Approach:** Build in a NEW release directory, symlink shared folders, swap pm2.
The live server stays untouched until the final pm2/nginx swap.

## Quick rollback: pm2 delete both -> start from old dir -> restore nginx
## Full rollback: + SQL rollback + WordPress restore
## Nuclear: restore DB from backup dump
