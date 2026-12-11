/**
 * WahidProDG 2026+ - Standalone TCP/IP ELM327 & STN1110 OBD-II ECU Simulator
 *
 * Listens on:
 *   - TCP 0.0.0.0:35000 (ELM327 WiFi standard port — works with 127.0.0.1:35000 & LAN IP)
 *   - HTTP 127.0.0.1:35001 (Optional live scenario control & status inspect)
 *
 * Features:
 *   - Full AT command state machine (ATZ, ATI, ATE0/1, ATL0/1, ATS0/1, ATH0/1, ATSP0..A, ATDP, ATRV)
 *   - Dynamic time-varying live PIDs (RPM, Coolant Temp, Speed, Voltage, MAF, MAP, Throttle, Fuel Trims, Odometer)
 *   - Mode 09 PID 02 ISO-TP Multi-frame 17-character VIN
 *   - Mode 02 Freeze Frame snapshot matching active fault scenario
 *   - Mode 03 Confirmed DTCs, Mode 07 Pending DTCs, Mode 0A Permanent DTCs, Mode 04 Clear DTCs
 *   - Interactive CLI hotkeys (1-4) to switch vehicle fault scenarios on the fly
 */

const net = require('net');
const http = require('http');

const TCP_PORT = parseInt(process.env.OBD_SIM_PORT || '35000', 10);
const HTTP_CTRL_PORT = parseInt(process.env.OBD_SIM_HTTP_PORT || '35001', 10);

const SCENARIOS = {
    healthy: {
        id: 'healthy',
        nameAr: 'سيارة سليمة (Healthy Car)',
        nameEn: 'Healthy Vehicle (No Faults)',
        vin: 'WVWZZZAUZNW104892', // VW Golf 8 2022
        odometerKm: 64280,
        baseRpm: 810,
        rpmSwing: 35,
        baseSpeed: 0,
        driveWave: true,
        coolantC: 90,
        iatC: 27,
        oilC: 96,
        voltage: 14.25,
        mafBase: 3.4,
        mapBase: 34,
        throttleBase: 12,
        loadBase: 21,
        stft: 0.8,
        ltft: -0.8,
        fuelLevel: 74,
        dpfSootPct: 18,
        adblueL: 14.5,
        confirmedDTCs: [],
        pendingDTCs: [],
        freezeFrame: null
    },
    misfire_lean: {
        id: 'misfire_lean',
        nameAr: 'عطل الإشعال وحساس الأكسجين (P0300 / P0171)',
        nameEn: 'Ignition Misfire & Lean Mixture (P0300 / P0171)',
        vin: 'JTDKN3DU8F0419823', // Toyota 2015
        odometerKm: 138450,
        baseRpm: 790,
        rpmSwing: 220, // Rough idle fluctuation
        baseSpeed: 42,
        driveWave: true,
        coolantC: 94,
        iatC: 33,
        oilC: 102,
        voltage: 13.95,
        mafBase: 2.1,
        mapBase: 46,
        throttleBase: 19,
        loadBase: 38,
        stft: 19.5,
        ltft: 14.8,
        fuelLevel: 48,
        dpfSootPct: 22,
        adblueL: 12.0,
        confirmedDTCs: ['P0300', 'P0171'],
        pendingDTCs: ['P0130'],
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
        nameAr: 'عطل التيربو وضغط السحب (P0234 / P2002)',
        nameEn: 'Turbo Overboost & DPF Fault (P0234 / P2002)',
        vin: 'VF7NCBHY6JY528410', // Citroen/DS 2018
        odometerKm: 172910,
        baseRpm: 2150,
        rpmSwing: 480,
        baseSpeed: 86,
        driveWave: true,
        coolantC: 98,
        iatC: 46,
        oilC: 109,
        voltage: 14.1,
        mafBase: 42.5,
        mapBase: 218, // High boost kPa
        throttleBase: 64,
        loadBase: 82,
        stft: -4.7,
        ltft: -6.2,
        fuelLevel: 55,
        dpfSootPct: 79,
        adblueL: 6.5,
        confirmedDTCs: ['P0234', 'P2002'],
        pendingDTCs: ['P0101'],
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
        nameAr: 'ضعف البطارية ونظام الفرامل ABS (C0035 / P0562)',
        nameEn: 'Weak Battery / Alternator & ABS Sensor (C0035 / P0562)',
        vin: 'WBA8E9G57JNU73914', // BMW 2018
        odometerKm: 114300,
        baseRpm: 740,
        rpmSwing: 55,
        baseSpeed: 18,
        driveWave: false,
        coolantC: 88,
        iatC: 25,
        oilC: 92,
        voltage: 11.42, // Weak alternator / battery
        mafBase: 3.8,
        mapBase: 37,
        throttleBase: 15,
        loadBase: 27,
        stft: 2.3,
        ltft: 1.6,
        fuelLevel: 31,
        dpfSootPct: 24,
        adblueL: 11.0,
        confirmedDTCs: ['C0035', 'P0562'],
        pendingDTCs: ['U0121'],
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

let currentScenarioKey = process.env.OBD_SCENARIO || 'misfire_lean';
if (!SCENARIOS[currentScenarioKey]) currentScenarioKey = 'misfire_lean';

// Runtime mutable copy of DTCs so Mode 04 actually clears them!
let liveConfirmedDTCs = [];
let livePendingDTCs = [];
let liveFreezeFrame = null;
const startedAtMs = Date.now();

function activateScenario(key) {
    if (!SCENARIOS[key]) return false;
    currentScenarioKey = key;
    const sc = SCENARIOS[key];
    liveConfirmedDTCs = sc.confirmedDTCs.slice();
    livePendingDTCs = sc.pendingDTCs.slice();
    liveFreezeFrame = sc.freezeFrame ? { ...sc.freezeFrame } : null;
    console.log(`\n[SIMULATOR] >>> Active Scenario: ${sc.id} | ${sc.nameEn} | VIN=${sc.vin} | DTCs=${liveConfirmedDTCs.join(',') || 'NONE'}`);
    return true;
}

activateScenario(currentScenarioKey);

// ============================================================
// Hex & SAE J1979 / J2012 Encoding Utilities
// ============================================================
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
    const b2 = clean.slice(3, 5);
    return b1 + b2;
}

function formatCanFrame(ecuHex, dataHex, spaces, headers) {
    const rawBytes = dataHex.match(/.{2}/g) || [];
    if (!headers) {
        return spaces ? rawBytes.join(' ') : rawBytes.join('');
    }
    const pci = toHex(rawBytes.length, 1);
    const all = [ecuHex, pci, ...rawBytes];
    return spaces ? all.join(' ') : all.join('');
}

function encodeVinResponse(vin, spaces, headers) {
    const asciiHex = [];
    for (let i = 0; i < 17; i++) {
        asciiHex.push((vin.charCodeAt(i) || 0x30).toString(16).toUpperCase().padStart(2, '0'));
    }
    // Payload: 49 02 01 + 17 bytes = 20 bytes (0x14)
    const payload = ['49', '02', '01', ...asciiHex];
    const f0 = payload.slice(0, 6);
    const f1 = payload.slice(6, 13);
    const f2 = payload.slice(13, 20);

    const joiner = spaces ? ' ' : '';
    if (headers) {
        return [
            `7E8${joiner}10${joiner}14${joiner}${f0.join(joiner)}`,
            `7E8${joiner}21${joiner}${f1.join(joiner)}`,
            `7E8${joiner}22${joiner}${f2.join(joiner)}`
        ].join('\r');
    }
    return [
        `014`,
        `0:${joiner}${f0.join(joiner)}`,
        `1:${joiner}${f1.join(joiner)}`,
        `2:${joiner}${f2.join(joiner)}`
    ].join('\r');
}

function encodeDtcFrame(serviceRespHex, codes, spaces, headers) {
    if (!codes || codes.length === 0) {
        return formatCanFrame('7E8', serviceRespHex + '00', spaces, headers);
    }
    const countHex = toHex(codes.length, 1);
    const body = serviceRespHex + countHex + codes.map(encodeDTCBytes).join('');
    return formatCanFrame('7E8', body, spaces, headers);
}

// ============================================================
// Dynamic Vehicle Telemetry Snapshot
// ============================================================
function sampleLiveValues() {
    const sc = SCENARIOS[currentScenarioKey];
    const t = (Date.now() - startedAtMs) / 1000;
    const wave1 = Math.sin(t * 1.3);
    const wave2 = Math.cos(t * 0.55);
    const drivePulse = sc.driveWave ? Math.max(0, Math.sin(t * 0.22)) : 0;

    const rpm = Math.max(580, Math.round(sc.baseRpm + wave1 * sc.rpmSwing + drivePulse * 1450));
    const speed = Math.max(0, Math.round(sc.baseSpeed + drivePulse * 68 + (sc.baseSpeed > 0 ? wave2 * 6 : 0)));
    const coolant = Math.round(sc.coolantC + Math.sin(t * 0.08) * 1.5);
    const iat = Math.round(sc.iatC + Math.cos(t * 0.1) * 1.0);
    const oil = Math.round(sc.oilC + Math.sin(t * 0.07) * 1.5);
    const throttle = Math.min(98, Math.max(8, Math.round(sc.throttleBase + drivePulse * 35 + wave1 * 2)));
    const load = Math.min(99, Math.max(12, Math.round(sc.loadBase + drivePulse * 38 + wave1 * 4)));
    const map = Math.min(255, Math.max(26, Math.round(sc.mapBase + drivePulse * 48 + wave1 * 4)));
    const maf = Math.max(1.4, sc.mafBase + (rpm / 850) * 2.2 + drivePulse * 14);
    const volt = Math.max(10.5, sc.voltage + Math.sin(t * 0.9) * 0.06);
    const stft = sc.stft + Math.sin(t * 1.1) * 0.8;
    const ltft = sc.ltft;
    const runtimeSec = Math.min(65535, Math.floor(t) + 420);

    return {
        sc,
        rpm,
        speed,
        coolant,
        iat,
        oil,
        throttle,
        load,
        map,
        maf,
        volt,
        stft,
        ltft,
        runtimeSec
    };
}

// ============================================================
// Per-Client ELM327 Command Processor
// ============================================================
function createClientState() {
    return {
        echo: false,
        linefeed: false,
        spaces: false,
        headers: false,
        protocol: '0',
        lastCmd: 'ATI'
    };
}

const PROTOCOL_NAMES = {
    '0': 'AUTO, ISO 15765-4 (CAN 11/500)',
    '1': 'SAE J1850 PWM (41.6 kbaud)',
    '2': 'SAE J1850 VPW (10.4 kbaud)',
    '3': 'ISO 9141-2 (5 baud init)',
    '4': 'ISO 14230-4 KWP (5 baud init)',
    '5': 'ISO 14230-4 KWP (fast init)',
    '6': 'ISO 15765-4 (CAN 11/500)',
    '7': 'ISO 15765-4 (CAN 29/500)',
    '8': 'ISO 15765-4 (CAN 11/250)',
    '9': 'ISO 15765-4 (CAN 29/250)',
    'A': 'SAE J1939 (CAN 29/250)'
};

function processCommand(state, rawInput) {
    let input = String(rawInput || '').trim();
    if (!input) input = state.lastCmd || 'ATI';
    else state.lastCmd = input;

    const compact = input.toUpperCase().replace(/\s+/g, '');
    const v = sampleLiveValues();
    const sp = state.spaces;
    const hd = state.headers;

    let body = 'NO DATA';

    // 1. AT Commands
    if (compact === 'ATZ' || compact === 'ATWS') {
        state.echo = true;
        state.linefeed = false;
        state.spaces = true;
        state.headers = false;
        body = 'ELM327 v2.3 (WahidProDG STN1110 TCP Simulator)';
    } else if (compact === 'ATI') {
        body = 'ELM327 v2.3 STN1110 Simulator';
    } else if (compact === 'AT@1') {
        body = 'OBDII to RS232 Interpreter (WahidProDG Pro Sim)';
    } else if (compact === 'ATE0') {
        state.echo = false; body = 'OK';
    } else if (compact === 'ATE1') {
        state.echo = true; body = 'OK';
    } else if (compact === 'ATL0') {
        state.linefeed = false; body = 'OK';
    } else if (compact === 'ATL1') {
        state.linefeed = true; body = 'OK';
    } else if (compact === 'ATS0') {
        state.spaces = false; body = 'OK';
    } else if (compact === 'ATS1') {
        state.spaces = true; body = 'OK';
    } else if (compact === 'ATH0') {
        state.headers = false; body = 'OK';
    } else if (compact === 'ATH1') {
        state.headers = true; body = 'OK';
    } else if (compact.startsWith('ATSP')) {
        const p = compact.slice(4) || '0';
        state.protocol = PROTOCOL_NAMES[p] ? p : '0';
        body = 'OK';
    } else if (compact === 'ATDP') {
        body = PROTOCOL_NAMES[state.protocol] || PROTOCOL_NAMES['0'];
    } else if (compact === 'ATDPN') {
        body = (state.protocol === '0' ? 'A6' : state.protocol);
    } else if (compact === 'ATRV') {
        body = `${v.volt.toFixed(1)}V`;
    } else if (compact.startsWith('AT')) {
        body = 'OK';
    }
    // 2. Mode 01 Live OBD-II PIDs
    else if (compact === '0100') {
        body = formatCanFrame('7E8', '4100BE3FA813', sp, hd);
    } else if (compact === '0120') {
        body = formatCanFrame('7E8', '41209015B015', sp, hd);
    } else if (compact === '0140') {
        body = formatCanFrame('7E8', '4140FED08000', sp, hd);
    } else if (compact === '0101') {
        const dtcTotal = liveConfirmedDTCs.length;
        const byteA = dtcTotal > 0 ? (0x80 | Math.min(dtcTotal, 0x7F)) : 0x00;
        // B=07 (Misfire/Fuel/Comp supported & ready), C=E5 (Cat/EVAP/O2/Heater/EGR supported), D=00 (all ready) or 01 if DTC present
        const byteD = dtcTotal > 0 ? 0x01 : 0x00;
        body = formatCanFrame('7E8', `4101${toHex(byteA)}07E5${toHex(byteD)}`, sp, hd);
    } else if (compact === '0104') {
        body = formatCanFrame('7E8', `4104${toHex((v.load * 255) / 100)}`, sp, hd);
    } else if (compact === '0105') {
        body = formatCanFrame('7E8', `4105${toHex(v.coolant + 40)}`, sp, hd);
    } else if (compact === '0106') {
        body = formatCanFrame('7E8', `4106${toHex(((v.stft * 128) / 100) + 128)}`, sp, hd);
    } else if (compact === '0107') {
        body = formatCanFrame('7E8', `4107${toHex(((v.ltft * 128) / 100) + 128)}`, sp, hd);
    } else if (compact === '010A') {
        body = formatCanFrame('7E8', `410A${toHex(115)}`, sp, hd); // 345 kPa
    } else if (compact === '010B') {
        body = formatCanFrame('7E8', `410B${toHex(v.map)}`, sp, hd);
    } else if (compact === '010C') {
        body = formatCanFrame('7E8', `410C${toHex(v.rpm * 4, 2)}`, sp, hd);
    } else if (compact === '010D') {
        body = formatCanFrame('7E8', `410D${toHex(v.speed)}`, sp, hd);
    } else if (compact === '010E') {
        body = formatCanFrame('7E8', `410E${toHex((14 + 64) * 2)}`, sp, hd);
    } else if (compact === '010F') {
        body = formatCanFrame('7E8', `410F${toHex(v.iat + 40)}`, sp, hd);
    } else if (compact === '0110') {
        body = formatCanFrame('7E8', `4110${toHex(v.maf * 100, 2)}`, sp, hd);
    } else if (compact === '0111') {
        body = formatCanFrame('7E8', `4111${toHex((v.throttle * 255) / 100)}`, sp, hd);
    } else if (compact === '0114') {
        const o2v = Math.round((0.45 + Math.sin(Date.now() / 400) * 0.35) * 200);
        body = formatCanFrame('7E8', `4114${toHex(o2v)}80`, sp, hd);
    } else if (compact === '011F') {
        body = formatCanFrame('7E8', `411F${toHex(v.runtimeSec, 2)}`, sp, hd);
    } else if (compact === '0121') {
        const milKm = liveConfirmedDTCs.length > 0 ? 142 : 0;
        body = formatCanFrame('7E8', `4121${toHex(milKm, 2)}`, sp, hd);
    } else if (compact === '0123') {
        body = formatCanFrame('7E8', `4123${toHex(3200, 2)}`, sp, hd);
    } else if (compact === '012C') {
        body = formatCanFrame('7E8', `412C${toHex((28 * 255) / 100)}`, sp, hd);
    } else if (compact === '012D') {
        body = formatCanFrame('7E8', `412D80`, sp, hd);
    } else if (compact === '012F') {
        body = formatCanFrame('7E8', `412F${toHex((v.sc.fuelLevel * 255) / 100)}`, sp, hd);
    } else if (compact === '0131') {
        body = formatCanFrame('7E8', `4131${toHex(4820, 2)}`, sp, hd);
    } else if (compact === '0133') {
        body = formatCanFrame('7E8', `4133${toHex(101)}`, sp, hd);
    } else if (compact === '013C') {
        body = formatCanFrame('7E8', `413C${toHex((465 + 40) * 10, 2)}`, sp, hd);
    } else if (compact === '0142') {
        body = formatCanFrame('7E8', `4142${toHex(v.volt * 1000, 2)}`, sp, hd);
    } else if (compact === '0146') {
        body = formatCanFrame('7E8', `4146${toHex(24 + 40)}`, sp, hd);
    } else if (compact === '015C') {
        body = formatCanFrame('7E8', `415C${toHex(v.oil + 40)}`, sp, hd);
    } else if (compact === '01A6') {
        body = formatCanFrame('7E8', `41A6${toHex(v.sc.odometerKm * 10, 4)}`, sp, hd);
    }
    // 3. Mode 02 Freeze Frame Data
    else if (compact.startsWith('02')) {
        const ff = liveFreezeFrame;
        if (!ff) {
            body = 'NO DATA';
        } else if (compact === '0202' || compact === '020200') {
            body = formatCanFrame('7E8', `420200${encodeDTCBytes(ff.dtc)}`, sp, hd);
        } else if (compact === '020C00' || compact === '020C') {
            body = formatCanFrame('7E8', `420C00${toHex(ff.rpm * 4, 2)}`, sp, hd);
        } else if (compact === '020D00' || compact === '020D') {
            body = formatCanFrame('7E8', `420D00${toHex(ff.speed)}`, sp, hd);
        } else if (compact === '020500' || compact === '0205') {
            body = formatCanFrame('7E8', `420500${toHex(ff.coolantC + 40)}`, sp, hd);
        } else if (compact === '020400' || compact === '0204') {
            body = formatCanFrame('7E8', `420400${toHex((ff.loadPct * 255) / 100)}`, sp, hd);
        } else if (compact === '020B00' || compact === '020B') {
            body = formatCanFrame('7E8', `420B00${toHex(ff.mapKpa)}`, sp, hd);
        } else if (compact === '021100' || compact === '0211') {
            body = formatCanFrame('7E8', `421100${toHex((ff.throttlePct * 255) / 100)}`, sp, hd);
        } else if (compact === '020600' || compact === '0206') {
            body = formatCanFrame('7E8', `420600${toHex(((ff.stftPct * 128) / 100) + 128)}`, sp, hd);
        } else if (compact === '020700' || compact === '0207') {
            body = formatCanFrame('7E8', `420700${toHex(((ff.ltftPct * 128) / 100) + 128)}`, sp, hd);
        } else if (compact === '024200' || compact === '0242') {
            body = formatCanFrame('7E8', `424200${toHex((ff.voltage || 13.8) * 1000, 2)}`, sp, hd);
        }
    }
    // 4. Mode 03 / 07 / 0A / 04 DTC Read & Clear
    else if (compact === '03') {
        body = encodeDtcFrame('43', liveConfirmedDTCs, sp, hd);
    } else if (compact === '07') {
        body = encodeDtcFrame('47', livePendingDTCs, sp, hd);
    } else if (compact === '0A') {
        body = encodeDtcFrame('4A', liveConfirmedDTCs.slice(0, 1), sp, hd);
    } else if (compact === '04') {
        liveConfirmedDTCs = [];
        livePendingDTCs = [];
        liveFreezeFrame = null;
        body = formatCanFrame('7E8', '44', sp, hd);
        console.log('[SIMULATOR] Mode 04 Clear DTCs received -> All DTCs & MIL cleared!');
    }
    // 5. Mode 09 Vehicle Info (VIN)
    else if (compact === '0902') {
        body = encodeVinResponse(v.sc.vin, sp, hd);
    }
    // 6. Extended UDS / Brand PIDs (DPF, AdBlue, Odometer, BMS, Active Tests)
    else if (compact === '2170' || compact === '22F130') {
        const prefix = compact === '2170' ? '6170' : '62F130';
        body = formatCanFrame('7E8', `${prefix}${toHex((v.sc.dpfSootPct * 255) / 100)}`, sp, hd);
    } else if (compact === '21A4') {
        body = formatCanFrame('7E8', `61A4${toHex(v.sc.adblueL * 2)}`, sp, hd);
    } else if (compact === '220101' || compact === '22D010' || compact === '22295A') {
        const prefix = '62' + compact.slice(2);
        body = formatCanFrame('7E8', `${prefix}${toHex(v.sc.odometerKm, 3)}`, sp, hd);
    } else if (compact === '222002' || compact === '223001' || compact === '223002') {
        const soh = currentScenarioKey === 'battery_abs' ? 54 : 94;
        body = formatCanFrame('7E8', `62${compact.slice(2)}${toHex(soh)}`, sp, hd);
    } else if (compact === '223003') {
        body = formatCanFrame('7E8', `623003${toHex(29 + 40)}`, sp, hd);
    } else if (compact.startsWith('3101')) {
        body = formatCanFrame('7E8', `7101${compact.slice(4, 8)}00`, sp, hd);
    }

    const eol = state.linefeed ? '\r\n' : '\r';
    const echoPrefix = state.echo ? (input + eol) : '';
    return `${echoPrefix}${body}${eol}>`;
}

// ============================================================
// TCP Server (Port 35000)
// ============================================================
const tcpServer = net.createServer((socket) => {
    const clientAddr = `${socket.remoteAddress}:${socket.remotePort}`;
    console.log(`[SIMULATOR] + Client connected: ${clientAddr}`);
    const state = createClientState();
    let lineBuf = '';

    socket.setNoDelay(true);

    socket.on('data', (chunk) => {
        lineBuf += chunk.toString('ascii');
        const parts = lineBuf.split(/[\r\n]+/);
        lineBuf = parts.pop() || '';

        for (const cmd of parts) {
            if (cmd === '' && parts.length > 1) continue;
            const reply = processCommand(state, cmd);
            if (!socket.destroyed) {
                socket.write(reply, 'ascii');
            }
        }
    });

    socket.on('close', () => console.log(`[SIMULATOR] - Client disconnected: ${clientAddr}`));
    socket.on('error', (err) => console.log(`[SIMULATOR] ! Socket error (${clientAddr}): ${err.message}`));
});

// ============================================================
// Optional HTTP Control Server (127.0.0.1:35001)
// ============================================================
const ctrlServer = http.createServer((req, res) => {
    const u = new URL(req.url || '/', `http://127.0.0.1:${HTTP_CTRL_PORT}`);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (u.pathname === '/scenario') {
        const name = u.searchParams.get('name') || '';
        const ok = activateScenario(name);
        res.writeHead(ok ? 200 : 400);
        res.end(JSON.stringify({ ok, scenario: currentScenarioKey, dtcs: liveConfirmedDTCs }));
        return;
    }

    const live = sampleLiveValues();
    res.writeHead(200);
    res.end(JSON.stringify({
        ok: true,
        tcpPort: TCP_PORT,
        scenario: currentScenarioKey,
        vin: live.sc.vin,
        confirmedDTCs: liveConfirmedDTCs,
        pendingDTCs: livePendingDTCs,
        telemetry: {
            rpm: live.rpm,
            speed: live.speed,
            coolantC: live.coolant,
            voltage: Number(live.volt.toFixed(2)),
            maf: Number(live.maf.toFixed(1)),
            throttle: live.throttle
        }
    }));
});

if (require.main === module) {
    tcpServer.listen(TCP_PORT, '0.0.0.0', () => {
        console.log('\n================================================================');
        console.log('  WahidProDG 2026+ | ELM327 / STN1110 TCP OBD-II ECU Simulator');
        console.log('================================================================');
        console.log(`  TCP Adapter Endpoint : 127.0.0.1:${TCP_PORT}`);
        console.log(`  Scenario Control API : http://127.0.0.1:${HTTP_CTRL_PORT}/status`);
        console.log('----------------------------------------------------------------');
        console.log('  Hotkeys (press number in terminal to switch car scenario):');
        console.log('    [1] Healthy Car          (VW Golf 8 - No Faults)');
        console.log('    [2] Misfire & Lean O2    (Toyota    - P0300, P0171, P0130)');
        console.log('    [3] Turbo Overboost/DPF  (DS5 HDi   - P0234, P2002, P0101)');
        console.log('    [4] Weak Battery & ABS   (BMW 320i  - C0035, P0562, U0121)');
        console.log('    [R] Reset / Restore Current Scenario DTCs');
        console.log('    [Q] Quit Simulator');
        console.log('================================================================\n');
    });

    ctrlServer.listen(HTTP_CTRL_PORT, '127.0.0.1', () => {}).on('error', () => {});

    if (process.stdin.isTTY) {
        process.stdin.setRawMode(true);
        process.stdin.resume();
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', (key) => {
            if (key === '\u0003' || key.toLowerCase() === 'q') {
                console.log('\nStopping OBD-II Simulator...');
                process.exit(0);
            }
            if (key === '1') activateScenario('healthy');
            else if (key === '2') activateScenario('misfire_lean');
            else if (key === '3') activateScenario('turbo_boost');
            else if (key === '4') activateScenario('battery_abs');
            else if (key.toLowerCase() === 'r') activateScenario(currentScenarioKey);
        });
    }
}

module.exports = { tcpServer, ctrlServer, activateScenario, processCommand, createClientState, SCENARIOS };
