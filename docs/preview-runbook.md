# Isolated preview — runbook (prepared, not executed)

Nothing here has been run against a provider. It is the exact sequence once the no-cost preview is
authorised. Every step is reversible; the production project and its data are never touched.

## What it needs
1. One empty Postgres database that is **not** the production one (a free Supabase or Neon project
   is enough). The app creates its own schema on first seed.
2. One Vercel environment variable, scoped to **Preview only**:
   `DATABASE_URL = <the new database connection string>`
   Vercel applies variables per environment, so a Preview-scoped value never reaches the production
   deployment. Production keeps its current value.
3. Protection on the preview. Vercel preview URLs are reachable by anyone who has the link unless
   protection is on. Password protection is a paid add-on; Vercel Authentication is the no-cost
   option and restricts previews to Vercel accounts with access to the project.

## Sequence
```bash
# 0. confirm what the target actually is, before anything writes to it
DATABASE_URL='<preview connection string>' node scripts/preview-verify-target.mjs

# 1. seed the empty preview database with fictional demo data
#    the seeder fails closed: it refuses without SEED_ALLOW=preview and an explicit PREVIEW_DB_HOST,
#    and it refuses to truncate a database that already holds non-demo accounts
DATABASE_URL='<preview connection string>' \
SEED_ALLOW=preview \
PREVIEW_DB_HOST='<host from the connection string>' \
npm run db:seed

# 2. publish the branch so Vercel builds a preview (a branch push never deploys production)
git push -u origin feature/administration

# 3. verify the preview before anyone is given the link
BASE='https://<preview-url>' EXPECT_PROTECTED=1 node scripts/preview-check.mjs
```
Step 3 fails unless an anonymous request is refused (401/403) and every role boundary holds.

## Demo accounts created by the seed
Passwords are the seed script's documented demo password; they belong to no real account. Every
identity is visibly fictional (`@example.test`, «عرض» in the name).

| role | email | lands on |
| --- | --- | --- |
| الإدارة | staff@example.test | /performance |
| مسؤول النظام | created once via `POST /api/admin/setup` | /admin |
| معلم | teacher@example.test | /teacher |
| طالب | student01@example.test … student10@example.test | /student |

## Handing the logins over
Through the vault (`tools vault create` → `copy_url`), one entry per role, each limited to the
preview domain. Never in a chat message.

## Undo
Delete the preview deployment (or the branch), remove the Preview-scoped `DATABASE_URL`, delete the
throwaway database. Production was never part of any step.
