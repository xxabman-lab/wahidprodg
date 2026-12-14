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
    let simClutchSlipActive = false;
    const tStart = Date.now();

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
        const cmd = String(rawCmd || '').toUpperCase().replace(/\s+/g, '');
        const s = sample();

        if (cmd === 'ATZ' || cmd === 'ATWS') {
            headers = false; spaces = true; activeTxHeader = '7DF';
            return 'ELM327 v2.3 (WahidProDG v6.0 Cloud Smart ECU)';
        }
        if (cmd === 'ATI') return 'ELM327 v2.3 Smart Cloud ECU (v6.0)';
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
        if (cmd === '1003') return fmt('5003003201F4', activeTxHeader === '7E1' ? '7E9' : '7E8');
        if (cmd === '2701') return fmt('6701A5C39E12', activeTxHeader === '7E1' ? '7E9' : '7E8');
        if (cmd.startsWith('2702')) return fmt('6702', activeTxHeader === '7E1' ? '7E9' : '7E8');

        // UDS Multi-ECU ReadDTCInformation (19 02 FF) & Clear (14 FF FF FF)
        if (cmd === '1902FF' || cmd === '190208') {
            const isTcm = activeTxHeader === '7E1' || activeTxHeader === '02' || activeTxHeader === '18';
            const list = isTcm ? (activeKey === 'healthy' ? [] : tcmFaults) : confirmed;
            const canId = isTcm ? '7E9' : '7E8';
            if (!list.length) return fmt('5902FF', canId);
            const dtcEntries = list.map(c => encodeDTCBytes(c) + '002F').join('');
            return fmt('5902FF' + dtcEntries, canId);
        }
        if (cmd === '14FFFFFF') {
            if (activeTxHeader === '7E1' || activeTxHeader === '02' || activeTxHeader === '18') {
                tcmFaults = [];
                return fmt('54', '7E9');
            }
            confirmed = []; pending = []; permanent = [];
            return fmt('54', '7E8');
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

        // Mode 06 Deep Misfire & Catalyst Monitors (0600, 06A1..06A4, 0601)
        if (cmd === '0600') return fmt('4600C0000001');
        if (cmd === '0601') return fmt('4601010A00F500800320');
        if (cmd === '06A1') return fmt(`46A10B0A${toHex(activeKey === 'misfire_lean' ? 14 : 0, 2)}00000032`);
        if (cmd === '06A2') return fmt(`46A20B0A${toHex(activeKey === 'misfire_lean' ? 9 : 0, 2)}00000032`);
        if (cmd === '06A3') return fmt(`46A30B0A${toHex(activeKey === 'misfire_lean' ? 22 : 1, 2)}00000032`);
        if (cmd === '06A4') return fmt(`46A40B0A${toHex(activeKey === 'misfire_lean' ? 6 : 0, 2)}00000032`);

        // EV / Hybrid High-Voltage BMS DIDs (0x7E4 -> 0x7EC)
        if (cmd === '224001') { // Pack Voltage *10 (396.4V), SOH % (94%)
            const packV10 = 3964;
            const soh = activeKey === 'battery_abs' ? 76 : 94;
            return fmt(`624001${toHex(packV10, 2)}${toHex(soh)}`, '7EC');
        }
        if (cmd === '224002') { // Isolation Resistance kOhm (1850 kOhm), Inverter Temp +40 (38C)
            return fmt(`624002${toHex(1850, 2)}${toHex(38 + 40)}`, '7EC');
        }

        if (cmd.startsWith('2E')) return fmt(`6E${cmd.slice(2, 6)}`);
        if (cmd.startsWith('3101')) {
            if (cmd.includes('0F11')) activeActuationBoost.fanOn = !activeActuationBoost.fanOn;
            return fmt(`7101${cmd.slice(4, 8)}00`, activeTxHeader === '7E1' ? '7E9' : '7E8');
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
