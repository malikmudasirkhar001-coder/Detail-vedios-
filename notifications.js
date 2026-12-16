// notifications.js - Frontend Push Notification & Audio Alert Manager
// اپنی HTML فائل میں شامل کریں: <script src="/notifications.js"></script>

const API_BASE_URL = window.location.origin; // اگر بیک اینڈ الگ ڈومین پر ہو تو یہاں URL لکھیں

// Base64 VAPID Public Key کو Uint8Array میں تبدیل کرنے کا فنکشن
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

// الرٹ بیپ ساؤنڈ (Web Audio API - کسی بیرونی MP3 کی ضرورت نہیں)
function playAlertBeep(isUrgent = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const playTone = (freq, start, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isUrgent ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      gain.gain.setValueAtTime(0.25, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + duration);
    };

    playTone(880, 0, 0.2);
    playTone(1174.66, 0.22, 0.25);
    if (isUrgent) {
      playTone(1396.91, 0.5, 0.35);
    }
  } catch (e) {
    console.warn('Audio alert blocked by browser policy:', e);
  }
}

// Service Worker رجسٹر کریں اور Push Subscription آن کریں
async function initPushNotifications(weeklySchedule = []) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    alert('آپ کا براؤزر بیک گراؤنڈ پش نوٹیفیکیشن سپورٹ نہیں کرتا۔');
    return { success: false, reason: 'unsupported' };
  }

  // 1. صارف سے اجازت لیں
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    alert('نوٹیفیکیشن کی اجازت نہیں دی گئی۔ براہِ کرم براؤزر سیٹنگز سے اجازت دیں۔');
    return { success: false, reason: 'denied' };
  }

  try {
    // 2. Service Worker رجسٹر کریں
    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;

    // 3. سرور سے VAPID Public Key حاصل کریں
    const keyRes = await fetch(`${API_BASE_URL}/api/vapid-public-key`);
    if (!keyRes.ok) throw new Error('VAPID Public Key حاصل نہیں ہو سکی');
    const { publicKey } = await keyRes.json();

    // 4. Push Manager سے سبسکرائب کریں
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });
    }

    // 5. Subscription اور آپ کا شیڈول بیک اینڈ سرور پر محفوظ کریں
    const saveRes = await fetch(`${API_BASE_URL}/api/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription,
        schedule: weeklySchedule,
        timezone: 'Asia/Karachi'
      })
    });

    if (!saveRes.ok) throw new Error('سرور پر سبسکرپشن محفوظ نہیں ہو سکی');

    playAlertBeep(false);
    return { success: true, subscription };
  } catch (error) {
    console.error('Push setup failed:', error);
    return { success: false, error: error.message };
  }
}

// شیڈول تبدیل ہونے پر سرور کو اپڈیٹ کریں
async function syncScheduleWithServer(weeklySchedule) {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;

  await fetch(`${API_BASE_URL}/api/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subscription,
      schedule: weeklySchedule,
      timezone: 'Asia/Karachi'
    })
  });
}

// ٹیسٹ نوٹیفیکیشن بھیجیں
async function sendTestPushNotification() {
  const res = await fetch(`${API_BASE_URL}/api/test-notification`, {
    method: 'POST'
  });
  playAlertBeep(true);
  return res.json();
}

// گلوبل اسکوپ میں دستیاب کریں تاکہ HTML بٹنز سے کال ہو سکیں
window.TikTokAlerts = {
  init: initPushNotifications,
  syncSchedule: syncScheduleWithServer,
  sendTest: sendTestPushNotification,
  playBeep: playAlertBeep
};
