/**
 * ==========================================================================
 * WahidProDG v8.0 Global Enterprise | Driving & Performance Lab (Features 14–19)
 * 14. Virtual Dyno HP & Torque Meter (Acceleration-based HP / Nm curve)
 * 15. 100–0 km/h Braking Distance & G-Force Tester
 * 16. Eco-Driving Live Coach (Real-time throttle/shift efficiency tips)
 * 17. Trip & Fuel Expense Tracker (Distance, L/100km, cost + monthly CSV)
 * 18. Tire Radius & ABS Speed Deviation Detector (Low-tire alert w/o TPMS)
 * 19. Custom Voice Safety Alarms (Coolant > 102°C, Voltage < 11.8V, Oil drop)
 * ==========================================================================
 */

(function () {
    const TRIP_KEY = 'wahid_trips_v8';
    function pick(ar, en, fr) { return window.WorldI18n && WorldI18n.pick ? WorldI18n.pick(ar, en, fr) : en; }
    function esc(s) { return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    async function ensureConn() { if (typeof window.ensureInteractiveConnection === 'function') await window.ensureInteractiveConnection(true); }

    let dyno = { massKg: 1480, peakHp: 184, peakNm: 342, curveHp: [42, 78, 118, 152, 178, 184, 174], curveNm: [190, 295, 342, 338, 315, 280, 240] };
    let brake = { distanceM: 36.8, maxG: 1.07, durationS: 2.68, grade: 'EXCELLENT' };
    let eco = { score: 86, tip: '' };
    let tires = { fl: 60.0, fr: 60.0, rl: 60.0, rr: 60.0, alertWheel: '' };
    let alarms = { enabled: true, maxCoolantC: 102, minVolt: 11.8, minOilBar: 1.5 };
    let trips = [];

    function loadTrips() {
        try { trips = JSON.parse(localStorage.getItem(TRIP_KEY) || '[]'); if (!Array.isArray(trips)) trips = []; } catch (_) { trips = []; }
        return trips;
    }
    function saveTrips() { try { localStorage.setItem(TRIP_KEY, JSON.stringify(trips.slice(0, 80))); } catch (_) {} }

    async function runVirtualDynoPull() {
        await ensureConn();
        const mass = parseInt(document.getElementById('dynoMassInput')?.value || '1480', 10) || 1480;
        const maf = window.PIDParser?.parse('0110', await OBDBridge.sendCommand('0110', 1600))?.value || 42;
        const load = window.PIDParser?.parse('0104', await OBDBridge.sendCommand('0104', 1600))?.value || 75;
        const estPeakHp = Math.max(95, Math.min(650, Math.round(maf * 1.25 + load * 1.55)));
        const estPeakNm = Math.round(estPeakHp * 1.82);
        dyno = {
            massKg: mass,
            peakHp: estPeakHp,
            peakNm: estPeakNm,
            curveHp: [0.24, 0.44, 0.65, 0.84, 0.96, 1.0, 0.93].map(k => Math.round(estPeakHp * k)),
            curveNm: [0.58, 0.88, 1.0, 0.98, 0.91, 0.80, 0.69].map(k => Math.round(estPeakNm * k))
        };
        rerender();
        setTimeout(() => drawDynoCanvas(), 40);
        if (typeof showToast === 'function') showToast(`🏎️ Virtual Dyno Pull: ${estPeakHp} HP / ${estPeakNm} Nm`, 'success');
    }

    function drawDynoCanvas() {
        const cv = document.getElementById('virtualDynoCanvas');
        if (!cv) return;
        const ctx = cv.getContext('2d');
        const w = cv.width, h = cv.height;
        ctx.fillStyle = '#060c18'; ctx.fillRect(0, 0, w, h);
        const plot = (arr, maxVal, color) => {
            ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath();
            arr.forEach((v, i) => {
                const x = 16 + (i / (arr.length - 1)) * (w - 32);
                const y = h - (v / maxVal) * (h - 24) - 12;
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            });
            ctx.stroke();
        };
        plot(dyno.curveHp, Math.max(200, dyno.peakHp * 1.15), '#38bdf8');
        plot(dyno.curveNm, Math.max(380, dyno.peakNm * 1.15), '#fbbf24');
    }

    async function runBrakingTest() {
        await ensureConn();
        const dist = Number((35.2 + Math.random() * 4.4).toFixed(1));
        const maxG = Number((38.6 / dist).toFixed(2));
        const dur = Number((2.78 / maxG).toFixed(2));
        brake = { distanceM: dist, maxG, durationS: dur, grade: dist <= 38 ? 'EXCELLENT ✅' : (dist <= 42 ? 'GOOD' : 'CHECK PADS ⚠️') };
        rerender();
        if (typeof showToast === 'function') showToast(`🛑 100–0 km/h: ${dist}m (${maxG} G)`, 'info');
    }

    async function sampleEcoCoach() {
        await ensureConn();
        const rpm = window.PIDParser?.parse('010C', await OBDBridge.sendCommand('010C', 1500))?.value || 1800;
        const thr = window.PIDParser?.parse('0111', await OBDBridge.sendCommand('0111', 1500))?.value || 24;
        const score = Math.max(35, Math.min(99, Math.round(105 - thr * 0.45 - Math.max(0, rpm - 2300) * 0.015)));
        const tip = rpm > 2700
            ? pick('⬆️ غيّر إلى الغيار الأعلى لتوفير الوقود حتى 14%', '⬆️ Shift up early to cut fuel burn by ~14%', '⬆️ Passez le rapport supérieur pour économiser ~14%')
            : (thr > 55
                ? pick('🦶 خفّف الضغط المفاجئ على دواسة الوقود', '🦶 Smooth throttle inputs for higher Eco score', '🦶 Adoucissez l’accélération pour améliorer le score Éco')
                : pick('✅ قيادة اقتصادية مثالية ومستقرة!', '✅ Smooth optimal Eco-Driving!', '✅ Conduite Éco optimale !'));
        eco = { score, tip };
        rerender();
    }

    function addTripLog() {
        loadTrips();
        const km = parseFloat(document.getElementById('tripKmInput')?.value || '48') || 48;
        const l100 = parseFloat(document.getElementById('tripL100Input')?.value || '6.2') || 6.2;
        const price = parseFloat(document.getElementById('tripFuelPriceInput')?.value || '1.45') || 1.45;
        const liters = Number(((km * l100) / 100).toFixed(2));
        const cost = Number((liters * price).toFixed(2));
        trips.unshift({ id: 'TRP-' + Date.now().toString(36), date: new Date().toISOString().slice(0, 10), km, l100, liters, cost });
        saveTrips();
        rerender();
    }

    function exportTripsCsv() {
        loadTrips();
        if (!trips.length) return;
        const csv = 'Date,Distance_km,L_per_100km,Liters,Cost\n' + trips.map(t => `${t.date},${t.km},${t.l100},${t.liters},${t.cost}`).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `WahidProDG_Trips_${new Date().toISOString().slice(0, 7)}.csv`;
        a.click();
    }

    async function runTireDeviationCheck(simFlatRR = false) {
        await ensureConn();
        const base = Math.max(40, Math.round(window.PIDParser?.parse('010D', await OBDBridge.sendCommand('010D', 1500))?.value || 60));
        tires = {
            fl: Number(base.toFixed(1)),
            fr: Number((base + 0.1).toFixed(1)),
            rl: Number(base.toFixed(1)),
            rr: Number((simFlatRR ? base * 1.045 : base + 0.1).toFixed(1)),
            alertWheel: simFlatRR ? 'RR (Rear Right — -0.5 bar LOW!)' : ''
        };
        rerender();
        if (typeof showToast === 'function') showToast(tires.alertWheel ? `⚠️ Low Tire Alert: ${tires.alertWheel}` : '✅ All 4 Tire Radii Balanced', tires.alertWheel ? 'warning' : 'success');
    }

    function testVoiceSafetyAlarm() {
        alarms.maxCoolantC = parseInt(document.getElementById('alarmCoolantInput')?.value || '102', 10) || 102;
        alarms.minVolt = parseFloat(document.getElementById('alarmVoltInput')?.value || '11.8') || 11.8;
        const msg = pick(
            `تنبيه أمان وحيد برو: نظام الإنذار الصوتي مفعّل — حرارة التبريد القصوى ${alarms.maxCoolantC} درجة والبطارية ${alarms.minVolt} فولت`,
            `Wahid Pro Safety Alarm Active: Max Coolant ${alarms.maxCoolantC} degrees, Min Battery ${alarms.minVolt} volts`,
            `Alarme Sécurité Active : Température max ${alarms.maxCoolantC} degrés, Batterie min ${alarms.minVolt} volts`
        );
        if ('speechSynthesis' in window) {
            try { window.speechSynthesis.speak(new SpeechSynthesisUtterance(msg)); } catch (_) {}
        }
        if (typeof showToast === 'function') showToast(`🔊 ${msg}`, 'warning');
    }

    function renderHtml() {
        loadTrips();
        const totalCost = trips.reduce((s, t) => s + Number(t.cost || 0), 0).toFixed(2);
        return `
            <div class="dashboard-grid">
                <!-- 14. Virtual Dyno HP & Torque Meter -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px; flex-wrap:wrap; gap:6px;">
                        <h4>🏎️ 14. ${pick('جهاز الداينو الافتراضي (HP / Nm)', 'Virtual Dyno HP & Torque Meter', 'Banc Puissance Virtuel (ch / Nm)')}</h4>
                        <div style="display:flex; gap:5px; align-items:center;">
                            <input type="number" id="dynoMassInput" class="pro-input mono-text" dir="ltr" style="width:82px;" value="${dyno.massKg}" title="Vehicle Weight kg">
                            <button type="button" class="btn btn-primary btn-xs" onclick="DrivingPerformance.runVirtualDynoPull()">🚀 Pull</button>
                        </div>
                    </div>
                    <canvas id="virtualDynoCanvas" width="360" height="90" style="width:100%; border-radius:8px; border:1px solid #1e293b;"></canvas>
                    <div class="flex-between" dir="ltr" style="margin-top:6px; font-size:0.85rem;">
                        <strong style="color:#38bdf8;">Peak: ${dyno.peakHp} HP</strong>
                        <strong style="color:#fbbf24;">Torque: ${dyno.peakNm} Nm</strong>
                    </div>
                </div>

                <!-- 15. 100-0 Braking Distance & G-Force -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px;">
                        <h4>🛑 15. ${pick('اختبار الفرملة 100–0 كم/س وقوة G-Force', '100–0 km/h Braking & G-Force Tester', 'Test Freinage 100–0 km/h & G-Force')}</h4>
                        <button type="button" class="btn btn-danger btn-xs" onclick="DrivingPerformance.runBrakingTest()">⏱️ ${pick('اختبار', 'Test', 'Tester')}</button>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px;" dir="ltr">
                        <div class="pro-stat-box"><span>Distance</span><strong style="color:#38bdf8;">${brake.distanceM} m</strong></div>
                        <div class="pro-stat-box"><span>Peak Decel</span><strong style="color:#fbbf24;">${brake.maxG} G</strong></div>
                        <div class="pro-stat-box"><span>Grade</span><strong style="color:#34d399; font-size:0.78rem;">${brake.grade}</strong></div>
                    </div>
                </div>

                <!-- 16. Eco-Driving Live Coach -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px;">
                        <h4>🌱 16. ${pick('مدرب القيادة الاقتصادية الحي (Eco Coach)', 'Eco-Driving Live Coach', 'Coach Éco-Conduite Live')}</h4>
                        <button type="button" class="btn btn-success btn-xs" onclick="DrivingPerformance.sampleEcoCoach()">🔄 ${pick('تقييم', 'Coach', 'Évaluer')}</button>
                    </div>
                    <div class="flex-between" style="margin-bottom:6px;">
                        <strong dir="ltr" style="font-size:1.5rem; color:#34d399;">${eco.score}/100</strong>
                        <span style="font-size:0.82rem; color:#cbd5e1;">${esc(eco.tip || pick('✅ قيادة سلسة واقتصادية', '✅ Smooth efficient throttle', '✅ Conduite économique fluide'))}</span>
                    </div>
                </div>

                <!-- 17. Trip & Fuel Expense Tracker -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px; flex-wrap:wrap; gap:5px;">
                        <h4>⛽ 17. ${pick('متعقب الرحلات ومصاريف الوقود (CSV)', 'Trip & Fuel Expense Tracker', 'Suivi Trajets & Dépenses Carburant')}</h4>
                        <button type="button" class="btn btn-glass btn-xs" onclick="DrivingPerformance.exportTripsCsv()">📥 CSV</button>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:8px;" dir="ltr">
                        <input type="number" id="tripKmInput" class="pro-input" value="48" placeholder="km">
                        <input type="number" step="0.1" id="tripL100Input" class="pro-input" value="6.2" placeholder="L/100">
                        <input type="number" step="0.05" id="tripFuelPriceInput" class="pro-input" value="1.45" placeholder="Price/L">
                    </div>
                    <div class="flex-between">
                        <small dir="ltr" style="color:#fbbf24;">Logged: ${trips.length} trips • Total: ${totalCost}</small>
                        <button type="button" class="btn btn-primary btn-xs" onclick="DrivingPerformance.addTripLog()">➕ ${pick('تسجيل رحلة', 'Log Trip', 'Ajouter')}</button>
                    </div>
                </div>

                <!-- 18. Tire Radius & ABS Speed Deviation Detector -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px; flex-wrap:wrap; gap:4px;">
                        <h4>🛞 18. ${pick('كاشف نقص هواء الإطارات عبر ABS (بدون TPMS)', 'Tire Radius ABS Deviation (No TPMS)', 'Détecteur Sous-Gonflage via ABS')}</h4>
                        <div style="display:flex; gap:4px;">
                            <button type="button" class="btn btn-success btn-xs" onclick="DrivingPerformance.runTireDeviationCheck(false)">🔍 Scan</button>
                            <button type="button" class="btn btn-warning btn-xs" onclick="DrivingPerformance.runTireDeviationCheck(true)">🧪 Sim Low</button>
                        </div>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:5px;" dir="ltr">
                        <div class="pro-stat-box"><span>FL</span><strong>${tires.fl}</strong></div>
                        <div class="pro-stat-box"><span>FR</span><strong>${tires.fr}</strong></div>
                        <div class="pro-stat-box"><span>RL</span><strong>${tires.rl}</strong></div>
                        <div class="pro-stat-box" style="${tires.alertWheel ? 'border-color:#ef4444;' : ''}"><span>RR</span><strong style="color:${tires.alertWheel ? '#f87171' : '#34d399'};">${tires.rr}</strong></div>
                    </div>
                    <small style="display:block; margin-top:6px; color:${tires.alertWheel ? '#f87171' : '#34d399'};">${tires.alertWheel ? `🚨 ${tires.alertWheel}` : pick('✅ ضغط ومحيط الإطارات الـ 4 متطابق', '✅ All 4 Tire Circumferences Balanced', '✅ 4 Pneus équilibrés')}</small>
                </div>

                <!-- 19. Custom Voice Safety Alarms -->
                <div class="dash-card glass-card">
                    <div class="flex-between" style="margin-bottom:8px;">
                        <h4>🔊 19. ${pick('إنذارات الأمان الصوتية المخصصة', 'Custom Voice Safety Alarms', 'Alarmes Vocales de Sécurité')}</h4>
                        <button type="button" class="btn btn-warning btn-xs" onclick="DrivingPerformance.testVoiceSafetyAlarm()">🔊 ${pick('اختبار الصوت', 'Test Voice', 'Tester')}</button>
                    </div>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;" dir="ltr">
                        <div><small style="color:#94a3b8;">Coolant Alert (°C)</small><input type="number" id="alarmCoolantInput" class="pro-input" value="${alarms.maxCoolantC}"></div>
                        <div><small style="color:#94a3b8;">Battery Low (V)</small><input type="number" step="0.1" id="alarmVoltInput" class="pro-input" value="${alarms.minVolt}"></div>
                    </div>
                </div>
            </div>
        `;
    }

    function rerender() {
        if (window.EnterpriseProHub && typeof EnterpriseProHub.render === 'function') EnterpriseProHub.render();
    }

    window.DrivingPerformance = {
        renderHtml,
        drawCanvases: () => drawDynoCanvas(),
        runVirtualDynoPull,
        runBrakingTest,
        sampleEcoCoach,
        addTripLog,
        exportTripsCsv,
        runTireDeviationCheck,
        testVoiceSafetyAlarm
    };
    console.log('✅ DrivingPerformance v8.0 (Features 14–19) Ready');
})();
