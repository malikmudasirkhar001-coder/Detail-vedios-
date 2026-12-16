// server.js - Backend Push Notification Server (Asia/Karachi)
// چلانے کا طریقہ:
// 1. npm install
// 2. npm start

const express = require('express');
const webpush = require('web-push');
const cron = require('node-cron');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'subscriptions.json');
const VAPID_FILE = path.join(__dirname, 'vapid-keys.json');

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); // HTML, sw.js, manifest.json اور notifications.js سرو کرنے کے لیے

// 1. VAPID Keys لوڈ کریں یا پہلی بار خودکار جنریٹ کریں
function loadOrCreateVapidKeys() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY
    };
  }
  if (fs.existsSync(VAPID_FILE)) {
    return JSON.parse(fs.readFileSync(VAPID_FILE, 'utf-8'));
  }
  const keys = webpush.generateVAPIDKeys();
  fs.writeFileSync(VAPID_FILE, JSON.stringify(keys, null, 2));
  console.log('نئی VAPID Keys خودکار تیار ہو کر vapid-keys.json میں محفوظ ہو گئیں۔');
  return keys;
}

const vapidKeys = loadOrCreateVapidKeys();
webpush.setVapidDetails(
  'mailto:admin@tiktok-ai-scheduler.local',
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

// 2. سبسکرپشنز اور شیڈول محفوظ/لوڈ کرنے کے فنکشنز
function readStore() {
  if (!fs.existsSync(DATA_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function writeStore(items) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(items, null, 2));
}

// 3. ڈیفالٹ ہفتہ وار AI شیڈول (اگر صارف نے کسٹم شیڈول نہ بھیجا ہو)
// day: 0 = اتوار, 1 = پیر, 2 = منگل, 3 = بدھ, 4 = جمعرات, 5 = جمعہ, 6 = ہفتہ
const DEFAULT_SCHEDULE = [
  { day: 1, dayName: 'پیر', time: '19:30', active: true },
  { day: 2, dayName: 'منگل', time: '21:00', active: true },
  { day: 3, dayName: 'بدھ', time: '14:00', active: true },
  { day: 4, dayName: 'جمعرات', time: '20:30', active: true },
  { day: 5, dayName: 'جمعہ', time: '18:00', active: true },
  { day: 6, dayName: 'ہفتہ', time: '21:30', active: true },
  { day: 0, dayName: 'اتوار', time: '13:00', active: true }
];

// --- API Routes ---

// Public Key فراہم کریں
app.get('/api/vapid-public-key', (req, res) => {
  res.json({ publicKey: vapidKeys.publicKey });
});

// صارف کی Push Subscription اور شیڈول محفوظ کریں
app.post('/api/subscribe', (req, res) => {
  const { subscription, schedule } = req.body;
  if (!subscription || !subscription.endpoint) {
    return res.status(400).json({ error: 'درست subscription درکار ہے' });
  }

  const store = readStore();
  const idx = store.findIndex((item) => item.subscription.endpoint === subscription.endpoint);
  const record = {
    subscription,
    schedule: Array.isArray(schedule) && schedule.length > 0 ? schedule : DEFAULT_SCHEDULE,
    updatedAt: new Date().toISOString()
  };

  if (idx >= 0) {
    store[idx] = record;
  } else {
    store.push(record);
  }

  writeStore(store);
  res.json({ success: true, message: 'نوٹیفیکیشن شیڈول محفوظ ہو گیا (Asia/Karachi)' });
});

// فوری ٹیسٹ نوٹیفیکیشن بھیجیں
app.post('/api/test-notification', async (req, res) => {
  const store = readStore();
  const payload = JSON.stringify({
    title: 'ٹیسٹ الرٹ - TikTok AI شیڈولر',
    body: 'مبارک ہو! آپ کا بیک گراؤنڈ نوٹیفیکیشن سسٹم پاکستان ٹائم (Asia/Karachi) پر بالکل درست کام کر رہا ہے۔',
    tag: 'test-alert',
    urgent: true
  });

  let sent = 0;
  for (const item of store) {
    try {
      await webpush.sendNotification(item.subscription, payload);
      sent++;
    } catch (err) {
      console.error('Push failed:', err.statusCode);
    }
  }
  res.json({ success: true, sent });
});

// --- Asia/Karachi ٹائم ہیلپر ---
function getKarachiNow() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Karachi',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hour = Number(map.hour === '24' ? 0 : map.hour);
  const minute = Number(map.minute);

  return {
    day: dayMap[map.weekday],
    totalMinutes: hour * 60 + minute,
    formattedTime: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  };
}

// --- خودکار Cron Job (ہر منٹ پاکستان کے وقت کے مطابق چیک کرے گا) ---
cron.schedule('* * * * *', async () => {
  const nowPKT = getKarachiNow();
  const store = readStore();
  if (store.length === 0) return;

  const validStore = [];

  for (const user of store) {
    let keepUser = true;
    const schedule = user.schedule || DEFAULT_SCHEDULE;

    for (const slot of schedule) {
      if (!slot.active || slot.day !== nowPKT.day || !slot.time) continue;

      const [h, m] = slot.time.split(':').map(Number);
      const slotMinutes = h * 60 + m;
      const diff = slotMinutes - nowPKT.totalMinutes;

      let payload = null;

      // 10 منٹ پہلے (T-10)
      if (diff === 10) {
        payload = JSON.stringify({
          title: 'تیار ہو جائیں! (10 منٹ باقی)',
          body: `آج (${slot.dayName || ''}) ${slot.time} بجے TikTok ویڈیو اپلوڈ کرنے کا بہترین وقت ہے۔`,
          tag: `pre-alert-${slot.day}-${slot.time}`,
          urgent: false
        });
      }
      // عین مقررہ وقت پر (T-0)
      else if (diff === 0) {
        payload = JSON.stringify({
          title: 'ابھی TikTok پر ویڈیو پوسٹ کریں!',
          body: `مقررہ وقت (${slot.time} PKT) ہو گیا ہے۔ کلک کر کے TikTok اپلوڈ پیج کھولیں۔`,
          tag: `exact-alert-${slot.day}-${slot.time}`,
          urgent: true
        });
      }

      if (payload) {
        try {
          await webpush.sendNotification(user.subscription, payload);
          console.log(`[PKT ${nowPKT.formattedTime}] الرٹ بھیج دیا گیا: ${slot.time}`);
        } catch (err) {
          if (err.statusCode === 410 || err.statusCode === 404) {
            keepUser = false; // غیر فعال سبسکرپشن حذف کریں
          } else {
            console.error('Push error:', err.message);
          }
        }
      }
    }

    if (keepUser) validStore.push(user);
  }

  if (validStore.length !== store.length) {
    writeStore(validStore);
  }
});

app.listen(PORT, () => {
  console.log(`TikTok AI Notification Server چل رہا ہے: http://localhost:${PORT}`);
});
