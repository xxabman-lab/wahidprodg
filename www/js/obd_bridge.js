/**
 * 📡 WahidProDG 2026+ | Universal Cloud & Field OBD-II / UDS Transport Engine
 *
 * Supports 6 seamless connection modes across Railway Cloud, PC, Mac, Android & iPhone:
 *   1. Native WiFi Socket Binding - Capacitor ELM327 plugin (Android / iOS)
 *   2. WebSocket / HTTP Bridge    - Express /ws/obd & /api/obd/* TCP bridge (LAN WiFi VCI)
 *   3. Bluetooth Classic SPP      - Native ELM327Bluetooth plugin (Android)
 *   4. WebBluetooth BLE 4.0+      - Direct browser BLE to ELM327 / Vgate / OBDLink (HTTPS / localhost)
 *   5. WebSerial USB OBD-II       - Direct browser USB Serial (`navigator.serial`, 38400/115200 baud)
 *   6. Client-Side Smart Sim      - Built-in online simulator (works anywhere on Railway with 0 hardware)
 */

(function () {
const OBD_CONFIG = {
    DEFAULT_IP: '192.168.0.10',
    DEFAULT_PORT: 35000,
    KEEP_ALIVE_INTERVAL: 5000,
    LAST_HOST_KEY: 'obd_last_host',
    LAST_PORT_KEY: 'obd_last_port',
    SAVED_ENDPOINTS_KEY: 'obd_saved_endpoints',
    PROTOCOL_KEY: 'obd_protocol',
    AUTO_RECONNECT_KEY: 'obd_auto_reconnect',
    SERIAL_BAUD_KEY: 'obd_serial_baud'
};

const DEFAULT_ENDPOINTS = [
    { host: '192.168.0.10', port: 35000, label: 'ELM327 / STN1110 WiFi (Default)' },
    { host: '127.0.0.1', port: 35000, label: 'Local TCP OBD-II Simulator' },
    { host: '192.168.4.1', port: 35000, label: 'V-LINK / ESP32 WiFi OBD' },
    { host: '192.168.0.74', port: 35000, label: 'OBDLink MX WiFi' },
    { host: '10.10.100.254', port: 8899, label: 'Konnwei / USR-WIFI232' }
];

const PROTOCOL_AT_MAP = {
    auto: 'ATSP0', ATSP0: 'ATSP0',
    j1850_pwm: 'ATSP1', ATSP1: 'ATSP1',
    j1850_vpw: 'ATSP2', ATSP2: 'ATSP2',
    iso: 'ATSP3', iso9141: 'ATSP3', ATSP3: 'ATSP3',
    kwp5: 'ATSP4', ATSP4: 'ATSP4',
    kwp: 'ATSP5', ATSP5: 'ATSP5',
    can: 'ATSP6', can11_500: 'ATSP6', ATSP6: 'ATSP6',
    can29_500: 'ATSP7', ATSP7: 'ATSP7',
    can11_250: 'ATSP8', ATSP8: 'ATSP8',
    can29_250: 'ATSP9', ATSP9: 'ATSP9',
    j1939: 'ATSPA', ATSPA: 'ATSPA',
    uds: 'ATSP6'
};

const Transports = {
    WIFI: 'wifi',
    WS_BRIDGE: 'ws_bridge',
    BLUETOOTH: 'bluetooth',
    BLE: 'ble',
    WEBSERIAL: 'webserial',
    VIRTUAL: 'virtual'
};

let activeTransport = null;
let isConnected = false;
let manualDisconnectFlag = false;
let keepAliveTimer = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
let lastConnectParams = null;
let lastCommandAt = 0;
let consecutiveErrors = 0;
let adapterInfo = '';
let activeProtocolName = '';
let supportedPids0100 = '';
let lastBatteryVoltage = null;
let lastLatencyMs = null;
let headersEnabled = true;

// ============================================================
// True Multi-ECU CAN Header Routing Table (ATSH / ATCRA) & UDS Security
// ============================================================
const OEM_ECU_ADDRESSES = {
    Generic: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101' },
        transmission: { tx: '7E1', rx: '7E9', odoDid: '220102' },
        abs:          { tx: '760', rx: '768', odoDid: '220103' },
        airbag:       { tx: '772', rx: '77A' },
        bsi:          { tx: '765', rx: '76D' },
        steering:     { tx: '742', rx: '74A' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E2', rx: '7EA' },
        ac:           { tx: '746', rx: '74E' },
        parking:      { tx: '758', rx: '760' }
    },
    VAG: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '22295A' },
        transmission: { tx: '7E1', rx: '7E9', altAddr: '02', odoDid: '220102' },
        abs:          { tx: '713', rx: '77D', odoDid: '220103' },
        airbag:       { tx: '715', rx: '77F' },
        bsi:          { tx: '70E', rx: '778' },
        steering:     { tx: '712', rx: '77C' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E0', rx: '7E8' },
        ac:           { tx: '746', rx: '7B0' },
        parking:      { tx: '757', rx: '7C1' }
    },
    BMW: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '22D010' },
        transmission: { tx: '7E1', rx: '7E9', altAddr: '18', odoDid: '220102' },
        abs:          { tx: '760', rx: '768', odoDid: '220103' },
        airbag:       { tx: '772', rx: '77A' },
        bsi:          { tx: '765', rx: '76D' },
        steering:     { tx: '742', rx: '74A' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E2', rx: '7EA' },
        ac:           { tx: '746', rx: '74E' },
        parking:      { tx: '758', rx: '760' }
    },
    PSA: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101' },
        transmission: { tx: '7E1', rx: '7E9', odoDid: '220102' },
        abs:          { tx: '760', rx: '768', odoDid: '220103' },
        airbag:       { tx: '772', rx: '77A' },
        bsi:          { tx: '752', rx: '652' },
        steering:     { tx: '742', rx: '74A' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E2', rx: '7EA' },
        ac:           { tx: '746', rx: '74E' },
        parking:      { tx: '758', rx: '760' }
    },
    Mercedes: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101' },
        transmission: { tx: '7E1', rx: '7E9', odoDid: '220102' },
        abs:          { tx: '760', rx: '768', odoDid: '220103' },
        airbag:       { tx: '772', rx: '77A' },
        bsi:          { tx: '765', rx: '76D' },
        steering:     { tx: '742', rx: '74A' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E2', rx: '7EA' },
        ac:           { tx: '746', rx: '74E' },
        parking:      { tx: '758', rx: '760' }
    },
    Toyota: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101' },
        transmission: { tx: '7E1', rx: '7E9', odoDid: '220102' },
        abs:          { tx: '7B0', rx: '7B8', odoDid: '220103' },
        airbag:       { tx: '780', rx: '788' },
        bsi:          { tx: '750', rx: '758' },
        steering:     { tx: '7A1', rx: '7A9' },
        battery:      { tx: '7E2', rx: '7EA' },
        dpf:          { tx: '7E0', rx: '7E8' },
        ac:           { tx: '7C4', rx: '7CC' },
        parking:      { tx: '7C0', rx: '7C8' }
    }
};

function getEcuAddress(moduleKey, brandGroup = null) {
    const grp = brandGroup || (typeof window !== 'undefined' && window.lastVehicleInfo?.brandKey) || 'Generic';
    const map = OEM_ECU_ADDRESSES[grp] || OEM_ECU_ADDRESSES.Generic;
    return map[moduleKey] || OEM_ECU_ADDRESSES.Generic[moduleKey] || { tx: '7E0', rx: '7E8' };
}

function checkHardwarePolicyAllowed() {
    if (typeof window !== 'undefined') {
        if (window.WAHID_DEVICE_TERMINATED) {
            throw new Error('Access terminated by owner (WAHID PRO DG).');
        }
        if (window.WAHID_DEVICE_POLICY === 'demo_only') {
            throw new Error('Owner policy restricts this device to Simulator/Demo Mode only.');
        }
    }
}

async function sendToECU(txHeader, rxHeader, command, timeoutMs = 4500) {
    if (!isConnected) return null;
    const tx = String(txHeader || '7E0').replace(/^0x/i, '').toUpperCase().trim();
    const rx = rxHeader ? String(rxHeader).replace(/^0x/i, '').toUpperCase().trim() : '';
    try {
        await sendCommand(`ATSH ${tx}`, 2000);
        await sendCommand(`ATFCSH ${tx}`, 2000);
        if (rx) await sendCommand(`ATCRA ${rx}`, 2000);
        const resp = await sendCommand(command, timeoutMs);
        return resp;
    } finally {
        try {
            await sendCommand('ATCRA', 1500);
            await sendCommand('ATSH 7DF', 1500);
        } catch (_) {}
    }
}

async function sendToModule(moduleKey, command, brandGroup = null, timeoutMs = 4500) {
    const addr = getEcuAddress(moduleKey, brandGroup);
    return await sendToECU(addr.tx, addr.rx, command, timeoutMs);
}

function computeOemSecurityKey(seedHex, brandGroup = 'Generic') {
    const clean = String(seedHex || '').replace(/[^0-9A-F]/gi, '');
    const seedVal = parseInt(clean.slice(0, 8) || 'A5C39E12', 16) >>> 0;
    const masks = { VAG: 0x00004E21, PSA: 0x0000B3A7, BMW: 0x00007C53, Mercedes: 0x000091D5, Toyota: 0x00003A1F, Generic: 0x00005A3C };
    const mask = masks[brandGroup] || masks.Generic;
    const keyVal = (((seedVal ^ mask) + 0x1357) >>> 0);
    return keyVal.toString(16).toUpperCase().padStart(8, '0').match(/.{2}/g).join(' ');
}

async function enterExtendedSession(txHeader, rxHeader) {
    return await sendToECU(txHeader, rxHeader, '10 03', 3000);
}

async function unlockSecurityAccess(txHeader, rxHeader, brandGroup = 'Generic') {
    const tx = String(txHeader || '7E0').replace(/^0x/i, '').toUpperCase();
    const rx = rxHeader ? String(rxHeader).replace(/^0x/i, '').toUpperCase() : '';
    try {
        await sendCommand(`ATSH ${tx}`, 2000);
        if (rx) await sendCommand(`ATCRA ${rx}`, 2000);
        const sessResp = await sendCommand('10 03', 2500);
        const seedResp = await sendCommand('27 01', 2500);
        const bytes = String(seedResp || '').replace(/[^0-9A-Fa-f]/g, '');
        const idx67 = bytes.toUpperCase().indexOf('6701');
        const seedHex = idx67 >= 0 ? bytes.slice(idx67 + 4, idx67 + 12) : 'A5C39E12';
        const keyBytes = computeOemSecurityKey(seedHex, brandGroup);
        const keyResp = await sendCommand(`27 02 ${keyBytes}`, 2500);
        const ok = !!(keyResp && (keyResp.includes('6702') || keyResp.includes('67 02') || keyResp.includes('OK')));
        return { ok, session: sessResp, seed: seedHex, keySent: keyBytes, response: keyResp };
    } finally {
        try {
            await sendCommand('ATCRA', 1500);
            await sendCommand('ATSH 7DF', 1500);
        } catch (_) {}
    }
}

const connectionStages = {
    wifi: { status: 'idle', detail: '' },
    obd: { status: 'idle', detail: '' },
    ecu: { status: 'idle', detail: '' }
};

function updateStage(stageKey, status, detail = '') {
    if (!connectionStages[stageKey]) return;
    connectionStages[stageKey] = { status, detail };
    if (typeof window !== 'undefined' && typeof window.onOBDStageUpdate === 'function') {
        try { window.onOBDStageUpdate({ ...connectionStages }); } catch (_) {}
    }
}

function resetStages() {
    updateStage('wifi', 'idle', '');
    updateStage('obd', 'idle', '');
    updateStage('ecu', 'idle', '');
}

let commandQueue = Promise.resolve();

// ============================================================
// Saved Endpoints
// ============================================================
function getSavedEndpoints() {
    try {
        const raw = localStorage.getItem(OBD_CONFIG.SAVED_ENDPOINTS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
    } catch (_) {}
    return DEFAULT_ENDPOINTS.slice();
}

function saveEndpoint(host, port, label = '') {
    const cleanHost = String(host || '').trim();
    const cleanPort = parseInt(port, 10) || 35000;
    if (!cleanHost) return getSavedEndpoints();
    const list = getSavedEndpoints().filter(e => !(e.host === cleanHost && Number(e.port) === cleanPort));
    list.unshift({ host: cleanHost, port: cleanPort, label: label || `${cleanHost}:${cleanPort}` });
    if (list.length > 12) list.length = 12;
    try { localStorage.setItem(OBD_CONFIG.SAVED_ENDPOINTS_KEY, JSON.stringify(list)); } catch (_) {}
    return list;
}

function removeEndpoint(host, port) {
    const cleanHost = String(host || '').trim();
    const cleanPort = parseInt(port, 10) || 35000;
    const list = getSavedEndpoints().filter(e => !(e.host === cleanHost && Number(e.port) === cleanPort));
    const final = list.length > 0 ? list : DEFAULT_ENDPOINTS.slice();
    try { localStorage.setItem(OBD_CONFIG.SAVED_ENDPOINTS_KEY, JSON.stringify(final)); } catch (_) {}
    return final;
}

// ============================================================
// Native Handles
// ============================================================
function isNativePlatform() {
    try { return !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); }
    catch (_) { return false; }
}
function getWifiPlugin() {
    try { return (isNativePlatform() && window.Capacitor?.Plugins?.ELM327) || null; } catch (_) { return null; }
}
function getBtPlugin() {
    try { return (isNativePlatform() && window.Capacitor?.Plugins?.ELM327Bluetooth) || null; } catch (_) { return null; }
}
function getAndroidBridge() {
    try { return (isNativePlatform() && window.Capacitor?.Plugins?.AndroidBridge) || null; } catch (_) { return null; }
}

// ============================================================
// WebSerial API (USB OBD-II ELM327 / STN1110 / OBDLink SX/EX)
// ============================================================
let serialPort = null;
let serialReader = null;
let serialWriter = null;
let serialRxBuffer = '';
let serialWaitResolve = null;

function supportsWebSerial() {
    return !!(typeof navigator !== 'undefined' && navigator.serial && navigator.serial.requestPort);
}

async function connectWebSerial(baudRate = null, protocolOverride = null) {
    checkHardwarePolicyAllowed();
    if (!supportsWebSerial()) {
        throw new Error('WebSerial is supported on Chrome / Edge (Desktop & Android USB-OTG) over HTTPS or localhost.');
    }
    manualDisconnectFlag = false;
    stopReconnectTimer();
    resetStages();
    updateStage('wifi', 'connecting', 'USB WebSerial...');

    const chosenBaud = parseInt(baudRate || localStorage.getItem(OBD_CONFIG.SERIAL_BAUD_KEY) || '38400', 10) || 38400;
    logToSystem(`🔌 Requesting USB OBD-II Serial Port (${chosenBaud} baud)...`);

    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: chosenBaud, dataBits: 8, stopBits: 1, parity: 'none' });

    serialPort = port;
    serialWriter = port.writable.getWriter();
    serialReader = port.readable.getReader();
    serialRxBuffer = '';

    // Background async reader loop
    (async () => {
        const decoder = new TextDecoder('ascii');
        try {
            while (serialPort && serialReader) {
                const { value, done } = await serialReader.read();
                if (done) break;
                if (value) {
                    serialRxBuffer += decoder.decode(value, { stream: true });
                    if (serialRxBuffer.includes('>') && serialWaitResolve) {
                        const r = serialWaitResolve;
                        serialWaitResolve = null;
                        const out = serialRxBuffer;
                        serialRxBuffer = '';
                        r(out);
                    }
                }
            }
        } catch (err) {
            logToSystem(`⚠️ WebSerial read ended: ${err.message}`);
        } finally {
            if (activeTransport === Transports.WEBSERIAL && isConnected && !manualDisconnectFlag) {
                handleUnexpectedDrop('USB Serial disconnected');
            }
        }
    })();

    localStorage.setItem(OBD_CONFIG.SERIAL_BAUD_KEY, String(chosenBaud));
    activeTransport = Transports.WEBSERIAL;
    isConnected = true;
    lastConnectParams = { mode: 'webserial', baudRate: chosenBaud, protocolOverride };
    updateStage('wifi', 'ok', `USB ${chosenBaud} bps`);

    await postConnectInit(`WebSerial (${chosenBaud} baud)`, protocolOverride);
    return true;
}

async function sendWebSerial(command, timeoutMs = 5000) {
    if (!serialWriter) return null;
    serialRxBuffer = '';
    serialWaitResolve = null;
    const payload = new TextEncoder().encode(command + '\r');
    await serialWriter.write(payload);

    const raw = await new Promise((resolve) => {
        serialWaitResolve = resolve;
        setTimeout(() => {
            if (serialWaitResolve === resolve) {
                serialWaitResolve = null;
                const partial = serialRxBuffer;
                serialRxBuffer = '';
                resolve(partial || 'NO DATA');
            }
        }, timeoutMs);
    });
    return raw.replace(/>/g, '').trim();
}

async function closeWebSerial() {
    try { if (serialReader) { await serialReader.cancel(); serialReader.releaseLock(); } } catch (_) {}
    try { if (serialWriter) { serialWriter.releaseLock(); } } catch (_) {}
    try { if (serialPort) { await serialPort.close(); } } catch (_) {}
    serialReader = null;
    serialWriter = null;
    serialPort = null;
}

// ============================================================
// WebSocket & HTTP REST TCP Bridge Client
// ============================================================
let wsClient = null;
let wsReqSeq = 1;
const wsPending = new Map();

function getBridgeWsUrl() {
    if (typeof location === 'undefined' || !location.host || location.protocol === 'file:') {
        return 'ws://localhost:8080/ws/obd';
    }
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws/obd`;
}

function getBridgeApiBase() {
    if (typeof location === 'undefined' || !location.host || location.protocol === 'file:') {
        return 'http://localhost:8080/api/obd';
    }
    return `${location.origin}/api/obd`;
}

function ensureWebSocketBridge(timeoutMs = 2000) {
    if (wsClient && wsClient.readyState === WebSocket.OPEN) return Promise.resolve(wsClient);

    return new Promise((resolve, reject) => {
        let settled = false;
        let ws;
        try { ws = new WebSocket(getBridgeWsUrl()); }
        catch (err) { return reject(err); }

        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                try { ws.close(); } catch (_) {}
                reject(new Error('WebSocket bridge timeout'));
            }
        }, timeoutMs);

        ws.onopen = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            wsClient = ws;
            resolve(ws);
        };

        ws.onmessage = (evt) => {
            try {
                const msg = JSON.parse(evt.data);
                if (msg.event === 'disconnected') {
                    handleUnexpectedDrop('TCP socket closed');
                    return;
                }
                if (msg.id && wsPending.has(msg.id)) {
                    const p = wsPending.get(msg.id);
                    wsPending.delete(msg.id);
                    clearTimeout(p.timer);
                    if (msg.ok) p.resolve(msg.data);
                    else p.reject(new Error(msg.error || 'Bridge error'));
                }
            } catch (_) {}
        };

        ws.onerror = () => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(new Error('WebSocket bridge unavailable'));
            }
        };

        ws.onclose = () => {
            if (wsClient === ws) wsClient = null;
            for (const [, p] of wsPending.entries()) {
                clearTimeout(p.timer);
                p.reject(new Error('WebSocket closed'));
            }
            wsPending.clear();
            if (activeTransport === Transports.WS_BRIDGE && isConnected && !manualDisconnectFlag) {
                handleUnexpectedDrop('WebSocket bridge closed');
            }
        };
    });
}

async function callBridgeAction(action, payload = {}, timeoutMs = 7000) {
    try {
        const ws = await ensureWebSocketBridge(1600);
        return await new Promise((resolve, reject) => {
            const id = wsReqSeq++;
            const timer = setTimeout(() => {
                if (wsPending.has(id)) {
                    wsPending.delete(id);
                    reject(new Error(`Bridge timeout (${action})`));
                }
            }, timeoutMs + 1500);
            wsPending.set(id, { resolve, reject, timer });
            ws.send(JSON.stringify({ id, action, ...payload }));
        });
    } catch (_) {
        const base = getBridgeApiBase();
        const endpointMap = {
            status: '/status', connect: '/connect', disconnect: '/disconnect',
            send: '/send', autoConnect: '/auto-connect'
        };
        const path = endpointMap[action];
        if (!path) throw new Error(`Unsupported action: ${action}`);
        const method = action === 'status' ? 'GET' : 'POST';
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs + 1500) : null;
        try {
            const resp = await fetch(base + path, {
                method,
                headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
                body: method === 'POST' ? JSON.stringify(payload) : undefined,
                signal: ctrl ? ctrl.signal : undefined
            });
            if (timer) clearTimeout(timer);
            const data = await resp.json();
            if (!resp.ok || data.ok === false) throw new Error(data.error || `HTTP ${resp.status}`);
            return data;
        } catch (err) {
            if (timer) clearTimeout(timer);
            throw err;
        }
    }
}

async function checkBridgeEnvironment() {
    try {
        const st = await callBridgeAction('status', {}, 1500);
        return {
            reachable: true,
            bridgeAvailable: !!(st && st.bridgeAvailable),
            cloudHosted: !!(st && st.cloudHosted),
            ...st
        };
    } catch (_) {
        return { reachable: false, bridgeAvailable: false, cloudHosted: false };
    }
}

// ============================================================
// Web Bluetooth (BLE 4.0+)
// ============================================================
const BLE_PROFILES = [
    { service: '0000fff0-0000-1000-8000-00805f9b34fb', writes: ['0000fff2-0000-1000-8000-00805f9b34fb', '0000fff3-0000-1000-8000-00805f9b34fb'], notifies: ['0000fff1-0000-1000-8000-00805f9b34fb'] },
    { service: '0000ffe0-0000-1000-8000-00805f9b34fb', writes: ['0000ffe1-0000-1000-8000-00805f9b34fb'], notifies: ['0000ffe1-0000-1000-8000-00805f9b34fb'] },
    { service: 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', writes: ['bef8d6c9-9c21-4c9e-b632-bd58c1009f9f'], notifies: ['bef8d6c9-9c21-4c9e-b632-bd58c1009f9f'] },
    { service: '6e400001-b5a3-f393-e0a9-e50e24dcca9e', writes: ['6e400002-b5a3-f393-e0a9-e50e24dcca9e'], notifies: ['6e400003-b5a3-f393-e0a9-e50e24dcca9e'] }
];

let webBluetoothDevice = null;
let webBluetoothChar = null;
let webBtBuffer = '';
let webBtResolve = null;

function supportsWebBluetooth() {
    return !!(typeof navigator !== 'undefined' && navigator.bluetooth && navigator.bluetooth.requestDevice);
}

async function connectWebBluetooth() {
    if (!supportsWebBluetooth()) {
        throw new Error('Web Bluetooth requires Chrome, Edge, or Bluefy Browser (on iPhone) over HTTPS or localhost.');
    }
    updateStage('wifi', 'connecting', 'BLE Scan');
    const allServiceIds = BLE_PROFILES.map(p => p.service);
    let device = null;
    try {
        device = await navigator.bluetooth.requestDevice({
            filters: allServiceIds.map(s => ({ services: [s] })),
            optionalServices: allServiceIds
        });
    } catch (filterErr) {
        if (filterErr && filterErr.name === 'NotFoundError') {
            device = await navigator.bluetooth.requestDevice({
                acceptAllDevices: true,
                optionalServices: allServiceIds
            });
        } else {
            throw filterErr;
        }
    }

    webBluetoothDevice = device;
    device.addEventListener('gattserverdisconnected', () => handleUnexpectedDrop('BLE disconnected'));

    const server = await device.gatt.connect();
    let writeChar = null;
    let notifyChar = null;
    for (const prof of BLE_PROFILES) {
        try {
            const service = await server.getPrimaryService(prof.service);
            for (const wId of prof.writes) { try { writeChar = await service.getCharacteristic(wId); break; } catch (_) {} }
            for (const nId of prof.notifies) { try { notifyChar = await service.getCharacteristic(nId); break; } catch (_) {} }
            if (writeChar && notifyChar) break;
        } catch (_) {}
    }
    if (!writeChar || !notifyChar) throw new Error('No supported ELM327 BLE GATT characteristic found.');

    webBluetoothChar = writeChar;
    await notifyChar.startNotifications();
    notifyChar.addEventListener('characteristicvaluechanged', (event) => {
        const value = event.target.value;
        let text = '';
        for (let i = 0; i < value.byteLength; i++) text += String.fromCharCode(value.getUint8(i));
        webBtBuffer += text;
        if (webBtBuffer.includes('>') && webBtResolve) {
            const resolve = webBtResolve;
            webBtResolve = null;
            const full = webBtBuffer;
            webBtBuffer = '';
            resolve(full);
        }
    });

    activeTransport = Transports.BLE;
    isConnected = true;
    updateStage('wifi', 'ok', device.name || 'BLE GATT');
    return true;
}

async function sendWebBluetooth(command, timeoutMs = 5000) {
    if (!webBluetoothChar) return null;
    webBtBuffer = '';
    webBtResolve = null;
    const data = new TextEncoder().encode(command + '\r');
    if (webBluetoothChar.properties?.writeWithoutResponse && webBluetoothChar.writeValueWithoutResponse) {
        await webBluetoothChar.writeValueWithoutResponse(data);
    } else if (webBluetoothChar.writeValueWithResponse) {
        await webBluetoothChar.writeValueWithResponse(data);
    } else {
        await webBluetoothChar.writeValue(data);
    }

    const response = await new Promise((resolve) => {
        webBtResolve = resolve;
        setTimeout(() => {
            if (webBtResolve === resolve) {
                webBtResolve = null;
                const partial = webBtBuffer;
                webBtBuffer = '';
                resolve(partial || 'NO DATA');
            }
        }, timeoutMs);
    });
    return response.replace(/>/g, '').trim();
}

// ============================================================
// Diagnostics & Helpers
// ============================================================
async function getWifiStatus() {
    const plugin = getWifiPlugin();
    if (plugin && plugin.getWifiStatus) {
        try {
            const status = await plugin.getWifiStatus();
            return { supported: true, mode: 'native', ...status };
        } catch (e) {
            return { supported: true, mode: 'native', error: e.message, wifiConnected: false, hasIpv4: false };
        }
    }

    const env = await checkBridgeEnvironment();
    if (env.reachable) {
        return {
            supported: !env.cloudHosted,
            mode: env.cloudHosted ? 'cloud-railway' : 'tcp-bridge',
            ...env
        };
    }

    return {
        supported: false,
        mode: 'browser',
        wifiEnabled: typeof navigator !== 'undefined' ? navigator.onLine : true,
        wifiConnected: false,
        hasIpv4: false,
        phoneIp: '',
        gateway: '',
        vpnActive: false
    };
}

async function openWifiSettings() {
    const plugin = getWifiPlugin();
    if (plugin && plugin.openWifiSettings) {
        try { await plugin.openWifiSettings(); return true; } catch (_) {}
    }
    return false;
}

async function connectWifiDirect(ssid, password = '') {
    const plugin = getWifiPlugin();
    if (!plugin || !plugin.connectWifiDirect) {
        throw new Error('Direct SSID WiFi binding requires Android 10+ native app.');
    }
    return await plugin.connectWifiDirect({ ssid, password });
}

function cleanELMResponse(raw, sentCmd = '') {
    if (raw === null || raw === undefined) return '';
    let text = String(raw).replace(/\0/g, '').replace(/>/g, '').replace(/\r/g, '\n').trim();
    if (!text) return '';
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const upperCmd = String(sentCmd || '').replace(/\s+/g, '').toUpperCase();
    const filtered = lines.filter(line => {
        const compact = line.replace(/\s+/g, '').toUpperCase();
        if (upperCmd && compact === upperCmd) return false;
        if (compact === 'SEARCHING...' || compact === 'SEARCHING' || compact === 'BUSINIT:OK') return false;
        return true;
    });
    return (filtered.length > 0 ? filtered : lines).join('\n').trim();
}

function getSelectedProtocolAT(overrideProto = null) {
    const raw = overrideProto || localStorage.getItem(OBD_CONFIG.PROTOCOL_KEY) || 'auto';
    return PROTOCOL_AT_MAP[raw] || 'ATSP0';
}

function updateVoltageDisplay(rawResponse) {
    if (!rawResponse) return null;
    const match = String(rawResponse).match(/(\d+(?:\.\d+)?)\s*V?/i);
    if (!match) return null;
    const volts = parseFloat(match[1]);
    if (isNaN(volts) || volts < 5 || volts > 35) return null;
    lastBatteryVoltage = volts;
    if (typeof window !== 'undefined' && typeof window.updateBatteryVoltageUI === 'function') {
        window.updateBatteryVoltageUI(volts);
    }
    return volts;
}

// ============================================================
// Public Connect Methods
// ============================================================
async function connectOBD(manualIp = null, manualPort = null, protocolOverride = null) {
    checkHardwarePolicyAllowed();
    manualDisconnectFlag = false;
    stopReconnectTimer();
    resetStages();
    updateStage('wifi', 'connecting', 'Checking Link...');

    const nativePlugin = getWifiPlugin();
    const useNative = !!nativePlugin;
    const bridgeEnv = !useNative ? await checkBridgeEnvironment() : { bridgeAvailable: false, cloudHosted: false };

    // When hosted on Railway Cloud, server TCP cannot reach a user's private 192.168.0.10 car WiFi directly
    if (!useNative && bridgeEnv.cloudHosted) {
        updateStage('wifi', 'warn', 'Cloud Mode');
        throw new Error('CLOUD_HOSTED_USE_BLE_SERIAL_OR_SIM');
    }

    if (!useNative && !bridgeEnv.bridgeAvailable) {
        updateStage('wifi', 'error', 'No Local Bridge');
        throw new Error('NO_LOCAL_TCP_BRIDGE');
    }

    try {
        const wifiStatus = await getWifiStatus();
        let host = manualIp ? String(manualIp).trim() : null;
        let port = manualPort ? parseInt(manualPort, 10) : null;

        if (!host) {
            const preferredHost = localStorage.getItem(OBD_CONFIG.LAST_HOST_KEY) || wifiStatus.gateway || OBD_CONFIG.DEFAULT_IP;
            const preferredPort = parseInt(localStorage.getItem(OBD_CONFIG.LAST_PORT_KEY) || OBD_CONFIG.DEFAULT_PORT, 10);

            const scanResult = useNative
                ? await nativePlugin.autoConnect({ preferredHost, preferredPort })
                : await callBridgeAction('autoConnect', { preferredHost, preferredPort }, 6500);

            if (scanResult && scanResult.found) {
                host = scanResult.host;
                port = scanResult.port;
            } else {
                host = preferredHost || OBD_CONFIG.DEFAULT_IP;
                port = preferredPort || OBD_CONFIG.DEFAULT_PORT;
            }
        } else {
            port = port || OBD_CONFIG.DEFAULT_PORT;
        }

        updateStage('wifi', 'ok', `${wifiStatus.phoneIp || 'LAN'} → ${host}`);
        updateStage('obd', 'connecting', `${host}:${port}`);

        const result = useNative
            ? await nativePlugin.connect({ host, port, timeoutMs: 6000 })
            : await callBridgeAction('connect', { host, port, timeoutMs: 6000 }, 7500);

        if (result && result.connected) {
            localStorage.setItem(OBD_CONFIG.LAST_HOST_KEY, host);
            localStorage.setItem(OBD_CONFIG.LAST_PORT_KEY, String(port));
            saveEndpoint(host, port);
            activeTransport = useNative ? Transports.WIFI : Transports.WS_BRIDGE;
            lastConnectParams = { mode: 'wifi', host, port, protocolOverride };
            reconnectAttempts = 0;

            await postConnectInit(`${host}:${port}`, protocolOverride);
            return true;
        }
        throw new Error(`Connection refused by ${host}:${port}`);
    } catch (e) {
        if (connectionStages.wifi.status === 'connecting') updateStage('wifi', 'error', 'Failed');
        else if (connectionStages.obd.status === 'connecting') updateStage('obd', 'error', 'Unreachable');
        await setDisconnected(true);
        throw e;
    }
}

async function connectOBDBluetooth(address = null, protocolOverride = null) {
    checkHardwarePolicyAllowed();
    manualDisconnectFlag = false;
    stopReconnectTimer();
    resetStages();
    updateStage('wifi', 'connecting', 'Bluetooth...');

    const plugin = getBtPlugin();
    if (plugin) {
        const perms = await plugin.checkPermissions();
        if ((perms.scan && perms.scan !== 'granted') || (perms.connect && perms.connect !== 'granted')) {
            await plugin.requestPermissions();
        }
        if (!address && isNativePlatform()) {
            if (Capacitor.getPlatform() === 'ios') {
                const scan = await plugin.scanForDevices();
                address = scan?.devices?.[0]?.address;
            } else {
                const listed = await plugin.listPairedDevices();
                const devices = listed?.devices || [];
                address = (devices.find(d => d.isOBD) || devices[0])?.address;
            }
            if (!address) throw new Error('No paired/nearby Bluetooth OBD-II device found.');
        }
        const result = await plugin.connect({ address });
        if (result && result.connected) {
            activeTransport = Transports.BLUETOOTH;
            lastConnectParams = { mode: 'bluetooth', address, protocolOverride };
            reconnectAttempts = 0;
            updateStage('wifi', 'ok', result.name || 'Bluetooth');
            await postConnectInit(`Bluetooth ${result.name || address}`, protocolOverride);
            return true;
        }
        throw new Error('Bluetooth connection failed.');
    }

    if (supportsWebBluetooth()) {
        await connectWebBluetooth();
        lastConnectParams = { mode: 'ble', protocolOverride };
        reconnectAttempts = 0;
        await postConnectInit('Web Bluetooth (BLE)', protocolOverride);
        return true;
    }

    throw new Error('Web Bluetooth is not supported in this browser (use Chrome, Edge, or Bluefy on iPhone).');
}

async function connectVirtualOBD(scenarioId = 'misfire_lean', preserveCustomCar = true) {
    manualDisconnectFlag = false;
    stopReconnectTimer();
    if (isConnected && activeTransport !== Transports.VIRTUAL) {
        await disconnectOBD();
    }
    resetStages();

    if (window.VirtualCarSimulator) {
        window.VirtualCarSimulator.setScenario(scenarioId, preserveCustomCar);
    }

    activeTransport = Transports.VIRTUAL;
    isConnected = true;
    lastConnectParams = { mode: 'virtual', scenarioId };

    updateStage('wifi', 'ok', 'Cloud Smart Sim');
    await postConnectInit(`Smart Sim (${scenarioId})`, 'auto');
    return true;
}

async function postConnectInit(label, protocolOverride = null) {
    isConnected = true;
    consecutiveErrors = 0;
    adapterInfo = '';
    activeProtocolName = '';
    supportedPids0100 = '';
    headersEnabled = true;

    updateStage('obd', 'connecting', 'ATZ Init...');
    logToSystem(`✅ Transport ready (${label}). Initializing ELM327...`);
    if (typeof window !== 'undefined' && typeof window.updateConnectionStatus === 'function') {
        window.updateConnectionStatus(true);
    }

    const bridge = getAndroidBridge();
    if (bridge && bridge.startOBDService) {
        try { await bridge.startOBDService(); } catch (_) {}
    }

    const protoCmd = getSelectedProtocolAT(protocolOverride);
    const initSeq = ['ATZ', 'ATE0', 'ATL0', 'ATS0', 'ATH1', protoCmd];

    for (const cmd of initSeq) {
        const resp = await sendCommand(cmd, cmd === 'ATZ' ? 6000 : 3500);
        if (cmd === 'ATZ') {
            if (resp) adapterInfo = resp.split('\n')[0].trim();
            if (activeTransport !== Transports.VIRTUAL) await new Promise(r => setTimeout(r, 380));
        } else if (activeTransport !== Transports.VIRTUAL) {
            await new Promise(r => setTimeout(r, 80));
        }
    }

    const id = await sendCommand('ATI', 3000);
    if (id) adapterInfo = id.split('\n')[0].trim();
    updateStage('obd', 'ok', adapterInfo || 'ELM327 Ready');

    const rv = await sendCommand('AT RV', 3000);
    updateVoltageDisplay(rv);

    updateStage('ecu', 'connecting', '0100 Handshake...');
    const pid0100 = await sendCommand('0100', 8000);
    const dp = await sendCommand('ATDP', 3000);
    if (dp) activeProtocolName = dp.split('\n')[0].trim();

    const ecuOk = pid0100 && !(window.PIDParser && PIDParser.isErrorResponse(pid0100));
    if (ecuOk) {
        supportedPids0100 = pid0100;
        updateStage('ecu', 'ok', activeProtocolName || 'CAN 11/500');
    } else {
        updateStage('ecu', 'warn', 'Check Ignition ON');
    }

    startKeepAlive();
    return true;
}

function isAutoReconnectEnabled() {
    const val = localStorage.getItem(OBD_CONFIG.AUTO_RECONNECT_KEY);
    return val === null ? true : val === 'true';
}
function setAutoReconnectEnabled(enabled) {
    localStorage.setItem(OBD_CONFIG.AUTO_RECONNECT_KEY, enabled ? 'true' : 'false');
}
function stopReconnectTimer() {
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
}

async function handleUnexpectedDrop(reason = '') {
    const wasConnected = isConnected;
    const savedParams = lastConnectParams;
    await setDisconnected(true);

    if (!wasConnected || manualDisconnectFlag || !savedParams ||
        savedParams.mode === 'virtual' || savedParams.mode === 'ble' || savedParams.mode === 'webserial') {
        return;
    }
    if (!isAutoReconnectEnabled() || reconnectAttempts >= 4) {
        updateStage('wifi', 'error', 'Disconnected');
        return;
    }

    reconnectAttempts++;
    const delayMs = Math.min(10000, 1800 * reconnectAttempts);
    updateStage('obd', 'connecting', `Reconnect ${reconnectAttempts}/4...`);
    stopReconnectTimer();
    reconnectTimer = setTimeout(async () => {
        if (manualDisconnectFlag || isConnected) return;
        try {
            if (savedParams.mode === 'wifi') await connectOBD(savedParams.host, savedParams.port, savedParams.protocolOverride);
            else if (savedParams.mode === 'bluetooth') await connectOBDBluetooth(savedParams.address, savedParams.protocolOverride);
        } catch (err) {
            handleUnexpectedDrop(err.message);
        }
    }, delayMs);
}

async function setDisconnected(preserveStagesOnErr = false) {
    const wasConnected = isConnected;
    isConnected = false;
    activeTransport = null;
    stopKeepAlive();

    const bridge = getAndroidBridge();
    if (bridge && bridge.stopOBDService) { try { await bridge.stopOBDService(); } catch (_) {} }
    if (!preserveStagesOnErr) resetStages();
    if (wasConnected && typeof window !== 'undefined' && typeof window.updateConnectionStatus === 'function') {
        window.updateConnectionStatus(false);
    }
}

async function disconnectOBD() {
    manualDisconnectFlag = true;
    stopReconnectTimer();
    stopKeepAlive();

    if (activeTransport === Transports.WIFI) {
        const plugin = getWifiPlugin();
        if (plugin) { try { await plugin.disconnect(); } catch (_) {} }
    } else if (activeTransport === Transports.WS_BRIDGE) {
        try { await callBridgeAction('disconnect', {}, 2500); } catch (_) {}
    } else if (activeTransport === Transports.WEBSERIAL) {
        await closeWebSerial();
    } else if (activeTransport === Transports.BLUETOOTH || activeTransport === Transports.BLE) {
        const plugin = getBtPlugin();
        if (plugin) { try { await plugin.disconnect(); } catch (_) {} }
        if (webBluetoothDevice?.gatt?.connected) { try { webBluetoothDevice.gatt.disconnect(); } catch (_) {} }
        webBluetoothDevice = null;
        webBluetoothChar = null;
    }

    await setDisconnected(false);
    logToSystem('🔌 Disconnected');
}

function sendCommand(cmd, timeoutMs = 5000) {
    if (!isConnected) return Promise.resolve(null);

    const run = async () => {
        if (!isConnected) return null;
        const t0 = Date.now();
        try {
            lastCommandAt = t0;
            let raw = null;

            if (activeTransport === Transports.VIRTUAL) {
                raw = window.VirtualCarSimulator ? window.VirtualCarSimulator.handleCommand(cmd) : 'NO DATA';
                lastLatencyMs = Math.max(2, Date.now() - t0);
            } else if (activeTransport === Transports.WIFI) {
                const plugin = getWifiPlugin();
                if (!plugin) return null;
                const result = await plugin.send({ command: cmd, timeout: timeoutMs });
                if (result?.latencyMs !== undefined) lastLatencyMs = result.latencyMs;
                raw = result?.response ?? '';
            } else if (activeTransport === Transports.WS_BRIDGE) {
                const result = await callBridgeAction('send', { command: cmd, timeout: timeoutMs }, timeoutMs + 1500);
                if (result?.latencyMs !== undefined) lastLatencyMs = result.latencyMs;
                raw = result?.response ?? '';
            } else if (activeTransport === Transports.WEBSERIAL) {
                raw = await sendWebSerial(cmd, timeoutMs);
                lastLatencyMs = Date.now() - t0;
            } else if (activeTransport === Transports.BLUETOOTH || activeTransport === Transports.BLE) {
                const plugin = getBtPlugin();
                if (plugin) {
                    const result = await plugin.send({ command: cmd, timeout: timeoutMs });
                    if (result?.latencyMs !== undefined) lastLatencyMs = result.latencyMs;
                    raw = result?.response ?? '';
                } else if (webBluetoothChar) {
                    raw = await sendWebBluetooth(cmd, timeoutMs);
                    lastLatencyMs = Date.now() - t0;
                }
            }

            consecutiveErrors = 0;
            const cleaned = cleanELMResponse(raw, cmd);
            const compactCmd = String(cmd || '').toUpperCase().replace(/\s+/g, '');
            if (compactCmd === 'ATRV') updateVoltageDisplay(cleaned);
            else if (compactCmd === 'ATH0') headersEnabled = false;
            else if (compactCmd === 'ATH1') headersEnabled = true;
            return cleaned;
        } catch (e) {
            consecutiveErrors++;
            logToSystem(`❌ Send Error (${cmd}): ${e.message}`);
            const msg = String(e.message || '').toLowerCase();
            if (msg.includes('not connected') || msg.includes('closed') || consecutiveErrors >= 3) {
                handleUnexpectedDrop(e.message);
            }
            return null;
        }
    };

    const next = commandQueue.then(run, run);
    commandQueue = next.catch(() => null);
    return next;
}

async function setHeaders(enabled) {
    headersEnabled = !!enabled;
    return await sendCommand(enabled ? 'ATH1' : 'ATH0', 3000);
}

async function setProtocol(protoKey) {
    localStorage.setItem(OBD_CONFIG.PROTOCOL_KEY, protoKey);
    const at = getSelectedProtocolAT(protoKey);
    if (isConnected) {
        const res = await sendCommand(at, 4000);
        const dp = await sendCommand('ATDP', 3000);
        if (dp) {
            activeProtocolName = dp.split('\n')[0].trim();
            updateStage('ecu', 'ok', activeProtocolName);
        }
        return res;
    }
    return 'SAVED';
}

function startKeepAlive() {
    stopKeepAlive();
    keepAliveTimer = setInterval(async () => {
        if (!isConnected) return;
        if (Date.now() - lastCommandAt < 4500) return;
        await sendCommand('AT RV', 3000);
    }, OBD_CONFIG.KEEP_ALIVE_INTERVAL);
}
function stopKeepAlive() {
    if (keepAliveTimer) { clearInterval(keepAliveTimer); keepAliveTimer = null; }
}

function logToSystem(msg) {
    if (typeof document !== 'undefined') {
        const log = document.getElementById('status-log');
        if (log) {
            const line = document.createElement('div');
            line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
            line.style.borderBottom = '1px solid rgba(255,255,255,0.08)';
            line.style.padding = '2px 0';
            log.prepend(line);
            while (log.children.length > 80) log.removeChild(log.lastChild);
        }
    }
    console.log(`[OBD BRIDGE] ${msg}`);
}

function getDiagnostics() {
    return {
        connected: isConnected,
        transport: activeTransport,
        adapterInfo,
        activeProtocol: activeProtocolName,
        supportedPids0100,
        headersEnabled,
        batteryVoltage: lastBatteryVoltage,
        latencyMs: lastLatencyMs,
        stages: { ...connectionStages }
    };
}

if (typeof window !== 'undefined') {
    window.connectOBD = connectOBD;
    window.connectOBDBluetooth = connectOBDBluetooth;
    window.connectWebSerialOBD = connectWebSerial;
    window.connectVirtualOBD = connectVirtualOBD;
    window.disconnectOBD = disconnectOBD;
    window.sendCommand = sendCommand;
    window.logToSystem = logToSystem;
    window.isOBDConnected = function () { return isConnected; };
    window.getOBDTransport = function () { return activeTransport; };

    window.OBDBridge = {
        connect: connectOBD,
        connectBluetooth: connectOBDBluetooth,
        connectWebSerial: connectWebSerial,
        connectVirtual: connectVirtualOBD,
        disconnect: disconnectOBD,
        sendCommand: sendCommand,
        sendRawCommand: sendCommand,
        sendToECU: sendToECU,
        sendToModule: sendToModule,
        getEcuAddress: getEcuAddress,
        OEM_ECU_ADDRESSES: OEM_ECU_ADDRESSES,
        enterExtendedSession: enterExtendedSession,
        unlockSecurityAccess: unlockSecurityAccess,
        checkHardwarePolicyAllowed: checkHardwarePolicyAllowed,
        setHeaders: setHeaders,
        setProtocol: setProtocol,
        getWifiStatus: getWifiStatus,
        openWifiSettings: openWifiSettings,
        connectWifiDirect: connectWifiDirect,
        supportsWebBluetooth: supportsWebBluetooth,
        supportsWebSerial: supportsWebSerial,
        checkBridgeEnvironment: checkBridgeEnvironment,
        getSavedEndpoints: getSavedEndpoints,
        saveEndpoint: saveEndpoint,
        removeEndpoint: removeEndpoint,
        isAutoReconnectEnabled: isAutoReconnectEnabled,
        setAutoReconnectEnabled: setAutoReconnectEnabled,
        getDiagnostics: getDiagnostics,
        getStages: function () { return { ...connectionStages }; },
        isConnected: function () { return isConnected; },
        isVirtual: function () { return activeTransport === Transports.VIRTUAL; },
        getTransport: function () { return activeTransport; },
        getLastVoltage: function () { return lastBatteryVoltage; },
        getAdapterInfo: function () { return adapterInfo; },
        getActiveProtocol: function () { return activeProtocolName; }
    };
}
})();
