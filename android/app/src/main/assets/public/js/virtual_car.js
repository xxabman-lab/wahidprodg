/**
 * 🎮 WahidProDG 2026+ | Client-Side Smart Vehicle Simulator (Cloud & Railway Ready)
 *
 * Works 100% inside any browser worldwide without requiring external TCP servers.
 * Dynamically adapts to ANY selected vehicle from the 112-Brand Global Vehicle DB,
 * supports 4 fault scenarios, 4-module Odometer Tamper auditing, UDS Coding/Service
 * resets, and Bi-Directional Active Tests.
 */

const VirtualCarSimulator = (function () {
    const SCENARIOS = {
        healthy: {
            id: 'healthy',
            labelAr: '🟢 سيارة سليمة تماماً (0 أعطال)',
            labelEn: '🟢 Healthy Vehicle (0 Faults)',
            brandKey: 'VAG',
            brand: 'Volkswagen',
            model: 'Golf 8 GTI',
            engine: '2.0L TSI Turbo',
            year: '2023',
            vin: 'WVWZZZAUZPW104892',
            odometerKm: 64280,
            baseRpm: 800,
            rpmSwing: 28,
            baseSpeed: 0,
            driveWave: true,
            coolantC: 90,
            iatC: 26,
            oilC: 95,
            voltage: 14.28,
            mafBase: 3.3,
            mapBase: 34,
            throttleBase: 12,
            loadBase: 20,
            stft: 0.8,
            ltft: -0.8,
            fuelLevel: 76,
            dpfSootPct: 14,
            adblueL: 15.0,
            confirmedDTCs: [],
            pendingDTCs: [],
            permanentDTCs: [],
            freezeFrame: null
        },
        misfire_lean: {
            id: 'misfire_lean',
            labelAr: '🔥 عطل إشعال وحساس أكسجين (P0300 / P0171)',
            labelEn: '🔥 Ignition Misfire & Lean O2 (P0300 / P0171)',
            brandKey: 'Toyota',
            brand: 'Toyota',
            model: 'Corolla Hybrid',
            engine: '1.8L Hybrid Synergy',
            year: '2021',
            vin: 'JTDKN3DU8M0419823',
            odometerKm: 138450,
            baseRpm: 785,
            rpmSwing: 215,
            baseSpeed: 45,
            driveWave: true,
            coolantC: 94,
            iatC: 33,
            oilC: 102,
            voltage: 13.92,
            mafBase: 2.2,
            mapBase: 47,
            throttleBase: 19,
            loadBase: 39,
            stft: 19.5,
            ltft: 14.8,
            fuelLevel: 49,
            dpfSootPct: 20,
            adblueL: 12.0,
            confirmedDTCs: ['P0300', 'P0171'],
            pendingDTCs: ['P0130'],
            permanentDTCs: ['P0300'],
            freezeFrame: {
                dtc: 'P0300',
                rpm: 2860,
                speed: 78,
                coolantC: 93,
                loadPct: 68,
                mapKpa: 74,
                throttlePct: 44,
                stftPct: 21.1,
                ltftPct: 15.6,
                voltage: 13.9
            }
        },
        turbo_boost: {
            id: 'turbo_boost',
            labelAr: '🚀 عطل تيربو وفلتر البيئة (P0234 / P2002)',
            labelEn: '🚀 Turbo Overboost & DPF (P0234 / P2002)',
            brandKey: 'PSA',
            brand: 'Peugeot',
            model: '3008 GT',
            engine: '2.0L BlueHDi 180 Turbo',
            year: '2022',
            vin: 'VF3MCBHY6NW528410',
            odometerKm: 172910,
            baseRpm: 2100,
            rpmSwing: 440,
            baseSpeed: 84,
            driveWave: true,
            coolantC: 98,
            iatC: 46,
            oilC: 109,
            voltage: 14.12,
            mafBase: 41.0,
            mapBase: 218,
            throttleBase: 64,
            loadBase: 83,
            stft: -4.7,
            ltft: -6.2,
            fuelLevel: 58,
            dpfSootPct: 79,
            adblueL: 6.5,
            confirmedDTCs: ['P0234', 'P2002'],
            pendingDTCs: ['P0101'],
            permanentDTCs: ['P0234'],
            freezeFrame: {
                dtc: 'P0234',
                rpm: 3640,
                speed: 118,
                coolantC: 99,
                loadPct: 91,
                mapKpa: 244,
                throttlePct: 86,
                stftPct: -5.5,
                ltftPct: -7.0,
                voltage: 14.0
            }
        },
        battery_abs: {
            id: 'battery_abs',
            labelAr: '🔋 ضعف بطارية وحساس فرامل ABS (C0035 / P0562)',
            labelEn: '🔋 Weak Battery & ABS Sensor (C0035 / P0562)',
            brandKey: 'BMW',
            brand: 'BMW',
            model: '320i (G20)',
            engine: '2.0L B48 TwinPower Turbo',
            year: '2022',
            vin: 'WBA8E9G57NNU73914',
            odometerKm: 114300,
            baseRpm: 740,
            rpmSwing: 50,
            baseSpeed: 22,
            driveWave: false,
            coolantC: 88,
            iatC: 25,
            oilC: 92,
            voltage: 11.42,
            mafBase: 3.7,
            mapBase: 37,
            throttleBase: 15,
            loadBase: 27,
            stft: 2.3,
            ltft: 1.6,
            fuelLevel: 32,
            dpfSootPct: 22,
            adblueL: 11.0,
            confirmedDTCs: ['C0035', 'P0562'],
            pendingDTCs: ['U0121'],
            permanentDTCs: ['C0035'],
            freezeFrame: {
                dtc: 'C0035',
                rpm: 1420,
                speed: 34,
                coolantC: 87,
                loadPct: 36,
                mapKpa: 49,
                throttlePct: 24,
                stftPct: 1.6,
                ltftPct: 1.6,
                voltage: 11.2
            }
        }
    };

    let activeKey = 'misfire_lean';
    let customVehicleOverride = null;
    let tamperSimulated = false;
    let activeActuationBoost = { fanOn: false, egrPct: 28, fuelKpa: 345 };
    let confirmed = [];
    let pending = [];
    let permanent = [];
    let freezeFrame = null;
    let headers = true;
    let spaces = false;
    let activeTxHeader = '7DF';
    let tcmFaults = ['P0741', 'P0841'];
    let bcmKeylessFaults = ['B1004', 'B11D8', 'B1422']; // Hidden moisture handle lockout, LF antenna drop, FL window upper stop lost
    let bcmState = {
        faultMode: 'moisture_lockout', // 'moisture_lockout' | 'broken_wire' | 'sensor_dead' | 'healthy'
        selectiveUnlock: false,        // false = All Doors, true = Driver Door Only
        globalWindowCloseCoded: false,
        handleComfortCloseCoded: false,
        autoMirrorFoldCoded: true,
        doorsLocked: false,
        handles: {
            FL: { unlockTouched: false, lockTouched: false, lockedOut: true, lfOk: true, wireOk: true },
            FR: { unlockTouched: false, lockTouched: false, lockedOut: false, lfOk: true, wireOk: true },
            RL: { unlockTouched: false, lockTouched: false, lockedOut: false, lfOk: true, wireOk: true },
            RR: { unlockTouched: false, lockTouched: false, lockedOut: false, lfOk: true, wireOk: true }
        },
        trunkLfOk: true,
        windows: {
            FL: { openPct: 45, calibrated: false },
            FR: { openPct: 30, calibrated: true },
            RL: { openPct: 20, calibrated: true },
            RR: { openPct: 25, calibrated: true },
            SR: { openPct: 35, calibrated: true }
        }
    };
    let simClutchSlipActive = false;
    let oilSimState = {
        mode: 'optimal', // 'optimal' | 'due_soon' | 'low_oil' | 'overfilled' | 'manual_dipstick'
        levelMm: 58,
        levelPct: 78,
        liters: 4.5,
        pressureKpa: 325,
        oilLifePct: 76,
        dilutionPct: 2.1,
        kmRemaining: 11400,
        daysRemaining: 268
    };
    const tStart = Date.now();

    function setOilSimMode(mode = 'optimal') {
        oilSimState.mode = mode;
        if (mode === 'low_oil') {
            Object.assign(oilSimState, { levelMm: 18, levelPct: 14, liters: 2.6, pressureKpa: 135, oilLifePct: 44, dilutionPct: 3.8, kmRemaining: 5200, daysRemaining: 140 });
        } else if (mode === 'overfilled') {
            Object.assign(oilSimState, { levelMm: 77, levelPct: 116, liters: 5.7, pressureKpa: 395, oilLifePct: 12, dilutionPct: 11.6, kmRemaining: 800, daysRemaining: 18 });
        } else if (mode === 'due_soon') {
            Object.assign(oilSimState, { levelMm: 43, levelPct: 54, liters: 3.9, pressureKpa: 280, oilLifePct: 17, dilutionPct: 6.2, kmRemaining: 1250, daysRemaining: 26 });
        } else if (mode === 'manual_dipstick') {
            Object.assign(oilSimState, { levelMm: 0, levelPct: 0, liters: 0, pressureKpa: 295, oilLifePct: 62, dilutionPct: 2.5, kmRemaining: 8400, daysRemaining: 195 });
        } else {
            Object.assign(oilSimState, { mode: 'optimal', levelMm: 58, levelPct: 78, liters: 4.5, pressureKpa: 325, oilLifePct: 76, dilutionPct: 2.1, kmRemaining: 11400, daysRemaining: 268 });
        }
        return { ...oilSimState };
    }

    function getOilSimState() { return { ...oilSimState }; }

    const OIL_LEVEL_DIDS = new Set(['22D401', '221015', '224410', '220210', '222012', '221104', '220524', '220118', '22C010']);
    const OIL_PRESSURE_DIDS = new Set(['22D402', '221016', '224412', '220214', '222016', '221106', '220528', '22011C', '22C012']);
    const OIL_LIFE_DIDS = new Set(['22D403', '22203B', '224414', '220218', '22201A', '221108', '22052C', '220120', '22C014']);

    const BCM_TX_HEADERS = new Set([
        '765', '752', '652', '70E', '710', '74A', '74B', '74C', '74D',
        '6F1', '755', '744', '745', '746', '747', '743', '750',
        '726', '731', '740', '741', '7A0', '7A5', '241', '760'
    ]);

    function setBcmFaultMode(mode = 'moisture_lockout') {
        bcmState.faultMode = mode;
        if (mode === 'healthy') {
            bcmKeylessFaults = [];
            bcmState.handles.FL = { unlockTouched: false, lockTouched: false, lockedOut: false, lfOk: true, wireOk: true };
            bcmState.windows.FL.calibrated = true;
        } else if (mode === 'broken_wire') {
            bcmKeylessFaults = ['B1004', 'B11D8', 'B1110'];
            bcmState.handles.FL = { unlockTouched: false, lockTouched: false, lockedOut: true, lfOk: false, wireOk: false };
        } else if (mode === 'sensor_dead') {
            bcmKeylessFaults = ['B1004'];
            bcmState.handles.FL = { unlockTouched: false, lockTouched: false, lockedOut: true, lfOk: true, wireOk: true };
        } else {
            bcmKeylessFaults = ['B1004', 'B11D8', 'B1422'];
            bcmState.handles.FL = { unlockTouched: false, lockTouched: false, lockedOut: true, lfOk: true, wireOk: true };
            bcmState.windows.FL.calibrated = false;
        }
        return getBcmSnapshot();
    }

    function triggerSimulatedHandleTouch(door = 'FL', sensor = 'unlock', active = true) {
        const h = bcmState.handles[door];
        if (!h) return getBcmSnapshot();
        if (door === 'FL' && (bcmState.faultMode === 'broken_wire' || bcmState.faultMode === 'sensor_dead' || h.lockedOut)) {
            h.unlockTouched = false;
            h.lockTouched = false;
        } else {
            if (sensor === 'lock') h.lockTouched = !!active;
            else h.unlockTouched = !!active;
        }
        return getBcmSnapshot();
    }

    function getBcmSnapshot() {
        return JSON.parse(JSON.stringify({ ...bcmState, bcmKeylessFaults }));
    }

    function setScenario(key, preserveCustomCar = false) {
        if (!SCENARIOS[key]) key = 'healthy';
        activeKey = key;
        if (!preserveCustomCar) customVehicleOverride = null;
        const sc = SCENARIOS[key];
        confirmed = sc.confirmedDTCs.slice();
        pending = sc.pendingDTCs.slice();
        permanent = (sc.permanentDTCs || []).slice();
        freezeFrame = sc.freezeFrame ? { ...sc.freezeFrame } : null;
        return getEffectiveVehicle();
    }

    function setCustomVehicle(vehicleObj) {
        if (!vehicleObj) {
            customVehicleOverride = null;
            return getEffectiveVehicle();
        }
        customVehicleOverride = { ...vehicleObj };
        return getEffectiveVehicle();
    }

    function setTamperSimulation(enabled) {
        tamperSimulated = !!enabled;
        return tamperSimulated;
    }

    function isTamperSimulated() {
        return tamperSimulated;
    }

    function getEffectiveVehicle() {
        const sc = SCENARIOS[activeKey];
        if (!customVehicleOverride) return sc;
        return {
            ...sc,
            brand: customVehicleOverride.brand || sc.brand,
            brandKey: customVehicleOverride.brandKey || sc.brandKey,
            model: customVehicleOverride.model || sc.model,
            engine: customVehicleOverride.engine || sc.engine,
            year: customVehicleOverride.year || sc.year,
            vin: (customVehicleOverride.vin && customVehicleOverride.vin.length === 17) ? customVehicleOverride.vin : sc.vin
        };
    }

    setScenario(activeKey);

    function toHex(val, bytes = 1) {
        const max = Math.pow(256, bytes) - 1;
        const clamped = Math.max(0, Math.min(max, Math.round(val)));
        return clamped.toString(16).toUpperCase().padStart(bytes * 2, '0');
    }

    function encodeDTCBytes(code) {
        const clean = String(code || '').toUpperCase().trim();
        if (!/^[PCBU][0-3][0-9A-F]{3}$/.test(clean)) return '0000';
        const typeMap = { P: 0, C: 1, B: 2, U: 3 };
        const highNibble = (typeMap[clean[0]] << 2) | (parseInt(clean[1], 10) & 0x03);
        const b1 = ((highNibble << 4) | parseInt(clean[2], 16)).toString(16).toUpperCase().padStart(2, '0');
        return b1 + clean.slice(3, 5);
    }

    function fmt(dataHex, canId = '7E8') {
        const bytes = dataHex.match(/.{2}/g) || [];
        if (!headers) return spaces ? bytes.join(' ') : bytes.join('');
        const all = [canId, toHex(bytes.length, 1), ...bytes];
        return spaces ? all.join(' ') : all.join('');
    }

    function encodeVin(vin) {
        const cleanVin = String(vin || 'WVWZZZAUZPW104892').padEnd(17, '0').slice(0, 17);
        const ascii = [];
        for (let i = 0; i < 17; i++) {
            ascii.push((cleanVin.charCodeAt(i) || 0x30).toString(16).toUpperCase().padStart(2, '0'));
        }
        const payload = ['49', '02', '01', ...ascii];
        const j = spaces ? ' ' : '';
        if (headers) {
            return [
                `7E8${j}10${j}14${j}${payload.slice(0, 6).join(j)}`,
                `7E8${j}21${j}${payload.slice(6, 13).join(j)}`,
                `7E8${j}22${j}${payload.slice(13, 20).join(j)}`
            ].join('\n');
        }
        return [
            '014',
            `0:${j}${payload.slice(0, 6).join(j)}`,
            `1:${j}${payload.slice(6, 13).join(j)}`,
            `2:${j}${payload.slice(13, 20).join(j)}`
        ].join('\n');
    }

    function encodeDtcList(serviceHex, list) {
        if (!list || list.length === 0) return fmt(serviceHex + '00');
        return fmt(serviceHex + toHex(list.length, 1) + list.map(encodeDTCBytes).join(''));
    }

    function sample() {
        const sc = getEffectiveVehicle();
        const t = (Date.now() - tStart) / 1000;
        const w1 = Math.sin(t * 1.4);
        const w2 = Math.cos(t * 0.6);
        const drive = sc.driveWave ? Math.max(0, Math.sin(t * 0.24)) : 0;

        const rpm = Math.max(580, Math.round(sc.baseRpm + w1 * sc.rpmSwing + drive * 1450));
        const speed = Math.max(0, Math.round(sc.baseSpeed + drive * 70 + (sc.baseSpeed > 0 ? w2 * 5 : 0)));
        const coolant = Math.round((activeActuationBoost.fanOn ? sc.coolantC - 4 : sc.coolantC) + Math.sin(t * 0.1) * 1.5);
        const iat = Math.round(sc.iatC + Math.cos(t * 0.1) * 1.0);
        const oil = Math.round(sc.oilC + Math.sin(t * 0.08) * 1.5);
        const throttle = Math.min(98, Math.max(8, Math.round(sc.throttleBase + drive * 35 + w1 * 2)));
        const load = Math.min(99, Math.max(12, Math.round(sc.loadBase + drive * 38 + w1 * 4)));
        const map = Math.min(255, Math.max(26, Math.round(sc.mapBase + drive * 46 + w1 * 4)));
        const maf = Math.max(1.5, sc.mafBase + (rpm / 850) * 2.1 + drive * 13);
        const volt = Math.max(10.6, sc.voltage + Math.sin(t * 0.85) * 0.05);

        const realKm = sc.odometerKm || 124500;
        const clusterKm = tamperSimulated ? Math.max(42100, realKm - 86400) : realKm;

        return {
            sc, rpm, speed, coolant, iat, oil, throttle, load, map, maf, volt,
            runtime: Math.floor(t) + 360,
            clusterKm,
            ecmKm: realKm + 12,
            tcmKm: realKm + 8,
            absKm: realKm + 19
        };
    }

    function handleCommand(rawCmd) {
        let cmd = String(rawCmd || '').toUpperCase().replace(/\s+/g, '');
        if (/^01[0-9A-F]{2}1$/.test(cmd)) cmd = cmd.slice(0, 4); // Fast single-frame CAN suffix
        const s = sample();

        if (cmd === 'ATZ' || cmd === 'ATWS') {
            headers = false; spaces = true; activeTxHeader = '7DF';
            return 'ELM327 v2.3 (WahidProDG v8.2 Cloud Smart ECU)';
        }
        if (cmd === 'ATI') return 'ELM327 v2.3 Smart Cloud ECU (v8.2)';
        if (cmd === 'ATH0') { headers = false; return 'OK'; }
        if (cmd === 'ATH1') { headers = true; return 'OK'; }
        if (cmd === 'ATS0') { spaces = false; return 'OK'; }
        if (cmd === 'ATS1') { spaces = true; return 'OK'; }
        if (cmd.startsWith('ATSH')) { activeTxHeader = cmd.slice(4) || '7DF'; return 'OK'; }
        if (cmd.startsWith('ATCRA') || cmd.startsWith('ATFCSH')) return 'OK';
        if (cmd === 'ATDP') return 'AUTO, ISO 15765-4 (CAN 11/500)';
        if (cmd === 'ATRV') return `${s.volt.toFixed(1)}V`;
        if (cmd.startsWith('AT')) return 'OK';

        if (cmd === '0100') return fmt('4100BE3FA813');
        if (cmd === '0120') return fmt('41209015B015');
        if (cmd === '0140') return fmt('4140FED08000');
        if (cmd === '0101') {
            const cnt = confirmed.length;
            const byteA = cnt > 0 ? (0x80 | Math.min(cnt, 0x7F)) : 0x00;
            const byteD = cnt > 0 ? 0x01 : 0x00;
            return fmt(`4101${toHex(byteA)}07E5${toHex(byteD)}`);
        }
        if (cmd === '0104') return fmt(`4104${toHex((s.load * 255) / 100)}`);
        if (cmd === '0105') return fmt(`4105${toHex(s.coolant + 40)}`);
        if (cmd === '0106') return fmt(`4106${toHex(((s.sc.stft * 128) / 100) + 128)}`);
        if (cmd === '0107') return fmt(`4107${toHex(((s.sc.ltft * 128) / 100) + 128)}`);
        if (cmd === '010A') return fmt(`410A${toHex(activeActuationBoost.fuelKpa / 3)}`);
        if (cmd === '010B') return fmt(`410B${toHex(s.map)}`);
        if (cmd === '010C') return fmt(`410C${toHex(s.rpm * 4, 2)}`);
        if (cmd === '010D') return fmt(`410D${toHex(s.speed)}`);
        if (cmd === '010E') return fmt(`410E${toHex((14 + 64) * 2)}`);
        if (cmd === '010F') return fmt(`410F${toHex(s.iat + 40)}`);
        if (cmd === '0110') return fmt(`4110${toHex(s.maf * 100, 2)}`);
        if (cmd === '0111') return fmt(`4111${toHex((s.throttle * 255) / 100)}`);
        if (cmd === '0114') return fmt(`4114${toHex(110)}80`);
        if (cmd === '011F') return fmt(`411F${toHex(s.runtime, 2)}`);
        if (cmd === '0121') return fmt(`4121${toHex(confirmed.length ? 118 : 0, 2)}`);
        if (cmd === '012C') return fmt(`412C${toHex((activeActuationBoost.egrPct * 255) / 100)}`);
        if (cmd === '012D') return fmt('412D80');
        if (cmd === '012F') return fmt(`412F${toHex((s.sc.fuelLevel * 255) / 100)}`);
        if (cmd === '0131') return fmt(`4131${toHex(tamperSimulated ? 14 : 4620, 2)}`);
        if (cmd === '0133') return fmt(`4133${toHex(101)}`);
        if (cmd === '013C') return fmt(`413C${toHex((465 + 40) * 10, 2)}`);
        if (cmd === '0142') return fmt(`4142${toHex(s.volt * 1000, 2)}`);
        if (cmd === '0146') return fmt(`4146${toHex(24 + 40)}`);
        if (cmd === '015C') return fmt(`415C${toHex(s.oil + 40)}`);
        if (cmd === '01A6') return fmt(`41A6${toHex(s.clusterKm * 10, 4)}`);

        if (cmd.startsWith('02')) {
            const ff = freezeFrame;
            if (!ff) return 'NO DATA';
            if (cmd === '0202' || cmd === '020200') return fmt(`420200${encodeDTCBytes(ff.dtc)}`);
            if (cmd === '020C00' || cmd === '020C') return fmt(`420C00${toHex(ff.rpm * 4, 2)}`);
            if (cmd === '020D00' || cmd === '020D') return fmt(`420D00${toHex(ff.speed)}`);
            if (cmd === '020500' || cmd === '0205') return fmt(`420500${toHex(ff.coolantC + 40)}`);
            if (cmd === '020400' || cmd === '0204') return fmt(`420400${toHex((ff.loadPct * 255) / 100)}`);
            if (cmd === '020B00' || cmd === '020B') return fmt(`420B00${toHex(ff.mapKpa)}`);
            if (cmd === '021100' || cmd === '0211') return fmt(`421100${toHex((ff.throttlePct * 255) / 100)}`);
            if (cmd === '020600' || cmd === '0206') return fmt(`420600${toHex(((ff.stftPct * 128) / 100) + 128)}`);
            if (cmd === '020700' || cmd === '0207') return fmt(`420700${toHex(((ff.ltftPct * 128) / 100) + 128)}`);
            if (cmd === '024200' || cmd === '0242') return fmt(`424200${toHex((ff.voltage || 13.8) * 1000, 2)}`);
            return 'NO DATA';
        }

        if (cmd === '03') return encodeDtcList('43', confirmed);
        if (cmd === '07') return encodeDtcList('47', pending);
        if (cmd === '0A') return encodeDtcList('4A', permanent);
        if (cmd === '04') {
            confirmed = [];
            pending = [];
            permanent = [];
            freezeFrame = null;
            return fmt('44');
        }
        if (cmd === '0902') return encodeVin(s.sc.vin);

        // 4-Module Odometer Registers (ECM, TCM, ABS)
        if (cmd === '220101' || cmd === '22295A' || cmd === '22D010') {
            return fmt(`62${cmd.slice(2)}${toHex(s.ecmKm, 3)}`, '7E8');
        }
        if (cmd === '220102') {
            return fmt(`620102${toHex(s.tcmKm, 3)}`, '7E9');
        }
        if (cmd === '220103') {
            return fmt(`620103${toHex(s.absKm, 3)}`, '768');
        }
        if (cmd === '220104') { // PSA BSI2010 5th odometer register
            return fmt(`620104${toHex(s.ecmKm + 4, 3)}`, '652');
        }

        // IMMO / Key Learning & PSA BSI2010 Remote Status
        if (cmd === '22F195') {
            return fmt(`62F195${toHex(bcmState.keysLearned || 2)}0501`, '652');
        }
        if (cmd === '22B101') {
            return fmt(`62B101${toHex(bcmState.keysLearned || 2)}0507`, '652');
        }
        if (cmd === '2F20010301') { // PSA BSI2010 IO-Control Door Lock
            bcmState.doorsLocked = true;
            return fmt('6F20010301', '652');
        }
        if (cmd === '2F20050301') { // PSA BSI2010 IO-Control Comfort Window Close
            bcmState.doorsLocked = true;
            Object.keys(bcmState.windows).forEach(k => { bcmState.windows[k].openPct = 0; });
            return fmt('6F20050301', '652');
        }

        // DPF, AdBlue, BMS & UDS Service Routines / Active Tests
        if (cmd === '2170' || cmd === '22F130') {
            const p = cmd === '2170' ? '6170' : '62F130';
            return fmt(`${p}${toHex((s.sc.dpfSootPct * 255) / 100)}`);
        }
        if (cmd === '21A4') return fmt(`61A4${toHex(s.sc.adblueL * 2)}`);
        if (cmd === '222002' || cmd === '223001' || cmd === '223002') {
            const soh = activeKey === 'battery_abs' ? 54 : 95;
            return fmt(`62${cmd.slice(2)}${toHex(soh)}`);
        }
        if (cmd === '223003') return fmt(`623003${toHex(29 + 40)}`);
        if (cmd === '1101') return fmt('5101');
        if (cmd === '1001') return fmt('5001003201F4', activeTxHeader === '7E1' ? '7E9' : (BCM_TX_HEADERS.has(activeTxHeader) ? '652' : '7E8'));
        if (cmd === '3E00' || cmd === '3E80') return fmt('7E00', activeTxHeader === '7E1' ? '7E9' : (BCM_TX_HEADERS.has(activeTxHeader) ? '652' : '7E8'));
        if (cmd === '1003') return fmt('5003003201F4', activeTxHeader === '7E1' ? '7E9' : (BCM_TX_HEADERS.has(activeTxHeader) ? '652' : '7E8'));
        if (cmd === '2701') return fmt('6701A5C39E12', activeTxHeader === '7E1' ? '7E9' : '7E8');
        if (cmd.startsWith('2702')) return fmt('6702', activeTxHeader === '7E1' ? '7E9' : '7E8');

        // UDS Multi-ECU ReadDTCInformation (19 02 FF / 19 02 8F / 19 02 08) & Clear (14 FF FF FF)
        if (cmd === '1902FF' || cmd === '19028F' || cmd === '190208' || cmd === '1902AF') {
            const isTcm = activeTxHeader === '7E1' || activeTxHeader === '02' || activeTxHeader === '18';
            const isBcm = BCM_TX_HEADERS.has(activeTxHeader);
            const list = isTcm
                ? (activeKey === 'healthy' ? [] : tcmFaults)
                : (isBcm ? bcmKeylessFaults : confirmed);
            const canId = isTcm ? '7E9' : (isBcm ? '652' : '7E8');
            if (!list.length) return fmt('5902FF', canId);
            const dtcEntries = list.map(c => encodeDTCBytes(c) + '002F').join('');
            return fmt('5902FF' + dtcEntries, canId);
        }
        if (cmd === '14FFFFFF') {
            if (activeTxHeader === '7E1' || activeTxHeader === '02' || activeTxHeader === '18') {
                tcmFaults = [];
                return fmt('54', '7E9');
            }
            if (BCM_TX_HEADERS.has(activeTxHeader)) {
                if (bcmState.faultMode === 'moisture_lockout') {
                    // Clearing hidden moisture/voltage lockout restores driver door handle immediately!
                    bcmKeylessFaults = [];
                    bcmState.handles.FL.lockedOut = false;
                    bcmState.faultMode = 'healthy';
                } else if (bcmState.faultMode === 'broken_wire') {
                    // Hardware wire break re-sets B11D8 on next poll
                    bcmKeylessFaults = ['B11D8'];
                } else {
                    bcmKeylessFaults = [];
                }
                return fmt('54', '76D');
            }
            confirmed = []; pending = []; permanent = [];
            return fmt('54', '7E8');
        }

        // Universal BCM / Keyless Handle & Comfort Window Live Telemetry DIDs (22 B0 10..15)
        if (cmd === '22B010') { // 4 Door Handle Capacitive Sensors: [FL_bitmask, FR_bitmask, RL_bitmask, RR_bitmask]
            const encH = (h) => (h.unlockTouched ? 1 : 0) | (h.lockTouched ? 2 : 0) | (h.lockedOut ? 4 : 0) | (h.wireOk ? 8 : 0);
            return fmt(`62B010${toHex(encH(bcmState.handles.FL))}${toHex(encH(bcmState.handles.FR))}${toHex(encH(bcmState.handles.RL))}${toHex(encH(bcmState.handles.RR))}`, '76D');
        }
        if (cmd === '22B011') { // Exterior LF Antennas + Central Locking + Selective Unlock
            const lfMask = (bcmState.handles.FL.lfOk ? 1 : 0) | (bcmState.handles.FR.lfOk ? 2 : 0) | (bcmState.handles.RL.lfOk ? 4 : 0) | (bcmState.handles.RR.lfOk ? 8 : 0) | (bcmState.trunkLfOk ? 16 : 0);
            const lockByte = (bcmState.doorsLocked ? 1 : 0) | (bcmState.selectiveUnlock ? 2 : 0) | (bcmState.handles.FL.wireOk ? 4 : 0);
            return fmt(`62B011${toHex(lfMask)}${toHex(lockByte)}`, '76D');
        }
        if (cmd === '22B012') { // 4 Windows + Sunroof Open % + Anti-Pinch Calibrated Bitmask
            const w = bcmState.windows;
            const calMask = (w.FL.calibrated ? 1 : 0) | (w.FR.calibrated ? 2 : 0) | (w.RL.calibrated ? 4 : 0) | (w.RR.calibrated ? 8 : 0) | (w.SR.calibrated ? 16 : 0);
            return fmt(`62B012${toHex(w.FL.openPct)}${toHex(w.FR.openPct)}${toHex(w.RL.openPct)}${toHex(w.RR.openPct)}${toHex(w.SR.openPct)}${toHex(calMask)}`, '76D');
        }

        // Gearbox / Transmission Live UDS DIDs (TCM 0x7E1 -> 0x7E9)
        if (cmd === '221E1C') { // ATF / TFT Oil Temp (value + 40)
            const atfC = Math.round(42 + Math.sin((Date.now() - tStart) / 9000) * 18 + (activeKey === 'turbo_boost' ? 38 : 12));
            return fmt(`621E1C${toHex(atfC + 40)}`, '7E9');
        }
        if (cmd === '221E10') { // Current Gear (1..8) & Target Gear
            const gear = s.speed < 8 ? 1 : (s.speed < 25 ? 2 : (s.speed < 48 ? 3 : (s.speed < 72 ? 4 : (s.speed < 100 ? 5 : 6))));
            return fmt(`621E10${toHex(gear)}${toHex(gear)}`, '7E9');
        }
        if (cmd === '221E14') { // Turbine Input Shaft RPM
            const slipBoost = simClutchSlipActive ? 1.14 : 1.02;
            const turbRpm = Math.round(s.rpm * slipBoost);
            return fmt(`621E14${toHex(turbRpm, 2)}`, '7E9');
        }
        if (cmd === '221E15') { // Output Shaft RPM
            const outRpm = Math.max(0, Math.round(s.speed * 34));
            return fmt(`621E15${toHex(outRpm, 2)}`, '7E9');
        }
        if (cmd === '221E20') { // Mechatronic Hydraulic Pressure (bar * 10)
            const bar10 = Math.round((46.5 + Math.sin((Date.now() - tStart) / 2000) * 5.2) * 10);
            return fmt(`621E20${toHex(bar10, 2)}`, '7E9');
        }
        if (cmd === '221E30') { // Shift Solenoid Currents A,B,C,D,TCC (mA / 4)
            return fmt(`621E30${toHex(115)}${toHex(90)}${toHex(145)}${toHex(60)}${toHex(170)}`, '7E9');
        }
        if (cmd === '221E40') { // Manual Transmission Switches: [CPP_pressed, Neutral_on, Reverse_on]
            const tSec = Math.floor((Date.now() - tStart) / 3000) % 4;
            const cpp = tSec === 1 ? 1 : 0;
            const neu = s.speed < 3 ? 1 : 0;
            const rev = 0;
            return fmt(`621E40${toHex(cpp)}${toHex(neu)}${toHex(rev)}`, '7E9');
        }

        // Mode 06 Deep Misfire (Cylinders 1–8) & Catalyst/O2 Efficiency Monitors
        if (cmd === '0600') return fmt('4600C0000001');
        if (cmd === '0601') return fmt('4601010A00F500800320');
        if (cmd === '0621') return fmt(`4621800A${toHex(activeKey === 'misfire_lean' ? 32 : 91, 2)}00000064`);
        if (cmd === '06A1') return fmt(`46A10B0A${toHex(activeKey === 'misfire_lean' ? 14 : 0, 2)}00000032`);
        if (cmd === '06A2') return fmt(`46A20B0A${toHex(activeKey === 'misfire_lean' ? 9 : 0, 2)}00000032`);
        if (cmd === '06A3') return fmt(`46A30B0A${toHex(activeKey === 'misfire_lean' ? 22 : 1, 2)}00000032`);
        if (cmd === '06A4') return fmt(`46A40B0A${toHex(activeKey === 'misfire_lean' ? 6 : 0, 2)}00000032`);
        if (cmd === '06A5') return fmt(`46A50B0A${toHex(activeKey === 'misfire_lean' ? 4 : 0, 2)}00000032`);
        if (cmd === '06A6') return fmt(`46A60B0A${toHex(activeKey === 'misfire_lean' ? 11 : 0, 2)}00000032`);
        if (cmd === '06A7') return fmt(`46A70B0A${toHex(activeKey === 'misfire_lean' ? 2 : 0, 2)}00000032`);
        if (cmd === '06A8') return fmt(`46A80B0A${toHex(activeKey === 'misfire_lean' ? 0 : 0, 2)}00000032`);

        // Engine Oil Level, Pressure, Life & Diesel DPF Dilution UDS Mode 22 DIDs (All Manufacturers)
        if (OIL_LEVEL_DIDS.has(cmd)) {
            if (oilSimState.mode === 'manual_dipstick') return 'NO DATA';
            const did = cmd.slice(2);
            const jitterMm = Math.round(oilSimState.levelMm + Math.sin((Date.now() - tStart) / 4000) * 0.8);
            const lit10 = Math.round(oilSimState.liters * 10);
            return fmt(`62${did}${toHex(jitterMm)}${toHex(oilSimState.levelPct)}${toHex(lit10)}`, '7E8');
        }
        if (OIL_PRESSURE_DIDS.has(cmd)) {
            const did = cmd.slice(2);
            const rpmFactor = Math.max(0, (s.rpm - 750) * 0.06);
            const kpa = Math.round(oilSimState.pressureKpa + rpmFactor);
            return fmt(`62${did}${toHex(kpa, 2)}`, '7E8');
        }
        if (OIL_LIFE_DIDS.has(cmd)) {
            const did = cmd.slice(2);
            const dil10 = Math.round(oilSimState.dilutionPct * 10);
            return fmt(`62${did}${toHex(oilSimState.oilLifePct)}${toHex(dil10)}${toHex(oilSimState.kmRemaining, 2)}${toHex(oilSimState.daysRemaining, 2)}`, '7E8');
        }

        // EV / Hybrid High-Voltage BMS DIDs (0x7E4 -> 0x7EC)
        if (cmd === '224001') { // Pack Voltage *10 (396.4V), SOH % (94%)
            const packV10 = 3964;
            const soh = activeKey === 'battery_abs' ? 76 : 94;
            return fmt(`624001${toHex(packV10, 2)}${toHex(soh)}`, '7EC');
        }
        if (cmd === '224002') { // Isolation Resistance kOhm (1850 kOhm), Inverter Temp +40 (38C)
            return fmt(`624002${toHex(1850, 2)}${toHex(38 + 40)}`, '7EC');
        }

        if (cmd.startsWith('2E')) {
            if (cmd.includes('05BB') || cmd.includes('0601') || cmd.includes('3110') || cmd.includes('7261') || cmd.includes('B020')) {
                bcmState.globalWindowCloseCoded = cmd.endsWith('01');
            }
            if (cmd.includes('05BC') || cmd.includes('B021')) {
                bcmState.handleComfortCloseCoded = cmd.endsWith('01');
            }
            if (cmd.includes('05DF') || cmd.includes('B022') || cmd.includes('0602')) {
                bcmState.selectiveUnlock = cmd.endsWith('01');
            }
            return fmt(`6E${cmd.slice(2, 6)}`, BCM_TX_HEADERS.has(activeTxHeader) ? '76D' : '7E8');
        }
        if (cmd.startsWith('3101')) {
            if (cmd.startsWith('3101B110')) {
                const cntHex = cmd.slice(-2);
                const cnt = parseInt(cntHex, 16);
                if (!isNaN(cnt) && cnt >= 1 && cnt <= 5) bcmState.keysLearned = cnt;
                return fmt('7101B11000', '652');
            }
            if (cmd.includes('FF00')) {
                // Oil Service Reset -> Restore 100% Oil Life & 0% Dilution
                oilSimState.oilLifePct = 100;
                oilSimState.dilutionPct = 0.0;
                oilSimState.kmRemaining = 15000;
                oilSimState.daysRemaining = 365;
                if (oilSimState.mode === 'due_soon' || oilSimState.mode === 'overfilled') {
                    oilSimState.mode = 'optimal';
                    oilSimState.levelMm = 58;
                    oilSimState.levelPct = 80;
                    oilSimState.liters = 4.6;
                }
            }
            if (cmd.includes('0F11')) activeActuationBoost.fanOn = !activeActuationBoost.fanOn;
            if (cmd.includes('B001')) { bcmState.doorsLocked = true; }
            if (cmd.includes('B002')) { bcmState.doorsLocked = false; }
            if (cmd.includes('B003')) { bcmState.doorsLocked = false; }
            if (cmd.includes('0501') || cmd.includes('B020')) {
                bcmState.doorsLocked = true;
                Object.keys(bcmState.windows).forEach(k => { bcmState.windows[k].openPct = 0; });
            }
            if (cmd.includes('B025')) {
                bcmState.windows.FL.openPct = 45;
                bcmState.windows.FR.openPct = 35;
                bcmState.windows.RL.openPct = 25;
                bcmState.windows.RR.openPct = 30;
                bcmState.windows.SR.openPct = 40;
            }
            if (cmd.includes('B030')) { Object.keys(bcmState.windows).forEach(k => { bcmState.windows[k].calibrated = true; bcmState.windows[k].openPct = 0; }); }
            if (cmd.includes('B031')) { bcmState.windows.FL.calibrated = true; bcmState.windows.FL.openPct = 0; }
            if (cmd.includes('B032')) { bcmState.windows.FR.calibrated = true; bcmState.windows.FR.openPct = 0; }
            if (cmd.includes('B033')) { bcmState.windows.RL.calibrated = true; bcmState.windows.RL.openPct = 0; }
            if (cmd.includes('B034')) { bcmState.windows.RR.calibrated = true; bcmState.windows.RR.openPct = 0; }
            if (cmd.includes('B035')) { bcmState.windows.SR.calibrated = true; bcmState.windows.SR.openPct = 0; }
            const respCan = activeTxHeader === '7E1' ? '7E9' : (BCM_TX_HEADERS.has(activeTxHeader) ? '76D' : '7E8');
            return fmt(`7101${cmd.slice(4, 8)}00`, respCan);
        }

        return 'NO DATA';
    }

    return {
        SCENARIOS,
        setScenario,
        setCustomVehicle,
        setTamperSimulation,
        isTamperSimulated,
        setClutchSlipSimulation: function (v) { simClutchSlipActive = !!v; return simClutchSlipActive; },
        isClutchSlipSimulated: function () { return simClutchSlipActive; },
        setBcmFaultMode,
        triggerSimulatedHandleTouch,
        getBcmSnapshot,
        setOilSimMode,
        getOilSimState,
        getActiveScenarioKey: function () { return activeKey; },
        getActiveScenario: getEffectiveVehicle,
        sample,
        handleCommand
    };
})();

if (typeof window !== 'undefined') {
    window.VirtualCarSimulator = VirtualCarSimulator;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = VirtualCarSimulator;
}
