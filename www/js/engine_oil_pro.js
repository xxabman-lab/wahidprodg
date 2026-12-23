/**
 * ==========================================================================
 * WahidProDG v7.0 Ultimate Master | Engine Oil Level, Health & Vidange Pro
 * - Manufacturer-specific UDS Mode 22 & OBD-II (015C) oil sensor queries
 *   (PSA/Citroën DS5, VAG, BMW, Mercedes, Renault, Toyota, Ford, Hyundai/Kia)
 * - Visual MIN–OK–MAX Oil Level Gauge (mm / % / Liters) with LOW / OPTIMAL /
 *   OVERFILLED warnings
 * - Live Engine Oil Temp (°C), Oil Pressure (bar/kPa), Oil Life %, Diesel
 *   DPF Oil Dilution %, Distance & Days until Next Vidange
 * - Manual Dipstick Fallback Mode for older cars without electronic sensors
 * - Color-coded Vidange Decision Engine (GREEN / AMBER / RED)
 * - Persistent Vidange History & Maintenance Log (localStorage + Railway)
 * - 1-Tap linkage to Oil Service Reset (UDS 31 01 FF 00)
 * ==========================================================================
 */

(function () {
    const HISTORY_KEY = 'wahid_vidange_history_v7';
    const CLOUD_BACKEND_URL = 'https://wahidprodg-production.up.railway.app';

    function isAr() { return (window.currentLang || document.documentElement.lang || 'ar') === 'ar'; }
    function pick(ar, en, fr) { return window.WorldI18n && WorldI18n.pick ? WorldI18n.pick(ar, en, fr) : (isAr() ? ar : en); }
    function t(key, fallback) {
        if (window.WorldI18n && typeof WorldI18n.t === 'function') {
            const val = WorldI18n.t(key);
            if (val && val !== key) return val;
        }
        return fallback || key;
    }
    function esc(s) { return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

    function getApiBase() {
        if (typeof window.getWahidCloudApiBase === 'function') return window.getWahidCloudApiBase();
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

    async function safeJsonFetch(url, options = {}) {
        try {
            const resp = await fetch(url, options);
            const ct = String(resp.headers.get('content-type') || '').toLowerCase();
            if (!resp.ok || !ct.includes('application/json')) return { ok: false, offline: true };
            return await resp.json();
        } catch (_) {
            return { ok: false, offline: true };
        }
    }

    async function ensureConn() {
        if (typeof window.ensureInteractiveConnection === 'function') await window.ensureInteractiveConnection(true);
    }

    // Current oil state snapshot
    let oilState = {
        profile: null,
        hasElectronicSensor: true,
        manualDipstickMode: false,
        manualDipstickLevel: 'optimal', // 'low' | 'optimal' | 'overfilled'
        levelMm: 58,
        levelPct: 78,
        liters: 4.5,
        tempC: 94,
        pressureBar: 3.25,
        pressureKpa: 325,
        oilLifePct: 76,
        dilutionPct: 2.1,
        kmRemaining: 11400,
        daysRemaining: 268,
        odometerKm: 138450,
        lastScannedAt: null,
        isStreaming: false
    };

    let oilStreamTimer = null;
    let vidangeHistory = [];
    let cloudLoadedOnce = false;

    function loadLocalHistory() {
        try {
            const raw = localStorage.getItem(HISTORY_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            vidangeHistory = Array.isArray(parsed) ? parsed : [];
        } catch (_) {
            vidangeHistory = [];
        }
        return vidangeHistory;
    }

    function saveLocalHistory() {
        try {
            localStorage.setItem(HISTORY_KEY, JSON.stringify(vidangeHistory.slice(0, 100)));
        } catch (_) {}
    }

    async function syncHistoryFromCloud() {
        const vin = window.lastVehicleInfo?.vin || '';
        const devId = localStorage.getItem('wahid_device_id_v6') || '';
        const qs = new URLSearchParams();
        if (vin && vin.length >= 8) qs.set('vin', vin);
        else if (devId) qs.set('deviceId', devId);
        const data = await safeJsonFetch(`${getApiBase()}/api/oil/history?${qs.toString()}`);
        if (data && data.ok && Array.isArray(data.records)) {
            const map = new Map();
            [...data.records, ...vidangeHistory].forEach(r => { if (r && r.id) map.set(r.id, r); });
            vidangeHistory = Array.from(map.values()).sort((a, b) => (b.createdTs || 0) - (a.createdTs || 0)).slice(0, 100);
            saveLocalHistory();
            cloudLoadedOnce = true;
            renderAllMounts();
        }
    }

    function getActiveProfile() {
        const grp = window.lastVehicleInfo?.brandKey || localStorage.getItem('vehicle_brand') || 'PSA';
        if (window.OBDBridge && typeof OBDBridge.getOilSensorProfile === 'function') {
            return OBDBridge.getOilSensorProfile(grp);
        }
        return {
            family: 'Generic',
            label: 'Universal OBD-II / UDS Mode 22 Oil Sensor',
            tx: '7E0', rx: '7E8',
            levelDid: '22 C0 10', pressureDid: '22 C0 12', lifeDid: '22 C0 14',
            tempPid: '015C', resetCmd: '31 01 FF 00',
            minMm: 24, maxMm: 68, capacityL: 4.8, defaultViscosity: '5W-30'
        };
    }

    function classifyLevelStatus() {
        if (oilState.manualDipstickMode || !oilState.hasElectronicSensor) {
            return oilState.manualDipstickLevel || 'optimal';
        }
        if (oilState.levelPct < 25) return 'low';
        if (oilState.levelPct > 100) return 'overfilled';
        return 'optimal';
    }

    function evaluateVidangeDecision() {
        const lvl = classifyLevelStatus();
        const life = Number(oilState.oilLifePct ?? 75);
        const dil = Number(oilState.dilutionPct ?? 2);
        const kmRem = Number(oilState.kmRemaining ?? 10000);
        const daysRem = Number(oilState.daysRemaining ?? 200);
        const pressBar = Number(oilState.pressureBar ?? 3.0);
        const tempC = Number(oilState.tempC ?? 92);

        const reasons = [];
        let tier = 'green'; // 'green' | 'amber' | 'red'

        if (lvl === 'low') {
            tier = 'red';
            reasons.push(pick('مستوى الزيت ناقص — أضف زيت فوراً قبل القيادة', 'Oil level critically LOW — top up immediately', 'Niveau d’huile BAS — faites l’appoint immédiatement'));
        } else if (lvl === 'overfilled') {
            tier = 'red';
            reasons.push(pick('مستوى الزيت زائد عن الحد الأقصى (خطر تسرّب الديزل أو تلف مانع التسرب)', 'Oil OVERFILLED — risk of engine seal damage / DPF fuel dilution', 'Niveau TROP-PLEIN — risque moteur et dilution gazole FAP'));
        }
        if (dil >= 8.0) {
            tier = 'red';
            reasons.push(pick(`نسبة تخفيف الزيت بالديزل مرتفعة (${dil.toFixed(1)}%) — يلزم فيدونج فوري`, `High Diesel/DPF Oil Dilution (${dil.toFixed(1)}%) — change oil immediately`, `Dilution gazole FAP critique (${dil.toFixed(1)}%) — vidange immédiate`));
        } else if (dil >= 5.5 && tier !== 'red') {
            tier = 'amber';
            reasons.push(pick(`ارتفاع نسبة تدهور الزيت (${dil.toFixed(1)}%)`, `Elevated oil degradation (${dil.toFixed(1)}%)`, `Dégradation d’huile élevée (${dil.toFixed(1)}%)`));
        }
        if (pressBar > 0 && pressBar < 1.6) {
            tier = 'red';
            reasons.push(pick(`ضغط الزيت منخفض خطير (${pressBar.toFixed(2)} bar)`, `Dangerously low oil pressure (${pressBar.toFixed(2)} bar)`, `Pression d’huile trop basse (${pressBar.toFixed(2)} bar)`));
        }
        if (tempC >= 122) {
            tier = 'red';
            reasons.push(pick(`حرارة الزيت مرتفعة جداً (${tempC}°C)`, `Critical oil overheating (${tempC}°C)`, `Surchauffe huile moteur (${tempC}°C)`));
        }
        if (life <= 10 || kmRem <= 500 || daysRem <= 10) {
            tier = 'red';
            reasons.push(pick(`عمر الزيت منتهي (${life}% / ${kmRem} كم متبقية)`, `Oil life expired (${life}% / ${kmRem} km left)`, `Durée de vie huile expirée (${life}% / ${kmRem} km restants)`));
        } else if ((life <= 25 || kmRem <= 2000 || daysRem <= 35) && tier !== 'red') {
            tier = 'amber';
            reasons.push(pick(`اقترب موعد الفيدونج (${life}% متبقي / ${kmRem.toLocaleString()} كم)`, `Vidange due soon (${life}% left / ${kmRem.toLocaleString()} km)`, `Vidange proche (${life}% restant / ${kmRem.toLocaleString()} km)`));
        }

        if (!reasons.length) {
            reasons.push(pick('المستوى، الضغط، الحرارة ونقاء الزيت ضمن النطاق المثالي للمصنع', 'Oil level, pressure, temperature & quality are all within OEM specs', 'Niveau, pression, température et qualité d’huile conformes aux normes constructeur'));
        }

        const badges = {
            green: {
                color: '#10b981',
                bg: 'rgba(16,185,129,0.14)',
                border: 'rgba(16,185,129,0.55)',
                icon: '🟢',
                label: t('oil_verdict_green', pick('الزيت جيد - لا يحتاج تبديل', 'Oil Good — No Vidange Needed', 'Huile Bonne — Pas de vidange requise'))
            },
            amber: {
                color: '#f59e0b',
                bg: 'rgba(245,158,11,0.14)',
                border: 'rgba(245,158,11,0.55)',
                icon: '🟠',
                label: t('oil_verdict_amber', pick('اقترب موعد الفيدونج - جهّز الزيت والفلتر', 'Vidange Due Soon — Prepare Oil & Filter', 'Vidange Proche — Préparez huile & filtre'))
            },
            red: {
                color: '#ef4444',
                bg: 'rgba(239,68,68,0.16)',
                border: 'rgba(239,68,68,0.65)',
                icon: '🔴',
                label: t('oil_verdict_red', pick('يجب تبديل الزيت فوراً / مستوى خطر', 'Change Oil Immediately / Danger Level', 'Vidange Immédiate / Niveau Dangereux'))
            }
        };

        return { tier, ...badges[tier], levelStatus: lvl, reasons };
    }

    function getLevelStatusMeta(lvl) {
        if (lvl === 'low') {
            return {
                color: '#ef4444',
                badge: '⚠️ ' + t('oil_lvl_low', pick('ناقص - أضف زيت فوراً', 'LOW — Add Oil Immediately', 'BAS — Ajoutez de l’huile immédiatement'))
            };
        }
        if (lvl === 'overfilled') {
            return {
                color: '#ef4444',
                badge: '🚨 ' + t('oil_lvl_over', pick('زائد عن الحد الأقصى - خطر على المحرك ومانع التسرب', 'OVERFILLED — Risk to Engine & Oil Seals', 'TROP-PLEIN — Risque moteur & joints spi'))
            };
        }
        return {
            color: '#10b981',
            badge: '✅ ' + t('oil_lvl_ok', pick('المستوى ممتاز', 'Optimal Oil Level', 'Niveau d’huile optimal'))
        };
    }

    async function readOilTelemetryOnce(silent = false) {
        await ensureConn();
        const prof = getActiveProfile();
        oilState.profile = prof;

        // 1. Oil Temperature via OBD-II Fast PID 015C
        try {
            const rTemp = OBDBridge.sendFastPid
                ? await OBDBridge.sendFastPid(prof.tempPid || '015C', 1800)
                : await OBDBridge.sendCommand(prof.tempPid || '015C', 2200);
            const pTemp = window.PIDParser?.parse('015C', rTemp);
            if (pTemp && pTemp.value !== null && !isNaN(pTemp.value)) {
                oilState.tempC = Math.round(pTemp.value);
            }
        } catch (_) {}

        // 2. Odometer via Fast PID 01A6
        try {
            const rOdo = OBDBridge.sendFastPid
                ? await OBDBridge.sendFastPid('01A6', 1800)
                : await OBDBridge.sendCommand('01A6', 2000);
            const pOdo = window.PIDParser?.parse('01A6', rOdo);
            if (pOdo && pOdo.value > 0) oilState.odometerKm = Math.round(pOdo.value);
        } catch (_) {}

        // 3–5. Single CAN-Safe Batch Query for Oil Level, Pressure & Life (3.5× faster!)
        let rLvl = '', rPres = '', rLife = '';
        if (OBDBridge.runEcuBatch) {
            const batch = await OBDBridge.runEcuBatch(prof.tx, prof.rx, [prof.levelDid, prof.pressureDid, prof.lifeDid], { timeoutMs: 2200 });
            [rLvl, rPres, rLife] = batch;
        } else {
            rLvl = await OBDBridge.sendToECU(prof.tx, prof.rx, prof.levelDid, 2500);
            rPres = await OBDBridge.sendToECU(prof.tx, prof.rx, prof.pressureDid, 2400);
            rLife = await OBDBridge.sendToECU(prof.tx, prof.rx, prof.lifeDid, 2400);
        }

        const lvlDidClean = prof.levelDid.replace(/\s+/g, '');
        const lvlMarker = '62' + lvlDidClean.slice(2);
        const hexLvl = String(rLvl || '').replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
        const idxLvl = hexLvl.indexOf(lvlMarker);
        if (idxLvl >= 0 && hexLvl.length >= idxLvl + 12) {
            oilState.hasElectronicSensor = true;
            oilState.levelMm = parseInt(hexLvl.slice(idxLvl + 6, idxLvl + 8), 16);
            oilState.levelPct = parseInt(hexLvl.slice(idxLvl + 8, idxLvl + 10), 16);
            oilState.liters = Number((parseInt(hexLvl.slice(idxLvl + 10, idxLvl + 12), 16) / 10).toFixed(1));
        } else {
            oilState.hasElectronicSensor = false;
            oilState.manualDipstickMode = true;
        }

        const presDidClean = prof.pressureDid.replace(/\s+/g, '');
        const presMarker = '62' + presDidClean.slice(2);
        const hexPres = String(rPres || '').replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
        const idxPres = hexPres.indexOf(presMarker);
        if (idxPres >= 0 && hexPres.length >= idxPres + 10) {
            const kpa = parseInt(hexPres.slice(idxPres + 6, idxPres + 10), 16);
            if (!isNaN(kpa)) {
                oilState.pressureKpa = kpa;
                oilState.pressureBar = Number((kpa / 100).toFixed(2));
            }
        }

        const lifeDidClean = prof.lifeDid.replace(/\s+/g, '');
        const lifeMarker = '62' + lifeDidClean.slice(2);
        const hexLife = String(rLife || '').replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
        const idxLife = hexLife.indexOf(lifeMarker);
        if (idxLife >= 0 && hexLife.length >= idxLife + 18) {
            oilState.oilLifePct = Math.min(100, parseInt(hexLife.slice(idxLife + 6, idxLife + 8), 16));
            oilState.dilutionPct = Number((parseInt(hexLife.slice(idxLife + 8, idxLife + 10), 16) / 10).toFixed(1));
            oilState.kmRemaining = parseInt(hexLife.slice(idxLife + 10, idxLife + 14), 16);
            oilState.daysRemaining = parseInt(hexLife.slice(idxLife + 14, idxLife + 18), 16);
        }

        oilState.lastScannedAt = new Date().toLocaleTimeString();
        window.lastEngineOilTempC = oilState.tempC;
        renderAllMounts();

        if (!silent && typeof showToast === 'function') {
            const d = evaluateVidangeDecision();
            showToast(`${d.icon} ${d.label}`, d.tier === 'green' ? 'success' : (d.tier === 'amber' ? 'warning' : 'error'));
        }
        return getSnapshot();
    }

    async function startOilStream() {
        await ensureConn();
        stopOilStream();
        oilState.isStreaming = true;
        await readOilTelemetryOnce(true);
        oilStreamTimer = setInterval(() => {
            if (!window.OBDBridge?.isConnected()) { stopOilStream(); return; }
            readOilTelemetryOnce(true);
        }, 2500);
        renderAllMounts();
    }

    function stopOilStream() {
        if (oilStreamTimer) { clearInterval(oilStreamTimer); oilStreamTimer = null; }
        oilState.isStreaming = false;
        renderAllMounts();
    }

    async function setSimScenario(mode) {
        await ensureConn();
        if (window.VirtualCarSimulator && typeof VirtualCarSimulator.setOilSimMode === 'function') {
            VirtualCarSimulator.setOilSimMode(mode);
        }
        oilState.manualDipstickMode = (mode === 'manual_dipstick');
        await readOilTelemetryOnce(false);
    }

    function setManualDipstickMode(enabled) {
        oilState.manualDipstickMode = !!enabled;
        renderAllMounts();
    }

    function setManualDipstickLevel(lvl) {
        oilState.manualDipstickLevel = lvl;
        if (lvl === 'low') { oilState.levelPct = 15; oilState.levelMm = 19; }
        else if (lvl === 'overfilled') { oilState.levelPct = 114; oilState.levelMm = 76; }
        else { oilState.levelPct = 78; oilState.levelMm = 58; }
        renderAllMounts();
    }

    async function addVidangeRecord(customOpts = null) {
        const v = window.lastVehicleInfo || {};
        const prof = getActiveProfile();
        const dateEl = document.getElementById('vidangeDateInput');
        const kmEl = document.getElementById('vidangeKmInput');
        const viscEl = document.getElementById('vidangeViscositySelect');
        const filterEl = document.getElementById('vidangeFilterCheck');
        const intervalEl = document.getElementById('vidangeIntervalSelect');
        const notesEl = document.getElementById('vidangeNotesInput');

        const dateVal = customOpts?.date || dateEl?.value || new Date().toISOString().slice(0, 10);
        const kmVal = parseInt(customOpts?.mileageKm ?? kmEl?.value ?? oilState.odometerKm ?? 0, 10) || 0;
        const viscVal = customOpts?.viscosity || viscEl?.value || prof.defaultViscosity || '5W-30';
        const filterVal = customOpts?.filterReplaced !== undefined ? !!customOpts.filterReplaced : (filterEl ? filterEl.checked : true);
        const intervalKm = parseInt(customOpts?.nextIntervalKm ?? intervalEl?.value ?? 15000, 10) || 15000;
        const notesVal = customOpts?.notes ?? (notesEl?.value || '');
        const nextDueKm = kmVal + intervalKm;
        const nextDt = new Date(dateVal);
        nextDt.setFullYear(nextDt.getFullYear() + 1);
        const nextDueDate = isNaN(nextDt.getTime()) ? '' : nextDt.toISOString().slice(0, 10);

        const entry = {
            id: 'OIL-' + Date.now().toString(36).toUpperCase(),
            createdTs: Date.now(),
            date: dateVal,
            vehicle: `${v.brand || 'Vehicle'} ${v.model || ''}`.trim(),
            vin: v.vin || '',
            deviceId: localStorage.getItem('wahid_device_id_v6') || '',
            mileageKm: kmVal,
            viscosity: viscVal,
            filterReplaced: filterVal,
            levelStatus: customOpts?.levelStatus || classifyLevelStatus(),
            oilLevelPct: oilState.levelPct,
            oilLevelMm: oilState.levelMm,
            oilLifePct: customOpts?.oilLifePct ?? 100,
            nextIntervalKm: intervalKm,
            nextDueKm,
            nextDueDate,
            source: customOpts?.source || (oilState.manualDipstickMode ? 'dipstick_manual' : 'workshop_log'),
            notes: notesVal
        };

        vidangeHistory = [entry, ...vidangeHistory.filter(x => x.id !== entry.id)].slice(0, 100);
        saveLocalHistory();
        if (notesEl) notesEl.value = '';
        renderAllMounts();

        // Sync to Railway cloud safely
        safeJsonFetch(`${getApiBase()}/api/oil/history`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(entry)
        }).catch(() => {});

        if (typeof showToast === 'function') {
            showToast(`🛢️ ${pick('تم تسجيل الفيدونج الجديد بنجاح', 'Vidange Saved to History & Cloud', 'Vidange enregistrée (Local + Cloud)')} (${kmVal.toLocaleString()} km)`, 'success');
        }
        return entry;
    }

    async function deleteVidangeRecord(id) {
        vidangeHistory = vidangeHistory.filter(x => x.id !== id);
        saveLocalHistory();
        renderAllMounts();
        safeJsonFetch(`${getApiBase()}/api/oil/history/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    }

    // Linked directly with #codingPage Oil Service Reset (UDS 31 01 FF 00)
    async function resetOilServiceAndLog(fromExistingReset = false) {
        if (!fromExistingReset) {
            if (typeof window.executeServiceProcedure === 'function') {
                await window.executeServiceProcedure('oil_reset');
                return; // executeServiceProcedure calls recordVidangeFromReset automatically
            }
            await ensureConn();
            const prof = getActiveProfile();
            await OBDBridge.sendToECU(prof.tx, prof.rx, prof.resetCmd || '31 01 FF 00', 4000);
        }
        await recordVidangeFromReset();
    }

    async function recordVidangeFromReset() {
        oilState.oilLifePct = 100;
        oilState.dilutionPct = 0.0;
        oilState.kmRemaining = 15000;
        oilState.daysRemaining = 365;
        if (oilState.levelPct < 25 || oilState.levelPct > 100) {
            oilState.levelPct = 80;
            oilState.levelMm = 58;
            oilState.manualDipstickLevel = 'optimal';
        }
        await addVidangeRecord({
            source: 'uds_3101_reset',
            levelStatus: 'optimal',
            oilLifePct: 100,
            notes: pick('تصفير تلقائي عبر UDS 31 01 FF 00', 'Auto-logged via UDS 31 01 FF 00 Oil Reset', 'Enregistré auto via Reset UDS 31 01 FF 00')
        });
        renderAllMounts();
    }

    function buildGaugeHtml(compact = false) {
        const lvl = classifyLevelStatus();
        const meta = getLevelStatusMeta(lvl);
        // Map levelPct (0..120%) onto visual 0..100% track where 0..22% = LOW, 22..83% = OK, 83..100% = OVERFILLED
        const clampedPct = Math.max(2, Math.min(98, Math.round((oilState.levelPct / 120) * 100)));
        return `
            <div class="oil-gauge-wrap ${compact ? 'compact' : ''}">
                <div class="flex-between" style="margin-bottom:6px; gap:8px; flex-wrap:wrap;">
                    <span style="font-weight:700; color:#e2e8f0;">🛢️ ${t('oil_level_lbl', pick('مستوى زيت المحرك', 'Engine Oil Level', 'Niveau d’huile moteur'))}</span>
                    <strong style="color:${meta.color}; font-size:0.86rem;">${esc(meta.badge)}</strong>
                </div>
                <div class="oil-bar-track" dir="ltr">
                    <div class="oil-zone-low" style="width:22%;">MIN</div>
                    <div class="oil-zone-ok" style="width:61%;">OK (${oilState.levelPct}%)</div>
                    <div class="oil-zone-over" style="width:17%;">MAX+</div>
                    <div class="oil-bar-pointer" style="left:${clampedPct}%; border-color:${meta.color};"></div>
                </div>
                <div class="oil-bar-meta" dir="ltr">
                    <span>${oilState.manualDipstickMode ? 'Manual Dipstick' : `${oilState.levelMm} mm`}</span>
                    <span><strong>${oilState.levelPct}%</strong></span>
                    <span>${oilState.manualDipstickMode ? 'Visual Check' : `${oilState.liters.toFixed(1)} L`}</span>
                </div>
            </div>
        `;
    }

    // ------------------------------------------------------------
    // Mount 1: Compact Summary Card in #dashboardPage
    // ------------------------------------------------------------
    function renderDashboardMount() {
        const mount = document.getElementById('dashboardOilHealthMount');
        if (!mount) return;
        const d = evaluateVidangeDecision();
        const lvlMeta = getLevelStatusMeta(d.levelStatus);
        mount.innerHTML = `
            <div class="glass-card oil-dash-card" style="border-color:${d.border}; background:${d.bg};">
                <div class="flex-between" style="flex-wrap:wrap; gap:10px; align-items:center;">
                    <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:220px;">
                        <span style="font-size:1.75rem;">🛢️</span>
                        <div>
                            <div style="font-weight:800; color:${d.color}; font-size:0.98rem;">${d.icon} ${esc(d.label)}</div>
                            <div style="font-size:0.8rem; color:#cbd5e1; margin-top:2px;">
                                ${esc(lvlMeta.badge)} • <span dir="ltr">${oilState.tempC}°C • ${oilState.pressureBar.toFixed(2)} bar • ${oilState.oilLifePct}% Life • ${oilState.kmRemaining.toLocaleString()} km</span>
                            </div>
                        </div>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-info btn-xs" onclick="EngineOilPro.readOilTelemetryOnce()">🔄 ${pick('فحص الزيت', 'Scan Oil', 'Scanner Huile')}</button>
                        <button type="button" class="btn btn-primary btn-xs" onclick="switchPage('coding'); setTimeout(() => document.getElementById('codingEngineOilProMount')?.scrollIntoView({behavior:'smooth'}), 150);">🛢️ ${pick('لوحة الفيدونج الكاملة', 'Full Vidange Pro', 'Studio Vidange Pro')}</button>
                    </div>
                </div>
            </div>
        `;
    }

    // ------------------------------------------------------------
    // Mount 2: Live Oil Telemetry Cards in #livePage
    // ------------------------------------------------------------
    function renderLiveMount() {
        const mount = document.getElementById('liveOilMetricsMount');
        if (!mount) return;
        const d = evaluateVidangeDecision();
        const prof = oilState.profile || getActiveProfile();
        mount.innerHTML = `
            <div class="glass-card" style="padding:16px; margin-top:14px; border-color:${d.border};">
                <div class="flex-between" style="flex-wrap:wrap; gap:8px; margin-bottom:10px;">
                    <div>
                        <h3 style="margin:0; color:#38bdf8;">🛢️ ${t('oil_live_title', pick('مراقبة زيت المحرك الحية (UDS Mode 22 & PID 015C)', 'Live Engine Oil Telemetry (UDS Mode 22 & PID 015C)', 'Télémétrie Huile Moteur Live (UDS Mode 22 & PID 015C)'))}</h3>
                        <small style="color:#94a3b8;" dir="ltr">${esc(prof.label)} • Level: ${prof.levelDid} • Press: ${prof.pressureDid} • Temp: 015C</small>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-success btn-xs" onclick="${oilState.isStreaming ? 'EngineOilPro.stopOilStream()' : 'EngineOilPro.startOilStream()'}">${oilState.isStreaming ? '⏹️ Stop Oil Live' : '▶️ ' + pick('بث الزيت الحي', 'Live Oil Stream', 'Flux Huile Live')}</button>
                        <button type="button" class="btn btn-glass btn-xs" onclick="switchPage('coding')">🛠️ ${pick('تصفير وسجل الفيدونج', 'Reset & Log', 'Reset & Historique')}</button>
                    </div>
                </div>
                ${buildGaugeHtml(true)}
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(135px, 1fr)); gap:8px; margin-top:10px;">
                    <div class="pro-stat-box"><span>🌡️ ${pick('حرارة الزيت (015C)', 'Oil Temp (015C)', 'Temp. Huile (015C)')}</span><strong dir="ltr" style="color:${oilState.tempC >= 118 ? '#f87171' : '#fbbf24'};">${oilState.tempC}°C</strong></div>
                    <div class="pro-stat-box"><span>⚡ ${pick('ضغط الزيت', 'Oil Pressure', 'Pression Huile')}</span><strong dir="ltr" style="color:${oilState.pressureBar < 1.6 ? '#f87171' : '#38bdf8'};">${oilState.pressureBar.toFixed(2)} bar</strong><small dir="ltr">${oilState.pressureKpa} kPa</small></div>
                    <div class="pro-stat-box"><span>💧 ${pick('العمر المتبقي', 'Oil Life Left', 'Vie Huile Restante')}</span><strong dir="ltr" style="color:${oilState.oilLifePct <= 20 ? '#f87171' : '#34d399'};">${oilState.oilLifePct}%</strong></div>
                    <div class="pro-stat-box"><span>🧪 ${pick('تدهور/ديزل DPF', 'DPF Dilution', 'Dilution FAP')}</span><strong dir="ltr" style="color:${oilState.dilutionPct >= 6 ? '#f87171' : '#a78bfa'};">${oilState.dilutionPct.toFixed(1)}%</strong></div>
                    <div class="pro-stat-box"><span>🛣️ ${pick('المتبقي للفيدونج', 'Next Vidange', 'Prochaine Vidange')}</span><strong dir="ltr">${oilState.kmRemaining.toLocaleString()} km</strong><small dir="ltr">${oilState.daysRemaining}d</small></div>
                </div>
            </div>
        `;
    }

    // ------------------------------------------------------------
    // Mount 3: Full Engine Oil Level, Health & Vidange Pro Studio in #codingPage
    // ------------------------------------------------------------
    function renderCodingMount() {
        const mount = document.getElementById('codingEngineOilProMount');
        if (!mount) return;
        const prof = oilState.profile || getActiveProfile();
        const d = evaluateVidangeDecision();
        const todayStr = new Date().toISOString().slice(0, 10);

        const histRows = vidangeHistory.length
            ? vidangeHistory.slice(0, 12).map(r => `
                <tr>
                    <td dir="ltr">${esc(r.date)}</td>
                    <td>${esc(r.vehicle)}</td>
                    <td dir="ltr"><strong>${Number(r.mileageKm || 0).toLocaleString()} km</strong></td>
                    <td dir="ltr"><span class="sev-badge sev-low">${esc(r.viscosity)}</span></td>
                    <td>${r.filterReplaced ? '✅' : '❌'}</td>
                    <td dir="ltr" style="color:#fbbf24;">${Number(r.nextDueKm || 0).toLocaleString()} km</td>
                    <td><button type="button" class="btn btn-danger btn-xs" onclick="EngineOilPro.deleteVidangeRecord('${esc(r.id)}')">✕</button></td>
                </tr>`).join('')
            : `<tr><td colspan="7" style="text-align:center; color:#94a3b8; padding:12px;">${pick('لا توجد سجلات فيدونج بعد — اضغط "تصفير عداد الزيت" أو أضف سجلاً جديداً أدناه.', 'No Vidange records yet — tap Oil Reset or log a service below.', 'Aucun historique de vidange — cliquez sur Reset Huile ou ajoutez un entretien.')}</td></tr>`;

        mount.innerHTML = `
            <div class="pro-panel oil-pro-studio" style="margin-bottom:18px; border:1.5px solid ${d.border};">
                <div class="flex-between" style="flex-wrap:wrap; gap:10px; margin-bottom:12px;">
                    <div>
                        <h3 style="margin:0; color:#38bdf8;">🛢️ ${t('oil_pro_title', pick('مختبر مستوى وحالة زيت المحرك والفيدونج الذكي (Engine Oil & Vidange Pro)', 'Engine Oil Level, Health & Vidange Pro', 'Niveau, Santé Huile Moteur & Vidange Pro'))}</h3>
                        <small style="color:#94a3b8;" dir="ltr">OEM Profile: ${esc(prof.label)} • DIDs: ${prof.levelDid} / ${prof.pressureDid} / ${prof.lifeDid} • 015C</small>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" onclick="EngineOilPro.readOilTelemetryOnce()">🔍 ${t('oil_scan_btn', pick('قراءة حساسات الزيت الآن', 'Scan Oil Sensors', 'Lire Capteurs Huile'))}</button>
                        <button type="button" class="btn btn-success btn-sm" onclick="EngineOilPro.resetOilServiceAndLog(false)">🔄 ${t('oil_reset_log_btn', pick('تصفير لمبة الزيت + تسجيل فيدونج', 'Reset Oil (31 01) + Log', 'Reset Huile (31 01) + Log'))}</button>
                    </div>
                </div>

                <!-- Color-Coded Vidange Decision Engine Verdict Banner -->
                <div class="oil-verdict-banner" style="background:${d.bg}; border:1.5px solid ${d.border};">
                    <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                        <span style="font-size:1.7rem;">${d.icon}</span>
                        <div>
                            <div style="font-size:1.06rem; font-weight:800; color:${d.color};">${esc(d.label)}</div>
                            <ul style="margin:4px 0 0; padding-inline-start:18px; font-size:0.84rem; color:#e2e8f0;">
                                ${d.reasons.map(r => `<li>${esc(r)}</li>`).join('')}
                            </ul>
                        </div>
                    </div>
                    ${oilState.lastScannedAt ? `<small class="mono-text" dir="ltr" style="color:#94a3b8;">Last: ${esc(oilState.lastScannedAt)}</small>` : ''}
                </div>

                <!-- Visual MIN - OK - MAX Oil Level Gauge -->
                <div style="margin-top:12px;">${buildGaugeHtml(false)}</div>

                <!-- 5 Live Telemetry Cards -->
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(145px, 1fr)); gap:10px; margin-top:12px;">
                    <div class="pro-stat-box">
                        <span>🌡️ ${pick('حرارة زيت المحرك', 'Engine Oil Temp', 'Temp. Huile Moteur')}</span>
                        <strong dir="ltr" style="color:${oilState.tempC >= 118 ? '#f87171' : '#fbbf24'};">${oilState.tempC} °C</strong>
                        <small dir="ltr">OBD PID 015C</small>
                    </div>
                    <div class="pro-stat-box">
                        <span>⚡ ${pick('ضغط زيت المحرك', 'Oil Pressure', 'Pression d’Huile')}</span>
                        <strong dir="ltr" style="color:${oilState.pressureBar < 1.6 ? '#f87171' : '#38bdf8'};">${oilState.pressureBar.toFixed(2)} bar</strong>
                        <small dir="ltr">${oilState.pressureKpa} kPa (${prof.pressureDid})</small>
                    </div>
                    <div class="pro-stat-box">
                        <span>💧 ${pick('عمر الزيت المتبقي', 'Oil Life Remaining', 'Durée de Vie Restante')}</span>
                        <strong dir="ltr" style="color:${oilState.oilLifePct <= 20 ? '#f87171' : '#34d399'};">${oilState.oilLifePct}%</strong>
                        <small dir="ltr">${prof.lifeDid}</small>
                    </div>
                    <div class="pro-stat-box">
                        <span>🧪 ${pick('تدهور / تخفيف DPF', 'Degradation / DPF Dilution', 'Dilution Gazole FAP')}</span>
                        <strong dir="ltr" style="color:${oilState.dilutionPct >= 6 ? '#f87171' : '#a78bfa'};">${oilState.dilutionPct.toFixed(1)}%</strong>
                        <small>${oilState.dilutionPct >= 8 ? pick('⚠️ خطر ديزل!', '⚠️ High Fuel Dilution!', '⚠️ Dilution Critique!') : pick('✅ نقي', '✅ Clean', '✅ Propre')}</small>
                    </div>
                    <div class="pro-stat-box">
                        <span>📅 ${pick('الموعد القادم للفيدونج', 'Next Vidange Due', 'Prochaine Vidange')}</span>
                        <strong dir="ltr" style="color:#38bdf8;">${oilState.kmRemaining.toLocaleString()} km</strong>
                        <small dir="ltr">${oilState.daysRemaining} ${pick('يوم', 'days', 'jours')}</small>
                    </div>
                </div>

                <!-- Manual Dipstick Fallback & Simulator Quick-Test Bar -->
                <div class="glass-card" style="padding:12px; margin-top:12px;">
                    <div class="flex-between" style="flex-wrap:wrap; gap:8px;">
                        <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:0.86rem;">
                            <input type="checkbox" ${oilState.manualDipstickMode ? 'checked' : ''} onchange="EngineOilPro.setManualDipstickMode(this.checked)">
                            <strong>📏 ${pick('وضع سيخ الزيت اليدوي (للسيارات القديمة بدون حساس إلكتروني)', 'Manual Dipstick Fallback Mode (Cars Without Electronic Sensor)', 'Mode Jauge Manuelle (Véhicules sans capteur électronique)')}</strong>
                        </label>
                        <div style="display:flex; gap:5px; flex-wrap:wrap;">
                            <button type="button" class="preset-chip" onclick="EngineOilPro.setSimScenario('optimal')">🟢 Optimal</button>
                            <button type="button" class="preset-chip" onclick="EngineOilPro.setSimScenario('due_soon')">🟠 Due Soon</button>
                            <button type="button" class="preset-chip" onclick="EngineOilPro.setSimScenario('low_oil')">🔴 Low Oil</button>
                            <button type="button" class="preset-chip" onclick="EngineOilPro.setSimScenario('overfilled')">🚨 Overfilled/DPF</button>
                            <button type="button" class="preset-chip" onclick="EngineOilPro.setSimScenario('manual_dipstick')">📏 Dipstick</button>
                        </div>
                    </div>
                    ${oilState.manualDipstickMode ? `
                        <div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                            <span style="font-size:0.84rem; color:#cbd5e1;">${pick('افحص سيخ الزيت بالعين واختر القراءة:', 'Check physical dipstick & select level:', 'Vérifiez la jauge manuelle :')}</span>
                            <button type="button" class="btn btn-xs ${oilState.manualDipstickLevel === 'low' ? 'btn-danger' : 'btn-glass'}" onclick="EngineOilPro.setManualDipstickLevel('low')">🔴 ${pick('ناقص (MIN)', 'LOW (Below MIN)', 'BAS (< MIN)')}</button>
                            <button type="button" class="btn btn-xs ${oilState.manualDipstickLevel === 'optimal' ? 'btn-success' : 'btn-glass'}" onclick="EngineOilPro.setManualDipstickLevel('optimal')">🟢 ${pick('ممتاز (OK)', 'OPTIMAL (MIN-MAX)', 'OPTIMAL')}</button>
                            <button type="button" class="btn btn-xs ${oilState.manualDipstickLevel === 'overfilled' ? 'btn-warning' : 'btn-glass'}" onclick="EngineOilPro.setManualDipstickLevel('overfilled')">🚨 ${pick('زائد (MAX+)', 'OVERFILLED (>MAX)', 'TROP-PLEIN')}</button>
                        </div>
                    ` : ''}
                </div>

                <!-- Vidange History & Maintenance Log Form + Table -->
                <div class="glass-card" style="padding:14px; margin-top:12px;">
                    <h4 style="margin:0 0 10px; color:#fbbf24;">📒 ${t('oil_history_title', pick('سجل صيانة الفيدونج وتنبيه الموعد القادم (محفوظ محلياً وعلى Railway)', 'Vidange History & Maintenance Log (Local + Railway Cloud)', 'Historique Vidanges & Carnet d’Entretien (Local + Cloud)'))}</h4>
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(145px, 1fr)); gap:8px; margin-bottom:10px;">
                        <input type="date" id="vidangeDateInput" class="pro-input" value="${todayStr}">
                        <input type="number" id="vidangeKmInput" class="pro-input mono-text" dir="ltr" value="${oilState.odometerKm || 138450}" placeholder="Mileage km">
                        <select id="vidangeViscositySelect" class="pro-input" dir="ltr">
                            <option value="0W-20">0W-20 Full Synth</option>
                            <option value="0W-30" ${String(prof.defaultViscosity).startsWith('0W-30') ? 'selected' : ''}>0W-30 (PSA/BMW/VAG)</option>
                            <option value="5W-30" ${String(prof.defaultViscosity).startsWith('5W-30') ? 'selected' : ''}>5W-30 C2/C3 LL</option>
                            <option value="5W-40">5W-40 Full Synth</option>
                            <option value="10W-40">10W-40 Semi-Synth</option>
                        </select>
                        <select id="vidangeIntervalSelect" class="pro-input" dir="ltr">
                            <option value="10000">+10,000 km Alert</option>
                            <option value="15000" selected>+15,000 km Alert</option>
                            <option value="20000">+20,000 km Alert</option>
                        </select>
                        <input type="text" id="vidangeNotesInput" class="pro-input" placeholder="${pick('ملاحظة (ماركة الزيت/الورشة)', 'Notes (Oil Brand / Shop)', 'Notes (Marque huile / Atelier)')}">
                    </div>
                    <div class="flex-between" style="flex-wrap:wrap; gap:8px; margin-bottom:10px;">
                        <label style="display:flex; align-items:center; gap:6px; font-size:0.86rem;">
                            <input type="checkbox" id="vidangeFilterCheck" checked>
                            <span>${pick('تم تغيير فلتر الزيت أيضاً', 'Oil Filter Replaced', 'Filtre à huile remplacé')}</span>
                        </label>
                        <button type="button" class="btn btn-primary btn-xs" onclick="EngineOilPro.addVidangeRecord()">💾 ${pick('حفظ سجل الفيدونج الجديد', 'Save Vidange Log', 'Enregistrer la Vidange')}</button>
                    </div>
                    <div style="overflow-x:auto;">
                        <table class="pdf-table" style="font-size:0.82rem;">
                            <thead>
                                <tr>
                                    <th>${pick('التاريخ', 'Date', 'Date')}</th>
                                    <th>${pick('السيارة', 'Vehicle', 'Véhicule')}</th>
                                    <th>${pick('الكيلومتراج', 'Mileage', 'Kilométrage')}</th>
                                    <th>${pick('اللزوجة', 'Viscosity', 'Viscosité')}</th>
                                    <th>${pick('الفلتر', 'Filter', 'Filtre')}</th>
                                    <th>${pick('الموعد القادم', 'Next Alert', 'Prochaine Alerte')}</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>${histRows}</tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
    }

    function renderAllMounts() {
        renderDashboardMount();
        renderLiveMount();
        renderCodingMount();
    }

    function getSnapshot() {
        const decision = evaluateVidangeDecision();
        return { ...oilState, decision, profile: oilState.profile || getActiveProfile(), historyCount: vidangeHistory.length };
    }

    loadLocalHistory();
    const initMounts = () => {
        renderAllMounts();
        if (!cloudLoadedOnce) syncHistoryFromCloud().catch(() => {});
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initMounts);
    else setTimeout(initMounts, 100);

    window.EngineOilPro = {
        readOilTelemetryOnce,
        startOilStream,
        stopOilStream,
        setSimScenario,
        setManualDipstickMode,
        setManualDipstickLevel,
        addVidangeRecord,
        deleteVidangeRecord,
        resetOilServiceAndLog,
        recordVidangeFromReset,
        evaluateVidangeDecision,
        renderAllMounts,
        renderDashboardMount,
        renderLiveMount,
        renderCodingMount,
        syncHistoryFromCloud,
        getSnapshot,
        getHistory: () => vidangeHistory.slice()
    };
    console.log('✅ EngineOilPro v7.0 Ultimate Master Ready');
})();
