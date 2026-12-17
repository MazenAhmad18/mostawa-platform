# Isolated preview — runbook (prepared, not executed)

Nothing here has been run against a provider. It is the exact sequence to follow once the
no-cost preview is authorised. Every step is reversible; the production project is never touched.

## What it needs
1. One empty Postgres database that is **not** the production one. A free Supabase project or a
   free Neon database is enough — the app creates its own schema on first seed.
2. One environment variable in Vercel, scoped to **Preview only**:
   `DATABASE_URL = <the new database connection string>`
   Vercel applies environment variables per environment, so a Preview-scoped value never reaches
   the production deployment. Production keeps its current value untouched.
3. Protection for the preview URL. Password protection is a paid add-on; Vercel Authentication is
   the no-cost option and limits previews to Vercel accounts that have access to the project.

## Sequence
```bash
# 1. seed the empty preview database with fictional demo data (idempotent: it truncates first)
DATABASE_URL='<preview connection string>' npm run db:seed

# 2. publish the branch so Vercel builds a preview (production is not deployed from a branch)
git push -u origin feature/administration

# 3. verify the preview before anyone sees it
BASE='https://<preview-url>' node scripts/preview-check.mjs
```

## Demo accounts created by the seed
All passwords are the seed script's documented demo password; they are not secrets of any real
account. Every identity is visibly fictional (`@example.test`, «عرض» in the name).

| role | email | where it lands |
| --- | --- | --- |
| الإدارة | staff@example.test | /performance |
| مسؤول النظام | created by `POST /api/admin/setup` on first use | /admin |
| معلم | teacher@example.test | /teacher |
| طالب | student01@example.test … student10@example.test | /student |

## Handing the credentials over
The preview logins go to the user through the vault (`tools vault create` → `copy_url`), never in
a chat message. One entry per role, each limited to the preview domain.

## Undo
Delete the Vercel preview deployment (or the branch), remove the Preview-scoped `DATABASE_URL`, and
delete the throwaway database. Production was never part of any step.
