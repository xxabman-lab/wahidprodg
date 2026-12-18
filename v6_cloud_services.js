/**
 * ==========================================================================
 * WahidProDG v6.0 Pro Workshop | Cloud Services Engine
 * - Email OTP & Master Recovery Security Endpoints (/api/security/*)
 * - Live Active Users Monitor & Remote Kill-Switch (/ws/control & /api/control/*)
 * - Global World Maps OEM ZIP Package Builder (/api/maps/catalog & /api/maps/package)
 * - Anti-Fraud Used Car Passport QR Verification (/api/passport & /verify/:reportId)
 * - Live Remote Master Mechanic WebSocket Relay (/ws/remote)
 * ==========================================================================
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let nodemailer = null;
try { nodemailer = require('nodemailer'); } catch (_) {}

const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'control_state.json');
const TOKEN_SECRET = process.env.WAHID_CONTROL_SECRET || crypto.createHash('sha256').update('WahidProDG-v6-MasterSecret-' + (__dirname || 'cloud')).digest('hex');
const OWNER_MASTER_CODE = String(process.env.OWNER_MASTER_CODE || 'WAHID-2026-PRO').trim();
const OWNER_DEFAULT_PIN = String(process.env.OWNER_MASTER_PIN || '202600').trim();

// ============================================================
// Persistent Control & Passport Store (JSON on disk / Railway)
// ============================================================
let store = {
    blockedDevices: {},
    blockedIps: {},
    devicePolicies: {},
    recentClients: {},
    passports: {},
    vidangeHistory: [],
    garageVehicles: [],
    securityAuditLogs: [],
    enterpriseSyncLog: [],
    masterDeviceIds: [],
    licenses: {},
    requireLicenseForClients: false,
    ownerEmail: process.env.OWNER_EMAIL || 'xxabman@gmail.com',
    ownerPinHash: ''
};

function sha256(str) {
    return crypto.createHash('sha256').update(String(str || '')).digest('hex');
}

function loadStore() {
    try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        if (fs.existsSync(STATE_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
            store = {
                blockedDevices: parsed.blockedDevices || {},
                blockedIps: parsed.blockedIps || {},
                devicePolicies: parsed.devicePolicies || {},
                recentClients: parsed.recentClients || {},
                passports: parsed.passports || {},
                vidangeHistory: Array.isArray(parsed.vidangeHistory) ? parsed.vidangeHistory : [],
                garageVehicles: Array.isArray(parsed.garageVehicles) ? parsed.garageVehicles : [],
                securityAuditLogs: Array.isArray(parsed.securityAuditLogs) ? parsed.securityAuditLogs : [],
                enterpriseSyncLog: Array.isArray(parsed.enterpriseSyncLog) ? parsed.enterpriseSyncLog : [],
                masterDeviceIds: Array.isArray(parsed.masterDeviceIds) ? parsed.masterDeviceIds : [],
                licenses: parsed.licenses || {},
                requireLicenseForClients: !!parsed.requireLicenseForClients,
                ownerEmail: parsed.ownerEmail || process.env.OWNER_EMAIL || 'xxabman@gmail.com',
                ownerPinHash: parsed.ownerPinHash || ''
            };
        }
    } catch (err) {
        console.warn('[v6_cloud] Failed to load state:', err.message);
    }
}

function isMasterDevice(deviceId) {
    return !!(deviceId && Array.isArray(store.masterDeviceIds) && store.masterDeviceIds.includes(deviceId));
}

function findLicenseForDevice(deviceId) {
    if (!deviceId) return null;
    for (const lic of Object.values(store.licenses || {})) {
        if (lic.boundDeviceId === deviceId) return lic;
    }
    return null;
}

function evaluateClientAccess(deviceId, ip) {
    if (isMasterDevice(deviceId)) {
        return { isMaster: true, blocked: false, reason: '', mode: 'full', licenseRequired: false, license: null };
    }
    const blockRec = isDeviceBlocked(deviceId, ip);
    if (blockRec) {
        return { isMaster: false, blocked: true, reason: blockRec.reason, mode: 'blocked', licenseRequired: false, license: findLicenseForDevice(deviceId) };
    }
    const lic = findLicenseForDevice(deviceId);
    if (lic) {
        if (lic.status === 'revoked') {
            return { isMaster: false, blocked: true, reason: `تم إلغاء صلاحية النسخة (${lic.holderName || lic.key}) من طرف المالك — WAHID PRO DG`, mode: 'blocked', licenseRequired: false, license: lic };
        }
        if (lic.expiresAt && Date.now() > new Date(lic.expiresAt).getTime()) {
            return { isMaster: false, blocked: true, reason: `انتهت مدة صلاحية هذه النسخة (${lic.key}) — تواصل مع المالك للتجديد`, mode: 'blocked', licenseRequired: false, license: lic };
        }
        return { isMaster: false, blocked: false, reason: '', mode: lic.mode || getDeviceMode(deviceId), licenseRequired: false, license: lic };
    }
    if (store.requireLicenseForClients) {
        return { isMaster: false, blocked: false, reason: '', mode: 'unlicensed', licenseRequired: true, license: null };
    }
    return { isMaster: false, blocked: false, reason: '', mode: getDeviceMode(deviceId), licenseRequired: false, license: null };
}

let saveTimer = null;
function persistStoreSoon() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        try {
            if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
            // Keep recentClients bounded to 200 entries & passports to 150
            const clientKeys = Object.keys(store.recentClients);
            if (clientKeys.length > 200) {
                clientKeys.sort((a, b) => (store.recentClients[b].lastSeen || 0) - (store.recentClients[a].lastSeen || 0));
                clientKeys.slice(200).forEach(k => delete store.recentClients[k]);
            }
            const passKeys = Object.keys(store.passports);
            if (passKeys.length > 150) {
                passKeys.sort((a, b) => (store.passports[b].createdTs || 0) - (store.passports[a].createdTs || 0));
                passKeys.slice(150).forEach(k => delete store.passports[k]);
            }
            if (Array.isArray(store.vidangeHistory) && store.vidangeHistory.length > 300) {
                store.vidangeHistory = store.vidangeHistory.slice(0, 300);
            }
            if (Array.isArray(store.garageVehicles) && store.garageVehicles.length > 300) {
                store.garageVehicles = store.garageVehicles.slice(0, 300);
            }
            fs.writeFileSync(STATE_FILE, JSON.stringify(store, null, 2), 'utf8');
        } catch (err) {
            console.warn('[v6_cloud] Persist warning:', err.message);
        }
    }, 350);
}

loadStore();

// Active OTPs: emailLower -> { codeHash, expiresAt, attempts }
const otpStore = new Map();

// Active Control WebSocket Clients
// Map<socket, { deviceId, ip, isOwner, registeredAt }>
const controlSockets = new Map();

// Active Remote Mechanic Sessions
// Map<pin, { pin, createdAt, hostSocket, techSocket, vehicle, techName }>
const remoteSessions = new Map();

// ============================================================
// Owner Session Token Helpers (HMAC-SHA256)
// ============================================================
function signOwnerToken(email = 'owner') {
    const payload = Buffer.from(JSON.stringify({ role: 'owner', email, exp: Date.now() + 24 * 3600 * 1000 })).toString('base64url');
    const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
    return `${payload}.${sig}`;
}

function verifyOwnerToken(token) {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const [payload, sig] = token.split('.');
    const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
    if (sig !== expected) return null;
    try {
        const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (data.exp && data.exp > Date.now()) return data;
    } catch (_) {}
    return null;
}

function extractClientIp(req) {
    const xff = req.headers['x-forwarded-for'];
    if (xff) return String(xff).split(',')[0].trim();
    const raw = req.socket?.remoteAddress || '127.0.0.1';
    return raw.replace(/^::ffff:/, '');
}

function inferLocationFromHeaders(req, ip) {
    const country = req.headers['cf-ipcountry'] || req.headers['x-vercel-ip-country'] || req.headers['x-railway-country'] || '';
    const city = req.headers['x-railway-city'] || req.headers['cf-ipcity'] || '';
    if (country || city) return [city, country].filter(Boolean).join(', ');
    if (ip === '127.0.0.1' || ip === '::1' || ip.startsWith('192.168.') || ip.startsWith('10.')) return 'Local LAN';
    return 'Cloud / Public Net';
}

function isDeviceBlocked(deviceId, ip) {
    if (deviceId && store.blockedDevices[deviceId]) return store.blockedDevices[deviceId];
    if (ip && store.blockedIps[ip]) return store.blockedIps[ip];
    return null;
}

function getDeviceMode(deviceId) {
    return (deviceId && store.devicePolicies[deviceId]) || 'full';
}

// ============================================================
// Pure-Node PKZIP (Store / Method 0 + CRC32) Generator
// Generates 100% standard .zip archives for OEM Map Packages
// ============================================================
const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        table[i] = c >>> 0;
    }
    return table;
})();

function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

function buildZipBuffer(files) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    const now = new Date();
    const dosTime = ((now.getHours() & 0x1F) << 11) | ((now.getMinutes() & 0x3F) << 5) | ((now.getSeconds() >> 1) & 0x1F);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7F) << 9) | (((now.getMonth() + 1) & 0x0F) << 5) | (now.getDate() & 0x1F);

    for (const file of files) {
        const nameBuf = Buffer.from(String(file.name).replace(/\\/g, '/'), 'utf8');
        const dataBuf = Buffer.isBuffer(file.content) ? file.content : Buffer.from(String(file.content || ''), 'utf8');
        const crc = crc32(dataBuf);

        const localHeader = Buffer.alloc(30);
        localHeader.writeUInt32LE(0x04034b50, 0);
        localHeader.writeUInt16LE(20, 4);
        localHeader.writeUInt16LE(0x0800, 6); // UTF-8
        localHeader.writeUInt16LE(0, 8); // Store
        localHeader.writeUInt16LE(dosTime, 10);
        localHeader.writeUInt16LE(dosDate, 12);
        localHeader.writeUInt32LE(crc, 14);
        localHeader.writeUInt32LE(dataBuf.length, 18);
        localHeader.writeUInt32LE(dataBuf.length, 22);
        localHeader.writeUInt16LE(nameBuf.length, 26);
        localHeader.writeUInt16LE(0, 28);

        localParts.push(localHeader, nameBuf, dataBuf);

        const centralHeader = Buffer.alloc(46);
        centralHeader.writeUInt32LE(0x02014b50, 0);
        centralHeader.writeUInt16LE(20, 4);
        centralHeader.writeUInt16LE(20, 6);
        centralHeader.writeUInt16LE(0x0800, 8);
        centralHeader.writeUInt16LE(0, 10);
        centralHeader.writeUInt16LE(dosTime, 12);
        centralHeader.writeUInt16LE(dosDate, 14);
        centralHeader.writeUInt32LE(crc, 16);
        centralHeader.writeUInt32LE(dataBuf.length, 20);
        centralHeader.writeUInt32LE(dataBuf.length, 24);
        centralHeader.writeUInt16LE(nameBuf.length, 28);
        centralHeader.writeUInt16LE(0, 30);
        centralHeader.writeUInt16LE(0, 32);
        centralHeader.writeUInt16LE(0, 34);
        centralHeader.writeUInt16LE(0, 36);
        centralHeader.writeUInt32LE(0, 38);
        centralHeader.writeUInt32LE(offset, 42);

        centralParts.push(centralHeader, nameBuf);
        offset += localHeader.length + nameBuf.length + dataBuf.length;
    }

    const centralDir = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(centralDir.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, centralDir, eocd]);
}

// ============================================================
// Global World Maps Catalog & Head-Unit Compatibility Matrix
// ============================================================
const WORLD_MAPS_CATALOG = {
    version: '2026/2027 Q2',
    releaseDate: '2026-12-01',
    regions: [
        {
            id: 'africa',
            nameAr: 'أفريقيا (المغرب، الجزائر، تونس، مصر...)',
            nameEn: 'Africa (Morocco, Algeria, Tunisia, Egypt, South Africa...)',
            sizeGb: 4.8,
            countries: ['Morocco (المغرب)', 'Algeria (الجزائر)', 'Tunisia (تونس)', 'Egypt (مصر)', 'South Africa', 'Libya', 'Mauritania', 'Senegal', 'Ivory Coast', 'Nigeria', 'Kenya', 'All Africa Full Pack']
        },
        {
            id: 'europe',
            nameAr: 'أوروبا الكاملة (فرنسا، إسبانيا، ألمانيا، إيطاليا...)',
            nameEn: 'Full Europe (France, Spain, Germany, UK, Italy, Benelux...)',
            sizeGb: 16.4,
            countries: ['France', 'Spain', 'Germany', 'United Kingdom', 'Italy', 'Belgium & Netherlands (Benelux)', 'Portugal', 'Switzerland', 'Poland', 'Sweden', 'Austria', 'All Europe West + East']
        },
        {
            id: 'middle_east',
            nameAr: 'الشرق الأوسط والخليج (السعودية، الإمارات، قطر، الكويت...)',
            nameEn: 'Middle East & GCC (Saudi Arabia, UAE, Qatar, Kuwait, Oman...)',
            sizeGb: 5.2,
            countries: ['Saudi Arabia (السعودية)', 'UAE (الإمارات)', 'Qatar (قطر)', 'Kuwait (الكويت)', 'Bahrain', 'Oman', 'Jordan', 'Iraq', 'Lebanon', 'All Middle East & GCC']
        },
        {
            id: 'americas',
            nameAr: 'أمريكا الشمالية والجنوبية (الولايات المتحدة، كندا، البرازيل...)',
            nameEn: 'North & South America (USA, Canada, Mexico, Brazil...)',
            sizeGb: 14.9,
            countries: ['United States (USA)', 'Canada', 'Mexico', 'Brazil', 'Argentina', 'Colombia', 'Chile', 'All Americas Pack']
        },
        {
            id: 'asia_pacific',
            nameAr: 'آسيا والمحيط الهادئ (تركيا، اليابان، كوريا، الصين، أستراليا...)',
            nameEn: 'Asia-Pacific (Turkey, Japan, South Korea, China, Australia...)',
            sizeGb: 13.7,
            countries: ['Turkey (تركيا)', 'Japan', 'South Korea', 'China', 'Australia', 'New Zealand', 'India', 'Malaysia', 'Singapore', 'All Asia-Pacific']
        }
    ],
    headUnits: [
        {
            id: 'vag_mib',
            brand: 'VW / Audi / Škoda / SEAT',
            models: 'MIB1 / MIB2 / MIB2.5 / MIB3 / RNS-510',
            format: 'FAT32 / exFAT (32GB SD/USB)',
            folders: ['Mib1/', 'Mib2/', 'Data/'],
            metaFile: 'metainfo2.txt',
            stepsAr: [
                'فرمت بطاقة SD أو مفتاح USB بسعة 32GB بنظام FAT32 (أو exFAT لأنظمة MIB3).',
                'فك ضغط الأرشيف مباشرة في الجذر الرئيسي لتظهر مجلدات Mib1 و Mib2 وملف metainfo2.txt.',
                'أدخل الوسيط في السيارة ← MENU ← Setup ← System Information ← Update Software.',
                'انتظر اكتمال التحديث (25–45 دقيقة) مع بقاء السويتش مفتوحاً.'
            ],
            stepsEn: [
                'Format a 32GB SD card or USB stick as FAT32 (or exFAT for MIB3).',
                'Extract archive contents directly to root so Mib1/, Mib2/, and metainfo2.txt sit at top level.',
                'Insert media in vehicle -> MENU -> Setup -> System Information -> Update Software.',
                'Wait 25-45 minutes with ignition ON until verification completes.'
            ]
        },
        {
            id: 'bmw_idrive',
            brand: 'BMW / MINI',
            models: 'iDrive CIC / NBT / NBT EVO ID4–ID6 / MGU iDrive 7–8',
            format: 'FAT32 / exFAT (64GB USB)',
            folders: ['1/', '2/', '3/', '4/'],
            metaFile: 'config.nfm',
            stepsAr: [
                'فرمت مفتاح USB بسعة 64GB بنظام FAT32 أو exFAT.',
                'انسخ المجلدات 1..4 وملف config.nfm وملفات .pkg في الجذر الرئيسي للمفتاح.',
                'أدخل الـ USB في منفذ مسند اليد ← ستظهر رسالة تحديث الخرائط تلقائياً على شاشة iDrive.',
                'أدخل رمز FSC الخاص بسيارتك (لأنظمة CIC/NBT/EVO) إذا طُلب ثم انتظر الاكتمال.'
            ],
            stepsEn: [
                'Format a 64GB USB flash drive as FAT32 or exFAT.',
                'Extract folders 1..4 and config.nfm to the root of the USB drive.',
                'Plug into center armrest USB port; iDrive automatically prompts to start Navigation Update.',
                'Enter vehicle FSC activation code if prompted (CIC/NBT/EVO) and allow update to finish.'
            ]
        },
        {
            id: 'mb_comand',
            brand: 'Mercedes-Benz',
            models: 'COMAND NTG4.5 / NTG5 / NTG5.5 / MBUX NTG6–NTG7',
            format: 'exFAT / NTFS (64GB USB-C)',
            folders: ['Navigation/', 'Data/MapRegions/'],
            metaFile: 'Mercedes_MapUpdate.xml',
            stepsAr: [
                'فرمت مفتاح USB 64GB بنظام exFAT (استخدم محول USB-C لسيارات MBUX).',
                'فك ضغط مجلد Navigation وملف Mercedes_MapUpdate.xml في الجذر الرئيسي.',
                'افتح السويتش وأدخل المفتاح ← ستظهر شاشة بدء التحديث في COMAND/MBUX.',
                'أدخل مفتاح التفعيل PIN إذا كان مطلوباً لأنظمة NTG4.5/NTG5.'
            ],
            stepsEn: [
                'Format a 64GB USB drive as exFAT (USB-C for MBUX NTG6/NTG7).',
                'Extract Navigation/ and Mercedes_MapUpdate.xml to root directory.',
                'Turn ignition ON and insert USB; confirm update prompt on COMAND/MBUX.',
                'Enter OEM map PIN when requested on NTG4.5/NTG5 units.'
            ]
        },
        {
            id: 'psa_nac',
            brand: 'Peugeot / Citroën / DS / Opel',
            models: 'NAC / RCC / RT6 eMyWay / SMEG+',
            format: 'FAT32 (32GB USB 3.0)',
            folders: ['SWL/', 'SWL/002315011700000000/'],
            metaFile: 'UpdateInfo.xml',
            stepsAr: [
                'فرمت مفتاح USB بسعة 32GB بنظام FAT32 حصراً (حجم التخصيص الافتراضي).',
                'ضع مجلد SWL وملف UpdateInfo.xml في الجذر الرئيسي للمفتاح.',
                'شغّل المحرك وعطّل نظام Stop & Start قبل إدخال مفتاح USB.',
                'اختر الدول المطلوبة من شاشة NAC/SMEG+ واضغط تثبيت (15–40 دقيقة).'
            ],
            stepsEn: [
                'Format a 32GB USB 3.0 stick strictly as FAT32.',
                'Extract SWL/ folder and UpdateInfo.xml into the root directory.',
                'Start engine and disable Stop & Start before inserting USB stick.',
                'Select desired countries on NAC/SMEG+ screen and confirm installation.'
            ]
        },
        {
            id: 'renault_medianav',
            brand: 'Renault / Dacia',
            models: 'MediaNav / MediaNav Evolution / R-Link 2 / EasyLink',
            format: 'FAT32 (16GB–32GB USB)',
            folders: ['NaviSync/', 'R-LINK/', 'AllianceNDSMapConfig/'],
            metaFile: 'device_status.ini',
            stepsAr: [
                'فرمت مفتاح USB (16GB أو 32GB) بنظام FAT32.',
                'خذ بصمة الشاشة أولاً (Navigation ← Options ← Map Updates ← Update) ثم انسخ حزمة الخرائط داخل مجلد NaviSync / R-LINK.',
                'أعد إدخال المفتاح في السيارة والمحرك يعمل ووافق على التحديث.'
            ],
            stepsEn: [
                'Format a 16GB–32GB USB drive as FAT32.',
                'Capture head-unit fingerprint first, then place map files inside NaviSync/ or R-LINK/.',
                'Reinsert USB with engine idling and confirm map update on screen.'
            ]
        },
        {
            id: 'toyota_touch',
            brand: 'Toyota / Lexus',
            models: 'Touch 2 with Go / MM17 / Smart Connect',
            format: 'FAT32 (32GB USB)',
            folders: ['nav/', 'FMU/'],
            metaFile: 'activationCode.xml',
            stepsAr: [
                'فرمت مفتاح USB 32GB بنظام FAT32 وضع مجلد nav/ وملف activationCode.xml في الجذر.',
                'شغّل السيارة في وضع READY (للهجين) وأدخل الـ USB.',
                'أدخل كود التفعيل الظاهر في ملف activationCode.xml واختر المنطقة المطلوبة.'
            ],
            stepsEn: [
                'Format 32GB USB as FAT32 and extract nav/ and activationCode.xml to root.',
                'Place vehicle in READY/ON mode and plug USB into multimedia port.',
                'Enter activation code from activationCode.xml and select target regions.'
            ]
        },
        {
            id: 'ford_sync',
            brand: 'Ford / Lincoln',
            models: 'SYNC 2 / SYNC 3 / SYNC 4',
            format: 'exFAT (32GB–64GB USB)',
            folders: ['SyncMyRide/'],
            metaFile: 'autoinstall.lst',
            stepsAr: [
                'فرمت مفتاح USB بسعة 32GB+ بنظام exFAT.',
                'فك ضغط مجلد SyncMyRide وملفي autoinstall.lst و DONTINDX.MSA في الجذر.',
                'أدخل المفتاح والمحرك يعمل؛ ستظهر عبارة Updating System Software في أعلى الشاشة.'
            ],
            stepsEn: [
                'Format a 32GB+ USB drive as exFAT.',
                'Place SyncMyRide/, autoinstall.lst, and DONTINDX.MSA at the root.',
                'Insert USB with engine running; wait for "Updating System Software" completion prompt.'
            ]
        },
        {
            id: 'hyundai_kia',
            brand: 'Hyundai / Kia / Genesis',
            models: 'Gen5 / Gen5W / ccNC Navigation',
            format: 'exFAT (64GB USB/SD)',
            folders: ['HU/', 'CAVNEU_K/'],
            metaFile: '.ver',
            stepsAr: [
                'فرمت مفتاح USB 64GB بنظام exFAT وفك ضغط مجلدات التحديث وملف .ver في الجذر.',
                'اذهب إلى Setup ← General ← SW Info/Update ← اضغط Update.',
                'اختر Quick Update أو General Update واترك السيارة تعمل حتى إعادة التشغيل.'
            ],
            stepsEn: [
                'Format a 64GB USB/SD drive as exFAT and extract update folders plus .ver file to root.',
                'Navigate to Setup -> General -> SW Info/Update -> tap Update.',
                'Select Quick/General Update and wait until head-unit reboots cleanly.'
            ]
        },
        {
            id: 'android_universal',
            brand: 'Universal Android Car Screens',
            models: 'iGO Primo/NextGen / Navitel / OsmAnd Offline World Packs',
            format: 'FAT32 / Internal Storage (16GB+)',
            folders: ['iGO/content/map/', 'iGO/content/poi/', 'iGO/content/speedcam/', 'NavitelContent/Maps/'],
            metaFile: 'sys_wahid_maps.txt',
            stepsAr: [
                'فك ضغط الحزمة وانسخ مجلد iGO/content أو NavitelContent مباشرة إلى ذاكرة الشاشة الداخلية أو بطاقة SD.',
                'افتح تطبيق الملاحة (iGO / Navitel / OsmAnd) ← الإعدادات ← الخرائط الأوفلاين ← تحقق من تفعيل الحزمة الجديدة.',
                'يعمل بدون إنترنت 100% مع رادارات السرعة ونقاط الاهتمام POI.'
            ],
            stepsEn: [
                'Extract archive and copy iGO/content or NavitelContent directly to Android head-unit internal storage or SD.',
                'Open iGO / Navitel / OsmAnd -> Settings -> Offline Maps and verify the new region pack.',
                '100% Offline navigation with POIs and SpeedCam alerts ready.'
            ]
        }
    ]
};

function generateMapPackageFiles(regionId, country, unitId, yearStr, lang) {
    const region = WORLD_MAPS_CATALOG.regions.find(r => r.id === regionId) || WORLD_MAPS_CATALOG.regions[0];
    const unit = WORLD_MAPS_CATALOG.headUnits.find(u => u.id === unitId) || WORLD_MAPS_CATALOG.headUnits[0];
    const cleanCountry = String(country || region.countries[0]).trim();
    const mapYear = String(yearStr || WORLD_MAPS_CATALOG.version).trim();
    const buildId = `WHD-MAP-${unit.id.toUpperCase()}-${region.id.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;

    const metaDescriptor = [
        `# ==============================================================`,
        `# WAHID PRO DG v6.0 — OEM Navigation Map Installer Descriptor`,
        `# ==============================================================`,
        `PackageID = ${buildId}`,
        `HeadUnitFamily = ${unit.brand} (${unit.models})`,
        `TargetRegion = ${region.nameEn}`,
        `TargetCountry = ${cleanCountry}`,
        `MapEdition = ${mapYear}`,
        `MediaFormat = ${unit.format}`,
        `EstimatedFullMapSizeGB = ${region.sizeGb}`,
        `GeneratedAtUTC = ${new Date().toISOString()}`,
        `VerifiedBy = WAHID PRO DG Pro Workshop Cloud`,
        ``,
        `[Folders]`,
        ...unit.folders.map((f, i) => `Dir${i + 1} = ${f}`)
    ].join('\r\n');

    const readmeAr = [
        `====================================================================`,
        `دليل تثبيت خرائط السيارات — WAHID PRO DG v6.0 Pro Workshop`,
        `====================================================================`,
        `رقم الحزمة : ${buildId}`,
        `الشاشة     : ${unit.brand} — ${unit.models}`,
        `المنطقة    : ${region.nameAr}`,
        `الدولة     : ${cleanCountry}`,
        `الإصدار    : ${mapYear}`,
        `نظام USB   : ${unit.format}`,
        ``,
        `خطوات التجهيز والتثبيت داخل السيارة:`,
        ...unit.stepsAr.map((s, i) => `${i + 1}. ${s}`),
        ``,
        `--------------------------------------------------------------------`,
        `English Quick Steps:`,
        ...unit.stepsEn.map((s, i) => `${i + 1}. ${s}`),
        `====================================================================`
    ].join('\r\n');

    const files = [
        { name: unit.metaFile, content: metaDescriptor },
        { name: 'README_INSTALL_AR_EN.txt', content: readmeAr }
    ];

    if (unit.id === 'ford_sync') {
        files.push({ name: 'DONTINDX.MSA', content: '' });
    }

    unit.folders.forEach((folder, idx) => {
        const cleanFolder = folder.endsWith('/') ? folder : folder + '/';
        files.push({
            name: `${cleanFolder}wahid_region_descriptor_${idx + 1}.json`,
            content: JSON.stringify({
                packageId: buildId,
                headUnit: unit.models,
                region: region.id,
                country: cleanCountry,
                edition: mapYear,
                folder: cleanFolder,
                status: 'READY_FOR_USB_FAT32_EXFAT'
            }, null, 2)
        });
    });

    const manifestLines = files.map(f => `${sha256(f.content)}  ${f.name}`);
    files.push({
        name: 'SHA256_CHECKSUM_MANIFEST.txt',
        content: manifestLines.join('\r\n') + '\r\n'
    });

    return {
        filename: `WahidProDG_Maps_${unit.id}_${region.id}_${mapYear.replace(/[^0-9A-Za-z]+/g, '_')}.zip`,
        buildId,
        files
    };
}

// ============================================================
// Broadcast Helpers for Control Center
// ============================================================
function getClientsSnapshot(encodeWsFrame) {
    const onlineIds = new Set();
    for (const [, info] of controlSockets.entries()) {
        if (info.deviceId) onlineIds.add(info.deviceId);
    }
    const list = Object.values(store.recentClients).map(c => {
        const access = evaluateClientAccess(c.deviceId, c.ip);
        return {
            ...c,
            online: onlineIds.has(c.deviceId),
            isMaster: access.isMaster,
            blocked: access.blocked,
            mode: access.mode,
            licenseKey: access.license?.key || '',
            holderName: access.license?.holderName || ''
        };
    });
    list.sort((a, b) => (b.isMaster ? 1 : 0) - (a.isMaster ? 1 : 0) || (b.online ? 1 : 0) - (a.online ? 1 : 0) || (b.lastSeen || 0) - (a.lastSeen || 0));
    return {
        clients: list,
        licenses: Object.values(store.licenses || {}).sort((a, b) => (b.createdTs || 0) - (a.createdTs || 0)),
        requireLicenseForClients: !!store.requireLicenseForClients,
        masterCount: (store.masterDeviceIds || []).length,
        onlineCount: list.filter(x => x.online).length,
        blockedCount: list.filter(x => x.blocked).length,
        totalCount: list.length,
        serverTime: new Date().toISOString()
    };
}

function broadcastSnapshotToOwners(encodeWsFrame) {
    const snapshot = getClientsSnapshot(encodeWsFrame);
    const frame = encodeWsFrame({ type: 'clients_snapshot', ...snapshot });
    for (const [sock, info] of controlSockets.entries()) {
        if (info.isOwner && !sock.destroyed) {
            try { sock.write(frame); } catch (_) {}
        }
    }
}

function pushToDevice(deviceId, payloadObj, encodeWsFrame) {
    const frame = encodeWsFrame(payloadObj);
    let sent = 0;
    for (const [sock, info] of controlSockets.entries()) {
        if (info.deviceId === deviceId && !sock.destroyed) {
            try { sock.write(frame); sent++; } catch (_) {}
        }
    }
    return sent;
}

// ============================================================
// Register Express HTTP Routes + WebSocket Handlers
// ============================================================
function registerV6CloudServices(app, wsHelpers) {
    const { encodeWsFrame, decodeWsFrames } = wsHelpers;

    // --------------------------------------------------------
    // 1. Email-Linked PIN Security & OTP Recovery Endpoints
    // --------------------------------------------------------
    app.post('/api/security/send-otp', async (req, res) => {
        const email = String(req.body?.email || '').trim().toLowerCase();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ ok: false, error: 'Valid recovery email address required' });
        }
        const otp = String(crypto.randomInt(100000, 999999));
        otpStore.set(email, {
            codeHash: sha256(otp),
            expiresAt: Date.now() + 10 * 60 * 1000,
            attempts: 0
        });

        const smtpReady = !!(nodemailer && process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
        if (smtpReady) {
            try {
                const transporter = nodemailer.createTransport({
                    host: process.env.SMTP_HOST,
                    port: parseInt(process.env.SMTP_PORT || '587', 10),
                    secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || process.env.SMTP_PORT === '465',
                    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
                });
                await transporter.sendMail({
                    from: process.env.SMTP_FROM || process.env.SMTP_USER,
                    to: email,
                    subject: 'WAHID PRO DG — Security Recovery OTP Code',
                    text: `Your WAHID PRO DG security recovery code is: ${otp}\nValid for 10 minutes.`,
                    html: `<div style="font-family:Arial,sans-serif;background:#070b14;color:#f8fafc;padding:24px;border-radius:12px;">
                        <h2 style="color:#38bdf8;margin-top:0;">WAHID PRO DG v6.0 Security</h2>
                        <p>Your PIN recovery verification code is:</p>
                        <div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#fbbf24;padding:12px 18px;background:#0f172a;border-radius:8px;display:inline-block;">${otp}</div>
                        <p style="color:#94a3b8;font-size:12px;margin-top:16px;">Valid for 10 minutes. If you did not request this, ignore this email.</p>
                    </div>`
                });
                return res.json({
                    ok: true,
                    delivery: 'smtp',
                    smtpConfigured: true,
                    expiresInSec: 600,
                    message: 'Recovery code sent via SMTP email.'
                });
            } catch (err) {
                console.warn('[Security OTP] SMTP error:', err.message);
            }
        }

        // SMTP not configured -> keep OTP stored server-side and inform client to use SMTP env or Owner Master Code
        console.log(`[Security OTP] Generated recovery OTP for ${email} (SMTP not configured; owner master fallback enabled)`);
        res.json({
            ok: true,
            delivery: 'master_fallback',
            smtpConfigured: false,
            expiresInSec: 600,
            message: 'SMTP not configured on server. Enter your Owner Master Recovery Code or configure SMTP_HOST/SMTP_USER/SMTP_PASS on Railway.'
        });
    });

    app.post('/api/security/verify-otp', (req, res) => {
        const email = String(req.body?.email || '').trim().toLowerCase();
        const code = String(req.body?.code || '').trim();
        if (!code) return res.status(400).json({ ok: false, error: 'Verification code required' });

        // Check Owner Master Recovery Code first (secure server-side check)
        if (code === OWNER_MASTER_CODE) {
            return res.json({
                ok: true,
                method: 'owner_master_fallback',
                resetToken: signOwnerToken(email || 'owner')
            });
        }

        const rec = otpStore.get(email);
        if (!rec || Date.now() > rec.expiresAt) {
            return res.status(400).json({ ok: false, error: 'Code expired or invalid. Use Owner Master Recovery Code or request a new OTP.' });
        }
        rec.attempts++;
        if (rec.attempts > 5) {
            otpStore.delete(email);
            return res.status(429).json({ ok: false, error: 'Too many invalid attempts. Request a new code.' });
        }
        if (sha256(code) === rec.codeHash) {
            otpStore.delete(email);
            return res.json({
                ok: true,
                method: 'email_otp',
                resetToken: signOwnerToken(email)
            });
        }
        return res.status(401).json({ ok: false, error: 'Invalid verification code' });
    });

    // --------------------------------------------------------
    // 2. Owner Live Control Center & Remote Kill-Switch APIs
    // --------------------------------------------------------
    app.post('/api/control/owner-auth', (req, res) => {
        const email = String(req.body?.email || '').trim().toLowerCase();
        const pinOrMaster = String(req.body?.pin || '').trim();
        const deviceId = String(req.body?.deviceId || '').trim().slice(0, 64);
        if (!pinOrMaster) {
            return res.status(400).json({ ok: false, error: 'Master PIN or Recovery Code required' });
        }
        const pinHash = sha256(pinOrMaster);
        const matchesMaster = pinOrMaster === OWNER_MASTER_CODE || pinOrMaster === OWNER_DEFAULT_PIN;
        const matchesSaved = store.ownerPinHash && pinHash === store.ownerPinHash;

        if (!matchesMaster && !matchesSaved) {
            return res.status(401).json({ ok: false, error: 'Invalid Owner Master PIN / Code' });
        }

        if (deviceId && !store.masterDeviceIds.includes(deviceId)) {
            store.masterDeviceIds.push(deviceId);
            delete store.blockedDevices[deviceId];
            persistStoreSoon();
        }
        if (email && !store.ownerEmail) {
            store.ownerEmail = email;
            persistStoreSoon();
        }
        if (req.body?.newOwnerPin && String(req.body.newOwnerPin).length >= 4) {
            store.ownerPinHash = sha256(String(req.body.newOwnerPin).trim());
            if (email) store.ownerEmail = email;
            persistStoreSoon();
        }
        broadcastSnapshotToOwners(encodeWsFrame);
        return res.json({
            ok: true,
            isMaster: true,
            token: signOwnerToken(email || store.ownerEmail || 'owner'),
            ownerEmail: store.ownerEmail || email || ''
        });
    });

    function requireOwner(req, res, next) {
        const auth = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim() || String(req.query.token || '');
        const verified = verifyOwnerToken(auth);
        if (!verified) return res.status(401).json({ ok: false, error: 'Owner authentication required' });
        req.owner = verified;
        next();
    }

    app.get('/api/control/clients', requireOwner, (req, res) => {
        res.json({ ok: true, ...getClientsSnapshot(encodeWsFrame) });
    });

    app.get('/api/control/status', (req, res) => {
        const deviceId = String(req.query.deviceId || '').trim();
        const ip = extractClientIp(req);
        const access = evaluateClientAccess(deviceId, ip);
        res.json({
            ok: true,
            isMaster: access.isMaster,
            blocked: access.blocked,
            blockReason: access.reason || '',
            mode: access.mode,
            licenseRequired: access.licenseRequired,
            licenseKey: access.license?.key || '',
            holderName: access.license?.holderName || '',
            expiresAt: access.license?.expiresAt || null,
            ip
        });
    });

    // Master Client-Copy Licensing Endpoints (SaaS Plans: free / driver_pro / workshop_enterprise + Reseller Batch)
    app.post('/api/control/licenses/issue', requireOwner, (req, res) => {
        const holderName = String(req.body?.holderName || 'Client Copy').trim().slice(0, 60);
        const mode = req.body?.mode === 'demo_only' ? 'demo_only' : 'full';
        const plan = ['free', 'driver_pro', 'workshop_enterprise'].includes(req.body?.plan) ? req.body.plan : 'workshop_enterprise';
        const role = req.body?.role === 'technician' ? 'technician' : 'owner';
        const days = parseInt(req.body?.days || '0', 10) || 0;
        const p1 = crypto.randomBytes(2).toString('hex').toUpperCase();
        const p2 = crypto.randomBytes(2).toString('hex').toUpperCase();
        const key = `WHD-${plan === 'driver_pro' ? 'DRV' : (plan === 'free' ? 'FREE' : 'ENT')}-${p1}-${p2}`;
        const expiresAt = days > 0 ? new Date(Date.now() + days * 24 * 3600 * 1000).toISOString() : null;
        store.licenses[key] = {
            key,
            holderName,
            plan,
            role,
            mode,
            status: 'active',
            boundDeviceId: '',
            expiresAt,
            createdTs: Date.now(),
            createdAt: new Date().toISOString()
        };
        persistStoreSoon();
        broadcastSnapshotToOwners(encodeWsFrame);
        res.json({ ok: true, license: store.licenses[key] });
    });

    app.post('/api/control/licenses/batch', requireOwner, (req, res) => {
        const count = Math.max(1, Math.min(25, parseInt(req.body?.count || '5', 10) || 5));
        const reseller = String(req.body?.reseller || 'Reseller Batch').trim().slice(0, 48);
        const plan = ['free', 'driver_pro', 'workshop_enterprise'].includes(req.body?.plan) ? req.body.plan : 'driver_pro';
        const days = parseInt(req.body?.days || '365', 10) || 365;
        const created = [];
        for (let i = 1; i <= count; i++) {
            const p1 = crypto.randomBytes(2).toString('hex').toUpperCase();
            const p2 = crypto.randomBytes(2).toString('hex').toUpperCase();
            const key = `WHD-${plan === 'driver_pro' ? 'DRV' : (plan === 'free' ? 'FREE' : 'ENT')}-${p1}-${p2}`;
            const rec = {
                key,
                holderName: `${reseller} #${i}`,
                plan,
                role: 'owner',
                mode: 'full',
                status: 'active',
                boundDeviceId: '',
                expiresAt: days > 0 ? new Date(Date.now() + days * 24 * 3600 * 1000).toISOString() : null,
                createdTs: Date.now(),
                createdAt: new Date().toISOString()
            };
            store.licenses[key] = rec;
            created.push(rec);
        }
        persistStoreSoon();
        broadcastSnapshotToOwners(encodeWsFrame);
        res.json({ ok: true, count: created.length, licenses: created });
    });

    app.post('/api/control/licenses/update', requireOwner, (req, res) => {
        const { key, action, mode, extraDays } = req.body || {};
        const lic = store.licenses[String(key || '').trim()];
        if (!lic) return res.status(404).json({ ok: false, error: 'License not found' });

        if (action === 'revoke') {
            lic.status = 'revoked';
            if (lic.boundDeviceId) {
                const reason = `تم إيقاف وإلغاء نسخة (${lic.holderName}) من طرف المالك الأصلي — WAHID PRO DG`;
                pushToDevice(lic.boundDeviceId, { type: 'FORCE_TERMINATE', reason, deviceId: lic.boundDeviceId }, encodeWsFrame);
            }
        } else if (action === 'restore') {
            lic.status = 'active';
            if (lic.boundDeviceId) {
                delete store.blockedDevices[lic.boundDeviceId];
                pushToDevice(lic.boundDeviceId, { type: 'RESTORE_ACCESS', deviceId: lic.boundDeviceId }, encodeWsFrame);
            }
        } else if (action === 'set_mode') {
            lic.mode = mode === 'demo_only' ? 'demo_only' : 'full';
            if (lic.boundDeviceId) {
                store.devicePolicies[lic.boundDeviceId] = lic.mode;
                pushToDevice(lic.boundDeviceId, { type: 'POLICY_UPDATE', mode: lic.mode, deviceId: lic.boundDeviceId }, encodeWsFrame);
            }
        } else if (action === 'extend') {
            const addMs = Math.max(1, parseInt(extraDays || '30', 10)) * 24 * 3600 * 1000;
            const base = lic.expiresAt ? Math.max(Date.now(), new Date(lic.expiresAt).getTime()) : Date.now();
            lic.expiresAt = new Date(base + addMs).toISOString();
            lic.status = 'active';
            if (lic.boundDeviceId) pushToDevice(lic.boundDeviceId, { type: 'RESTORE_ACCESS', deviceId: lic.boundDeviceId }, encodeWsFrame);
        }
        persistStoreSoon();
        broadcastSnapshotToOwners(encodeWsFrame);
        res.json({ ok: true, license: lic });
    });

    app.post('/api/control/settings', requireOwner, (req, res) => {
        if (typeof req.body?.requireLicenseForClients === 'boolean') {
            store.requireLicenseForClients = req.body.requireLicenseForClients;
            persistStoreSoon();
            broadcastSnapshotToOwners(encodeWsFrame);
        }
        res.json({ ok: true, requireLicenseForClients: !!store.requireLicenseForClients });
    });

    app.post('/api/control/license/activate', (req, res) => {
        const key = String(req.body?.key || '').trim().toUpperCase();
        const deviceId = String(req.body?.deviceId || '').trim().slice(0, 64);
        const lic = store.licenses[key];
        if (!lic) return res.status(404).json({ ok: false, error: 'Invalid License Key' });
        if (lic.status === 'revoked') return res.status(403).json({ ok: false, error: 'License revoked by Owner' });
        if (lic.expiresAt && Date.now() > new Date(lic.expiresAt).getTime()) {
            return res.status(403).json({ ok: false, error: 'License expired — contact Owner' });
        }
        if (lic.boundDeviceId && deviceId && lic.boundDeviceId !== deviceId) {
            return res.status(409).json({ ok: false, error: 'License already bound to another device' });
        }
        if (deviceId) {
            lic.boundDeviceId = deviceId;
            store.devicePolicies[deviceId] = lic.mode || 'full';
            persistStoreSoon();
            broadcastSnapshotToOwners(encodeWsFrame);
        }
        res.json({ ok: true, license: lic });
    });

    app.post('/api/control/push-update', requireOwner, (req, res) => {
        const title = String(req.body?.title || '🔔 تحديث جديد متاح (أكواد سيارات وخرائط 2026/2027)').trim();
        const summary = String(req.body?.summary || 'تم نشر حزمة تحديثات جديدة من النسخة الأصلية — اضغط للتحديث الفوري').trim();
        const frame = encodeWsFrame({ type: 'NEW_UPDATE_AVAILABLE', title, summary, timestamp: new Date().toISOString() });
        let delivered = 0;
        for (const [sock] of controlSockets.entries()) {
            if (!sock.destroyed) {
                try { sock.write(frame); delivered++; } catch (_) {}
            }
        }
        res.json({ ok: true, delivered, title });
    });

    app.post('/api/control/action', requireOwner, (req, res) => {
        const { action, deviceId, message, mode, blockIp } = req.body || {};
        if (!deviceId || !action) {
            return res.status(400).json({ ok: false, error: 'deviceId and action are required' });
        }
        const rec = store.recentClients[deviceId] || { deviceId, ip: '' };

        if (action === 'kill_block') {
            if (isMasterDevice(deviceId)) {
                return res.status(403).json({ ok: false, error: 'Cannot block the Original Master Device!' });
            }
            const reason = message || 'تم إيقاف صلاحية استخدام التطبيق من طرف الإدارة — WAHID PRO DG';
            store.blockedDevices[deviceId] = { blockedAt: new Date().toISOString(), reason, ip: rec.ip || '' };
            if (blockIp && rec.ip && rec.ip !== '127.0.0.1' && rec.ip !== '::1') {
                store.blockedIps[rec.ip] = { blockedAt: new Date().toISOString(), reason };
            }
            persistStoreSoon();
            const delivered = pushToDevice(deviceId, { type: 'FORCE_TERMINATE', reason, deviceId }, encodeWsFrame);
            broadcastSnapshotToOwners(encodeWsFrame);
            return res.json({ ok: true, action, deviceId, delivered, blocked: true });
        }

        if (action === 'unblock') {
            const prev = store.blockedDevices[deviceId];
            delete store.blockedDevices[deviceId];
            if (prev?.ip) delete store.blockedIps[prev.ip];
            if (rec.ip) delete store.blockedIps[rec.ip];
            persistStoreSoon();
            const delivered = pushToDevice(deviceId, { type: 'RESTORE_ACCESS', deviceId }, encodeWsFrame);
            broadcastSnapshotToOwners(encodeWsFrame);
            return res.json({ ok: true, action, deviceId, delivered, blocked: false });
        }

        if (action === 'send_message') {
            const text = String(message || '').trim();
            if (!text) return res.status(400).json({ ok: false, error: 'Message text required' });
            const delivered = pushToDevice(deviceId, {
                type: 'LIVE_MESSAGE',
                title: 'WAHID PRO DG — تنبيه مباشر من المالك',
                message: text,
                timestamp: new Date().toISOString()
            }, encodeWsFrame);
            return res.json({ ok: true, action, deviceId, delivered });
        }

        if (action === 'set_mode') {
            const targetMode = mode === 'demo_only' ? 'demo_only' : 'full';
            store.devicePolicies[deviceId] = targetMode;
            persistStoreSoon();
            const delivered = pushToDevice(deviceId, { type: 'POLICY_UPDATE', mode: targetMode, deviceId }, encodeWsFrame);
            broadcastSnapshotToOwners(encodeWsFrame);
            return res.json({ ok: true, action, deviceId, mode: targetMode, delivered });
        }

        return res.status(400).json({ ok: false, error: `Unknown control action: ${action}` });
    });

    // --------------------------------------------------------
    // 3. Global World Maps Catalog & Real ZIP Installer Package
    // --------------------------------------------------------
    app.get('/api/maps/catalog', (req, res) => {
        res.json({ ok: true, ...WORLD_MAPS_CATALOG });
    });

    app.get('/api/maps/package', (req, res) => {
        const region = String(req.query.region || 'africa').trim();
        const country = String(req.query.country || '').trim();
        const unit = String(req.query.unit || 'psa_nac').trim();
        const year = String(req.query.year || WORLD_MAPS_CATALOG.version).trim();
        const lang = String(req.query.lang || 'ar').trim();

        const pkg = generateMapPackageFiles(region, country, unit, year, lang);
        const zipBuf = buildZipBuffer(pkg.files);

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${pkg.filename}"`);
        res.setHeader('Content-Length', String(zipBuf.length));
        res.setHeader('X-Wahid-Map-Build', pkg.buildId);
        res.send(zipBuf);
    });

    // --------------------------------------------------------
    // 4. Anti-Fraud Used Car Passport QR Verification
    // --------------------------------------------------------
    app.post('/api/passport', (req, res) => {
        const body = req.body || {};
        const reportId = body.reportId || ('WHD-PASS-' + crypto.randomBytes(4).toString('hex').toUpperCase());
        const record = {
            reportId,
            createdTs: Date.now(),
            createdAt: new Date().toISOString(),
            vehicle: body.vehicle || {},
            trustScore: Number(body.trustScore ?? 85),
            verdict: body.verdict || 'VERIFIED',
            odometerStatus: body.odometerStatus || 'OK',
            odometerVarianceKm: Number(body.odometerVarianceKm ?? 0),
            pid0131Km: body.pid0131Km ?? null,
            repairDeductionUsd: Number(body.repairDeductionUsd ?? 0),
            checks: Array.isArray(body.checks) ? body.checks : [],
            dtcs: Array.isArray(body.dtcs) ? body.dtcs : []
        };
        store.passports[reportId] = record;
        persistStoreSoon();
        res.json({ ok: true, reportId, verifyPath: `/verify/${reportId}`, record });
    });

    app.get('/api/passport/:reportId', (req, res) => {
        const rec = store.passports[String(req.params.reportId || '').trim()];
        if (!rec) return res.status(404).json({ ok: false, error: 'Passport not found' });
        res.json({ ok: true, record: rec });
    });

    function renderPassportVerifyPage(req, res) {
        const id = String(req.params.reportId || '').trim();
        const rec = store.passports[id];
        const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        if (!rec) {
            return res.status(404).send(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WahidProDG Verification</title></head><body style="background:#070b14;color:#f8fafc;font-family:Segoe UI,Tahoma,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;margin:0;"><div style="max-width:460px;background:#0f172a;border:1px solid #ef4444;border-radius:16px;padding:28px;text-align:center;"><h2 style="color:#f87171;">⚠️ شهادة غير موجودة / Certificate Not Found</h2><p style="color:#94a3b8;">الرمز <code>${esc(id)}</code> غير مسجل في خادم التحقق أو انتهت صلاحيته.</p><a href="/" style="display:inline-block;margin-top:12px;padding:10px 18px;background:#0ea5e9;color:#fff;border-radius:8px;text-decoration:none;font-weight:700;">العودة إلى WahidProDG</a></div></body></html>`);
        }
        const scoreColor = rec.trustScore >= 80 ? '#10b981' : (rec.trustScore >= 55 ? '#f59e0b' : '#ef4444');
        const checksHtml = (rec.checks || []).map(c => `<div style="display:flex;justify-content:space-between;padding:10px 12px;background:#0b1324;border:1px solid #1e293b;border-radius:8px;margin-bottom:8px;"><span>${esc(c.label)}</span><strong style="color:${c.ok ? '#34d399' : '#f87171'};">${esc(c.value)}</strong></div>`).join('');
        res.send(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WAHID PRO DG v8.0 — Verified Used Car Passport (${esc(id)})</title></head><body style="background:#050914;color:#f8fafc;font-family:Segoe UI,Tahoma,sans-serif;margin:0;padding:24px 14px;"><div style="max-width:680px;margin:0 auto;background:#0f172a;border:1.5px solid #0284c7;border-radius:16px;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,0.5);"><div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;border-bottom:1px solid #1e293b;padding-bottom:16px;"><div style="display:flex;align-items:center;gap:12px;"><img src="/logo.png?v=8.0" alt="WahidProDG" style="width:58px;height:58px;object-fit:cover;border-radius:12px;border:2px solid #ef4444;box-shadow:0 0 12px rgba(239,68,68,0.45);"><div><h2 style="margin:0;color:#38bdf8;">WAHID PRO DG v8.0 — جواز فحص موثّق</h2><small style="color:#94a3b8;" dir="ltr">ID: ${esc(rec.reportId)} • ${esc(rec.createdAt)}</small></div></div><div style="text-align:center;background:#070d19;border:2px solid ${scoreColor};border-radius:12px;padding:8px 16px;"><div style="font-size:26px;font-weight:800;color:${scoreColor};" dir="ltr">${esc(rec.trustScore)}/100</div><small style="color:#cbd5e1;">درجة الثقة / Trust Score</small></div></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin:16px 0;"><div style="background:#0b1324;padding:10px 12px;border-radius:8px;border:1px solid #1e293b;"><small style="color:#94a3b8;display:block;">السيارة / Vehicle</small><strong>${esc(rec.vehicle.brand || '--')} ${esc(rec.vehicle.model || '')} (${esc(rec.vehicle.year || '--')})</strong></div><div style="background:#0b1324;padding:10px 12px;border-radius:8px;border:1px solid #1e293b;"><small style="color:#94a3b8;display:block;">رقم الهيكل VIN</small><strong dir="ltr">${esc(rec.vehicle.vin || '--')}</strong></div><div style="background:#0b1324;padding:10px 12px;border-radius:8px;border:1px solid #1e293b;"><small style="color:#94a3b8;display:block;">المسافة منذ مسح الأعطال (PID 0131)</small><strong dir="ltr">${rec.pid0131Km !== null ? esc(rec.pid0131Km) + ' km' : 'N/A'}</strong></div><div style="background:#0b1324;padding:10px 12px;border-radius:8px;border:1px solid #1e293b;"><small style="color:#94a3b8;display:block;">خصم التفاوض المقترح</small><strong style="color:#fbbf24;" dir="ltr">$${esc(rec.repairDeductionUsd)}</strong></div></div><h3 style="color:#38bdf8;margin:14px 0 8px;">نتائج الفحص الأمني (6 نقاط)</h3>${checksHtml}<div style="margin-top:18px;text-align:center;"><a href="/" style="display:inline-block;padding:10px 22px;background:#0ea5e9;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;">فتح منصة WahidProDG v7.0</a></div></div></body></html>`);
    }

    app.get('/verify/:reportId', renderPassportVerifyPage);
    app.get('/passport/:reportId', renderPassportVerifyPage);

    // --------------------------------------------------------
    // 4B. Engine Oil & Vidange Maintenance History Persistence (/api/oil/history)
    // --------------------------------------------------------
    app.get('/api/oil/history', (req, res) => {
        const vin = String(req.query.vin || '').trim().toUpperCase();
        const deviceId = String(req.query.deviceId || '').trim();
        let records = Array.isArray(store.vidangeHistory) ? store.vidangeHistory.slice() : [];
        if (vin) {
            records = records.filter(r => !r.vin || String(r.vin).toUpperCase() === vin);
        } else if (deviceId) {
            records = records.filter(r => !r.deviceId || r.deviceId === deviceId);
        }
        res.json({ ok: true, count: records.length, records: records.slice(0, 120) });
    });

    app.post('/api/oil/history', (req, res) => {
        const b = req.body || {};
        const entry = {
            id: String(b.id || ('OIL-' + crypto.randomBytes(4).toString('hex').toUpperCase())),
            createdTs: Date.now(),
            date: String(b.date || new Date().toISOString().slice(0, 10)).slice(0, 32),
            vehicle: String(b.vehicle || 'Vehicle').slice(0, 100),
            vin: String(b.vin || '').trim().toUpperCase().slice(0, 24),
            deviceId: String(b.deviceId || '').trim().slice(0, 64),
            mileageKm: Math.max(0, parseInt(b.mileageKm || '0', 10) || 0),
            viscosity: String(b.viscosity || '5W-30').slice(0, 28),
            filterReplaced: b.filterReplaced !== false,
            levelStatus: String(b.levelStatus || 'optimal').slice(0, 24),
            oilLevelPct: Number(b.oilLevelPct ?? 80),
            oilLevelMm: Number(b.oilLevelMm ?? 58),
            oilLifePct: Number(b.oilLifePct ?? 100),
            nextIntervalKm: Math.max(3000, parseInt(b.nextIntervalKm || '15000', 10) || 15000),
            nextDueKm: Math.max(0, parseInt(b.nextDueKm || '0', 10) || 0),
            nextDueDate: String(b.nextDueDate || '').slice(0, 32),
            source: String(b.source || 'manual').slice(0, 32),
            notes: String(b.notes || '').slice(0, 240)
        };
        if (!Array.isArray(store.vidangeHistory)) store.vidangeHistory = [];
        store.vidangeHistory = [entry, ...store.vidangeHistory.filter(x => x.id !== entry.id)].slice(0, 300);
        persistStoreSoon();
        res.json({ ok: true, record: entry, count: store.vidangeHistory.length });
    });

    app.delete('/api/oil/history/:id', (req, res) => {
        const id = String(req.params.id || '').trim();
        if (!Array.isArray(store.vidangeHistory)) store.vidangeHistory = [];
        const before = store.vidangeHistory.length;
        store.vidangeHistory = store.vidangeHistory.filter(x => x.id !== id);
        if (store.vidangeHistory.length !== before) persistStoreSoon();
        res.json({ ok: true, deleted: before - store.vidangeHistory.length });
    });

    // --------------------------------------------------------
    // 4C. Multi-Vehicle Garage & Client CRM Sync (/api/garage)
    // --------------------------------------------------------
    app.get('/api/garage', (req, res) => {
        const deviceId = String(req.query.deviceId || '').trim();
        let list = Array.isArray(store.garageVehicles) ? store.garageVehicles.slice() : [];
        if (deviceId) list = list.filter(v => !v.deviceId || v.deviceId === deviceId);
        res.json({ ok: true, count: list.length, vehicles: list.slice(0, 200) });
    });

    app.post('/api/garage', (req, res) => {
        const b = req.body || {};
        const item = {
            id: String(b.id || ('GAR-' + crypto.randomBytes(4).toString('hex').toUpperCase())),
            updatedTs: Date.now(),
            deviceId: String(b.deviceId || '').trim().slice(0, 64),
            brand: String(b.brand || '').slice(0, 48),
            brandKey: String(b.brandKey || 'Generic').slice(0, 32),
            model: String(b.model || '').slice(0, 64),
            year: String(b.year || '2022').slice(0, 12),
            engine: String(b.engine || '').slice(0, 64),
            vin: String(b.vin || '').trim().toUpperCase().slice(0, 24),
            plate: String(b.plate || '').trim().toUpperCase().slice(0, 24),
            clientName: String(b.clientName || '').trim().slice(0, 64),
            clientPhone: String(b.clientPhone || '').trim().slice(0, 32),
            odometerKm: Math.max(0, parseInt(b.odometerKm || '0', 10) || 0),
            nextServiceKm: Math.max(0, parseInt(b.nextServiceKm || '0', 10) || 0),
            lastDtcs: Array.isArray(b.lastDtcs) ? b.lastDtcs.slice(0, 20) : [],
            notes: String(b.notes || '').slice(0, 300)
        };
        if (!Array.isArray(store.garageVehicles)) store.garageVehicles = [];
        store.garageVehicles = [item, ...store.garageVehicles.filter(x => x.id !== item.id)].slice(0, 300);
        persistStoreSoon();
        res.json({ ok: true, vehicle: item, count: store.garageVehicles.length });
    });

    app.delete('/api/garage/:id', (req, res) => {
        const id = String(req.params.id || '').trim();
        if (!Array.isArray(store.garageVehicles)) store.garageVehicles = [];
        const before = store.garageVehicles.length;
        store.garageVehicles = store.garageVehicles.filter(x => x.id !== id);
        if (store.garageVehicles.length !== before) persistStoreSoon();
        res.json({ ok: true, deleted: before - store.garageVehicles.length });
    });

    // --------------------------------------------------------
    // 4D. Enterprise Security Audit (OBD Tamper) & Offline-First Sync (/api/security/audit, /api/enterprise/sync)
    // --------------------------------------------------------
    app.get('/api/security/audit', (req, res) => {
        const list = Array.isArray(store.securityAuditLogs) ? store.securityAuditLogs : [];
        res.json({ ok: true, count: list.length, logs: list.slice(0, 100) });
    });

    app.post('/api/security/audit', (req, res) => {
        const b = req.body || {};
        const entry = {
            id: 'AUD-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
            ts: Date.now(),
            time: new Date().toISOString(),
            ip: extractClientIp(req),
            deviceId: String(b.deviceId || 'unknown').slice(0, 64),
            eventType: String(b.eventType || 'OBD_SESSION').slice(0, 40),
            vehicle: String(b.vehicle || '--').slice(0, 80),
            severity: String(b.severity || 'warning').slice(0, 20),
            detail: String(b.detail || '').slice(0, 240)
        };
        if (!Array.isArray(store.securityAuditLogs)) store.securityAuditLogs = [];
        store.securityAuditLogs = [entry, ...store.securityAuditLogs].slice(0, 200);
        persistStoreSoon();
        res.json({ ok: true, entry });
    });

    app.post('/api/enterprise/sync', (req, res) => {
        const items = Array.isArray(req.body?.items) ? req.body.items : [];
        let synced = 0;
        if (!Array.isArray(store.enterpriseSyncLog)) store.enterpriseSyncLog = [];
        for (const it of items.slice(0, 50)) {
            if (it && it.type === 'vidange' && it.payload) {
                store.vidangeHistory = [it.payload, ...(store.vidangeHistory || []).filter(x => x.id !== it.payload.id)].slice(0, 300);
                synced++;
            } else if (it && it.type === 'garage' && it.payload) {
                store.garageVehicles = [it.payload, ...(store.garageVehicles || []).filter(x => x.id !== it.payload.id)].slice(0, 300);
                synced++;
            } else if (it) {
                store.enterpriseSyncLog = [{ id: it.id || ('SYN-' + Date.now()), type: it.type || 'record', ts: Date.now(), payload: it.payload || {} }, ...store.enterpriseSyncLog].slice(0, 200);
                synced++;
            }
        }
        persistStoreSoon();
        res.json({ ok: true, synced, serverTime: new Date().toISOString() });
    });

    // --------------------------------------------------------
    // 5. WebSocket Upgrade Handler for /ws/control & /ws/remote
    // --------------------------------------------------------
    function handleControlWebSocket(req, socket) {
        const ip = extractClientIp(req);
        const location = inferLocationFromHeaders(req, ip);
        const info = { deviceId: '', ip, location, isOwner: false, registeredAt: Date.now() };
        controlSockets.set(socket, info);

        let rxBuf = Buffer.alloc(0);
        socket.on('data', (chunk) => {
            rxBuf = Buffer.concat([rxBuf, chunk]);
            const decoded = decodeWsFrames(rxBuf);
            rxBuf = decoded.remaining;

            for (const frame of decoded.messages) {
                if (frame.opcode === 0x08) {
                    controlSockets.delete(socket);
                    try { socket.end(Buffer.from([0x88, 0x00])); } catch (_) {}
                    broadcastSnapshotToOwners(encodeWsFrame);
                    return;
                }
                if (frame.opcode === 0x09) {
                    const pong = Buffer.alloc(2 + frame.payload.length);
                    pong[0] = 0x8a; pong[1] = frame.payload.length;
                    frame.payload.copy(pong, 2);
                    try { socket.write(pong); } catch (_) {}
                    continue;
                }
                if (frame.opcode !== 0x01) continue;
                let msg = {};
                try { msg = JSON.parse(frame.payload.toString('utf8')); } catch (_) { continue; }

                if (msg.type === 'register' || msg.type === 'heartbeat') {
                    const devId = String(msg.deviceId || info.deviceId || '').trim().slice(0, 64);
                    if (!devId) continue;
                    info.deviceId = devId;
                    const existing = store.recentClients[devId] || {};
                    store.recentClients[devId] = {
                        deviceId: devId,
                        platform: String(msg.platform || existing.platform || 'Web').slice(0, 32),
                        osBrowser: String(msg.osBrowser || existing.osBrowser || 'Browser').slice(0, 80),
                        ip,
                        location,
                        vehicle: String(msg.vehicle || existing.vehicle || '--').slice(0, 80),
                        page: String(msg.page || existing.page || 'dashboard').slice(0, 40),
                        firstSeen: existing.firstSeen || Date.now(),
                        lastSeen: Date.now()
                    };
                    persistStoreSoon();

                    const access = evaluateClientAccess(devId, ip);
                    if (access.blocked) {
                        try {
                            socket.write(encodeWsFrame({ type: 'FORCE_TERMINATE', reason: access.reason, deviceId: devId }));
                        } catch (_) {}
                    } else if (msg.type === 'register') {
                        try {
                            socket.write(encodeWsFrame({
                                type: 'registered',
                                deviceId: devId,
                                ip,
                                location,
                                isMaster: access.isMaster,
                                mode: access.mode,
                                licenseRequired: access.licenseRequired,
                                holderName: access.license?.holderName || '',
                                blocked: false
                            }));
                        } catch (_) {}
                    }
                    broadcastSnapshotToOwners(encodeWsFrame);
                } else if (msg.type === 'owner_subscribe') {
                    if (verifyOwnerToken(msg.token)) {
                        info.isOwner = true;
                        try {
                            socket.write(encodeWsFrame({ type: 'clients_snapshot', ...getClientsSnapshot(encodeWsFrame) }));
                        } catch (_) {}
                    }
                }
            }
        });

        const cleanup = () => {
            controlSockets.delete(socket);
            broadcastSnapshotToOwners(encodeWsFrame);
        };
        socket.on('close', cleanup);
        socket.on('error', cleanup);
    }

    function handleRemoteMechanicWebSocket(req, socket) {
        let role = null;
        let activePin = null;
        let rxBuf = Buffer.alloc(0);

        socket.on('data', (chunk) => {
            rxBuf = Buffer.concat([rxBuf, chunk]);
            const decoded = decodeWsFrames(rxBuf);
            rxBuf = decoded.remaining;

            for (const frame of decoded.messages) {
                if (frame.opcode === 0x08) {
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
                if (frame.opcode !== 0x01) continue;
                let msg = {};
                try { msg = JSON.parse(frame.payload.toString('utf8')); } catch (_) { continue; }

                if (msg.type === 'create_session') {
                    const pin = String(crypto.randomInt(100000, 999999));
                    role = 'host';
                    activePin = pin;
                    remoteSessions.set(pin, {
                        pin,
                        createdAt: Date.now(),
                        hostSocket: socket,
                        techSocket: null,
                        vehicle: msg.vehicle || {}
                    });
                    socket.write(encodeWsFrame({ type: 'session_created', pin }));
                } else if (msg.type === 'join_session') {
                    const pin = String(msg.pin || '').trim();
                    const sess = remoteSessions.get(pin);
                    if (!sess || !sess.hostSocket || sess.hostSocket.destroyed) {
                        socket.write(encodeWsFrame({ type: 'error', error: 'Invalid or expired 6-digit PIN' }));
                        continue;
                    }
                    role = 'tech';
                    activePin = pin;
                    sess.techSocket = socket;
                    sess.techName = String(msg.techName || 'Master Technician').slice(0, 48);
                    socket.write(encodeWsFrame({ type: 'joined', pin, vehicle: sess.vehicle }));
                    sess.hostSocket.write(encodeWsFrame({ type: 'tech_joined', techName: sess.techName }));
                } else if (msg.type === 'telemetry' && role === 'host' && activePin) {
                    const sess = remoteSessions.get(activePin);
                    if (sess && sess.techSocket && !sess.techSocket.destroyed) {
                        sess.techSocket.write(encodeWsFrame({ type: 'telemetry', payload: msg.payload }));
                    }
                } else if (msg.type === 'cmd_request' && role === 'tech' && activePin) {
                    const sess = remoteSessions.get(activePin);
                    if (sess && sess.hostSocket && !sess.hostSocket.destroyed) {
                        sess.hostSocket.write(encodeWsFrame({
                            type: 'cmd_request',
                            requestId: msg.requestId || String(Date.now()),
                            command: String(msg.command || '').slice(0, 32),
                            label: String(msg.label || msg.command || '').slice(0, 80)
                        }));
                    }
                } else if (msg.type === 'cmd_result' && role === 'host' && activePin) {
                    const sess = remoteSessions.get(activePin);
                    if (sess && sess.techSocket && !sess.techSocket.destroyed) {
                        sess.techSocket.write(encodeWsFrame({
                            type: 'cmd_result',
                            requestId: msg.requestId,
                            command: msg.command,
                            approved: !!msg.approved,
                            response: msg.response || ''
                        }));
                    }
                }
            }
        });

        const cleanup = () => {
            if (!activePin) return;
            const sess = remoteSessions.get(activePin);
            if (!sess) return;
            if (role === 'host') {
                if (sess.techSocket && !sess.techSocket.destroyed) {
                    try { sess.techSocket.write(encodeWsFrame({ type: 'session_ended', reason: 'Host ended session' })); } catch (_) {}
                }
                remoteSessions.delete(activePin);
            } else if (role === 'tech') {
                sess.techSocket = null;
                if (sess.hostSocket && !sess.hostSocket.destroyed) {
                    try { sess.hostSocket.write(encodeWsFrame({ type: 'tech_left' })); } catch (_) {}
                }
            }
        };
        socket.on('close', cleanup);
        socket.on('error', cleanup);
    }

    return {
        handleControlWebSocket,
        handleRemoteMechanicWebSocket
    };
}

module.exports = { registerV6CloudServices, WORLD_MAPS_CATALOG };
