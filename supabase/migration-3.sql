-- Migration 3: display metadata for saved keys (never the key itself).
alter table api_keys add column if not exists key_last4 text;
