-- Module 80 — PostgreSQL role separation (apply manually with admin on production).
-- Does NOT drop existing quepii superuser — operators migrate carefully.
--
-- Roles:
--   quepii_migrate  — DDL / migrations
--   quepii_app      — DML only on application tables
--   quepii_backup   — SELECT for dumps (optional; pg_dump often uses admin)
--
-- Usage (as postgres/admin):
--   psql "$ADMIN_DATABASE_URL" -f database/roles/001_production_roles.sql
-- Then GRANT SELECT/INSERT/UPDATE/DELETE on tables to quepii_app after migrate.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'quepii_migrate') THEN
    CREATE ROLE quepii_migrate LOGIN PASSWORD NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'quepii_app') THEN
    CREATE ROLE quepii_app LOGIN PASSWORD NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'quepii_backup') THEN
    CREATE ROLE quepii_backup LOGIN PASSWORD NULL;
  END IF;
END $$;

-- Passwords MUST be set out-of-band via Vault-rotated secrets:
--   ALTER ROLE quepii_app WITH PASSWORD '...';  -- from Vault only

GRANT CONNECT ON DATABASE quepii TO quepii_app, quepii_migrate, quepii_backup;
GRANT USAGE ON SCHEMA public TO quepii_app, quepii_migrate, quepii_backup;

-- Migration identity needs DDL
GRANT CREATE ON SCHEMA public TO quepii_migrate;

-- Backup identity: read-only
GRANT SELECT ON ALL TABLES IN SCHEMA public TO quepii_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO quepii_backup;

-- App identity: DML after tables exist (re-run post-migrate)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO quepii_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO quepii_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO quepii_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO quepii_app;

-- App must NOT own schema / create extensions
REVOKE CREATE ON SCHEMA public FROM quepii_app;
