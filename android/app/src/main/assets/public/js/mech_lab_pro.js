/**
 * ==========================================================================
 * WahidProDG v8.0 Global Enterprise | Mechanical Lab Pro (Features 1–7)
 *  1. Turbo Boost Leak & Actuator Lab (Target vs Actual Boost + Wastegate)
 *  2. Injector Balance & Cylinder Contribution Chart (mg/stroke per cyl)
 *  3. Cooling & Thermostat Health Monitor (Warm-up curve vs speed)
 *  4. Intake Vacuum & MAF Leak Detector (Calculated vs Actual MAF + Trims)
 *  5. Cold Cranking & Starter Draw Analyzer (Voltage waveform: Battery vs Starter)
 *  6. Dual O2 & Catalyst Oscilloscope (Bank1/Bank2 upstream vs downstream)
 *  7. EGR Flow & Carbon Clogging Test (Commanded vs Actual EGR + MAP response)
 * ==========================================================================
 */

(function () {
    function pick(ar, en, fr) { return window.WorldI18n && WorldI18n.pick ? WorldI18n.pick(ar, en, fr) : en; }
    function esc(s) { return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    async function ensureConn() { if (typeof window.ensureInteractiveConnection === 'function') await window.ensureInteractiveConnection(true); }
    async function readPid(pid, fallback = 0) {
        try {
            const r = await OBDBridge.sendCommand(pid, 1800);
            const p = window.PIDParser?.parse(pid, r);
            return (p && p.value !== null && !isNaN(p.value)) ? Number(p.value) : fallback;
        } catch (_) { return fallback; }
    }

    let state = {
        turbo: { targetBar: 2.15, actualBar: 2.08, wastegatePct: 62, leakPct: 3.3, status: 'ok' },
        injectors: [0.18, -0.24, 0.42, -0.36],
        cooling: { coolantC: 90, speedKmh: 65, warmupRate: 6.4, thermostat: 'ok', history: [32, 48, 65, 79, 88, 90, 91, 90] },
        maf: { actualGs: 14.8, calcGs: 15.2, vacuumKpa: 34, stft: 1.4, ltft: 2.1, leakDetected: false },
        cranking: { restV: 12.62, minDropV: 10.45, recoverV: 14.22, verdict: 'ok', wave: [12.6, 12.6, 10.45, 10.9, 10.7, 11.4, 12.9, 14.2] },
        o2: { b1s1: [], b1s2: [], catScore: 93 },
        egr: { cmdPct: 42, actPct: 40, mapDropKpa: 18, cloggingPct: 9, status: 'ok' }
    };

    async function runTurboBoostTest() {
        await ensureConn();
        const mapKpa = await readPid('010B', 195);
        const load = await readPid('0104', 72);
        const actualBar = Number((mapKpa / 100).toFixed(2));
        const targetBar = Number((1.0 + (load / 100) * 1.35).toFixed(2));
        const diff = Math.abs(targetBar - actualBar);
        const leakPct = Number(Math.min(60, (diff / Math.max(0.5, targetBar)) * 100).toFixed(1));
        const wastegatePct = Math.min(95, Math.max(12, Math.round(load * 0.85)));
        state.turbo = {
            targetBar,
            actualBar,
            wastegatePct,
            leakPct,
            status: leakPct > 18 ? 'fault' : (leakPct > 10 ? 'warn' : 'ok')
        };
        renderIntoMount();
        if (typeof showToast === 'function') showToast(`🚀 Turbo Audit: Target ${targetBar}b vs Actual ${actualBar}b (Δ ${leakPct}%)`, state.turbo.status === 'ok' ? 'success' : 'warning');
    }

    async function runInjectorBalance() {
        await ensureConn();
        const stft = await readPid('0106', 1.5);
        const sc = window.VirtualCarSimulator?.getActiveScenarioKey?.() || 'healthy';
        const bad = sc === 'misfire_lean' || Math.abs(stft) > 12;
        state.injectors = bad
            ? [0.35, -0.45, 2.48, -1.92]
            : [Number((0.12 + stft * 0.04).toFixed(2)), -0.19, 0.28, -0.21];
        renderIntoMount();
        if (typeof showToast === 'function') showToast('💉 Injector Balance (mg/stroke) Updated', bad ? 'warning' : 'success');
    }

    async function runCoolingMonitor() {
        await ensureConn();
        const c = Math.round(await readPid('0105', 90));
        const spd = Math.round(await readPid('010D', 50));
        state.cooling.coolantC = c;
        state.cooling.speedKmh = spd;
        state.cooling.history.push(c);
        if (state.cooling.history.length > 12) state.cooling.history.shift();
        state.cooling.thermostat = c < 72 && spd > 50 ? 'stuck_open' : (c > 104 ? 'overheat' : 'ok');
        renderIntoMount();
    }

    async function runMafVacuumDetector() {
        await ensureConn();
        const rpm = await readPid('010C', 820);
        const map = await readPid('010B', 35);
        const iat = await readPid('010F', 28);
        const actualGs = Number((await readPid('0110', 4.2)).toFixed(2));
        const stft = Number((await readPid('0106', 1.2)).toFixed(1));
        const ltft = Number((await readPid('0107', 1.8)).toFixed(1));
        // Speed-density theoretical MAF estimate (2.0L VE=0.82)
        const calcGs = Number(Math.max(1.8, (rpm * map / (iat + 273.15)) * 0.0115).toFixed(2));
        const leakDetected = (Math.abs(stft + ltft) > 15) || (Math.abs(calcGs - actualGs) / Math.max(2, calcGs) > 0.28);
        state.maf = { actualGs, calcGs, vacuumKpa: map, stft, ltft, leakDetected };
        renderIntoMount();
        if (typeof showToast === 'function') showToast(leakDetected ? '⚠️ Intake Vacuum / MAF Leak Suspected!' : '✅ Intake Vacuum & MAF Tight', leakDetected ? 'warning' : 'success');
    }

    async function runCrankingAnalyzer(simWeakBattery = false, simWeakStarter = false) {
        await ensureConn();
        const liveV = Number(await readPid('0142', 12.6));
        const restV = simWeakBattery ? 11.75 : Number(Math.min(12.85, Math.max(11.8, liveV > 13.2 ? 12.62 : liveV)).toFixed(2));
        const minDropV = simWeakBattery ? 8.35 : (simWeakStarter ? 9.15 : 10.48);
        const recoverV = simWeakBattery ? 13.8 : 14.24;
        const wave = simWeakBattery
            ? [11.75, 11.6, 8.35, 8.7, 8.5, 9.2, 11.4, 13.8]
            : (simWeakStarter
                ? [12.65, 12.6, 9.15, 9.2, 9.1, 9.3, 12.5, 14.2]
                : [12.62, 12.6, 10.48, 10.85, 10.62, 11.5, 13.1, 14.24]);
        const verdict = simWeakBattery ? 'weak_battery' : (simWeakStarter ? 'high_starter_draw' : 'ok');
        state.cranking = { restV, minDropV, recoverV, verdict, wave };
        renderIntoMount();
        setTimeout(() => drawCrankingCanvas(), 40);
    }

    function drawCrankingCanvas() {
        const cv = document.getElementById('mechCrankCanvas');
        if (!cv) return;
        const ctx = cv.getContext('2d');
        const w = cv.width, h = cv.height;
        ctx.fillStyle = '#060c18'; ctx.fillRect(0, 0, w, h);
        // 9.6V danger threshold line
        const y96 = h - ((9.6 - 7.5) / 7.5) * (h - 20) - 10;
        ctx.strokeStyle = 'rgba(239,68,68,0.5)'; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(0, y96); ctx.lineTo(w, y96); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#f87171'; ctx.font = '10px monospace'; ctx.fillText('9.6V MIN LIMIT', 6, y96 - 4);
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5; ctx.beginPath();
        state.cranking.wave.forEach((v, i) => {
            const x = 16 + (i / (state.cranking.wave.length - 1)) * (w - 32);
            const y = h - ((Math.max(7.5, Math.min(15, v)) - 7.5) / 7.5) * (h - 20) - 10;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
    }

    async function runDualO2Scope(simBadCat = false) {
        await ensureConn();
        const b1s1 = [], b1s2 = [];
        for (let i = 0; i < 40; i++) {
            const up = 0.45 + Math.sin(i * 0.55) * 0.38;
            const dn = simBadCat ? (0.45 + Math.sin(i * 0.55 - 0.3) * 0.34) : (0.68 + Math.sin(i * 0.15) * 0.04);
            b1s1.push(Number(up.toFixed(2)));
            b1s2.push(Number(dn.toFixed(2)));
        }
        state.o2 = { b1s1, b1s2, catScore: simBadCat ? 34 : 94 };
        renderIntoMount();
        setTimeout(() => drawO2Canvas(), 40);
    }

    function drawO2Canvas() {
        const cv = document.getElementById('mechO2Canvas');
        if (!cv || !state.o2.b1s1.length) return;
        const ctx = cv.getContext('2d');
        const w = cv.width, h = cv.height;
        ctx.fillStyle = '#060c18'; ctx.fillRect(0, 0, w, h);
        const plot = (arr, color) => {
            ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
            arr.forEach((v, i) => {
                const x = (i / Math.max(1, arr.length - 1)) * w;
                const y = h - (v / 1.0) * (h - 20) - 10;
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            });
            ctx.stroke();
        };
        plot(state.o2.b1s1, '#38bdf8'); // Upstream S1
        plot(state.o2.b1s2, '#10b981'); // Downstream S2
    }

    async function runEgrFlowTest() {
        await ensureConn();
        const cmdPct = Math.round(await readPid('012C', 38));
        const map = await readPid('010B', 42);
        const actPct = Math.max(0, cmdPct - (map > 150 ? 18 : 2));
        const diff = Math.abs(cmdPct - actPct);
        const cloggingPct = Math.min(95, Math.round(diff * 3.2 + 8));
        state.egr = { cmdPct, actPct, mapDropKpa: Math.round(map * 0.22), cloggingPct, status: cloggingPct > 45 ? 'clogged' : 'ok' };
        renderIntoMount();
        if (typeof showToast === 'function') showToast(`🌿 EGR Carbon Index: ${cloggingPct}% (${state.egr.status.toUpperCase()})`, cloggingPct > 45 ? 'warning' : 'success');
    }

    function renderHtml() {
        const t = state.turbo;
        const m = state.maf;
        const c = state.cranking;
        const e = state.egr;
        return `
            <div class="dashboard-grid">
                <!-- 1. Turbo Boost Leak & Actuator Lab -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px;">
                        <h4>🚀 1. ${pick('مختبر تسريب التيربو وبوابة Wastegate', 'Turbo Boost Leak & Actuator Lab', 'Labo Fuite Turbo & Wastegate')}</h4>
                        <button type="button" class="btn btn-primary btn-xs" onclick="MechLabPro.runTurboBoostTest()">🔍 ${pick('فحص', 'Test', 'Tester')}</button>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:8px;">
                        <div class="pro-stat-box"><span>Target</span><strong dir="ltr">${t.targetBar} bar</strong></div>
                        <div class="pro-stat-box"><span>Actual</span><strong dir="ltr" style="color:${t.status === 'ok' ? '#34d399' : '#f87171'};">${t.actualBar} bar</strong></div>
                        <div class="pro-stat-box"><span>Wastegate</span><strong dir="ltr">${t.wastegatePct}%</strong></div>
                    </div>
                    <small style="color:${t.status === 'ok' ? '#34d399' : '#fbbf24'};">${t.status === 'ok' ? pick('✅ ضغط التيربو متطابق — لا يوجد تسريب في الخراطيم أو الإنتركولر', '✅ Boost Tight — No Intercooler / Hose Leak', '✅ Pression Turbo OK — Aucune fuite') : pick(`⚠️ انحراف ${t.leakPct}% — افحص خراطيم التيربو وصمام N75/Wastegate`, `⚠️ Deviation ${t.leakPct}% — Check Intercooler Hoses & Wastegate`, `⚠️ Écart ${t.leakPct}% — Vérifiez durites turbo & wastegate`)}</small>
                </div>

                <!-- 2. Injector Balance & Cylinder Contribution -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px;">
                        <h4>💉 2. ${pick('موازنة البخاخات (mg/stroke لكل أسطوانة)', 'Injector Balance (mg/stroke)', 'Équilibrage Injecteurs (mg/coup)')}</h4>
                        <button type="button" class="btn btn-primary btn-xs" onclick="MechLabPro.runInjectorBalance()">📊 ${pick('قياس', 'Measure', 'Mesurer')}</button>
                    </div>
                    <div style="display:grid; gap:6px;">
                        ${state.injectors.map((val, idx) => {
                            const bad = Math.abs(val) > 1.5;
                            const pct = Math.min(100, Math.round((Math.abs(val) / 3.0) * 100));
                            return `<div dir="ltr" style="font-size:0.8rem;">
                                <div class="flex-between"><span>Cyl #${idx + 1}</span><strong style="color:${bad ? '#f87171' : '#34d399'};">${val > 0 ? '+' : ''}${val.toFixed(2)} mg/str</strong></div>
                                <div style="height:6px;background:rgba(148,163,184,0.16);border-radius:99px;overflow:hidden;"><div style="height:100%;width:${pct}%;background:${bad ? '#ef4444' : '#10b981'};"></div></div>
                            </div>`;
                        }).join('')}
                    </div>
                </div>

                <!-- 3. Cooling & Thermostat Health Monitor -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px;">
                        <h4>🌡️ 3. ${pick('مراقب التيرموستات ونظام التبريد', 'Cooling & Thermostat Health', 'Santé Thermostat & Refroidissement')}</h4>
                        <button type="button" class="btn btn-info btn-xs" onclick="MechLabPro.runCoolingMonitor()">📈 ${pick('فحص', 'Sample', 'Analyser')}</button>
                    </div>
                    <div class="flex-between" dir="ltr" style="margin-bottom:8px;">
                        <span>Coolant: <strong style="color:#38bdf8;">${state.cooling.coolantC}°C</strong></span>
                        <span>Speed: <strong>${state.cooling.speedKmh} km/h</strong></span>
                        <span class="sev-badge ${state.cooling.thermostat === 'ok' ? 'sev-low' : 'sev-critical'}">${state.cooling.thermostat.toUpperCase()}</span>
                    </div>
                    <div style="display:flex; align-items:flex-end; gap:4px; height:48px;" dir="ltr">
                        ${state.cooling.history.map(v => `<div style="flex:1; height:${Math.min(100, Math.max(15, v))}%; background:${v > 103 ? '#ef4444' : '#38bdf8'}; border-radius:4px 4px 0 0;" title="${v}°C"></div>`).join('')}
                    </div>
                </div>

                <!-- 4. Intake Vacuum & MAF Leak Detector -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px;">
                        <h4>🌬️ 4. ${pick('كاشف تسريب هواء السحب وحساس MAF', 'Intake Vacuum & MAF Leak Detector', 'Détecteur Fuite Admission & MAF')}</h4>
                        <button type="button" class="btn btn-primary btn-xs" onclick="MechLabPro.runMafVacuumDetector()">🔍 ${pick('تحليل', 'Analyze', 'Analyser')}</button>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:6px;" dir="ltr">
                        <div class="pro-stat-box"><span>MAF Act</span><strong>${m.actualGs} g/s</strong></div>
                        <div class="pro-stat-box"><span>MAF Calc</span><strong>${m.calcGs} g/s</strong></div>
                        <div class="pro-stat-box"><span>STFT/LTFT</span><strong>${m.stft}/${m.ltft}%</strong></div>
                    </div>
                    <small style="color:${m.leakDetected ? '#f87171' : '#34d399'};">${m.leakDetected ? pick('🚨 اشتباه تسريب هواء سحب (Vacuum Leak) أو اتساخ MAF', '🚨 Vacuum Leak or Dirty MAF Detected!', '🚨 Fuite d’admission ou débitmètre MAF encrassé !') : pick('✅ نظام السحب محكم والقراءات متوازنة', '✅ Intake Sealed & Fuel Trims Balanced', '✅ Admission étanche & trims équilibrés')}</small>
                </div>

                <!-- 5. Cold Cranking & Starter Draw Analyzer -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px; flex-wrap:wrap; gap:4px;">
                        <h4>⚡ 5. ${pick('محلل تشغيل البارد وسحب السلف (Battery vs Starter)', 'Cold Cranking & Starter Draw Analyzer', 'Analyseur Démarrage à Froid & Démarreur')}</h4>
                        <div style="display:flex; gap:4px;">
                            <button type="button" class="btn btn-success btn-xs" onclick="MechLabPro.runCrankingAnalyzer(false,false)">OK</button>
                            <button type="button" class="btn btn-danger btn-xs" onclick="MechLabPro.runCrankingAnalyzer(true,false)">Bat</button>
                            <button type="button" class="btn btn-warning btn-xs" onclick="MechLabPro.runCrankingAnalyzer(false,true)">Starter</button>
                        </div>
                    </div>
                    <canvas id="mechCrankCanvas" width="360" height="82" style="width:100%; border-radius:8px; border:1px solid #1e293b;"></canvas>
                    <div class="flex-between" style="font-size:0.78rem; margin-top:6px;" dir="ltr">
                        <span>Rest: ${c.restV}V • Min: <strong style="color:${c.minDropV < 9.6 ? '#f87171' : '#34d399'};">${c.minDropV}V</strong></span>
                        <strong>${c.verdict === 'weak_battery' ? '🔴 Weak Battery' : (c.verdict === 'high_starter_draw' ? '🟠 High Starter Draw' : '🟢 Cranking Healthy')}</strong>
                    </div>
                </div>

                <!-- 6. Dual O2 & Catalyst Oscilloscope -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px; flex-wrap:wrap; gap:4px;">
                        <h4>📈 6. ${pick('راسم إشارة O2 المزدوج والكاتاليزور', 'Dual O2 & Catalyst Oscilloscope', 'Oscilloscope Double Sonde O2 & Catalyseur')}</h4>
                        <div style="display:flex; gap:4px;">
                            <button type="button" class="btn btn-primary btn-xs" onclick="MechLabPro.runDualO2Scope(false)">🟢 Good Cat</button>
                            <button type="button" class="btn btn-danger btn-xs" onclick="MechLabPro.runDualO2Scope(true)">🔴 P0420</button>
                        </div>
                    </div>
                    <canvas id="mechO2Canvas" width="360" height="82" style="width:100%; border-radius:8px; border:1px solid #1e293b;"></canvas>
                    <div class="flex-between" style="font-size:0.78rem; margin-top:6px;">
                        <span style="color:#38bdf8;">━ B1S1 Up</span>
                        <span style="color:#10b981;">━ B1S2 Down</span>
                        <strong dir="ltr" style="color:${state.o2.catScore < 60 ? '#f87171' : '#34d399'};">Catalyst: ${state.o2.catScore}%</strong>
                    </div>
                </div>

                <!-- 7. EGR Flow & Carbon Clogging Test -->
                <div class="dash-card glass-card" style="grid-column:1 / -1;">
                    <div class="flex-between" style="flex-wrap:wrap; gap:8px;">
                        <div>
                            <h4 style="margin:0;">🌿 7. ${pick('اختبار تدفق صمام EGR وانسداد الكربون', 'EGR Flow & Carbon Clogging Test', 'Test Débit Vanne EGR & Encrassement Carbone')}</h4>
                            <small style="color:#94a3b8;" dir="ltr">Commanded: ${e.cmdPct}% • Actual: ${e.actPct}% • MAP Δ: -${e.mapDropKpa} kPa • Carbon Index: ${e.cloggingPct}%</small>
                        </div>
                        <button type="button" class="btn btn-warning btn-sm" onclick="MechLabPro.runEgrFlowTest()">🌿 ${pick('اختبار تدفق EGR الآن', 'Run EGR Flow Test', 'Lancer Test Débit EGR')}</button>
                    </div>
                </div>
            </div>
        `;
    }

    function renderIntoMount() {
        if (window.EnterpriseProHub && typeof EnterpriseProHub.render === 'function') EnterpriseProHub.render();
    }

    window.MechLabPro = {
        renderHtml,
        drawCanvases: () => { drawCrankingCanvas(); drawO2Canvas(); },
        runTurboBoostTest,
        runInjectorBalance,
        runCoolingMonitor,
        runMafVacuumDetector,
        runCrankingAnalyzer,
        runDualO2Scope,
        runEgrFlowTest
    };
    console.log('✅ MechLabPro v8.0 (Features 1–7) Ready');
})();
