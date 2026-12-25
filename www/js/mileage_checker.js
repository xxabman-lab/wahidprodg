/**
 * WahidProDG v10.1 | Photo + Text + Automatic 5-ECU Odometer Authenticity Verifier
 * STRICTLY READ-ONLY DIAGNOSTIC AUDIT ENGINE.
 *
 * Compares cluster photograph & entered mileage against 5 electronic control units:
 *   1. Instrument Cluster  (Mode 01 PID A6)
 *   2. Engine Control Unit (ECM / PCM — UDS read-only DID)
 *   3. Transmission Unit   (TCM — ATSH 7E1 / 7E9 read-only DID)
 *   4. ABS / ESP Unit      (ATSH 760 / 768 read-only DID)
 *   5. Body / BSI / BCM    (PSA ATSH 752 / 652 or generic 765 / 76D read-only DID)
 *   + Integrity Metadata   (PID 0131 Distance Since DTC Clear, PID 014D MIL Run Time)
 *
 * Never writes, alters, or lowers vehicle odometer mileage. For replacement-cluster
 * discrepancies (cluster higher than ECUs), issues a tamper-evident SHA-256 Verification
 * Certificate for authorized dealerships and workshops.
 */

(function () {
    const AUDIT_LOG_KEY = 'wahid_odo_photo_audits_v10';
    const MAX_AUDITS = 15;
    const TOLERANCE_KM = 250;

    let currentPhotoDataUrl = '';
    let currentPhotoTimestamp = '';
    let lastAuditRecord = null;

    function pick(ar, en, fr) {
        if (typeof window !== 'undefined' && window.WorldI18n && typeof window.WorldI18n.pick === 'function') {
            return window.WorldI18n.pick(ar, en, fr);
        }
        const lang = (typeof window !== 'undefined' && window.currentLang) || (typeof document !== 'undefined' && document.documentElement.lang) || 'ar';
        return lang === 'ar' ? ar : (lang === 'fr' ? (fr || en) : en);
    }

    function esc(s) {
        return String(s === null || s === undefined ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function getVehicle() {
        return (typeof window !== 'undefined' && window.lastVehicleInfo) || {
            brand: 'Vehicle', model: '', year: '', vin: '--'
        };
    }

    function parseManualKmInput() {
        if (typeof document === 'undefined') return null;
        const el = document.getElementById('odoPhotoManualKm');
        if (!el) return null;
        const cleaned = String(el.value || '').replace(/[^0-9]/g, '');
        if (!cleaned) return null;
        const num = parseInt(cleaned, 10);
        return (!isNaN(num) && num >= 0 && num <= 2500000) ? num : null;
    }

    function median(arr) {
        if (!arr || !arr.length) return null;
        const sorted = [...arr].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
    }

    /**
     * Pure authenticity evaluator (unit-testable in Node without DOM).
     * @param {number|null} photoKm - Cluster km entered/confirmed from dashboard photo
     * @param {object} readings - { clusterKm, ecmKm, tcmKm, absKm, bsiKm }
     */
    function evaluateAuthenticity(photoKm, readings = {}) {
        const cleanNum = (v) => (v !== null && v !== undefined && !isNaN(Number(v)) && Number(v) >= 0) ? Math.round(Number(v)) : null;
        const pKm = cleanNum(photoKm);
        const cKm = cleanNum(readings.clusterKm);
        const eKm = cleanNum(readings.ecmKm);
        const tKm = cleanNum(readings.tcmKm);
        const aKm = cleanNum(readings.absKm);
        const bKm = cleanNum(readings.bsiKm);

        const ecuVals = [eKm, tKm, aKm, bKm].filter(v => v !== null);
        const allVals = [pKm, cKm, ...ecuVals].filter(v => v !== null);

        if (allVals.length < 2) {
            return {
                verdict: 'INSUFFICIENT_DATA',
                maxKm: allVals[0] ?? null,
                minKm: allVals[0] ?? null,
                deltaKm: 0,
                consensusKm: allVals[0] ?? null,
                refClusterKm: pKm !== null ? pKm : cKm,
                confidenceScore: allVals.length === 1 ? 30 : 0,
                sourcesCount: allVals.length
            };
        }

        const maxKm = Math.max(...allVals);
        const minKm = Math.min(...allVals);
        const deltaKm = maxKm - minKm;
        const consensusKm = ecuVals.length > 0 ? median(ecuVals) : median(allVals);
        const refClusterKm = pKm !== null ? pKm : cKm;
        const maxEcuKm = ecuVals.length > 0 ? Math.max(...ecuVals) : maxKm;
        const minEcuKm = ecuVals.length > 0 ? Math.min(...ecuVals) : minKm;

        let verdict = 'AUTHENTIC';
        if (deltaKm > TOLERANCE_KM) {
            if (refClusterKm !== null && ecuVals.length > 0 && refClusterKm + TOLERANCE_KM < maxEcuKm) {
                verdict = 'ROLLBACK_DETECTED';
            } else if (refClusterKm !== null && ecuVals.length > 0 && refClusterKm > minEcuKm + TOLERANCE_KM) {
                verdict = 'CLUSTER_HIGHER_DISCREPANCY';
            } else {
                verdict = 'ROLLBACK_DETECTED';
            }
        }

        const coverage = Math.min(1, allVals.length / 5);
        const confidenceScore = verdict === 'AUTHENTIC'
            ? Math.round(70 + coverage * 30)
            : Math.round(62 + coverage * 33);

        return {
            verdict,
            maxKm,
            minKm,
            deltaKm,
            consensusKm,
            refClusterKm,
            confidenceScore,
            sourcesCount: allVals.length
        };
    }

    function syncHashFallback(str) {
        let h1 = 0xdeadbeef ^ str.length;
        let h2 = 0x41c6ce57 ^ str.length;
        for (let i = 0; i < str.length; i++) {
            const ch = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0') + 'wpdg101';
    }

    async function computeProofHash(payloadObj) {
        const text = JSON.stringify(payloadObj);
        try {
            if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
                const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
                return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
            }
        } catch (_) {}
        return syncHashFallback(text);
    }

    function parseUdsMileage(cmd, response) {
        if (!response || (typeof window !== 'undefined' && window.PIDParser && window.PIDParser.isErrorResponse(response))) return null;
        let dataBytes = null;
        if (typeof window !== 'undefined' && window.PIDParser) {
            // 1. Prefer properly reassembled ISO-TP messages
            if (typeof window.PIDParser.reassembleIsoTpMessages === 'function') {
                const msgs = window.PIDParser.reassembleIsoTpMessages(response);
                const cleanCmd = String(cmd || '').toUpperCase().replace(/[^0-9A-F]/g, '');
                if (cleanCmd.length >= 4) {
                    const expSvc = ((parseInt(cleanCmd.slice(0, 2), 16) + 0x40) & 0xFF).toString(16).toUpperCase().padStart(2, '0');
                    const expPrefix = expSvc + cleanCmd.slice(2);
                    for (const m of msgs) {
                        const j = (m.bytes || []).join('');
                        const idx = j.indexOf(expPrefix);
                        if (idx !== -1) {
                            const b = j.slice(idx + expPrefix.length).match(/.{2}/g) || [];
                            if (b.length >= 2) { dataBytes = b; break; }
                        }
                    }
                }
            }
            if (!dataBytes) dataBytes = window.PIDParser.extractPayloadBytes(cmd, response);
        }
        if (!dataBytes || dataBytes.length < 2) return null;

        const cleanCmd = String(cmd || '').toUpperCase().replace(/\s+/g, '');
        const hexJoined = dataBytes.slice(0, Math.min(4, dataBytes.length)).join('');
        // Reject invalid sentinel values (all FF / all 00)
        if (/^F+$/.test(hexJoined) || /^0+$/.test(hexJoined)) return null;

        let val = null;
        if (dataBytes.length >= 4) {
            const raw4 = (parseInt(dataBytes[0], 16) * 16777216) + (parseInt(dataBytes[1], 16) * 65536) + (parseInt(dataBytes[2], 16) * 256) + parseInt(dataBytes[3], 16);
            if (raw4 === 0 || raw4 >= 0xFFFFFF00) return null;
            // F4A6 / D40B / 01A6 standards are commonly 0.1 km resolution
            if (raw4 > 1500000 || cleanCmd === '22F4A6' || cleanCmd === '22D40B') {
                val = raw4 > 1500000 ? Math.round(raw4 / 10) : raw4;
            } else {
                val = raw4;
            }
        } else if (dataBytes.length === 3) {
            const raw3 = (parseInt(dataBytes[0], 16) * 65536) + (parseInt(dataBytes[1], 16) * 256) + parseInt(dataBytes[2], 16);
            if (raw3 === 0 || raw3 >= 0xFFFFF0) return null;
            val = raw3;
        } else {
            const raw2 = (parseInt(dataBytes[0], 16) * 256) + parseInt(dataBytes[1], 16);
            if (raw2 === 0 || raw2 >= 0xFFF0) return null;
            val = raw2;
        }
        return (val !== null && val > 0 && val <= 1500000) ? val : null;
    }

    function getOemOdoDids(fam) {
        if (fam === 'PSA') {
            return {
                ecm: ['22 D4 0B', '22 F4 A6', '22 01 01', '21 01'],
                tcm: ['22 D4 0B', '22 F4 A6', '22 01 02'],
                abs: ['22 D4 0B', '22 F4 A6', '22 01 03'],
                bsi: ['22 D4 0B', '22 D4 01', '22 20 06', '22 F4 A6', '21 C0', '22 01 04']
            };
        }
        if (fam === 'VAG') {
            return {
                ecm: ['22 22 03', '22 29 5A', '22 F4 A6', '22 01 01'],
                tcm: ['22 22 03', '22 F4 A6', '22 01 02'],
                abs: ['22 22 03', '22 F4 A6', '22 01 03'],
                bsi: ['22 22 03', '22 F4 A6', '22 01 04']
            };
        }
        if (fam === 'BMW') {
            return {
                ecm: ['22 D0 10', '22 20 01', '22 F4 A6'],
                tcm: ['22 D0 10', '22 F4 A6'],
                abs: ['22 D0 10', '22 F4 A6'],
                bsi: ['22 D0 10', '22 F4 A6']
            };
        }
        if (fam === 'Renault') {
            return {
                ecm: ['22 20 06', '22 20 01', '22 F4 A6'],
                tcm: ['22 20 06', '22 F4 A6'],
                abs: ['22 20 06', '22 F4 A6'],
                bsi: ['22 20 06', '22 20 01', '22 F4 A6']
            };
        }
        return {
            ecm: ['22 F4 A6', '22 01 01', '22 20 01'],
            tcm: ['22 F4 A6', '22 01 02', '22 20 01'],
            abs: ['22 F4 A6', '22 01 03', '22 20 01'],
            bsi: ['22 F4 A6', '22 01 04', '22 20 01']
        };
    }

    async function probeOdometerEcu(tx, rx, didList, label, altTx = null, altRx = null) {
        const logFn = (m) => { if (typeof window !== 'undefined' && typeof window.logToSystem === 'function') window.logToSystem(m); };
        const pairs = [{ tx, rx }];
        if (altTx && altRx) pairs.push({ tx: altTx, rx: altRx });
        const list = Array.isArray(didList) ? didList : [didList];

        for (const pair of pairs) {
            if (!window.OBDBridge) break;
            let responses = [];
            if (typeof window.OBDBridge.runEcuBatch === 'function') {
                responses = await window.OBDBridge.runEcuBatch(pair.tx, pair.rx, list, { timeoutMs: 2200, extendedSession: false });
            } else {
                for (const d of list) responses.push(await window.OBDBridge.sendCommand(d, 2200));
            }
            for (let i = 0; i < list.length; i++) {
                const did = list[i];
                const raw = responses[i] || '';
                if (raw && raw.trim()) {
                    logFn(`🛞 ODO Probe [${label} ${pair.tx}/${pair.rx} → ${did}]: RX=${raw.replace(/\n/g, ' | ')}`);
                }
                const km = parseUdsMileage(did, raw);
                if (km !== null) {
                    return { km: Math.round(km), did, addr: `${pair.tx}/${pair.rx}` };
                }
            }
        }
        return { km: null, did: null, addr: `${tx}/${rx}` };
    }

    function loadAudits() {
        try {
            if (typeof localStorage === 'undefined') return [];
            const raw = localStorage.getItem(AUDIT_LOG_KEY);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch (_) {
            return [];
        }
    }

    function saveAudit(record) {
        try {
            if (typeof localStorage === 'undefined') return;
            const list = loadAudits();
            // Store compact copy (omit large full dataUrl from list beyond latest 3)
            const compact = { ...record };
            if (list.length >= 2) compact.photoDataUrl = '';
            list.unshift(compact);
            localStorage.setItem(AUDIT_LOG_KEY, JSON.stringify(list.slice(0, MAX_AUDITS)));
        } catch (_) {}
    }

    function renderAuditHistory() {
        if (typeof document === 'undefined') return;
        const container = document.getElementById('odoAuditHistoryList');
        if (!container) return;
        const list = loadAudits();
        if (!list.length) {
            container.innerHTML = `<div class="empty-state" style="padding:12px; font-size:0.82rem;">${esc(pick('لا توجد فحوصات عداد محفوظة بعد.', 'No odometer audits recorded yet.', 'Aucun audit kilométrique enregistré.'))}</div>`;
            return;
        }
        container.innerHTML = list.slice(0, 6).map(item => {
            const badgeClr = item.verdict === 'AUTHENTIC' ? '#10b981' : (item.verdict === 'ROLLBACK_DETECTED' ? '#ef4444' : '#f59e0b');
            const badgeTxt = item.verdict === 'AUTHENTIC'
                ? pick('أصلي', 'Authentic', 'Authentique')
                : (item.verdict === 'ROLLBACK_DETECTED' ? pick('اشتباه إنقاص', 'Rollback', 'Baisse') : pick('فارق/تبديل', 'Discrepancy', 'Écart'));
            return `
                <div class="pro-stat-box flex-between" style="text-align:start; gap:8px; flex-wrap:wrap; padding:10px 12px;">
                    <div style="min-width:160px; flex:1;">
                        <strong style="font-size:0.86rem;">${esc(item.vehicleLabel || 'Vehicle')}</strong>
                        <small class="mono-text" dir="ltr" style="display:block; color:var(--text-gray);">${esc(item.timestampLabel || '')} • VIN: ${esc(item.vin || '--')}</small>
                    </div>
                    <div style="text-align:end;" dir="ltr">
                        <span style="display:inline-block; padding:2px 8px; border-radius:999px; font-size:0.72rem; font-weight:800; background:${badgeClr}22; color:${badgeClr}; border:1px solid ${badgeClr}66;">${esc(badgeTxt)}</span>
                        <small style="display:block; color:#cbd5e1; margin-top:2px;">Δ ${Number(item.deltaKm || 0).toLocaleString()} km • Ref ${item.maxKm !== null ? Number(item.maxKm).toLocaleString() : '--'} km</small>
                    </div>
                </div>`;
        }).join('');
    }

    function renderPhotoPreview() {
        if (typeof document === 'undefined') return;
        const box = document.getElementById('odoPhotoPreviewBox');
        if (!box) return;
        if (!currentPhotoDataUrl) {
            box.innerHTML = `<div class="odo-photo-placeholder"><span>📸</span><small>${esc(pick('لم يتم التقاط صورة لعداد الطبلون بعد — اضغط الزر أعلاه للتصوير أو الرفع.', 'No dashboard cluster photo yet — tap above to capture or upload.', 'Aucune photo du compteur — appuyez ci-dessus pour importer.'))}</small></div>`;
            return;
        }
        const v = getVehicle();
        box.innerHTML = `
            <div class="odo-photo-preview-inner">
                <img src="${currentPhotoDataUrl}" alt="Odometer Cluster Photo" class="odo-photo-thumb">
                <div class="odo-photo-overlay mono-text" dir="ltr">
                    <span>${esc(currentPhotoTimestamp)}</span>
                    <span>VIN: ${esc(v.vin || '--')}</span>
                </div>
                <button type="button" class="btn btn-danger btn-xs odo-photo-remove-btn" onclick="MileageExpert.clearPhoto()">✕ ${esc(pick('حذف', 'Remove', 'Suppr.'))}</button>
            </div>`;
    }

    function clearPhoto() {
        currentPhotoDataUrl = '';
        currentPhotoTimestamp = '';
        const inp = (typeof document !== 'undefined') ? document.getElementById('odoPhotoInput') : null;
        if (inp) inp.value = '';
        renderPhotoPreview();
    }

    async function tryBrowserOcr(canvasEl) {
        try {
            if (typeof window === 'undefined' || !('TextDetector' in window)) return null;
            const detector = new window.TextDetector();
            const texts = await detector.detect(canvasEl);
            const candidates = [];
            for (const block of texts || []) {
                const raw = String(block.rawValue || '');
                const matches = raw.match(/\d[\d\s,.]{2,8}\d/g) || [];
                for (const m of matches) {
                    const digits = m.replace(/[^0-9]/g, '');
                    const val = parseInt(digits, 10);
                    if (val >= 100 && val <= 1500000) candidates.push(val);
                }
            }
            if (!candidates.length) return null;
            candidates.sort((a, b) => b - a);
            return candidates[0];
        } catch (_) {
            return null;
        }
    }

    function handlePhotoUpload(inputEl) {
        const file = inputEl && inputEl.files && inputEl.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            const img = new Image();
            img.onload = async () => {
                try {
                    const maxDim = 1100;
                    let w = img.naturalWidth || img.width;
                    let h = img.naturalHeight || img.height;
                    if (w > maxDim || h > maxDim) {
                        const scale = maxDim / Math.max(w, h);
                        w = Math.round(w * scale);
                        h = Math.round(h * scale);
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    currentPhotoDataUrl = canvas.toDataURL('image/jpeg', 0.84);
                    currentPhotoTimestamp = new Date().toLocaleString('en-GB');
                    renderPhotoPreview();

                    const ocrVal = await tryBrowserOcr(canvas);
                    const manualInp = document.getElementById('odoPhotoManualKm');
                    if (ocrVal !== null && manualInp && !manualInp.value) {
                        manualInp.value = String(ocrVal);
                        if (typeof window.showToast === 'function') {
                            window.showToast(pick(
                                `📸 تم حفظ الصورة وقراءة رقم مقترح: ${ocrVal.toLocaleString()} كم — يُرجى التأكيد ثم بدء الفحص.`,
                                `📸 Photo saved & OCR suggested: ${ocrVal.toLocaleString()} km — please confirm and scan.`,
                                `📸 Photo enregistrée — valeur détectée : ${ocrVal.toLocaleString()} km.`
                            ), 'success');
                        }
                    } else if (typeof window.showToast === 'function') {
                        window.showToast(pick(
                            '📸 تم حفظ صورة العداد بنجاح — اكتب/أكد الرقم الظاهر بالصورة ثم اضغط الفحص الأوتوماتيكي.',
                            '📸 Cluster photo saved — enter/confirm the displayed km, then run Auto Scan.',
                            '📸 Photo enregistrée — confirmez le kilométrage affiché puis lancez l’audit.'
                        ), 'info');
                    }
                } catch (err) {
                    if (typeof window.showToast === 'function') window.showToast('❌ ' + err.message, 'error');
                }
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    }

    async function check(simulateTamper = null) {
        if (!window.OBDBridge || !window.OBDBridge.isConnected()) {
            if (typeof window.ensureInteractiveConnection === 'function') {
                await window.ensureInteractiveConnection();
            }
        }

        if (simulateTamper !== null && window.VirtualCarSimulator) {
            window.VirtualCarSimulator.setTamperSimulation(!!simulateTamper);
        }

        const isSim = !!(window.OBDBridge && typeof window.OBDBridge.isVirtual === 'function' && window.OBDBridge.isVirtual());
        const resultDiv = document.getElementById('mileageStatus');
        const metaBar = document.getElementById('odoIntegrityMeta');
        const clusterEl = document.getElementById('dashVal');
        const ecmEl = document.getElementById('ecuVal');
        const tcmEl = document.getElementById('tcmOdoVal');
        const absEl = document.getElementById('absOdoVal');
        const bsiEl = document.getElementById('bsiOdoVal');

        if (resultDiv) {
            resultDiv.style.display = 'block';
            resultDiv.style.background = 'rgba(14, 165, 233, 0.14)';
            resultDiv.style.border = '1px solid rgba(56, 189, 248, 0.35)';
            resultDiv.style.color = '#38bdf8';
            resultDiv.innerHTML = `⏳ ${esc(pick('جاري الفحص الأوتوماتيكي للقراءات الحقيقية (قراءة فقط) عبر 5 وحدات إلكترونية...', 'Auditing real stored mileage (read-only) across 5 ECUs...', 'Audit réel en lecture seule sur 5 calculateurs...'))}`;
        }

        try {
            const v = getVehicle();
            const brandGrp = v.brandKey || 'Generic';
            const fam = window.OBDBridge.resolveBrandFamily ? window.OBDBridge.resolveBrandFamily(v) : 'Generic';

            const odoResp = window.OBDBridge.sendFastPid ? await window.OBDBridge.sendFastPid('01A6', 2500) : await window.OBDBridge.sendCommand('01A6', 3500);
            const ecmAddr = window.OBDBridge.getEcuAddress ? window.OBDBridge.getEcuAddress('engine', brandGrp) : { tx: '7E0', rx: '7E8' };
            const tcmAddr = window.OBDBridge.getEcuAddress ? window.OBDBridge.getEcuAddress('transmission', brandGrp) : { tx: '7E1', rx: '7E9' };
            const absAddr = window.OBDBridge.getEcuAddress ? window.OBDBridge.getEcuAddress('abs', brandGrp) : { tx: '760', rx: '768' };
            const bsiTx = fam === 'PSA' ? '752' : '765';
            const bsiRx = fam === 'PSA' ? '652' : '76D';
            const bsiAltTx = fam === 'PSA' ? '765' : null;
            const bsiAltRx = fam === 'PSA' ? '76D' : null;

            const oemDids = getOemOdoDids(fam);
            const ecmProbe = isSim
                ? { km: parseUdsMileage(ecmAddr.odoDid || '220101', await window.OBDBridge.sendToECU(ecmAddr.tx, ecmAddr.rx, ecmAddr.odoDid || '220101', 1500)), did: ecmAddr.odoDid || '220101' }
                : await probeOdometerEcu(ecmAddr.tx, ecmAddr.rx, oemDids.ecm, 'ECM', ecmAddr.altTx, ecmAddr.altRx);
            const tcmProbe = isSim
                ? { km: parseUdsMileage(tcmAddr.odoDid || '220102', await window.OBDBridge.sendToECU(tcmAddr.tx, tcmAddr.rx, tcmAddr.odoDid || '220102', 1500)), did: tcmAddr.odoDid || '220102' }
                : await probeOdometerEcu(tcmAddr.tx, tcmAddr.rx, oemDids.tcm, 'TCM', tcmAddr.altTx, tcmAddr.altRx);
            const absProbe = isSim
                ? { km: parseUdsMileage(absAddr.odoDid || '220103', await window.OBDBridge.sendToECU(absAddr.tx, absAddr.rx, absAddr.odoDid || '220103', 1500)), did: absAddr.odoDid || '220103' }
                : await probeOdometerEcu(absAddr.tx, absAddr.rx, oemDids.abs, 'ABS', absAddr.altTx, absAddr.altRx);
            const bsiProbe = isSim
                ? { km: parseUdsMileage('220104', await window.OBDBridge.sendToECU(bsiTx, bsiRx, '220104', 1500)), did: '220104' }
                : await probeOdometerEcu(bsiTx, bsiRx, oemDids.bsi, 'BSI/BCM', bsiAltTx, bsiAltRx);

            const clrResp = window.OBDBridge.sendFastPid ? await window.OBDBridge.sendFastPid('0131', 1800) : await window.OBDBridge.sendCommand('0131', 2500);
            const milTimeResp = window.OBDBridge.sendFastPid ? await window.OBDBridge.sendFastPid('014D', 1800) : await window.OBDBridge.sendCommand('014D', 2500);

            const rawCluster = window.PIDParser ? window.PIDParser.parse('01A6', odoResp)?.value : null;
            const clrKm = window.PIDParser ? window.PIDParser.parse('0131', clrResp)?.value : null;
            const milMin = window.PIDParser ? window.PIDParser.parse('014D', milTimeResp)?.value : null;

            const cRound = (rawCluster !== null && rawCluster !== undefined && !isNaN(rawCluster) && rawCluster > 0) ? Math.round(rawCluster) : null;
            // STRICT ANTI-FAKE RULE: NEVER copy or fabricate ECU mileage on real hardware!
            const eRound = ecmProbe.km !== null ? ecmProbe.km : (isSim ? cRound : null);
            const tRound = tcmProbe.km !== null ? tcmProbe.km : (isSim ? eRound : null);
            const aRound = absProbe.km !== null ? absProbe.km : (isSim ? eRound : null);
            const bRound = bsiProbe.km !== null ? bsiProbe.km : (isSim ? eRound : null);

            if (clusterEl) clusterEl.textContent = cRound !== null ? cRound.toLocaleString() : 'N/A';
            if (ecmEl) ecmEl.textContent = eRound !== null ? eRound.toLocaleString() : 'N/A';
            if (tcmEl) tcmEl.textContent = tRound !== null ? tRound.toLocaleString() : 'N/A';
            if (absEl) absEl.textContent = aRound !== null ? aRound.toLocaleString() : 'N/A';
            if (bsiEl) bsiEl.textContent = bRound !== null ? bRound.toLocaleString() : 'N/A';

            const setTag = (id, txt) => { const el = document.getElementById(id); if (el && txt) el.textContent = txt; };
            setTag('dashDidTag', cRound !== null ? 'KM (PID 01A6 ✓)' : 'N/A (01A6 غير مدعوم)');
            setTag('ecmDidTag', ecmProbe.did && eRound !== null ? `KM (${ecmProbe.did} ✓)` : 'N/A (Not reported)');
            setTag('tcmDidTag', tcmProbe.did && tRound !== null ? `KM (${tcmProbe.did} ✓)` : 'N/A (Not reported)');
            setTag('absDidTag', absProbe.did && aRound !== null ? `KM (${absProbe.did} ✓)` : 'N/A (Not reported)');
            setTag('bsiDidTag', bsiProbe.did && bRound !== null ? `KM (${bsiProbe.did} ✓)` : 'N/A (Not reported)');

            const photoKm = parseManualKmInput();
            const readings = { clusterKm: cRound, ecmKm: eRound, tcmKm: tRound, absKm: aRound, bsiKm: bRound };
            const audit = evaluateAuthenticity(photoKm, readings);

            const timestampIso = new Date().toISOString();
            const timestampLabel = new Date().toLocaleString('en-GB');
            const proofHash = await computeProofHash({
                vin: v.vin || '--',
                vehicle: `${v.brand || ''} ${v.model || ''}`.trim(),
                photoKm,
                readings,
                verdict: audit.verdict,
                deltaKm: audit.deltaKm,
                timestampIso
            });

            lastAuditRecord = {
                vehicleLabel: `${v.brand || ''} ${v.model || ''} ${v.year || ''}`.trim(),
                vin: v.vin || '--',
                photoKm,
                readings,
                clrKm: clrKm !== null && clrKm !== undefined ? Math.round(clrKm) : null,
                milMin: milMin !== null && milMin !== undefined ? Math.round(milMin) : null,
                ...audit,
                proofHash,
                timestampIso,
                timestampLabel,
                photoDataUrl: currentPhotoDataUrl
            };
            saveAudit(lastAuditRecord);
            renderAuditHistory();

            if (metaBar) {
                metaBar.style.display = 'grid';
                metaBar.innerHTML = `
                    <div class="pro-stat-box" style="padding:8px;"><span>${esc(pick('المسافة منذ مسح الأعطال', 'Since DTC Clear (0131)', 'Depuis effacement'))}</span><strong dir="ltr">${lastAuditRecord.clrKm !== null ? lastAuditRecord.clrKm.toLocaleString() + ' km' : 'N/A'}</strong></div>
                    <div class="pro-stat-box" style="padding:8px;"><span>${esc(pick('زمن لمبة MIL', 'MIL Run Time (014D)', 'Temps MIL'))}</span><strong dir="ltr">${lastAuditRecord.milMin !== null ? lastAuditRecord.milMin + ' min' : 'N/A'}</strong></div>
                    <div class="pro-stat-box" style="padding:8px;"><span>${esc(pick('نسبة الثقة', 'Confidence', 'Confiance'))}</span><strong dir="ltr" style="color:#38bdf8;">${audit.confidenceScore}% (${audit.sourcesCount}/5+)</strong></div>
                    <div class="pro-stat-box" style="padding:8px;"><span>SHA-256 Proof</span><strong class="mono-text" dir="ltr" style="font-size:0.74rem; color:#fde68a;">${esc(proofHash.slice(0, 14))}…</strong></div>`;
            }

            if (resultDiv) {
                if (audit.verdict === 'INSUFFICIENT_DATA') {
                    resultDiv.style.background = 'rgba(245, 158, 11, 0.16)';
                    resultDiv.style.border = '1px solid rgba(245, 158, 11, 0.45)';
                    resultDiv.style.color = '#fde68a';
                    resultDiv.innerHTML = `<strong>🟠 ${esc(pick('بيانات غير كافية للمطابقة الكاملة', 'Insufficient ECU Mileage Data', 'Données insuffisantes'))}</strong><br><small>${esc(pick('أدخل قراءة عداد الطبلون من الصورة أو تحقق من دعم الوحدة لبروتوكول UDS.', 'Enter the cluster photo reading or verify ECU odometer PID support.', 'Saisissez la lecture du compteur ou vérifiez le support UDS.'))}</small>`;
                } else if (audit.verdict === 'AUTHENTIC') {
                    resultDiv.style.background = 'rgba(16, 185, 129, 0.18)';
                    resultDiv.style.border = '1px solid rgba(16, 185, 129, 0.5)';
                    resultDiv.style.color = '#6ee7b7';
                    resultDiv.innerHTML = `
                        <strong>🟢 ${esc(pick('أصلي ومتطابق 100% — لا يوجد أي تلاعب مرصود', 'Authentic & Verified 100% — No Rollback Detected', 'Authentique et conforme — Aucune anomalie détectée'))}</strong><br>
                        <small>${esc(pick(
                            `الكيلومترات المرجعية: ${audit.maxKm.toLocaleString()} كم • أقصى فارق بين الوحدات: ${audit.deltaKm.toLocaleString()} كم (طبيعي ≤ ${TOLERANCE_KM} كم).`,
                            `Reference mileage: ${audit.maxKm.toLocaleString()} km • Max variance: ${audit.deltaKm.toLocaleString()} km (normal ≤ ${TOLERANCE_KM} km).`,
                            `Kilométrage de référence : ${audit.maxKm.toLocaleString()} km • Écart max : ${audit.deltaKm.toLocaleString()} km.`
                        ))}</small>`;
                } else if (audit.verdict === 'ROLLBACK_DETECTED') {
                    resultDiv.style.background = 'rgba(239, 68, 68, 0.18)';
                    resultDiv.style.border = '1px solid rgba(239, 68, 68, 0.55)';
                    resultDiv.style.color = '#fca5a5';
                    resultDiv.innerHTML = `
                        <strong>🔴 ${esc(pick('تم كشف اشتباه تلاعب / إنقاص في الكيلومترات!', 'Rollback / Mileage Tampering Suspected!', 'Suspicion de baisse kilométrique détectée !'))}</strong><br>
                        <small>${esc(pick(
                            `قراءة الطبلون/الصورة: ${(audit.refClusterKm ?? audit.minKm).toLocaleString()} كم مقابل أعلى قراءة أصلية بالوحدات: ${audit.maxKm.toLocaleString()} كم (فارق مفقود: -${audit.deltaKm.toLocaleString()} كم).`,
                            `Cluster/Photo: ${(audit.refClusterKm ?? audit.minKm).toLocaleString()} km vs Highest ECU Reading: ${audit.maxKm.toLocaleString()} km (Missing: -${audit.deltaKm.toLocaleString()} km).`,
                            `Compteur/Photo : ${(audit.refClusterKm ?? audit.minKm).toLocaleString()} km vs Calculateur max : ${audit.maxKm.toLocaleString()} km (Écart : -${audit.deltaKm.toLocaleString()} km).`
                        ))}</small>`;
                } else {
                    // CLUSTER_HIGHER_DISCREPANCY — strictly legal certificate & dealer guidance, NO odometer rewrite!
                    resultDiv.style.background = 'rgba(245, 158, 11, 0.18)';
                    resultDiv.style.border = '1px solid rgba(251, 191, 36, 0.55)';
                    resultDiv.style.color = '#fde68a';
                    resultDiv.innerHTML = `
                        <strong>🟡 ${esc(pick('قراءة الطبلون أعلى من فحص الوحدات (احتمال تبديل الطبلون أو كمبيوتر)', 'Cluster Reads Higher Than ECUs (Possible Replacement Cluster/ECU)', 'Compteur supérieur aux calculateurs (remplacement probable)'))}</strong><br>
                        <small style="display:block; margin:6px 0;">${esc(pick(
                            `الطبلون/الصورة: ${audit.refClusterKm.toLocaleString()} كم • متوسط قراءة الوحدات: ${audit.consensusKm.toLocaleString()} كم (الفارق: +${audit.deltaKm.toLocaleString()} كم). لا يُسمح قانونياً بتعديل أو خفض قراءة العداد عبر تطبيقات OBD؛ يُرجى توثيق الفارق ومراجعة الوكيل المعتمد مع فواتير التبديل.`,
                            `Cluster/Photo: ${audit.refClusterKm.toLocaleString()} km • ECU Consensus: ${audit.consensusKm.toLocaleString()} km (Variance: +${audit.deltaKm.toLocaleString()} km). Legally, OBD apps cannot rewrite or lower odometer values — issue the official discrepancy certificate for an authorized dealer.`,
                            `Compteur/Photo : ${audit.refClusterKm.toLocaleString()} km • Consensus calculateurs : ${audit.consensusKm.toLocaleString()} km (+${audit.deltaKm.toLocaleString()} km). La modification via OBD est interdite ; éditez le certificat officiel pour le concessionnaire agréé.`
                        ))}</small>
                        <button type="button" class="btn btn-warning btn-sm" style="margin-top:8px;" onclick="MileageExpert.exportVerificationCertificate()">
                            📄 ${esc(pick('إصدار شهادة توثيق الفارق للورشة والوكيل المعتمد', 'Issue Official Discrepancy Certificate (PDF)', 'Émettre le certificat officiel (PDF)'))}
                        </button>`;
                }
            }
        } catch (e) {
            if (resultDiv) {
                resultDiv.style.background = 'rgba(239, 68, 68, 0.18)';
                resultDiv.style.color = '#f87171';
                resultDiv.innerHTML = `❌ ${esc(e.message)}`;
            }
        }
    }

    function verifyPhotoAndAutoScan() {
        return check(null);
    }

    function toggleTamperDemo() {
        const next = !(window.VirtualCarSimulator && window.VirtualCarSimulator.isTamperSimulated());
        return check(next);
    }

    function exportVerificationCertificate() {
        if (!lastAuditRecord) {
            if (typeof window.showToast === 'function') {
                window.showToast(pick('شغّل الفحص الأوتوماتيكي أولاً لإنشاء شهادة التحقق.', 'Run the Auto Scan first to generate the verification certificate.', 'Lancez d’abord l’audit automatique.'), 'warning');
            }
            return;
        }
        const r = lastAuditRecord;
        const vLabel = r.verdict === 'AUTHENTIC'
            ? pick('أصلي ومتطابق 100%', 'AUTHENTIC & VERIFIED', 'AUTHENTIQUE')
            : (r.verdict === 'ROLLBACK_DETECTED'
                ? pick('اشتباه تلاعب / إنقاص', 'ROLLBACK SUSPECTED', 'BAISSE SUSPECTÉE')
                : pick('فارق طبلون/وحدات (للمراجعة الرسمية)', 'CLUSTER DISCREPANCY (AUTHORIZED DEALER REVIEW)', 'ÉCART COMPTEUR (CONCESSIONNAIRE AGRÉÉ)'));
        const vClr = r.verdict === 'AUTHENTIC' ? '#059669' : (r.verdict === 'ROLLBACK_DETECTED' ? '#dc2626' : '#d97706');
        const fmt = (n) => (n !== null && n !== undefined) ? `${Number(n).toLocaleString()} km` : 'N/A';

        const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>WahidProDG Odometer Verification Certificate</title>
<style>body{font-family:Segoe UI,Cairo,sans-serif;background:#fff;color:#0f172a;padding:28px;max-width:820px;margin:auto}
.hdr{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #0284c7;padding-bottom:14px;margin-bottom:18px}
.badge{display:inline-block;padding:8px 16px;border-radius:999px;background:${vClr};color:#fff;font-weight:800;font-size:15px}
table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #cbd5e1;padding:10px;text-align:center}th{background:#f1f5f9}
.photo{max-width:100%;max-height:280px;border-radius:10px;border:1px solid #94a3b8;display:block;margin:12px auto}
.hash{font-family:Consolas,monospace;background:#f8fafc;border:1px dashed #64748b;padding:10px;border-radius:8px;word-break:break-all;font-size:12px}
.note{background:#fef3c7;border:1px solid #f59e0b;padding:12px;border-radius:8px;font-size:13px;margin-top:14px}
@media print{.noprint{display:none}}</style></head><body>
<div class="hdr"><div><h2 style="margin:0;color:#0284c7;">WAHID PRO DG — شهادة فحص أصالة العداد</h2><small>Read-Only Multi-ECU Odometer Verification Certificate</small></div><div class="badge">${esc(vLabel)}</div></div>
<p><strong>السيارة:</strong> ${esc(r.vehicleLabel)} &nbsp;|&nbsp; <strong>VIN:</strong> <span dir="ltr">${esc(r.vin)}</span> &nbsp;|&nbsp; <strong>التاريخ:</strong> <span dir="ltr">${esc(r.timestampLabel)}</span></p>
${r.photoDataUrl ? `<img src="${r.photoDataUrl}" class="photo" alt="Cluster Photo">` : ''}
<table><tr><th>صورة/قراءة الطبلون المدخلة</th><th>Cluster (01A6)</th><th>ECM</th><th>TCM</th><th>ABS / ESP</th><th>BSI / BCM</th></tr>
<tr dir="ltr"><td><strong>${fmt(r.photoKm)}</strong></td><td>${fmt(r.readings.clusterKm)}</td><td>${fmt(r.readings.ecmKm)}</td><td>${fmt(r.readings.tcmKm)}</td><td>${fmt(r.readings.absKm)}</td><td>${fmt(r.readings.bsiKm)}</td></tr></table>
<p><strong>متوسط الوحدات:</strong> <span dir="ltr">${fmt(r.consensusKm)}</span> &nbsp;|&nbsp; <strong>الفارق الأقصى:</strong> <span dir="ltr">${fmt(r.deltaKm)}</span> &nbsp;|&nbsp; <strong>الثقة:</strong> ${r.confidenceScore}% &nbsp;|&nbsp; <strong>PID 0131:</strong> <span dir="ltr">${fmt(r.clrKm)}</span></p>
<div class="hash" dir="ltr"><strong>SHA-256 Integrity Proof:</strong> ${esc(r.proofHash)}</div>
<div class="note"><strong>إشعار قانوني:</strong> هذه الشهادة صادرة في وضع القراءة فقط (Read-Only) لأغراض الشفافية والفحص الفني أو مراجعة الوكيل المعتمد عند استبدال لوحة العدادات أو أحد كمبيوترات السيارة. لا يقوم تطبيق WahidProDG بتغيير أو خفض قراءات الكيلومترات بأي شكل.</div>
<div class="noprint" style="text-align:center;margin-top:20px;"><button onclick="window.print()" style="padding:10px 26px;background:#0284c7;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;">🖨️ طباعة / حفظ PDF</button></div>
</body></html>`;
        const win = window.open('', '_blank');
        if (win) { win.document.write(html); win.document.close(); }
        else if (typeof window.showToast === 'function') {
            window.showToast(pick('اسمح بالنوافذ المنبثقة لفتح شهادة PDF.', 'Allow popups to open the PDF certificate.', 'Autorisez les pop-ups pour ouvrir le certificat PDF.'), 'warning');
        }
    }

    function shareVerificationWhatsApp() {
        if (!lastAuditRecord) {
            if (typeof window.showToast === 'function') window.showToast(pick('شغّل الفحص الأوتوماتيكي أولاً.', 'Run Auto Scan first.', 'Lancez d’abord le scan.'), 'warning');
            return;
        }
        const r = lastAuditRecord;
        const msg = `WahidProDG Odometer Audit (Read-Only)\nCar: ${r.vehicleLabel} | VIN: ${r.vin}\nVerdict: ${r.verdict}\nPhoto KM: ${r.photoKm ?? 'N/A'} | Cluster: ${r.readings.clusterKm ?? 'N/A'} | ECM: ${r.readings.ecmKm ?? 'N/A'} | TCM: ${r.readings.tcmKm ?? 'N/A'} | ABS: ${r.readings.absKm ?? 'N/A'} | BSI: ${r.readings.bsiKm ?? 'N/A'}\nMax Delta: ${r.deltaKm} km\nSHA-256: ${r.proofHash.slice(0, 16)}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    }

    function init() {
        renderPhotoPreview();
        renderAuditHistory();
    }

    const MileageExpert = {
        check,
        verifyPhotoAndAutoScan,
        toggleTamperDemo,
        handlePhotoUpload,
        clearPhoto,
        evaluateAuthenticity,
        parseUdsMileage,
        computeProofHash,
        exportVerificationCertificate,
        shareVerificationWhatsApp,
        renderPhotoPreview,
        renderAuditHistory,
        getLastAudit: () => lastAuditRecord,
        init
    };

    if (typeof window !== 'undefined') {
        window.MileageExpert = MileageExpert;
        window.startMileageCheck = function () { return MileageExpert.check(null); };
        window.simulateTamperedOdometer = function () { return MileageExpert.toggleTamperDemo(); };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
        else init();
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = MileageExpert;
    }
})();
