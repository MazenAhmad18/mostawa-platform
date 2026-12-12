# Bundled app + offline data cache — design

Two layers, deliberately separate:

1. **Bundled shell.** The built pages, JS, CSS and icons ship inside the APK and are served to the
   WebView from local assets. The app opens with no connection and shows real screens. On launch it
   asks the site for a newer asset bundle (version + SHA-256), and swaps it in place when the hash
   checks out. No native code is ever downloaded; only the site may serve an update.
2. **Data cache.** The screens need data, so the last server snapshot is kept on the device and
   painted immediately, marked with the time it was taken.

## What the cache holds, per role

| Role | Cached (read) | Never cached (write) |
| --- | --- | --- |
| Student | own profile, quiz list and questions, own attempts and answers, progress report, downloaded offline exam packages | password change, profile edits made offline (allowed only with a version check), enrollment request (queued, server dedupes) |
| Teacher | students list, enrollment requests, quizzes and questions, students' attempts, class report, per-quiz overrides | approve/reject a request, save/delete a quiz, delete a student, edit a student's academic number, password reset |

## Which screens work with no connection

Read-only and safe offline for both roles: dashboards, students list, student detail (view),
quizzes list, attempt review, progress and class reports, profile (view), and the offline exam
screen that already exists.

Online-only, with an explicit message instead of a dead button: approving or rejecting a request,
saving or deleting a quiz, deleting a student, changing a student's academic number, resetting a
password, changing your own password.

## Why those writes stay online

- **Enrollment decisions.** The teacher may be looking at a request that another device already
  decided, or at a student who has since been approved. A queued decision could reverse a newer
  one, and the student sees the outcome. The server is the only place that can order those.
- **Saving a quiz.** Saving replaces the question rows. Two devices saving offline would silently
  overwrite each other, and every attempt snapshot points at those rows.
- **Academic number.** Uniqueness is a server constraint. Offline, the app cannot know the number
  is free.
- **Password change and reset.** Both need the server's hash check and the session rules.
- **Deleting anything.** Irreversible, and it cascades.

None of these can be made safe by queueing. A queued destructive write that later conflicts has
only bad outcomes: apply it and lose newer data, or drop it and lose the teacher's action with no
one noticing. So the screens refuse offline and say why.

## What does queue (and already does)

Offline exam submissions. They are append-only, carry a server-issued attempt id and deadline, are
idempotent on repeat, and the server recomputes the score from its own answer key. That is the one
write shape where the phone can hold work safely.

## Reconciliation rules

1. **Server wins on read.** Every successful bootstrap replaces the cached snapshot wholesale,
   together with its server timestamp. The cache is never merged field by field.
2. **Writes carry a base version.** A queued write records the row version it was made against. If
   the server row moved, the write is refused and surfaced to the user ("اتغيّر من جهاز تاني"),
   never merged silently.
3. **No queued destructive writes.** Covered above.
4. **The cache is per user and cleared on logout**, so a shared phone does not leak the previous
   student's or teacher's data.
5. **Every cached screen shows when its data was taken.** Stale numbers must not look live.

## Build note

A static export of the current app fails on one route: `/student/attempts/[id]` is dynamic and has
no `generateStaticParams`. The fix for the bundled build is to emit a placeholder page for that
route in the export only (the deployed app is unchanged), so the shell can be produced without
touching the server build.
