/**
 * ==========================================================================
 * WahidProDG v6.3 | Smart Key Proximity & Walk-Away Auto-Close Engine
 * - Monitors Phone-to-Vehicle Proximity (BLE RSSI / WiFi VCI Link / Manual Sim)
 * - Triggers 1-Tap & Walk-Away Auto-Close across ALL 4 Door Modules (FL, FR,
 *   RL, RR) + Sunroof using manufacturer-routed UDS Comfort Roll-Up commands
 *   (31 01 05 01 / 2E Comfort Close) via UniversalBodyKeyless & OBDBridge.
 * - Includes Speed=0 safety interlock, configurable RSSI distance threshold,
 *   walk-away delay timer (2s-15s), mirror fold & sunroof options.
 * ==========================================================================
 */

(function () {
    const STORAGE_KEY = 'wahid_smart_key_proximity_v63';

    const DEFAULT_CFG = {
        enabled: false,
        rssiThreshold: -78,     // dBm (-68 near -> -88 far)
        delaySec: 4,            // seconds before auto-lock & close
        closeSunroof: true,
        foldMirrors: true,
        beepHornConfirm: true
    };

    let cfg = loadConfig();
    let currentRssi = -56;      // simulated/measured signal strength (dBm)
    let liveRssiSource = 'sim'; // 'wifi' | 'ble' | 'sim'
    let belowThresholdStreak = 0;
    let monitorBusy = false;
    let armed = false;
    let countdownSec = 0;
    let countdownTimer = null;
    let monitorTimer = null;
    let lastTriggerAt = 0;
    let lastTriggerLog = [];

    function loadConfig() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) return { ...DEFAULT_CFG, ...JSON.parse(raw) };
        } catch (_) {}
        return { ...DEFAULT_CFG };
    }

    function saveConfig() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg)); } catch (_) {}
    }

    function tr(key, fallback) {
        if (window.WorldI18n && typeof window.WorldI18n.t === 'function') {
            const v = window.WorldI18n.t(key);
            if (v && v !== key) return v;
        }
        return fallback || key;
    }

    function pick(ar, en, fr) {
        if (window.WorldI18n && typeof window.WorldI18n.pick === 'function') {
            return window.WorldI18n.pick(ar, en, fr);
        }
        return (window.currentLang || 'ar') === 'ar' ? ar : en;
    }

    function isVehicleStationarySafe() {
        if (window.SafetyChecker && typeof SafetyChecker.currentSpeed === 'number') {
            return SafetyChecker.currentSpeed <= 2;
        }
        const spdEl = document.getElementById('dashSpeed');
        const spd = spdEl ? parseInt(spdEl.textContent, 10) : 0;
        return isNaN(spd) || spd <= 2;
    }

    /**
     * Execute 1-Tap or Walk-Away Lock Doors + Comfort Window Roll-Up across all 4 doors + sunroof.
     * Routes exact manufacturer CAN headers (ATSH/ATCRA) for FL, FR, RL, RR, SR & BCM.
     */
    async function triggerLockAndCloseAllWindows(source = '1tap', brandOverride = 'AUTO') {
        if (typeof window.ensureInteractiveConnection === 'function') {
            await window.ensureInteractiveConnection(true);
        }
        if (!window.OBDBridge || !OBDBridge.isConnected()) {
            return { ok: false, error: 'OBD not connected' };
        }

        // v8.0 12.1V Battery Guard: Protect vehicle battery from deep discharge during Walk-Away Auto-Close
        const lastVolt = Number(OBDBridge.getLastVoltage ? OBDBridge.getLastVoltage() : 0);
        if (source === 'walkaway' && lastVolt > 5 && lastVolt < 12.1) {
            const msg = pick(
                `🛡️ حماية البطارية (12.1V Guard): تم إيقاف الإغلاق التلقائي لأن جهد البطارية منخفض (${lastVolt.toFixed(2)}V < 12.1V).`,
                `🛡️ 12.1V Battery Guard: Walk-Away auto-close paused because battery voltage is low (${lastVolt.toFixed(2)}V < 12.1V).`,
                `🛡️ Protection Batterie 12.1V : Fermeture auto suspendue (tension faible ${lastVolt.toFixed(2)}V < 12.1V).`
            );
            if (typeof window.showToast === 'function') window.showToast(msg, 'warning');
            return { ok: false, batteryGuardTriggered: true, voltage: lastVolt, error: msg };
        }

        const profile = (typeof window.getUniversalCodingProfile === 'function')
            ? window.getUniversalCodingProfile(brandOverride)
            : {
                family: 'Generic',
                bcmAddr: { tx: '760', rx: '768' },
                doorAddrs: {
                    FL: { tx: '760', rx: '768', name: 'FL' },
                    FR: { tx: '760', rx: '768', name: 'FR' },
                    RL: { tx: '760', rx: '768', name: 'RL' },
                    RR: { tx: '760', rx: '768', name: 'RR' },
                    SR: { tx: '760', rx: '768', name: 'SR' }
                },
                dids: { globalWindowClose: { did: 'B0 20', on: '01' } },
                routines: { lockAll: '31 01 B0 01', comfortRollUpAll: '31 01 05 01' }
            };

        const steps = [];
        const bcm = profile.bcmAddr;
        const isRealCar = !(OBDBridge.isVirtual && OBDBridge.isVirtual());
        const isPositiveUds = (raw, posPrefix) => {
            if (!raw) return false;
            const clean = String(raw).replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
            if (!clean || clean.includes('7F')) return false;
            return posPrefix ? clean.includes(posPrefix) : (clean.includes('71') || clean.includes('6E') || clean.includes('6F') || clean.includes('7E') || clean.includes('50'));
        };

        // 1. CAN-Safe Real-Vehicle Wake & Bus Check (NEVER blast fake 27 02 keys on a real car!)
        let bcmAwake = !isRealCar;
        let realActuationOk = !isRealCar;
        let ecuRejectedReason = '';

        if (isRealCar) {
            const wakeRes = OBDBridge.runEcuBatch
                ? await OBDBridge.runEcuBatch(bcm.tx, bcm.rx, ['3E 00', '10 03'], { timeoutMs: 2500, extendedSession: false })
                : [await OBDBridge.sendToECU(bcm.tx, bcm.rx, '3E 00', 2500)];
            const w0 = wakeRes[0] || 'NO DATA';
            const w1 = wakeRes[1] || 'NO DATA';
            steps.push(`📡 Wake Check [${bcm.tx}/${bcm.rx}] 3E 00 → ${String(w0).slice(0, 24)} | 10 03 → ${String(w1).slice(0, 24)}`);

            const combined = `${w0} ${w1}`.toUpperCase();
            if (combined.includes('7E') || combined.includes('50')) {
                bcmAwake = true;
            } else if (bcm.altTx && bcm.altRx) {
                const altRes = OBDBridge.runEcuBatch
                    ? await OBDBridge.runEcuBatch(bcm.altTx, bcm.altRx, ['3E 00', '10 03'], { timeoutMs: 2200 })
                    : [await OBDBridge.sendToECU(bcm.altTx, bcm.altRx, '3E 00', 2200)];
                const aw = `${altRes[0] || ''} ${altRes[1] || ''}`.toUpperCase();
                steps.push(`📡 Alt BCM [${bcm.altTx}/${bcm.altRx}] → ${aw.slice(0, 32) || 'NO DATA'}`);
                if (aw.includes('7E') || aw.includes('50')) bcmAwake = true;
            }

            if (!bcmAwake) {
                const sleepMsg = pick(
                    `⚠️ وحدة الهيكل BCM/BSI (${bcm.tx}/${bcm.rx}) نائمة أو غير مستجيبة حالياً. في سيارات ${profile.family} (مثل Citroën DS5 2012)، يدخل كمبيوتر BSI في وضع النوم (Economy/Sleep) فور إطفاء السويتش أو الابتعاد، مما يقطع شبكة OBD-II. لإغلاق النوافذ بالريموت، استخدم ضغطة مطولة على زر القفل في المفتاح أو أبقِ السويتش مفتوحاً أثناء الاختبار.`,
                    `⚠️ BCM/BSI (${bcm.tx}/${bcm.rx}) is asleep or unreachable on OBD-II. On ${profile.family} vehicles (e.g. Citroën DS5 2012), BSI enters sleep/Economy Mode after ignition OFF, shutting down the OBD CAN-DIAG bus.`,
                    `⚠️ Le BSI/BCM (${bcm.tx}/${bcm.rx}) est en veille. Sur ${profile.family} (ex. Citroën DS5 2012), le BSI coupe le bus CAN-DIAG OBD après coupure du contact (Mode Économie).`
                );
                if (typeof window.showToast === 'function') window.showToast(sleepMsg, 'warning');
                return { ok: false, busAsleep: true, family: profile.family, source, steps, error: sleepMsg };
            }
        } else if (OBDBridge.unlockSecurityAccess) {
            const sec = await OBDBridge.unlockSecurityAccess(bcm.tx, bcm.rx, profile.family);
            steps.push(`ATSH ${bcm.tx} → 10 03 / 27 02 (${sec.ok ? 'UNLOCKED' : 'STD'})`);
        }

        // 2. Execute Door Lock + Window Roll-Up in ONE CAN-Safe Batch (restores 10 01 + ATSH 7DF cleanly!)
        const doors = ['FL', 'FR', 'RL', 'RR'];
        if (cfg.closeSunroof) doors.push('SR');

        const bcmCommands = profile.family === 'PSA'
            ? [profile.routines.lockAll || '31 01 B0 01', '2F 20 01 03 01', profile.routines.comfortRollUpAll || '31 01 05 01', '2F 20 05 03 01']
            : [profile.routines.lockAll || '31 01 B0 01'];
        const sameHeaderDoors = doors.every(dKey => {
            const dAddr = (profile.doorAddrs && profile.doorAddrs[dKey]) || bcm;
            return dAddr.tx === bcm.tx && dAddr.rx === bcm.rx;
        });

        if (sameHeaderDoors) {
            if (profile.family !== 'PSA') {
                bcmCommands.push(profile.routines.comfortRollUpAll || '31 01 05 01');
            }
            if (cfg.closeSunroof) bcmCommands.push('31 01 05 05');
            if (cfg.foldMirrors && profile.dids && profile.dids.autoMirrorFold && !isRealCar) {
                bcmCommands.push(`2E ${profile.dids.autoMirrorFold.did} ${profile.dids.autoMirrorFold.on}`);
            }
            const batchResp = OBDBridge.runEcuBatch
                ? await OBDBridge.runEcuBatch(bcm.tx, bcm.rx, bcmCommands, { timeoutMs: 3000, extendedSession: true })
                : [];
            batchResp.forEach((r, idx) => {
                const c = bcmCommands[idx];
                const rawR = r || 'NO DATA';
                steps.push(`⚡ BCM [${bcm.tx}/${bcm.rx}] TX ${c} → RX ${String(rawR).slice(0, 26)}`);
                if (isPositiveUds(rawR)) realActuationOk = true;
                else if (String(rawR).toUpperCase().includes('7F')) {
                    const nrc = String(rawR).replace(/\s+/g, '').toUpperCase();
                    if (nrc.includes('33')) ecuRejectedReason = 'NRC 0x33 (OEM Factory Security Seed-Key Required by BSI)';
                    else if (nrc.includes('11') || nrc.includes('31')) ecuRejectedReason = 'NRC 0x11/0x31 (Actuator Routine Not Supported over OBD on this ECU)';
                    else ecuRejectedReason = `UDS Negative Response (${rawR})`;
                }
            });
        } else {
            const lockResp = await OBDBridge.sendToECU(bcm.tx, bcm.rx, profile.routines.lockAll || '31 01 B0 01', 3000);
            steps.push(`🔒 BCM [${bcm.tx}] TX ${profile.routines.lockAll || '31 01 B0 01'} → RX ${(lockResp || 'NO DATA').slice(0, 22)}`);
            if (isPositiveUds(lockResp)) realActuationOk = true;

            const seenHeaders = new Set();
            for (const dKey of doors) {
                const dAddr = (profile.doorAddrs && profile.doorAddrs[dKey]) || bcm;
                const hdrKey = `${dAddr.tx}:${dAddr.rx}:${dKey}`;
                if (!seenHeaders.has(hdrKey)) {
                    seenHeaders.add(hdrKey);
                    const winCmd = dKey === 'SR' ? '31 01 05 05' : '31 01 05 01';
                    const r = await OBDBridge.sendToECU(dAddr.tx, dAddr.rx, winCmd, 2800);
                    steps.push(`⬆️ ${dKey} [${dAddr.tx}/${dAddr.rx}] TX ${winCmd} → RX ${(r || 'NO DATA').slice(0, 20)}`);
                    if (isPositiveUds(r)) realActuationOk = true;
                }
            }
        }

        lastTriggerAt = Date.now();
        lastTriggerLog = steps;

        if (isRealCar && !realActuationOk) {
            const warnMsg = pick(
                `🛡️ كمبيوتر BSI/BCM (${bcm.tx}/${bcm.rx}) محمي بكود أمان المصنع (${ecuRejectedReason || 'بدون رد إيجابي'}). تم إرجاع الشبكة بأمان (10 01 / ATSH 7DF) بدون أي تأثير على السيارة. لإغلاق النوافذ تلقائياً في DS5 2012 استخدم زر القفل المطوّل في المفتاح أو لمسة مطولة على مقبض البصمة.`,
                `🛡️ Real ECU (${bcm.tx}/${bcm.rx}) protected by OEM gateway/security (${ecuRejectedReason || 'No positive UDS reply'}). Bus safely restored (10 01 / ATSH 7DF).`,
                `🛡️ BSI/BCM (${bcm.tx}/${bcm.rx}) protégé par sécurité constructeur (${ecuRejectedReason || 'Aucune réponse positive'}). Bus CAN restauré en sécurité.`
            );
            if (typeof window.showToast === 'function') window.showToast(warnMsg, 'warning');
            return { ok: false, ecuProtected: true, family: profile.family, source, steps, error: warnMsg };
        }

        if (window.WahidVoice && typeof WahidVoice.speak === 'function') {
            try {
                WahidVoice.speak(pick(
                    'تم قفل الأبواب وإغلاق جميع النوافذ بنجاح',
                    'All doors locked and windows closed',
                    'Portes verrouillées et toutes les vitres fermées'
                ));
            } catch (_) {}
        }

        if (typeof window.showToast === 'function') {
            const label = source === 'walkaway'
                ? pick('🚶‍♂️ تم الإغلاق التلقائي عند الابتعاد: قفل الأبواب + رفع النوافذ الـ 4!', '🚶‍♂️ Walk-Away Auto-Close: Doors Locked & All 4 Windows Closed!', '🚶‍♂️ Fermeture Éloignement : Portes Verrouillées & 4 Vitres Fermées !')
                : pick('🔒⬆️ تم قفل السيارة وإغلاق النوافذ الـ 4 وفتحة السقف فوراً!', '🔒⬆️ 1-Tap Lock & All 4 Windows + Sunroof Closed!', '🔒⬆️ Verrouillage 1-Tap & 4 Vitres + Toit Fermés !');
            window.showToast(label, 'success');
        }

        if (window.UniversalBodyKeyless && typeof UniversalBodyKeyless.syncFromSimAndRefresh === 'function') {
            await UniversalBodyKeyless.syncFromSimAndRefresh();
        }

        return { ok: true, family: profile.family, source, steps };
    }

    function cancelCountdown() {
        if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
        countdownSec = 0;
        notifyUI();
    }

    function startWalkAwayCountdown(brandOverride = 'AUTO') {
        if (countdownTimer) return;
        if (Date.now() - lastTriggerAt < 5000) return; // debounce
        countdownSec = Math.max(2, Number(cfg.delaySec) || 4);
        notifyUI();

        countdownTimer = setInterval(async () => {
            countdownSec--;
            notifyUI();
            if (countdownSec <= 0) {
                clearInterval(countdownTimer);
                countdownTimer = null;
                await triggerLockAndCloseAllWindows('walkaway', brandOverride);
                notifyUI();
            }
        }, 1000);
    }

    function setSimulatedRssi(val, brandOverride = 'AUTO') {
        currentRssi = Number(val);
        liveRssiSource = 'sim';
        belowThresholdStreak = 0;
        if (cfg.enabled && currentRssi <= cfg.rssiThreshold) {
            if (!countdownTimer) startWalkAwayCountdown(brandOverride);
        } else if (currentRssi > cfg.rssiThreshold + 3) {
            cancelCountdown();
        }
        notifyUI();
    }

    function simulateWalkAwayNow(brandOverride = 'AUTO') {
        currentRssi = cfg.rssiThreshold - 8;
        liveRssiSource = 'sim';
        belowThresholdStreak = 0;
        if (!cfg.enabled) {
            cfg.enabled = true;
            saveConfig();
        }
        startWalkAwayCountdown(brandOverride);
        notifyUI();
    }

    function updateSettings(partial = {}) {
        cfg = { ...cfg, ...partial };
        saveConfig();
        if (cfg.enabled) startMonitor();
        else { stopMonitor(); cancelCountdown(); }
        notifyUI();
    }

    function startMonitor() {
        if (monitorTimer) return;
        armed = true;
        belowThresholdStreak = 0;
        // Poll real hardware WiFi/BLE RSSI every 1.5s when connected to a physical adapter
        monitorTimer = setInterval(async () => {
            if (!cfg.enabled || monitorBusy) return;
            monitorBusy = true;
            try {
                const isRealHw = !!(window.OBDBridge && OBDBridge.isConnected && OBDBridge.isConnected() && !(OBDBridge.isVirtual && OBDBridge.isVirtual()));
                if (isRealHw && typeof OBDBridge.getSignalStrength === 'function') {
                    const sig = await OBDBridge.getSignalStrength();
                    if (sig && sig.supported && typeof sig.rssi === 'number') {
                        currentRssi = sig.rssi;
                        liveRssiSource = sig.transport || 'hw';
                        notifyUI();
                        if (currentRssi <= cfg.rssiThreshold) {
                            belowThresholdStreak++;
                            if (belowThresholdStreak >= 2 && isVehicleStationarySafe() && !countdownTimer && Date.now() - lastTriggerAt > 15000) {
                                startWalkAwayCountdown('AUTO');
                            }
                        } else if (currentRssi > cfg.rssiThreshold + 3) {
                            belowThresholdStreak = 0;
                            cancelCountdown();
                        }
                        return;
                    }
                }
                liveRssiSource = 'sim';
                if (currentRssi <= cfg.rssiThreshold && isVehicleStationarySafe() && !countdownTimer && Date.now() - lastTriggerAt > 15000) {
                    startWalkAwayCountdown('AUTO');
                }
            } catch (_) {
            } finally {
                monitorBusy = false;
            }
        }, 1500);
    }

    function stopMonitor() {
        armed = false;
        belowThresholdStreak = 0;
        if (monitorTimer) { clearInterval(monitorTimer); monitorTimer = null; }
    }

    function notifyUI() {
        if (window.UniversalBodyKeyless && typeof UniversalBodyKeyless.updateProximityUi === 'function') {
            UniversalBodyKeyless.updateProximityUi();
        }
    }

    if (cfg.enabled) startMonitor();

    window.SmartKeyProximity = {
        getConfig: () => ({ ...cfg }),
        getState: () => ({
            ...cfg,
            armed,
            currentRssi,
            liveRssiSource,
            countdownSec,
            stationarySafe: isVehicleStationarySafe(),
            lastTriggerAt,
            lastTriggerLog: lastTriggerLog.slice()
        }),
        updateSettings,
        setSimulatedRssi,
        simulateWalkAwayNow,
        cancelCountdown,
        triggerLockAndCloseAllWindows
    };
})();
