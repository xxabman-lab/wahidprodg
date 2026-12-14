/**
 * 🤖 WahidProDG 2026+ | Multilingual AI Mechanic Advisor & Interactive SVG Locator
 * Supports all 20 World Languages via WorldI18n, binds automatically to scan results,
 * renders the interactive X-Ray Vehicle Component SVG, Global Store pricing links
 * (AutoDoc, Oscaro, RockAuto, Amazon, eBay), and localized YouTube tutorials.
 */

const AIMechanicAdvisor = (function () {
    const SVG_ZONES = {
        cooling:      { x: 112, y: 170, labelAr: 'الرديتر / الثرموستات / حساس ECT', labelEn: 'Radiator / Thermostat / ECT' },
        battery_alt:  { x: 158, y: 92,  labelAr: 'البطارية 12V والدينامو', labelEn: '12V Battery & Alternator' },
        timing_vvt:   { x: 175, y: 170, labelAr: 'التوقيت وصمام الكامات VVT', labelEn: 'Timing Chain & VVT Solenoid' },
        air_intake:   { x: 205, y: 246, labelAr: 'مسار السحب وحساس MAF / MAP', labelEn: 'Air Intake & MAF / MAP Sensor' },
        turbo:        { x: 215, y: 122, labelAr: 'شاحن التيربو وصمام الضغط', labelEn: 'Turbocharger & Boost Solenoid' },
        ignition:     { x: 242, y: 170, labelAr: 'الكويلات وشمعات الإشعال', labelEn: 'Ignition Coils & Spark Plugs' },
        fuel_rail:    { x: 256, y: 145, labelAr: 'مسطرة الوقود والبخاخات', labelEn: 'Fuel Rail, HPFP & Injectors' },
        engine_bottom:{ x: 230, y: 198, labelAr: 'أسفل المحرك (حساس الكرنك / الطرق)', labelEn: 'Lower Block (CKP & Knock Sensor)' },
        throttle:     { x: 274, y: 222, labelAr: 'بوابة الهواء الإلكترونية TPS', labelEn: 'Electronic Throttle Body (TPS)' },
        egr:          { x: 292, y: 132, labelAr: 'صمام ومبرد تدوير العادم EGR', labelEn: 'EGR Valve & Cooler' },
        ecu_can:      { x: 295, y: 78,  labelAr: 'كمبيوتر المحرك ECU وشبكة CAN', labelEn: 'ECU / PCM & CAN Bus Box' },
        transmission: { x: 332, y: 170, labelAr: 'ناقل الحركة (القير) ووحدة TCM', labelEn: 'Transmission & TCM Solenoids' },
        exhaust_o2:   { x: 368, y: 148, labelAr: 'حساس الأكسجين العلوي O2 / NOx', labelEn: 'Upstream O2 / Lambda Sensor' },
        cabin_srs:    { x: 425, y: 170, labelAr: 'المقصورة / الإيرباج SRS / BSI', labelEn: 'Cabin SRS Airbag & BCM/BSI' },
        exhaust_cat:  { x: 472, y: 148, labelAr: 'المحول الحفاز (دبة البيئة) وحساس O2', labelEn: 'Catalytic Converter & Rear O2' },
        exhaust_dpf:  { x: 548, y: 148, labelAr: 'فلتر الجزيئات DPF ونظام AdBlue', labelEn: 'DPF Filter & SCR AdBlue' },
        fuel_tank:    { x: 618, y: 198, labelAr: 'خزان الوقود ونظام التبخير EVAP', labelEn: 'Fuel Tank & EVAP Canister' },
        wheels_abs:   { x: 205, y: 44,  labelAr: 'حساسات سرعة العجلات ووحدة ABS', labelEn: 'Wheel Speed Sensors & ABS' }
    };

    const YT_REPAIR_WORD = {
        ar: 'اصلاح واستبدال', en: 'repair replacement fix', fr: 'réparation remplacement',
        es: 'reparacion cambiar', de: 'Reparatur wechseln', it: 'riparazione sostituzione',
        pt: 'reparo trocar', ru: 'ремонт замена', tr: 'tamiri değişimi',
        zh: '维修 更换', ja: '修理 交換', ko: '수리 교체',
        nl: 'reparatie vervangen', pl: 'naprawa wymiana', hi: 'repair replacement',
        uk: 'ремонт заміна', sv: 'reparation byte', ro: 'reparatie inlocuire',
        el: 'επισκευή αλλαγή', id: 'cara memperbaiki ganti'
    };

    let selectedCode = 'P0300';

    function getLang() {
        return (typeof window !== 'undefined' && window.currentLang) ||
               (typeof document !== 'undefined' && document.documentElement.lang) || 'ar';
    }

    function tr(key) {
        return (typeof window !== 'undefined' && window.WorldI18n) ? window.WorldI18n.t(key, getLang()) : key;
    }

    function escapeHtml(s) {
        return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function getVehicleMeta() {
        const v = (typeof window !== 'undefined' && window.lastVehicleInfo) ? window.lastVehicleInfo : {};
        return {
            brand: (v.brand && v.brand !== '--') ? v.brand : 'Volkswagen',
            model: (v.model && v.model !== '--' && v.model !== 'OBD-II ECU') ? v.model : 'Golf 8',
            year: (v.year && v.year !== '--') ? v.year : '2023',
            engine: (v.engine && v.engine !== '--') ? v.engine : '',
            vin: (v.vin && v.vin !== '--') ? v.vin : ''
        };
    }

    function buildStoreLinks(dtcInfo, vehicle) {
        const cleanBrand = vehicle.brand.replace(/\/.*/, '').trim();
        const carPrefix = [cleanBrand, vehicle.model, vehicle.year].filter(Boolean).join(' ').trim();
        const partQuery = `${carPrefix} ${dtcInfo.part_en}`.replace(/\s+/g, ' ').trim();
        const enc = encodeURIComponent(partQuery);

        return [
            { name: 'AutoDoc', badge: '🇪🇺 OEM Store', color: '#f97316', url: `https://www.autodoc.co.uk/spares-search?keyword=${enc}` },
            { name: 'Oscaro', badge: '🇫🇷 Catalog', color: '#0ea5e9', url: `https://www.oscaro.com/fr/search?q=${enc}` },
            { name: 'RockAuto', badge: '🇺🇸 Parts', color: '#ef4444', url: `https://www.rockauto.com/en/partsearch/?partnum=${encodeURIComponent(dtcInfo.part_en)}` },
            { name: 'Amazon Auto', badge: '⚡ Global', color: '#eab308', url: `https://www.amazon.com/s?k=${enc}&i=automotive` },
            { name: 'eBay Motors', badge: '🔧 New/Used', color: '#22c55e', url: `https://www.ebay.com/sch/i.html?_nkw=${enc}&_sacat=6000` }
        ];
    }

    function buildVideoTutorials(dtcInfo, vehicle, lang) {
        const cleanBrand = vehicle.brand.replace(/\/.*/, '').trim();
        const carStr = [cleanBrand, vehicle.model, vehicle.year].filter(Boolean).join(' ').trim();
        const kw = YT_REPAIR_WORD[lang] || YT_REPAIR_WORD.en;
        const partLocalized = lang === 'ar' ? dtcInfo.part_ar : dtcInfo.part_en;

        const qNative = encodeURIComponent(`${carStr} ${dtcInfo.code} ${partLocalized} ${kw}`);
        const qGlobal = encodeURIComponent(`${carStr} ${dtcInfo.code} ${dtcInfo.part_en} diagnosis replacement`);
        const qTest = encodeURIComponent(`how to test ${dtcInfo.part_en} multimeter OBD2 ${dtcInfo.code}`);

        return [
            {
                title: `${dtcInfo.code} — ${carStr}: ${partLocalized} (${kw})`,
                sub: 'YouTube Step-by-Step Vehicle Repair Guide',
                tag: lang.toUpperCase() + ' HD',
                url: `https://www.youtube.com/results?search_query=${qNative}`
            },
            {
                title: `${cleanBrand} ${vehicle.model} ${dtcInfo.code} — ${dtcInfo.part_en} Replacement`,
                sub: 'Global OEM Workshop Walkthrough',
                tag: 'Pro Guide',
                url: `https://www.youtube.com/results?search_query=${qGlobal}`
            },
            {
                title: `${dtcInfo.part_en} — Multimeter & Live OBD-II Testing (${dtcInfo.code})`,
                sub: 'Electrical & Sensor Verification Before Replacement',
                tag: 'Bench Test',
                url: `https://www.youtube.com/results?search_query=${qTest}`
            }
        ];
    }

    function renderVehicleLocatorSVG(activeZoneKey, dtcInfo, lang) {
        const isAr = lang === 'ar';
        const zone = SVG_ZONES[activeZoneKey] || SVG_ZONES.air_intake;
        const zoneLabel = isAr ? zone.labelAr : zone.labelEn;
        const isAbs = activeZoneKey === 'wheels_abs';

        const absExtraPins = isAbs
            ? `<circle cx="205" cy="296" r="9" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="3 2"/>
               <circle cx="575" cy="44" r="9" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="3 2"/>
               <circle cx="575" cy="296" r="9" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="3 2"/>`
            : '';

        const allDots = Object.entries(SVG_ZONES).map(([k, z]) => {
            const isActive = k === activeZoneKey;
            const title = escapeHtml(isAr ? z.labelAr : z.labelEn);
            return `
                <g class="svg-zone-node" onclick="AIMechanicAdvisor.previewZone('${k}')" style="cursor:pointer;">
                    <title>${title}</title>
                    <circle cx="${z.x}" cy="${z.y}" r="${isActive ? 9 : 5}"
                        fill="${isActive ? '#ef4444' : '#0ea5e9'}"
                        fill-opacity="${isActive ? '1' : '0.48'}"
                        stroke="${isActive ? '#ffffff' : '#38bdf8'}"
                        stroke-width="${isActive ? '2.5' : '1'}"/>
                </g>`;
        }).join('');

        const boxW = 248;
        const boxH = 44;
        const bx = Math.min(745 - boxW, Math.max(15, zone.x - boxW / 2));
        const by = zone.y > 180 ? Math.max(12, zone.y - 74) : Math.min(284, zone.y + 32);

        return `
        <svg viewBox="0 0 760 340" class="locator-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Vehicle Component Locator">
            <defs>
                <radialGradient id="pulseGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stop-color="#ef4444" stop-opacity="0.75"/>
                    <stop offset="100%" stop-color="#ef4444" stop-opacity="0"/>
                </radialGradient>
                <linearGradient id="bodyGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stop-color="#0f172a"/>
                    <stop offset="50%" stop-color="#1e293b"/>
                    <stop offset="100%" stop-color="#0f172a"/>
                </linearGradient>
            </defs>
            <rect width="760" height="340" rx="14" fill="#070d19"/>
            <g stroke="rgba(56,189,248,0.07)" stroke-width="1">
                <line x1="0" y1="85" x2="760" y2="85"/><line x1="0" y1="170" x2="760" y2="170"/><line x1="0" y1="255" x2="760" y2="255"/>
                <line x1="150" y1="0" x2="150" y2="340"/><line x1="300" y1="0" x2="300" y2="340"/><line x1="450" y1="0" x2="450" y2="340"/><line x1="600" y1="0" x2="600" y2="340"/>
            </g>
            <rect x="168" y="26" width="74" height="30" rx="8" fill="#1e293b" stroke="#475569" stroke-width="2"/>
            <rect x="168" y="284" width="74" height="30" rx="8" fill="#1e293b" stroke="#475569" stroke-width="2"/>
            <rect x="538" y="26" width="74" height="30" rx="8" fill="#1e293b" stroke="#475569" stroke-width="2"/>
            <rect x="538" y="284" width="74" height="30" rx="8" fill="#1e293b" stroke="#475569" stroke-width="2"/>
            <path d="M 78 120 Q 72 170 78 220 L 130 264 L 645 264 Q 692 252 696 170 Q 692 88 645 76 L 130 76 Z"
                  fill="url(#bodyGrad)" stroke="#334155" stroke-width="2.5"/>
            <path d="M 80 105 L 98 92 L 98 122 Z" fill="#38bdf8" fill-opacity="0.55"/>
            <path d="M 80 235 L 98 248 L 98 218 Z" fill="#38bdf8" fill-opacity="0.55"/>
            <rect x="684" y="96" width="10" height="32" rx="4" fill="#ef4444" fill-opacity="0.7"/>
            <rect x="684" y="212" width="10" height="32" rx="4" fill="#ef4444" fill-opacity="0.7"/>
            <rect x="102" y="114" width="18" height="112" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-opacity="0.55" stroke-width="1.5"/>
            <rect x="140" y="80" width="36" height="24" rx="4" fill="#172554" stroke="#60a5fa" stroke-width="1.2"/>
            <rect x="276" y="66" width="38" height="24" rx="4" fill="#1e1b4b" stroke="#818cf8" stroke-width="1.2"/>
            <rect x="172" y="128" width="128" height="84" rx="8" fill="#0f172a" stroke="#64748b" stroke-width="2"/>
            <line x1="204" y1="142" x2="204" y2="198" stroke="#334155" stroke-width="2"/>
            <line x1="230" y1="142" x2="230" y2="198" stroke="#334155" stroke-width="2"/>
            <line x1="256" y1="142" x2="256" y2="198" stroke="#334155" stroke-width="2"/>
            <line x1="282" y1="142" x2="282" y2="198" stroke="#334155" stroke-width="2"/>
            <path d="M 135 246 L 274 246 L 274 212" fill="none" stroke="#38bdf8" stroke-width="6" stroke-linecap="round" stroke-opacity="0.35"/>
            <path d="M 300 138 L 358 148 L 358 192 L 300 202 Z" fill="#1e293b" stroke="#64748b" stroke-width="1.8"/>
            <path d="M 295 148 L 682 148" fill="none" stroke="#94a3b8" stroke-width="5" stroke-opacity="0.45"/>
            <rect x="446" y="136" width="52" height="24" rx="7" fill="#334155" stroke="#94a3b8" stroke-width="1.4"/>
            <rect x="522" y="135" width="54" height="26" rx="6" fill="#1e293b" stroke="#f59e0b" stroke-opacity="0.6" stroke-width="1.4"/>
            <path d="M 352 92 L 535 92 L 555 248 L 352 248 Z" fill="rgba(15,23,42,0.35)" stroke="#334155" stroke-dasharray="4 4"/>
            <rect x="590" y="178" width="58" height="44" rx="8" fill="#172554" fill-opacity="0.55" stroke="#38bdf8" stroke-opacity="0.45"/>
            <text x="26" y="28" fill="#64748b" font-size="11" font-family="sans-serif">${isAr ? '◀ مقدمة السيارة (المحرك)' : '◀ FRONT (ENGINE BAY)'}</text>
            <text x="615" y="28" fill="#64748b" font-size="11" font-family="sans-serif">${isAr ? 'خلفية السيارة ▶' : 'REAR (EXHAUST/TANK) ▶'}</text>
            ${absExtraPins}
            <circle cx="${zone.x}" cy="${zone.y}" r="28" fill="url(#pulseGlow)">
                <animate attributeName="r" values="14;32;14" dur="1.8s" repeatCount="indefinite"/>
                <animate attributeName="opacity" values="0.95;0.25;0.95" dur="1.8s" repeatCount="indefinite"/>
            </circle>
            <circle cx="${zone.x}" cy="${zone.y}" r="16" fill="none" stroke="#ef4444" stroke-width="2" stroke-dasharray="4 3"/>
            ${allDots}
            <line x1="${zone.x}" y1="${zone.y}" x2="${bx + boxW / 2}" y2="${by + (by > zone.y ? 0 : boxH)}"
                  stroke="#ef4444" stroke-width="1.8" stroke-dasharray="3 2"/>
            <g transform="translate(${bx}, ${by})">
                <rect width="${boxW}" height="${boxH}" rx="8" fill="#0f172a" stroke="#ef4444" stroke-width="1.6"/>
                <text x="${boxW / 2}" y="18" fill="#f87171" font-size="11" font-weight="bold" text-anchor="middle" font-family="Cairo, sans-serif">
                    📍 ${escapeHtml(dtcInfo.code)} — ${escapeHtml(zoneLabel)}
                </text>
                <text x="${boxW / 2}" y="35" fill="#e2e8f0" font-size="10.5" text-anchor="middle" font-family="Cairo, sans-serif">
                    ${escapeHtml((isAr ? dtcInfo.part_ar : dtcInfo.part_en).slice(0, 36))}
                </text>
            </g>
        </svg>`;
    }

    async function analyzeAndRender(code = null) {
        const container = document.getElementById('aiAdvisorWorkspace');
        if (!container) return;

        if (window.CloudSync) await CloudSync.loadLocalJsonDB();
        const lang = getLang();
        const isAr = lang === 'ar';
        const detected = Array.isArray(window.lastDetectedDTCs) ? window.lastDetectedDTCs : [];

        if (code) {
            selectedCode = String(code).toUpperCase().trim();
        } else if (detected.length > 0 && (!selectedCode || !detected.some(d => d.code === selectedCode))) {
            selectedCode = detected[0].code;
        }

        const dtcInfo = (window.CloudSync && CloudSync.getDTCInfo(selectedCode)) || {
            code: selectedCode, ar: 'عطل إشعال عشوائي', en: 'Random/Multiple Cylinder Misfire',
            severity: 'critical', zone: 'ignition', location_ar: 'أعلى المحرك', location_en: 'Top of Cylinder Head',
            part_ar: 'البواجي والكويلات', part_en: 'Spark Plugs & Ignition Coils', price: '$40 - $180',
            symptoms_ar: [], symptoms_en: [], causes_list_ar: [], causes_list_en: [], steps_ar: [], steps_en: []
        };

        const vehicle = getVehicleMeta();
        const stores = buildStoreLinks(dtcInfo, vehicle);
        const videos = buildVideoTutorials(dtcInfo, vehicle, lang);

        const sevBadge = dtcInfo.severity === 'critical'
            ? { text: tr('sev_critical_lbl'), cls: 'sev-critical' }
            : (dtcInfo.severity === 'low' ? { text: tr('sev_low_lbl'), cls: 'sev-low' } : { text: tr('sev_medium_lbl'), cls: 'sev-medium' });

        const pillCodes = detected.length > 0
            ? detected.map(d => d.code)
            : ['P0300', 'P0171', 'P0234', 'P2002', 'C0035', 'P0562', 'P0420', 'U0121'];

        const pillsHtml = pillCodes.map(c => `
            <button type="button" class="dtc-pill-btn ${c === dtcInfo.code ? 'active' : ''}"
                    onclick="AIMechanicAdvisor.inspectCode('${c}')">${escapeHtml(c)}</button>
        `).join('');

        const titleMain = isAr ? dtcInfo.ar : dtcInfo.en;
        const titleSub = isAr ? dtcInfo.en : `${dtcInfo.code} • ${dtcInfo.part_en || 'OBD-II / UDS'}`;
        const partName = isAr ? `${dtcInfo.part_ar} (${dtcInfo.part_en})` : dtcInfo.part_en;
        const locDesc = isAr ? dtcInfo.location_ar : dtcInfo.location_en;
        const symptoms = isAr ? dtcInfo.symptoms_ar : dtcInfo.symptoms_en;
        const causes = isAr ? dtcInfo.causes_list_ar : dtcInfo.causes_list_en;
        const steps = isAr ? dtcInfo.steps_ar : dtcInfo.steps_en;

        container.innerHTML = `
            <div class="advisor-toolbar pro-panel">
                <div class="advisor-pills-wrap">
                    <span class="advisor-toolbar-label">${detected.length > 0 ? escapeHtml(tr('adv_detected_faults')) : escapeHtml(tr('adv_quick_inspector'))}</span>
                    <div class="advisor-pills">${pillsHtml}</div>
                </div>
                <div class="advisor-search-box">
                    <input type="text" id="advisorCodeSearchInput" class="pro-input"
                           placeholder="P0087, P0300, C0035, U0100..."
                           style="direction:ltr;"
                           onkeypress="if(event.key==='Enter') AIMechanicAdvisor.searchFromInput()">
                    <button type="button" class="btn btn-primary btn-sm" onclick="AIMechanicAdvisor.searchFromInput()">
                        ${escapeHtml(tr('adv_diagnose_btn'))}
                    </button>
                    <button type="button" class="btn btn-glass btn-sm" onclick="askAI('${escapeHtml(dtcInfo.code)}')">
                        💬 AI
                    </button>
                </div>
            </div>

            <div class="advisor-hero pro-panel">
                <div class="advisor-hero-main">
                    <div class="advisor-code-tag" dir="ltr">${escapeHtml(dtcInfo.code)}</div>
                    <div>
                        <h3 class="advisor-fault-title">${escapeHtml(titleMain)}</h3>
                        <p class="advisor-fault-sub">${escapeHtml(titleSub)}</p>
                    </div>
                </div>
                <div class="advisor-hero-meta">
                    <span class="sev-badge ${sevBadge.cls}">${escapeHtml(sevBadge.text)}</span>
                    <span class="price-badge">💰 ${escapeHtml(tr('adv_est_price'))} <strong dir="ltr">${escapeHtml(dtcInfo.price)}</strong></span>
                </div>
            </div>

            <div class="advisor-grid">
                <div class="pro-panel">
                    <h4 class="panel-section-title">🩺 ${escapeHtml(tr('adv_sec1'))}</h4>
                    <div class="advisor-part-highlight">
                        <span>🔩 ${escapeHtml(tr('adv_suspect_part'))}</span>
                        <strong>${escapeHtml(partName)}</strong>
                    </div>
                    <div class="advisor-two-lists">
                        <div class="advisor-subcard">
                            <h5>⚠️ ${escapeHtml(tr('adv_symptoms'))}</h5>
                            <ul>${symptoms.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
                        </div>
                        <div class="advisor-subcard">
                            <h5>🔎 ${escapeHtml(tr('adv_causes'))}</h5>
                            <ul>${causes.map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
                        </div>
                    </div>
                    <div class="advisor-steps-box">
                        <h5>🛠️ ${escapeHtml(tr('adv_steps_title'))}</h5>
                        <div class="ordered-steps-list">
                            ${steps.map((st, idx) => `
                                <div class="ordered-step-item">
                                    <span class="step-num">${idx + 1}</span>
                                    <span>${escapeHtml(String(st).replace(/^\d+\.\s*/, ''))}</span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>

                <div class="pro-panel">
                    <div class="flex-between" style="flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                        <h4 class="panel-section-title" style="margin:0;">📍 ${escapeHtml(tr('adv_sec2'))}</h4>
                        <button type="button" class="btn btn-info btn-xs" onclick="if(window.AIInnovationsV6) AIInnovationsV6.startArScanner('arScannerContainer')">
                            📷 ${window.WorldI18n ? WorldI18n.pick('كاميرا الواقع المعزز AR', 'AR Camera Scanner', 'Scanner Caméra AR') : (isAr ? 'كاميرا الواقع المعزز AR' : 'AR Camera Scanner')}
                        </button>
                    </div>
                    <div class="locator-address-bar">
                        <span>🧭 ${escapeHtml(tr('adv_exact_loc'))}</span>
                        <strong>${escapeHtml(locDesc)}</strong>
                    </div>
                    <div class="locator-svg-wrap" id="advisorSvgWrap">
                        ${renderVehicleLocatorSVG(dtcInfo.zone, dtcInfo, lang)}
                    </div>
                    <div id="arScannerContainer" style="margin-top:10px;"></div>
                </div>
            </div>

            <div class="advisor-grid" style="margin-top:16px;">
                <div class="pro-panel">
                    <h4 class="panel-section-title">🛒 ${escapeHtml(tr('adv_sec3'))}</h4>
                    <p class="panel-helper-text">🚗 ${escapeHtml(vehicle.brand)} ${escapeHtml(vehicle.model)} (${escapeHtml(vehicle.year)}) — ${escapeHtml(dtcInfo.part_en)}</p>
                    <div class="stores-grid">
                        ${stores.map(st => `
                            <a href="${st.url}" target="_blank" rel="noopener noreferrer" class="store-link-card" style="--store-accent:${st.color};">
                                <div class="store-top">
                                    <strong>${escapeHtml(st.name)}</strong>
                                    <span class="store-badge">${escapeHtml(st.badge)}</span>
                                </div>
                                <div class="store-Action">
                                    <span dir="ltr">${escapeHtml(dtcInfo.price)}</span>
                                    <span>${escapeHtml(tr('adv_check_price'))}</span>
                                </div>
                            </a>
                        `).join('')}
                    </div>
                </div>

                <div class="pro-panel">
                    <h4 class="panel-section-title">🎬 ${escapeHtml(tr('adv_sec4'))}</h4>
                    <div class="videos-list">
                        ${videos.map(v => `
                            <a href="${v.url}" target="_blank" rel="noopener noreferrer" class="video-link-card">
                                <div class="video-play-icon">▶</div>
                                <div class="video-info">
                                    <strong>${escapeHtml(v.title)}</strong>
                                    <small>${escapeHtml(v.sub)}</small>
                                </div>
                                <span class="video-tag">${escapeHtml(v.tag)}</span>
                            </a>
                        `).join('')}
                    </div>
                </div>
            </div>
        `;
    }

    function inspectCode(code, navigateToPage = false) {
        if (code) selectedCode = String(code).toUpperCase().trim();
        if (navigateToPage && typeof window.switchPage === 'function') {
            window.switchPage('aiadvisor');
        }
        analyzeAndRender(selectedCode);
    }

    async function searchFromInput() {
        const inp = document.getElementById('advisorCodeSearchInput');
        if (!inp) return;
        const val = inp.value.trim().toUpperCase();
        if (!val) return;
        const codeMatch = val.match(/[PCBU][0-9A-F]{4}/);
        if (codeMatch) {
            inspectCode(codeMatch[0], false);
            return;
        }
        if (window.CloudSync) {
            const hits = await CloudSync.searchDTCs(val, 1);
            if (hits && hits.length > 0) {
                inspectCode(hits[0].code, false);
                return;
            }
        }
    }

    function previewZone(zoneKey) {
        const zoneDefaults = {
            cooling: 'P0217', battery_alt: 'P0562', timing_vvt: 'P0016',
            air_intake: 'P0101', turbo: 'P0234', ignition: 'P0300',
            fuel_rail: 'P0087', engine_bottom: 'P0335', throttle: 'P0120',
            egr: 'P0401', ecu_can: 'U0100', transmission: 'P0700',
            exhaust_o2: 'P0130', cabin_srs: 'B0001', exhaust_cat: 'P0420',
            exhaust_dpf: 'P2002', fuel_tank: 'P0442', wheels_abs: 'C0035'
        };
        if (zoneDefaults[zoneKey]) inspectCode(zoneDefaults[zoneKey], false);
    }

    return { SVG_ZONES, analyzeAndRender, inspectCode, searchFromInput, previewZone, getSelectedCode: () => selectedCode };
})();

if (typeof window !== 'undefined') window.AIMechanicAdvisor = AIMechanicAdvisor;
if (typeof module !== 'undefined' && module.exports) module.exports = AIMechanicAdvisor;
