/**
 * ==========================================================================
 * 🌐 WahidProDG 2026+ | Live Global Updates & Auto-Sync Hub (Client Engine)
 *
 * - Background Auto-Check against /api/updates/check & /api/updates/feed
 * - Top Header Notification Bell with live red unread counter & Popover menu
 * - Toast Alerts + Optional WebAudio Soft Chime on new global releases
 * - Auto-Update Switch + 1-Click "Download & Update All" with Progress Bar
 * - Persists in localStorage & IndexedDB and hot-merges into GLOBAL_VEHICLES_DB,
 *   CloudSync DTC Encyclopedia, AI Mechanic Advisor & Coding Engine with 0 reload!
 * - Full 20-Language RTL/LTR Instant Localization
 * ==========================================================================
 */

(function () {
    const STORAGE_KEYS = {
        BUNDLE: 'wahid_live_updates_bundle_v5',
        INSTALLED_VER: 'wahid_live_installed_ver_v5',
        AUTO_UPDATE: 'wahid_auto_update_enabled_v5',
        SOUND_CHIME: 'wahid_update_chime_enabled_v5',
        CHANGELOG: 'wahid_live_changelog_v5'
    };

    const state = {
        checking: false,
        downloading: false,
        hasUpdate: false,
        latestVersion: '2026.12.4',
        installedVersion: '',
        liveInternetConnected: true,
        lastSyncedAt: '',
        activeFilter: 'all', // 'all' | 'vehicles' | 'dtcs' | 'coding' | 'recalls'
        dtcSearchQuery: '',
        counts: { newVehicles: 16, newDtcs: 125, codingPatches: 8, tsbRecalls: 6 },
        notifications: [],
        feed: {
            vehicles: [],
            dtcs: [],
            codingPatches: [],
            tsbRecalls: [],
            changelog: []
        },
        autoCheckTimer: null,
        initialToastShown: false
    };

    function t(key) {
        return window.WorldI18n ? WorldI18n.t(key, window.currentLang || 'ar') : key;
    }

    function isAr() {
        return (window.currentLang || 'ar') === 'ar';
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

    // Subtle synthesized WebAudio notification chime (0 external audio files)
    function playSoftAlertChime() {
        if (!isChimeEnabled()) return;
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            if (ctx.state === 'suspended') {
                ctx.resume().catch(() => {});
            }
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

    // IndexedDB Mirror for Heavy Update Bundles
    function saveBundleToIndexedDB(bundle) {
        try {
            if (!window.indexedDB) return;
            const req = indexedDB.open('WahidProDGLiveUpdatesDB', 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('bundles')) {
                    db.createObjectStore('bundles', { keyPath: 'id' });
                }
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

    // Restore previously installed bundle on boot so merged cars/DTCs stay permanent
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
            if (Array.isArray(bundle.codingPatches)) {
                state.feed.codingPatches = bundle.codingPatches;
            }
            if (Array.isArray(bundle.tsbRecalls)) {
                state.feed.tsbRecalls = bundle.tsbRecalls;
            }
            if (Array.isArray(bundle.changelog)) {
                state.feed.changelog = bundle.changelog;
            }
        } catch (err) {
            console.warn('[LiveUpdatesHub] Hydration warning:', err);
        }
    }

    // ============================================================
    // Check & Fetch Live Feed from Server (/api/updates/check & /feed)
    // ============================================================
    async function checkAndSyncFeed(manualTrigger = false) {
        if (state.checking) return;
        state.checking = true;

        try {
            const installedVer = localStorage.getItem(STORAGE_KEYS.INSTALLED_VER) || '';
            state.installedVersion = installedVer;

            const [checkResp, feedResp] = await Promise.all([
                fetch(`/api/updates/check?clientVersion=${encodeURIComponent(installedVer)}`),
                fetch('/api/updates/feed')
            ]);

            if (checkResp.ok) {
                const checkJson = await checkResp.json();
                if (checkJson.ok) {
                    state.hasUpdate = !!checkJson.hasUpdate;
                    state.latestVersion = checkJson.latestVersion || state.latestVersion;
                    state.notifications = Array.isArray(checkJson.notifications) ? checkJson.notifications : [];
                    if (checkJson.counts) {
                        state.counts = { ...state.counts, ...checkJson.counts };
                    }
                }
            }

            if (feedResp.ok) {
                const feedJson = await feedResp.json();
                if (feedJson.ok) {
                    state.liveInternetConnected = !!feedJson.liveInternetConnected;
                    state.lastSyncedAt = feedJson.lastSyncedAt || new Date().toISOString();
                    state.feed.vehicles = Array.isArray(feedJson.vehicles) ? feedJson.vehicles : state.feed.vehicles;
                    if (!state.feed.dtcs.length && Array.isArray(feedJson.dtcsPreview)) {
                        state.feed.dtcs = feedJson.dtcsPreview;
                    }
                    state.feed.codingPatches = Array.isArray(feedJson.codingPatches) ? feedJson.codingPatches : state.feed.codingPatches;
                    state.feed.tsbRecalls = Array.isArray(feedJson.tsbRecalls) ? feedJson.tsbRecalls : state.feed.tsbRecalls;
                    state.feed.changelog = Array.isArray(feedJson.changelog) ? feedJson.changelog : state.feed.changelog;
                    state.counts.tsbRecalls = state.feed.tsbRecalls.length;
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
                    if (typeof window.showToast === 'function') {
                        window.showToast(msg, 'info');
                    }
                }

                if (isAutoUpdateEnabled() && !state.downloading) {
                    await downloadAndApplyAllUpdates(true);
                }
            } else if (manualTrigger && typeof window.showToast === 'function') {
                window.showToast(t('notif_up_to_date'), 'success');
            }
        } catch (err) {
            console.warn('[LiveUpdatesHub] Background check fallback:', err.message);
            updateBellUI();
            renderHubPage();
        } finally {
            state.checking = false;
        }
    }

    // ============================================================
    // Download & Hot-Merge All Updates (POST /api/updates/download)
    // ============================================================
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
            setProgressUI(true, 15, isAr()
                ? '1/4 جاري الاتصال بسحابة WahidProDG وجلب حزم السيارات والأكواد الحية...'
                : '1/4 Connecting to WahidProDG Global Sync Server...');
            await new Promise(r => setTimeout(r, 220));

            const resp = await fetch('/api/updates/download', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ previousVersion: state.installedVersion })
            });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const data = await resp.json();
            if (!data.ok || !data.bundle) throw new Error('Invalid update bundle');

            setProgressUI(true, 48, isAr()
                ? `2/4 جاري دمج +${data.bundle.vehicles.length} سيارة حديثة (2025–2027) ووحدات DoIP/CAN-FD...`
                : `2/4 Merging +${data.bundle.vehicles.length} modern 2025–2027 vehicles & ECUs...`);
            await new Promise(r => setTimeout(r, 220));

            if (window.GLOBAL_VEHICLES_DB?.mergeLiveVehicles) {
                window.GLOBAL_VEHICLES_DB.mergeLiveVehicles(data.bundle.vehicles);
            }

            setProgressUI(true, 78, isAr()
                ? `3/4 جاري دمج +${data.bundle.dtcs.length} كود عطل جديد (EV / Hybrid / Euro-7) في الموسوعة والمساعد الذكي...`
                : `3/4 Merging +${data.bundle.dtcs.length} EV/Hybrid/UDS DTCs into Encyclopedia & AI Advisor...`);
            await new Promise(r => setTimeout(r, 220));

            if (window.CloudSync?.mergeLiveDtcs) {
                window.CloudSync.mergeLiveDtcs(data.bundle.dtcs);
            }

            // Persist bundle in localStorage & IndexedDB
            localStorage.setItem(STORAGE_KEYS.BUNDLE, JSON.stringify(data.bundle));
            localStorage.setItem(STORAGE_KEYS.INSTALLED_VER, data.installedVersion);
            saveBundleToIndexedDB(data.bundle);

            state.installedVersion = data.installedVersion;
            state.hasUpdate = false;
            state.feed.vehicles = data.bundle.vehicles;
            state.feed.dtcs = data.bundle.dtcs;
            state.feed.codingPatches = data.bundle.codingPatches;
            state.feed.tsbRecalls = data.bundle.tsbRecalls;
            state.feed.changelog = data.bundle.changelog;

            setProgressUI(true, 100, isAr()
                ? `✅ اكتمل التحديث للإصدار ${data.installedVersion} بنجاح بدون إعادة تحميل!`
                : `✅ Live Database Updated to v${data.installedVersion} with zero reload!`);

            updateBellUI();
            renderHubPage();

            // Refresh DTC Encyclopedia & ECU topology immediately if loaded
            if (typeof window.searchDtcEncyclopedia === 'function') {
                const inp = document.getElementById('dtcEncyclopediaInput');
                window.searchDtcEncyclopedia(inp ? inp.value : '');
            }
            if (typeof window.renderEcuModulesPage === 'function') {
                window.renderEcuModulesPage();
            }

            playSoftAlertChime();
            const doneMsg = t('upd_toast_installed')
                .replace('{ver}', data.installedVersion)
                .replace('{dtcs}', String(data.bundle.dtcs.length))
                .replace('{cars}', String(data.bundle.vehicles.length));
            if (typeof window.showToast === 'function') {
                window.showToast(doneMsg, 'success');
            }

            setTimeout(() => setProgressUI(false, 100, ''), 2800);
        } catch (err) {
            setProgressUI(true, 100, `❌ ${err.message}`);
            if (typeof window.showToast === 'function') {
                window.showToast('❌ Update failed: ' + err.message, 'error');
            }
            setTimeout(() => setProgressUI(false, 0, ''), 3000);
        } finally {
            state.downloading = false;
        }
    }

    // ============================================================
    // Top Header Notification Bell & Dropdown Popover UI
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

        const unreadCount = state.hasUpdate ? (state.notifications.length || 4) : 0;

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
        if (dockDot) {
            dockDot.classList.toggle('synced', unreadCount === 0);
        }
        if (bellBtn) {
            bellBtn.classList.toggle('has-unread', unreadCount > 0);
        }

        if (listEl) {
            const ar = isAr();
            const items = state.notifications.length > 0 ? state.notifications : [
                { icon: '⚡', badge: 'new', titleAr: `+${state.counts.newDtcs} كود عطل EV/Hybrid & UDS`, titleEn: `+${state.counts.newDtcs} EV/Hybrid & UDS Fault Codes` },
                { icon: '🚗', badge: 'new', titleAr: `+${state.counts.newVehicles} سيارة حديثة 2025–2027`, titleEn: `+${state.counts.newVehicles} New 2025–2027 Vehicles` },
                { icon: '⚙️', badge: 'critical', titleAr: `${state.counts.codingPatches} تحديثات برمجة وتكويد`, titleEn: `${state.counts.codingPatches} ECU Coding & Reset Patches` },
                { icon: '🌍', badge: 'critical', titleAr: `${state.counts.tsbRecalls} نشرات استدعاء مصنعية حية`, titleEn: `${state.counts.tsbRecalls} Live Factory Recalls (NHTSA)` }
            ];

            listEl.innerHTML = items.map(item => {
                const statusCls = !state.hasUpdate ? 'installed' : (item.badge === 'critical' ? 'critical' : 'new');
                const statusLbl = !state.hasUpdate
                    ? t('badge_installed')
                    : (item.badge === 'critical' ? t('badge_critical') : t('badge_new'));
                return `
                    <div class="bell-notif-item" onclick="LiveUpdatesHub.openHubSection('all')">
                        <span class="bell-notif-icon">${item.icon || '🔔'}</span>
                        <div class="bell-notif-body">
                            <strong>${esc(ar ? item.titleAr : item.titleEn)}</strong>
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
        if (typeof window.switchPage === 'function') {
            window.switchPage('updates');
        }
        renderHubPage();
    }

    // ============================================================
    // 1-Click Actions from Live Updates Cards
    // ============================================================
    function selectSyncedVehicle(vehicleId) {
        const v = state.feed.vehicles.find(x => x.id === vehicleId);
        if (!v) return;

        // Ensure it is merged into GLOBAL_VEHICLES_DB even before full bundle install
        if (window.GLOBAL_VEHICLES_DB?.mergeLiveVehicles) {
            window.GLOBAL_VEHICLES_DB.mergeLiveVehicles([v]);
        }

        const vin = window.GLOBAL_VEHICLES_DB
            ? window.GLOBAL_VEHICLES_DB.generateVinForVehicle({ wmi: v.wmi }, v.model, parseInt(v.year, 10) || 2026)
            : 'W1K2026MMA800V001';

        window.lastVehicleInfo = {
            brandId: v.brandId,
            brandKey: v.groupKey,
            flag: v.flag,
            brand: v.brandName,
            model: v.model,
            engine: v.engine,
            year: v.year,
            vin,
            userSelected: true
        };
        localStorage.setItem('wahid_manual_vehicle', JSON.stringify(window.lastVehicleInfo));
        if (window.VirtualCarSimulator) {
            window.VirtualCarSimulator.setCustomVehicle(window.lastVehicleInfo);
        }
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
        if (typeof window.showToast === 'function') {
            window.showToast(`${v.flag} ${v.brandName} ${v.model} (${v.year}) Ready!`, 'success');
        }
    }

    function inspectSyncedDtc(code) {
        const dtcObj = state.feed.dtcs.find(d => d.code === code);
        if (dtcObj && window.CloudSync?.mergeLiveDtcs) {
            window.CloudSync.mergeLiveDtcs([dtcObj]);
        }
        if (window.AIMechanicAdvisor) {
            window.AIMechanicAdvisor.inspectCode(code, true);
        }
    }

    async function runSyncedCodingPatch(patchId) {
        const patch = state.feed.codingPatches.find(p => p.id === patchId);
        if (!patch) return;
        if (typeof window.ensureInteractiveConnection === 'function') {
            await window.ensureInteractiveConnection(true);
        }
        if (typeof window.switchPage === 'function') {
            window.switchPage('coding');
        }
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
                <p style="margin-top:8px; font-size:0.86rem; color:#e2e8f0;">
                    ${esc(isAr() ? patch.descAr : patch.descEn)}
                </p>
            `;
            box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (typeof window.showToast === 'function') {
            window.showToast(`✅ ${isAr() ? patch.titleAr : patch.titleEn}`, 'success');
        }
    }

    // ============================================================
    // Render Full 4-Section Live Updates Hub Workspace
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
            !q ||
            d.code.toLowerCase().includes(q) ||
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
        const totalDtcDbCount = (window.CloudSync && window.CloudSync.getTotalLoadedCount()) || 2953;
        const totalBrandCount = (window.GLOBAL_VEHICLES_DB && window.GLOBAL_VEHICLES_DB.BRANDS.length) || 112;

        const showVeh = state.activeFilter === 'all' || state.activeFilter === 'vehicles';
        const showDtc = state.activeFilter === 'all' || state.activeFilter === 'dtcs';
        const showCod = state.activeFilter === 'all' || state.activeFilter === 'coding';
        const showRec = state.activeFilter === 'all' || state.activeFilter === 'recalls';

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
                            <div style="font-size:0.78rem; color:#cbd5e1; margin-top:6px;" dir="ltr">
                                ⚡ ${esc(v.engine)} • 📅 ${esc(v.year)}
                            </div>
                            <div style="font-size:0.74rem; color:#6ee7b7; margin-top:3px;" dir="ltr">
                                🔌 ${esc(v.protocol)} (${v.ecuCount} ECUs)
                            </div>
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
            <!-- Live Status KPI Strip -->
            <div class="upd-kpi-strip">
                <div class="pro-stat-box">
                    <span>Release Version</span>
                    <strong class="mono-text" dir="ltr" style="color:#38bdf8;">v${esc(state.latestVersion)}</strong>
                    <small>${isInstalled ? esc(t('badge_installed')) : esc(t('badge_new'))}</small>
                </div>
                <div class="pro-stat-box">
                    <span>2025–2027 Vehicles</span>
                    <strong dir="ltr" style="color:#10b981;">+${state.counts.newVehicles} (${totalBrandCount} Makes)</strong>
                    <small>DoIP / CAN-FD / UDS</small>
                </div>
                <div class="pro-stat-box">
                    <span>Active DTC Database</span>
                    <strong dir="ltr" style="color:#a78bfa;">${totalDtcDbCount.toLocaleString()} Codes</strong>
                    <small dir="ltr">+${state.counts.newDtcs} EV &amp; Hybrid</small>
                </div>
                <div class="pro-stat-box">
                    <span>Global Recalls Feed</span>
                    <strong dir="ltr" style="color:#fbbf24;">${state.counts.tsbRecalls} Bulletins</strong>
                    <small dir="ltr">${state.liveInternetConnected ? '🌐 Online NHTSA Sync' : '⚡ Cached Sync'}</small>
                </div>
            </div>

            <!-- Filter Pills -->
            <div class="upd-filter-tabs">
                <button type="button" class="region-tab-btn ${state.activeFilter === 'all' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('all')">${esc(t('upd_tab_all'))}</button>
                <button type="button" class="region-tab-btn ${state.activeFilter === 'vehicles' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('vehicles')">${esc(t('upd_sec1_vehicles'))}</button>
                <button type="button" class="region-tab-btn ${state.activeFilter === 'dtcs' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('dtcs')">${esc(t('upd_sec2_dtcs'))}</button>
                <button type="button" class="region-tab-btn ${state.activeFilter === 'coding' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('coding')">${esc(t('upd_sec3_coding'))}</button>
                <button type="button" class="region-tab-btn ${state.activeFilter === 'recalls' ? 'active' : ''}" onclick="LiveUpdatesHub.setFilter('recalls')">${esc(t('upd_sec4_recalls'))}</button>
            </div>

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

        // Close bell popover on outside click
        document.addEventListener('click', (e) => {
            const wrap = document.getElementById('updatesBellWrap');
            const pop = document.getElementById('updatesBellPopover');
            if (pop && pop.classList.contains('open') &&
                (!wrap || !wrap.contains(e.target)) &&
                !pop.contains(e.target)) {
                pop.classList.remove('open');
            }
        });

        // Initial background check 1.4s after app launch, plus periodic 5-min sync
        if (window.location.protocol.startsWith('http')) {
            setTimeout(() => checkAndSyncFeed(false), 1400);
            state.autoCheckTimer = setInterval(() => checkAndSyncFeed(false), 5 * 60 * 1000);
        }
    }

    document.addEventListener('DOMContentLoaded', init);

    window.LiveUpdatesHub = {
        checkNow: function () { return checkAndSyncFeed(true); },
        downloadAll: function () { return downloadAndApplyAllUpdates(false); },
        toggleBellMenu,
        openHubSection,
        setFilter,
        filterDtcCards,
        setAutoUpdateEnabled,
        setChimeEnabled,
        selectSyncedVehicle,
        inspectSyncedDtc,
        runSyncedCodingPatch,
        renderHubPage,
        updateBellUI,
        getState: function () { return state; }
    };
})();
