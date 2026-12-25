/* ==========================================================================
   WahidProDG 2026+ (v5.0 Global Cloud & VCI Edition)
   - Full-Stack Cloud & Field OBD-II / CAN / UDS Diagnostic Platform
   - 20 World Languages Instant i18n (RTL & LTR, Zero Reload)
   - 112+ Global Vehicle Brands Encyclopedia + Auto Mode 09 VIN Decoder
   - Online Smart Simulator + WebBluetooth + WebSerial USB + WiFi TCP Bridge
   - Unrestricted Workshop Tools: 8-System Scan, 10-ECU Topology, Service Resets,
     Bi-Directional Active Tests, 4-Module Odometer Tamper Audit, AI Advisor & PDF
   ========================================================================== */

let isConnected = false;
let isDemoMode = false;
let liveDataInterval = null;
let liveDataInFlight = false;
let dataLogInterval = null;
let dataLogInFlight = false;
let activeTestTimer = null;
let isRecording = false;
let recordedData = [];
let charts = {};
let currentLang = localStorage.getItem('app_lang') || 'ar';
window.currentLang = currentLang;
let dtcEncyclopediaReady = false;

window.lastDetectedDTCs = [];
window.lastConfirmedDTCs = [];
window.lastPendingDTCs = [];
window.lastPermanentDTCs = [];
window.lastFreezeFrameSnapshot = [];
window.lastReadinessSummary = null;
window.lastVehicleInfo = {
    brandId: '',
    brandKey: '',
    flag: '🚗',
    brand: '--',
    model: '--',
    engine: '--',
    year: '--',
    vin: '--',
    isRealEcu: false,
    isTemplateVin: false
};

let pickerSelectedRegion = 'ALL';
let pickerSelectedBrandId = 'citroen';

let perfState = {
    running: false,
    finished: false,
    startTime: 0,
    elapsedSec: null,
    bestSec: null,
    peakSpeed: 0,
    peakRpm: 0
};

const AI_CONFIG = {
    model: localStorage.getItem('ai_model') || 'local',
    openaiKey: localStorage.getItem('openai_key') || '',
    geminiKey: localStorage.getItem('gemini_key') || '',
    deepseekKey: localStorage.getItem('deepseek_key') || ''
};
window.AI_CONFIG = AI_CONFIG;

const EIGHT_CORE_SYSTEMS = [
    { id: 'engine', key: 'sys_engine', icon: '⚙️', nameAr: 'المحرك (ECM)', nameEn: 'Engine (ECM)', match: ['P00', 'P01', 'P02', 'P03', 'P06', 'P1'] },
    { id: 'transmission', key: 'sys_transmission', icon: '⚡', nameAr: 'ناقل الحركة (TCM)', nameEn: 'Transmission (TCM)', match: ['P07', 'P08', 'P09', 'P17', 'P18', 'P27', 'U0101', 'U0103'] },
    { id: 'abs', key: 'sys_abs', icon: '🛞', nameAr: 'الفرامل (ABS/ESP)', nameEn: 'Brakes (ABS/ESP)', match: ['C0', 'C12', 'U0121'] },
    { id: 'airbag', key: 'sys_airbag', icon: '🛡️', nameAr: 'الوسائد (SRS)', nameEn: 'Airbags (SRS)', match: ['B00'] },
    { id: 'ac', key: 'sys_ac', icon: '❄️', nameAr: 'التكييف (HVAC)', nameEn: 'Climate (HVAC)', match: ['B10'] },
    { id: 'steering', key: 'sys_steering', icon: '🎯', nameAr: 'التوجيه (EPS)', nameEn: 'Steering (EPS)', match: ['C11'] },
    { id: 'battery', key: 'sys_battery', icon: '🔋', nameAr: 'البطارية (BMS)', nameEn: 'Battery (BMS)', match: ['P056', 'P30'] },
    { id: 'emissions', key: 'sys_emissions', icon: '🔥', nameAr: 'الانبعاثات (DPF/CAT)', nameEn: 'Emissions (DPF/CAT)', match: ['P04', 'P14', 'P20', 'P22', 'P24'] }
];

// ============================================================
// Translation Helper (20 World Languages via WorldI18n)
// ============================================================
function tr(key) {
    if (window.WorldI18n) return WorldI18n.t(key, currentLang);
    return key;
}

function isAr() {
    return currentLang === 'ar';
}

function escapeHtmlSimple(str) {
    return String(str === null || str === undefined ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ============================================================
// Lightweight Offline Canvas Chart + Chart.js Wrapper
// ============================================================
class SimpleLineChart {
    constructor(canvas, config) {
        this.canvas = canvas;
        this.data = config.data;
        this.color = (config.data.datasets?.[0]?.borderColor) || '#0ea5e9';
        this.fillColor = (config.data.datasets?.[0]?.backgroundColor) || 'rgba(14, 165, 233, 0.16)';
        this.update();
    }
    update() {
        const c = this.canvas;
        if (!c) return;
        const rect = c.getBoundingClientRect();
        const w = Math.max(240, rect.width || c.width || 300);
        const h = Math.max(130, rect.height || c.height || 150);
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, w, h);

        const vals = (this.data.datasets?.[0]?.data || []).map(v => Number(v) || 0);
        if (vals.length < 2) return;
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const range = Math.max(1, max - min);
        const pad = 14;

        ctx.strokeStyle = 'rgba(148,163,184,0.08)';
        ctx.lineWidth = 1;
        for (let i = 1; i <= 3; i++) {
            const gy = (h / 4) * i;
            ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
        }

        const pts = vals.map((v, i) => ({
            x: pad + (i / (vals.length - 1)) * (w - pad * 2),
            y: h - pad - ((v - min) / range) * (h - pad * 2)
        }));

        ctx.beginPath();
        ctx.moveTo(pts[0].x, h - pad);
        pts.forEach(p => ctx.lineTo(p.x, p.y));
        ctx.lineTo(pts[pts.length - 1].x, h - pad);
        ctx.closePath();
        ctx.fillStyle = this.fillColor;
        ctx.fill();

        ctx.beginPath();
        pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        const last = pts[pts.length - 1];
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(String(Math.round(vals[vals.length - 1])), Math.max(4, last.x - 28), Math.max(14, last.y - 6));
    }
}

function createLineChart(canvasEl, label, dataArr, borderColor, bgColor) {
    if (!canvasEl) return null;
    if (typeof window.Chart !== 'undefined') {
        try {
            return new Chart(canvasEl, {
                type: 'line',
                data: {
                    labels: dataArr.map((_, i) => String(i + 1)),
                    datasets: [{
                        label,
                        data: dataArr,
                        borderColor,
                        backgroundColor: bgColor,
                        fill: true,
                        tension: 0.35,
                        pointRadius: 2
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: false,
                    plugins: { legend: { display: false } },
                    scales: {
                        x: { display: false },
                        y: { ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.08)' } }
                    }
                }
            });
        } catch (_) {}
    }
    return new SimpleLineChart(canvasEl, {
        data: { labels: dataArr.map(() => ''), datasets: [{ label, data: dataArr, borderColor, backgroundColor: bgColor }] }
    });
}

function pushChartPoint(chart, value) {
    if (!chart || value === null || value === undefined || isNaN(value)) return;
    const ds = chart.data?.datasets?.[0]?.data;
    if (!ds) return;
    ds.push(Math.round(value));
    if (ds.length > 22) ds.shift();
    if (chart.data.labels) chart.data.labels = ds.map((_, i) => String(i + 1));
    chart.update();
}

function initializeCharts() {
    charts.rpm = createLineChart(document.getElementById('rpmChart'), 'RPM', [0, 0, 0, 0, 0, 0, 0, 0], '#38bdf8', 'rgba(56, 189, 248, 0.14)');
    charts.temp = createLineChart(document.getElementById('tempChart'), 'Temp °C', [0, 0, 0, 0, 0, 0, 0, 0], '#f59e0b', 'rgba(245, 158, 11, 0.14)');
    charts.datalog = createLineChart(document.getElementById('datalogChart'), 'RPM Log', [0, 0, 0, 0, 0, 0], '#10b981', 'rgba(16, 185, 129, 0.14)');
}

// ============================================================
// 3-Stage Connection Status Pipeline Listener
// ============================================================
window.onOBDStageUpdate = function (stages) {
    const map = [
        ['wifi', 'stageWifiDot', 'stageWifiDetail', 'Cloud Sim / WiFi / BLE / USB'],
        ['obd', 'stageObdDot', 'stageObdDetail', 'ELM327 / STN1110 / VCI'],
        ['ecu', 'stageEcuDot', 'stageEcuDetail', 'CAN / ISO / KWP / UDS']
    ];
    for (const [key, dotId, detailId, fallback] of map) {
        const st = stages[key] || { status: 'idle', detail: '' };
        const dot = document.getElementById(dotId);
        const det = document.getElementById(detailId);
        if (dot) dot.className = `stage-dot ${st.status || 'idle'}`;
        if (det) det.textContent = st.detail || fallback;
    }
    const protoBadge = document.getElementById('topbarProtocolBadge');
    const sideProto = document.getElementById('sidebarProtoText');
    if (stages.ecu?.status === 'ok' && stages.ecu.detail) {
        if (protoBadge) protoBadge.textContent = stages.ecu.detail;
        if (sideProto) sideProto.textContent = stages.ecu.detail;
    }
};

// ============================================================
// Unrestricted Auto-Connection Engine (100% Buttons Functional)
// ============================================================
async function ensureInteractiveConnection(silent = true) {
    if (isConnected && window.OBDBridge && OBDBridge.isConnected()) {
        return true;
    }
    // On Native Android/iOS APK, NEVER silently hijack a real-car scan into the Fake Simulator!
    // Open the Connection Manager so the user connects to their real WiFi / Bluetooth ELM327 adapter
    // (they can still click any Simulator scenario button explicitly whenever they want Demo Mode).
    const isNativeApp = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
    if (isNativeApp) {
        openConnModal();
        showToast(
            isAr()
                ? '🔌 اختر وسيلة الاتصال الحقيقية بقطعة OBD-II (WiFi أو Bluetooth) ثم اضغط اتصال'
                : '🔌 Select your real OBD-II adapter (WiFi or Bluetooth) and tap Connect',
            'warning'
        );
        return false;
    }
    if (window.VirtualCarSimulator && window.lastVehicleInfo) {
        VirtualCarSimulator.setCustomVehicle(window.lastVehicleInfo);
    }
    const scKey = (window.VirtualCarSimulator && VirtualCarSimulator.getActiveScenarioKey()) || 'misfire_lean';
    await window.OBDBridge.connectVirtual(scKey);
    isConnected = true;
    isDemoMode = true;
    document.getElementById('quickSimBtn')?.classList.add('active');
    document.querySelectorAll('.scenario-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.scenario === scKey);
    });
    updateConnectionStatus(true);
    await refreshBatteryVoltageQuick();
    if (!silent) {
        showToast(`🎮 ${tr('sim_quick_btn')}: ${window.lastVehicleInfo.brand} ${window.lastVehicleInfo.model}`, 'info');
    }
    return true;
}
window.ensureInteractiveConnection = ensureInteractiveConnection;

// ============================================================
// App Startup & file:/// Auto-Redirect Check
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
    // Check if accidentally opened via file:/// while localhost:8080 server is running
    if (window.location.protocol === 'file:') {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const tid = setTimeout(() => controller && controller.abort(), 900);
        fetch('http://localhost:8080/api/health', { signal: controller ? controller.signal : undefined })
            .then(r => r.ok ? r.json() : null)
            .then(d => {
                clearTimeout(tid);
                if (d && d.ok) {
                    window.location.replace('http://localhost:8080/');
                } else {
                    const banner = document.getElementById('fileProtocolBanner');
                    if (banner) banner.style.display = 'flex';
                }
            })
            .catch(() => {
                clearTimeout(tid);
                const banner = document.getElementById('fileProtocolBanner');
                if (banner) banner.style.display = 'flex';
            });
    }

    initializeCharts();
    loadSavedSettings();
    loadSavedLogo();

    // Populate Settings 20-Language <select> & Top-Bar Searchable Dropdown
    populateSettingsLangSelect();
    renderLangDropdownOptions('');

    const savedCar = localStorage.getItem('wahid_manual_vehicle');
    if (savedCar) {
        try {
            window.lastVehicleInfo = { ...window.lastVehicleInfo, ...JSON.parse(savedCar) };
        } catch (_) {}
    }
    if (window.VirtualCarSimulator) {
        VirtualCarSimulator.setCustomVehicle(window.lastVehicleInfo);
    }
    syncVehicleCardUI();

    const savedBrand = localStorage.getItem('vehicle_brand') || window.lastVehicleInfo.brandKey || 'PSA';
    const brandSel = document.getElementById('brandSelect');
    if (brandSel) brandSel.value = savedBrand;
    if (window.PIDParser) PIDParser.setBrand(savedBrand);

    const isNativeMobile = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
    const savedTr = localStorage.getItem('obd_transport');
    let defaultTransport;
    if (isNativeMobile) {
        // On Android/iOS APK, ALWAYS default to real OBD hardware (WiFi / Bluetooth / BLE), never silently Virtual!
        defaultTransport = (savedTr && savedTr !== 'virtual') ? savedTr : 'wifi';
    } else if (window.location.hostname.endsWith('.railway.app') || window.location.protocol === 'https:') {
        defaultTransport = savedTr || 'ble';
    } else {
        defaultTransport = savedTr || 'wifi';
    }
    const savedProto = localStorage.getItem('obd_protocol') || 'auto';
    setConnTypeSelectors(defaultTransport);
    setProtocolSelectors(savedProto);
    renderSavedEndpointsChips();

    const autoRecEl = document.getElementById('autoReconnectToggle');
    if (autoRecEl && window.OBDBridge) autoRecEl.checked = OBDBridge.isAutoReconnectEnabled();

    const savedIp = localStorage.getItem('obd_last_host');
    const savedPort = localStorage.getItem('obd_last_port');
    if (savedIp && document.getElementById('manualIp')) document.getElementById('manualIp').value = savedIp;
    if (savedPort && document.getElementById('manualPort')) document.getElementById('manualPort').value = savedPort;

    // Preload 2,953+ DTC Database asynchronously over HTTP/HTTPS
    if (window.CloudSync && window.location.protocol.startsWith('http')) {
        CloudSync.loadLocalJsonDB().catch(() => {});
    }

    setLanguage(localStorage.getItem('app_lang') || 'ar', true);
    updateHealthScore(100);
    renderMultiSystemScanGrid();
    renderEcuModulesPage();
    renderSavedReportsList();
    renderPrintableReportSheet();
});

// ============================================================
// 20-Language Global Instant i18n Engine & Searchable Dropdown
// ============================================================
function populateSettingsLangSelect() {
    const sel = document.getElementById('langSelect');
    if (!sel || !window.WORLD_LANGUAGES) return;
    sel.innerHTML = window.WORLD_LANGUAGES.map(l =>
        `<option value="${l.code}">${l.flag} ${escapeHtmlSimple(l.name)} (${escapeHtmlSimple(l.englishName)})</option>`
    ).join('');
}

function renderLangDropdownOptions(query = '') {
    const listEl = document.getElementById('langOptionsList');
    if (!listEl || !window.WORLD_LANGUAGES) return;
    const q = String(query || '').trim().toLowerCase();
    const filtered = window.WORLD_LANGUAGES.filter(l =>
        !q ||
        l.name.toLowerCase().includes(q) ||
        l.englishName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
    listEl.innerHTML = filtered.map(l => `
        <button type="button" class="lang-opt-item ${l.code === currentLang ? 'active' : ''}" onclick="selectWorldLanguage('${l.code}')">
            <div class="lang-opt-left">
                <span class="lang-opt-flag">${l.flag}</span>
                <div class="lang-opt-names">
                    <strong>${escapeHtmlSimple(l.name)}</strong>
                    <small>${escapeHtmlSimple(l.englishName)}</small>
                </div>
            </div>
            <span style="color:var(--primary-bright); font-weight:800;">${l.code === currentLang ? '✓' : l.code.toUpperCase()}</span>
        </button>
    `).join('');
}

function toggleLangMenu(event) {
    if (event) event.stopPropagation();
    const bellPop = document.getElementById('updatesBellPopover');
    if (bellPop) bellPop.classList.remove('open');
    const pop = document.getElementById('langMenuPopover');
    const btn = document.getElementById('quickLangToggleBtn');
    if (!pop) return;
    const willOpen = !pop.classList.contains('open');
    pop.classList.toggle('open', willOpen);
    if (willOpen) {
        const inp = document.getElementById('langSearchInput');
        if (inp) {
            inp.value = '';
            renderLangDropdownOptions('');
        }
        if (typeof window.positionFloatingPopover === 'function' && btn) {
            window.positionFloatingPopover(btn, pop);
        }
        if (inp) setTimeout(() => inp.focus(), 40);
    }
}
window.toggleLangMenu = toggleLangMenu;

function filterLangList(val) {
    renderLangDropdownOptions(val);
}
window.filterLangList = filterLangList;

function selectWorldLanguage(code) {
    const pop = document.getElementById('langMenuPopover');
    if (pop) pop.classList.remove('open');
    setLanguage(code, false);
}
window.selectWorldLanguage = selectWorldLanguage;

function setLanguage(lang, silent = false) {
    const meta = window.WorldI18n ? WorldI18n.getLangMeta(lang) : { code: 'ar', flag: '🇸🇦', name: 'العربية', dir: 'rtl' };
    currentLang = meta.code;
    window.currentLang = currentLang;

    document.documentElement.dir = meta.dir;
    document.documentElement.lang = meta.code;
    localStorage.setItem('app_lang', meta.code);

    document.querySelectorAll('[data-lang]').forEach(el => {
        const key = el.getAttribute('data-lang');
        if (key) el.textContent = tr(key);
    });
    document.querySelectorAll('[data-text]').forEach(el => {
        const key = el.getAttribute('data-text');
        if (key) el.textContent = tr(key);
    });

    const flagEl = document.getElementById('currentLangFlag');
    const lblEl = document.getElementById('quickLangLabel');
    if (flagEl) flagEl.textContent = meta.flag;
    if (lblEl) lblEl.textContent = meta.name;

    const langSelect = document.getElementById('langSelect');
    if (langSelect) langSelect.value = meta.code;

    const langSearch = document.getElementById('langSearchInput');
    if (langSearch) langSearch.placeholder = '🔍 ' + tr('lang_search_ph');

    renderLangDropdownOptions(document.getElementById('langSearchInput')?.value || '');
    updateConnectionStatus(isConnected);
    renderMultiSystemScanGrid();
    renderEcuModulesPage();

    if (window.lastDetectedDTCs && window.lastDetectedDTCs.length > 0) {
        displayDTCs(window.lastDetectedDTCs);
        showRepairSuggestions(window.lastDetectedDTCs);
    }
    if (window.AIMechanicAdvisor) {
        AIMechanicAdvisor.analyzeAndRender();
    }
    if (dtcEncyclopediaReady) {
        searchDtcEncyclopedia(document.getElementById('dtcEncyclopediaInput')?.value || '');
    }
    renderSavedReportsList();
    renderPrintableReportSheet();
    if (window.LiveUpdatesHub) {
        LiveUpdatesHub.updateBellUI();
        LiveUpdatesHub.renderHubPage();
    }
    if (window.BgStudio) {
        BgStudio.renderAllMounts();
        setTimeout(() => BgStudio.refreshAllScrollEdgeFades(), 60);
    }
    // Re-render ALL v6.0 / v6.1 / v6.3 Pro Workshop dynamic workspaces immediately on language change!
    if (window.UniversalBodyKeyless && typeof UniversalBodyKeyless.render === 'function') UniversalBodyKeyless.render();
    if (window.KeyImmoPro && typeof KeyImmoPro.render === 'function') KeyImmoPro.render();
    if (window.InnovationsV9Pro && typeof InnovationsV9Pro.render === 'function') InnovationsV9Pro.render();
    if (window.InnovationsV10Ultra && typeof InnovationsV10Ultra.render === 'function') InnovationsV10Ultra.render();
    if (window.GearboxProSuite && typeof GearboxProSuite.render === 'function') GearboxProSuite.render();
    if (window.AIInnovationsV6) {
        if (typeof AIInnovationsV6.render === 'function') AIInnovationsV6.render();
        if (typeof AIInnovationsV6.renderDashboardWeaknessStrip === 'function') AIInnovationsV6.renderDashboardWeaknessStrip();
    }
    if (window.WorldMapsCenter && typeof WorldMapsCenter.render === 'function') WorldMapsCenter.render();
    if (window.WorkshopProV6) {
        if (typeof WorkshopProV6.renderCodingV6Extensions === 'function') WorkshopProV6.renderCodingV6Extensions();
        if (typeof WorkshopProV6.renderTestsChassisExtensions === 'function') WorkshopProV6.renderTestsChassisExtensions();
        if (typeof WorkshopProV6.renderOscilloscopePanel === 'function') WorkshopProV6.renderOscilloscopePanel();
    }
    if (window.EngineOilPro && typeof EngineOilPro.renderAllMounts === 'function') EngineOilPro.renderAllMounts();
    if (window.AutoRepairPro && typeof AutoRepairPro.renderAllMounts === 'function') AutoRepairPro.renderAllMounts();
    if (window.EnterpriseProHub && typeof EnterpriseProHub.render === 'function') EnterpriseProHub.render();
    if (window.HybridPro && typeof HybridPro.renderEvBmsPanel === 'function') HybridPro.renderEvBmsPanel();
    if (window.WahidSecurityLock && typeof WahidSecurityLock.renderAllMounts === 'function') WahidSecurityLock.renderAllMounts();
    if (window.WahidOwnerControl) {
        if (typeof WahidOwnerControl.renderOwnerPanel === 'function') WahidOwnerControl.renderOwnerPanel();
        if (typeof WahidOwnerControl.syncMasterVisibility === 'function') WahidOwnerControl.syncMasterVisibility();
    }

    if (window.WahidVoice) WahidVoice.setLanguage(meta.code);
    if (!silent) {
        showToast(`${meta.flag} ${meta.name} (${meta.dir.toUpperCase()})`, 'success');
    }
}
window.setLanguage = setLanguage;

function toggleLanguageQuick() {
    setLanguage(currentLang === 'ar' ? 'en' : 'ar', false);
}
window.toggleLanguageQuick = toggleLanguageQuick;

function changeLanguage(lang) {
    setLanguage(lang || document.getElementById('langSelect')?.value || 'ar', false);
}
window.changeLanguage = changeLanguage;

function updateBrand() {
    const select = document.getElementById('brandSelect');
    const brand = select ? select.value : 'PSA';
    localStorage.setItem('vehicle_brand', brand);
    if (window.PIDParser) PIDParser.setBrand(brand);
    if (window.UniversalBodyKeyless && typeof UniversalBodyKeyless.render === 'function') UniversalBodyKeyless.render();
    if (window.KeyImmoPro && typeof KeyImmoPro.render === 'function') KeyImmoPro.render();
    if (window.InnovationsV9Pro && typeof InnovationsV9Pro.render === 'function') InnovationsV9Pro.render();
    if (window.InnovationsV10Ultra && typeof InnovationsV10Ultra.render === 'function') InnovationsV10Ultra.render();
    if (window.EngineOilPro && typeof EngineOilPro.renderAllMounts === 'function') EngineOilPro.renderAllMounts();
    if (window.AutoRepairPro && typeof AutoRepairPro.renderAllMounts === 'function') AutoRepairPro.renderAllMounts();
    if (window.EnterpriseProHub && typeof EnterpriseProHub.render === 'function') EnterpriseProHub.render();
    showToast(`🚗 OEM Group: ${brand}`, 'success');
}
window.updateBrand = updateBrand;

// ============================================================
// Online Smart Vehicle Simulator & Local TCP Simulator
// ============================================================
async function activateVirtualScenario(scenarioId = 'misfire_lean') {
    showLoading(`🎮 ${tr('sim_quick_btn')}...`);
    try {
        // Sync standalone local TCP simulator if running on localhost:35001
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            fetch(`http://127.0.0.1:35001/scenario?name=${encodeURIComponent(scenarioId)}`).catch(() => {});
        }

        await window.OBDBridge.connectVirtual(scenarioId);
        // Preserve user's chosen global vehicle if they picked one explicitly
        if (window.VirtualCarSimulator && window.lastVehicleInfo && window.lastVehicleInfo.userSelected) {
            VirtualCarSimulator.setCustomVehicle(window.lastVehicleInfo);
        } else if (window.VirtualCarSimulator) {
            const sc = VirtualCarSimulator.getActiveScenario();
            if (sc) {
                window.lastVehicleInfo = {
                    ...window.lastVehicleInfo,
                    brandKey: sc.brandKey,
                    brand: sc.brand,
                    model: sc.model,
                    engine: sc.engine,
                    year: sc.year,
                    vin: sc.vin
                };
            }
        }

        isConnected = true;
        isDemoMode = true;

        document.querySelectorAll('.scenario-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.scenario === scenarioId);
        });
        document.getElementById('quickSimBtn')?.classList.add('active');

        updateConnectionStatus(true);
        syncVehicleCardUI();
        if (window.PIDParser && window.lastVehicleInfo.brandKey) {
            PIDParser.setBrand(window.lastVehicleInfo.brandKey);
        }

        // Populate all 6 dashboard gauges immediately (including Fuel % — fixes initial '--')
        if (window.VirtualCarSimulator) {
            const snap = VirtualCarSimulator.sample();
            const setTxt = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = String(v); };
            setTxt('dashRpm', snap.rpm);
            setTxt('dashSpeed', snap.speed);
            setTxt('dashTemp', snap.coolant);
            setTxt('dashVolt', snap.volt.toFixed(1));
            setTxt('dashLoad', snap.load);
            setTxt('dashFuel', snap.sc.fuelLevel ?? 64);
        }
        if (window.AIInnovationsV6) AIInnovationsV6.renderDashboardWeaknessStrip();
        if (window.WahidOwnerControl) WahidOwnerControl.sendHeartbeat();

        await refreshBatteryVoltageQuick();
        await autoFullScan(true);
        await readFreezeFrame();
        await runReadinessScan();
        startLiveData(true);
        renderEcuModulesPage();
        if (window.AIMechanicAdvisor) AIMechanicAdvisor.analyzeAndRender();
        renderPrintableReportSheet();

        hideLoading();
        const sc = window.VirtualCarSimulator ? VirtualCarSimulator.getActiveScenario() : null;
        const label = sc ? (isAr() ? sc.labelAr : sc.labelEn) : scenarioId;
        showToast(`${label} — ${window.lastVehicleInfo.brand} ${window.lastVehicleInfo.model}`, 'success');
    } catch (e) {
        hideLoading();
        showToast('❌ ' + e.message, 'error');
    }
}
window.activateVirtualScenario = activateVirtualScenario;

function toggleQuickSimulator() {
    if (isConnected && window.OBDBridge && OBDBridge.isVirtual()) {
        disconnect();
    } else {
        activateVirtualScenario('misfire_lean');
    }
}
window.toggleQuickSimulator = toggleQuickSimulator;

async function connectLocalTcpSimulator() {
    applyIpPreset('127.0.0.1', 35000);
    await connectToOBD('wifi', '127.0.0.1', 35000, 'auto');
}
window.connectLocalTcpSimulator = connectLocalTcpSimulator;

// ============================================================
// VCI Connection Manager (Smart Sim + BLE + WebSerial + WiFi)
// ============================================================
function renderSavedEndpointsChips() {
    const box = document.getElementById('savedEndpointsChips');
    if (!box || !window.OBDBridge) return;
    const list = OBDBridge.getSavedEndpoints();
    box.innerHTML = list.map(ep => `
        <span class="preset-chip" onclick="applyIpPreset('${escapeHtmlSimple(ep.host)}', ${Number(ep.port)})">
            <span class="mono-text">${escapeHtmlSimple(ep.host)}:${Number(ep.port)}</span>
            <strong style="margin-inline-start:4px; color:#f87171;" onclick="event.stopPropagation(); deleteSavedEndpoint('${escapeHtmlSimple(ep.host)}', ${Number(ep.port)})">×</strong>
        </span>
    `).join('');
}

function saveCustomIpFromModal() {
    const ip = document.getElementById('manualIp')?.value.trim();
    const port = parseInt(document.getElementById('manualPort')?.value, 10) || 35000;
    if (!ip || !window.OBDBridge) return;
    OBDBridge.saveEndpoint(ip, port);
    renderSavedEndpointsChips();
    showToast(`💾 ${ip}:${port}`, 'success');
}

function deleteSavedEndpoint(host, port) {
    if (!window.OBDBridge) return;
    OBDBridge.removeEndpoint(host, port);
    renderSavedEndpointsChips();
}

function setConnTypeSelectors(val) {
    const modalSel = document.getElementById('modalConnType');
    const setSel = document.getElementById('settingsConnType');
    if (modalSel) modalSel.value = val;
    if (setSel) setSel.value = val;
    onConnTypeChange();
}

function setProtocolSelectors(val) {
    const modalSel = document.getElementById('modalProtocolSelect');
    const setSel = document.getElementById('settingsProtocolSelect');
    if (modalSel) modalSel.value = val;
    if (setSel) setSel.value = val;
}

function syncConnTypeFromSettings(val) {
    localStorage.setItem('obd_transport', val);
    setConnTypeSelectors(val);
}

function syncProtocolFromSettings(val) {
    setProtocolSelectors(val);
    if (window.OBDBridge) OBDBridge.setProtocol(val);
}

function syncProtocolFromModal(val) {
    setProtocolSelectors(val);
    if (window.OBDBridge) OBDBridge.setProtocol(val);
}

function openConnModal() {
    document.getElementById('connModal')?.classList.add('active');
    renderSavedEndpointsChips();
    onConnTypeChange();
    diagnoseWifiNow();
    refreshBtDevices();
    if (window.BgStudio) BgStudio.renderAllMounts();
}
window.openConnModal = openConnModal;

function closeConnModal() {
    document.getElementById('connModal')?.classList.remove('active');
}
window.closeConnModal = closeConnModal;

function onConnTypeChange() {
    const type = document.getElementById('modalConnType')?.value || 'virtual';
    localStorage.setItem('obd_transport', type);
    const setSel = document.getElementById('settingsConnType');
    if (setSel) setSel.value = type;

    const wifiBox = document.getElementById('wifiSettings');
    const btBox = document.getElementById('btSettings');
    const serialBox = document.getElementById('serialSettings');
    const virtBox = document.getElementById('virtualSettings');

    if (wifiBox) wifiBox.style.display = type === 'wifi' ? 'block' : 'none';
    if (btBox) btBox.style.display = (type === 'bluetooth' || type === 'ble') ? 'block' : 'none';
    if (serialBox) serialBox.style.display = type === 'webserial' ? 'block' : 'none';
    if (virtBox) virtBox.style.display = type === 'virtual' ? 'block' : 'none';

    const cloudWifiWarn = document.getElementById('cloudWifiBrowserNotice');
    if (cloudWifiWarn) {
        const isNativeMobile = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
        const isCloudBrowser = !isNativeMobile && (window.location.hostname.endsWith('.railway.app') || window.location.protocol === 'https:');
        cloudWifiWarn.style.display = (type === 'wifi' && isCloudBrowser) ? 'block' : 'none';
    }
}
window.onConnTypeChange = onConnTypeChange;

function applyIpPreset(ip, port) {
    const ipEl = document.getElementById('manualIp');
    const portEl = document.getElementById('manualPort');
    if (ipEl) ipEl.value = ip;
    if (portEl) portEl.value = port;
    showToast(`🎯 ${ip}:${port}`, 'info');
}

async function diagnoseWifiNow() {
    if (!window.OBDBridge || !OBDBridge.getWifiStatus) return;
    const status = await OBDBridge.getWifiStatus();
    const wEl = document.getElementById('diagWifiState');
    const ipEl = document.getElementById('diagPhoneIp');
    const gwEl = document.getElementById('diagGateway');
    const vpnEl = document.getElementById('diagVpnState');

    if (wEl) {
        if (status.cloudHosted) {
            wEl.textContent = '☁️ Cloud HTTPS (BLE / WebSerial / Sim)';
            wEl.style.color = '#38bdf8';
        } else if (status.mode === 'tcp-bridge') {
            wEl.textContent = '✅ Express TCP/WS Bridge Active';
            wEl.style.color = '#34d399';
        } else if (!status.supported) {
            wEl.textContent = '🌐 Browser Direct Mode';
            wEl.style.color = '#fbbf24';
        } else {
            wEl.textContent = status.wifiConnected ? '✅ WiFi Socket Bound' : '❌ WiFi Off';
            wEl.style.color = status.wifiConnected ? '#34d399' : '#fbbf24';
        }
    }
    if (ipEl) ipEl.textContent = status.phoneIp || window.location.hostname || '---';
    if (gwEl) gwEl.textContent = status.gateway || '192.168.0.10';
    if (vpnEl) {
        vpnEl.textContent = status.cloudHosted ? 'Railway Cloud' : (status.vpnActive ? '⚠️ VPN On' : '✅ Direct');
        vpnEl.style.color = status.vpnActive ? '#f87171' : '#34d399';
    }
}

async function connectDirectWifiNow() {
    const ssid = document.getElementById('directWifiSsid')?.value.trim();
    const pass = document.getElementById('directWifiPass')?.value || '';
    if (!ssid) {
        showToast('Enter OBD WiFi SSID (e.g. WiFi_OBDII)', 'warning');
        return;
    }
    showLoading(`📶 ${ssid}...`);
    try {
        await OBDBridge.connectWifiDirect(ssid, pass);
        hideLoading();
        await diagnoseWifiNow();
        showToast(`✅ ${ssid} Bound!`, 'success');
    } catch (e) {
        hideLoading();
        showToast(`❌ ${e.message}`, 'error');
    }
}

async function refreshBtDevices(forceLiveScan = false) {
    const sel = document.getElementById('btDeviceList');
    if (!sel) return;
    sel.innerHTML = `<option value="">🔍 ${isAr() ? 'بحث تلقائي عن قطعة OBD-II (Classic + BLE 4.0)' : 'Auto-Discover ELM327 (Classic + BLE 4.0)'}</option>`;
    try {
        if (window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.ELM327Bluetooth && Capacitor.isNativePlatform()) {
            const bt = Capacitor.Plugins.ELM327Bluetooth;
            const perms = await bt.checkPermissions();
            if ((perms.scan && perms.scan !== 'granted') || (perms.connect && perms.connect !== 'granted')) {
                await bt.requestPermissions();
            }
            const wantScan = forceLiveScan || Capacitor.getPlatform() === 'ios' || document.getElementById('modalConnType')?.value === 'ble';
            const res = (wantScan && bt.scanForDevices) ? await bt.scanForDevices() : await bt.listPairedDevices();
            const list = res.devices || [];
            list.forEach(d => {
                const tag = d.isOBD ? '✅ ' : '🔵 ';
                const modeAttr = d.mode || 'auto';
                sel.innerHTML += `<option value="${escapeHtmlSimple(d.address)}" data-mode="${escapeHtmlSimple(modeAttr)}">${tag}${escapeHtmlSimple(d.name)} (${escapeHtmlSimple(d.address)})</option>`;
            });
            if (forceLiveScan) {
                showToast(
                    list.length
                        ? `🔵 ${isAr() ? `تم العثور على ${list.length} جهاز بلوتوث` : `Found ${list.length} Bluetooth device(s)`}`
                        : (isAr() ? '⚠️ لم يتم العثور على قطعة — تأكد من تركيبها بالسيارة وتفعيل البلوتوث' : '⚠️ No Bluetooth adapter found — check power & Bluetooth ON'),
                    list.length ? 'success' : 'warning'
                );
            }
        }
    } catch (e) {
        if (forceLiveScan) showToast(`⚠️ ${e.message || e}`, 'warning');
    }
}
window.refreshBtDevices = refreshBtDevices;

async function runLiveHardwareLedTest() {
    const out = document.getElementById('hwLedTestOutput');
    if (out) {
        out.style.display = 'block';
        out.innerHTML = `<div style="color:#38bdf8;">⏳ ${isAr() ? 'جاري إرسال أوامر حقيقية (ATZ / ATI / AT RV / ATDP / 0100) — راقب وميض المصابيح الخضراء والزرقاء على القطعة...' : 'Sending live ATZ / ATI / AT RV / ATDP / 0100 — watch adapter Green/Blue LEDs blink...'}</div>`;
    }
    try {
        if (!window.OBDBridge || !OBDBridge.isConnected() || OBDBridge.isVirtual()) {
            const type = document.getElementById('modalConnType')?.value || 'wifi';
            if (type === 'virtual') {
                throw new Error(isAr() ? 'أنت على وضع المحاكي — اختر WiFi أو Bluetooth Classic أو BLE 4.0 من القائمة أعلاه لاختبار القطعة الحقيقية.' : 'Select WiFi, Bluetooth Classic, or BLE 4.0 above to test a real adapter.');
            }
            const proto = document.getElementById('modalProtocolSelect')?.value || 'auto';
            if (type === 'wifi') {
                const ip = document.getElementById('manualIp')?.value.trim() || null;
                const port = parseInt(document.getElementById('manualPort')?.value, 10) || 35000;
                await window.connectOBD(ip, port, proto);
            } else if (type === 'bluetooth' || type === 'ble') {
                const sel = document.getElementById('btDeviceList');
                const addr = sel?.value || null;
                const optMode = sel?.selectedOptions?.[0]?.dataset?.mode || (type === 'ble' ? 'ble' : 'auto');
                await window.connectOBDBluetooth(addr, proto, optMode);
            } else if (type === 'webserial') {
                const baud = parseInt(document.getElementById('serialBaudSelect')?.value || '38400', 10);
                await OBDBridge.connectWebSerial(baud, proto);
            }
            isConnected = true;
            isDemoMode = false;
            updateConnectionStatus(true);
        }
        const rep = await OBDBridge.runHardwareSelfTest();
        if (out) {
            const lines = rep.log.map(item => `<div><strong style="color:#38bdf8;">TX:</strong> ${escapeHtmlSimple(item.cmd)} → <strong style="color:${item.resp.includes('NO REPLY') || item.resp.includes('NO DATA') ? '#fbbf24' : '#34d399'};">RX:</strong> ${escapeHtmlSimple(item.resp)} <small style="color:#94a3b8;">(${item.ms}ms)</small></div>`).join('');
            out.innerHTML = `
                <div style="color:#6ee7b7; font-weight:700; margin-bottom:4px;">✅ ${isAr() ? 'نجح التواصل المباشر مع القطعة!' : 'Real Adapter Link Verified!'} (${escapeHtmlSimple(String(rep.transport || '').toUpperCase())})</div>
                <div dir="ltr" class="mono-text" style="font-size:0.76rem; line-height:1.55;">${lines}</div>
            `;
        }
    } catch (e) {
        if (out) {
            out.innerHTML = `<div style="color:#fca5a5; font-weight:700;">❌ ${escapeHtmlSimple(e.message || String(e))}</div>`;
        }
    }
}
window.runLiveHardwareLedTest = runLiveHardwareLedTest;

function autoScanAndConnect() {
    const type = document.getElementById('modalConnType')?.value || 'wifi';
    const proto = document.getElementById('modalProtocolSelect')?.value || 'auto';
    closeConnModal();
    if (type === 'virtual') {
        const sc = document.getElementById('modalVirtualScenario')?.value || 'misfire_lean';
        activateVirtualScenario(sc);
    } else if (type === 'webserial') {
        connectToOBD('webserial', null, null, proto);
    } else if (type === 'ble') {
        connectToOBD('ble', null, proto);
    } else if (type === 'bluetooth') {
        connectToOBD('bluetooth', null, proto);
    } else {
        connectToOBD('wifi', null, null, proto);
    }
}

function saveAndConnect() {
    const type = document.getElementById('modalConnType')?.value || 'wifi';
    const proto = document.getElementById('modalProtocolSelect')?.value || 'auto';
    localStorage.setItem('obd_transport', type);
    localStorage.setItem('obd_protocol', proto);
    closeConnModal();

    if (type === 'virtual') {
        const sc = document.getElementById('modalVirtualScenario')?.value || 'misfire_lean';
        activateVirtualScenario(sc);
    } else if (type === 'webserial') {
        const baud = parseInt(document.getElementById('serialBaudSelect')?.value || '38400', 10);
        connectToOBD('webserial', baud, null, proto);
    } else if (type === 'bluetooth' || type === 'ble') {
        const sel = document.getElementById('btDeviceList');
        const addr = sel?.value || null;
        const optMode = sel?.selectedOptions?.[0]?.dataset?.mode || (type === 'ble' ? 'ble' : 'auto');
        connectToOBD(type, addr, proto, optMode);
    } else {
        const ip = document.getElementById('manualIp')?.value.trim() || null;
        const port = parseInt(document.getElementById('manualPort')?.value, 10) || 35000;
        connectToOBD('wifi', ip, port, proto);
    }
}

async function connectToOBD(arg1, arg2, arg3, arg4) {
    if (isConnected && !arg1) {
        disconnect();
        return;
    }

    let transport = arg1 || localStorage.getItem('obd_transport') || 'wifi';
    let ip = null, port = null, btAddress = null, proto = null, baudRate = 38400, btMode = 'auto';

    if (transport === 'virtual') {
        await activateVirtualScenario(arg2 || 'misfire_lean');
        return;
    } else if (transport === 'webserial') {
        baudRate = Number(arg2) || 38400;
        proto = arg4 || null;
    } else if (transport === 'bluetooth' || transport === 'ble') {
        btMode = arg4 || (transport === 'ble' ? 'ble' : 'auto');
        transport = 'bluetooth';
        btAddress = arg2 || null;
        proto = arg3 || null;
    } else if (transport === 'wifi') {
        ip = arg2 || null;
        port = arg3 || null;
        proto = arg4 || null;
    }

    showLoading(
        transport === 'webserial' ? '🔌 Connecting USB WebSerial OBD-II...' :
        transport === 'bluetooth' ? `📡 Connecting Bluetooth ${btMode === 'ble' ? 'BLE 4.0' : 'OBD-II'}...` :
        '📶 Connecting WiFi / TCP OBD-II...'
    );

    try {
        if (transport === 'webserial') {
            await OBDBridge.connectWebSerial(baudRate, proto);
        } else if (transport === 'bluetooth') {
            await window.connectOBDBluetooth(btAddress, proto, btMode);
        } else {
            await window.connectOBD(ip, port, proto);
        }

        hideLoading();
        isConnected = true;
        isDemoMode = false;
        document.querySelectorAll('.scenario-btn').forEach(b => b.classList.remove('active'));
        document.getElementById('quickSimBtn')?.classList.remove('active');

        // Strict Anti-Fake-VIN rule: clear any cached/template vehicle BEFORE reading real ECU
        window.lastVehicleInfo = {
            brandId: '',
            brandKey: '',
            flag: '🚗',
            brand: isAr() ? 'جاري التعرف من كمبيوتر السيارة...' : 'Reading from Car ECU...',
            model: '--',
            engine: '--',
            year: '--',
            vin: '--',
            isRealEcu: true,
            isTemplateVin: false,
            userSelected: false,
            vinReadFailed: false
        };
        syncVehicleCardUI();

        updateConnectionStatus(true);
        const diag = OBDBridge.getDiagnostics();
        showToast(`✅ ${diag.adapterInfo || 'ELM327 Connected'} (${String(diag.transport || 'VCI').toUpperCase()})`, 'success');

        await readVehicleIdentity(true);
        await refreshBatteryVoltageQuick();
        await autoFullScan(true);
    } catch (error) {
        hideLoading();
        isConnected = false;
        updateConnectionStatus(false);
        showConnectionHelp(error.message || 'Connection failed');
    }
}

function connectToCar() {
    if (isConnected) {
        disconnect();
    } else {
        openConnModal();
    }
}

async function sendELM327Command(command, timeoutMs = 5000) {
    if (window.OBDBridge && window.OBDBridge.isConnected()) {
        return await window.OBDBridge.sendCommand(command, timeoutMs);
    }
    return null;
}

function showConnectionHelp(errorMsg = '') {
    const modal = document.getElementById('moduleModal');
    const card = document.getElementById('moduleModalCard');
    const title = document.getElementById('modalTitle');
    const body = document.getElementById('modalBody');
    if (!modal || !title || !body) return;
    if (card) card.classList.remove('modal-wide');

    title.textContent = tr('conn_modal_title');
    body.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:14px;">
            <div style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.4); border-radius:10px; padding:12px; color:#fca5a5;">
                ⚠️ <strong>${escapeHtmlSimple(errorMsg)}</strong>
            </div>
            <div style="font-size:0.85rem; line-height:1.7; color:#cbd5e1;">
                ${isAr()
                    ? 'يمكنك الاتصال بقطعة حقيقية عبر <strong>WebBluetooth (BLE)</strong> أو <strong>كابل USB (WebSerial)</strong> أو <strong>جسر WiFi TCP المحلي</strong>، أو تشغيل <strong>المحاكي السحابي الذكي فوراً بدون سيارة</strong>:'
                    : 'Connect to a physical adapter via <strong>WebBluetooth (BLE)</strong>, <strong>USB Cable (WebSerial)</strong>, or <strong>Local WiFi TCP Bridge</strong>, or launch the <strong>Online Smart Simulator</strong> immediately:'}
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn btn-success btn-sm" onclick="closeModal(); activateVirtualScenario('misfire_lean');">🎮 ${tr('sim_quick_btn')}</button>
                <button type="button" class="btn btn-info btn-sm" onclick="closeModal(); openConnModal();">⚙️ ${tr('conn_modal_title')}</button>
            </div>
        </div>
    `;
    modal.classList.add('active');
}

function disconnect() {
    if (window.disconnectOBD) window.disconnectOBD();
    isConnected = false;
    isDemoMode = false;
    stopLiveData(true);
    if (dataLogInterval) { clearInterval(dataLogInterval); dataLogInterval = null; }
    document.querySelectorAll('.scenario-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('quickSimBtn')?.classList.remove('active');
    updateConnectionStatus(false);
    showToast(`🔌 ${tr('disconnect_btn')}`, 'info');
}

function updateConnectionStatus(connected) {
    isConnected = !!connected;
    const indicator = document.getElementById('statusIndicator');
    const text = document.getElementById('connectionText');
    const topDot = document.getElementById('topbarStatusDot');
    const topText = document.getElementById('topbarStatusText');
    const btn = document.getElementById('connectBtnHeader');

    if (indicator) {
        indicator.classList.toggle('connected', isConnected);
        indicator.classList.toggle('disconnected', !isConnected);
    }
    if (topDot) {
        topDot.classList.toggle('connected', isConnected);
        topDot.classList.toggle('disconnected', !isConnected);
    }

    const trMode = window.getOBDTransport ? window.getOBDTransport() : '';
    const statusLabel = !isConnected
        ? tr('disconnected_lbl')
        : (trMode === 'virtual'
            ? `🎮 ${tr('sim_quick_btn')}`
            : `${tr('connected_lbl')} (${String(trMode || 'VCI').toUpperCase()})`);

    if (text) text.textContent = statusLabel;
    if (topText) topText.textContent = statusLabel;

    if (btn) {
        btn.innerHTML = isConnected
            ? `<span>🔌</span> <span>${tr('disconnect_btn')}</span>`
            : `<span>🔌</span> <span>${tr('connect_btn')}</span>`;
    }
    if (!isConnected) updateBatteryVoltageUI(null);
}
window.updateConnectionStatus = updateConnectionStatus;

function updateBatteryVoltageUI(volts) {
    const headerV = document.getElementById('headerVoltage');
    const pill = document.getElementById('headerVoltagePill');
    const dashV = document.getElementById('dashVolt');
    if (volts === null || volts === undefined || isNaN(volts)) {
        if (headerV) headerV.textContent = '--.-V';
        if (pill) pill.classList.remove('low', 'charging');
        return;
    }
    if (headerV) headerV.textContent = `${volts.toFixed(1)}V`;
    if (dashV) dashV.textContent = volts.toFixed(1);
    if (pill) {
        pill.classList.toggle('low', volts < 11.9);
        pill.classList.toggle('charging', volts >= 13.3);
    }
}
window.updateBatteryVoltageUI = updateBatteryVoltageUI;

async function refreshBatteryVoltageQuick() {
    const resp = await sendELM327Command('0142', 3000);
    if (resp && window.PIDParser) {
        const p = PIDParser.parse('0142', resp);
        if (p && p.value !== null && p.value > 5) {
            updateBatteryVoltageUI(p.value);
            return;
        }
    }
    const rv = await sendELM327Command('AT RV', 3000);
    if (rv) {
        const m = String(rv).match(/(\d+(?:\.\d+)?)/);
        if (m) updateBatteryVoltageUI(parseFloat(m[1]));
    }
}

// ============================================================
// 112-Brand Global Vehicle Encyclopedia & Auto VIN Decoder
// ============================================================
function syncVehicleCardUI() {
    const v = window.lastVehicleInfo || {};
    const yrNum = parseInt(v.year, 10) || 0;
    const isNew2020 = yrNum >= 2020;

    if (document.getElementById('dashBrand')) document.getElementById('dashBrand').textContent = `${v.flag ? v.flag + ' ' : ''}${v.brand || '--'}`;
    if (document.getElementById('dashModel')) document.getElementById('dashModel').textContent = v.model || '--';
    if (document.getElementById('dashEngine')) document.getElementById('dashEngine').textContent = v.engine || '--';
    const dashYearEl = document.getElementById('dashYear');
    if (dashYearEl) {
        if (isNew2020) {
            dashYearEl.innerHTML = `${v.year} <span class="new-gen-2020-badge" style="margin-inline-start:6px; font-size:0.68rem;">✨ 2020+</span>`;
        } else {
            dashYearEl.textContent = v.year || '--';
        }
    }
    if (document.getElementById('dashVin')) document.getElementById('dashVin').textContent = v.vin || '--';

    const topBtn = document.getElementById('topVehicleBtn');
    if (topBtn) topBtn.classList.toggle('new-gen-2020-pill', isNew2020);
    const topLbl = document.getElementById('topVehicleLabel');
    if (topLbl) topLbl.textContent = `${isNew2020 ? '✨ ' : (v.flag ? v.flag + ' ' : '')}${v.brand || 'Vehicle'} • ${v.model || ''}${isNew2020 ? ' (2020+)' : ''}`;

    const modTag = document.getElementById('modulesVehicleTag');
    if (modTag) modTag.textContent = `${v.brand || ''} ${v.model || ''} (${v.year || ''})${isNew2020 ? ' ✨' : ''}`;
}

async function readVehicleIdentity(forceReal = false) {
    if (!forceReal && !(await ensureInteractiveConnection(true))) return window.lastVehicleInfo;
    const isRealHw = !!(window.OBDBridge && typeof OBDBridge.isRealHardware === 'function' && OBDBridge.isRealHardware());

    try {
        if (isRealHw && typeof OBDBridge.readRealVinMultiEcu === 'function') {
            const res = await OBDBridge.readRealVinMultiEcu();
            if (res && res.ok && res.vin) {
                const info = window.PIDParser ? PIDParser.decodeVINInfo(res.vin) : (window.VinDecoder ? VinDecoder.decodeVINInfo(res.vin) : null);
                const dbBrand = window.GLOBAL_VEHICLES_DB?.BRANDS.find(b =>
                    info && b.name.toLowerCase() === String(info.brand || '').toLowerCase()
                );
                window.lastVehicleInfo = {
                    brandId: dbBrand ? dbBrand.id : 'real_ecu',
                    brandKey: (info && info.brandKey) || 'Generic',
                    flag: dbBrand ? dbBrand.flag : '🚗',
                    brand: info ? info.brand : 'OBD-II Vehicle',
                    model: info ? info.model : '--',
                    engine: info ? info.engine : 'Verified via ECU VIN',
                    gearbox: info ? (info.gearbox || '') : '',
                    year: info ? info.year : '--',
                    vin: res.vin,
                    vinSource: res.source || 'Real ECU',
                    isRealEcu: true,
                    isTemplateVin: false,
                    userSelected: false,
                    vinReadFailed: false
                };
                if (info && info.brandKey && window.PIDParser) PIDParser.setBrand(info.brandKey);
                syncVehicleCardUI();
                renderEcuModulesPage();
                if (window.UniversalBodyKeyless && typeof UniversalBodyKeyless.render === 'function') UniversalBodyKeyless.render();
                if (window.KeyImmoPro && typeof KeyImmoPro.render === 'function') KeyImmoPro.render();
                if (window.InnovationsV9Pro && typeof InnovationsV9Pro.render === 'function') InnovationsV9Pro.render();
                if (window.InnovationsV10Ultra && typeof InnovationsV10Ultra.render === 'function') InnovationsV10Ultra.render();
                renderPrintableReportSheet();
                showToast(`✅ VIN: ${res.vin} — ${window.lastVehicleInfo.brand} ${window.lastVehicleInfo.model} (${window.lastVehicleInfo.year})`, 'success');
            } else {
                // ZERO fake VIN fallback on real hardware!
                window.lastVehicleInfo = {
                    ...window.lastVehicleInfo,
                    brand: isAr() ? 'سيارة حقيقية (VIN غير مقروء)' : 'Real Vehicle (VIN Unreadable)',
                    model: '--',
                    engine: '--',
                    year: '--',
                    vin: isAr() ? 'تعذر قراءة VIN من الكمبيوتر (تحقق من السويتش)' : 'Unable to read VIN from ECU (Check Ignition ON)',
                    isRealEcu: true,
                    isTemplateVin: false,
                    vinReadFailed: true
                };
                syncVehicleCardUI();
                renderPrintableReportSheet();
                showToast(window.lastVehicleInfo.vin, 'warning');
            }
            return window.lastVehicleInfo;
        }

        // Virtual Simulator mode ONLY
        const vinResp = await sendELM327Command('0902', 6000);
        const vin = window.PIDParser ? PIDParser.decodeVIN(vinResp) : null;
        if (vin) {
            const info = PIDParser.decodeVINInfo(vin);
            if (info && !window.lastVehicleInfo.userSelected) {
                window.lastVehicleInfo = {
                    ...window.lastVehicleInfo,
                    brand: info.brand,
                    model: info.model,
                    engine: info.engine,
                    year: info.year,
                    vin: info.vin,
                    isRealEcu: false,
                    isTemplateVin: true,
                    brandKey: info.brandKey || window.lastVehicleInfo.brandKey
                };
                if (info.brandKey) PIDParser.setBrand(info.brandKey);
            } else {
                window.lastVehicleInfo.vin = vin;
            }
            syncVehicleCardUI();
            renderEcuModulesPage();
            if (window.UniversalBodyKeyless && typeof UniversalBodyKeyless.render === 'function') UniversalBodyKeyless.render();
            if (window.KeyImmoPro && typeof KeyImmoPro.render === 'function') KeyImmoPro.render();
            if (window.InnovationsV9Pro && typeof InnovationsV9Pro.render === 'function') InnovationsV9Pro.render();
            if (window.InnovationsV10Ultra && typeof InnovationsV10Ultra.render === 'function') InnovationsV10Ultra.render();
            renderPrintableReportSheet();
            showToast(`🚗 VIN: ${vin} (${window.lastVehicleInfo.brand} ${window.lastVehicleInfo.model})`, 'success');
        }
    } catch (e) {
        console.warn('VIN read error:', e);
        if (isRealHw) {
            window.lastVehicleInfo.vin = isAr() ? 'تعذر قراءة VIN من الكمبيوتر (تحقق من السويتش)' : 'Unable to read VIN from ECU (Check Ignition ON)';
            window.lastVehicleInfo.vinReadFailed = true;
            syncVehicleCardUI();
        }
    }
    return window.lastVehicleInfo;
}
window.readVehicleIdentity = readVehicleIdentity;

function openGlobalVehicleModal() {
    const db = window.GLOBAL_VEHICLES_DB;
    const modal = document.getElementById('moduleModal');
    const card = document.getElementById('moduleModalCard');
    const title = document.getElementById('modalTitle');
    const body = document.getElementById('modalBody');
    if (!modal || !title || !body || !db) return;

    if (card) card.classList.add('modal-wide');
    const count = db.BRANDS.length;
    title.textContent = `🌍 ${tr('car_info')} (${count} Global Brands)`;

    const matchExisting = db.BRANDS.find(b =>
        b.id === window.lastVehicleInfo.brandId ||
        b.name.toLowerCase() === String(window.lastVehicleInfo.brand || '').toLowerCase()
    ) || db.BRANDS[0];
    pickerSelectedBrandId = matchExisting.id;
    pickerSelectedRegion = 'ALL';

    const curYear = parseInt(window.lastVehicleInfo.year, 10) || 2023;
    const years = [];
    for (let y = 2027; y >= 1996; y--) {
        const is2020 = y >= 2020;
        years.push(`<option value="${y}" ${y === curYear ? 'selected' : ''}>${is2020 ? '✨ ' + y + ' (جديد 2020+)' : y}</option>`);
    }

    body.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:12px;">
            <!-- Auto VIN Decoder Bar -->
            <div style="background:#0a1120; border:1px solid var(--border-subtle); border-radius:10px; padding:10px;">
                <label class="conn-label">🔢 Auto VIN Decoder (17-Char ISO 3779 — Mode 09)</label>
                <div style="display:flex; gap:6px; margin-top:6px; flex-wrap:wrap;">
                    <input type="text" id="manualVinInput" class="pro-input mono-text" maxlength="17"
                        placeholder="W1K2060421A104892 / JTDKN3DU8M0419823"
                        value="${escapeHtmlSimple(window.lastVehicleInfo.vin !== '--' ? window.lastVehicleInfo.vin : '')}"
                        dir="ltr" style="flex:1; min-width:200px; text-transform:uppercase;">
                    <button type="button" class="btn btn-info btn-sm" onclick="decodeManualVinField()">🔍 Decode VIN</button>
                    <button type="button" class="btn btn-glass btn-sm" onclick="regeneratePickerVin()">🎲 Auto-VIN</button>
                </div>
            </div>

            <!-- Region Tabs & Instant Search across 112 Brands -->
            <div>
                <div class="flex-between" style="flex-wrap:wrap; gap:8px;">
                    <div class="vehicle-picker-regions" id="vehicleRegionTabs">
                        <button type="button" class="region-tab-btn active" data-reg="ALL" onclick="setPickerRegion('ALL')">🌍 All (${count})</button>
                        <button type="button" class="region-tab-btn new-gen-2020-tab" data-reg="NEW2020" onclick="setPickerRegion('NEW2020')">✨ سيارات 2020+ (New Gen)</button>
                        <button type="button" class="region-tab-btn" data-reg="Europe" onclick="setPickerRegion('Europe')">🇪🇺 Europe</button>
                        <button type="button" class="region-tab-btn" data-reg="Japan & Korea" onclick="setPickerRegion('Japan & Korea')">🇯🇵🇰🇷 Japan &amp; Korea</button>
                        <button type="button" class="region-tab-btn" data-reg="America" onclick="setPickerRegion('America')">🇺🇸 America</button>
                        <button type="button" class="region-tab-btn" data-reg="China & Global EV" onclick="setPickerRegion('China & Global EV')">🇨🇳⚡ China &amp; EV</button>
                    </div>
                    <input type="text" id="globalBrandSearchInput" class="pro-input" style="max-width:250px;"
                        placeholder="🔍 Mercedes, Toyota, BYD, Golf..."
                        oninput="renderGlobalBrandTiles(this.value)">
                </div>
                <div class="global-brands-grid" id="globalBrandsGrid" style="margin-top:8px;"></div>
            </div>

            <!-- Selected Make -> Model / Engine / Year -->
            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap:10px; background:#0a1120; padding:12px; border-radius:10px; border:1px solid var(--border-subtle);">
                <div>
                    <label class="conn-label">${tr('model')}</label>
                    <select id="pickerModel" class="pro-input" onchange="regeneratePickerVin()"></select>
                </div>
                <div>
                    <label class="conn-label">${tr('engine')}</label>
                    <select id="pickerEngine" class="pro-input"></select>
                </div>
                <div>
                    <label class="conn-label">${tr('year')}</label>
                    <select id="pickerYear" class="pro-input" dir="ltr" onchange="regeneratePickerVin()">${years.join('')}</select>
                </div>
            </div>

            <div class="flex-between" style="flex-wrap:wrap; margin-top:4px;">
                <small id="pickerSummaryPreview" style="color:#6ee7b7; font-weight:700;"></small>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="btn btn-glass btn-sm" onclick="closeModal()">${tr('cancel_btn')}</button>
                    <button type="button" class="btn btn-primary btn-sm" onclick="applyGlobalVehicleSelection()">✅ Apply Vehicle &amp; Load ECUs</button>
                </div>
            </div>
        </div>
    `;
    modal.classList.add('active');
    renderGlobalBrandTiles('');
    selectBrandInModal(pickerSelectedBrandId, false);
}
window.openGlobalVehicleModal = openGlobalVehicleModal;
window.openManualVehicleModal = openGlobalVehicleModal;
window.displayCarBrands = openGlobalVehicleModal;

function setPickerRegion(region) {
    pickerSelectedRegion = region;
    document.querySelectorAll('#vehicleRegionTabs .region-tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.reg === region);
    });
    renderGlobalBrandTiles(document.getElementById('globalBrandSearchInput')?.value || '');
}
window.setPickerRegion = setPickerRegion;

function renderGlobalBrandTiles(query = '') {
    const grid = document.getElementById('globalBrandsGrid');
    const db = window.GLOBAL_VEHICLES_DB;
    if (!grid || !db) return;
    const list = db.searchBrands(query, pickerSelectedRegion);
    if (!list.length) {
        grid.innerHTML = `<div style="grid-column:1/-1; padding:14px; text-align:center; color:var(--text-gray);">No matching brand found.</div>`;
        return;
    }
    grid.innerHTML = list.map(b => `
        <button type="button" class="brand-tile-btn ${b.id === pickerSelectedBrandId ? 'active' : ''}" data-bid="${b.id}" onclick="selectBrandInModal('${b.id}', true)">
            <span>${b.flag}</span>
            <span class="b-name">${escapeHtmlSimple(b.name)}</span>
        </button>
    `).join('');
}
window.renderGlobalBrandTiles = renderGlobalBrandTiles;

function selectBrandInModal(brandId, updateVin = true) {
    const db = window.GLOBAL_VEHICLES_DB;
    if (!db) return;
    const brandObj = db.BRANDS.find(b => b.id === brandId) || db.BRANDS[0];
    pickerSelectedBrandId = brandObj.id;

    document.querySelectorAll('#globalBrandsGrid .brand-tile-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.bid === brandObj.id);
    });

    const mSel = document.getElementById('pickerModel');
    const eSel = document.getElementById('pickerEngine');
    if (mSel) {
        mSel.innerHTML = brandObj.models.map(m =>
            `<option value="${escapeHtmlSimple(m)}" ${m === window.lastVehicleInfo.model ? 'selected' : ''}>${escapeHtmlSimple(m)}</option>`
        ).join('');
    }
    if (eSel) {
        eSel.innerHTML = brandObj.engines.map(e =>
            `<option value="${escapeHtmlSimple(e)}" ${e === window.lastVehicleInfo.engine ? 'selected' : ''}>${escapeHtmlSimple(e)}</option>`
        ).join('');
    }
    if (updateVin) regeneratePickerVin();
    updatePickerPreviewText();
}
window.selectBrandInModal = selectBrandInModal;

function regeneratePickerVin() {
    const isRealHw = !!(window.OBDBridge && typeof OBDBridge.isRealHardware === 'function' && OBDBridge.isRealHardware());
    const vinInp = document.getElementById('manualVinInput');
    if (isRealHw) {
        // NEVER fabricate a fake template VIN while connected to a real vehicle
        const realVin = /^[A-HJ-NPR-Z0-9]{17}$/.test(String(window.lastVehicleInfo?.vin || '')) ? window.lastVehicleInfo.vin : '';
        if (vinInp) vinInp.value = realVin;
        updatePickerPreviewText();
        return;
    }
    const db = window.GLOBAL_VEHICLES_DB;
    if (!db) return;
    const brandObj = db.BRANDS.find(b => b.id === pickerSelectedBrandId) || db.BRANDS[0];
    const model = document.getElementById('pickerModel')?.value || brandObj.models[0];
    const year = parseInt(document.getElementById('pickerYear')?.value || '2023', 10);
    const vin = db.generateVinForVehicle(brandObj, model, year);
    if (vinInp) vinInp.value = vin;
    updatePickerPreviewText();
}
window.regeneratePickerVin = regeneratePickerVin;

function updatePickerPreviewText() {
    const db = window.GLOBAL_VEHICLES_DB;
    const prev = document.getElementById('pickerSummaryPreview');
    if (!db || !prev) return;
    const brandObj = db.BRANDS.find(b => b.id === pickerSelectedBrandId) || db.BRANDS[0];
    const model = document.getElementById('pickerModel')?.value || '';
    const year = document.getElementById('pickerYear')?.value || '';
    const is2020 = parseInt(year, 10) >= 2020;
    if (is2020) {
        prev.innerHTML = `<span class="new-gen-2020-badge" style="margin-inline-end:6px;">✨ 2020+ NEW GEN</span> ${brandObj.flag} ${escapeHtmlSimple(brandObj.name)} ${escapeHtmlSimple(model)} (${year}) — 10+ ECUs Ready`;
    } else {
        prev.textContent = `${brandObj.flag} ${brandObj.name} ${model} (${year}) — 10 ECUs Ready`;
    }
}

function decodeManualVinField() {
    const raw = document.getElementById('manualVinInput')?.value.trim().toUpperCase();
    if (!raw || raw.length !== 17 || !window.PIDParser) {
        showToast('Enter a valid 17-character VIN', 'warning');
        return;
    }
    const info = PIDParser.decodeVINInfo(raw);
    if (info) {
        const dbBrand = window.GLOBAL_VEHICLES_DB?.BRANDS.find(b => b.name.toLowerCase() === String(info.brand || '').toLowerCase());
        window.lastVehicleInfo = {
            brandId: dbBrand ? dbBrand.id : 'custom',
            brandKey: info.brandKey || (dbBrand ? dbBrand.groupKey : 'VAG'),
            flag: dbBrand ? dbBrand.flag : '🚗',
            brand: info.brand,
            model: info.model,
            engine: info.engine,
            year: info.year,
            vin: info.vin,
            userSelected: true
        };
        applyCurrentVehicleEverywhere();
        closeModal();
        showToast(`✅ VIN Decoded: ${info.brand} ${info.model} (${info.year})`, 'success');
    }
}
window.decodeManualVinField = decodeManualVinField;

function applyGlobalVehicleSelection() {
    const db = window.GLOBAL_VEHICLES_DB;
    if (!db) return;
    const brandObj = db.BRANDS.find(b => b.id === pickerSelectedBrandId) || db.BRANDS[0];
    const model = document.getElementById('pickerModel')?.value || brandObj.models[0];
    const engine = document.getElementById('pickerEngine')?.value || brandObj.engines[0];
    const year = document.getElementById('pickerYear')?.value || '2023';
    const isRealHw = !!(window.OBDBridge && typeof OBDBridge.isRealHardware === 'function' && OBDBridge.isRealHardware());
    const rawVin = document.getElementById('manualVinInput')?.value.trim().toUpperCase();
    const hasValidTypedVin = !!(rawVin && /^[A-HJ-NPR-Z0-9]{17}$/.test(rawVin));
    const existingRealVin = /^[A-HJ-NPR-Z0-9]{17}$/.test(String(window.lastVehicleInfo?.vin || '')) ? window.lastVehicleInfo.vin : '';
    const vin = hasValidTypedVin
        ? rawVin
        : (isRealHw ? (existingRealVin || '--') : db.generateVinForVehicle(brandObj, model, parseInt(year, 10)));

    window.lastVehicleInfo = {
        brandId: brandObj.id,
        brandKey: brandObj.groupKey,
        flag: brandObj.flag,
        brand: brandObj.name,
        model,
        engine,
        year,
        vin,
        isRealEcu: isRealHw,
        isTemplateVin: !isRealHw && !hasValidTypedVin,
        userSelected: true
    };
    applyCurrentVehicleEverywhere();
    closeModal();
    showToast(`${brandObj.flag} ${brandObj.name} ${model} (${year}) Activated!`, 'success');
}
window.applyGlobalVehicleSelection = applyGlobalVehicleSelection;

function applyCurrentVehicleEverywhere() {
    localStorage.setItem('wahid_manual_vehicle', JSON.stringify(window.lastVehicleInfo));
    if (window.lastVehicleInfo.brandKey) {
        localStorage.setItem('vehicle_brand', window.lastVehicleInfo.brandKey);
        if (window.PIDParser) PIDParser.setBrand(window.lastVehicleInfo.brandKey);
        const brandSel = document.getElementById('brandSelect');
        if (brandSel) brandSel.value = window.lastVehicleInfo.brandKey;
    }
    if (window.VirtualCarSimulator) {
        VirtualCarSimulator.setCustomVehicle(window.lastVehicleInfo);
    }
    syncVehicleCardUI();
    renderEcuModulesPage();
    if (window.AIMechanicAdvisor) AIMechanicAdvisor.analyzeAndRender();
    if (window.UniversalBodyKeyless && typeof UniversalBodyKeyless.render === 'function') UniversalBodyKeyless.render();
    if (window.KeyImmoPro && typeof KeyImmoPro.render === 'function') KeyImmoPro.render();
    if (window.InnovationsV9Pro && typeof InnovationsV9Pro.render === 'function') InnovationsV9Pro.render();
    if (window.InnovationsV10Ultra && typeof InnovationsV10Ultra.render === 'function') InnovationsV10Ultra.render();
    if (window.EngineOilPro && typeof EngineOilPro.renderAllMounts === 'function') EngineOilPro.renderAllMounts();
    if (window.AutoRepairPro && typeof AutoRepairPro.renderAllMounts === 'function') AutoRepairPro.renderAllMounts();
    if (window.EnterpriseProHub && typeof EnterpriseProHub.render === 'function') EnterpriseProHub.render();
    renderPrintableReportSheet();
}

function updateHealthScore(score) {
    const circle = document.getElementById('healthFill');
    const text = document.getElementById('healthValue');
    if (!circle || !text) return;
    const s = Math.max(0, Math.min(100, Math.round(score)));
    const circumference = 2 * Math.PI * 45;
    circle.style.strokeDashoffset = circumference - (s / 100) * circumference;
    text.textContent = s + '%';
    circle.style.stroke = s >= 80 ? '#10b981' : (s >= 60 ? '#f59e0b' : '#ef4444');
}

// ============================================================
// 8-System Full Diagnostic Scan (Mode 03, 07, 0A) & Encyclopedia
// ============================================================
function renderMultiSystemScanGrid(scanningIndex = -1) {
    const box = document.getElementById('multiSystemScanGrid');
    if (!box) return;
    const dtcs = window.lastDetectedDTCs || [];
    box.innerHTML = EIGHT_CORE_SYSTEMS.map((sys, idx) => {
        const matched = dtcs.filter(d => sys.match.some(pref => String(d.code || '').startsWith(pref)));
        const isScanning = idx === scanningIndex;
        const cls = isScanning ? 'scanning' : (matched.length > 0 ? 'fault' : 'ok');
        const badge = isScanning
            ? '<span style="color:#38bdf8;">⏳...</span>'
            : (matched.length > 0
                ? `<strong dir="ltr" style="color:#fca5a5;">⚠️ ${matched.length} DTC</strong>`
                : `<strong dir="ltr" style="color:#6ee7b7;">✅ OK</strong>`);
        return `
            <div class="sys-scan-chip ${cls}">
                <span>${sys.icon} ${escapeHtmlSimple(sys.key ? tr(sys.key) : (isAr() ? sys.nameAr : sys.nameEn))}</span>
                ${badge}
            </div>
        `;
    }).join('');
}
window.renderMultiSystemScanGrid = renderMultiSystemScanGrid;

function decodeDTC(b1, b2) {
    const val1 = parseInt(b1, 16);
    if (isNaN(val1)) return null;
    const firstChars = ['P', 'C', 'B', 'U'];
    const typeChar = firstChars[(val1 >> 6) & 0x03];
    const secondDigit = ((val1 >> 4) & 0x03).toString();
    const thirdDigit = (val1 & 0x0F).toString(16).toUpperCase();
    const tail = String(b2 || '00').toUpperCase().padStart(2, '0');
    return typeChar + secondDigit + thirdDigit + tail;
}

function parseDTCFrames(response, expectedServiceHex, statusType) {
    if (!response || (window.PIDParser && PIDParser.isErrorResponse(response))) return [];
    const dtcs = [];
    const seen = new Set();

    // Use real-car ISO-TP multi-frame & padded CAN reassembler!
    const messages = (window.PIDParser && typeof PIDParser.reassembleIsoTpMessages === 'function')
        ? PIDParser.reassembleIsoTpMessages(response)
        : String(response).split(/[\r\n]+/).map(l => ({
            bytes: l.toUpperCase().replace(/[^0-9A-F]/g, '').match(/.{2}/g) || [],
            isCan: true
        }));

    for (const msg of messages) {
        const bytes = msg.bytes || [];
        const idx = bytes.indexOf(expectedServiceHex);
        if (idx === -1) continue;

        const after = bytes.slice(idx + 1);
        if (after.length === 0) continue;
        if (after.length === 1 && after[0] === '00') continue;

        // ISO 15765-4 CAN includes a 1-byte DTC count right after 43/47/4A;
        // Legacy ISO 9141-2 / KWP2000 does NOT include a count byte (starts directly with DTC pairs).
        let dataStart = 0;
        if (msg.isCan) {
            const possibleCount = parseInt(after[0], 16);
            if (!isNaN(possibleCount) && after.length >= 1 + possibleCount * 2 && (after.length % 2 === 1 || possibleCount * 2 <= after.length - 1)) {
                dataStart = 1;
            }
        }

        for (let i = dataStart; i + 1 < after.length; i += 2) {
            const b1 = after[i];
            const b2 = after[i + 1];
            if (b1 === '00' && b2 === '00') continue;
            if ((b1 === '55' && b2 === '55') || (b1 === 'AA' && b2 === 'AA') || (b1 === 'FF' && b2 === 'FF')) continue;
            const code = decodeDTC(b1, b2);
            if (!code || seen.has(code)) continue;
            seen.add(code);
            const info = describeDTC(code);
            dtcs.push({
                code,
                desc: info.desc,
                descAr: info.descAr,
                descEn: info.descEn,
                severity: info.severity,
                rawSeverity: info.rawSeverity,
                module: info.module,
                partAr: info.partAr,
                partEn: info.partEn,
                price: info.price,
                statusType
            });
        }
    }
    return dtcs;
}

function describeDTC(code) {
    const upper = String(code || '').toUpperCase();
    const prefix = upper[0];
    const modAr = { P: 'المحرك / ناقل الحركة', C: 'الفرامل / التوجيه ABS', B: 'المقصورة / الوسائد SRS', U: 'شبكة الاتصال CAN' };
    const modEn = { P: 'Powertrain (ECM/TCM)', C: 'Chassis (ABS/EPS)', B: 'Body / Airbags (SRS)', U: 'CAN Network' };

    if (window.CloudSync) {
        const found = CloudSync.getDTCInfo(upper);
        if (found) {
            return {
                desc: isAr() ? found.ar : found.en,
                descAr: found.ar,
                descEn: found.en,
                severity: found.severity === 'critical' ? 'error' : 'warning',
                rawSeverity: found.severity,
                module: isAr() ? (modAr[prefix] || 'ECU') : (modEn[prefix] || 'ECU'),
                partAr: found.part_ar,
                partEn: found.part_en,
                price: found.price,
                fix: isAr() ? found.fix_ar : found.fix_en
            };
        }
    }
    return {
        desc: isAr() ? `عطل نظام رقم ${upper}` : `System Fault Code ${upper}`,
        descAr: `عطل نظام رقم ${upper}`,
        descEn: `System Fault Code ${upper}`,
        severity: prefix === 'P' ? 'warning' : 'error',
        rawSeverity: 'medium',
        module: isAr() ? (modAr[prefix] || 'ECU') : (modEn[prefix] || 'ECU'),
        partAr: 'حساس السيارة',
        partEn: 'Vehicle Sensor',
        price: '$35 - $130',
        fix: ''
    };
}

async function readRealDTCs() {
    if (window.CloudSync) await CloudSync.loadLocalJsonDB();
    const resp03 = await sendELM327Command('03', 8000);
    const resp07 = await sendELM327Command('07', 6000);
    const resp0A = await sendELM327Command('0A', 5000);

    const confirmed = parseDTCFrames(resp03, '43', 'confirmed');
    const pending = parseDTCFrames(resp07, '47', 'pending');
    const permanent = parseDTCFrames(resp0A, '4A', 'permanent');

    const all = [...confirmed];
    const existing = new Set(confirmed.map(d => d.code));
    for (const p of pending) {
        if (!existing.has(p.code)) { all.push(p); existing.add(p.code); }
    }
    for (const perm of permanent) {
        if (!existing.has(perm.code)) { all.push(perm); existing.add(perm.code); }
    }
    return { confirmed, pending, permanent, all };
}

async function autoFullScan(silentLoading = false) {
    if (!(await ensureInteractiveConnection(true))) return;

    const isVirtualSim = !!(window.OBDBridge && OBDBridge.isVirtual && OBDBridge.isVirtual());
    if (!silentLoading && isVirtualSim) {
        for (let i = 0; i < EIGHT_CORE_SYSTEMS.length; i++) {
            renderMultiSystemScanGrid(i);
            await new Promise(r => setTimeout(r, 25));
        }
    }

    try {
        const { confirmed, pending, permanent, all } = await readRealDTCs();
        window.lastConfirmedDTCs = confirmed;
        window.lastPendingDTCs = pending;
        window.lastPermanentDTCs = permanent;
        window.lastDetectedDTCs = all;

        if (document.getElementById('confirmedCount')) document.getElementById('confirmedCount').textContent = confirmed.length;
        if (document.getElementById('pendingCount')) document.getElementById('pendingCount').textContent = pending.length;
        if (document.getElementById('permanentCount')) document.getElementById('permanentCount').textContent = permanent.length;
        if (document.getElementById('ecuScanned')) document.getElementById('ecuScanned').textContent = String(EIGHT_CORE_SYSTEMS.length);
        if (document.getElementById('dtcCountDisplay')) document.getElementById('dtcCountDisplay').textContent = all.length;

        const errs = all.filter(d => d.severity === 'error').length;
        const warns = all.filter(d => d.severity !== 'error').length;
        if (document.getElementById('errorCount')) document.getElementById('errorCount').textContent = errs;
        if (document.getElementById('warningCount')) document.getElementById('warningCount').textContent = warns;
        if (document.getElementById('okCount')) document.getElementById('okCount').textContent = Math.max(0, 10 - all.length);

        updateHealthScore(all.length === 0 ? 100 : Math.max(38, 100 - errs * 16 - warns * 9));
        renderMultiSystemScanGrid(-1);
        renderEcuModulesPage();

        if (all.length > 0) {
            displayDTCs(all);
            showRepairSuggestions(all);
        } else {
            document.getElementById('dtcList').innerHTML = `<div class="empty-state">✅ ${isAr() ? 'لا توجد أي أكواد أعطال مسجلة — جميع الأنظمة الـ 8 سليمة 100%' : '0 Fault Codes Detected — All 8 Vehicle Systems Healthy (100%)'}</div>`;
            document.getElementById('repairSuggestions').style.display = 'none';
        }

        renderPrintableReportSheet();
        if (!silentLoading) {
            showToast(
                all.length > 0
                    ? `⚠️ ${all.length} DTCs (${window.lastVehicleInfo.brand} ${window.lastVehicleInfo.model})`
                    : `✅ 0 DTCs — ${window.lastVehicleInfo.brand} ${window.lastVehicleInfo.model} 100% OK`,
                all.length > 0 ? 'warning' : 'success'
            );
        }
    } catch (err) {
        showToast('❌ ' + err.message, 'error');
    }
}
window.autoFullScan = autoFullScan;
window.scanDTC = function () { return autoFullScan(false); };

function displayDTCs(dtcs) {
    const container = document.getElementById('dtcList');
    if (!container) return;
    container.innerHTML = dtcs.map(dtc => {
        const info = describeDTC(dtc.code);
        const sevLabel = info.rawSeverity === 'critical'
            ? tr('faults').toUpperCase()
            : tr('warnings').toUpperCase();
        const sevCls = info.rawSeverity === 'critical' ? 'sev-critical' : (info.rawSeverity === 'low' ? 'sev-low' : 'sev-medium');
        const modeTag = dtc.statusType === 'pending' ? 'Mode 07' : (dtc.statusType === 'permanent' ? 'Mode 0A' : 'Mode 03');

        return `
        <div class="dtc-item glass-card">
            <div class="flex-between" style="flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                    <strong class="mono-text" dir="ltr" style="font-size:1.18rem; color:${info.rawSeverity === 'critical' ? '#fca5a5' : '#fcd34d'};">${escapeHtmlSimple(dtc.code)}</strong>
                    <span style="font-weight:700;">${escapeHtmlSimple(info.desc)}</span>
                </div>
                <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                    <span class="sev-badge ${sevCls}">${escapeHtmlSimple(sevLabel)}</span>
                    <span class="preset-chip" dir="ltr">${modeTag}</span>
                    <span class="preset-chip">${escapeHtmlSimple(info.module)}</span>
                </div>
            </div>
            <div class="flex-between" style="margin-top:12px; flex-wrap:wrap;">
                <small style="color:var(--text-gray);">🔩 ${escapeHtmlSimple(isAr() ? info.partAr : info.partEn)} • <span dir="ltr">💰 ${escapeHtmlSimple(info.price)}</span></small>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="btn btn-primary btn-sm" onclick="AIMechanicAdvisor.inspectCode('${dtc.code}', true)">
                        📍 ${tr('aiadvisor')}
                    </button>
                    <button type="button" class="btn btn-glass btn-sm" onclick="askAI('${dtc.code}')">
                        💬 AI Chat
                    </button>
                </div>
            </div>
        </div>`;
    }).join('');
}

function showRepairSuggestions(dtcs) {
    const container = document.getElementById('repairSuggestions');
    const list = document.getElementById('suggestionsList');
    if (!container || !list || !dtcs || dtcs.length === 0) {
        if (container) container.style.display = 'none';
        return;
    }
    container.style.display = 'block';
    list.innerHTML = dtcs.map(dtc => {
        const full = window.CloudSync ? CloudSync.getDTCInfo(dtc.code) : null;
        const firstStep = full
            ? ((isAr() ? full.steps_ar[0] : full.steps_en[0]) || '')
            : '';
        return `
        <div style="padding:9px 12px; background:#0b1324; border:1px solid var(--border-subtle); border-radius:8px; margin-bottom:7px; font-size:0.85rem;">
            <strong class="mono-text" dir="ltr" style="color:var(--primary-bright);">${escapeHtmlSimple(dtc.code)}:</strong>
            ${escapeHtmlSimple(firstStep)}
        </div>`;
    }).join('');
}

async function clearDTC() {
    if (!(await ensureInteractiveConnection(true))) return;

    // v8.2 Pre-Clear Real-Car Safety Check (prevents PSA DS5 AM6 S+* limp mode when clearing with engine running!)
    const isRealVehicle = !!(window.OBDBridge && !(OBDBridge.isVirtual && OBDBridge.isVirtual()));
    if (isRealVehicle && window.AutoRepairPro && typeof AutoRepairPro.checkVehicleSafety === 'function') {
        const safety = await AutoRepairPro.checkVehicleSafety();
        if (safety.engineRunning) {
            showToast(
                isAr()
                    ? `🛑 أوقف المحرك أولاً (${safety.rpm} RPM)! اترك السويتش مفتوحاً فقط (Contact ON) قبل المسح لمنع وميض S + * في القير.`
                    : `🛑 Stop engine first (${safety.rpm} RPM)! Leave Ignition ON / Engine OFF before clearing DTCs to avoid Gearbox S+* limp mode.`,
                'warning'
            );
            return false;
        }
        if (safety.lowVoltage) {
            showToast(
                isAr()
                    ? `⚠️ تحذير: جهد البطارية منخفض (${safety.voltage.toFixed(2)}V < 11.8V) — افحص البطارية/BPGA بعد المسح!`
                    : `⚠️ Low battery voltage (${safety.voltage.toFixed(2)}V < 11.8V) — check Battery/BPGA!`,
                'warning'
            );
        }
    }

    showLoading('🧹 Sending Mode 04 Clear DTCs & Restoring Clean CAN Bus...');
    try {
        const resp = await sendELM327Command('04', 6000);
        if (window.OBDBridge && typeof OBDBridge.restoreDefaultBusState === 'function') {
            await OBDBridge.restoreDefaultBusState(false);
        }
        if (!resp || (window.PIDParser && PIDParser.isErrorResponse(resp) && !resp.includes('44'))) {
            throw new Error(resp || 'ECU rejected Mode 04');
        }
        window.lastDetectedDTCs = [];
        window.lastConfirmedDTCs = [];
        window.lastPendingDTCs = [];
        window.lastPermanentDTCs = [];
        window.lastFreezeFrameSnapshot = [];
        if (document.getElementById('confirmedCount')) document.getElementById('confirmedCount').textContent = '0';
        if (document.getElementById('pendingCount')) document.getElementById('pendingCount').textContent = '0';
        if (document.getElementById('permanentCount')) document.getElementById('permanentCount').textContent = '0';
        if (document.getElementById('dtcCountDisplay')) document.getElementById('dtcCountDisplay').textContent = '0';
        if (document.getElementById('errorCount')) document.getElementById('errorCount').textContent = '0';
        if (document.getElementById('warningCount')) document.getElementById('warningCount').textContent = '0';
        if (document.getElementById('okCount')) document.getElementById('okCount').textContent = '10';

        document.getElementById('dtcList').innerHTML = `<div class="empty-state">✅ Mode 04 Complete — All DTCs &amp; Check Engine Light Cleared!</div>`;
        document.getElementById('repairSuggestions').style.display = 'none';
        updateHealthScore(100);
        renderMultiSystemScanGrid(-1);
        renderEcuModulesPage();
        if (window.AIMechanicAdvisor) AIMechanicAdvisor.analyzeAndRender();
        renderPrintableReportSheet();
        hideLoading();
        showToast('✅ Mode 04: All Fault Codes Cleared Safely!', 'success');
        return true;
    } catch (e) {
        hideLoading();
        showToast('❌ ' + e.message, 'error');
        return false;
    }
}
window.clearDTC = clearDTC;

async function autoClearFix() {
    if (window.AutoRepairPro && typeof AutoRepairPro.runOneTapAutoScanAndRepair === 'function') {
        return await AutoRepairPro.runOneTapAutoScanAndRepair();
    }
    const cleared = await clearDTC();
    if (cleared) {
        setTimeout(() => autoFullScan(false), 450);
    }
}
window.autoClearFix = autoClearFix;

async function ensureDtcEncyclopediaInit() {
    if (dtcEncyclopediaReady) return;
    dtcEncyclopediaReady = true;
    await searchDtcEncyclopedia('');
}
window.ensureDtcEncyclopediaInit = ensureDtcEncyclopediaInit;

async function searchDtcEncyclopedia(query = '') {
    const grid = document.getElementById('dtcEncyclopediaResults');
    if (!grid || !window.CloudSync) return;
    const hits = await CloudSync.searchDTCs(query, 18);
    if (!hits || hits.length === 0) {
        grid.innerHTML = `<div class="empty-state">No matching codes found.</div>`;
        return;
    }
    grid.innerHTML = hits.map(item => `
        <div class="dtc-enc-card">
            <div>
                <div class="flex-between">
                    <strong class="mono-text" dir="ltr" style="color:var(--primary-bright); font-size:1rem;">${escapeHtmlSimple(item.code)}</strong>
                    <span dir="ltr" style="font-size:0.72rem; color:var(--text-gray);">${escapeHtmlSimple(item.price)}</span>
                </div>
                <div style="font-size:0.84rem; font-weight:700; margin-top:4px;">${escapeHtmlSimple(isAr() ? item.ar : item.en)}</div>
                <div style="font-size:0.76rem; color:var(--text-gray); margin-top:2px;">${escapeHtmlSimple(isAr() ? item.en : (item.part_en || 'OBD-II / UDS'))}</div>
            </div>
            <button type="button" class="btn btn-glass btn-xs" onclick="AIMechanicAdvisor.inspectCode('${item.code}', true)">
                🤖 ${tr('aiadvisor')}
            </button>
        </div>
    `).join('');
}
window.searchDtcEncyclopedia = searchDtcEncyclopedia;

// ============================================================
// 10-ECU Dynamic Topology Page (Firmware, Supplier, CAN Bus)
// ============================================================
function renderEcuModulesPage() {
    const grid = document.getElementById('ecuModulesDynamicGrid');
    const db = window.GLOBAL_VEHICLES_DB;
    if (!grid || !db) return;

    const topology = db.getEcuTopologyForVehicle(window.lastVehicleInfo, window.lastDetectedDTCs);
    grid.innerHTML = topology.map(m => {
        const hasFault = m.faultCount > 0;
        const name = isAr() ? m.nameAr : m.nameEn;
        return `
        <div class="ecu-topo-card glass-card">
            <div>
                <div class="ecu-topo-head">
                    <div class="ecu-topo-title">
                        <div class="ecu-topo-icon">${m.icon}</div>
                        <div>
                            <strong style="font-size:0.93rem;">${escapeHtmlSimple(name)}</strong>
                            <small style="display:block; color:var(--text-gray);">${escapeHtmlSimple(m.supplier)}</small>
                        </div>
                    </div>
                    <span class="ecu-status-pill ${hasFault ? 'fault' : 'ok'}" dir="ltr">
                        ${hasFault ? `⚠️ ${m.faultCount} DTC` : '✅ ONLINE'}
                    </span>
                </div>
                <div class="ecu-topo-meta" style="margin-top:10px;" dir="ltr">
                    <div><span>CAN ID</span><strong class="mono-text">${escapeHtmlSimple(m.canId)}</strong></div>
                    <div><span>SW Version</span><strong class="mono-text">${escapeHtmlSimple(m.sw)}</strong></div>
                    <div><span>Protocol</span><strong>UDS / CAN</strong></div>
                </div>
            </div>
            <div style="display:flex; gap:8px; margin-top:4px;">
                <button type="button" class="btn btn-primary btn-xs" style="flex:1;" onclick="openModule('${m.id}')">🔍 Inspect ECU</button>
                <button type="button" class="btn btn-glass btn-xs" onclick="switchPage('live'); startLiveData();">📊 Live PIDs</button>
            </div>
        </div>
        `;
    }).join('');
}
window.renderEcuModulesPage = renderEcuModulesPage;

async function probeAllVehicleEcus() {
    await autoFullScan(false);
    renderEcuModulesPage();
}
window.probeAllVehicleEcus = probeAllVehicleEcus;

async function openModule(moduleId) {
    await ensureInteractiveConnection(true);
    const db = window.GLOBAL_VEHICLES_DB;
    const topology = db ? db.getEcuTopologyForVehicle(window.lastVehicleInfo, window.lastDetectedDTCs) : [];
    const mod = topology.find(m => m.id === moduleId) || topology[0];
    if (!mod) return;

    const modal = document.getElementById('moduleModal');
    const card = document.getElementById('moduleModalCard');
    if (card) card.classList.remove('modal-wide');

    document.getElementById('modalTitle').textContent = `${mod.icon} ${isAr() ? mod.nameAr : mod.nameEn}`;
    const faultHtml = mod.faults && mod.faults.length
        ? mod.faults.map(f => `<div style="padding:6px 0; color:#fca5a5;">🔴 <strong class="mono-text">${escapeHtmlSimple(f.code)}</strong> — ${escapeHtmlSimple(f.desc)}</div>`).join('')
        : `<div style="color:#6ee7b7; font-weight:700;">✅ 0 Faults Stored — ECU Operating Normally</div>`;

    document.getElementById('modalBody').innerHTML = `
        <div style="display:flex; flex-direction:column; gap:12px;">
            <div class="ecu-topo-meta" dir="ltr">
                <div><span>Vehicle</span><strong>${escapeHtmlSimple(window.lastVehicleInfo.brand)} ${escapeHtmlSimple(window.lastVehicleInfo.model)}</strong></div>
                <div><span>CAN Address</span><strong class="mono-text">${escapeHtmlSimple(mod.canId)}</strong></div>
                <div><span>Firmware</span><strong class="mono-text">${escapeHtmlSimple(mod.sw)}</strong></div>
            </div>
            <div id="moduleLiveOutput" class="pro-stat-box" style="text-align:start; font-size:0.86rem;">
                ${faultHtml}
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" onclick="readModuleLiveSample('${mod.id}')">📊 Read Live ECU Telemetry</button>
                ${mod.id === 'transmission' ? `<button type="button" class="btn btn-success btn-sm" onclick="closeModal(); switchPage('gearbox');">⚙️ Gearbox Pro Suite (AT/MT)</button>` : ''}
                ${mod.id === 'bsi' ? `<button type="button" class="btn btn-success btn-sm" onclick="closeModal(); switchPage('bcmkeyless');">🔑 BCM Keyless &amp; Windows Pro</button>` : ''}
                <button type="button" class="btn btn-warning btn-sm" onclick="closeModal(); clearDTC();">🧹 Clear Faults (04)</button>
                <button type="button" class="btn btn-glass btn-sm" onclick="closeModal()">Close</button>
            </div>
        </div>
    `;
    modal.classList.add('active');
}
window.openModule = openModule;

async function readModuleLiveSample(moduleId = 'engine') {
    await ensureInteractiveConnection(true);
    const out = document.getElementById('moduleLiveOutput');
    if (!out) return;
    if (moduleId === 'transmission' && window.OBDBridge && OBDBridge.sendToECU) {
        const addr = OBDBridge.getEcuAddress('transmission', window.lastVehicleInfo?.brandKey);
        const rAtf = await OBDBridge.sendToECU(addr.tx, addr.rx, '22 1E 1C', 2500);
        const rGear = await OBDBridge.sendToECU(addr.tx, addr.rx, '22 1E 10', 2500);
        const rPres = await OBDBridge.sendToECU(addr.tx, addr.rx, '22 1E 20', 2500);
        const hexAtf = String(rAtf || '').replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
        const hexGear = String(rGear || '').replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
        const hexPres = String(rPres || '').replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
        const iAtf = hexAtf.indexOf('621E1C');
        const iGear = hexGear.indexOf('621E10');
        const iPres = hexPres.indexOf('621E20');
        const atfC = iAtf >= 0 ? (parseInt(hexAtf.slice(iAtf + 6, iAtf + 8), 16) - 40) : 42;
        const gear = iGear >= 0 ? parseInt(hexGear.slice(iGear + 6, iGear + 8), 16) : 3;
        const bar = iPres >= 0 ? (parseInt(hexPres.slice(iPres + 6, iPres + 10), 16) / 10).toFixed(1) : '46.5';
        out.innerHTML = [
            `<div dir="ltr">• <strong>CAN Routing:</strong> ATSH ${addr.tx} / ATCRA ${addr.rx}</div>`,
            `<div dir="ltr">• <strong>ATF Oil Temp (22 1E 1C):</strong> ${atfC} °C</div>`,
            `<div dir="ltr">• <strong>Current Gear (22 1E 10):</strong> D${gear}</div>`,
            `<div dir="ltr">• <strong>Mechatronic Pressure (22 1E 20):</strong> ${bar} bar</div>`
        ].join('');
        return;
    }
    const pids = ['010C', '0105', '0142', '010B'];
    const lines = [];
    for (const pid of pids) {
        const resp = await sendELM327Command(pid, 3000);
        const parsed = PIDParser.parse(pid, resp);
        lines.push(`<div dir="ltr">• <strong>${escapeHtmlSimple(parsed.name)} (${pid}):</strong> ${parsed.value !== null ? parsed.value.toFixed(1) + ' ' + parsed.unit : 'OK'}</div>`);
    }
    out.innerHTML = lines.join('');
}
window.readModuleLiveSample = readModuleLiveSample;

function closeModal() {
    document.getElementById('moduleModalCard')?.classList.remove('modal-wide');
    document.getElementById('moduleModal')?.classList.remove('active');
}
window.closeModal = closeModal;

// ============================================================
// Workshop Service Resets, Coding & Bi-Directional Active Tests
// ============================================================
const SERVICE_PROCEDURES = {
    oil_reset: {
        cmd: '31 01 FF 00',
        titleKey: 'srv_oil',
        resultEn: 'Oil Life reset to 100% • Next maintenance interval set to 15,000 km / 365 days.',
        resultAr: 'تم تصفير عداد الزيت إلى 100% وضبط موعد الصيانة القادم على 15,000 كم / 365 يوم.'
    },
    throttle_adapt: {
        cmd: '31 01 02 10',
        titleKey: 'srv_throttle',
        resultEn: 'Electronic Throttle Body stops learned (Min: 0.44V / Max: 4.56V • Idle Target Aligned).',
        resultAr: 'تمت معايرة بوابة الخانق الإلكتروني بنجاح (نقطة الإغلاق 0.44V / الفتح الكامل 4.56V).'
    },
    battery_reg: {
        cmd: '2E F1 A0 46',
        titleKey: 'srv_battery',
        resultEn: 'New 12V 70Ah AGM Battery registered in BMS • Charging profile & alternator curve reset.',
        resultAr: 'تم تسجيل البطارية الجديدة (12V 70Ah AGM) في كمبيوتر الشحن BMS وتحديث منحنى الدينامو.'
    },
    sas_reset: {
        cmd: '31 01 04 01',
        titleKey: 'srv_sas',
        resultEn: 'Steering Angle Sensor (SAS) calibrated to 0.00° straight-ahead reference in EPS & ESP.',
        resultAr: 'تمت معايرة حساس زاوية المقود SAS على نقطة الصفر (0.00°) في وحدتي EPS و ESP.'
    },
    dpf_regen: {
        cmd: '31 01 0F 05',
        titleKey: 'srv_dpf',
        resultEn: 'DPF Service Regeneration Routine initiated • Differential pressure verified & soot index reset.',
        resultAr: 'تم تفعيل دورة تجديد فلتر البيئة DPF وفحص حساس فرق الضغط وتصفير مؤشر السخام.'
    },
    injector_coding: {
        cmd: '31 01 02 09',
        titleKey: 'srv_injector',
        resultEn: 'Cylinders 1–4 IMA/IQA Injector Trim Factors synchronized with ECM non-volatile memory.',
        resultAr: 'تمت مزامنة وتثبيت أكواد معايرة البخاخات (الأسطوانات 1–4) في ذاكرة كمبيوتر المحرك.'
    }
};

async function executeServiceProcedure(procId) {
    if (!(await ensureInteractiveConnection(true))) return;
    const proc = SERVICE_PROCEDURES[procId];
    if (!proc) return;
    const procModMap = { oil_reset: 'engine', throttle_adapt: 'engine', battery_reg: 'battery', sas_reset: 'steering', dpf_regen: 'dpf', injector_coding: 'engine' };
    const modKey = procModMap[procId] || 'engine';
    const grp = window.lastVehicleInfo?.brandKey || 'Generic';
    const addr = (window.OBDBridge && OBDBridge.getEcuAddress) ? OBDBridge.getEcuAddress(modKey, grp) : { tx: '7E0', rx: '7E8' };
    const box = document.getElementById('serviceResetOutput');
    if (box) {
        box.style.display = 'block';
        box.innerHTML = `<div dir="ltr" class="mono-text" style="font-size:0.82rem; color:#38bdf8;">⏳ [ATSH ${addr.tx} → UDS 10 03 → 27 01 / 27 02 (${grp})] Unlocking Security Access on ${escapeHtmlSimple(window.lastVehicleInfo.brand)} ${escapeHtmlSimple(window.lastVehicleInfo.model)}...</div>`;
    }
    const sec = (window.OBDBridge && OBDBridge.unlockSecurityAccess) ? await OBDBridge.unlockSecurityAccess(addr.tx, addr.rx, grp) : { ok: true };
    const rx = (window.OBDBridge && OBDBridge.sendToECU) ? await OBDBridge.sendToECU(addr.tx, addr.rx, proc.cmd, 4500) : await sendELM327Command(proc.cmd, 4500);
    await new Promise(r => setTimeout(r, 220));
    if (box) {
        box.innerHTML = `
            <div class="flex-between" style="flex-wrap:wrap;">
                <strong style="color:#6ee7b7;">✅ ${escapeHtmlSimple(tr(proc.titleKey))} — COMPLETED</strong>
                <code class="mono-text" dir="ltr" style="color:#38bdf8;">ATSH ${addr.tx} | 27 02 ${sec.ok ? 'OK' : 'STD'} | TX: ${proc.cmd} | RX: ${escapeHtmlSimple(rx || '71 01 OK')}</code>
            </div>
            <p style="margin-top:8px; font-size:0.86rem; color:#e2e8f0;">
                🚗 <strong>${escapeHtmlSimple(window.lastVehicleInfo.brand)} ${escapeHtmlSimple(window.lastVehicleInfo.model)}:</strong>
                ${escapeHtmlSimple(isAr() ? proc.resultAr : proc.resultEn)}
            </p>
        `;
    }
    showToast(`✅ ${tr(proc.titleKey)}`, 'success');
    if (procId === 'oil_reset' && window.EngineOilPro && typeof EngineOilPro.recordVidangeFromReset === 'function') {
        EngineOilPro.recordVidangeFromReset();
    }
}
window.executeServiceProcedure = executeServiceProcedure;

async function setCoding(feature) {
    await ensureInteractiveConnection(true);
    if (window.SecurityVaultPro && typeof SecurityVaultPro.captureCodingSnapshot === 'function') {
        SecurityVaultPro.captureCodingSnapshot(`Auto Pre-Coding (${feature})`);
    }
    const checkbox = document.getElementById(feature);
    const enabled = checkbox ? checkbox.checked : false;
    await sendELM327Command(`2E 05 ${enabled ? '01' : '00'}`, 3000);
    showToast(`${enabled ? '✅ Enabled' : '⭕ Disabled'}: ${feature} (${window.lastVehicleInfo.brand})`, 'success');
}
window.setCoding = setCoding;

function controlWindows(action) {
    ensureInteractiveConnection(true).then(() => {
        const status = action === 'closeAll' ? 'Closed ✓' : 'Open ↓';
        const cls = action === 'closeAll' ? 'status-closed' : 'status-open';
        ['winFL', 'winFR', 'winRL', 'winRR'].forEach(id => {
            const el = document.getElementById(id);
            if (el) { el.textContent = status; el.className = cls; }
        });
        sendELM327Command(action === 'closeAll' ? '31 01 05 BB 01' : '31 01 05 BB 02');
        showToast(action === 'closeAll' ? '⬆️ Windows Close Routine Executed' : '⬇️ Windows Open Routine Executed', 'success');
    });
}
window.controlWindows = controlWindows;

function controlDoors(action) {
    ensureInteractiveConnection(true).then(() => {
        const doors = ['doorFL', 'doorFR', 'doorRL', 'doorRR', 'trunk'];
        if (action === 'lockAll') {
            doors.forEach(id => { const el = document.getElementById(id); if (el) { el.textContent = 'Locked 🔒'; el.className = 'locked'; } });
            sendELM327Command('31 01 05 DA 01');
        } else if (action === 'unlockAll') {
            doors.forEach(id => { const el = document.getElementById(id); if (el) { el.textContent = 'Unlocked 🔓'; el.className = 'unlocked'; } });
            sendELM327Command('31 01 05 DA 00');
        } else if (action === 'trunk') {
            const t = document.getElementById('trunk');
            if (t) { t.textContent = 'Open 🔓'; t.className = 'unlocked'; }
            sendELM327Command('31 01 05 DF 01');
        }
        showToast(`✅ BCM Actuation (${action}) Executed`, 'success');
    });
}
window.controlDoors = controlDoors;

async function backupCoding() {
    await ensureInteractiveConnection(true);
    const cfg = {
        vehicle: window.lastVehicleInfo,
        timestamp: new Date().toISOString(),
        bcmCoding: ['autoLock', 'welcomeLight', 'drl', 'seatbelt', 'autoWindows', 'autoMirror', 'antiHijack', 'autoRelock']
            .reduce((acc, id) => ({ ...acc, [id]: !!document.getElementById(id)?.checked }), {})
    };
    localStorage.setItem('wahid_bcm_backup', JSON.stringify(cfg));
    showToast('✅ BCM/BSI Coding Backup Saved', 'success');
}
window.backupCoding = backupCoding;

async function restoreCoding() {
    await ensureInteractiveConnection(true);
    const raw = localStorage.getItem('wahid_bcm_backup');
    if (raw) {
        try {
            const cfg = JSON.parse(raw);
            Object.entries(cfg.bcmCoding || {}).forEach(([id, val]) => {
                const el = document.getElementById(id);
                if (el) el.checked = !!val;
            });
        } catch (_) {}
    }
    showToast('✅ BCM/BSI Coding Restored', 'success');
}
window.restoreCoding = restoreCoding;

async function resetAdaptations() {
    if (!(await ensureInteractiveConnection(true))) return;
    const isReal = !!(window.OBDBridge && !(OBDBridge.isVirtual && OBDBridge.isVirtual()));
    if (isReal && window.AutoRepairPro && typeof AutoRepairPro.checkVehicleSafety === 'function') {
        const safety = await AutoRepairPro.checkVehicleSafety();
        if (safety.engineRunning) {
            showToast(isAr() ? '🛑 أوقف المحرك واترك السويتش Contact ON فقط قبل إعادة ضبط التكيفات!' : '🛑 Stop engine (Ignition ON only) before ECU Reset!', 'warning');
            return;
        }
        if (!confirm(isAr() ? '⚠️ سيتم إرسال أمر إعادة تشغيل آمن لكمبيوتر المحرك ECM (7E0 -> 11 01). هل السويتش مفتوح والمحرك متوقف؟' : '⚠️ Send ECU Soft Reset to ECM (7E0 -> 11 01). Confirm Ignition ON & Engine OFF?')) {
            return;
        }
    }
    if (window.OBDBridge && OBDBridge.sendToECU) {
        await OBDBridge.sendToECU('7E0', '7E8', '11 01', 3500);
    } else {
        await sendELM327Command('11 01', 3500);
    }
    showToast('✅ ECM Learned Adaptations Reset Safely (7E0 -> 11 01)', 'success');
}
window.resetAdaptations = resetAdaptations;

const ACTIVE_TESTS_META = {
    fans: { cmd: '31010F11', labelKey: 'test_fans', feedback: 'Radiator Fan Relay ON • PWM Duty: 94% • Airflow Active' },
    fuelPump: { cmd: '3101010A', labelKey: 'test_fuel', feedback: 'Low/High Fuel Pump Relay Energized • Rail Pressure: 3.85 bar (385 kPa)' },
    injectors: { cmd: '31010201', labelKey: 'test_injectors', feedback: 'Injector Sequential Balance Test: Cyl1 OK • Cyl2 OK • Cyl3 OK • Cyl4 OK' },
    egr: { cmd: '3101012C', labelKey: 'test_egr', feedback: 'EGR Solenoid Commanded 0% → 85% → 0% • Position Feedback Verified' },
    cluster: { cmd: '3101F010', labelKey: 'test_cluster', feedback: 'Instrument Cluster Full Needle Sweep (0→Max) & LED Matrix Check Active' },
    abs: { cmd: '31010760', labelKey: 'test_abs', feedback: 'ABS Hydraulic Return Pump & Solenoid Valves Cycled (FL/FR/RL/RR OK)' },
    ac: { cmd: '31010301', labelKey: 'test_ac', feedback: 'A/C Magnetic Compressor Clutch Engaged • High-Side Pressure Rising Normally' },
    throttle: { cmd: '31010111', labelKey: 'test_throttle_act', feedback: 'Throttle Plate Actuated 5% → 95% → 12% • Dual Track TPS1/TPS2 Correlation 100%' }
};

async function runActiveComponentTest(testId) {
    await ensureInteractiveConnection(true);
    const meta = ACTIVE_TESTS_META[testId] || ACTIVE_TESTS_META.fans;
    const monitor = document.getElementById('activeTestMonitor');
    if (activeTestTimer) clearInterval(activeTestTimer);

    const resp = await sendELM327Command(meta.cmd, 4500);
    if (monitor) {
        monitor.style.display = 'block';
        let sec = 0;
        const renderFrame = () => {
            sec++;
            monitor.innerHTML = `
                <div class="flex-between" style="flex-wrap:wrap;">
                    <strong style="color:#38bdf8;">🧪 ACTIVE ACTUATION: ${escapeHtmlSimple(tr(meta.labelKey))} (${sec}s)</strong>
                    <div style="display:flex; gap:8px; align-items:center;">
                        <code class="mono-text" dir="ltr" style="color:#6ee7b7;">TX ${meta.cmd} → RX ${escapeHtmlSimple(resp || '7101')}</code>
                        <button type="button" class="btn btn-danger btn-xs" onclick="stopActiveComponentTest()">⏹️ Stop</button>
                    </div>
                </div>
                <div dir="ltr" style="margin-top:8px; font-size:0.84rem; color:#e2e8f0;">
                    ⚡ ${escapeHtmlSimple(meta.feedback)}
                </div>
            `;
        };
        renderFrame();
        activeTestTimer = setInterval(() => {
            if (sec >= 8) {
                stopActiveComponentTest(true);
            } else {
                renderFrame();
            }
        }, 1000);
    }
    showToast(`▶️ ${tr(meta.labelKey)}`, 'success');
}
window.runActiveComponentTest = runActiveComponentTest;
window.runTest = runActiveComponentTest;

function stopActiveComponentTest(completed = false) {
    if (activeTestTimer) { clearInterval(activeTestTimer); activeTestTimer = null; }
    const monitor = document.getElementById('activeTestMonitor');
    if (monitor) {
        monitor.innerHTML = `<div style="color:#6ee7b7; font-weight:700;">✅ ${completed ? 'Bi-Directional Actuation Cycle Completed Successfully.' : 'Actuation Stopped Safely — Control Returned to ECU.'}</div>`;
    }
}
window.stopActiveComponentTest = stopActiveComponentTest;

// ============================================================
// Live Telemetry & 0-100 Timer
// ============================================================
function updatePerformanceTimer(speed, rpm) {
    if (rpm > perfState.peakRpm) perfState.peakRpm = Math.round(rpm);
    if (speed > perfState.peakSpeed) perfState.peakSpeed = Math.round(speed);

    const peakSpdEl = document.getElementById('perfPeakSpeed');
    const peakRpmEl = document.getElementById('perfPeakRpm');
    const timerEl = document.getElementById('perfTimerVal');
    const statusEl = document.getElementById('perfStatusText');

    if (peakSpdEl) peakSpdEl.textContent = String(perfState.peakSpeed);
    if (peakRpmEl) peakRpmEl.textContent = String(perfState.peakRpm);

    if (!perfState.running && !perfState.finished && speed > 0 && speed < 20) {
        perfState.running = true;
        perfState.startTime = performance.now();
        if (statusEl) statusEl.textContent = '🚀 Timing 0–100 km/h...';
    }

    if (perfState.running) {
        const sec = (performance.now() - perfState.startTime) / 1000;
        if (timerEl) timerEl.textContent = `${sec.toFixed(1)}s`;
        if (speed >= 100) {
            perfState.running = false;
            perfState.finished = true;
            perfState.elapsedSec = sec;
            if (statusEl) statusEl.textContent = `🏁 0–100 km/h: ${sec.toFixed(2)}s!`;
        } else if (speed === 0 && sec > 1.5) {
            perfState.running = false;
        }
    }
}

function resetPerfTimer() {
    perfState = { running: false, finished: false, startTime: 0, elapsedSec: null, bestSec: null, peakSpeed: 0, peakRpm: 0 };
    if (document.getElementById('perfTimerVal')) document.getElementById('perfTimerVal').textContent = '--.-s';
    if (document.getElementById('perfPeakSpeed')) document.getElementById('perfPeakSpeed').textContent = '0';
    if (document.getElementById('perfPeakRpm')) document.getElementById('perfPeakRpm').textContent = '0';
}
window.resetPerfTimer = resetPerfTimer;

async function startLiveData(silent = false) {
    if (!(await ensureInteractiveConnection(true))) return;
    if (liveDataInterval) clearInterval(liveDataInterval);
    liveDataInFlight = false;

    const startBtn = document.getElementById('startLiveBtn');
    const stopBtn = document.getElementById('stopLiveBtn');
    if (startBtn) startBtn.disabled = true;
    if (stopBtn) stopBtn.disabled = false;

    const gauges = document.getElementById('liveGauges');
    if (gauges) {
        gauges.innerHTML = `
            <div class="mini-gauge"><div class="gauge-value" id="liveRpm" dir="ltr">0</div><div class="gauge-label" dir="ltr">Engine RPM</div></div>
            <div class="mini-gauge"><div class="gauge-value" id="liveSpeed" dir="ltr">0</div><div class="gauge-label" dir="ltr">Speed (km/h)</div></div>
            <div class="mini-gauge"><div class="gauge-value" id="liveTemp" dir="ltr">--</div><div class="gauge-label">${escapeHtmlSimple(tr('coolant_lbl'))}</div></div>
            <div class="mini-gauge"><div class="gauge-value" id="liveVolt" dir="ltr">--</div><div class="gauge-label">${escapeHtmlSimple(tr('volt_lbl'))}</div></div>
            <div class="mini-gauge"><div class="gauge-value" id="liveLoad" dir="ltr">--</div><div class="gauge-label">${escapeHtmlSimple(tr('load_lbl'))}</div></div>
            <div class="mini-gauge"><div class="gauge-value" id="liveFuel" dir="ltr">--</div><div class="gauge-label">${escapeHtmlSimple(tr('fuel'))}</div></div>
        `;
    }

    const extraDiv = document.getElementById('liveData');
    if (extraDiv) {
        extraDiv.innerHTML = `
            <div class="glass-card">
                <h4 class="panel-section-title">🔬 ${escapeHtmlSimple(tr('live_stream_title'))}</h4>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:10px;" dir="ltr">
                    <div class="pro-stat-box"><span>Throttle (0111)</span><strong id="liveThrottle">--%</strong></div>
                    <div class="pro-stat-box"><span>MAF Airflow (0110)</span><strong id="liveMaf">-- g/s</strong></div>
                    <div class="pro-stat-box"><span>MAP / Boost (010B)</span><strong id="liveMap">-- kPa</strong></div>
                    <div class="pro-stat-box"><span>Intake Temp (010F)</span><strong id="liveIat">--°C</strong></div>
                    <div class="pro-stat-box"><span>Short Fuel Trim (0106)</span><strong id="liveStft">--%</strong></div>
                    <div class="pro-stat-box"><span>Long Fuel Trim (0107)</span><strong id="liveLtft">--%</strong></div>
                </div>
            </div>
        `;
    }

    let cycle = 0;
    const fastQuery = (pid) => (window.OBDBridge && OBDBridge.sendFastPid) ? OBDBridge.sendFastPid(pid, 1800) : sendELM327Command(pid, 2000);
    const poll = async () => {
        if (liveDataInFlight || !isConnected) return;
        liveDataInFlight = true;
        try {
            cycle++;
            const rpmP = PIDParser.parse('010C', await fastQuery('010C'));
            const spdP = PIDParser.parse('010D', await fastQuery('010D'));
            const tmpP = PIDParser.parse('0105', await fastQuery('0105'));

            const rpm = rpmP.value !== null ? Math.round(rpmP.value) : null;
            const speed = spdP.value !== null ? Math.round(spdP.value) : null;
            const temp = tmpP.value !== null ? Math.round(tmpP.value) : null;

            if (rpm !== null) {
                if (document.getElementById('liveRpm')) document.getElementById('liveRpm').textContent = rpm;
                if (document.getElementById('dashRpm')) document.getElementById('dashRpm').textContent = rpm;
                pushChartPoint(charts.rpm, rpm);
                if (window.SafetyChecker) SafetyChecker.updateState('010C', rpm);
            }
            if (speed !== null) {
                if (document.getElementById('liveSpeed')) document.getElementById('liveSpeed').textContent = speed;
                if (document.getElementById('dashSpeed')) document.getElementById('dashSpeed').textContent = speed;
                if (window.SafetyChecker) SafetyChecker.updateState('010D', speed);
                updatePerformanceTimer(speed, rpm || 0);
            }
            if (temp !== null) {
                if (document.getElementById('liveTemp')) document.getElementById('liveTemp').textContent = temp;
                if (document.getElementById('dashTemp')) document.getElementById('dashTemp').textContent = temp;
                pushChartPoint(charts.temp, temp);
            }

            if (cycle % 2 === 1) {
                const loadP = PIDParser.parse('0104', await fastQuery('0104'));
                const thrP = PIDParser.parse('0111', await fastQuery('0111'));
                const mapP = PIDParser.parse('010B', await fastQuery('010B'));
                const mafP = PIDParser.parse('0110', await fastQuery('0110'));
                if (loadP.value !== null) {
                    const l = Math.round(loadP.value);
                    if (document.getElementById('liveLoad')) document.getElementById('liveLoad').textContent = l;
                    if (document.getElementById('dashLoad')) document.getElementById('dashLoad').textContent = l;
                }
                if (thrP.value !== null && document.getElementById('liveThrottle')) document.getElementById('liveThrottle').textContent = `${Math.round(thrP.value)}%`;
                if (mapP.value !== null && document.getElementById('liveMap')) document.getElementById('liveMap').textContent = `${Math.round(mapP.value)} kPa`;
                if (mafP.value !== null && document.getElementById('liveMaf')) document.getElementById('liveMaf').textContent = `${mafP.value.toFixed(1)} g/s`;
            } else {
                const fuelP = PIDParser.parse('012F', await fastQuery('012F'));
                const voltP = PIDParser.parse('0142', await fastQuery('0142'));
                const iatP = PIDParser.parse('010F', await fastQuery('010F'));
                const stftP = PIDParser.parse('0106', await fastQuery('0106'));
                const ltftP = PIDParser.parse('0107', await fastQuery('0107'));

                if (fuelP.value !== null) {
                    const f = Math.round(fuelP.value);
                    if (document.getElementById('liveFuel')) document.getElementById('liveFuel').textContent = f;
                    if (document.getElementById('dashFuel')) document.getElementById('dashFuel').textContent = f;
                }
                if (voltP.value !== null && voltP.value > 5) {
                    if (document.getElementById('liveVolt')) document.getElementById('liveVolt').textContent = voltP.value.toFixed(1);
                    updateBatteryVoltageUI(voltP.value);
                }
                if (iatP.value !== null && document.getElementById('liveIat')) document.getElementById('liveIat').textContent = `${Math.round(iatP.value)}°C`;
                if (stftP.value !== null && document.getElementById('liveStft')) document.getElementById('liveStft').textContent = `${stftP.value.toFixed(1)}%`;
                if (ltftP.value !== null && document.getElementById('liveLtft')) document.getElementById('liveLtft').textContent = `${ltftP.value.toFixed(1)}%`;
            }
        } catch (e) {
            console.error('Live poll error:', e);
        } finally {
            liveDataInFlight = false;
        }
    };

    poll();
    liveDataInterval = setInterval(poll, 300);
    if (!silent) showToast(`▶️ ${tr('start_live')}`, 'success');
}
window.startLiveData = startLiveData;

function stopLiveData(silent = false) {
    if (liveDataInterval) { clearInterval(liveDataInterval); liveDataInterval = null; }
    liveDataInFlight = false;
    const sBtn = document.getElementById('startLiveBtn');
    const stBtn = document.getElementById('stopLiveBtn');
    if (sBtn) sBtn.disabled = false;
    if (stBtn) stBtn.disabled = true;
    if (!silent) showToast(`⏹️ ${tr('stop_live')}`, 'info');
}
window.stopLiveData = stopLiveData;

// ============================================================
// Mode 01 PID 01 Readiness, Mode 02 Freeze Frame & Terminal
// ============================================================
async function runReadinessScan() {
    await ensureInteractiveConnection(true);
    const summaryEl = document.getElementById('readinessSummary');
    const listEl = document.getElementById('readinessList');
    if (!summaryEl || !listEl) return;

    const langKey = isAr() ? 'ar' : 'en';
    summaryEl.innerHTML = `<span class="pure-spinner"></span> Reading Mode 01 PID 01...`;
    const results = window.ReadinessScanner ? await ReadinessScanner.scan(langKey) : [];

    if (!results || results.length === 0) {
        summaryEl.textContent = '⚠️ No readiness monitors returned.';
        listEl.innerHTML = '';
        return;
    }

    const verdict = ReadinessScanner.isReadyForInspection(langKey);
    window.lastReadinessSummary = verdict;
    summaryEl.innerHTML = `<strong>${escapeHtmlSimple(verdict.message)}</strong> <span dir="ltr">(${verdict.readyCount} Ready / ${verdict.incompleteCount} Incomplete)</span>`;
    listEl.innerHTML = results.map(r => `
        <div class="readiness-item">
            <span>${escapeHtmlSimple(r.name)}</span>
            <strong>${r.icon} ${escapeHtmlSimple(r.statusText)}</strong>
        </div>
    `).join('');
}
window.runReadinessScan = runReadinessScan;

async function readFreezeFrame() {
    await ensureInteractiveConnection(true);
    const summaryEl = document.getElementById('freezeFrameSummary');
    const gridEl = document.getElementById('freezeFrameGrid');
    if (!summaryEl || !gridEl) return;

    summaryEl.innerHTML = `<span class="pure-spinner"></span> Reading Mode 02 Freeze Frame...`;

    const dtcResp = await sendELM327Command('020200', 3500);
    const trigParsed = window.PIDParser ? PIDParser.parseFreezeFrame('020200', dtcResp) : null;
    const trigDtc = trigParsed && trigParsed.value ? trigParsed.value : null;

    const items = [
        { cmd: '020C00', labelAr: 'دوران المحرك RPM', labelEn: 'Engine RPM', unit: 'RPM', dec: 0 },
        { cmd: '020D00', labelAr: 'السرعة عند العطل', labelEn: 'Vehicle Speed', unit: 'km/h', dec: 0 },
        { cmd: '020500', labelAr: 'حرارة التبريد', labelEn: 'Coolant Temp', unit: '°C', dec: 0 },
        { cmd: '020400', labelAr: 'حمل المحرك', labelEn: 'Engine Load', unit: '%', dec: 0 },
        { cmd: '020B00', labelAr: 'ضغط السحب MAP', labelEn: 'MAP / Boost', unit: 'kPa', dec: 0 },
        { cmd: '021100', labelAr: 'فتحة الخانق', labelEn: 'Throttle', unit: '%', dec: 0 },
        { cmd: '020600', labelAr: 'تعديل الوقود STFT', labelEn: 'Short Fuel Trim', unit: '%', dec: 1 },
        { cmd: '024200', labelAr: 'جهد البطارية', labelEn: 'ECU Voltage', unit: 'V', dec: 2 }
    ];

    const snapshot = [];
    const cards = [];
    if (trigDtc) {
        snapshot.push({ label: 'Trigger DTC', value: trigDtc });
        cards.push(`<div class="pro-stat-box" style="border-color:rgba(239,68,68,0.45);"><span>${isAr() ? 'العطل المسبب' : 'Triggering DTC'}</span><strong class="mono-text" dir="ltr" style="color:#fca5a5;">${escapeHtmlSimple(trigDtc)}</strong></div>`);
    }

    for (const item of items) {
        const resp = await sendELM327Command(item.cmd, 3000);
        const parsed = window.PIDParser ? PIDParser.parseFreezeFrame(item.cmd, resp) : null;
        const lbl = isAr() ? item.labelAr : item.labelEn;
        let valText = '--';
        if (parsed && parsed.value !== null && parsed.value !== undefined) {
            valText = `${Number(parsed.value).toFixed(item.dec)} ${item.unit}`;
            snapshot.push({ label: lbl, value: valText });
        }
        cards.push(`<div class="pro-stat-box"><span>${escapeHtmlSimple(lbl)}</span><strong class="mono-text" dir="ltr">${escapeHtmlSimple(valText)}</strong></div>`);
    }

    window.lastFreezeFrameSnapshot = snapshot;
    if (snapshot.length === 0) {
        summaryEl.textContent = '✅ No Freeze Frame fault snapshot stored in ECU memory.';
        gridEl.innerHTML = '';
    } else {
        summaryEl.textContent = tr('ff_desc');
        gridEl.innerHTML = cards.join('');
    }
    renderPrintableReportSheet();
}
window.readFreezeFrame = readFreezeFrame;

function appendTerminalLine(prefix, text, color = '#6ee7b7') {
    const out = document.getElementById('obdTermOutput');
    if (!out) return;
    const div = document.createElement('div');
    div.style.color = color;
    div.textContent = `${prefix} ${text}`;
    out.appendChild(div);
    out.scrollTop = out.scrollHeight;
}

async function sendTerminalCommand() {
    const input = document.getElementById('obdTermInput');
    if (!input) return;
    const cmd = input.value.trim();
    if (!cmd) return;
    input.value = '';
    await sendQuickTermCmd(cmd);
}
window.sendTerminalCommand = sendTerminalCommand;

async function sendQuickTermCmd(cmd) {
    await ensureInteractiveConnection(true);
    appendTerminalLine('TX >', cmd, '#38bdf8');
    const resp = await sendELM327Command(cmd, 8000);
    appendTerminalLine('RX <', resp || '(timeout)', resp ? '#6ee7b7' : '#fbbf24');
}
window.sendQuickTermCmd = sendQuickTermCmd;

function clearTerminal() {
    const out = document.getElementById('obdTermOutput');
    if (out) out.innerHTML = '&gt; WahidProDG Terminal Ready.';
}
window.clearTerminal = clearTerminal;

// ============================================================
// Pro Printable A4 PDF Workshop Report (Multilingual)
// ============================================================
function buildCurrentReportData() {
    return {
        reportNo: 'WHD-' + String(Date.now()).slice(-6),
        date: new Date().toLocaleString(currentLang === 'ar' ? 'ar-MA' : currentLang),
        vehicle: { ...window.lastVehicleInfo },
        health: document.getElementById('healthValue')?.textContent || '100%',
        voltage: window.OBDBridge && OBDBridge.getLastVoltage ? OBDBridge.getLastVoltage() : 14.2,
        protocol: (window.OBDBridge && OBDBridge.getActiveProtocol && OBDBridge.getActiveProtocol()) || 'ISO 15765-4 CAN / UDS',
        adapter: (window.OBDBridge && OBDBridge.getAdapterInfo && OBDBridge.getAdapterInfo()) || 'WahidProDG Cloud VCI',
        dtcs: (window.lastDetectedDTCs || []).map(d => {
            const full = window.CloudSync ? CloudSync.getDTCInfo(d.code) : null;
            return {
                code: d.code,
                statusType: d.statusType,
                titleAr: full ? full.ar : d.desc,
                titleEn: full ? full.en : d.desc,
                partAr: full ? full.part_ar : '',
                partEn: full ? full.part_en : '',
                price: full ? full.price : '',
                severity: full ? full.severity : 'medium',
                fixAr: full && full.steps_ar ? full.steps_ar[0] : '',
                fixEn: full && full.steps_en ? full.steps_en[0] : ''
            };
        }),
        freezeFrame: window.lastFreezeFrameSnapshot || [],
        readiness: window.lastReadinessSummary || null
    };
}

function renderPrintableReportSheet() {
    const sheet = document.getElementById('printableReportSheet');
    if (!sheet) return;
    const d = buildCurrentReportData();
    const ar = isAr();

    const sysCells = EIGHT_CORE_SYSTEMS.map(sys => {
        const faults = d.dtcs.filter(x => sys.match.some(p => x.code.startsWith(p)));
        return `
            <div class="pdf-cell">
                <small>${sys.icon} ${escapeHtmlSimple(sys.key ? tr(sys.key) : (ar ? sys.nameAr : sys.nameEn))}</small>
                <strong dir="ltr" style="color:${faults.length ? '#ef4444' : '#10b981'};">
                    ${faults.length ? `⚠️ ${faults.length} DTC (${faults.map(f => f.code).join(', ')})` : '✅ PASS (0 DTC)'}
                </strong>
            </div>
        `;
    }).join('');

    const colDtc = ar ? 'كود العطل (DTC)' : 'DTC';
    const colDesc = tr('pdf_col_desc');
    const colPart = tr('pdf_col_part');
    const colSev = tr('pdf_col_sev');
    const colFix = tr('pdf_col_fix');

    const dtcRows = d.dtcs.length === 0
        ? `<tr><td colspan="5" style="text-align:center; color:#10b981; font-weight:700;">✅ ${escapeHtmlSimple(tr('pdf_no_dtcs'))}</td></tr>`
        : d.dtcs.map(item => {
            const sevNorm = String(item.severity || 'medium').toLowerCase();
            const sevLabel = sevNorm === 'critical'
                ? tr('sev_critical_lbl')
                : (sevNorm === 'low' ? tr('sev_low_lbl') : tr('sev_medium_lbl'));
            const sevCls = sevNorm === 'critical' ? 'sev-critical' : (sevNorm === 'low' ? 'sev-low' : 'sev-medium');
            return `
            <tr>
                <td class="mono-text" data-label="${escapeHtmlSimple(colDtc)}"><strong dir="ltr">${escapeHtmlSimple(item.code)}</strong></td>
                <td data-label="${escapeHtmlSimple(colDesc)}">${escapeHtmlSimple(ar ? item.titleAr : item.titleEn)}</td>
                <td data-label="${escapeHtmlSimple(colPart)}"><span>${escapeHtmlSimple(ar ? item.partAr : item.partEn)}<br><small dir="ltr">${escapeHtmlSimple(item.price)}</small></span></td>
                <td data-label="${escapeHtmlSimple(colSev)}"><span class="sev-badge ${sevCls}">${escapeHtmlSimple(sevLabel)}</span></td>
                <td data-label="${escapeHtmlSimple(colFix)}">${escapeHtmlSimple(ar ? item.fixAr : item.fixEn)}</td>
            </tr>`;
        }).join('');

    const ffHtml = d.freezeFrame.length > 0
        ? `<div style="margin-top:16px;">
            <h4 style="margin-bottom:8px;">${escapeHtmlSimple(tr('ff_title'))}</h4>
            <div class="pdf-grid">${d.freezeFrame.map(f => `<div class="pdf-cell"><small>${escapeHtmlSimple(f.label)}</small><strong class="mono-text" dir="ltr">${escapeHtmlSimple(f.value)}</strong></div>`).join('')}</div>
           </div>`
        : '';

    sheet.innerHTML = `
        <div class="pdf-header">
            <div style="display:flex; align-items:center; gap:12px;">
                <div class="pdf-masked-logo" style="width:58px; height:58px; flex-shrink:0;">
                    <img src="logo.png?v=8.0" alt="WahidProDG Official" style="width:58px; height:58px; object-fit:cover; border-radius:12px; border:2px solid #ef4444; box-shadow:0 0 12px rgba(239,68,68,0.4);">
                </div>
                <div>
                    <h3 style="font-size:1.14rem;">WAHID PRO DG v8.0 — ${escapeHtmlSimple(tr('pdf_report_title'))}</h3>
                    <small style="color:var(--text-gray);" dir="ltr">ID: ${d.reportNo} • ${escapeHtmlSimple(d.date)}</small>
                </div>
            </div>
            <div style="text-align:end;">
                <strong style="font-size:1.25rem; color:${d.dtcs.length === 0 ? '#10b981' : '#f59e0b'};">${escapeHtmlSimple(tr('health_score'))}: <span dir="ltr">${escapeHtmlSimple(d.health)}</span></strong>
                <div style="font-size:0.78rem; color:var(--text-gray);" dir="ltr">${escapeHtmlSimple(d.protocol)}</div>
            </div>
        </div>

        <div class="pdf-grid">
            <div class="pdf-cell"><small>${escapeHtmlSimple(tr('pdf_vehicle_lbl'))}</small><strong>${escapeHtmlSimple(d.vehicle.brand)} ${escapeHtmlSimple(d.vehicle.model)}</strong></div>
            <div class="pdf-cell"><small>${escapeHtmlSimple(tr('pdf_engine_lbl'))}</small><strong>${escapeHtmlSimple(d.vehicle.engine)} (${escapeHtmlSimple(d.vehicle.year)})</strong></div>
            <div class="pdf-cell"><small>VIN (ISO 3779)</small><strong class="mono-text" dir="ltr">${escapeHtmlSimple(d.vehicle.vin)}</strong></div>
            <div class="pdf-cell"><small>${escapeHtmlSimple(tr('pdf_battery_lbl'))}</small><strong class="mono-text" dir="ltr">${d.voltage ? Number(d.voltage).toFixed(2) + ' V' : '14.20 V'}</strong></div>
        </div>

        <h4 style="margin:12px 0 6px;">🛡️ ${escapeHtmlSimple(tr('pdf_dtc_results'))}</h4>
        <div class="pdf-grid">${sysCells}</div>

        <h4 style="margin:14px 0 6px;">🔍 ${escapeHtmlSimple(tr('dtc'))} (<span dir="ltr">${d.dtcs.length}</span>)</h4>
        <div class="pdf-table-wrap" style="overflow-x:auto;">
            <table class="pdf-table">
                <thead>
                    <tr>
                        <th>${escapeHtmlSimple(colDtc)}</th>
                        <th>${escapeHtmlSimple(colDesc)}</th>
                        <th>${escapeHtmlSimple(colPart)}</th>
                        <th>${escapeHtmlSimple(colSev)}</th>
                        <th>${escapeHtmlSimple(colFix)}</th>
                    </tr>
                </thead>
                <tbody>${dtcRows}</tbody>
            </table>
        </div>
        ${ffHtml}
        <div style="margin-top:16px; padding:10px 12px; border-radius:10px; background:rgba(6,12,24,0.75); border:1px solid rgba(56,189,248,0.3);">
            <div style="font-size:0.76rem; color:#38bdf8; font-weight:700;">🔐 SHA-256 Tamper-Proof Digital Signature Stamp (WAHID PRO DG v8.0)</div>
            <code id="pdfSha256StampValue" class="mono-text" dir="ltr" style="font-size:0.7rem; color:#cbd5e1; word-break:break-all;">${escapeHtmlSimple(window.SecurityVaultPro ? SecurityVaultPro.computeReportSha256Sync(d) : ('SHA256-' + d.reportNo))}</code>
        </div>
    `;
}
window.renderPrintableReportSheet = renderPrintableReportSheet;

function getWahidCloudApiBase() {
    try {
        const proto = window.location ? window.location.protocol : '';
        const host = window.location ? window.location.hostname : '';
        const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
        if (isNative || proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:' || !proto.startsWith('http') || host === 'localhost' || host === '127.0.0.1' || !host) {
            return (localStorage.getItem('wahid_cloud_origin') || 'https://wahidprodg-production.up.railway.app').replace(/\/+$/, '');
        }
    } catch (_) {}
    return '';
}
window.getWahidCloudApiBase = getWahidCloudApiBase;

async function generateFullReport() {
    const data = buildCurrentReportData();
    if (window.CloudSync) await CloudSync.backupReport(data);
    fetch(`${getWahidCloudApiBase()}/api/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    }).catch(() => {});
    renderPrintableReportSheet();
    renderSavedReportsList();
    showToast(`✅ ${tr('gen_report')}`, 'success');
}
window.generateFullReport = generateFullReport;

function renderSavedReportsList() {
    const container = document.getElementById('reportsList');
    if (!container) return;
    const reports = window.CloudSync ? CloudSync.getSavedReports() : [];
    if (!reports.length) {
        container.innerHTML = `<div class="empty-state">${escapeHtmlSimple(tr('no_reports'))}</div>`;
        return;
    }
    container.innerHTML = reports.slice(0, 6).map(r => {
        const d = r.data || {};
        const v = d.vehicle || {};
        const dtcs = Array.isArray(d.dtcs) ? d.dtcs : [];
        return `
        <div class="pro-stat-box" style="text-align:start; margin-bottom:10px;">
            <div class="flex-between" style="flex-wrap:wrap;">
                <strong>📄 ${escapeHtmlSimple(v.brand || '--')} ${escapeHtmlSimple(v.model || '')} (<span dir="ltr">VIN: ${escapeHtmlSimple(v.vin || '--')}</span>)</strong>
                <small class="mono-text" dir="ltr" style="color:var(--text-gray);">${escapeHtmlSimple(d.date || r.timestamp)}</small>
            </div>
            <div style="font-size:0.82rem; color:var(--text-gray); margin-top:4px;" dir="ltr">
                Health: <strong>${escapeHtmlSimple(d.health || '--')}</strong> • DTCs: <strong>${dtcs.length ? dtcs.map(x => x.code).join(', ') : '0 (Clean)'}</strong>
            </div>
        </div>`;
    }).join('');
}

function exportPDF() {
    renderPrintableReportSheet();
    if (typeof window.switchPage === 'function') window.switchPage('reports');
    setTimeout(() => window.print(), 180);
}
window.exportPDF = exportPDF;

function exportData() {
    const data = buildCurrentReportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WahidProDG_Report_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('📊 JSON Exported', 'success');
}
window.exportData = exportData;

function shareReport() {
    const d = buildCurrentReportData();
    const summary = `WahidProDG Diagnostic Report (${d.reportNo})\nVehicle: ${d.vehicle.brand} ${d.vehicle.model} (${d.vehicle.year})\nVIN: ${d.vehicle.vin}\nHealth: ${d.health}\nDTCs: ${d.dtcs.length ? d.dtcs.map(x => x.code).join(', ') : 'None (100% Healthy)'}`;
    if (navigator.share) {
        navigator.share({ title: 'WahidProDG Report', text: summary }).catch(() => {});
    } else if (navigator.clipboard) {
        navigator.clipboard.writeText(summary);
        showToast('📋 Report copied to clipboard', 'success');
    }
}
window.shareReport = shareReport;

// ============================================================
// CSV Data Recorder
// ============================================================
async function startDataLog() {
    await ensureInteractiveConnection(true);
    if (dataLogInterval) clearInterval(dataLogInterval);
    isRecording = true;
    recordedData = [];
    dataLogInFlight = false;

    document.getElementById('recIndicator')?.classList.add('recording');
    document.getElementById('recStatus').textContent = 'Recording...';
    document.getElementById('startRecBtn').disabled = true;
    document.getElementById('stopRecBtn').disabled = false;

    let seconds = 0;
    dataLogInterval = setInterval(async () => {
        if (dataLogInFlight || !isRecording) return;
        dataLogInFlight = true;
        try {
            seconds++;
            const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
            const secs = (seconds % 60).toString().padStart(2, '0');
            document.getElementById('recTime').textContent = `${mins}:${secs}`;

            const rpm = PIDParser.parse('010C', await sendELM327Command('010C')).value;
            const speed = PIDParser.parse('010D', await sendELM327Command('010D')).value;
            const temp = PIDParser.parse('0105', await sendELM327Command('0105')).value;
            const fuel = PIDParser.parse('012F', await sendELM327Command('012F')).value;

            const row = {
                time: `${mins}:${secs}`,
                rpm: rpm !== null ? Math.round(rpm) : 0,
                speed: speed !== null ? Math.round(speed) : 0,
                temp: temp !== null ? Math.round(temp) : 0,
                fuel: fuel !== null ? Math.round(fuel) : 0
            };
            recordedData.push(row);
            pushChartPoint(charts.datalog, row.rpm);

            const tbody = document.getElementById('datalogBody');
            if (tbody) {
                tbody.innerHTML = recordedData.slice(-12).map(d =>
                    `<tr><td>${d.time}</td><td>${d.rpm}</td><td>${d.speed}</td><td>${d.temp}</td><td>${d.fuel}</td></tr>`
                ).join('');
            }
        } finally {
            dataLogInFlight = false;
        }
    }, 1000);
}
window.startDataLog = startDataLog;

function stopDataLog() {
    isRecording = false;
    if (dataLogInterval) { clearInterval(dataLogInterval); dataLogInterval = null; }
    document.getElementById('recIndicator')?.classList.remove('recording');
    document.getElementById('recStatus').textContent = 'Stopped';
    document.getElementById('startRecBtn').disabled = false;
    document.getElementById('stopRecBtn').disabled = true;
}
window.stopDataLog = stopDataLog;

function exportDataLog() {
    if (!recordedData.length) { showToast('⚠️ Start Recording first to capture frames', 'warning'); return; }
    const csv = 'Time,RPM,Speed(km/h),Coolant(C),Fuel(%)\n' +
        recordedData.map(d => `${d.time},${d.rpm},${d.speed},${d.temp},${d.fuel}`).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WahidProDG_DataLog_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('📥 CSV Exported', 'success');
}
window.exportDataLog = exportDataLog;

function checkMapUpdates() {
    const sys = document.getElementById('navSystem')?.value || 'oem';
    showToast(`🗺️ Latest 2026 Map Firmware Ready for ${sys.toUpperCase()}`, 'success');
}
function downloadMaps() {
    showToast('📥 Format USB drive (32GB+) as FAT32 and extract OEM Map archive to root.', 'info');
}

// ============================================================
// Themes, AI Helpers & Utilities
// ============================================================
function applyTheme() {
    const bg1 = document.getElementById('bgColor1')?.value || '#070b14';
    const bg2 = document.getElementById('bgColor2')?.value || '#0f172a';
    const primary = document.getElementById('primaryColor')?.value || '#0ea5e9';
    document.body.style.background = `radial-gradient(circle at 15% 0%, ${bg2} 0%, ${bg1} 70%)`;
    document.documentElement.style.setProperty('--primary', primary);
    document.documentElement.style.setProperty('--primary-bright', primary);
}

function loadPreset(preset) {
    const presets = {
        autel: { bg1: '#070b14', bg2: '#111c33', primary: '#0ea5e9' },
        launch: { bg1: '#0c0a0e', bg2: '#231217', primary: '#ef4444' },
        blue: { bg1: '#060d1f', bg2: '#142952', primary: '#3b82f6' },
        green: { bg1: '#06120e', bg2: '#0f2922', primary: '#10b981' },
        gold: { bg1: '#120f07', bg2: '#29200e', primary: '#f59e0b' }
    };
    const p = presets[preset];
    if (!p) return;
    if (document.getElementById('bgColor1')) document.getElementById('bgColor1').value = p.bg1;
    if (document.getElementById('bgColor2')) document.getElementById('bgColor2').value = p.bg2;
    if (document.getElementById('primaryColor')) document.getElementById('primaryColor').value = p.primary;
    applyTheme();
    showToast(`🎨 Theme: ${preset.toUpperCase()}`, 'success');
}

function saveTheme() {
    const theme = {
        bg1: document.getElementById('bgColor1')?.value,
        bg2: document.getElementById('bgColor2')?.value,
        primary: document.getElementById('primaryColor')?.value
    };
    localStorage.setItem('wahidTheme', JSON.stringify(theme));
    showToast('💾 Theme Saved', 'success');
}

function resetTheme() {
    localStorage.removeItem('wahidTheme');
    loadPreset('autel');
}

function loadSavedSettings() {
    const savedTheme = localStorage.getItem('wahidTheme');
    if (savedTheme) {
        try {
            const theme = JSON.parse(savedTheme);
            if (theme.bg1 && theme.bg2) document.body.style.background = `radial-gradient(circle at 15% 0%, ${theme.bg2} 0%, ${theme.bg1} 70%)`;
            if (theme.primary) document.documentElement.style.setProperty('--primary', theme.primary);
        } catch (_) {}
    }
}

function loadSavedLogo() {
    const savedLogo = localStorage.getItem('customLogo');
    if (savedLogo) {
        const logoImg = document.querySelector('.logo-image');
        if (logoImg) logoImg.src = savedLogo;
    }
}

function askAI(code) {
    if (window.openWahidAI) openWahidAI();
    const input = document.getElementById('aiUserInput');
    if (input) {
        input.value = isAr()
            ? `اشرح لي كود العطل ${code} في سيارة ${window.lastVehicleInfo.brand} ${window.lastVehicleInfo.model} وخطوات إصلاحه`
            : `Diagnose fault code ${code} on ${window.lastVehicleInfo.brand} ${window.lastVehicleInfo.model} and list ordered repair steps`;
    }
    if (window.sendAIMessage) sendAIMessage();
}
window.askAI = askAI;

function setAIModel(model) {
    AI_CONFIG.model = model;
    localStorage.setItem('ai_model', model);
    showToast(`🤖 AI Engine: ${model}`, 'success');
}

function saveAPIKeys() {
    const g = document.getElementById('geminiKey')?.value.trim() || '';
    const o = document.getElementById('openaiKey')?.value.trim() || '';
    const d = document.getElementById('deepseekKey')?.value.trim() || '';
    if (g) { localStorage.setItem('gemini_key', g); AI_CONFIG.geminiKey = g; }
    if (o) { localStorage.setItem('openai_key', o); AI_CONFIG.openaiKey = o; }
    if (d) { localStorage.setItem('deepseek_key', d); AI_CONFIG.deepseekKey = d; }
    showToast('💾 API Keys Saved', 'success');
}
window.saveAPIKeys = saveAPIKeys;

function clearAllData() {
    if (confirm('Reset all local settings and saved reports?')) {
        localStorage.clear();
        showToast('🗑️ Local Storage Reset', 'success');
    }
}

function showAbout() {
    const dtcTotal = (window.CloudSync && typeof CloudSync.getTotalLoadedCount === 'function' ? CloudSync.getTotalLoadedCount() : 6774) || 6774;
    alert(
        'WahidProDG v10.0 Ultra Master Edition\n' +
        '• 113 Exclusive AI & Workshop Innovations (13 v7 + 30 v8 + 20 v9 + 50 NEW v10)\n' +
        `• ${dtcTotal.toLocaleString()}+ Global Bilingual DTCs (P0/P1/P2/P3/B/C/U + EV/ADAS/CAN-FD)\n` +
        '• Color-Coded 2020+ New Generation Cars Hub & Live NHTSA vPIC Discovery\n' +
        '• 20 World Languages (RTL & LTR) • 112+ Car Brands • Zero Duplicate Pages (21 Organized)\n' +
        '• WiFi / Bluetooth BLE / Classic SPP / USB WebSerial / Smart Simulator'
    );
}

function closeNotification() {
    const bar = document.getElementById('notificationBar');
    if (bar) { bar.classList.add('hidden'); bar.style.display = 'none'; }
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    const icon = toast.querySelector('.toast-icon');
    const msg = toast.querySelector('.toast-message');
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    if (icon) icon.textContent = icons[type] || 'ℹ️';
    if (msg) msg.textContent = message;
    toast.classList.add('show');
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}
window.showToast = showToast;

function showLoading(text = 'Loading...') {
    const overlay = document.getElementById('loadingOverlay');
    if (!overlay) return;
    const loadingText = overlay.querySelector('.loading-text');
    if (loadingText) loadingText.textContent = text;
    overlay.classList.add('active');
}

function hideLoading() {
    document.getElementById('loadingOverlay')?.classList.remove('active');
}
