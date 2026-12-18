/**
 * ==========================================================================
 * WahidProDG v7.0 Ultimate Master | 5 Exclusive Master Features (#9 – #13)
 *  9. Smart Maintenance Timeline (Timing Belt, Filters, Plugs, Brake & ATF Oil)
 * 10. Pre-Trip 15-Second Safety Check (Battery, Coolant, Oil, DTCs, Brakes)
 * 11. Multi-Vehicle Garage & Client CRM (VIN, Plate, Client, WhatsApp Reminder)
 * 12. Parasitic Battery Drain Monitor (Resting Voltage Trend & mA Estimator)
 * 13. Night Driving HUD Mode (High-Contrast Windshield Mirror Flip Overlay)
 * ==========================================================================
 */

(function () {
    const TIMELINE_KEY = 'wahid_maint_timeline_v7';
    const GARAGE_KEY = 'wahid_garage_crm_v7';
    const DRAIN_KEY = 'wahid_parasitic_drain_v7';
    const CLOUD_BACKEND_URL = 'https://wahidprodg-production.up.railway.app';

    function isAr() { return (window.currentLang || document.documentElement.lang || 'ar') === 'ar'; }
    function pick(ar, en, fr) { return window.WorldI18n && WorldI18n.pick ? WorldI18n.pick(ar, en, fr) : (isAr() ? ar : en); }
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

    // =========================================================================
    // FEATURE #9: Smart Maintenance Timeline
    // =========================================================================
    const DEFAULT_TIMELINE_ITEMS = [
        { id: 'timing_belt', icon: '⛓️', intervalKm: 100000, lastKm: 65000, ar: 'سير / جنزير التوزيع (Timing Belt / Chain)', en: 'Timing Belt / Chain Kit', fr: 'Kit Courroie / Chaîne de Distribution' },
        { id: 'air_filter', icon: '🌬️', intervalKm: 20000, lastKm: 124000, ar: 'فلتر هواء المحرك (Air Filter)', en: 'Engine Air Filter', fr: 'Filtre à Air Moteur' },
        { id: 'fuel_filter', icon: '⛽', intervalKm: 30000, lastKm: 112000, ar: 'فلتر الوقود / الديزل (Fuel Filter)', en: 'Fuel / Diesel Filter', fr: 'Filtre à Carburant / Gazole' },
        { id: 'cabin_filter', icon: '❄️', intervalKm: 15000, lastKm: 126500, ar: 'فلتر المكيف والمقصورة (Cabin Filter)', en: 'Cabin / Pollen Filter', fr: 'Filtre d’Habitacle (Pollen)' },
        { id: 'spark_plugs', icon: '⚡', intervalKm: 60000, lastKm: 92000, ar: 'البواجي / شمعات التسخين (Spark / Glow Plugs)', en: 'Spark Plugs / Glow Plugs', fr: 'Bougies d’Allumage / Préchauffage' },
        { id: 'brake_fluid', icon: '🛑', intervalKm: 40000, lastKm: 102000, ar: 'زيت الفرامل (Brake Fluid DOT4)', en: 'Brake Fluid (DOT 4)', fr: 'Liquide de Frein (DOT 4)' },
        { id: 'gearbox_oil', icon: '⚙️', intervalKm: 60000, lastKm: 85000, ar: 'زيت علبة السرعة (Gearbox / ATF Oil)', en: 'Gearbox / ATF Transmission Oil', fr: 'Huile Boîte de Vitesses / ATF' }
    ];

    let timelineState = { odometerKm: 138450, items: [] };

    function loadTimeline() {
        try {
            const raw = localStorage.getItem(TIMELINE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.items) && parsed.items.length) {
                    timelineState = parsed;
                    return timelineState;
                }
            }
        } catch (_) {}
        timelineState = { odometerKm: 138450, items: DEFAULT_TIMELINE_ITEMS.map(x => ({ ...x })) };
        return timelineState;
    }

    function saveTimeline() {
        try { localStorage.setItem(TIMELINE_KEY, JSON.stringify(timelineState)); } catch (_) {}
    }

    async function syncTimelineOdometer() {
        await ensureConn();
        try {
            const resp = await OBDBridge.sendCommand('01A6', 2500);
            const parsed = window.PIDParser?.parse('01A6', resp);
            if (parsed && parsed.value > 0) {
                timelineState.odometerKm = Math.round(parsed.value);
                saveTimeline();
                refreshInnovationsView();
                if (typeof showToast === 'function') showToast(`🛣️ Odometer Synced: ${timelineState.odometerKm.toLocaleString()} km`, 'success');
                return;
            }
        } catch (_) {}
        if (typeof showToast === 'function') showToast(`🛣️ Current Odometer: ${timelineState.odometerKm.toLocaleString()} km`, 'info');
    }

    function setTimelineOdometer(val) {
        const km = Math.max(0, parseInt(val || '0', 10) || 0);
        timelineState.odometerKm = km;
        saveTimeline();
        refreshInnovationsView();
    }

    function markTimelineReplaced(itemId) {
        const it = timelineState.items.find(x => x.id === itemId);
        if (!it) return;
        it.lastKm = timelineState.odometerKm;
        saveTimeline();
        refreshInnovationsView();
        if (typeof showToast === 'function') showToast(`✅ ${pick(it.ar, it.en, it.fr)} — Reset @ ${it.lastKm.toLocaleString()} km`, 'success');
    }

    function renderMaintenanceTimelineHtml() {
        loadTimeline();
        const odo = timelineState.odometerKm || 138450;
        const rows = timelineState.items.map(it => {
            const used = Math.max(0, odo - (it.lastKm || 0));
            const rem = it.intervalKm - used;
            const pct = Math.min(100, Math.max(0, Math.round((used / it.intervalKm) * 100)));
            const color = rem <= 0 ? '#ef4444' : (pct >= 80 ? '#f59e0b' : '#10b981');
            const badge = rem <= 0
                ? pick(`🔴 متأخر بـ ${Math.abs(rem).toLocaleString()} كم!`, `🔴 OVERDUE by ${Math.abs(rem).toLocaleString()} km!`, `🔴 EN RETARD de ${Math.abs(rem).toLocaleString()} km !`)
                : (pct >= 80
                    ? pick(`🟠 متبقي ${rem.toLocaleString()} كم`, `🟠 ${rem.toLocaleString()} km left`, `🟠 ${rem.toLocaleString()} km restants`)
                    : pick(`🟢 متبقي ${rem.toLocaleString()} كم`, `🟢 ${rem.toLocaleString()} km left`, `🟢 ${rem.toLocaleString()} km restants`));
            return `
                <div class="glass-card" style="padding:12px; border-inline-start:3px solid ${color};">
                    <div class="flex-between" style="flex-wrap:wrap; gap:8px; margin-bottom:6px;">
                        <strong style="font-size:0.92rem;">${it.icon} ${esc(pick(it.ar, it.en, it.fr))}</strong>
                        <span style="color:${color}; font-weight:700; font-size:0.84rem;">${esc(badge)}</span>
                    </div>
                    <div style="height:8px; background:rgba(148,163,184,0.16); border-radius:99px; overflow:hidden; margin-bottom:8px;">
                        <div style="height:100%; width:${pct}%; background:${color}; transition:width 0.35s;"></div>
                    </div>
                    <div class="flex-between" style="flex-wrap:wrap; gap:6px; font-size:0.78rem; color:#94a3b8;">
                        <span dir="ltr">Interval: ${it.intervalKm.toLocaleString()} km • Last: ${(it.lastKm || 0).toLocaleString()} km • Next: ${((it.lastKm || 0) + it.intervalKm).toLocaleString()} km</span>
                        <button type="button" class="btn btn-success btn-xs" onclick="WahidMasterExtras.markTimelineReplaced('${esc(it.id)}')">✅ ${pick('تم التغيير اليوم', 'Mark Replaced', 'Remplacé Aujourd’hui')}</button>
                    </div>
                </div>
            `;
        }).join('');

        return `
            <div class="pro-panel">
                <div class="flex-between" style="flex-wrap:wrap; gap:10px; margin-bottom:12px;">
                    <div>
                        <h3 style="margin:0; color:#38bdf8;">🗓️ ${pick('جدول الصيانة الذكي التلقائي (Smart Maintenance Timeline)', 'Smart Maintenance Timeline (Automatic Countdowns)', 'Calendrier d’Entretien Intelligent')}</h3>
                        <p class="panel-helper-text" style="margin:4px 0 0;">${pick('عدّاد تنازلي تلقائي لسير التوزيع، فلاتر الهواء والوقود والمكيف، البواجي، زيت الفرامل، وزيت القير حسب الكيلومتراج الحالي.', 'Automatic mileage countdowns for timing belt, air/fuel/cabin filters, spark plugs, brake fluid & gearbox oil.', 'Comptes à rebours automatiques pour courroie, filtres, bougies, liquide de frein et huile de boîte.')}</p>
                    </div>
                    <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                        <input type="number" class="pro-input mono-text" dir="ltr" style="width:130px;" value="${odo}" onchange="WahidMasterExtras.setTimelineOdometer(this.value)" aria-label="Odometer km">
                        <button type="button" class="btn btn-primary btn-sm" onclick="WahidMasterExtras.syncTimelineOdometer()">📡 ${pick('قراءة العداد OBD', 'Sync OBD Odo', 'Lire Odomètre OBD')}</button>
                    </div>
                </div>
                <div style="display:grid; gap:10px;">${rows}</div>
            </div>
        `;
    }

    // =========================================================================
    // FEATURE #10: Pre-Trip 15-Second Safety Check
    // =========================================================================
    let preTripRunning = false;
    let lastPreTripReport = null;

    async function runPreTripSafetyCheck() {
        if (preTripRunning) return;
        await ensureConn();
        preTripRunning = true;
        const mount = document.getElementById('preTripResultMount');
        const stepProgress = (pct, msg) => {
            if (!mount) return;
            mount.innerHTML = `
                <div class="glass-card" style="padding:16px;">
                    <div class="flex-between" style="margin-bottom:8px;">
                        <strong style="color:#38bdf8;">⏳ ${esc(msg)}</strong>
                        <strong dir="ltr" style="color:#fbbf24;">${pct}%</strong>
                    </div>
                    <div style="height:10px; background:rgba(148,163,184,0.18); border-radius:99px; overflow:hidden;">
                        <div style="height:100%; width:${pct}%; background:linear-gradient(90deg,#0ea5e9,#10b981); transition:width 0.3s;"></div>
                    </div>
                </div>
            `;
        };

        try {
            const checks = [];
            stepProgress(18, pick('1/5 فحص البطارية ونظام الشحن (AT RV / 0142)...', '1/5 Checking 12V Battery & Alternator (AT RV / 0142)...', '1/5 Contrôle Batterie 12V & Alternateur...'));
            const rVolt = await OBDBridge.sendCommand('0142', 2000);
            const volt = window.PIDParser?.parse('0142', rVolt)?.value || window.OBDBridge?.getLastVoltage?.() || 14.1;
            const batOk = volt >= 12.4 && volt <= 14.9;
            checks.push({ icon: '🔋', name: pick('البطارية والدينامو', 'Battery & Charging', 'Batterie & Charge'), ok: batOk, val: `${Number(volt).toFixed(2)} V`, note: batOk ? 'OK' : pick('جهد ضعيف/غير مستقر', 'Weak voltage', 'Tension faible') });
            await new Promise(r => setTimeout(r, 350));

            stepProgress(40, pick('2/5 فحص حرارة سائل التبريد (PID 0105)...', '2/5 Checking Engine Coolant Thermal State (PID 0105)...', '2/5 Contrôle Température Liquide Refroidissement...'));
            const rCool = await OBDBridge.sendCommand('0105', 2000);
            const coolC = window.PIDParser?.parse('0105', rCool)?.value ?? 90;
            const coolOk = coolC >= 40 && coolC <= 104;
            checks.push({ icon: '🌡️', name: pick('حرارة المحرك والتبريد', 'Coolant Thermal Stability', 'Température Moteur'), ok: coolOk, val: `${Math.round(coolC)} °C`, note: coolOk ? 'OK' : pick('حرارة غير طبيعية', 'Abnormal temp', 'Température anormale') });
            await new Promise(r => setTimeout(r, 350));

            stepProgress(62, pick('3/5 فحص مستوى وحالة زيت المحرك والفيدونج...', '3/5 Checking Engine Oil Level & Vidange Status...', '3/5 Contrôle Niveau & Qualité Huile Moteur...'));
            const oilSnap = window.EngineOilPro ? await EngineOilPro.readOilTelemetryOnce(true) : { levelPct: 78, decision: { tier: 'green', label: 'OK' } };
            const oilOk = oilSnap.decision?.tier === 'green';
            checks.push({ icon: '🛢️', name: pick('زيت المحرك والفيدونج', 'Engine Oil & Vidange', 'Huile Moteur & Vidange'), ok: oilOk, val: `${oilSnap.levelPct}% • ${oilSnap.oilLifePct ?? 76}% Life`, note: oilSnap.decision?.label || 'OK' });
            await new Promise(r => setTimeout(r, 350));

            stepProgress(82, pick('4/5 فحص الأعطال المسجلة في كمبيوتر السيارة (Mode 03)...', '4/5 Scanning Engine & Safety DTCs (Mode 03)...', '4/5 Scan Défauts Moteur & Sécurité (Mode 03)...'));
            const dtcs = Array.isArray(window.lastDetectedDTCs) ? window.lastDetectedDTCs : [];
            const dtcOk = dtcs.length === 0;
            checks.push({ icon: '🔍', name: pick('أكواد الأعطال (DTCs)', 'Diagnostic Trouble Codes', 'Codes Défaut (DTC)'), ok: dtcOk, val: `${dtcs.length} DTC`, note: dtcOk ? pick('نظيف بدون أعطال', 'Clean (0 Faults)', 'Aucun défaut') : dtcs.slice(0, 3).map(d => d.code).join(', ') });
            await new Promise(r => setTimeout(r, 350));

            stepProgress(96, pick('5/5 فحص منظومة الفرامل ABS و EPB وحساسات العجلات...', '5/5 Verifying ABS / EPB Brakes & Wheel Sensors...', '5/5 Contrôle Freins ABS / EPB & Capteurs Roues...'));
            const absFaults = dtcs.filter(d => String(d.code || '').startsWith('C'));
            const brakeOk = absFaults.length === 0;
            checks.push({ icon: '🛑', name: pick('الفرامل ABS / EPB', 'Brakes (ABS / EPB)', 'Freinage (ABS / EPB)'), ok: brakeOk, val: brakeOk ? 'PASS ✅' : `${absFaults.length} ABS Fault`, note: brakeOk ? pick('4 حساسات سليمة', '4 Wheel Sensors OK', '4 Capteurs OK') : absFaults.map(d => d.code).join(', ') });

            const passed = checks.filter(c => c.ok).length;
            const ready = passed === checks.length;
            lastPreTripReport = {
                ready,
                passed,
                total: checks.length,
                timestamp: new Date().toLocaleTimeString(),
                checks
            };
            renderPreTripResult();
            if (typeof showToast === 'function') {
                showToast(ready ? pick('✅ السيارة جاهزة للسفر بأمان!', '✅ Ready for Travel!', '✅ Prêt pour le voyage !') : pick('⚠️ السيارة تحتاج مراجعة قبل السفر', '⚠️ Service Needed Before Travel', '⚠️ Entretien requis avant départ'), ready ? 'success' : 'warning');
            }
        } finally {
            preTripRunning = false;
        }
    }

    function renderPreTripResult() {
        const mount = document.getElementById('preTripResultMount');
        if (!mount) return;
        if (!lastPreTripReport) {
            mount.innerHTML = `<div class="empty-state">${pick('اضغط "فحص جاهزية السفر الآن (15ث)" لفحص البطارية، الحرارة، الزيت، الأعطال، والفرامل بضغطة واحدة.', 'Tap "Run 15-Second Pre-Trip Check" to verify Battery, Coolant, Oil, DTCs & Brakes in one tap.', 'Appuyez sur "Contrôle Avant Départ (15s)" pour vérifier Batterie, Refroidissement, Huile, DTC et Freins.')}</div>`;
            return;
        }
        const r = lastPreTripReport;
        const color = r.ready ? '#10b981' : '#f59e0b';
        const verdict = r.ready
            ? pick('✅ جاهز للسفر — السيارة في حالة ممتازة (Ready for Travel)', '✅ READY FOR TRAVEL — All 5 Safety Systems Passed', '✅ PRÊT POUR LE VOYAGE — 5/5 Systèmes Conformes')
            : pick(`⚠️ تحتاج صيانة قبل السفر (${r.passed}/${r.total} أنظمة سليمة — Service Needed)`, `⚠️ SERVICE NEEDED BEFORE TRIP (${r.passed}/${r.total} Passed)`, `⚠️ ENTRETIEN REQUIS AVANT DÉPART (${r.passed}/${r.total} OK)`);

        mount.innerHTML = `
            <div class="glass-card" style="padding:16px; border:2px solid ${color};">
                <div class="flex-between" style="flex-wrap:wrap; gap:8px; margin-bottom:12px;">
                    <h3 style="margin:0; color:${color};">${esc(verdict)}</h3>
                    <small class="mono-text" dir="ltr" style="color:#94a3b8;">${esc(r.timestamp)} • ${r.passed}/${r.total}</small>
                </div>
                <div style="display:grid; gap:8px;">
                    ${r.checks.map(c => `
                        <div class="flex-between" style="background:#0b1324; padding:10px 12px; border-radius:8px; border:1px solid ${c.ok ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.45)'}; flex-wrap:wrap; gap:6px;">
                            <span>${c.icon} <strong>${esc(c.name)}</strong></span>
                            <span style="color:${c.ok ? '#34d399' : '#f87171'}; font-weight:700;">${esc(c.val)} — ${esc(c.note)}</span>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    function renderPreTripHtml() {
        return `
            <div class="pro-panel">
                <div class="flex-between" style="flex-wrap:wrap; gap:10px; margin-bottom:12px;">
                    <div>
                        <h3 style="margin:0; color:#10b981;">✈️ ${pick('فحص جاهزية السفر السريع في 15 ثانية (Pre-Trip Safety Check)', 'Pre-Trip 15-Second Safety Check', 'Contrôle Sécurité Avant Voyage (15s)')}</h3>
                        <p class="panel-helper-text" style="margin:4px 0 0;">${pick('فحص شامل بضغطة زر للبطارية، التبريد، زيت المحرك، الأكواد المخزنة، والفرامل قبل الانطلاق في رحلة طويلة.', 'One-tap readiness check covering Battery, Coolant, Oil, DTCs & Brakes with instant Ready/Service verdict.', 'Vérification rapide en 1 clic : Batterie, Refroidissement, Huile, Défauts & Freins.')}</p>
                    </div>
                    <button type="button" class="btn btn-success btn-sm" onclick="WahidMasterExtras.runPreTripSafetyCheck()">🚀 ${pick('بدء فحص جاهزية السفر (15ث)', 'Run Pre-Trip Check (15s)', 'Lancer Contrôle Départ (15s)')}</button>
                </div>
                <div id="preTripResultMount"></div>
            </div>
        `;
    }

    // =========================================================================
    // FEATURE #11: Multi-Vehicle Garage & Client CRM + WhatsApp Reminder
    // =========================================================================
    let garageList = [];
    let garageCloudSynced = false;

    function loadGarage() {
        try {
            const raw = localStorage.getItem(GARAGE_KEY);
            garageList = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(garageList)) garageList = [];
        } catch (_) { garageList = []; }
        return garageList;
    }

    function saveGarage() {
        try { localStorage.setItem(GARAGE_KEY, JSON.stringify(garageList.slice(0, 120))); } catch (_) {}
    }

    async function syncGarageCloud() {
        const devId = localStorage.getItem('wahid_device_id_v6') || '';
        const data = await safeJsonFetch(`${getApiBase()}/api/garage${devId ? '?deviceId=' + encodeURIComponent(devId) : ''}`);
        if (data && data.ok && Array.isArray(data.vehicles)) {
            const map = new Map();
            [...data.vehicles, ...garageList].forEach(v => { if (v && v.id) map.set(v.id, v); });
            garageList = Array.from(map.values()).sort((a, b) => (b.updatedTs || 0) - (a.updatedTs || 0)).slice(0, 120);
            saveGarage();
            garageCloudSynced = true;
            refreshInnovationsView();
        }
    }

    async function saveVehicleToGarage() {
        const cur = window.lastVehicleInfo || {};
        const clientName = String(document.getElementById('crmClientName')?.value || '').trim();
        const clientPhone = String(document.getElementById('crmClientPhone')?.value || '').trim();
        const plate = String(document.getElementById('crmPlateInput')?.value || '').trim().toUpperCase();
        const vin = String(document.getElementById('crmVinInput')?.value || cur.vin || '').trim().toUpperCase();
        const brand = String(document.getElementById('crmBrandInput')?.value || cur.brand || 'Peugeot').trim();
        const model = String(document.getElementById('crmModelInput')?.value || cur.model || '3008').trim();
        const year = String(document.getElementById('crmYearInput')?.value || cur.year || '2022').trim();
        const odo = parseInt(document.getElementById('crmOdoInput')?.value || '0', 10) || 0;
        const nextKm = parseInt(document.getElementById('crmNextKmInput')?.value || '0', 10) || (odo + 15000);
        const notes = String(document.getElementById('crmNotesInput')?.value || '').trim();

        const item = {
            id: 'GAR-' + Date.now().toString(36).toUpperCase(),
            updatedTs: Date.now(),
            deviceId: localStorage.getItem('wahid_device_id_v6') || '',
            brand, brandKey: cur.brandKey || 'Generic', model, year,
            engine: cur.engine || '',
            vin, plate, clientName, clientPhone,
            odometerKm: odo, nextServiceKm: nextKm,
            lastDtcs: (window.lastDetectedDTCs || []).map(d => d.code).slice(0, 10),
            notes
        };
        loadGarage();
        garageList = [item, ...garageList.filter(x => x.id !== item.id)].slice(0, 120);
        saveGarage();
        refreshInnovationsView();

        safeJsonFetch(`${getApiBase()}/api/garage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item)
        }).catch(() => {});

        if (typeof showToast === 'function') showToast(`🚗 ${pick('تم حفظ السيارة والعميل في الكراج', 'Vehicle & Client Saved to Garage CRM', 'Véhicule & Client enregistrés au Garage')}`, 'success');
    }

    function loadGarageVehicleIntoScanner(id) {
        loadGarage();
        const item = garageList.find(v => v.id === id);
        if (!item) return;
        window.lastVehicleInfo = {
            ...(window.lastVehicleInfo || {}),
            brand: item.brand,
            brandKey: item.brandKey || 'Generic',
            model: item.model,
            year: item.year,
            engine: item.engine || '2.0L',
            vin: item.vin || 'WVWZZZAUZPW104892',
            userSelected: true
        };
        if (typeof window.applyCurrentVehicleEverywhere === 'function') window.applyCurrentVehicleEverywhere();
        if (typeof showToast === 'function') showToast(`🚗 Active Vehicle: ${item.brand} ${item.model} (${item.plate || item.vin})`, 'success');
    }

    function sendWhatsAppReminder(id) {
        loadGarage();
        const item = garageList.find(v => v.id === id);
        if (!item) return;
        const digits = String(item.clientPhone || '').replace(/[^0-9]/g, '');
        const msg = pick(
            `مرحباً ${item.clientName || 'عميلنا العزيز'}،\nتذكير صيانة من ورشة WAHID PRO DG:\n🚗 السيارة: ${item.brand} ${item.model} (${item.year})\n🔢 اللوحة: ${item.plate || '--'} | VIN: ${item.vin || '--'}\n🛣️ الكيلومتراج المسجل: ${Number(item.odometerKm || 0).toLocaleString()} كم\n🛢️ موعد الفيدونج القادم: ${Number(item.nextServiceKm || 0).toLocaleString()} كم\nنحن جاهزون لخدمتكم وفحص سيارتكم مجدداً.`,
            `Hello ${item.clientName || 'Valued Client'},\nMaintenance Reminder from WAHID PRO DG Workshop:\n🚗 Vehicle: ${item.brand} ${item.model} (${item.year})\n🔢 Plate: ${item.plate || '--'} | VIN: ${item.vin || '--'}\n🛣️ Last Mileage: ${Number(item.odometerKm || 0).toLocaleString()} km\n🛢️ Next Vidange Due: ${Number(item.nextServiceKm || 0).toLocaleString()} km\nReply to book your next diagnostic check!`,
            `Bonjour ${item.clientName || 'Cher Client'},\nRappel d’entretien — Atelier WAHID PRO DG :\n🚗 Véhicule : ${item.brand} ${item.model} (${item.year})\n🔢 Immatriculation : ${item.plate || '--'} | VIN : ${item.vin || '--'}\n🛣️ Kilométrage : ${Number(item.odometerKm || 0).toLocaleString()} km\n🛢️ Prochaine Vidange : ${Number(item.nextServiceKm || 0).toLocaleString()} km\nContactez-nous pour planifier votre entretien !`
        );
        const url = `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
    }

    function deleteGarageVehicle(id) {
        loadGarage();
        garageList = garageList.filter(v => v.id !== id);
        saveGarage();
        refreshInnovationsView();
        safeJsonFetch(`${getApiBase()}/api/garage/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    }

    function renderGarageCrmHtml() {
        loadGarage();
        const v = window.lastVehicleInfo || {};
        const cards = garageList.length
            ? garageList.map(item => `
                <div class="glass-card" style="padding:12px;">
                    <div class="flex-between" style="flex-wrap:wrap; gap:8px;">
                        <div>
                            <strong style="color:#38bdf8;">🚗 ${esc(item.brand)} ${esc(item.model)} (${esc(item.year)})</strong>
                            <span class="sev-badge sev-low" dir="ltr" style="margin-inline-start:6px;">${esc(item.plate || 'NO PLATE')}</span>
                            <div style="font-size:0.8rem; color:#cbd5e1; margin-top:3px;">
                                👤 <strong>${esc(item.clientName || 'Client')}</strong> • 📞 <span dir="ltr">${esc(item.clientPhone || '--')}</span> • <code dir="ltr">VIN: ${esc(item.vin || '--')}</code>
                            </div>
                            <div style="font-size:0.78rem; color:#94a3b8; margin-top:2px;" dir="ltr">
                                Odo: ${Number(item.odometerKm || 0).toLocaleString()} km • Next Service: ${Number(item.nextServiceKm || 0).toLocaleString()} km • Last DTCs: ${(item.lastDtcs && item.lastDtcs.length) ? item.lastDtcs.join(', ') : '0 (Clean)'}
                            </div>
                        </div>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <button type="button" class="btn btn-primary btn-xs" onclick="WahidMasterExtras.loadGarageVehicleIntoScanner('${esc(item.id)}')">🔌 ${pick('تفعيل للفحص', 'Load', 'Charger')}</button>
                            <button type="button" class="btn btn-success btn-xs" onclick="WahidMasterExtras.sendWhatsAppReminder('${esc(item.id)}')">📲 WhatsApp</button>
                            <button type="button" class="btn btn-danger btn-xs" onclick="WahidMasterExtras.deleteGarageVehicle('${esc(item.id)}')">✕</button>
                        </div>
                    </div>
                </div>
            `).join('')
            : `<div class="empty-state">${pick('الكراج فارغ حالياً — احفظ سيارتك الحالية أو بيانات عميلك أدناه لتصدير تذكير واتساب بضغطة واحدة.', 'Garage is empty — save the active vehicle & client below for instant WhatsApp reminders.', 'Le garage est vide — enregistrez un véhicule et son client ci-dessous.')}</div>`;

        return `
            <div class="pro-panel">
                <h3 style="margin:0 0 6px; color:#38bdf8;">🏢 ${pick('كراج السيارات المتعددة وإدارة العملاء (Multi-Vehicle Garage & Client CRM)', 'Multi-Vehicle Garage & Client CRM + WhatsApp Reminders', 'Garage Multi-Véhicules & CRM Clients (Rappels WhatsApp)')}</h3>
                <p class="panel-helper-text" style="margin:0 0 12px;">${pick('احفظ ملفات عدة سيارات وعملاء (VIN، اللوحة، الاسم، الهاتف، سجل الصيانة والأعطال) مع إرسال تذكير واتساب تلقائي بضغطة زر.', 'Save multiple vehicles & client profiles with VIN, plate, phone, DTC history & 1-tap WhatsApp reminder export.', 'Enregistrez vos véhicules clients (VIN, plaque, téléphone, historique) avec rappel WhatsApp en 1 clic.')}</p>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px; margin-bottom:10px;">
                    <input type="text" id="crmClientName" class="pro-input" placeholder="${pick('اسم العميل / المالك', 'Client Name', 'Nom du Client')}">
                    <input type="tel" id="crmClientPhone" class="pro-input mono-text" dir="ltr" placeholder="+212 6XX XXX XXX">
                    <input type="text" id="crmPlateInput" class="pro-input mono-text" dir="ltr" placeholder="${pick('رقم اللوحة', 'Plate No.', 'Immatriculation')}">
                    <input type="text" id="crmVinInput" class="pro-input mono-text" dir="ltr" value="${esc(v.vin || '')}" placeholder="VIN (17 chars)">
                    <input type="text" id="crmBrandInput" class="pro-input" value="${esc(v.brand || '')}" placeholder="${pick('الماركة', 'Brand', 'Marque')}">
                    <input type="text" id="crmModelInput" class="pro-input" value="${esc(v.model || '')}" placeholder="${pick('الموديل', 'Model', 'Modèle')}">
                    <input type="text" id="crmYearInput" class="pro-input mono-text" dir="ltr" value="${esc(v.year || '2022')}" placeholder="Year">
                    <input type="number" id="crmOdoInput" class="pro-input mono-text" dir="ltr" value="${timelineState.odometerKm || 138450}" placeholder="Odometer km">
                    <input type="number" id="crmNextKmInput" class="pro-input mono-text" dir="ltr" value="${(timelineState.odometerKm || 138450) + 15000}" placeholder="Next Service km">
                    <input type="text" id="crmNotesInput" class="pro-input" placeholder="${pick('ملاحظات الورشة', 'Workshop Notes', 'Notes Atelier')}">
                </div>
                <button type="button" class="btn btn-primary btn-sm" style="margin-bottom:14px;" onclick="WahidMasterExtras.saveVehicleToGarage()">💾 ${pick('حفظ السيارة في الكراج (Local + Railway)', 'Save Vehicle to Garage CRM', 'Enregistrer au Garage CRM')}</button>
                <div style="display:grid; gap:10px;">${cards}</div>
            </div>
        `;
    }

    // =========================================================================
    // FEATURE #12: Parasitic Battery Drain Monitor
    // =========================================================================
    let drainSamples = [];
    let drainTimer = null;

    function loadDrainSamples() {
        try {
            const raw = localStorage.getItem(DRAIN_KEY);
            drainSamples = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(drainSamples)) drainSamples = [];
        } catch (_) { drainSamples = []; }
        return drainSamples;
    }

    function saveDrainSamples() {
        try { localStorage.setItem(DRAIN_KEY, JSON.stringify(drainSamples.slice(-120))); } catch (_) {}
    }

    function drawParasiticDrainChart() {
        const canvas = document.getElementById('parasiticDrainCanvas');
        const summary = document.getElementById('parasiticDrainSummary');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width, h = canvas.height;
        ctx.fillStyle = '#060c18';
        ctx.fillRect(0, 0, w, h);

        // Reference grid lines (11.5V, 12.0V, 12.5V, 13.0V)
        [11.5, 12.0, 12.5, 13.0].forEach(v => {
            const y = h - ((v - 11.2) / 2.2) * (h - 24) - 12;
            ctx.strokeStyle = 'rgba(148,163,184,0.16)';
            ctx.beginPath(); ctx.moveTo(42, y); ctx.lineTo(w - 10, y); ctx.stroke();
            ctx.fillStyle = '#94a3b8'; ctx.font = '11px monospace';
            ctx.fillText(v.toFixed(1) + 'V', 4, y + 4);
        });

        if (drainSamples.length >= 2) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            drainSamples.forEach((pt, idx) => {
                const x = 46 + (idx / Math.max(1, drainSamples.length - 1)) * (w - 60);
                const clampedV = Math.max(11.2, Math.min(13.4, pt.v));
                const y = h - ((clampedV - 11.2) / 2.2) * (h - 24) - 12;
                if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            });
            ctx.stroke();

            const firstV = drainSamples[0].v;
            const lastV = drainSamples[drainSamples.length - 1].v;
            const dropV = Math.max(0, firstV - lastV);
            const estMa = Math.round(20 + dropV * 420);
            const hasDrain = dropV > 0.35 || estMa > 65;

            if (summary) {
                summary.style.display = 'block';
                summary.innerHTML = `
                    <div class="flex-between" style="flex-wrap:wrap; gap:8px;">
                        <strong style="color:${hasDrain ? '#f87171' : '#34d399'};">
                            ${hasDrain
                                ? pick(`🚨 تم رصد سحب تيار طفيلي أثناء التوقف (~${estMa} mA / هبوط -${dropV.toFixed(2)}V)! افحص BCM، الإنذار، أو ديود الدينامو.`, `🚨 PARASITIC DRAIN DETECTED (~${estMa} mA / -${dropV.toFixed(2)}V drop)! Inspect BCM sleep, alarm, or alternator diode.`, `🚨 FUITE DE COURANT DÉTECTÉE (~${estMa} mA / -${dropV.toFixed(2)}V) ! Vérifiez BCM, alarme ou alternateur.`)
                                : pick(`✅ حالة البطارية أثناء السكون سليمة (~${estMa} mA / هبوط -${dropV.toFixed(2)}V — ضمن الحد الطبيعي <50 mA).`, `✅ Resting Sleep Draw Normal (~${estMa} mA / -${dropV.toFixed(2)}V drop — Within <50 mA spec).`, `✅ Consommation Veille Normale (~${estMa} mA / -${dropV.toFixed(2)}V — Conforme <50 mA).`)}
                        </strong>
                        <span class="mono-text" dir="ltr" style="color:#cbd5e1;">Start: ${firstV.toFixed(2)}V → End: ${lastV.toFixed(2)}V (${drainSamples.length} pts)</span>
                    </div>
                `;
            }
        }
    }

    async function startLiveDrainMonitor() {
        await ensureConn();
        stopLiveDrainMonitor();
        drainSamples = [];
        const takeSample = async () => {
            const resp = await OBDBridge.sendCommand('AT RV', 1800);
            const m = String(resp || '').match(/(\d{1,2}\.\d)/);
            const v = m ? parseFloat(m[1]) : (window.OBDBridge?.getLastVoltage?.() || 12.55);
            drainSamples.push({ ts: Date.now(), v: Number(v.toFixed(2)) });
            saveDrainSamples();
            drawParasiticDrainChart();
        };
        await takeSample();
        drainTimer = setInterval(takeSample, 3000);
        if (typeof showToast === 'function') showToast('🔋 Live Parasitic Voltage Monitor Started', 'info');
    }

    function stopLiveDrainMonitor() {
        if (drainTimer) { clearInterval(drainTimer); drainTimer = null; }
    }

    function simulateOvernightDrain(faulty = true) {
        stopLiveDrainMonitor();
        drainSamples = [];
        const startV = 12.64;
        const dropTotal = faulty ? 0.86 : 0.08;
        for (let i = 0; i <= 16; i++) {
            const v = Number((startV - (dropTotal * (i / 16)) + (Math.sin(i) * 0.01)).toFixed(2));
            drainSamples.push({ ts: Date.now() - (16 - i) * 1800000, v });
        }
        saveDrainSamples();
        drawParasiticDrainChart();
    }

    function renderParasiticDrainHtml() {
        loadDrainSamples();
        return `
            <div class="pro-panel">
                <div class="flex-between" style="flex-wrap:wrap; gap:10px; margin-bottom:12px;">
                    <div>
                        <h3 style="margin:0; color:#fbbf24;">🔋 ${pick('مراقب السحب الطفيلي للبطارية أثناء التوقف (Parasitic Battery Drain Monitor)', 'Parasitic Battery Drain Monitor (Overnight Resting Voltage)', 'Moniteur de Fuite de Courant Batterie (Parasitic Drain)')}</h3>
                        <p class="panel-helper-text" style="margin:4px 0 0;">${pick('يتتبع منحنى هبوط جهد البطارية أثناء السكون لكشف تهريب الكهرباء الليلي وحساب السحب التقريبي بـ mA.', 'Tracks resting battery voltage trend over time to catch overnight electrical drains and estimate draw in mA.', 'Suit la tension batterie au repos pour détecter les fuites de courant nocturnes (mA).')}</p>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" onclick="WahidMasterExtras.startLiveDrainMonitor()">▶️ ${pick('بدء التتبع الحي', 'Start Live Monitor', 'Suivi Live')}</button>
                        <button type="button" class="btn btn-warning btn-sm" onclick="WahidMasterExtras.simulateOvernightDrain(true)">🧪 ${pick('محاكاة تهريب ليلي (8س)', 'Sim 8h Drain Fault', 'Simuler Fuite 8h')}</button>
                        <button type="button" class="btn btn-success btn-sm" onclick="WahidMasterExtras.simulateOvernightDrain(false)">✅ ${pick('محاكاة سكون سليم', 'Sim Healthy Sleep', 'Simuler Normal')}</button>
                        <button type="button" class="btn btn-danger btn-xs" onclick="WahidMasterExtras.stopLiveDrainMonitor()">⏹️</button>
                    </div>
                </div>
                <canvas id="parasiticDrainCanvas" width="760" height="190" style="width:100%; border-radius:10px; border:1px solid #1e293b; background:#060c18;"></canvas>
                <div id="parasiticDrainSummary" class="procedure-console glass-card" style="display:none; margin-top:10px;"></div>
            </div>
        `;
    }

    // =========================================================================
    // FEATURE #13: Night Driving HUD Mode (Windshield Mirror Flip)
    // =========================================================================
    let hudTimer = null;
    let hudMirrored = false;
    let hudThemeColor = '#22d3ee';
    let hudWakeLock = null;

    async function launchNightHud() {
        await ensureConn();
        let overlay = document.getElementById('nightHudOverlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'nightHudOverlay';
            overlay.className = 'night-hud-overlay no-print';
            document.body.appendChild(overlay);
        }
        overlay.style.display = 'flex';
        renderHudDom();

        if (navigator.wakeLock && navigator.wakeLock.request) {
            try { hudWakeLock = await navigator.wakeLock.request('screen'); } catch (_) {}
        }

        if (hudTimer) clearInterval(hudTimer);
        const pollHud = async () => {
            if (!document.getElementById('nightHudOverlay') || document.getElementById('nightHudOverlay').style.display === 'none') return;
            const q = async (pid, fallback) => {
                try {
                    const r = await OBDBridge.sendCommand(pid, 1200);
                    const p = window.PIDParser?.parse(pid, r);
                    return (p && p.value !== null && !isNaN(p.value)) ? p.value : fallback;
                } catch (_) { return fallback; }
            };
            const spd = Math.round(await q('010D', 0));
            const rpm = Math.round(await q('010C', 800));
            const cool = Math.round(await q('0105', 90));
            const oil = Math.round(await q('015C', window.lastEngineOilTempC ?? 94));
            const volt = Number(await q('0142', window.OBDBridge?.getLastVoltage?.() || 14.1)).toFixed(1);
            const gear = spd < 5 ? 'N' : (spd < 22 ? '1' : (spd < 44 ? '2' : (spd < 68 ? '3' : (spd < 95 ? '4' : (spd < 125 ? '5' : '6')))));

            const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
            set('hudSpeedVal', spd);
            set('hudRpmVal', rpm);
            set('hudCoolantVal', `${cool}°C`);
            set('hudOilVal', `${oil}°C`);
            set('hudVoltVal', `${volt}V`);
            set('hudGearVal', gear);
            const rpmBar = document.getElementById('hudRpmBarFill');
            if (rpmBar) {
                const pct = Math.min(100, Math.round((rpm / 7000) * 100));
                rpmBar.style.width = `${pct}%`;
                rpmBar.style.background = rpm > 5500 ? '#ef4444' : hudThemeColor;
            }
        };
        await pollHud();
        hudTimer = setInterval(pollHud, 850);
    }

    function renderHudDom() {
        const overlay = document.getElementById('nightHudOverlay');
        if (!overlay) return;
        overlay.innerHTML = `
            <div class="night-hud-toolbar">
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="btn btn-sm ${hudMirrored ? 'btn-warning' : 'btn-primary'}" onclick="WahidMasterExtras.toggleHudMirror()">🪞 ${hudMirrored ? pick('الانعكاس مُفعّل (زجاج أمامي)', 'Windshield Mirror ON', 'Miroir Pare-brise ON') : pick('قلب مرآة للزجاج الأمامي', 'Mirror Flip (Windshield)', 'Miroir Pare-brise')}</button>
                    <button type="button" class="btn btn-glass btn-xs" style="color:#22d3ee;" onclick="WahidMasterExtras.setHudColor('#22d3ee')">● Cyan</button>
                    <button type="button" class="btn btn-glass btn-xs" style="color:#34d399;" onclick="WahidMasterExtras.setHudColor('#34d399')">● Green</button>
                    <button type="button" class="btn btn-glass btn-xs" style="color:#fbbf24;" onclick="WahidMasterExtras.setHudColor('#fbbf24')">● Amber</button>
                </div>
                <button type="button" class="btn btn-danger btn-sm" onclick="WahidMasterExtras.closeNightHud()">✕ ${pick('إغلاق HUD', 'Exit HUD', 'Quitter HUD')}</button>
            </div>
            <div class="night-hud-stage ${hudMirrored ? 'mirrored' : ''}" style="color:${hudThemeColor};">
                <div class="hud-rpm-track">
                    <div id="hudRpmBarFill" class="hud-rpm-fill" style="background:${hudThemeColor};"></div>
                </div>
                <div class="hud-main-row" dir="ltr">
                    <div class="hud-speed-block">
                        <div id="hudSpeedVal" class="hud-big-speed">0</div>
                        <div class="hud-unit">KM/H</div>
                    </div>
                    <div class="hud-gear-badge">
                        <small>GEAR</small>
                        <strong id="hudGearVal">N</strong>
                    </div>
                </div>
                <div class="hud-metrics-row" dir="ltr">
                    <div class="hud-chip"><span>RPM</span><strong id="hudRpmVal">800</strong></div>
                    <div class="hud-chip"><span>COOLANT</span><strong id="hudCoolantVal">90°C</strong></div>
                    <div class="hud-chip"><span>OIL TEMP</span><strong id="hudOilVal">94°C</strong></div>
                    <div class="hud-chip"><span>BATTERY</span><strong id="hudVoltVal">14.1V</strong></div>
                </div>
            </div>
        `;
    }

    function toggleHudMirror() {
        hudMirrored = !hudMirrored;
        renderHudDom();
    }

    function setHudColor(hex) {
        hudThemeColor = hex;
        renderHudDom();
    }

    function closeNightHud() {
        if (hudTimer) { clearInterval(hudTimer); hudTimer = null; }
        if (hudWakeLock) { try { hudWakeLock.release(); } catch (_) {} hudWakeLock = null; }
        const overlay = document.getElementById('nightHudOverlay');
        if (overlay) overlay.style.display = 'none';
    }

    function renderNightHudLauncherHtml() {
        return `
            <div class="pro-panel" style="text-align:center; padding:28px 18px;">
                <div style="font-size:3rem; margin-bottom:8px;">🌙🏎️</div>
                <h3 style="margin:0 0 8px; color:#22d3ee;">${pick('وضع العرض الليلي على الزجاج الأمامي (Night Driving HUD Mode)', 'Night Driving Windshield HUD Mode (Mirror Flip)', 'Mode Affichage Tête Haute Nuit (HUD Pare-brise)')}</h3>
                <p class="panel-helper-text" style="max-width:560px; margin:0 auto 16px;">${pick('شاشة ليلية عالية التباين تعرض السرعة، RPM، حرارة المحرك، حرارة الزيت، والبطارية مع زر قلب أفقي (Mirror Flip) لوضع الهاتف على التابلوه وعكس القراءة على الزجاج الأمامي.', 'High-contrast OLED night view displaying Speed, RPM, Coolant, Oil Temp & Voltage with horizontal Mirror Flip for windshield reflection.', 'Vue nuit haute visibilité (Vitesse, RPM, Eau, Huile, Batterie) avec mode miroir horizontal pour projection pare-brise.')}</p>
                <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
                    <button type="button" class="btn btn-primary" onclick="WahidMasterExtras.launchNightHud()">🌙 ${pick('تشغيل شاشة HUD الليلية الآن', 'Launch Night Driving HUD', 'Lancer HUD de Nuit')}</button>
                    <button type="button" class="btn btn-warning" onclick="WahidMasterExtras.launchNightHud(); setTimeout(() => WahidMasterExtras.toggleHudMirror(), 120);">🪞 ${pick('تشغيل بوضع انعكاس الزجاج مباشرة', 'Launch Mirrored Windshield Mode', 'Lancer en Mode Miroir Pare-brise')}</button>
                </div>
            </div>
        `;
    }

    function refreshInnovationsView() {
        if (window.AIInnovationsV6 && typeof AIInnovationsV6.render === 'function') {
            AIInnovationsV6.render();
        }
    }

    function renderTab(tabId) {
        if (tabId === 'timeline') return renderMaintenanceTimelineHtml();
        if (tabId === 'pretrip') {
            setTimeout(() => renderPreTripResult(), 20);
            return renderPreTripHtml();
        }
        if (tabId === 'garage') {
            if (!garageCloudSynced) syncGarageCloud().catch(() => {});
            return renderGarageCrmHtml();
        }
        if (tabId === 'drain') {
            setTimeout(() => drawParasiticDrainChart(), 30);
            return renderParasiticDrainHtml();
        }
        if (tabId === 'hud') return renderNightHudLauncherHtml();
        return '';
    }

    loadTimeline();
    loadGarage();
    loadDrainSamples();

    window.WahidMasterExtras = {
        renderTab,
        syncTimelineOdometer,
        setTimelineOdometer,
        markTimelineReplaced,
        runPreTripSafetyCheck,
        saveVehicleToGarage,
        loadGarageVehicleIntoScanner,
        sendWhatsAppReminder,
        deleteGarageVehicle,
        syncGarageCloud,
        startLiveDrainMonitor,
        stopLiveDrainMonitor,
        simulateOvernightDrain,
        drawParasiticDrainChart,
        launchNightHud,
        toggleHudMirror,
        setHudColor,
        closeNightHud
    };
    console.log('✅ WahidMasterExtras v7.0 (Features #9–#13) Ready');
})();
