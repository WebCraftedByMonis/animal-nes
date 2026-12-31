-- Migration: add draftDescription and previousDescription to Product
-- Run AFTER backing up the Product table
ALTER TABLE Product
  ADD COLUMN draftDescription TEXT NULL,
  ADD COLUMN previousDescription TEXT NULL,
  ALGORITHM=INSTANT;
