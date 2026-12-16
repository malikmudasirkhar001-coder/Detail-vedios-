// sw.js - Service Worker for Background TikTok Upload Notifications (Asia/Karachi)

const CACHE_NAME = 'tiktok-ai-scheduler-v1';

// Install Event
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

// Activate Event
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Background Push Notification Event (Server سے آنے والا نوٹیفیکیشن)
self.addEventListener('push', (event) => {
  let data = {
    title: 'TikTok اپلوڈ الرٹ',
    body: 'آپ کی ویڈیو پوسٹ کرنے کا وقت ہو گیا ہے!',
    url: '/',
    tag: 'tiktok-upload-alert',
    urgent: true
  };

  if (event.data) {
    try {
      data = { ...data, ...event.data.json() };
    } catch (err) {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: 'https://cdn-icons-png.flaticon.com/512/3046/3046121.png',
    badge: 'https://cdn-icons-png.flaticon.com/512/3046/3046121.png',
    vibrate: data.urgent ? [300, 100, 300, 100, 400] : [200, 100, 200],
    tag: data.tag,
    renotify: true,
    requireInteraction: true, // جب تک صارف کلک نہ کرے الرٹ اسکرین پر رہے گا
    data: {
      url: data.url || '/',
      timestamp: Date.now()
    },
    actions: [
      { action: 'open_tiktok', title: 'TikTok کھولیں' },
      { action: 'open_dashboard', title: 'ڈیش بورڈ دیکھیں' }
    ]
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

// Notification Click Handler
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl =
    event.action === 'open_tiktok'
      ? 'https://www.tiktok.com/upload'
      : (event.notification.data?.url || '/');

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      if (event.action === 'open_tiktok') {
        return clients.openWindow(targetUrl);
      }
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// Frontend سے مقامی (Local) نوٹیفیکیشن دکھانے کے لیے
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_LOCAL_NOTIFICATION') {
    const { title, body, tag } = event.data.payload;
    self.registration.showNotification(title, {
      body,
      icon: 'https://cdn-icons-png.flaticon.com/512/3046/3046121.png',
      vibrate: [250, 100, 250],
      tag: tag || 'local-tiktok-alert',
      requireInteraction: true
    });
  }
});
