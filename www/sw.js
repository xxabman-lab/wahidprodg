const CACHE_NAME = 'wahidprodg-v10.2.0';
const urlsToCache = [
    './',
    './index.html',
    './style.css',
    './app.js',
    './logo.png?v=8.0',
    './logo.png',
    './assets/logo.png',
    './favicon.ico',
    './manifest.json',
    './data/dtc_database.json',
    './data/pid_library.json',
    './js/i18n_world.js',
    './js/global_vehicles_db.js',
    './js/virtual_car.js',
    './js/vin_decoder.js',
    './js/pid_parser.js',
    './js/obd_bridge.js',
    './js/pid_scheduler.js',
    './js/safety_checker.js',
    './js/cloud_sync.js',
    './js/voice_assistant.js',
    './js/black_box.js',
    './js/im_readiness.js',
    './js/coding_commands.js',
    './js/chassis_pro.js',
    './js/maintenance_pro.js',
    './js/app_logic.js',
    './js/mileage_checker.js',
    './js/battery_pro.js',
    './js/hybrid_pro.js',
    './js/cloud_dtc_engine.js',
    './js/wahid_ai.js',
    './js/ai_assistant.js',
    './js/ai_mechanic_advisor.js',
    './js/live_updates_hub.js',
    './js/bg_studio.js',
    './js/security_lock.js',
    './js/owner_control.js',
    './js/world_maps_center.js',
    './js/gearbox_pro.js',
    './js/smart_key_proximity.js',
    './js/universal_body_keyless.js',
    './js/workshop_v6.js',
    './js/ai_innovations_v6.js',
    './js/engine_oil_pro.js',
    './js/master_extras.js',
    './js/security_control.js',
    './js/mech_lab_pro.js',
    './js/ai_vision_voice.js',
    './js/driving_performance.js',
    './js/security_vault_pro.js',
    './js/workshop_business_pro.js',
    './js/auto_repair_pro.js',
    './js/key_immo_pro.js',
    './js/innovations_v9_pro.js',
    './js/innovations_v10_50.js'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(urlsToCache))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(cacheNames =>
            Promise.all(
                cacheNames.map(cacheName => cacheName !== CACHE_NAME ? caches.delete(cacheName) : null)
            )
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return;
    if (event.request.url.includes('/api/') || event.request.url.includes('/verify/')) return;
    event.respondWith(
        fetch(event.request)
            .then(response => {
                if (response && response.status === 200 && response.type === 'basic') {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
                }
                return response;
            })
            .catch(() => caches.match(event.request))
    );
});
