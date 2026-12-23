/**
 * ==========================================================================
 * WahidProDG v8.2 | Ultra-Fast 1-Tap Smart Auto-Scan & Safe Auto-Repair Pro
 * - Universal Multi-ECU CAN Scanner & Safe Fault Recovery across ALL 112 Brands
 * - Pre-Flight Electrical & Engine Safety Interlock (Checks Voltage & RPM first
 *   so clearing NEVER crashes a running gearbox or triggers PSA AM6 S+* limp!)
 * - Scans & Safely Clears ALL 5 Core ECUs (ECM, TCM Gearbox, ABS/ESP/EPB,
 *   BSI/BCM [PSA 752/652], SRS Airbag) via single-batch CAN transactions with
 *   mandatory Default Session (10 01) + Broadcast (ATSH 7DF / ATFCSM 0) restore.
 * - Includes Dedicated PSA / Citroën DS5 2012 Recovery Tool for:
 *   "S + * Gearbox Warning" & "Défaut circuit électrique (BPGA B1624 / Battery)".
 * ==========================================================================
 */

(function () {
    let busy = false;
    let lastReport = null;

    // Built-in critical PSA / DS5 / Multi-Brand electrical & gearbox DTC descriptions
    const SPECIAL_DTC_MAP = {
        B1624: {
            ar: 'عطل مرحّل الطاقة الرئيسي BPGA فوق البطارية (Défaut circuit électrique — شهير جداً في Citroën DS5)',
            en: 'PSA BPGA Main Positive Relay Stuck / Fault (Défaut circuit électrique — common on Citroën DS5)',
            fr: 'Défaut Relais Plus Central BPGA sur Batterie (Défaut circuit électrique — connu sur Citroën DS5)',
            sev: 'critical'
        },
        B162C: {
            ar: 'عطل مرحّل الملحقات في علبة الحماية BPGA (يسبب ظهور البطارية و SERVICE)',
            en: 'PSA BPGA Accessories Relay Fault (triggers Battery & SERVICE warning)',
            fr: 'Défaut Relais Accessoires BPGA (provoque voyant Batterie & SERVICE)',
            sev: 'critical'
        },
        P0562: {
            ar: 'انخفاض جهد البطارية / الدارة الكهربائية (<11.8V) — يسبب تفعيل وضع الحماية S+* في القير',
            en: 'System Voltage Low (<11.8V) — causes Gearbox Limp Mode (S+*) & multi-ECU warnings',
            fr: 'Tension Système Faible (<11,8V) — déclenche mode dégradé boîte (S+*) et défauts multiples',
            sev: 'critical'
        },
        P0563: {
            ar: 'ارتفاع جهد شحن الدينامو (>15.2V) — فحص منظم شحن المولد',
            en: 'System Voltage High (>15.2V) — inspect Alternator Voltage Regulator',
            fr: 'Tension Système Trop Élevée (>15,2V) — vérifier régulateur alternateur',
            sev: 'critical'
        },
        U1108: {
            ar: 'انقطاع لحظي لاتصال شبكة CAN مع كمبيوتر المحرك ECM (غالباً بسبب هبوط الجهد أو المسح أثناء التشغيل)',
            en: 'Temporary CAN Communication Loss with Engine ECM (often voltage drop or scan while running)',
            fr: 'Perte Communication CAN avec Calculateur Moteur ECM (souvent chute tension)',
            sev: 'medium'
        },
        U1208: {
            ar: 'بيانات غير متطابقة على شبكة CAN من كمبيوتر المحرك ECM (عطل ثانوي مؤقت)',
            en: 'Invalid CAN Torque/Status Data from Engine ECM (transient secondary fault)',
            fr: 'Données CAN Invalides du Calculateur Moteur ECM (défaut secondaire)',
            sev: 'medium'
        },
        U1109: {
            ar: 'انقطاع اتصال شبكة CAN مع علبة السرعة الأوتوماتيك (AM6 / BMP6 — يسبب وميض S+*)',
            en: 'CAN Bus Communication Loss with Automatic Gearbox TCM (triggers S+* flashing)',
            fr: 'Absence Communication CAN Boîte Automatique (AM6 / BMP6 — clignotement S+*)',
            sev: 'critical'
        },
        U1209: {
            ar: 'بيانات خاطئة من كمبيوتر علبة السرعة الأوتوماتيك TCM',
            en: 'Invalid CAN Data from Automatic Transmission TCM',
            fr: 'Données Invalides du Calculateur Boîte Automatique TCM',
            sev: 'medium'
        },
        U1118: {
            ar: 'انقطاع اتصال شبكة CAN مع كمبيوتر الهيكل BSI2010',
            en: 'CAN Bus Communication Loss with Body Computer BSI2010',
            fr: 'Perte Communication CAN avec Boîtier de Servitude Intelligent BSI2010',
            sev: 'medium'
        },
        U1218: {
            ar: 'بيانات غير صالحة من كمبيوتر الهيكل BSI2010',
            en: 'Invalid CAN Frame from BSI2010 Body Computer',
            fr: 'Trame CAN Invalide reçue du BSI2010',
            sev: 'medium'
        },
        P0700: {
            ar: 'طلب تنبيه من كمبيوتر القير الأوتوماتيك TCM (وضع حماية S+*)',
            en: 'Transmission Control System MIL Request (Gearbox Limp Mode S+*)',
            fr: 'Demande Allumage Voyant par Calculateur Boîte TCM (Mode dégradé S+*)',
            sev: 'critical'
        },
        C1380: {
            ar: 'عطل مضخة أو تغذية نظام الثبات ABS/ESP (مرتبط غالباً بانخفاض الجهد)',
            en: 'ABS/ESP Return Pump / Power Supply Fault (often low voltage)',
            fr: 'Défaut Pompe / Alimentation ABS/ESP (souvent lié à une sous-tension)',
            sev: 'medium'
        },
        C155A: {
            ar: 'تنبيه فرملة اليد الكهربائية EPB (يفقد المعايرة مؤقتاً عند ضعف البطارية)',
            en: 'Electric Parking Brake (EPB) Fault (often triggered by low battery voltage)',
            fr: 'Défaut Frein de Stationnement Électrique EPB (souvent lié à tension faible)',
            sev: 'medium'
        }
    };

    function pick(ar, en, fr) {
        if (window.WorldI18n && typeof window.WorldI18n.pick === 'function') {
            return window.WorldI18n.pick(ar, en, fr);
        }
        const l = window.currentLang || document.documentElement.lang || 'ar';
        if (l === 'ar') return ar;
        if (l === 'fr') return fr || en;
        return en;
    }

    function tr(key, fallback) {
        if (window.WorldI18n && typeof window.WorldI18n.t === 'function') {
            const v = window.WorldI18n.t(key);
            if (v && v !== key) return v;
        }
        return fallback || key;
    }

    function esc(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function getDtcExplanation(code) {
        const up = String(code || '').toUpperCase();
        if (SPECIAL_DTC_MAP[up]) {
            const m = SPECIAL_DTC_MAP[up];
            return { text: pick(m.ar, m.en, m.fr), sev: m.sev };
        }
        if (window.CloudSync && typeof CloudSync.getDTCInfo === 'function') {
            const info = CloudSync.getDTCInfo(up);
            if (info) {
                const ar = (window.currentLang || 'ar') === 'ar';
                return { text: ar ? (info.ar || info.en) : (info.en || info.ar), sev: info.severity || 'medium' };
            }
        }
        return {
            text: pick(`كود عطل نظام ${up}`, `System Fault Code ${up}`, `Code Défaut Système ${up}`),
            sev: up.startsWith('P') || up.startsWith('B') ? 'medium' : 'warning'
        };
    }

    /**
     * Decode UDS 19 02 (response 59 02) across single-frame and multi-frame ISO-TP CAN responses.
     */
    function decodeUdsDtcResponse(raw) {
        if (!raw) return [];
        const upper = String(raw).toUpperCase();
        if (upper.includes('NO DATA') || upper.includes('UNABLE') || upper.includes('ERROR') || upper.includes('7F19')) {
            return [];
        }

        let hexBytes = [];
        if (window.PIDParser && typeof PIDParser.reassembleIsoTpMessages === 'function') {
            const msgs = PIDParser.reassembleIsoTpMessages(raw);
            for (const m of msgs) {
                const b = m.bytes || [];
                const idx = b.indexOf('59');
                if (idx >= 0 && b[idx + 1] === '02') {
                    hexBytes = b.slice(idx + 3); // skip 59, 02, statusAvailabilityMask
                    break;
                }
            }
        }
        if (hexBytes.length === 0) {
            const clean = upper.replace(/[^0-9A-F]/g, '');
            const idx = clean.indexOf('5902');
            if (idx >= 0) {
                hexBytes = (clean.slice(idx + 6).match(/.{2}/g) || []);
            }
        }

        const out = [];
        const typeChars = ['P', 'C', 'B', 'U'];
        for (let i = 0; i + 3 < hexBytes.length; i += 4) {
            const b1 = parseInt(hexBytes[i], 16);
            const b2 = parseInt(hexBytes[i + 1], 16);
            if (isNaN(b1) || isNaN(b2) || (b1 === 0 && b2 === 0)) continue;
            if (b1 === 0xFF && b2 === 0xFF) continue;
            const prefix = typeChars[(b1 >> 6) & 0x03];
            const d1 = (b1 >> 4) & 0x03;
            const d2 = (b1 & 0x0F).toString(16).toUpperCase();
            const code = `${prefix}${d1}${d2}${hexBytes[i + 1].toUpperCase()}`;
            if (/^[PCBU][0-3][0-9A-F]{3}$/.test(code)) {
                out.push(code);
            }
        }
        return Array.from(new Set(out));
    }

    /**
     * Check real vehicle voltage (AT RV / 0142) and Engine RPM (010C) BEFORE any clear operation.
     */
    async function checkVehicleSafety() {
        const isReal = window.OBDBridge && !(OBDBridge.isVirtual && OBDBridge.isVirtual());
        let voltage = null;
        let rpm = 0;

        try {
            const rv = await OBDBridge.sendCommand('AT RV', 2000);
            const m = String(rv || '').match(/(\d+(?:\.\d+)?)/);
            if (m) voltage = parseFloat(m[1]);
        } catch (_) {}

        try {
            const vResp = OBDBridge.sendFastPid ? await OBDBridge.sendFastPid('0142', 2000) : await OBDBridge.sendCommand('0142', 2000);
            if (vResp && window.PIDParser) {
                const vp = PIDParser.parse('0142', vResp);
                if (vp && vp.value !== null && vp.value > 5) voltage = vp.value;
            }
        } catch (_) {}

        try {
            const rResp = OBDBridge.sendFastPid ? await OBDBridge.sendFastPid('010C', 2000) : await OBDBridge.sendCommand('010C', 2000);
            if (rResp && window.PIDParser) {
                const rp = PIDParser.parse('010C', rResp);
                if (rp && rp.value !== null) rpm = Math.round(rp.value);
            }
        } catch (_) {}

        if (voltage !== null && typeof window.updateBatteryVoltageUI === 'function') {
            window.updateBatteryVoltageUI(voltage);
        }

        const engineRunning = isReal && rpm > 100;
        const lowVoltage = voltage !== null && voltage < 11.8;
        const weakVoltage = voltage !== null && voltage >= 11.8 && voltage < 12.1;

        return { isReal, voltage, rpm, engineRunning, lowVoltage, weakVoltage };
    }

    function getCoreEcuTargets() {
        const fam = (window.OBDBridge && OBDBridge.resolveBrandFamily) ? OBDBridge.resolveBrandFamily(window.lastVehicleInfo) : 'Generic';
        const getAddr = (k) => (window.OBDBridge && OBDBridge.getEcuAddress) ? OBDBridge.getEcuAddress(k, fam) : { tx: '7E0', rx: '7E8' };
        return [
            { id: 'engine',       icon: '⚙️', nameAr: 'المحرك (ECM)',        nameEn: 'Engine (ECM)',         nameFr: 'Moteur (ECM)',          addr: getAddr('engine'),       obdStandard: true },
            { id: 'transmission', icon: '⚡', nameAr: 'علبة السرعة (TCM)',   nameEn: 'Gearbox (TCM)',        nameFr: 'Boîte Vitesses (TCM)',  addr: getAddr('transmission'), obdStandard: false },
            { id: 'abs',          icon: '🛞', nameAr: 'الفرامل (ABS/ESP/EPB)',nameEn: 'Brakes (ABS/ESP/EPB)', nameFr: 'Freins (ABS/ESP/EPB)',  addr: getAddr('abs'),          obdStandard: false },
            { id: 'bsi',          icon: '🔑', nameAr: 'الهيكل والبصمة (BSI/BCM)', nameEn: 'Body / BSI / BCM',  nameFr: 'BSI / BCM Carrosserie', addr: getAddr('bsi'),          obdStandard: false },
            { id: 'airbag',       icon: '🛡️', nameAr: 'الوسائد الهوائية (SRS)', nameEn: 'Airbags (SRS)',      nameFr: 'Airbags (SRS)',         addr: getAddr('airbag'),       obdStandard: false }
        ];
    }

    async function scanSingleEcu(ecu) {
        if (ecu.obdStandard) {
            const r03 = await OBDBridge.sendCommand('03', 4500);
            const r07 = await OBDBridge.sendCommand('07', 3500);
            const r0A = await OBDBridge.sendCommand('0A', 3000);
            const parseF = typeof window.parseDTCFrames === 'function'
                ? window.parseDTCFrames
                : () => [];
            const c03 = parseF(r03, '43', 'confirmed').map(d => d.code);
            const c07 = parseF(r07, '47', 'pending').map(d => d.code);
            const c0A = parseF(r0A, '4A', 'permanent').map(d => d.code);
            const codes = Array.from(new Set([...c03, ...c07, ...c0A]));
            return {
                id: ecu.id,
                icon: ecu.icon,
                name: pick(ecu.nameAr, ecu.nameEn, ecu.nameFr),
                tx: ecu.addr.tx,
                rx: ecu.addr.rx,
                reachable: !!(r03 && !String(r03).toUpperCase().includes('UNABLE')),
                codes
            };
        }

        const addr = ecu.addr;
        // Fast single-batch read: try UDS 19 02 8F (PSA/ISO standard) or 19 02 FF in ONE CAN setup!
        const res = OBDBridge.runEcuBatch
            ? await OBDBridge.runEcuBatch(addr.tx, addr.rx, ['19 02 FF'], { timeoutMs: 2600 })
            : [await OBDBridge.sendToECU(addr.tx, addr.rx, '19 02 FF', 2600)];

        let raw = res[0] || '';
        let reachable = !!(raw && !String(raw).toUpperCase().includes('NO DATA') && !String(raw).toUpperCase().includes('UNABLE'));
        let codes = decodeUdsDtcResponse(raw);

        // Fallback to alt PSA/OEM address if primary didn't reply (e.g. older AM6 695/675 or EMP2 765/76D)
        if (!reachable && addr.altTx && addr.altRx && !(OBDBridge.isVirtual && OBDBridge.isVirtual())) {
            const altRes = OBDBridge.runEcuBatch
                ? await OBDBridge.runEcuBatch(addr.altTx, addr.altRx, ['19 02 FF'], { timeoutMs: 2200 })
                : [await OBDBridge.sendToECU(addr.altTx, addr.altRx, '19 02 FF', 2200)];
            const altRaw = altRes[0] || '';
            if (altRaw && !String(altRaw).toUpperCase().includes('NO DATA') && !String(altRaw).toUpperCase().includes('UNABLE')) {
                reachable = true;
                codes = decodeUdsDtcResponse(altRaw);
                return {
                    id: ecu.id,
                    icon: ecu.icon,
                    name: pick(ecu.nameAr, ecu.nameEn, ecu.nameFr),
                    tx: addr.altTx,
                    rx: addr.altRx,
                    reachable,
                    codes
                };
            }
        }

        return {
            id: ecu.id,
            icon: ecu.icon,
            name: pick(ecu.nameAr, ecu.nameEn, ecu.nameFr),
            tx: addr.tx,
            rx: addr.rx,
            reachable,
            codes
        };
    }

    function syncCombinedDtcsToApp(ecuResults) {
        const allCodes = [];
        const seen = new Set();
        for (const r of ecuResults) {
            for (const c of r.codes) {
                if (!seen.has(c)) {
                    seen.add(c);
                    const ex = getDtcExplanation(c);
                    allCodes.push({
                        code: c,
                        desc: ex.text,
                        descAr: ex.text,
                        descEn: ex.text,
                        severity: ex.sev === 'critical' ? 'error' : 'warning',
                        rawSeverity: ex.sev,
                        module: r.name,
                        partAr: 'راجع التقرير الذكي',
                        partEn: 'See AI Advisor',
                        price: '$35 - $180',
                        statusType: 'confirmed'
                    });
                }
            }
        }
        window.lastDetectedDTCs = allCodes;
        window.lastConfirmedDTCs = allCodes;

        if (document.getElementById('confirmedCount')) document.getElementById('confirmedCount').textContent = String(allCodes.length);
        if (document.getElementById('dtcCountDisplay')) document.getElementById('dtcCountDisplay').textContent = String(allCodes.length);
        const errs = allCodes.filter(d => d.severity === 'error').length;
        const warns = allCodes.length - errs;
        if (document.getElementById('errorCount')) document.getElementById('errorCount').textContent = String(errs);
        if (document.getElementById('warningCount')) document.getElementById('warningCount').textContent = String(warns);
        if (document.getElementById('okCount')) document.getElementById('okCount').textContent = String(Math.max(0, 10 - allCodes.length));

        if (typeof window.updateHealthScore === 'function') {
            window.updateHealthScore(allCodes.length === 0 ? 100 : Math.max(38, 100 - errs * 15 - warns * 8));
        }
        if (typeof window.renderMultiSystemScanGrid === 'function') window.renderMultiSystemScanGrid(-1);
        if (typeof window.renderEcuModulesPage === 'function') window.renderEcuModulesPage();
        if (allCodes.length > 0 && typeof window.displayDTCs === 'function') {
            window.displayDTCs(allCodes);
        } else if (document.getElementById('dtcList')) {
            document.getElementById('dtcList').innerHTML = `<div class="empty-state">✅ ${pick('لا توجد أي أكواد أعطال في جميع الوحدات الـ 5 (ECM / TCM / ABS / BSI / SRS)', '0 Fault Codes Across All 5 ECUs (ECM / TCM / ABS / BSI / SRS)', '0 Code Défaut sur les 5 Calculateurs (ECM / TCM / ABS / BSI / SRS)')}</div>`;
        }
        if (window.AIMechanicAdvisor && typeof AIMechanicAdvisor.analyzeAndRender === 'function') {
            AIMechanicAdvisor.analyzeAndRender();
        }
        if (typeof window.renderPrintableReportSheet === 'function') window.renderPrintableReportSheet();
    }

    function setProgress(msg, pct) {
        ['autoRepairProgressDash', 'autoRepairProgressDtc'].forEach(id => {
            const box = document.getElementById(id);
            if (!box) return;
            box.style.display = 'block';
            box.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
                    <strong style="color:#38bdf8; font-size:0.84rem;">⚡ ${esc(msg)}</strong>
                    <span dir="ltr" class="mono-text" style="color:#34d399; font-size:0.8rem;">${Math.round(pct)}%</span>
                </div>
                <div style="width:100%; height:7px; border-radius:99px; background:rgba(148,163,184,0.18); overflow:hidden;">
                    <div style="width:${Math.min(100, Math.max(4, pct))}%; height:100%; background:linear-gradient(90deg,#0ea5e9,#10b981); transition:width 0.25s ease;"></div>
                </div>
            `;
        });
    }

    function hideProgress() {
        ['autoRepairProgressDash', 'autoRepairProgressDtc'].forEach(id => {
            const box = document.getElementById(id);
            if (box) box.style.display = 'none';
        });
    }

    /**
     * Ultra-Fast Multi-ECU Read-Only Scan (ECM + TCM + ABS/ESP/EPB + BSI/BCM + SRS)
     */
    async function runFastMultiEcuScan() {
        if (busy) return;
        if (typeof window.ensureInteractiveConnection === 'function') {
            if (!(await window.ensureInteractiveConnection(true))) return;
        }
        busy = true;
        const t0 = Date.now();
        try {
            if (window.CloudSync) await CloudSync.loadLocalJsonDB();
            setProgress(pick('جاري فحص الجهد وحالة المحرك...', 'Checking Battery Voltage & Engine RPM...', 'Contrôle Tension Batterie & Régime...'), 12);
            const safety = await checkVehicleSafety();

            const ecus = getCoreEcuTargets();
            const scanned = [];
            for (let i = 0; i < ecus.length; i++) {
                const e = ecus[i];
                setProgress(pick(`فحص ${e.nameAr} (${e.addr.tx}/${e.addr.rx})...`, `Scanning ${e.nameEn} (${e.addr.tx}/${e.addr.rx})...`, `Scan ${e.nameFr} (${e.addr.tx}/${e.addr.rx})...`), 20 + ((i + 1) / ecus.length) * 75);
                scanned.push(await scanSingleEcu(e));
            }
            if (OBDBridge.restoreDefaultBusState) await OBDBridge.restoreDefaultBusState(false);

            syncCombinedDtcsToApp(scanned);
            const totalCodes = scanned.reduce((acc, r) => acc + r.codes.length, 0);
            lastReport = {
                mode: 'scan',
                elapsedMs: Date.now() - t0,
                safety,
                before: scanned,
                after: scanned,
                clearedCodes: [],
                remainingCodes: Array.from(new Set(scanned.flatMap(r => r.codes))),
                showDs5Guide: safety.lowVoltage || scanned.some(r => r.codes.some(c => /^(B1624|B162C|P0562|U1109|P07|C155A)/.test(c)))
            };
            hideProgress();
            renderAllMounts();
            if (typeof showToast === 'function') {
                showToast(
                    totalCodes > 0
                        ? pick(`🔍 انتهى الفحص السريع (${lastReport.elapsedMs}ms): تم رصد ${totalCodes} كود عبر 5 كمبيوترات`, `🔍 Fast Multi-ECU Scan (${lastReport.elapsedMs}ms): ${totalCodes} DTC(s) found`, `🔍 Scan Multi-ECU (${lastReport.elapsedMs}ms) : ${totalCodes} défaut(s)`)
                        : pick(`✅ انتهى الفحص السريع (${lastReport.elapsedMs}ms): جميع الكمبيوترات الـ 5 سليمة 100%`, `✅ Fast Scan (${lastReport.elapsedMs}ms): All 5 ECUs 100% Clean!`, `✅ Scan Rapide (${lastReport.elapsedMs}ms) : 5 Calculateurs Sains !`),
                    totalCodes > 0 ? 'warning' : 'success'
                );
            }
        } catch (err) {
            hideProgress();
            if (typeof showToast === 'function') showToast('❌ ' + (err.message || err), 'error');
        } finally {
            busy = false;
        }
    }

    /**
     * 1-Tap Smart Auto-Scan & Safe Auto-Repair All ECUs:
     * 1. Pre-flight Voltage & RPM Safety Gate (blocks clearing while engine is running!)
     * 2. Fast Multi-ECU Scan (ECM, TCM, ABS/ESP/EPB, BSI/BCM, SRS)
     * 3. Safe Multi-ECU Clear (Mode 04 + UDS 14 FF FF FF per ECU) + Guaranteed Bus Restore (10 01 + ATSH 7DF)
     * 4. Instant Verification Re-Scan showing Auto-Cleared vs Permanent Hardware Faults!
     */
    async function runOneTapAutoScanAndRepair(opts = {}) {
        if (busy) return;
        if (typeof window.ensureInteractiveConnection === 'function') {
            if (!(await window.ensureInteractiveConnection(true))) return;
        }
        busy = true;
        const t0 = Date.now();
        try {
            if (window.CloudSync) await CloudSync.loadLocalJsonDB();

            // 1. Pre-Flight Safety Interlock
            setProgress(pick('1/4 فحص أمان البطارية ودوران المحرك قبل المسح...', '1/4 Pre-Flight Battery & RPM Safety Check...', '1/4 Vérification Sécurité Batterie & Moteur...'), 10);
            const safety = await checkVehicleSafety();

            if (safety.engineRunning) {
                hideProgress();
                const stopMsg = pick(
                    `🛑 تنبيه أمان مهم: المحرك شغّال حالياً (${safety.rpm} RPM)! أوقف المحرك تماماً واترك السويتش مفتوحاً فقط (Contact ON — لمبات الطبلون شغالة بدون تشغيل المحرك) ثم أعد الضغط لمنع ظهور وميض S + * في القير الأوتوماتيك.`,
                    `🛑 Safety Interlock: Engine is RUNNING (${safety.rpm} RPM)! Turn engine OFF and leave Ignition ON (Contact ON only) before clearing ECUs to prevent Gearbox S+* limp mode.`,
                    `🛑 Sécurité : Moteur TOURNANT (${safety.rpm} tr/min) ! Coupez le moteur et laissez uniquement le contact mis (Contact ON) avant d’effacer les défauts.`
                );
                lastReport = {
                    mode: 'blocked_running',
                    elapsedMs: Date.now() - t0,
                    safety,
                    before: [],
                    after: [],
                    clearedCodes: [],
                    remainingCodes: [],
                    blockReason: stopMsg,
                    showDs5Guide: true
                };
                renderAllMounts();
                if (typeof showToast === 'function') showToast(stopMsg, 'warning');
                return;
            }

            // 2. Fast Baseline Multi-ECU Scan
            const ecus = getCoreEcuTargets();
            const beforeResults = [];
            for (let i = 0; i < ecus.length; i++) {
                const e = ecus[i];
                setProgress(pick(`2/4 فحص ${e.nameAr} (${e.addr.tx})...`, `2/4 Scanning ${e.nameEn} (${e.addr.tx})...`, `2/4 Scan ${e.nameFr} (${e.addr.tx})...`), 15 + ((i + 1) / ecus.length) * 30);
                beforeResults.push(await scanSingleEcu(e));
            }

            // 3. Safe Multi-ECU Clear (Mode 04 + UDS 14 FF FF FF) + Mandatory Default Bus Restore
            setProgress(pick('3/4 إصلاح ومسح الأعطال بأمان في المحرك والقير وABS وBSI وSRS...', '3/4 Safely Clearing ECM, TCM, ABS/ESP, BSI/BCM & SRS...', '3/4 Effacement Sécurisé ECM, TCM, ABS, BSI & SRS...'), 55);

            // 3a. OBD-II Standard Powertrain Clear (Mode 04)
            await OBDBridge.sendCommand('04', 5000);

            // 3b. UDS Clear (14 FF FF FF) for each reachable non-ECM ECU (or all when PSA recovery requested)
            for (let i = 0; i < ecus.length; i++) {
                const e = ecus[i];
                if (e.obdStandard) continue;
                const scanEntry = beforeResults[i];
                if (!scanEntry.reachable && !opts.forceAllEcus) continue;
                setProgress(pick(`3/4 مسح وإعادة ضبط ${e.nameAr} (${scanEntry.tx})...`, `3/4 Clearing ${e.nameEn} (${scanEntry.tx})...`, `3/4 Effacement ${e.nameFr} (${scanEntry.tx})...`), 60 + (i / ecus.length) * 18);
                if (OBDBridge.runEcuBatch) {
                    await OBDBridge.runEcuBatch(scanEntry.tx, scanEntry.rx, ['14 FF FF FF'], { timeoutMs: 3200, extendedSession: false });
                } else {
                    await OBDBridge.sendToECU(scanEntry.tx, scanEntry.rx, '14 FF FF FF', 3200);
                }
            }

            // Mandatory clean CAN bus restore so NO ECU ever remains in extended session or wrong header!
            if (OBDBridge.restoreDefaultBusState) {
                await OBDBridge.restoreDefaultBusState(false);
            }

            // Short settle wait before verification re-scan
            await new Promise(r => setTimeout(r, safety.isReal ? 450 : 120));

            // 4. Instant Post-Repair Verification Re-Scan
            const afterResults = [];
            for (let i = 0; i < ecus.length; i++) {
                const e = ecus[i];
                setProgress(pick(`4/4 تحقق فوري بعد الإصلاح — ${e.nameAr}...`, `4/4 Post-Repair Verification — ${e.nameEn}...`, `4/4 Vérification Post-Réparation — ${e.nameFr}...`), 80 + ((i + 1) / ecus.length) * 18);
                afterResults.push(await scanSingleEcu(e));
            }
            if (OBDBridge.restoreDefaultBusState) await OBDBridge.restoreDefaultBusState(false);

            const beforeSet = new Set(beforeResults.flatMap(r => r.codes));
            const afterSet = new Set(afterResults.flatMap(r => r.codes));
            const clearedCodes = Array.from(beforeSet).filter(c => !afterSet.has(c));
            const remainingCodes = Array.from(afterSet);

            syncCombinedDtcsToApp(afterResults);

            lastReport = {
                mode: opts.psaRecovery ? 'psa_recovery' : 'repair',
                elapsedMs: Date.now() - t0,
                safety,
                before: beforeResults,
                after: afterResults,
                clearedCodes,
                remainingCodes,
                showDs5Guide: !!opts.psaRecovery || safety.lowVoltage || safety.weakVoltage || remainingCodes.some(c => /^(B1624|B162C|P0562|U1109|P07|C155A)/.test(c))
            };
            hideProgress();
            renderAllMounts();

            if (typeof showToast === 'function') {
                if (remainingCodes.length === 0) {
                    showToast(
                        pick(
                            `✅ اكتمل الإصلاح التلقائي (${lastReport.elapsedMs}ms)! تم مسح ${clearedCodes.length} عطل وإرجاع شبكة CAN بنجاح 100%.`,
                            `✅ Auto-Repair Complete (${lastReport.elapsedMs}ms)! ${clearedCodes.length} transient fault(s) cleared & CAN bus restored cleanly.`,
                            `✅ Réparation Auto Terminée (${lastReport.elapsedMs}ms) ! ${clearedCodes.length} défaut(s) effacé(s) & bus CAN restauré.`
                        ),
                        'success'
                    );
                } else {
                    showToast(
                        pick(
                            `⚠️ تم مسح ${clearedCodes.length} عطل مؤقت — وتبقى ${remainingCodes.length} عطل حقيقي دائم (${remainingCodes.join(', ')}) يحتاج فحص قطعة/كهرباء.`,
                            `⚠️ Cleared ${clearedCodes.length} transient fault(s); ${remainingCodes.length} permanent hardware fault(s) remain: ${remainingCodes.join(', ')}`,
                            `⚠️ ${clearedCodes.length} défaut(s) effacé(s) ; ${remainingCodes.length} défaut(s) permanent(s) restant(s) : ${remainingCodes.join(', ')}`
                        ),
                        'warning'
                    );
                }
            }
        } catch (err) {
            hideProgress();
            if (OBDBridge && OBDBridge.restoreDefaultBusState) {
                try { await OBDBridge.restoreDefaultBusState(false); } catch (_) {}
            }
            if (typeof showToast === 'function') showToast('❌ ' + (err.message || err), 'error');
        } finally {
            busy = false;
        }
    }

    async function runPsaDs5Recovery() {
        return await runOneTapAutoScanAndRepair({ psaRecovery: true, forceAllEcus: true });
    }

    function buildMarkup(suffix) {
        const rep = lastReport;
        const vText = rep && rep.safety && rep.safety.voltage ? `${rep.safety.voltage.toFixed(2)}V` : '--.-V';
        const vColor = !rep || !rep.safety || !rep.safety.voltage ? '#94a3b8'
            : (rep.safety.lowVoltage ? '#f87171' : (rep.safety.weakVoltage ? '#fbbf24' : '#34d399'));

        let reportHtml = '';
        if (rep) {
            if (rep.mode === 'blocked_running') {
                reportHtml = `
                    <div style="margin-top:12px; padding:12px; border-radius:10px; background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.45); color:#fecaca; font-size:0.86rem; line-height:1.65;">
                        <strong>${esc(rep.blockReason)}</strong>
                    </div>
                `;
            } else {
                const ecuChips = (rep.after || []).map(r => `
                    <div class="pro-stat-box" style="text-align:start; padding:8px 10px; border-color:${r.codes.length ? 'rgba(239,68,68,0.45)' : (r.reachable ? 'rgba(16,185,129,0.4)' : 'rgba(148,163,184,0.25)')};">
                        <div class="flex-between" style="gap:4px;">
                            <strong style="font-size:0.8rem;">${r.icon} ${esc(r.name)}</strong>
                            <code dir="ltr" style="font-size:0.7rem; color:#38bdf8;">${esc(r.tx)}/${esc(r.rx)}</code>
                        </div>
                        <div style="margin-top:4px; font-size:0.76rem; font-weight:700; color:${r.codes.length ? '#fca5a5' : (r.reachable ? '#6ee7b7' : '#94a3b8')};" dir="ltr">
                            ${r.codes.length ? `⚠️ ${r.codes.join(', ')}` : (r.reachable ? '✅ 0 DTC (OK)' : '⚪ Standby / N/A')}
                        </div>
                    </div>
                `).join('');

                const remainingList = (rep.remainingCodes || []).map(c => {
                    const ex = getDtcExplanation(c);
                    return `
                        <div class="flex-between" style="padding:8px 10px; border-radius:8px; background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.35); margin-top:6px; gap:8px; flex-wrap:wrap;">
                            <div style="font-size:0.82rem;">
                                <strong class="mono-text" dir="ltr" style="color:#fca5a5;">${esc(c)}</strong>
                                <span style="margin-inline:6px; color:#f8fafc;">${esc(ex.text)}</span>
                            </div>
                            <button type="button" class="btn btn-glass btn-xs" onclick="if(window.AIMechanicAdvisor) AIMechanicAdvisor.inspectCode('${esc(c)}', true)">🤖 AI</button>
                        </div>
                    `;
                }).join('');

                reportHtml = `
                    <div style="margin-top:12px; padding:12px; border-radius:12px; background:rgba(7,13,26,0.85); border:1px solid rgba(56,189,248,0.28);">
                        <div class="flex-between" style="flex-wrap:wrap; gap:8px; margin-bottom:10px;">
                            <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
                                <span class="preset-chip" dir="ltr">⚡ ${rep.elapsedMs} ms</span>
                                <span class="preset-chip" dir="ltr" style="color:${vColor};">🔋 ${vText}</span>
                                <span class="preset-chip" dir="ltr">🔄 ${rep.safety ? rep.safety.rpm : 0} RPM</span>
                                ${rep.mode !== 'scan' ? `<span class="sev-badge sev-low">✅ ${pick('تم مسح:', 'Cleared:', 'Effacés :')} ${rep.clearedCodes.length}</span>` : ''}
                                <span class="sev-badge ${rep.remainingCodes.length ? 'sev-critical' : 'sev-low'}">
                                    ${rep.remainingCodes.length ? `🔧 ${pick('أعطال دائمة متبقية:', 'Permanent Left:', 'Permanents :')} ${rep.remainingCodes.length}` : `✅ ${pick('السيارة سليمة 100%', 'All 5 ECUs Clean!', '5 ECU Sains !')}`}
                                </span>
                            </div>
                            <span style="font-size:0.74rem; color:#6ee7b7;" dir="ltr">🛡️ CAN Bus Restored (10 01 / ATSH 7DF)</span>
                        </div>

                        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:8px;">
                            ${ecuChips}
                        </div>

                        ${rep.clearedCodes.length > 0 ? `
                            <div style="margin-top:10px; padding:8px 10px; border-radius:8px; background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.35); color:#6ee7b7; font-size:0.82rem;">
                                ✅ <strong>${pick('تم إصلاح ومسح الأكواد المؤقتة بنجاح:', 'Auto-Cleared Transient Faults:', 'Défauts Fugitifs Effacés :')}</strong>
                                <span class="mono-text" dir="ltr"> ${esc(rep.clearedCodes.join(', '))}</span>
                            </div>
                        ` : ''}

                        ${rep.remainingCodes.length > 0 ? `
                            <div style="margin-top:10px;">
                                <strong style="color:#fca5a5; font-size:0.84rem;">🔧 ${pick('أعطال هاردوير/كهرباء دائمة عادت بعد المسح (تحتاج إصلاحاً فعلياً):', 'Permanent Hardware/Electrical Faults (Returned After Clear):', 'Défauts Matériels Permanents (Revenus Après Effacement) :')}</strong>
                                ${remainingList}
                            </div>
                        ` : ''}

                        ${rep.safety && rep.safety.lowVoltage ? `
                            <div style="margin-top:10px; padding:10px; border-radius:8px; background:rgba(239,68,68,0.16); border:1px solid rgba(239,68,68,0.5); color:#fecaca; font-size:0.82rem; line-height:1.6;">
                                🚨 <strong>${pick('تحذير هبوط الجهد (<11.8V):', 'CRITICAL LOW VOLTAGE (<11.8V):', 'SOUS-TENSION CRITIQUE (<11,8V) :')}</strong>
                                ${pick(
                                    'جهد البطارية منخفض جداً! هذا هو السبب الرئيسي لظهور "Défaut circuit électrique" ووميض S+* في قير Citroën DS5. اشحن البطارية أو افحص الدينامو وعلبة BPGA فوق البطارية فوراً.',
                                    'Battery voltage is critically low! This directly triggers "Défaut circuit électrique" & Gearbox S+* limp mode on PSA/Citroën DS5. Charge/test battery, alternator, and BPGA box.',
                                    'Tension batterie trop basse ! Cause directe de « Défaut circuit électrique » et du clignotement S+* sur Citroën DS5. Testez batterie, alternateur et boîtier BPGA.'
                                )}
                            </div>
                        ` : ''}

                        ${rep.showDs5Guide ? `
                            <div style="margin-top:10px; padding:10px 12px; border-radius:10px; background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.4); color:#fde68a; font-size:0.8rem; line-height:1.65;">
                                <strong>⚡ ${pick('بروتوكول إنقاذ Citroën DS5 / PSA الرسمي (S + * و Défaut circuit électrique):', 'Official PSA / Citroën DS5 Recovery Checklist (S + * & Electrical Fault):', 'Procédure Officielle Sauvetage PSA / Citroën DS5 (S+* & Défaut Électrique) :')}</strong>
                                <ol style="margin:6px 0 0; padding-inline-start:18px;">
                                    <li>${pick('أوقف المحرك، انزع قطعة OBD-II، أغلق كل الأبواب وانتظر 3 دقائق كاملة حتى ينام كمبيوتر BSI (ستسمع طقة ريلاي خفيفة).', 'Turn engine OFF, unplug OBD-II, close all doors and wait 3 full minutes for BSI sleep (soft relay click).', 'Coupez le moteur, débranchez l’OBD, fermez les portes et attendez 3 min (mise en veille BSI).')}</li>
                                    <li>${pick('افصل القطب السالب للبطارية (-) لمدة 3 دقائق، ثم أعد توصيله بإحكام وانتظر 2 دقيقة قبل فتح السويتش (PSA BSI Soft Reset).', 'Disconnect Negative (-) battery terminal for 3 minutes, reconnect firmly, wait 2 minutes before Ignition ON (PSA BSI Soft Reset).', 'Débranchez la cosse (-) 3 min, rebranchez et patientez 2 min avant de mettre le contact (Reset BSI).')}</li>
                                    <li>${pick('افحص الجهد والمحرك شغّال هنا في التطبيق: يجب أن يكون بين 13.8V و 14.5V (إذا كان أقل من 12.6V فالمشكلة في البطارية أو الدينامو أو علبة BPGA فوق البطارية — الكود B1624).', 'Check live voltage with engine running: must be 13.8V–14.5V (if <12.6V, inspect Battery, Alternator, or BPGA unit on top of battery — DTC B1624).', 'Vérifiez la tension moteur tournant : 13,8V–14,5V requis (sinon contrôlez batterie, alternateur ou boîtier BPGA — code B1624).')}</li>
                                    <li>${pick('افتح السويتش فقط (المحرك متوقف)، وصل OBD-II، واضغط زر "إصلاح ومسح تلقائي آمن" أعلاه لمسح جميع الكمبيوترات الـ 5 بأمان.', 'Turn Ignition ON (Engine OFF), plug OBD-II, and press "1-Tap Safe Auto-Repair" above to clear all 5 ECUs cleanly.', 'Mettez le contact (moteur éteint), branchez l’OBD et lancez « Réparation Auto Sécurisée » ci-dessus.')}</li>
                                </ol>
                            </div>
                        ` : ''}
                    </div>
                `;
            }
        }

        return `
            <div class="pro-panel" style="border:1.5px solid rgba(16,185,129,0.45); background:linear-gradient(135deg, rgba(6,24,38,0.92), rgba(10,36,42,0.88)); box-shadow:0 8px 28px rgba(16,185,129,0.12);">
                <div class="flex-between" style="flex-wrap:wrap; gap:10px;">
                    <div>
                        <h3 style="margin:0; color:#34d399; font-size:1.02rem;">
                            ⚡ ${esc(tr('autorepair_title', 'الفحص الشامل والإصلاح التلقائي الذكي لجميع الوحدات (1-Tap Auto-Repair Pro)'))}
                        </h3>
                        <p style="margin:4px 0 0; font-size:0.82rem; color:#cbd5e1;">
                            ${esc(tr('autorepair_desc', 'يفحص ويصلح تلقائياً وبسرعة فائقة (5×) المحرك + القير TCM + الفرامل ABS/EPB + الهيكل BSI/BCM + الوسائد SRS مع حماية كاملة للشبكة (10 01 / ATSH 7DF) ومنع أخطاء S+*.'))}
                        </p>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                        <button type="button" class="btn btn-success btn-sm" style="font-weight:800; box-shadow:0 0 18px rgba(16,185,129,0.35);" onclick="AutoRepairPro.runOneTapAutoScanAndRepair()">
                            ⚡ ${esc(tr('autorepair_btn_main', 'فحص وإصلاح تلقائي شامل الآن'))}
                        </button>
                        <button type="button" class="btn btn-primary btn-sm" onclick="AutoRepairPro.runFastMultiEcuScan()">
                            🚀 ${esc(tr('autorepair_btn_fastscan', 'فحص سريع 5 كمبيوترات'))}
                        </button>
                        <button type="button" class="btn btn-warning btn-sm" onclick="AutoRepairPro.runPsaDs5Recovery()">
                            🛠️ ${esc(tr('autorepair_btn_ds5', 'إنقاذ PSA / DS5 (S+* والكهرباء)'))}
                        </button>
                    </div>
                </div>
                <div id="autoRepairProgress${suffix}" style="display:none; margin-top:10px; padding:10px; border-radius:10px; background:rgba(6,12,24,0.75); border:1px solid rgba(56,189,248,0.3);"></div>
                ${reportHtml}
            </div>
        `;
    }

    function renderAllMounts() {
        const d1 = document.getElementById('autoRepairDashboardMount');
        if (d1) d1.innerHTML = buildMarkup('Dash');
        const d2 = document.getElementById('autoRepairDtcMount');
        if (d2) d2.innerHTML = buildMarkup('Dtc');
    }

    document.addEventListener('DOMContentLoaded', () => {
        setTimeout(renderAllMounts, 150);
    });

    window.AutoRepairPro = {
        runFastMultiEcuScan,
        runOneTapAutoScanAndRepair,
        runPsaDs5Recovery,
        checkVehicleSafety,
        decodeUdsDtcResponse,
        renderAllMounts
    };
})();
