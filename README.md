## Mostawa — Student Level Management System (نظام إدارة مستوى الطالب)

An Arabic-first, exam-based learning platform. Students cannot move on to the next exam until they reach a minimum score, and they get feedback on their weak points. Teachers get a dashboard per student, control exam timers, post announcements, and export results.

- **Live:** https://mostawa.vercel.app
- **Stack:** Next.js + TypeScript · Supabase (Postgres) · Vercel · Android APK builds
- **Arabic setup guide, database schema and demo accounts:** see the sections below.

**License:** MIT
# مستوى — Mostawa (المرحلة الثانية: منصة حقيقية)

النسخة دي هي نفس واجهة الديمو اللي اتعملت واختُبرت (نفس الشاشات، نفس النصوص، نفس Cairo والألوان)، لكن كل حاجة بقت متخزنة في قاعدة بيانات حقيقية، والدخول بحسابات حقيقية بكلمات مرور مشفّرة، وكل قواعد المنصة بتتنفذ على السيرفر مش في المتصفح.

- **الواجهة:** Next.js 15 (App Router) + React 19، عربية RTL، خط Cairo مستضاف محلياً.
- **السيرفر:** Node.js، Route Handlers تحت `/api`.
- **قاعدة البيانات:** PostgreSQL. على السحابة Supabase (أو أي Postgres)، ومحلياً Postgres مدمج (PGlite) فمش محتاج تسطّب سيرفر قاعدة بيانات.
- **الدخول:** كلمات المرور بـ `scrypt` (Node crypto)، الجلسات على السيرفر في جدول `sessions`، الكوكي `HttpOnly` + `SameSite=Lax` + `Secure` في الإنتاج، مدة ٣٠ يوم.

## التشغيل محلياً

```bash
npm install
npm run db:schema     # ينشئ الجداول (idempotent)
npm run db:seed       # يفضّي ويعيد بيانات الديمو
npm run dev           # http://localhost:3000
```

> ملاحظة: Postgres المدمج (PGlite) بيشتغل على ملف واحد، فاقفل السيرفر (`Ctrl+C`) قبل `npm run db:seed`، وشغّله بعدين. لو بتستخدم `DATABASE_URL` عادي مفيش المشكلة دي.

من غير أي متغيّر بيئة، البيانات بتتخزن في `./.pglite` (Postgres مدمج، ملفات على الديسك). لو عايز قاعدة حقيقية محلياً:

```bash
export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/mostawa
npm run db:schema && npm run db:seed && npm run dev
```

### حسابات الديمو

كل الحسابات كلمة مرورها `mostawa2026`.

| الدور | البريد |
| --- | --- |
| معلم | `mosad@std.asu.edu.eg` |
| طالب مُفعّل | `mazen.ahmad@std.asu.edu.eg` |
| طالب بانتظار الموافقة | `nourhan.hassan@std.asu.edu.eg` |

## النشر على Vercel + Supabase

1. اعمل مشروع على [Supabase](https://supabase.com) وخذ **Connection string** (Pooler، منيو `Connect` → `Connection pooling` → `URI`).
2. في Vercel: `Add New Project` → اربط ريبو GitHub → Framework: Next.js (مفيش build settings خاصة).
3. أضف متغيّر البيئة `DATABASE_URL` بقيمة connection string من Supabase (غيّر `[YOUR-PASSWORD]` بكلمة مرور القاعدة). لو الشبكة بتمنع SSL أضف `PGSSL=disable` (مش مستحسن في الإنتاج).
4. شغّل السكيما والبيانات مرة واحدة من جهازك على نفس القاعدة:
   ```bash
   DATABASE_URL='postgresql://...' npm run db:schema
   DATABASE_URL='postgresql://...' npm run db:seed
   ```
   (أو من Supabase SQL Editor: الصق `db/schema.sql` ثم شغّل `node db/seed.mjs` محلياً على نفس القاعدة.)
5. Deploy. الكوكي بيبقى `Secure` تلقائياً في الإنتاج لأن `NODE_ENV=production`.

## التحقق

```bash
npm run build
npm start &                      # أو npx next start -p 3100
BASE=http://127.0.0.1:3100 node scripts/smoke.mjs
BASE=http://127.0.0.1:3100 node scripts/ui-check.mjs   # متصفح حقيقي: تسجيل دخول، اختبار كامل، شاشات المعلم، موبايل
```

`scripts/smoke.mjs` بيمتحن ٤٢ حالة على السيرفر الحقيقي: تسجيل/دخول/موافقة، إخفاء الإجابات الصح عن الطالب، قفل الترتيب، حد المحاولات، تجاوز الطالب المحدد، منع تسليم المحاولة مرتين، التصحيح، تغيير كلمة المرور، ومنع الطالب من إجراءات المعلم.

## شكل البيانات

`db/schema.sql` هو المصدر الوحيد للسكيما. الجداول:

| الجدول | الغرض |
| --- | --- |
| `users` | حسابات الطلاب والمعلمين، `password_hash`، الحالة (`pending`/`active`/`rejected`) |
| `sessions` | جلسات السيرفر (تخزين hash للتوكن، مش التوكن نفسه) |
| `courses`, `lessons` | المقرر ودروسه |
| `enrollments` | طلب الالتحاق وقرار المعلم عليه |
| `quizzes`, `quiz_lessons` | الاختبار وإعداداته (درجة الاجتياز، الوقت، عدد المحاولات، منشور، مفتوح للكل) والدروس المرتبطة |
| `questions`, `options` | الأسئلة والاختيارات، مع `options_one_correct` (اختيار صحيح واحد لكل سؤال) |
| `attempts` | المحاولات: `attempt_no`، الحالة، الدرجة، النجاح، المدة، و`snapshot` لأسئلة المحاولة وقت التسليم |
| `attempt_answers` | إجابة كل سؤال في كل محاولة + `correct` محسوبة على السيرفر |
| `attempt_overrides` | حد محاولات خاص بطالب في اختبار معيّن |
| `audit_log` | سجل للإجراءات الحساسة (دخول، موافقة، حفظ اختبار، تسليم) |

قيود على مستوى قاعدة البيانات بتدعم القواعد: `attempts_one_open` (محاولة مفتوحة واحدة لكل طالب/اختبار)، `options_one_correct`، `unique(student_id, quiz_id, attempt_no)`، `unique(lower(email))`، `unique(student_no)`.

## القواعد اللي بتتنفذ على السيرفر

كل القواعد دي بتتحقق في `lib/rules.ts` قبل أي كتابة، وبرضه في الواجهة للعرض:

- **قفل الترتيب:** الاختبار ما بيفتحش غير لما اللي قبله (بالترتيب المنشور) ينجح، إلا لو المعلم فعّل «مفتوح للكل».
- **حد المحاولات:** `attempt_overrides` بيتقدّم على `quizzes.max_attempts`.
- **حالة الاختبار:** `مقفول / متاح / نجح / رسب / استنفدت المحاولات` — محسوبة من نفس الأرقام (المستخدم من المسموح) في نفس المكان.
- **محاولة واحدة مفتوحة:** أي بدء تاني بيرجع نفس المحاولة، والـ«إعادة من الأول» بتمسح المفتوحة وتبدأ غيرها بدون ما تستهلك محاولة.
- **إجابة واحدة لكل سؤال:** أول تأكيد بيتقفل، والتعديل بيرجع 409.
- **تسليم واحد:** التسليم بيقفل المحاولة، والتسليم التاني 409. لو الوقت خلص، السيرفر بيقفل المحاولة بنفسه (`auto_submitted`).
- **التصحيح:** من `options.is_correct` في القاعدة، والدرجة والنجاح بيتحسبوا على السيرفر؛ المتصفح ما بيشوفش الإجابة الصح غير بعد ما يجيب، أو بعد التسليم للمراجعة.
- **الصلاحيات:** الطالب ما بيقدرش ينشر/يحذف اختبار ولا يوافق على التحاق؛ المعلم بيتحقق إن المقرر بتاعه.
- **التحاق:** الحساب الجديد `pending` ومش بيدخل غير بعد موافقة المعلم.

## اللي لسه ناقص (المرحلة الجاية)

- رفع الصور بيخزّن data URL في العمود `users.photo` (مضغوط في المتصفح زي الديمو). للاستخدام الحقيقي الأفضل Supabase Storage.
- مفيش استعادة كلمة مرور بالايميل (نفس الديمو: «كلّم معلم المقرر»). البنية جاهزة لإضافة إيميل/OTP.
- مفيش Rate limiting على تسجيل الدخول على مستوى الـIP (في حماية أساسية بالمهلة، محتاج طبقة إضافية قبل الإنتاج).
- تعديل أسئلة اختبار ليه محاولات مسجّلة بيحفظ `snapshot` للمراجعة القديمة، لكن التقارير بتحسب على المحاولات نفسها مش على نسخة السؤال.
- مفيش صفحات إدارة للمقررات/المدرسين المتعددين (مقرر واحد زي الديمو).
