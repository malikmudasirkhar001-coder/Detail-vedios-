# ShadowX Official: TikTok posting planner (PWA)
Static frontend (vanilla JS, no build step) + Supabase (Auth, Postgres with RLS, Edge Function, pg_cron) + Web Push.
**It reminds you to post. It does not post for you.** TikTok auto-publishing needs TikTok's approved Content Posting API and app review; this project doesn't pretend to do it and never stores TikTok passwords.

## What you must set up externally
1. **Supabase project** (free tier is fine). Authentication > Providers: enable Email.
2. **Run migration**: SQL Editor, paste `supabase/migrations/001_init.sql`, run.
3. **VAPID keys**: `npx web-push generate-vapid-keys`.
4. **Edge Function**: install the Supabase CLI, then
   `supabase link --project-ref <ref>`, copy `.env.example` to `.env` and fill it, then
   `supabase secrets set --env-file .env` and `supabase functions deploy send-reminders --no-verify-jwt`.
5. **Schedule every minute**: enable Extensions `pg_cron` and `pg_net`, then run in SQL Editor (use your values):
```sql
select cron.schedule('shadowx-reminders','* * * * *',$$
 select net.http_post(url:='https://<ref>.supabase.co/functions/v1/send-reminders',
 headers:='{"x-cron-secret":"<CRON_SECRET>"}'::jsonb) $$);
```
6. **Frontend config**: edit `config.js` (Supabase URL, anon key, VAPID *public* key). Never put the service-role or VAPID private key there.
7. **Deploy** the folder as static files. Vercel: import the repo, framework "Other", no build command. GitHub Pages: push, Settings > Pages (works at the site root; for a `/repo/` subpath change `/` paths in `sw.js` and `manifest.webmanifest`). HTTPS is required for push.
8. In Supabase Auth > URL Configuration, add your deployed URL as Site URL.

## Using it on Android
Open the site in Chrome, sign in, menu > Install app. In Notifications tap Enable push and allow. Disable battery restrictions for Chrome if reminders arrive late.

## Features
Dashboard (daily target, next slot), Weekly Planner (Mon to Sun, generate week from your times, add slots), Ideas (caption + hashtags, assign to slots), Analytics (log views/likes, best-hour recommendations from your own data), Notifications (Web Push, in-app alert while open, repeating `.ics`), Settings (timezone default Asia/Karachi, videos per day default 2, times default 13:00 and 20:00).

## Notes
Reminders fire within 2 minutes of the slot (cron jitter tolerance) and are de-duplicated per user, date and time. Dead push subscriptions are removed automatically.

## GitHub, then Vercel (recommended flow)
```bash
git init && git add . && git commit -m "ShadowX Official"
git branch -M main && git remote add origin https://github.com/<you>/shadowx-official.git && git push -u origin main
```
Vercel: Add New > Project > import the repo > Framework "Other", leave build command and output directory empty > Deploy. Every `git push` redeploys. Then add the Vercel URL in Supabase Auth > URL Configuration. Commit `config.js` only with public values.

## Notification beat
Tapping "Test beat + alert" plays a short drum beat and vibrates. The beat plays when the app is open (or the push arrives while it is open). When the app is closed, Android decides the sound: Web Push cannot play a custom sound, so set the notification sound for Chrome/ShadowX in Android settings > Notifications. Tap once anywhere in the app after opening it so the browser allows audio.

## About "For You" ranking
No posting time can guarantee For You placement; TikTok ranks mainly on watch-time, replays, shares and early engagement. Posting just before your audience's busy hours gives the first minutes of engagement a better chance. Presets in Settings use lunch and evening windows; the Analytics page then learns your own best hours from logged views.
