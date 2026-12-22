# FormFit Supabase schema

See [SECURITY_MODEL.md](./SECURITY_MODEL.md) for role provisioning, revisions, RLS, and inactive relationships.

## Migrations

Hardened in place (never previously pushed):

| File | Purpose |
|------|---------|
| `20261110120001_*` | Profiles, client-only signup, `admin_set_user_role`, coach_clients |
| `20261110120002_*` | Exercises, workout workspace + immutable revisions + assignments |
| `20261110120003_*` | Foods, diet workspace + immutable revisions + assignments |
| `20261110120004_*` | Validated sessions / set logs / meal logs / progress |
| `20261110120005_*` | RLS, definer grants, deactivate → cancel assignments |
| `20261110140000_*` | Client invitations (applied) |
| `20261110150000_*` | Auth rate limits (applied 2026-12-02) |
| `20261202120000_*` | Global exercise & food library seed (applied 2026-12-02) |
| `20261202150000_*` | Coach-owned client details on `coach_clients`; lock coach/client pair (applied 2026-12-02) |
| `20261203120000_*` | Workout plan save/publish/assign/delete functions, day focus, days per week, archiving (applied 2026-12-03) |
| `20261203150000_*` | Diet plan save/publish/assign/delete functions, meal timing, food item order, archiving (applied 2026-12-03) |
| `20261222120000_*` | Coach-only `coach_client_notes` table, step 1 (**not applied yet**; apply before deploying the coach app that uses it) |
| `20261222130000_*` | Drop the old `coach_clients.notes` column, step 2 (**not applied yet**; apply only after that coach app is in production) |

## Tests

```bash
npm run supabase:reset
psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/security_hardening.sql
```
