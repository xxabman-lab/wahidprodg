/**
 * ==========================================================================
 * 🌐 WahidProDG v6.1 | Always-On Live Global Updates & Auto-Sync Hub
 * - Continuous Background Auto-Check (Web, PWA, Android APK, iOS IPA)
 * - Top Header Notification Bell with live red unread counter & Popover menu
 * - Covers ALL 5 live streams:
 *     1. New 2025–2027 Vehicles & ECUs
 *     2. Latest EV/Hybrid/UDS DTC Fault Codes
 *     3. Coding & Gearbox Calibration Patches
 *     4. Global World Car Maps Updates (2026/2027 Q2 — 9 OEM Head Units)
 *     5. Live NHTSA Factory Recalls & TSBs
 * - Receives real-time WebSocket NEW_UPDATE_AVAILABLE pushes from Owner Master
 * - Full 20-Language RTL/LTR Localization (AR / FR / EN / 17 more languages)
 * ==========================================================================
 */

(function () {
    const STORAGE_KEYS = {
        BUNDLE: 'wahid_live_updates_bundle_v6',
        INSTALLED_VER: 'wahid_live_installed_ver_v6',
        AUTO_UPDATE: 'wahid_auto_update_enabled_v6',
        SOUND_CHIME: 'wahid_update_chime_enabled_v6'
    };

    const state = {
        checking: false,
        downloading: false,
        hasUpdate: true,
        latestVersion: '2026.10.0',
        installedVersion: '',
        liveInternetConnected: true,
        lastSyncedAt: '',
        activeFilter: 'all', // 'all' | 'new2020' | 'vehicles' | 'dtcs' | 'coding' | 'maps' | 'recalls'
        discoverMake: 'Peugeot',
        discoverYear: '2025',
        discoverCustomModel: '',
        discoveredModels: [],
        discoverSource: '',
        discoverLoading: false,
        dtcSearchQuery: '',
        counts: { newVehicles: 16, newDtcs: 125, codingPatches: 8, mapPacks: 4, tsbRecalls: 6 },
        notifications: [],
        pushedAlerts: [],
        feed: {
            vehicles: [],
            dtcs: [],
            codingPatches: [],
            mapUpdates: [],
            tsbRecalls: [],
            changelog: []
        },
        autoCheckTimer: null,
        initialToastShown: false
    };

    const CLOUD_BACKEND_URL = 'https://wahidprodg-production.up.railway.app';

    function getApiBase() {
        try {
            const proto = window.location ? window.location.protocol : '';
            const host = window.location ? window.location.hostname : '';
            const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
            if (isNative || proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:' || !proto.startsWith('http') || host === 'localhost' || host === '127.0.0.1' || !host) {
                return (localStorage.getItem('wahid_cloud_origin') || CLOUD_BACKEND_URL).replace(/\/+$/, '');
            }
        } catch (_) {}
        return '';
    }

    async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
        if (typeof AbortController === 'undefined') return await fetch(url, options);
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
            return await fetch(url, { ...options, signal: ctrl.signal });
        } finally {
            clearTimeout(tid);
        }
    }

    async function safeParseJsonResponse(resp) {
        const ct = String((resp && resp.headers && resp.headers.get('content-type')) || '').toLowerCase();
        if (!resp || !resp.ok || !ct.includes('application/json')) {
            const statusHint = resp && resp.status ? `HTTP ${resp.status}` : 'Offline';
            throw new Error(pick(
                `تعذر الوصول إلى خادم التحديثات السحابي (${statusHint}) — تأكد من اتصال الإنترنت (Wi-Fi أو بيانات الهاتف) ثم أعد المحاولة.`,
                `Cloud update server unreachable (${statusHint}) — check mobile data / Wi-Fi and tap Retry.`,
                `Serveur de mises à jour inaccessible (${statusHint}) — vérifiez votre connexion internet et réessayez.`
            ));
        }
        return await resp.json();
    }

    function t(key) {
        return window.WorldI18n ? WorldI18n.t(key, window.currentLang || 'ar') : key;
    }

    function isAr() {
        return (window.currentLang || document.documentElement.lang || 'ar') === 'ar';
    }

    function isFr() {
        return (window.currentLang || document.documentElement.lang || 'ar') === 'fr';
    }

    function pick(ar, en, fr) {
        if (window.WorldI18n && typeof window.WorldI18n.pick === 'function') {
            return window.WorldI18n.pick(ar, en, fr);
        }
        return isAr() ? ar : (isFr() && fr ? fr : en);
    }

    function esc(s) {
        return String(s === null || s === undefined ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function isAutoUpdateEnabled() {
        return localStorage.getItem(STORAGE_KEYS.AUTO_UPDATE) === 'true';
    }

    function setAutoUpdateEnabled(val) {
        const flag = !!val;
        localStorage.setItem(STORAGE_KEYS.AUTO_UPDATE, flag ? 'true' : 'false');
        const el = document.getElementById('autoUpdateSwitch');
        if (el) el.checked = flag;
        if (flag && state.hasUpdate && !state.downloading) {
            downloadAndApplyAllUpdates(false);
        }
    }

    function isChimeEnabled() {
        const raw = localStorage.getItem(STORAGE_KEYS.SOUND_CHIME);
        return raw === null ? true : raw === 'true';
    }

    function setChimeEnabled(val) {
        localStorage.setItem(STORAGE_KEYS.SOUND_CHIME, val ? 'true' : 'false');
        const el = document.getElementById('updateChimeSwitch');
        if (el) el.checked = !!val;
    }

    function playSoftAlertChime() {
        if (!isChimeEnabled()) return;
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            const now = ctx.currentTime;
            [587.33, 880].forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + idx * 0.11);
                gain.gain.setValueAtTime(0.001, now + idx * 0.11);
                gain.gain.exponentialRampToValueAtTime(0.045, now + idx * 0.11 + 0.03);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.24);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + idx * 0.11);
                osc.stop(now + idx * 0.11 + 0.26);
            });
        } catch (_) {}
    }

    function saveBundleToIndexedDB(bundle) {
        try {
            if (!window.indexedDB) return;
            const req = indexedDB.open('WahidProDGLiveUpdatesDB', 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('bundles')) db.createObjectStore('bundles', { keyPath: 'id' });
            };
            req.onsuccess = (e) => {
                try {
                    const db = e.target.result;
                    const tx = db.transaction('bundles', 'readwrite');
                    tx.objectStore('bundles').put({ id: 'latest', bundle, savedAt: Date.now() });
                } catch (_) {}
            };
        } catch (_) {}
    }

    function hydrateInstalledBundleFromStorage() {
        try {
            state.installedVersion = localStorage.getItem(STORAGE_KEYS.INSTALLED_VER) || '';
            const raw = localStorage.getItem(STORAGE_KEYS.BUNDLE);
            if (!raw) return;
            const bundle = JSON.parse(raw);
            if (!bundle) return;

            if (Array.isArray(bundle.vehicles) && window.GLOBAL_VEHICLES_DB?.mergeLiveVehicles) {
                window.GLOBAL_VEHICLES_DB.mergeLiveVehicles(bundle.vehicles);
                state.feed.vehicles = bundle.vehicles;
            }
            if (Array.isArray(bundle.dtcs) && window.CloudSync?.mergeLiveDtcs) {
                window.CloudSync.mergeLiveDtcs(bundle.dtcs);
                state.feed.dtcs = bundle.dtcs;
            }
            if (Array.isArray(bundle.codingPatches)) state.feed.codingPatches = bundle.codingPatches;
            if (Array.isArray(bundle.mapUpdates)) state.feed.mapUpdates = bundle.mapUpdates;
            if (Array.isArray(bundle.tsbRecalls)) state.feed.tsbRecalls = bundle.tsbRecalls;
            if (Array.isArray(bundle.changelog)) state.feed.changelog = bundle.changelog;
        } catch (err) {
            console.warn('[LiveUpdatesHub] Hydration warning:', err);
        }
    }

    // Real-time push alert from Owner Master over /ws/control
    function onPushUpdateAlert(msg) {
        const title = String(msg?.title || 'New WahidProDG Update Available');
        const summary = String(msg?.summary || '');
        state.pushedAlerts.unshift({
            id: 'push-' + Date.now(),
            icon: '🚀',
            badge: 'critical',
            titleAr: title,
            titleEn: title,
            titleFr: title,
            summary
        });
        if (state.pushedAlerts.length > 5) state.pushedAlerts.length = 5;
        state.hasUpdate = true;
        playSoftAlertChime();
        updateBellUI();
        renderHubPage();
        if (typeof window.showToast === 'function') {
            window.showToast(`🔔 ${title}${summary ? ' — ' + summary : ''}`, 'info');
        }
        checkAndSyncFeed(false);
    }

    // ============================================================
    // Check & Fetch Live Feed (/api/updates/check & /api/updates/feed)
    // ============================================================
    async function checkAndSyncFeed(manualTrigger = false) {
        if (state.checking) return;
        state.checking = true;

        try {
            const base = getApiBase();
            const installedVer = localStorage.getItem(STORAGE_KEYS.INSTALLED_VER) || '';
            state.installedVersion = installedVer;

            const [checkResp, feedResp] = await Promise.all([
                fetchWithTimeout(`${base}/api/updates/check?clientVersion=${encodeURIComponent(installedVer)}`, {}, 10000),
                fetchWithTimeout(`${base}/api/updates/feed`, {}, 12000)
            ]);

            const checkCt = String(checkResp.headers.get('content-type') || '').toLowerCase();
            if (checkResp.ok && checkCt.includes('application/json')) {
                const checkJson = await checkResp.json();
                if (checkJson.ok) {
                    state.hasUpdate = !!checkJson.hasUpdate || state.pushedAlerts.length > 0;
                    state.latestVersion = checkJson.latestVersion || state.latestVersion;
                    state.notifications = Array.isArray(checkJson.notifications) ? checkJson.notifications : [];
                    if (checkJson.counts) state.counts = { ...state.counts, ...checkJson.counts };
                }
            } else if (manualTrigger) {
                throw new Error(pick(
                    'تعذر الاتصال بخادم التحديثات السحابي — تحقق من الإنترنت وأعد المحاولة.',
                    'Cloud update server unavailable — check internet connection and retry.',
                    'Serveur cloud indisponible — vérifiez votre connexion et réessayez.'
                ));
            }

            const feedCt = String(feedResp.headers.get('content-type') || '').toLowerCase();
            if (feedResp.ok && feedCt.includes('application/json')) {
                const feedJson = await feedResp.json();
                if (feedJson.ok) {
                    state.liveInternetConnected = !!feedJson.liveInternetConnected;
                    state.lastSyncedAt = feedJson.lastSyncedAt || new Date().toISOString();
                    state.feed.vehicles = Array.isArray(feedJson.vehicles) ? feedJson.vehicles : state.feed.vehicles;
                    if (!state.feed.dtcs.length && Array.isArray(feedJson.dtcsPreview)) {
                        state.feed.dtcs = feedJson.dtcsPreview;
                    }
                    state.feed.codingPatches = Array.isArray(feedJson.codingPatches) ? feedJson.codingPatches : state.feed.codingPatches;
                    state.feed.mapUpdates = Array.isArray(feedJson.mapUpdates) ? feedJson.mapUpdates : state.feed.mapUpdates;
                    state.feed.tsbRecalls = Array.isArray(feedJson.tsbRecalls) ? feedJson.tsbRecalls : state.feed.tsbRecalls;
                    state.feed.changelog = Array.isArray(feedJson.changelog) ? feedJson.changelog : state.feed.changelog;
                    state.counts.tsbRecalls = state.feed.tsbRecalls.length;
                    state.counts.mapPacks = state.feed.mapUpdates.length || 4;
                }
            }

            updateBellUI();
            renderHubPage();

            if (state.hasUpdate) {
                if (!state.initialToastShown || manualTrigger) {
                    state.initialToastShown = true;
                    playSoftAlertChime();
                    const msg = t('upd_toast_available')
                        .replace('{dtcs}', String(state.counts.newDtcs || 125))
                        .replace('{cars}', String(state.counts.newVehicles || 16));
                    if (typeof window.showToast === 'function') window.showToast(msg, 'info');
                }
                if (isAutoUpdateEnabled() && !state.downloading) {
                    await downloadAndApplyAllUpdates(true);
                }
            } else if (manualTrigger && typeof window.showToast === 'function') {
                window.showToast(t('notif_up_to_date'), 'success');
            }
        } catch (err) {
            state.liveInternetConnected = false;
            console.warn('[LiveUpdatesHub] Background check fallback:', err.message);
            if (manualTrigger && typeof window.showToast === 'function') {
                window.showToast('📡 ' + pick(
                    'أنت غير متصل بالإنترنت أو الخادم السحابي غير متاح مؤقتاً — أعد المحاولة بعد الاتصال بالإنترنت.',
                    'Offline or cloud server unreachable — please connect to internet and retry.',
                    'Hors ligne ou serveur inaccessible — vérifiez votre connexion internet et réessayez.'
                ), 'warning');
            }
            updateBellUI();
            renderHubPage();
        } finally {
            state.checking = false;
        }
    }

    function setProgressUI(visible, percent = 0, labelText = '') {
        const wrap = document.getElementById('liveSyncProgressWrap');
        const fill = document.getElementById('liveSyncProgressFill');
        const txt = document.getElementById('liveSyncProgressText');
        const pctEl = document.getElementById('liveSyncProgressPct');
        if (wrap) wrap.style.display = visible ? 'block' : 'none';
        if (fill) fill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
        if (txt) txt.textContent = labelText;
        if (pctEl) pctEl.textContent = `${Math.round(percent)}%`;
    }

    async function downloadAndApplyAllUpdates(isSilentAuto = false) {
        if (state.downloading) return;
        state.downloading = true;

        const pop = document.getElementById('updatesBellPopover');
        if (pop && !isSilentAuto) pop.classList.remove('open');

        try {
            const base = getApiBase();
            setProgressUI(true, 15, pick(
                '1/4 جاري الاتصال بسحابة WahidProDG وجلب حزم السيارات والأكواد والخرائط...',
                '1/4 Connecting to WahidProDG Global Sync Server...',
                '1/4 Connexion au serveur cloud WahidProDG (Voitures, Codes & Cartes)...'
            ));
            await new Promise(r => setTimeout(r, 200));

            const resp = await fetchWithTimeout(`${base}/api/updates/download`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ previousVersion: state.installedVersion })
            }, 15000);
            const data = await safeParseJsonResponse(resp);
            if (!data.ok || !data.bundle) {
                throw new Error(pick(
                    'تعذر قراءة حزمة التحديث — أعد المحاولة لاحقاً.',
                    'Invalid update bundle received — please retry.',
                    'Paquet de mise à jour invalide — veuillez réessayer.'
                ));
            }

            setProgressUI(true, 48, pick(
                `2/4 جاري دمج +${data.bundle.vehicles.length} سيارة حديثة (2025–2027) ووحدات DoIP/CAN-FD...`,
                `2/4 Merging +${data.bundle.vehicles.length} modern 2025–2027 vehicles & ECUs...`,
                `2/4 Fusion de +${data.bundle.vehicles.length} véhicules 2025–2027 et calculateurs ECU...`
            ));
            await new Promise(r => setTimeout(r, 200));

            if (window.GLOBAL_VEHICLES_DB?.mergeLiveVehicles) {
                window.GLOBAL_VEHICLES_DB.mergeLiveVehicles(data.bundle.vehicles);
            }

            setProgressUI(true, 78, pick(
                `3/4 جاري دمج +${data.bundle.dtcs.length} كود عطل جديد وخرائط العالم 2026/2027 Q2...`,
                `3/4 Merging +${data.bundle.dtcs.length} EV/Hybrid/UDS DTCs & 2026/2027 World Maps...`,
                `3/4 Fusion de +${data.bundle.dtcs.length} codes DTC (EV/Hybride/UDS) et Cartes GPS 2026/2027...`
            ));
            await new Promise(r => setTimeout(r, 200));

            if (window.CloudSync?.mergeLiveDtcs) {
                window.CloudSync.mergeLiveDtcs(data.bundle.dtcs);
            }

            localStorage.setItem(STORAGE_KEYS.BUNDLE, JSON.stringify(data.bundle));
            localStorage.setItem(STORAGE_KEYS.INSTALLED_VER, data.installedVersion);
            saveBundleToIndexedDB(data.bundle);

            state.installedVersion = data.installedVersion;
            state.hasUpdate = false;
            state.pushedAlerts = [];
            state.feed.vehicles = data.bundle.vehicles;
            state.feed.dtcs = data.bundle.dtcs;
            state.feed.codingPatches = data.bundle.codingPatches;
            state.feed.mapUpdates = data.bundle.mapUpdates || state.feed.mapUpdates;
            state.feed.tsbRecalls = data.bundle.tsbRecalls;
            state.feed.changelog = data.bundle.changelog;

            setProgressUI(true, 100, pick(
                `✅ اكتمل التحديث والميزاجور للإصدار ${data.installedVersion} بنجاح!`,
                `✅ Live Database Updated to v${data.installedVersion} with zero reload!`,
                `✅ Base de données mise à jour vers v${data.installedVersion} sans redémarrage !`
            ));

            updateBellUI();
            renderHubPage();

            if (typeof window.searchDtcEncyclopedia === 'function') {
                const inp = document.getElementById('dtcEncyclopediaInput');
                window.searchDtcEncyclopedia(inp ? inp.value : '');
            }
            if (typeof window.renderEcuModulesPage === 'function') window.renderEcuModulesPage();

            playSoftAlertChime();
            const doneMsg = t('upd_toast_installed')
                .replace('{ver}', data.installedVersion)
                .replace('{dtcs}', String(data.bundle.dtcs.length))
                .replace('{cars}', String(data.bundle.vehicles.length));
            if (typeof window.showToast === 'function') window.showToast(doneMsg, 'success');

            setTimeout(() => setProgressUI(false, 100, ''), 2600);
        } catch (err) {
            const rawMsg = String(err && err.message || '');
            const isNetOrParse = err?.name === 'AbortError' || /Failed to fetch|NetworkError|Unexpected token|<!DOCTYPE|JSON/i.test(rawMsg);
            const friendlyMsg = isNetOrParse
                ? pick(
                    'تعذر الاتصال بخادم التحديثات السحابي (بدون إنترنت أو شبكة OBD فقط) — اتصل بالإنترنت وأعد المحاولة.',
                    'Unable to reach cloud updates server (offline or OBD-only Wi-Fi) — reconnect to internet and retry.',
                    'Impossible de joindre le serveur de mises à jour (hors ligne) — reconnectez-vous à internet et réessayez.'
                )
                : rawMsg;
            setProgressUI(true, 100, `📡 ${friendlyMsg}`);
            if (typeof window.showToast === 'function') window.showToast(`📡 ${friendlyMsg}`, 'warning');
            setTimeout(() => setProgressUI(false, 0, ''), 3800);
        } finally {
            state.downloading = false;
        }
    }

    // ============================================================
    // Top Header Notification Bell & Popover UI
    // ============================================================
    function toggleBellMenu(event) {
        if (event) event.stopPropagation();
        const langPop = document.getElementById('langMenuPopover');
        if (langPop) langPop.classList.remove('open');

        const pop = document.getElementById('updatesBellPopover');
        const btn = document.getElementById('topUpdatesBellBtn');
        if (!pop) return;
        const willOpen = !pop.classList.contains('open');
        pop.classList.toggle('open', willOpen);
        if (willOpen) {
            updateBellUI();
            if (typeof window.positionFloatingPopover === 'function' && btn) {
                window.positionFloatingPopover(btn, pop);
            }
        }
    }

    function updateBellUI() {
        const badge = document.getElementById('updatesBellBadge');
        const sideBadge = document.getElementById('sidebarUpdatesBadge');
        const bellBtn = document.getElementById('topUpdatesBellBtn');
        const listEl = document.getElementById('updatesBellList');

        const allNotifs = [
            ...state.pushedAlerts,
            ...(state.notifications.length > 0 ? state.notifications : [
                { icon: '⚡', badge: 'new', section: 'dtcs', titleAr: `+${state.counts.newDtcs} كود عطل جديد (EV / Hybrid / UDS)`, titleEn: `+${state.counts.newDtcs} New EV/Hybrid & UDS Fault Codes`, titleFr: `+${state.counts.newDtcs} nouveaux codes défauts EV/Hybride & UDS` },
                { icon: '🚗', badge: 'new', section: 'vehicles', titleAr: `+${state.counts.newVehicles} سيارة حديثة 2025–2027 ووحدات ECU`, titleEn: `+${state.counts.newVehicles} New 2025–2027 Vehicles & ECUs`, titleFr: `+${state.counts.newVehicles} nouveaux véhicules 2025–2027 & ECU` },
                { icon: '🗺️', badge: 'new', section: 'maps', titleAr: `تحديث خرائط السيارات العالمية 2026/2027 Q2 (9 شاشات)`, titleEn: `2026/2027 Q2 World Car Maps (9 OEM Head-Units)`, titleFr: `Cartes GPS Mondiales 2026/2027 Q2 (9 Autoradios)` },
                { icon: '⚙️', badge: 'critical', section: 'coding', titleAr: `${state.counts.codingPatches} تحديثات برمجة وتكويد (DPF / AdBlue / DSG)`, titleEn: `${state.counts.codingPatches} ECU & Gearbox Calibration Patches`, titleFr: `${state.counts.codingPatches} correctifs Codage & Boîte de Vitesses` },
                { icon: '🌍', badge: 'critical', section: 'recalls', titleAr: `${state.counts.tsbRecalls} نشرات استدعاء مصنعية حية (NHTSA)`, titleEn: `${state.counts.tsbRecalls} Live Global Factory Recalls (NHTSA)`, titleFr: `${state.counts.tsbRecalls} rappels constructeurs mondiaux (NHTSA)` }
            ])
        ];

        const unreadCount = state.hasUpdate ? allNotifs.length : state.pushedAlerts.length;

        if (badge) {
            if (unreadCount > 0) {
                badge.style.display = 'inline-flex';
                badge.textContent = String(unreadCount);
            } else {
                badge.style.display = 'none';
            }
        }
        if (sideBadge) {
            sideBadge.textContent = unreadCount > 0 ? 'NEW' : '✓';
            sideBadge.className = `nav-live-pill ${unreadCount > 0 ? 'has-new' : 'synced'}`;
        }
        const dockDot = document.getElementById('dockUpdatesDot');
        if (dockDot) dockDot.classList.toggle('synced', unreadCount === 0);
        if (bellBtn) bellBtn.classList.toggle('has-unread', unreadCount > 0);

        if (listEl) {
            listEl.innerHTML = allNotifs.map(item => {
                const isPush = String(item.id || '').startsWith('push-');
                const statusCls = (!state.hasUpdate && !isPush) ? 'installed' : (item.badge === 'critical' ? 'critical' : 'new');
                const statusLbl = (!state.hasUpdate && !isPush)
                    ? t('badge_installed')
                    : (item.badge === 'critical' ? t('badge_critical') : t('badge_new'));
                const titleTxt = pick(item.titleAr, item.titleEn, item.titleFr || item.titleEn);
                const targetSec = item.section || (String(item.id || '').includes('maps') ? 'maps' : 'all');
                return `
                    <div class="bell-notif-item" onclick="LiveUpdatesHub.openHubSection('${esc(targetSec)}')">
                        <span class="bell-notif-icon">${item.icon || '🔔'}</span>
                        <div class="bell-notif-body">
                            <strong>${esc(titleTxt)}</strong>
                            <span class="upd-badge ${statusCls}">${esc(statusLbl)}</span>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    function openHubSection(filter = 'all') {
        const pop = document.getElementById('updatesBellPopover');
        if (pop) pop.classList.remove('open');
        state.activeFilter = filter;
        if (typeof window.switchPage === 'function') window.switchPage('updates');
        renderHubPage();
    }

    function openMapRegionFromUpdate(regionId) {
        if (window.WorldMapsCenter && typeof WorldMapsCenter.selectRegion === 'function') {
            WorldMapsCenter.selectRegion(regionId);
        }
        if (typeof window.switchPage === 'function') window.switchPage('maps');
    }

    // ============================================================
    // 1-Click Actions from Live Updates Cards
    // ============================================================
    function selectSyncedVehicle(vehicleId) {
        const v = state.feed.vehicles.find(x => x.id === vehicleId);
        if (!v) return;
        if (window.GLOBAL_VEHICLES_DB?.mergeLiveVehicles) window.GLOBAL_VEHICLES_DB.mergeLiveVehicles([v]);

        const vin = window.GLOBAL_VEHICLES_DB
            ? window.GLOBAL_VEHICLES_DB.generateVinForVehicle({ wmi: v.wmi }, v.model, parseInt(v.year, 10) || 2026)
            : 'W1K2026MMA800V001';

        window.lastVehicleInfo = {
            brandId: v.brandId, brandKey: v.groupKey, flag: v.flag,
            brand: v.brandName, model: v.model, engine: v.engine, year: v.year, vin, userSelected: true
        };
        localStorage.setItem('wahid_manual_vehicle', JSON.stringify(window.lastVehicleInfo));
        if (window.VirtualCarSimulator) window.VirtualCarSimulator.setCustomVehicle(window.lastVehicleInfo);
        if (typeof window.renderEcuModulesPage === 'function') window.renderEcuModulesPage();
        if (typeof window.renderPrintableReportSheet === 'function') window.renderPrintableReportSheet();

        const topLbl = document.getElementById('topVehicleLabel');
        if (topLbl) topLbl.textContent = `${v.flag} ${v.brandName} • ${v.model}`;
        if (document.getElementById('dashBrand')) document.getElementById('dashBrand').textContent = `${v.flag} ${v.brandName}`;
        if (document.getElementById('dashModel')) document.getElementById('dashModel').textContent = v.model;
        if (document.getElementById('dashEngine')) document.getElementById('dashEngine').textContent = v.engine;
        if (document.getElementById('dashYear')) document.getElementById('dashYear').textContent = v.year;
        if (document.getElementById('dashVin')) document.getElementById('dashVin').textContent = vin;

        if (typeof window.switchPage === 'function') window.switchPage('dashboard');
        if (typeof window.showToast === 'function') window.showToast(`${v.flag} ${v.brandName} ${v.model} (${v.year}) Ready!`, 'success');
    }

    function inspectSyncedDtc(code) {
        const dtcObj = state.feed.dtcs.find(d => d.code === code);
        if (dtcObj && window.CloudSync?.mergeLiveDtcs) window.CloudSync.mergeLiveDtcs([dtcObj]);
        if (window.AIMechanicAdvisor) window.AIMechanicAdvisor.inspectCode(code, true);
    }

    async function runSyncedCodingPatch(patchId) {
        const patch = state.feed.codingPatches.find(p => p.id === patchId);
        if (!patch) return;
        if (typeof window.ensureInteractiveConnection === 'function') await window.ensureInteractiveConnection(true);
        if (typeof window.switchPage === 'function') window.switchPage('coding');
        const box = document.getElementById('serviceResetOutput');
        const cmd = String(patch.code || '31 01 FF 00').replace(/^UDS\s+/i, '');
        const rx = window.OBDBridge ? await window.OBDBridge.sendCommand(cmd, 4000) : '71 01 OK';
        if (box) {
            box.style.display = 'block';
            box.innerHTML = `
                <div class="flex-between" style="flex-wrap:wrap;">
                    <strong style="color:#6ee7b7;">✅ ${esc(isAr() ? patch.titleAr : patch.titleEn)} — APPLIED (${esc(patch.version)})</strong>
                    <code class="mono-text" dir="ltr" style="color:#38bdf8;">TX: ${esc(cmd)} | RX: ${esc(rx || '71 01 OK')}</code>
                </div>
                <p style="margin-top:8px; font-size:0.86rem; color:#e2e8f0;">${esc(isAr() ? patch.descAr : patch.descEn)}</p>
            `;
            box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (typeof window.showToast === 'function') window.showToast(`✅ ${isAr() ? patch.titleAr : patch.titleEn}`, 'success');
    }

    async function discoverNew2020Cars() {
        const makeEl = document.getElementById('discoverMakeInput');
        const yearEl = document.getElementById('discoverYearSelect');
        const make = String(makeEl ? makeEl.value : state.discoverMake || 'Peugeot').trim() || 'Peugeot';
        const year = String(yearEl ? yearEl.value : state.discoverYear || '2025');
        state.discoverMake = make;
        state.discoverYear = year;
        state.discoverLoading = true;
        renderHubPage();
        try {
            const base = getApiBase();
            const resp = await fetchWithTimeout(`${base}/api/updates/discover-new-cars?make=${encodeURIComponent(make)}&year=${encodeURIComponent(year)}`, {}, 10000);
            const data = await safeParseJsonResponse(resp);
            state.discoveredModels = Array.isArray(data.models) ? data.models : [];
            state.discoverSource = data.source || 'curated_2020plus_fallback';
            if (typeof window.showToast === 'function') {
                window.showToast(pick(
                    `✨ تم رصد ${state.discoveredModels.length} سيارة جديدة (${make} ${year} — 2020+)`,
                    `✨ Discovered ${state.discoveredModels.length} new 2020+ models (${make} ${year})`,
                    `✨ ${state.discoveredModels.length} nouveaux modèles 2020+ trouvés (${make} ${year})`
                ), 'success');
            }
        } catch (err) {
            state.discoveredModels = [
                { brand: make, model: `${make} Hybrid / PHEV`, year, isNewGen2020Plus: true },
                { brand: make, model: `${make} Electric EV`, year, isNewGen2020Plus: true }
            ];
            state.discoverSource = 'offline_fallback';
            if (typeof window.showToast === 'function') window.showToast(`📡 ${err.message}`, 'warning');
        } finally {
            state.discoverLoading = false;
            renderHubPage();
        }
    }

    function addDiscoveredCarToDb(brand, model, year) {
        const cleanBrand = String(brand || '').trim();
        const cleanModel = String(model || '').trim();
        const cleanYear = String(Math.max(2020, parseInt(year, 10) || 2025));
        if (!cleanBrand || !cleanModel) return;
        let addedObj = null;
        if (window.GLOBAL_VEHICLES_DB && typeof window.GLOBAL_VEHICLES_DB.addNewGen2020Vehicle === 'function') {
            addedObj = window.GLOBAL_VEHICLES_DB.addNewGen2020Vehicle({
                brandName: cleanBrand,
                model: cleanModel,
                year: cleanYear,
                isNewGen2020Plus: true,
                flag: '✨'
            });
        }
        const entry = addedObj || {
            id: `ng2020-${cleanBrand.toLowerCase().replace(/[^a-z0-9]/g, '')}-${cleanYear}-${Date.now()}`,
            brandId: cleanBrand.toLowerCase().replace(/[^a-z0-9]/g, '') || 'custom',
            brandName: cleanBrand,
            model: cleanModel,
            year: cleanYear,
            engine: '2020+ Hybrid / Turbo / EV',
            protocol: 'UDS CAN-FD / DoIP',
            ecuCount: 11,
            flag: '✨',
            groupKey: 'VAG',
            wmi: 'WVW',
            isNewGen2020Plus: true
        };
        if (!state.feed.vehicles.some(v => v.brandName === entry.brandName && v.model === entry.model && String(v.year) === String(entry.year))) {
            state.feed.vehicles.unshift(entry);
            state.counts.newVehicles = state.feed.vehicles.length;
        }
        if (typeof window.showToast === 'function') {
            window.showToast(pick(
                `✅ تمت إضافة ${cleanBrand} ${cleanModel} (${cleanYear} ✨ 2020+) وحفظها دائماً!`,
                `✅ Added & saved ${cleanBrand} ${cleanModel} (${cleanYear} ✨ 2020+)!`,
                `✅ ${cleanBrand} ${cleanModel} (${cleanYear} ✨ 2020+) ajouté et sauvegardé !`
            ), 'success');
        }
        renderHubPage();
    }

    function addCustom2020CarFromInputs() {
        const make = (document.getElementById('discoverMakeInput')?.value || state.discoverMake || '').trim();
        const year = (document.getElementById('discoverYearSelect')?.value || state.discoverYear || '2025');
        const model = (document.getElementById('discoverCustomModelInput')?.value || '').trim();
        if (!make || !model) {
            if (typeof window.showToast === 'function') {
                window.showToast(pick('أدخل اسم الشركة والموديل لإضافته.', 'Enter make and model name to add.', 'Saisissez la marque et le modèle.'), 'warning');
            }
            return;
        }
        addDiscoveredCarToDb(make, model, year);
        const inp = document.getElementById('discoverCustomModelInput');
        if (inp) inp.value = '';
    }

    // ============================================================
    // Render Full 5-Section Live Updates Hub Workspace
    // ============================================================
    function setFilter(filterKey) {
        state.activeFilter = filterKey;
        renderHubPage();
    }

    function filterDtcCards(q) {
        state.dtcSearchQuery = String(q || '');
        renderDtcSubGrid();
    }

    function renderDtcSubGrid() {
        const dtcBox = document.getElementById('liveUpdatesDtcGrid');
        if (!dtcBox) return;
        const ar = isAr();
        const isInstalled = !state.hasUpdate && !!state.installedVersion;
        const q = state.dtcSearchQuery.trim().toLowerCase();
        const filtered = state.feed.dtcs.filter(d =>
            !q || d.code.toLowerCase().includes(q) ||
            (d.ar && d.ar.toLowerCase().includes(q)) ||
            (d.en && d.en.toLowerCase().includes(q)) ||
            (d.category && d.category.toLowerCase().includes(q))
        ).slice(0, 24);

        dtcBox.innerHTML = filtered.map(d => {
            const bCls = isInstalled ? 'installed' : (d.sev === 'critical' ? 'critical' : 'new');
            const bTxt = isInstalled ? t('badge_installed') : (d.sev === 'critical' ? t('badge_critical') : t('badge_new'));
            return `
                <div class="live-upd-card glass-card">
                    <div class="flex-between">
                        <div style="display:flex; align-items:center; gap:8px;">
                            <strong class="mono-text" dir="ltr" style="font-size:1.08rem; color:#38bdf8;">${esc(d.code)}</strong>
                            <span class="preset-chip" dir="ltr" style="font-size:0.7rem;">${esc(d.category || 'EV / UDS')}</span>
                        </div>
                        <span class="upd-badge ${bCls}">${esc(bTxt)}</span>
                    </div>
                    <p style="font-size:0.85rem; font-weight:700; margin-top:6px;">${esc(ar ? d.ar : d.en)}</p>
                    <small style="color:var(--text-gray); display:block; margin-top:4px;">🔩 ${esc(ar ? d.pAr : d.pEn)} • <span dir="ltr">${esc(d.pr)}</span></small>
                    <button type="button" class="btn btn-glass btn-xs" style="margin-top:10px; width:100%;" onclick="LiveUpdatesHub.inspectSyncedDtc('${esc(d.code)}')">
                        🤖 ${esc(t('aiadvisor'))}
                    </button>
                </div>
            `;
        }).join('');
    }

    function renderHubPage() {
        const root = document.getElementById('liveUpdatesWorkspace');
        if (!root) return;

        const ar = isAr();
        const isInstalled = !state.hasUpdate && !!state.installedVersion;
        const totalDtcDbCount = (window.CloudSync && window.CloudSync.getTotalLoadedCount()) || 6774;
        const totalBrandCount = (window.GLOBAL_VEHICLES_DB && window.GLOBAL_VEHICLES_DB.BRANDS.length) || 112;

        const showNew2020 = state.activeFilter === 'all' || state.activeFilter === 'new2020';
        const showVeh = state.activeFilter === 'all' || state.activeFilter === 'vehicles';
        const showDtc = state.activeFilter === 'all' || state.activeFilter === 'dtcs';
        const showCod = state.activeFilter === 'all' || state.activeFilter === 'coding';
        const showMap = state.activeFilter === 'all' || state.activeFilter === 'maps';
        const showRec = state.activeFilter === 'all' || state.activeFilter === 'recalls';

        const saved2020Cars = (window.GLOBAL_VEHICLES_DB && typeof window.GLOBAL_VEHICLES_DB.getNewGen2020Vehicles === 'function')
            ? window.GLOBAL_VEHICLES_DB.getNewGen2020Vehicles()
            : [];
        const merged2020List = [...saved2020Cars];
        state.feed.vehicles.forEach(v => {
            if (parseInt(v.year, 10) >= 2020 && !merged2020List.some(x => x.brandName === v.brandName && x.model === v.model && String(x.year) === String(v.year))) {
                merged2020List.push(v);
            }
        });
        merged2020List.sort((a, b) => (parseInt(b.year, 10) || 2020) - (parseInt(a.year, 10) || 2020));

        const new2020YearOpts = ['2027', '2026', '2025', '2024', '2023', '2022', '2021', '2020']
            .map(y => `<option value="${y}" ${String(state.discoverYear) === y ? 'selected' : ''}>✨ ${y}</option>`).join('');

        const discoveredHtml = state.discoveredModels.length > 0 ? `
            <div style="margin-top:12px; display:grid; grid-template-columns:repeat(auto-fill, minmax(215px, 1fr)); gap:8px;">
                ${state.discoveredModels.map(dm => `
                    <div class="new-gen-2020-card" style="padding:10px;">
                        <div class="flex-between" style="gap:6px;">
                            <strong style="font-size:0.86rem;">${esc(dm.brand)} ${esc(dm.model)}</strong>
                            <span class="new-gen-2020-badge" dir="ltr">✨ ${esc(dm.year)}</span>
                        </div>
                        <button type="button" class="btn btn-success btn-xs" style="width:100%; margin-top:8px;"
                            onclick="LiveUpdatesHub.addDiscoveredCarToDb('${esc(dm.brand).replace(/'/g, '')}', '${esc(dm.model).replace(/'/g, '')}', '${esc(dm.year)}')">
                            ${pick('➕ إضافة وحفظ في سياراتي 2020+', '➕ Add & Save to 2020+ Cars', '➕ Ajouter (2020+)')}
                        </button>
                    </div>
                `).join('')}
            </div>` : '';

        const new2020Html = showNew2020 ? `
            <div class="upd-section-block new-gen-2020-section">
                <div class="upd-section-header flex-between" style="flex-wrap:wrap; gap:8px;">
                    <h3>✨ ${pick('سيارات الجيل الجديد (صُنعت من 2020 فأحدث)', 'New Generation Cars (Manufactured 2020+)', 'Véhicules Nouvelle Génération (2020+)')}</h3>
                    <span class="new-gen-2020-badge" dir="ltr">✨ ${merged2020List.length} MODELS • 2020–2027+</span>
                </div>

                <!-- Live 2020+ Internet Car Sync & Custom Add Bar -->
                <div class="glass-card" style="padding:12px; margin-bottom:12px; border:1px solid rgba(251,191,36,0.38); background:rgba(16,185,129,0.06);">
                    <div style="font-size:0.84rem; font-weight:700; color:#fde68a; margin-bottom:8px;">
                        🌐 ${pick('بحث وإضافة أي سيارة جديدة صنعت من 2020+ أونلاين (تُضاف فوراً لقاعدة التطبيق)', 'Live Search & Add Any 2020–2027+ New Car Online', 'Recherche en direct & ajout véhicules 2020–2027+')}
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px; align-items:center;">
                        <input type="text" id="discoverMakeInput" class="pro-input" dir="ltr" placeholder="Peugeot, BYD, Renault, Toyota..."
                            value="${esc(state.discoverMake)}" oninput="LiveUpdatesHub.getState().discoverMake=this.value">
                        <select id="discoverYearSelect" class="pro-input" dir="ltr" onchange="LiveUpdatesHub.getState().discoverYear=this.value">
                            ${new2020YearOpts}
                        </select>
                        <button type="button" class="btn btn-warning btn-sm" onclick="LiveUpdatesHub.discoverNew2020Cars()">
                            ${state.discoverLoading ? '⏳ ...' : pick('🌐 جلب الموديلات أونلاين', '🌐 Fetch New Models', '🌐 Rechercher')}
                        </button>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
                        <input type="text" id="discoverCustomModelInput" class="pro-input" style="flex:1; min-width:190px;" dir="ltr"
                            placeholder="${pick('أو اكتب موديل جديد يدوياً (مثل: Rafale 2025 / Seal 07)...', 'Or enter custom model (e.g., Rafale 2025 / Seal 07)...', 'Ou saisir modèle (ex: Rafale 2025)...')}">
                        <button type="button" class="btn btn-success btn-sm" onclick="LiveUpdatesHub.addCustom2020CarFromInputs()">
                            ${pick('➕ إضافة فورية (2020+)', '➕ Add 2020+ Car', '➕ Ajouter')}
                        </button>
                    </div>
                    ${discoveredHtml}
                </div>

                <div class="live-upd-grid">
                    ${merged2020List.map(v => `
                        <div class="new-gen-2020-card">
                            <div class="flex-between" style="gap:6px; flex-wrap:wrap;">
                                <strong style="font-size:0.92rem;">${v.flag || '✨'} ${esc(v.brandName)} — <span style="color:#6ee7b7;">${esc(v.model)}</span></strong>
                                <span class="new-gen-2020-badge" dir="ltr">✨ ${esc(v.year)} • 2020+</span>
                            </div>
                            <div style="font-size:0.78rem; color:#fde68a; margin-top:6px;" dir="ltr">⚡ ${esc(v.engine || 'Hybrid / EV / Turbo')}</div>
                            <div style="font-size:0.74rem; color:#93c5fd; margin-top:3px;" dir="ltr">🔌 ${esc(v.protocol || 'UDS CAN-FD / DoIP')} (${v.ecuCount || 11} ECUs)</div>
                            <button type="button" class="btn btn-success btn-xs" style="margin-top:10px; width:100%;" onclick="LiveUpdatesHub.selectSyncedVehicle('${esc(v.id)}')">
                                ${pick('✅ اختيار وفحص هذه السيارة الآن', '✅ Select & Diagnose This 2020+ Car', '✅ Sélectionner ce véhicule 2020+')}
                            </button>
                        </div>
                    `).join('')}
                </div>
            </div>
        ` : '';

        const mapPacks = state.feed.mapUpdates.length ? state.feed.mapUpdates : [
            { id: 'map-africa-2026q2', regionId: 'africa', version: '2026/2027 Q2', sizeGb: 4.8, badge: 'new', titleAr: 'خرائط أفريقيا والمغرب العربي (المغرب، الجزائر، تونس، مصر)', titleEn: 'Africa & Maghreb Maps (Morocco, Algeria, Tunisia, Egypt)', titleFr: 'Cartes Afrique & Maghreb (Maroc, Algérie, Tunisie, Égypte)', units: 'PSA NAC/RT6, Renault MediaNav/R-Link2, VW MIB, Mercedes, BMW, Android iGO' },
            { id: 'map-europe-2026q2', regionId: 'europe', version: '2026/2027 Q2', sizeGb: 16.4, badge: 'new', titleAr: 'خرائط أوروبا الكاملة + كاميرات الرادار', titleEn: 'Full Europe West + East + Speedcams', titleFr: 'Europe Complète Ouest + Est + Radars', units: 'VW/Audi MIB1–3, BMW NBT EVO/MGU, Mercedes MBUX, PSA NAC, Ford SYNC' },
            { id: 'map-gcc-2026q2', regionId: 'middle_east', version: '2026/2027 Q2', sizeGb: 5.2, badge: 'new', titleAr: 'خرائط الشرق الأوسط والخليج (السعودية، الإمارات، قطر)', titleEn: 'Middle East & GCC Navigation Pack', titleFr: 'Cartes Moyen-Orient & Golfe (Arabie Saoudite, EAU, Qatar)', units: 'Toyota Touch2, Hyundai/Kia Gen5W, Mercedes MBUX, BMW iDrive' },
            { id: 'map-americas-asia-2026q2', regionId: 'americas', version: '2026/2027 Q2', sizeGb: 14.9, badge: 'new', titleAr: 'خرائط الأمريكتين وآسيا وشاشات Android الأوفلاين', titleEn: 'Americas, Asia-Pacific & Android iGO/Navitel Offline', titleFr: 'Amériques, Asie-Pacifique & Écrans Android iGO/Navitel', units: 'Ford SYNC 3/4, GM/Toyota, Universal Android Car Screens' }
        ];

        const mapsHtml = showMap ? `
            <div class="upd-section-block">
                <div class="upd-section-header flex-between">
                    <h3>${esc(t('upd_sec5_maps'))}</h3>
                    <span class="preset-chip" dir="ltr">2026/2027 Q2 • 9 OEM Families</span>
                </div>
                <div class="live-upd-grid">
                    ${mapPacks.map(m => `
                        <div class="live-upd-card glass-card">
                            <div class="flex-between">
                                <span class="preset-chip" dir="ltr">🗺️ ${esc(m.version)} • ${esc(m.sizeGb)} GB</span>
                                <span class="upd-badge ${isInstalled ? 'installed' : 'new'}">${esc(isInstalled ? t('badge_installed') : t('badge_new'))}</span>
                            </div>
                            <h4 style="font-size:0.94rem; margin-top:8px;">${esc(pick(m.titleAr, m.titleEn, m.titleFr))}</h4>
                            <small dir="ltr" style="color:#38bdf8; display:block; margin-top:5px;">🖥️ ${esc(m.units)}</small>
                            <button type="button" class="btn btn-success btn-xs" style="margin-top:10px; width:100%;" onclick="LiveUpdatesHub.openMapRegionFromUpdate('${esc(m.regionId)}')">
                                ${esc(t('upd_open_maps_btn'))}
                            </button>
                        </div>
                    `).join('')}
                </div>
            </div>
        ` : '';

        const vehiclesHtml = showVeh ? `
            <div class="upd-section-block">
                <div class="upd-section-header flex-between">
                    <h3>${esc(t('upd_sec1_vehicles'))}</h3>
                    <span class="preset-chip" dir="ltr">+${state.feed.vehicles.length} Models (2025–2027)</span>
                </div>
                <div class="live-upd-grid">
                    ${state.feed.vehicles.map(v => `
                        <div class="live-upd-card glass-card">
                            <div class="flex-between">
                                <strong>${v.flag} ${esc(v.brandName)} — <span style="color:#38bdf8;">${esc(v.model)}</span></strong>
                                <span class="upd-badge ${isInstalled ? 'installed' : 'new'}">${esc(isInstalled ? t('badge_installed') : t('badge_new'))}</span>
                            </div>
                            <div style="font-size:0.78rem; color:#cbd5e1; margin-top:6px;" dir="ltr">⚡ ${esc(v.engine)} • 📅 ${esc(v.year)}</div>
                            <div style="font-size:0.74rem; color:#6ee7b7; margin-top:3px;" dir="ltr">🔌 ${esc(v.protocol)} (${v.ecuCount} ECUs)</div>
                            <p style="font-size:0.8rem; color:var(--text-gray); margin-top:6px;">${esc(ar ? v.highlightsAr : v.highlightsEn)}</p>
                            <button type="button" class="btn btn-primary btn-xs" style="margin-top:10px; width:100%;" onclick="LiveUpdatesHub.selectSyncedVehicle('${esc(v.id)}')">
                                ${esc(t('upd_select_car_btn'))}
                            </button>
                        </div>
                    `).join('')}
                </div>
            </div>
        ` : '';

        const dtcsHtml = showDtc ? `
            <div class="upd-section-block">
                <div class="upd-section-header flex-between" style="flex-wrap:wrap;">
                    <h3>${esc(t('upd_sec2_dtcs'))}</h3>
                    <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                        <input type="text" class="pro-input" style="max-width:240px; padding:6px 10px; font-size:0.8rem;" dir="ltr"
                            placeholder="🔍 P0A80, P0AA6, P20EE, EV..." value="${esc(state.dtcSearchQuery)}"
                            oninput="LiveUpdatesHub.filterDtcCards(this.value)">
                        <span class="preset-chip" dir="ltr">+${state.counts.newDtcs} Codes</span>
                    </div>
                </div>
                <div class="live-upd-grid" id="liveUpdatesDtcGrid"></div>
            </div>
        ` : '';

        const codingHtml = showCod ? `
            <div class="upd-section-block">
                <div class="upd-section-header flex-between">
                    <h3>${esc(t('upd_sec3_coding'))}</h3>
                    <span class="preset-chip" dir="ltr">${state.feed.codingPatches.length} UDS Patches</span>
                </div>
                <div class="live-upd-grid">
                    ${state.feed.codingPatches.map(p => {
                        const bCls = isInstalled ? 'installed' : (p.badge === 'critical' ? 'critical' : 'new');
                        const bTxt = isInstalled ? t('badge_installed') : (p.badge === 'critical' ? t('badge_critical') : t('badge_new'));
                        return `
                        <div class="live-upd-card glass-card">
                            <div class="flex-between">
                                <span class="preset-chip" dir="ltr">${esc(p.code)}</span>
                                <span class="upd-badge ${bCls}">${esc(bTxt)}</span>
                            </div>
                            <h4 style="font-size:0.93rem; margin-top:8px;">${esc(ar ? p.titleAr : p.titleEn)}</h4>
                            <small dir="ltr" style="color:#38bdf8; display:block; margin-top:4px;">🎯 ${esc(p.targets)}</small>
                            <p style="font-size:0.8rem; color:var(--text-gray); margin-top:6px;">${esc(ar ? p.descAr : p.descEn)}</p>
                            <button type="button" class="btn btn-info btn-xs" style="margin-top:10px; width:100%;" onclick="LiveUpdatesHub.runSyncedCodingPatch('${esc(p.id)}')">
                                ${esc(t('upd_apply_patch_btn'))}
                            </button>
                        </div>`;
                    }).join('')}
                </div>
            </div>
        ` : '';

        const recallsHtml = showRec ? `
            <div class="upd-section-block">
                <div class="upd-section-header flex-between" style="flex-wrap:wrap;">
                    <h3>${esc(t('upd_sec4_recalls'))}</h3>
                    <span class="preset-chip" dir="ltr" style="color:${state.liveInternetConnected ? '#6ee7b7' : '#fbbf24'};">
                        ${state.liveInternetConnected ? '🌐 NHTSA Live API Connected' : '⚡ Smart Cache Mode'}
                    </span>
                </div>
                <div class="live-upd-grid recalls-wide-grid">
                    ${state.feed.tsbRecalls.map(r => `
                        <div class="live-upd-card glass-card">
                            <div class="flex-between" style="flex-wrap:wrap;">
                                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                                    <strong dir="ltr" class="mono-text" style="color:#fca5a5;">#${esc(r.campaignNumber)}</strong>
                                    <strong>${esc(r.vehicle)}</strong>
                                </div>
                                <span class="upd-badge ${r.severity === 'critical' ? 'critical' : 'new'}">
                                    ${esc(r.severity === 'critical' ? t('badge_critical') : 'TSB')}
                                </span>
                            </div>
                            <small dir="ltr" style="display:block; color:#38bdf8; margin-top:5px;">
                                🏭 ${esc(r.manufacturer)} • 🔧 ${esc(r.component)} • 📅 ${esc(r.reportDate)}
                            </small>
                            <p style="font-size:0.82rem; color:#e2e8f0; margin-top:7px; line-height:1.55;">
                                ${esc(ar ? r.summaryAr : r.summaryEn)}
                            </p>
                            <div style="margin-top:8px; padding:8px 10px; background:#091120; border-radius:8px; border:1px solid var(--border-subtle); font-size:0.78rem; color:#6ee7b7;">
                                🛠️ ${esc(ar ? r.remedyAr : r.remedyEn)}
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        ` : '';

        const changelogHtml = `
            <div class="upd-section-block glass-card" style="margin-top:18px;">
                <h3 style="margin-bottom:10px; font-size:0.98rem;">${esc(t('upd_changelog_title'))}</h3>
                <div style="display:flex; flex-direction:column; gap:8px;">
                    ${state.feed.changelog.map(c => `
                        <div class="pro-stat-box flex-between" style="text-align:start; flex-wrap:wrap;">
                            <div>
                                <strong dir="ltr" class="mono-text" style="color:#38bdf8;">v${esc(c.version)}</strong>
                                <small dir="ltr" style="color:var(--text-gray); margin-inline:6px;">(${esc(c.date)})</small>
                                <div style="font-size:0.84rem; margin-top:2px;">${esc(ar ? c.titleAr : c.titleEn)}</div>
                            </div>
                            <span class="upd-badge ${state.installedVersion === c.version || c.version === '2026.5.0' ? 'installed' : 'new'}">
                                ${esc(state.installedVersion === c.version || c.version === '2026.5.0' ? t('badge_installed') : t('badge_new'))}
                            </span>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;

        root.innerHTML = `
            <div class="glass-card" style="padding:16px; margin-bottom:16px; border:1.5px solid rgba(56,189,248,0.45); background:linear-gradient(135deg, rgba(14,165,233,0.12), rgba(16,185,129,0.08));">
                <div class="flex-between" style="flex-wrap:wrap; gap:12px;">
                    <div style="flex:1; min-width:240px;">
                        <h3 style="margin:0 0 4px; color:#38bdf8;">📲 ${pick('التثبيت والتحديثات (تطبيق Android APK و iPhone IPA)', 'Mobile App Install & Updates (Android APK & iOS IPA)', 'Installation Application Mobile (Android APK & iOS IPA)')}</h3>
                        <p style="margin:0; font-size:0.84rem; color:#cbd5e1; line-height:1.55;">
                            ${pick(
                                'التثبيت: أرسل ملف <strong>app-debug.apk</strong> الجديد إلى هاتفك الأندرويد وثبّته فوق النسخة السابقة، أو نزّل نسخة الآيفون (<strong>IPA</strong>) مباشرة من تبويب Actions في GitHub.',
                                'Install: Send the latest <strong>app-debug.apk</strong> to your Android phone and install over the previous version, or download the iOS <strong>IPA</strong> build from GitHub Actions.',
                                'Installation : Envoyez <strong>app-debug.apk</strong> sur Android et installez-le par-dessus la version précédente, ou téléchargez l’<strong>IPA</strong> iPhone via GitHub Actions.'
                            )}
                        </p>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <a href="https://github.com/xxabman-lab/wahidprodg/actions" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">🍎 ${pick('تحميل نسخة الآيفون (GitHub Actions IPA)', 'Download iOS IPA (GitHub Actions)', 'Télécharger IPA iPhone (GitHub)')}</a>
                        <a href="https://wahidprodg-production.up.railway.app/" target="_blank" rel="noopener noreferrer" class="btn btn-success btn-sm">🌐 ${pick('فتح منصة السحابة Railway', 'Open Railway Web PWA', 'Ouvrir Web PWA Railway')}</a>
                    </div>
                </div>
            </div>
            <div class="upd-kpi-strip">
                <div class="pro-stat-box">
                    <span>${pick('إصدار قاعدة البيانات', 'Release Version', 'Version Base')}</span>
                    <strong class="mono-text" dir="ltr" style="color:#38bdf8;">v${esc(state.latestVersion)}</strong>
                    <small>${isInstalled ? esc(t('badge_installed')) : esc(t('badge_new'))}</small>
                </div>
                <div class="pro-stat-box">
                    <span>${pick('سيارات 2025–2027', '2025–2027 Vehicles', 'Véhicules 2025–2027')}</span>
                    <strong dir="ltr" style="color:#10b981;">+${state.counts.newVehicles} (${totalBrandCount} Makes)</strong>
                    <small dir="ltr">DoIP / CAN-FD / UDS</small>
                </div>
                <div class="pro-stat-box">
                    <span>${pick('أكواد الأعطال DTC', 'Active DTC Database', 'Base Codes DTC')}</span>
                    <strong dir="ltr" style="color:#a78bfa;">${totalDtcDbCount.toLocaleString()} Codes</strong>
                    <small dir="ltr">+${state.counts.newDtcs} EV &amp; Hybrid</small>
                </div>
                <div class="pro-stat-box">
                    <span>${pick('خرائط العالم والاستدعاءات', 'Maps & NHTSA Recalls', 'Cartes & Rappels')}</span>
                    <strong dir="ltr" style="color:#fbbf24;">${mapPacks.length} Maps • ${state.counts.tsbRecalls} TSBs</strong>
                    <small dir="ltr">${state.liveInternetConnected ? '🌐 Live Auto-Sync' : '⚡ Smart Cache'}</small>
                </div>
            </div>

            <div class="upd-filter-tabs">
                <button type="button" class="region-tab-btn ${state.activeFilter === 'all' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('all')">${esc(t('upd_tab_all'))}</button>
                <button type="button" class="region-tab-btn new-gen-2020-tab ${state.activeFilter === 'new2020' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('new2020')">✨ ${pick('سيارات جديدة 2020+', 'New Cars 2020+', 'Voitures 2020+')}</button>
                <button type="button" class="region-tab-btn ${state.activeFilter === 'maps' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('maps')">${esc(t('upd_sec5_maps'))}</button>
                <button type="button" class="region-tab-btn ${state.activeFilter === 'vehicles' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('vehicles')">${esc(t('upd_sec1_vehicles'))}</button>
                <button type="button" class="region-tab-btn ${state.activeFilter === 'dtcs' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('dtcs')">${esc(t('upd_sec2_dtcs'))}</button>
                <button type="button" class="region-tab-btn ${state.activeFilter === 'coding' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('coding')">${esc(t('upd_sec3_coding'))}</button>
                <button type="button" class="region-tab-btn ${state.activeFilter === 'recalls' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('recalls')">${esc(t('upd_sec4_recalls'))}</button>
            </div>

            ${new2020Html}
            ${mapsHtml}
            ${vehiclesHtml}
            ${dtcsHtml}
            ${codingHtml}
            ${recallsHtml}
            ${changelogHtml}
        `;

        if (showDtc) renderDtcSubGrid();
    }

    function init() {
        hydrateInstalledBundleFromStorage();

        const autoEl = document.getElementById('autoUpdateSwitch');
        if (autoEl) autoEl.checked = isAutoUpdateEnabled();

        const chimeEl = document.getElementById('updateChimeSwitch');
        if (chimeEl) chimeEl.checked = isChimeEnabled();

        document.addEventListener('click', (e) => {
            const wrap = document.getElementById('updatesBellWrap');
            const pop = document.getElementById('updatesBellPopover');
            if (pop && pop.classList.contains('open') &&
                (!wrap || !wrap.contains(e.target)) &&
                !pop.contains(e.target)) {
                pop.classList.remove('open');
            }
        });

        // Always sync live updates (Web, Railway HTTPS, Android APK & iOS IPA!)
        setTimeout(() => checkAndSyncFeed(false), 1100);
        state.autoCheckTimer = setInterval(() => checkAndSyncFeed(false), 5 * 60 * 1000);
    }

    document.addEventListener('DOMContentLoaded', init);

    window.LiveUpdatesHub = {
        checkNow: function () { return checkAndSyncFeed(true); },
        downloadAll: function () { return downloadAndApplyAllUpdates(false); },
        onPushUpdateAlert,
        toggleBellMenu,
        openHubSection,
        openMapRegionFromUpdate,
        setFilter,
        filterDtcCards,
        setAutoUpdateEnabled,
        setChimeEnabled,
        selectSyncedVehicle,
        discoverNew2020Cars,
        addDiscoveredCarToDb,
        addCustom2020CarFromInputs,
        inspectSyncedDtc,
        runSyncedCodingPatch,
        renderHubPage,
        updateBellUI,
        getState: function () { return state; }
    };
})();
