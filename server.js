/**
 * ==========================================================================
 * WahidProDG 2026+ | Full-Stack Cloud & Local Express + WebSocket Server
 * Ready for Railway Cloud Hosting & Local LAN / VCI Diagnostic Deployment
 * ==========================================================================
 */

const express = require('express');
const compression = require('compression');
const cors = require('cors');
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const net = require('net');
const crypto = require('crypto');
const { exec } = require('child_process');
const { registerLiveUpdatesRoutes } = require('./live_updates_engine');
const { registerV6CloudServices } = require('./v6_cloud_services');

const PORT = parseInt(process.env.PORT || '8080', 10);
const IS_CLOUD = !!(
    process.env.RAILWAY_ENVIRONMENT ||
    process.env.RAILWAY_PROJECT_ID ||
    process.env.RAILWAY_STATIC_URL ||
    process.env.RENDER ||
    process.env.FLY_APP_NAME
);
const WWW_DIR = path.join(__dirname, 'www');
const DTC_DB_PATH = path.join(WWW_DIR, 'data', 'dtc_database.json');

// Load DTC Database into server memory for fast API queries
let dtcDatabase = { meta: { totalCodes: 0 }, codes: {} };
try {
    if (fs.existsSync(DTC_DB_PATH)) {
        dtcDatabase = JSON.parse(fs.readFileSync(DTC_DB_PATH, 'utf8'));
    }
} catch (err) {
    console.warn('[Server] Warning loading dtc_database.json:', err.message);
}

// Optional lazy loaders for shared isomorphic modules
function getPidParser() {
    try { return require(path.join(WWW_DIR, 'js', 'pid_parser.js')); } catch (_) { return null; }
}
function getVinDecoder() {
    try { return require(path.join(WWW_DIR, 'js', 'vin_decoder.js')); } catch (_) { return null; }
}
function getGlobalVehicles() {
    try { return require(path.join(WWW_DIR, 'js', 'global_vehicles_db.js')); } catch (_) { return null; }
}

// In-memory recent reports ring-buffer (for cloud session sharing)
const cloudReports = [];

// ============================================================
// Managed ELM327 / STN1110 TCP Socket Session (for Local/LAN WiFi VCI)
// ============================================================
const COMMON_HOSTS = ['192.168.0.10', '127.0.0.1', '192.168.4.1', '192.168.0.74', '192.168.1.10', '10.10.100.254'];
const COMMON_PORTS = [35000, 23, 8888, 8899, 2000];

class ElmTcpSession {
    constructor() {
        this.socket = null;
        this.connected = false;
        this.host = '';
        this.port = 0;
        this.rxBuffer = '';
        this.pendingRead = null;
        this.queue = Promise.resolve();
        this.onDisconnect = null;
    }

    connect(host = '192.168.0.10', port = 35000, timeoutMs = 6000) {
        const cleanHost = String(host || '192.168.0.10').trim();
        const cleanPort = parseInt(port, 10) || 35000;
        const limitMs = Math.max(1200, Math.min(parseInt(timeoutMs, 10) || 6000, 15000));

        this.disconnect(true);

        return new Promise((resolve, reject) => {
            const sock = new net.Socket();
            let settled = false;

            const timer = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    sock.destroy();
                    reject(new Error(`TCP timeout connecting to ${cleanHost}:${cleanPort}`));
                }
            }, limitMs);

            sock.setNoDelay(true);
            sock.setKeepAlive(true, 5000);

            sock.on('data', (chunk) => {
                this.rxBuffer += chunk.toString('ascii').replace(/\0/g, '');
                if (this.pendingRead) this.pendingRead.check();
            });

            sock.on('error', (err) => {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    try { sock.destroy(); } catch (_) {}
                    reject(new Error(`TCP error (${cleanHost}:${cleanPort}): ${err.message}`));
                } else {
                    this._handleSocketClosed(err.message);
                }
            });

            sock.on('close', () => {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    reject(new Error(`Connection closed by ${cleanHost}:${cleanPort}`));
                } else if (this.socket === sock) {
                    this._handleSocketClosed('Remote socket closed');
                }
            });

            sock.connect(cleanPort, cleanHost, () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                this.socket = sock;
                this.connected = true;
                this.host = cleanHost;
                this.port = cleanPort;
                this.rxBuffer = '';
                resolve({
                    connected: true,
                    host: cleanHost,
                    port: cleanPort,
                    wifiBound: true,
                    bridge: 'express-tcp'
                });
            });
        });
    }

    _handleSocketClosed(reason = '') {
        const wasConnected = this.connected;
        this.connected = false;
        this.socket = null;
        if (this.pendingRead) {
            const pr = this.pendingRead;
            this.pendingRead = null;
            pr.reject(new Error(reason || 'Connection closed'));
        }
        if (wasConnected && typeof this.onDisconnect === 'function') {
            this.onDisconnect(reason);
        }
    }

    disconnect(silent = false) {
        if (this.pendingRead) {
            const pr = this.pendingRead;
            this.pendingRead = null;
            pr.reject(new Error('Disconnected'));
        }
        const sock = this.socket;
        this.socket = null;
        const wasConnected = this.connected;
        this.connected = false;
        this.host = '';
        this.port = 0;
        this.rxBuffer = '';
        if (sock) {
            try { sock.removeAllListeners(); sock.destroy(); } catch (_) {}
        }
        if (!silent && wasConnected && typeof this.onDisconnect === 'function') {
            this.onDisconnect('Manual disconnect');
        }
    }

    send(command, timeoutMs = 5000) {
        const run = () => this._sendImmediate(command, timeoutMs);
        const next = this.queue.then(run, run);
        this.queue = next.catch(() => null);
        return next;
    }

    _sendImmediate(command, timeoutMs = 5000) {
        if (!this.connected || !this.socket || this.socket.destroyed) {
            return Promise.reject(new Error('Not connected'));
        }
        const cmd = String(command || '').trim();
        const baseTimeout = Math.max(1000, Math.min(parseInt(timeoutMs, 10) || 5000, 30000));
        const start = Date.now();
        this.rxBuffer = '';

        return new Promise((resolve, reject) => {
            let extended = false;
            let timer = null;

            const finish = (timedOut) => {
                if (timer) clearTimeout(timer);
                this.pendingRead = null;
                const raw = this.rxBuffer.replace(/>/g, '').trim();
                this.rxBuffer = '';
                resolve({ response: raw, timeout: timedOut, latencyMs: Date.now() - start });
            };

            const armTimer = (ms) => {
                if (timer) clearTimeout(timer);
                timer = setTimeout(() => finish(true), ms);
            };
            armTimer(baseTimeout);

            this.pendingRead = {
                check: () => {
                    if (!extended) {
                        const upper = this.rxBuffer.toUpperCase();
                        if (upper.includes('SEARCHING') || upper.includes('BUS INIT')) {
                            extended = true;
                            armTimer(Math.max(baseTimeout, 12000));
                        }
                    }
                    if (this.rxBuffer.includes('>')) finish(false);
                },
                reject: (err) => {
                    if (timer) clearTimeout(timer);
                    this.pendingRead = null;
                    reject(err);
                }
            };

            this.socket.write(cmd + '\r', 'ascii', (err) => {
                if (err) {
                    if (timer) clearTimeout(timer);
                    this.pendingRead = null;
                    this._handleSocketClosed(err.message);
                    reject(err);
                }
            });
        });
    }

    getStatus() {
        const ips = getLocalIPs();
        return {
            wifiEnabled: true,
            wifiConnected: !IS_CLOUD,
            hasIpv4: ips.length > 0,
            phoneIp: ips[0] || '127.0.0.1',
            gateway: guessGateway(ips[0] || ''),
            vpnActive: false,
            socketConnected: this.connected,
            host: this.host,
            port: this.port,
            bridgeAvailable: !IS_CLOUD,
            cloudHosted: IS_CLOUD
        };
    }
}

function probeSingleTarget(host, port, timeoutMs = 650) {
    return new Promise((resolve) => {
        const sock = new net.Socket();
        let done = false;
        let rx = '';

        const finish = (result) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            try { sock.destroy(); } catch (_) {}
            resolve(result);
        };
        const timer = setTimeout(() => finish(null), timeoutMs);

        sock.on('error', () => finish(null));
        sock.on('data', (chunk) => {
            rx += chunk.toString('ascii');
            const up = rx.toUpperCase();
            if (up.includes('ELM') || up.includes('STN') || up.includes('OBD') || up.includes('>')) {
                finish({ host, port, verifiedElm: true });
            }
        });
        sock.connect(port, host, () => {
            try { sock.write('ATI\r', 'ascii'); } catch (_) { finish({ host, port, verifiedElm: false }); }
            setTimeout(() => finish({ host, port, verifiedElm: rx.length > 0 }), 300);
        });
    });
}

async function autoDiscoverAdapter(preferredHost = '', preferredPort = 35000) {
    if (IS_CLOUD) {
        return { found: false, cloudHosted: true, phoneIp: '', gateway: '' };
    }
    const ips = getLocalIPs();
    const gw = guessGateway(ips[0] || '');
    const hosts = [];
    const addHost = (h) => {
        const c = String(h || '').trim();
        if (c && !hosts.includes(c)) hosts.push(c);
    };
    addHost(preferredHost);
    addHost('127.0.0.1');
    addHost(gw);
    COMMON_HOSTS.forEach(addHost);

    const ports = [];
    if (preferredPort > 0) ports.push(parseInt(preferredPort, 10));
    COMMON_PORTS.forEach(p => { if (!ports.includes(p)) ports.push(p); });

    for (const fastHost of [preferredHost, '127.0.0.1', '192.168.0.10'].filter(Boolean)) {
        const fastPort = preferredPort > 0 ? parseInt(preferredPort, 10) : 35000;
        const hit = await probeSingleTarget(fastHost, fastPort, 600);
        if (hit && hit.verifiedElm) {
            return { found: true, ...hit, phoneIp: ips[0] || '127.0.0.1', gateway: gw };
        }
    }

    const candidates = [];
    for (const h of hosts) {
        for (const p of ports) candidates.push(probeSingleTarget(h, p, 700));
    }
    const results = await Promise.all(candidates);
    const winner = results.find(r => r && r.verifiedElm) || results.find(Boolean);
    if (winner) return { found: true, ...winner, phoneIp: ips[0] || '127.0.0.1', gateway: gw };
    return { found: false, phoneIp: ips[0] || '127.0.0.1', gateway: gw };
}

const restSession = new ElmTcpSession();

// ============================================================
// Express Application & REST Endpoints
// ============================================================
const app = express();
app.disable('x-powered-by');
app.use(compression());
app.use(cors({
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: ['X-Wahid-Map-Build', 'Content-Disposition']
}));
app.options('*', cors());
app.use(express.json({ limit: '2mb' }));

// 1. Healthcheck Endpoint (Used by Railway & client connectivity probes)
app.get('/api/health', (req, res) => {
    res.json({
        ok: true,
        service: 'WahidProDG v10.2 Real-ECU Zero-Fake Cloud & VCI Platform',
        version: '2026.10.2',
        innovationsCount: 113,
        cloudHosted: IS_CLOUD,
        environment: process.env.RAILWAY_ENVIRONMENT || process.env.NODE_ENV || 'local',
        dtcCount: Object.keys(dtcDatabase.codes || {}).length,
        uptimeSec: Math.round(process.uptime())
    });
});

// 2. Global Vehicle Encyclopedia Endpoint (100+ Brands)
app.get('/api/vehicles', (req, res) => {
    const db = getGlobalVehicles();
    if (!db) return res.json({ ok: true, totalBrands: 0, brands: [] });
    const q = String(req.query.q || '').trim().toLowerCase();
    const list = q ? db.searchBrands(q) : db.BRANDS;
    res.json({ ok: true, totalBrands: db.BRANDS.length, count: list.length, brands: list });
});

// 3. VIN Decoder Endpoint (Uses rock-solid PSA/Global VDS VinDecoder)
app.post('/api/vin/decode', (req, res) => {
    const vin = String(req.body?.vin || req.query?.vin || '').trim().toUpperCase();
    const decoder = getVinDecoder() || getPidParser();
    if (!decoder || vin.length !== 17) {
        return res.status(400).json({ ok: false, error: 'Valid 17-character VIN required' });
    }
    const info = decoder.decodeVINInfo(vin);
    res.json({ ok: !!info, info });
});

// 4. DTC Lookup & Search Endpoints
app.get('/api/dtc/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().trim();
    const entry = dtcDatabase.codes?.[code];
    if (entry) return res.json({ ok: true, found: true, code, ...entry });
    res.json({ ok: true, found: false, code });
});

app.get('/api/dtc', (req, res) => {
    const q = String(req.query.q || '').trim();
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '30', 10)));
    const codesObj = dtcDatabase.codes || {};
    if (!q) {
        const sample = Object.entries(codesObj).slice(0, limit).map(([code, v]) => ({ code, ...v }));
        return res.json({ ok: true, total: Object.keys(codesObj).length, results: sample });
    }
    const qUp = q.toUpperCase();
    const qLow = q.toLowerCase();
    const results = [];
    if (codesObj[qUp]) results.push({ code: qUp, ...codesObj[qUp] });
    for (const [code, v] of Object.entries(codesObj)) {
        if (results.length >= limit) break;
        if (code === qUp) continue;
        if (code.includes(qUp) ||
            (v.ar && v.ar.toLowerCase().includes(qLow)) ||
            (v.en && v.en.toLowerCase().includes(qLow)) ||
            (v.pAr && v.pAr.toLowerCase().includes(qLow)) ||
            (v.pEn && v.pEn.toLowerCase().includes(qLow))) {
            results.push({ code, ...v });
        }
    }
    res.json({ ok: true, total: Object.keys(codesObj).length, results });
});

// 5. Cloud Diagnostic Reports Endpoints
app.get('/api/reports', (req, res) => {
    res.json({ ok: true, reports: cloudReports.slice(0, 25) });
});

app.post('/api/reports', (req, res) => {
    const record = {
        id: 'RPT-' + Date.now(),
        data: req.body || {},
        timestamp: new Date().toISOString()
    };
    cloudReports.unshift(record);
    if (cloudReports.length > 50) cloudReports.length = 50;
    res.json({ ok: true, id: record.id, record });
});

// 6. OBD-II TCP Bridge Endpoints
app.get('/api/obd/status', (req, res) => {
    res.json({ ok: true, ...restSession.getStatus() });
});

app.post('/api/obd/connect', async (req, res) => {
    try {
        const out = await restSession.connect(req.body?.host, req.body?.port, req.body?.timeoutMs);
        res.json({ ok: true, ...out });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

app.post('/api/obd/disconnect', (req, res) => {
    restSession.disconnect(true);
    res.json({ ok: true, connected: false });
});

app.post('/api/obd/send', async (req, res) => {
    try {
        const out = await restSession.send(req.body?.command, req.body?.timeout);
        res.json({ ok: true, ...out });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

app.post('/api/obd/auto-connect', async (req, res) => {
    try {
        const out = await autoDiscoverAdapter(req.body?.preferredHost, req.body?.preferredPort);
        res.json({ ok: true, ...out });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

// 6b. Live Global Updates & Auto-Sync Hub Endpoints (/api/updates/check, /feed, /download)
registerLiveUpdatesRoutes(app, dtcDatabase);

// 6b-v9. Automatic Post-Scan DTC Sync & Selectable Programming Recommendations
app.post('/api/updates/auto-sync-dtc', (req, res) => {
    try {
        const body = req.body || {};
        const brand = String(body.brand || 'Vehicle').trim();
        const model = String(body.model || '').trim();
        const year = String(body.year || '').trim();
        const rawList = Array.isArray(body.dtcs)
            ? body.dtcs
            : (Array.isArray(body.codes) ? body.codes : []);
        const dtcs = rawList.map(c => String(c || '').toUpperCase().trim()).filter(Boolean);
        const codesObj = dtcDatabase.codes || {};

        const matchedCodes = dtcs.map(code => {
            const e = codesObj[code];
            return {
                code,
                found: !!e,
                ar: e ? e.ar : `كود عطل نظام ${code}`,
                en: e ? e.en : `System Fault Code ${code}`,
                sev: e ? (e.sev || 'medium') : 'medium',
                partAr: e ? (e.pAr || '') : '',
                partEn: e ? (e.pEn || '') : '',
                price: e ? (e.pr || '$35 - $180') : '$35 - $180',
                zone: e ? (e.zone || 'engine') : 'engine'
            };
        });

        const recSet = new Set(['safe_clear', 'cloud_update']);
        dtcs.forEach(c => {
            if (/^(P0562|P0563|B1624|B162C|B1620)/.test(c)) recSet.add('bms_reg');
            if (/^(P07|P08|P17|U1109|U1209)/.test(c)) recSet.add('tcu_relearn');
            if (/^(P01|P06|P21)/.test(c)) recSet.add('throttle_adapt');
            if (/^(C11|C15|U1105)/.test(c)) recSet.add('sas_zero');
            if (/^(P20|P24|P143|P144|P145)/.test(c)) recSet.add('dpf_check');
            if (/^(B1422|B1004|B11D8)/.test(c)) recSet.add('comfort_win');
            if (/^(P15A|P052)/.test(c)) recSet.add('oil_reset');
        });

        const newPatches = [];
        if (/citro|peugeot|ds/i.test(brand)) {
            newPatches.push({ id: 'psa-bsi-safe', titleAr: 'تحديث توجيه PSA BSI2010 الآمن (752/652) ومنع وميض S+*', titleEn: 'PSA BSI2010 Safe CAN Routing (752/652) & AM6 S+* Guard' });
        }
        newPatches.push({ id: 'global-v10-db', titleAr: `مزامنة أحدث موسوعة أعطال عالمية (${Object.keys(codesObj).length} كود — 2026.10.0)`, titleEn: `Latest Global DTC Encyclopedia Sync (${Object.keys(codesObj).length} codes — 2026.10.0)` });

        res.json({
            ok: true,
            syncedAt: new Date().toISOString(),
            dbVersion: dtcDatabase.meta?.version || '2026.10.0',
            totalCodes: Object.keys(codesObj).length,
            vehicle: `${brand} ${model} ${year}`.trim(),
            matchedCodes,
            newPatches,
            recommendedProgrammings: Array.from(recSet)
        });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

// 6b-v9. Live VIN Recalls & Factory TSB Proxy (NHTSA Public API + Safe OEM Fallback)
app.get('/api/recalls/:vin', async (req, res) => {
    const vin = String(req.params.vin || '').toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, '');
    if (vin.length !== 17) {
        return res.status(400).json({ ok: false, error: 'Valid 17-character VIN required' });
    }
    const parser = getPidParser();
    const info = parser ? parser.decodeVINInfo(vin) : null;
    const make = info?.brand || String(req.query.make || 'Vehicle');
    const model = info?.model || String(req.query.model || '');
    const year = info?.year && info.year !== '--' ? info.year : String(req.query.year || '2020');

    let recalls = [];
    let source = 'factory_tsb_fallback';
    try {
        if (typeof fetch === 'function' && info && info.brand && info.model) {
            const ctrl = new AbortController();
            const tid = setTimeout(() => ctrl.abort(), 5000);
            const cleanModel = String(model).split('/')[0].trim();
            const nhtsaUrl = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(make)}&model=${encodeURIComponent(cleanModel)}&modelYear=${encodeURIComponent(year)}`;
            const nr = await fetch(nhtsaUrl, { signal: ctrl.signal });
            clearTimeout(tid);
            if (nr.ok) {
                const nj = await nr.json();
                if (Array.isArray(nj.results) && nj.results.length > 0) {
                    source = 'nhtsa_live';
                    recalls = nj.results.slice(0, 12).map(r => ({
                        id: r.NHTSACampaignNumber || 'NHTSA',
                        component: r.Component || 'Safety System',
                        summary: r.Summary || '',
                        consequence: r.Consequence || '',
                        remedy: r.Remedy || '',
                        date: r.ReportReceivedDate || ''
                    }));
                }
            }
        }
    } catch (_) {}

    if (recalls.length === 0) {
        const bLow = make.toLowerCase();
        if (/citro|peugeot|ds/.test(bLow)) {
            recalls = [
                { id: 'TSB-PSA-BPGA', component: 'BPGA Battery Protection Unit (B1624)', summary: 'Intermittent internal main power relay fault causing "Défaut circuit électrique" & gearbox S+* warning on DS5 / 508 / C4.', remedy: 'Load-test 12V battery & alternator (13.8-14.5V); replace BPGA box if B1624 persists.' },
                { id: 'TSB-PSA-FAP', component: 'AdBlue / Eolys FAP System (P20E8 / P1435)', summary: 'Urea pump pressure drop or depleted Eolys additive pouch triggering emissions countdown.', remedy: 'Check tank pressure, inspect urea injector tip for crystals, reset additive counter after service.' },
                { id: 'TSB-PSA-AM6', component: 'Aisin AM6 Automatic Gearbox Oil Level', summary: 'Check ATF level strictly at 58–68°C oil temperature window with engine idling in Park.', remedy: 'Verify live ATF temp in Gearbox Pro Suite before adjusting level or resetting oil wear counter.' }
            ];
        } else {
            recalls = [
                { id: 'TSB-GEN-VOLT', component: '12V Battery & Charging System', summary: 'Always verify battery resting voltage (>=12.4V) and charging voltage (13.8–14.5V) before ECU programming or clearing faults.', remedy: 'Use a stabilized battery maintainer for extended diagnostics.' },
                { id: 'TSB-GEN-IM', component: 'Emissions I/M Readiness Check', summary: 'Drive cycle required after clearing DTCs before passing periodic technical inspection.', remedy: 'Run the Inspection Pass Simulator in Innovations v9.0.' }
            ];
        }
    }

    res.json({ ok: true, vin, vehicle: { brand: make, model, year }, source, count: recalls.length, recalls });
});

// 6c. WahidProDG v6.0 Pro Workshop Cloud Services (Security OTP, Owner Kill-Switch, World Maps, Passport QR, Remote Mechanic)
let v6WsHandlers = null;
const v6LazyWsHelpers = {
    encodeWsFrame: (obj) => encodeWsFrame(obj),
    decodeWsFrames: (buf) => decodeWsFrames(buf)
};
v6WsHandlers = registerV6CloudServices(app, v6LazyWsHelpers);

// Guarantee unknown /api/* routes ALWAYS return JSON (never <!DOCTYPE html>)
app.all('/api/*', (req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found' });
});

// 7. Static Web / PWA Frontend (`www/`)
app.use(express.static(WWW_DIR, {
    etag: true,
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
        }
    }
}));

// SPA Fallback -> index.html (never 404 on browser refresh on Railway!)
app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ ok: false, error: 'API endpoint not found' });
    }
    res.sendFile(path.join(WWW_DIR, 'index.html'));
});

// ============================================================
// HTTP + RFC 6455 WebSocket Server (/ws/obd)
// ============================================================
const server = http.createServer(app);

function encodeWsFrame(payloadObj) {
    const json = typeof payloadObj === 'string' ? payloadObj : JSON.stringify(payloadObj);
    const data = Buffer.from(json, 'utf8');
    const len = data.length;
    let header;
    if (len < 126) {
        header = Buffer.from([0x81, len]);
    } else if (len < 65536) {
        header = Buffer.alloc(4);
        header[0] = 0x81; header[1] = 126;
        header.writeUInt16BE(len, 2);
    } else {
        header = Buffer.alloc(10);
        header[0] = 0x81; header[1] = 127;
        header.writeBigUInt64BE(BigInt(len), 2);
    }
    return Buffer.concat([header, data]);
}

function decodeWsFrames(buffer) {
    const messages = [];
    let offset = 0;
    while (offset + 2 <= buffer.length) {
        const firstByte = buffer[offset];
        const secondByte = buffer[offset + 1];
        const opcode = firstByte & 0x0f;
        const masked = (secondByte & 0x80) !== 0;
        let payloadLen = secondByte & 0x7f;
        let headerLen = 2;

        if (payloadLen === 126) {
            if (offset + 4 > buffer.length) break;
            payloadLen = buffer.readUInt16BE(offset + 2);
            headerLen = 4;
        } else if (payloadLen === 127) {
            if (offset + 10 > buffer.length) break;
            payloadLen = Number(buffer.readBigUInt64BE(offset + 2));
            headerLen = 10;
        }

        const maskLen = masked ? 4 : 0;
        const totalFrameLen = headerLen + maskLen + payloadLen;
        if (offset + totalFrameLen > buffer.length) break;

        const payload = Buffer.alloc(payloadLen);
        if (masked) {
            const maskKey = buffer.subarray(offset + headerLen, offset + headerLen + 4);
            const encrypted = buffer.subarray(offset + headerLen + 4, offset + totalFrameLen);
            for (let i = 0; i < payloadLen; i++) payload[i] = encrypted[i] ^ maskKey[i % 4];
        } else {
            buffer.copy(payload, 0, offset + headerLen, offset + totalFrameLen);
        }
        messages.push({ opcode, payload });
        offset += totalFrameLen;
    }
    return { messages, remaining: buffer.subarray(offset) };
}

async function dispatchBridgeAction(session, msg) {
    const action = msg.action || '';
    if (action === 'status') return session.getStatus();
    if (action === 'connect') return await session.connect(msg.host, msg.port, msg.timeoutMs);
    if (action === 'disconnect') { session.disconnect(true); return { connected: false }; }
    if (action === 'send') return await session.send(msg.command, msg.timeout);
    if (action === 'autoConnect') return await autoDiscoverAdapter(msg.preferredHost, msg.preferredPort);
    throw new Error(`Unknown bridge action: ${action}`);
}

server.on('upgrade', (req, socket) => {
    const cleanUrl = (req.url || '').split('?')[0];
    if (cleanUrl !== '/ws/obd' && cleanUrl !== '/ws/control' && cleanUrl !== '/ws/remote') {
        socket.destroy();
        return;
    }
    const key = req.headers['sec-websocket-key'];
    if (!key) {
        socket.destroy();
        return;
    }
    const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    socket.setNoDelay(true);

    if (cleanUrl === '/ws/control' && v6WsHandlers) {
        v6WsHandlers.handleControlWebSocket(req, socket);
        return;
    }
    if (cleanUrl === '/ws/remote' && v6WsHandlers) {
        v6WsHandlers.handleRemoteMechanicWebSocket(req, socket);
        return;
    }

    const wsSession = new ElmTcpSession();
    wsSession.onDisconnect = (reason) => {
        if (!socket.destroyed) {
            try { socket.write(encodeWsFrame({ event: 'disconnected', reason })); } catch (_) {}
        }
    };

    let rxBuf = Buffer.alloc(0);
    socket.on('data', async (chunk) => {
        rxBuf = Buffer.concat([rxBuf, chunk]);
        const decoded = decodeWsFrames(rxBuf);
        rxBuf = decoded.remaining;

        for (const frame of decoded.messages) {
            if (frame.opcode === 0x08) {
                wsSession.disconnect(true);
                try { socket.end(Buffer.from([0x88, 0x00])); } catch (_) {}
                return;
            }
            if (frame.opcode === 0x09) {
                const pong = Buffer.alloc(2 + frame.payload.length);
                pong[0] = 0x8a; pong[1] = frame.payload.length;
                frame.payload.copy(pong, 2);
                try { socket.write(pong); } catch (_) {}
                continue;
            }
            if (frame.opcode === 0x01) {
                let msg = {};
                try { msg = JSON.parse(frame.payload.toString('utf8')); }
                catch (_) { socket.write(encodeWsFrame({ ok: false, error: 'Invalid JSON' })); continue; }
                const reqId = msg.id;
                try {
                    const data = await dispatchBridgeAction(wsSession, msg);
                    if (!socket.destroyed) socket.write(encodeWsFrame({ id: reqId, ok: true, data }));
                } catch (err) {
                    if (!socket.destroyed) socket.write(encodeWsFrame({ id: reqId, ok: false, error: err.message }));
                }
            }
        }
    });

    socket.on('close', () => wsSession.disconnect(true));
    socket.on('error', () => wsSession.disconnect(true));
});

function getLocalIPs() {
    const nets = os.networkInterfaces();
    const ips = [];
    for (const name of Object.keys(nets)) {
        for (const netIf of nets[name] || []) {
            if (netIf.family === 'IPv4' && !netIf.internal) ips.push(netIf.address);
        }
    }
    return ips;
}

function guessGateway(ip) {
    const parts = String(ip || '').split('.');
    if (parts.length !== 4) return '192.168.0.10';
    const prefix = `${parts[0]}.${parts[1]}.${parts[2]}.`;
    if (parts[0] === '192' && parts[1] === '168' && parts[2] === '4') return prefix + '1';
    if (parts[0] === '10' && parts[1] === '10' && parts[2] === '100') return prefix + '254';
    return prefix + '10';
}

function openBrowserUrl(url) {
    if (IS_CLOUD) return;
    const plat = process.platform;
    const cmd = plat === 'win32'
        ? `start "" "${url}"`
        : (plat === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
    exec(cmd, () => {});
}

function startServer(port = PORT) {
    return new Promise((resolve) => {
        server.listen(port, '0.0.0.0', () => {
            const ips = getLocalIPs();
            const localUrl = `http://localhost:${port}`;
            console.log('\n====================================================================');
            console.log('  WahidProDG 2026+ | Full-Stack Cloud & VCI Express Server Running');
            console.log('====================================================================');
            console.log(`  Web App URL      : ${localUrl}`);
            if (!IS_CLOUD && ips.length > 0) {
                ips.forEach(ip => console.log(`  Phone / LAN URL  : http://${ip}:${port}`));
            }
            console.log(`  Healthcheck API  : ${localUrl}/api/health`);
            console.log(`  WebSocket Bridge : ws://localhost:${port}/ws/obd`);
            console.log(`  Environment      : ${IS_CLOUD ? 'CLOUD (Railway Production Ready)' : 'LOCAL / LAN VCI'}`);
            console.log('====================================================================\n');

            if (process.argv.includes('--open')) {
                openBrowserUrl(localUrl);
            }
            resolve(server);
        });
    });
}

if (require.main === module) {
    startServer(PORT);
}

module.exports = { app, server, startServer, ElmTcpSession, autoDiscoverAdapter };
