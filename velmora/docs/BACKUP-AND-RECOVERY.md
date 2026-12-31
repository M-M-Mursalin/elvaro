# Backup and recovery (before migration 0015)

`0015` adds columns and tables and changes the ID of registered customers to their Auth user UUID.
It deletes no orders, customers or addresses. Old IDs are kept in `customer_id_history`.

## Back up
1. Also turn on or confirm your Supabase plan's own backups.
2. Get the connection string (Supabase → Connect) and run `DB_URL='…' ./tools/backup.sh`.
3. Keep the file private: it holds customer data.

## Recover
The safe way is to restore into a **new** project or database, check it, then point the app at it.
Never restore over a live database without a second backup.

```bash
pg_restore --no-owner --clean --if-exists --schema=public --dbname "$NEW_DB_URL" backups/FILE.dump
```
Auth users are in the `auth` schema of the same file. Supabase manages that schema, so to restore accounts use
`--data-only --schema=auth --table=users --table=identities` into a new project, or ask Supabase support.
Then deploy the Milestone 6.2 app against the restored database (the 6.2 app matches the old schema).

Tested by `tests/migration_test.sh` on plain PostgreSQL with stand-in auth tables, not on a hosted Supabase project.
