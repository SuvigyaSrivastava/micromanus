-- Migration 2: one API key per provider + active model pointer.
-- Run in Supabase SQL Editor.

alter table profiles add column if not exists active_model text;

alter table api_keys drop constraint if exists api_keys_pkey;
alter table api_keys add primary key (user_id, provider);
