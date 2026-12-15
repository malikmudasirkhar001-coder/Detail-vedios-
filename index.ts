// Runs every minute via pg_cron. Sends Web Push when a user's local time hits a posting slot.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
const env = (k: string) => Deno.env.get(k)!;
Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== env('CRON_SECRET')) return new Response('forbidden', { status: 403 });
  webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  const { data: users } = await db.from('settings').select('*');
  let sent = 0;
  for (const u of users ?? []) {
    const p: Record<string, string> = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: u.timezone,
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date()).map((x) => [x.type, x.value]));
    const date = `${p.year}-${p.month}-${p.day}`, nowMin = (+p.hour % 24) * 60 + +p.minute;
    for (const t of u.post_times as string[]) {
      const [h, m] = t.split(':').map(Number), diff = nowMin - (h * 60 + m);
      if (diff < 0 || diff > 2) continue;                       // 2-minute tolerance for cron jitter
      const { error } = await db.from('sent_reminders').insert({ user_id: u.user_id, post_date: date, post_time: t });
      if (error) continue;                                      // already sent (primary key)
      const { data: subs } = await db.from('push_subscriptions').select('*').eq('user_id', u.user_id);
      const payload = JSON.stringify({ title: 'ShadowX: time to post', body: `Your ${t} slot is now. Open TikTok and upload.`, url: '/' });
      for (const s of subs ?? []) {
        try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload); sent++; }
        catch (e) { if ([404, 410].includes((e as any).statusCode)) await db.from('push_subscriptions').delete().eq('id', s.id); }
      }
    }
  }
  return Response.json({ sent });
});
