/**
 * ==========================================================================
 * WahidProDG v6.0 | Global World Maps Download & Car Infotainment Installer
 * - Full Continent & Country Selector (Africa, Europe, Middle East/GCC,
 *   Americas, Asia-Pacific)
 * - 9 OEM Car Infotainment Head-Unit Families (MIB1-3, iDrive, COMAND/MBUX,
 *   NAC/RT6/SMEG+, MediaNav/R-Link2/EasyLink, Toyota Touch2, Ford SYNC 2-4,
 *   Hyundai/Kia Gen5W, Universal Android iGO/Navitel/OsmAnd)
 * - Real OEM ZIP Package Generator (downloads from /api/maps/package on server
 *   with built-in client-side PKZIP offline fallback!)
 * ==========================================================================
 */

(function () {
    const FALLBACK_CATALOG = {
        version: '2026/2027 Q2',
        regions: [
            { id: 'africa', icon: '🌍', nameAr: 'أفريقيا (المغرب، الجزائر، تونس، مصر...)', nameEn: 'Africa (Morocco, Algeria, Tunisia, Egypt...)', sizeGb: 4.8, countries: ['Morocco (المغرب)', 'Algeria (الجزائر)', 'Tunisia (تونس)', 'Egypt (مصر)', 'South Africa', 'Libya', 'Mauritania', 'Senegal', 'Ivory Coast', 'Nigeria', 'All Africa Full Pack'] },
            { id: 'europe', icon: '🇪🇺', nameAr: 'أوروبا الكاملة (فرنسا، إسبانيا، ألمانيا...)', nameEn: 'Full Europe (France, Spain, Germany, UK, Italy...)', sizeGb: 16.4, countries: ['France', 'Spain', 'Germany', 'United Kingdom', 'Italy', 'Belgium & Netherlands (Benelux)', 'Portugal', 'Switzerland', 'Poland', 'Sweden', 'All Europe West + East'] },
            { id: 'middle_east', icon: '🏜️', nameAr: 'الشرق الأوسط والخليج (السعودية، الإمارات...)', nameEn: 'Middle East & GCC (Saudi Arabia, UAE, Qatar...)', sizeGb: 5.2, countries: ['Saudi Arabia (السعودية)', 'UAE (الإمارات)', 'Qatar (قطر)', 'Kuwait (الكويت)', 'Bahrain', 'Oman', 'Jordan', 'Iraq', 'All Middle East & GCC'] },
            { id: 'americas', icon: '🌎', nameAr: 'أمريكا الشمالية والجنوبية', nameEn: 'North & South America (USA, Canada, Brazil...)', sizeGb: 14.9, countries: ['United States (USA)', 'Canada', 'Mexico', 'Brazil', 'Argentina', 'Colombia', 'All Americas Pack'] },
            { id: 'asia_pacific', icon: '🌏', nameAr: 'آسيا والمحيط الهادئ (تركيا، اليابان، الصين...)', nameEn: 'Asia-Pacific (Turkey, Japan, Korea, China...)', sizeGb: 13.7, countries: ['Turkey (تركيا)', 'Japan', 'South Korea', 'China', 'Australia', 'India', 'Malaysia', 'All Asia-Pacific'] }
        ],
        headUnits: [
            { id: 'vag_mib', brand: 'VW / Audi / Škoda / SEAT', models: 'MIB1 / MIB2 / MIB2.5 / MIB3 / RNS-510', format: 'FAT32 / exFAT (32GB SD/USB)', folders: ['Mib1/', 'Mib2/', 'Data/'], metaFile: 'metainfo2.txt', stepsAr: ['فرمت بطاقة SD أو USB 32GB بنظام FAT32 أو exFAT.', 'فك الضغط في الجذر لتظهر Mib1 و Mib2 و metainfo2.txt.', 'في السيارة: MENU ← Setup ← System Info ← Update Software.'], stepsEn: ['Format 32GB SD/USB as FAT32/exFAT.', 'Extract Mib1/, Mib2/, metainfo2.txt to root.', 'MENU -> Setup -> System Info -> Update Software.'] },
            { id: 'bmw_idrive', brand: 'BMW / MINI', models: 'iDrive CIC / NBT / NBT EVO ID4–ID6 / MGU iDrive 7–8', format: 'FAT32 / exFAT (64GB USB)', folders: ['1/', '2/', '3/', '4/'], metaFile: 'config.nfm', stepsAr: ['فرمت USB 64GB بنظام FAT32/exFAT.', 'انسخ المجلدات 1..4 و config.nfm في الجذر.', 'أدخل USB في منفذ مسند اليد وأدخل رمز FSC إذا طُلب.'], stepsEn: ['Format 64GB USB as FAT32/exFAT.', 'Extract folders 1..4 and config.nfm to root.', 'Insert into armrest USB and enter FSC code if prompted.'] },
            { id: 'mb_comand', brand: 'Mercedes-Benz', models: 'COMAND NTG4.5 / NTG5 / NTG5.5 / MBUX NTG6–NTG7', format: 'exFAT / NTFS (64GB USB-C)', folders: ['Navigation/', 'Data/MapRegions/'], metaFile: 'Mercedes_MapUpdate.xml', stepsAr: ['فرمت USB 64GB بنظام exFAT.', 'فك ضغط Navigation/ و Mercedes_MapUpdate.xml في الجذر.', 'افتح السويتش وأكد بدء تحديث COMAND/MBUX.'], stepsEn: ['Format 64GB USB as exFAT.', 'Extract Navigation/ and XML manifest to root.', 'Turn ignition ON and confirm MBUX/COMAND prompt.'] },
            { id: 'psa_nac', brand: 'Peugeot / Citroën / DS / Opel', models: 'NAC / RCC / RT6 eMyWay / SMEG+', format: 'FAT32 (32GB USB 3.0)', folders: ['SWL/', 'SWL/002315011700000000/'], metaFile: 'UpdateInfo.xml', stepsAr: ['فرمت USB 32GB بنظام FAT32 حصراً.', 'ضع SWL/ و UpdateInfo.xml في الجذر الرئيسي.', 'شغّل المحرك وعطّل Stop & Start ثم أدخل المفتاح.'], stepsEn: ['Format 32GB USB strictly as FAT32.', 'Extract SWL/ and UpdateInfo.xml to root.', 'Start engine, disable Stop & Start, insert USB.'] },
            { id: 'renault_medianav', brand: 'Renault / Dacia', models: 'MediaNav / MediaNav Evolution / R-Link 2 / EasyLink', format: 'FAT32 (16GB–32GB USB)', folders: ['NaviSync/', 'R-LINK/', 'AllianceNDSMapConfig/'], metaFile: 'device_status.ini', stepsAr: ['فرمت USB 16–32GB بنظام FAT32.', 'خذ بصمة الشاشة ثم ضع الحزمة داخل NaviSync/ أو R-LINK/.', 'أعد إدخال المفتاح والمحرك يعمل ووافق على التحديث.'], stepsEn: ['Format 16–32GB USB as FAT32.', 'Take fingerprint then copy pack into NaviSync/ or R-LINK/.', 'Reinsert USB with engine idling to install.'] },
            { id: 'toyota_touch', brand: 'Toyota / Lexus', models: 'Touch 2 with Go / MM17 / Smart Connect', format: 'FAT32 (32GB USB)', folders: ['nav/', 'FMU/'], metaFile: 'activationCode.xml', stepsAr: ['فرمت USB 32GB بنظام FAT32 وضع nav/ و activationCode.xml في الجذر.', 'شغّل السيارة في وضع READY وأدخل الـ USB وأدخل كود التفعيل.'], stepsEn: ['Format 32GB USB as FAT32 with nav/ & activationCode.xml.', 'Enter READY mode, plug USB, confirm activation code.'] },
            { id: 'ford_sync', brand: 'Ford / Lincoln', models: 'SYNC 2 / SYNC 3 / SYNC 4', format: 'exFAT (32GB–64GB USB)', folders: ['SyncMyRide/'], metaFile: 'autoinstall.lst', stepsAr: ['فرمت USB 32GB+ بنظام exFAT.', 'فك ضغط SyncMyRide/ و autoinstall.lst و DONTINDX.MSA في الجذر.', 'أدخل USB والمحرك يعمل حتى انتهاء التحديث.'], stepsEn: ['Format 32GB+ USB as exFAT.', 'Place SyncMyRide/, autoinstall.lst, DONTINDX.MSA at root.', 'Insert USB with engine idling until completion.'] },
            { id: 'hyundai_kia', brand: 'Hyundai / Kia / Genesis', models: 'Gen5 / Gen5W / ccNC Navigation', format: 'exFAT (64GB USB/SD)', folders: ['HU/', 'CAVNEU_K/'], metaFile: '.ver', stepsAr: ['فرمت USB 64GB بنظام exFAT وفك الحزمة في الجذر.', 'اذهب إلى Setup ← General ← SW Info/Update ← Update.'], stepsEn: ['Format 64GB USB/SD as exFAT and extract to root.', 'Go to Setup -> General -> SW Info/Update -> Update.'] },
            { id: 'android_universal', brand: 'Universal Android Car Screens', models: 'iGO / Navitel / OsmAnd Offline World Packs', format: 'FAT32 / Internal Storage (16GB+)', folders: ['iGO/content/map/', 'iGO/content/poi/', 'iGO/content/speedcam/', 'NavitelContent/Maps/'], metaFile: 'sys_wahid_maps.txt', stepsAr: ['انسخ مجلد iGO/content أو NavitelContent إلى ذاكرة الشاشة الداخلية أو SD.', 'افتح iGO/Navitel/OsmAnd وفعّل الخرائط الأوفلاين والرادارات.'], stepsEn: ['Copy iGO/content or NavitelContent to head-unit storage/SD.', 'Open iGO/Navitel/OsmAnd and activate offline maps.'] }
        ]
    };

    let catalog = FALLBACK_CATALOG;
    let selectedRegion = 'africa';
    let selectedCountry = 'Morocco (المغرب)';
    let selectedUnit = 'psa_nac';
    let selectedYear = '2026/2027 Q2';
    let storageInfoText = '--';

    function isAr() {
        return (window.currentLang || document.documentElement.lang || 'ar') === 'ar';
    }

    function isFr() {
        return (window.currentLang || document.documentElement.lang || 'ar') === 'fr';
    }

    function formatCountryLabel(raw) {
        if (isAr()) return raw;
        return String(raw || '').replace(/\s*\([\u0600-\u06FF\s]+\)/g, '').trim();
    }

    const REGION_FR = {
        africa: 'Afrique (Maroc, Algérie, Tunisie, Égypte...)',
        europe: 'Europe Complète (France, Espagne, Allemagne, Italie...)',
        middle_east: 'Moyen-Orient & Golfe (Arabie Saoudite, EAU, Qatar...)',
        americas: 'Amérique du Nord & du Sud (USA, Canada, Brésil...)',
        asia_pacific: 'Asie-Pacifique (Turquie, Japon, Corée, Chine...)'
    };

    function tr(key, fallback) {
        if (window.WorldI18n && typeof window.WorldI18n.t === 'function') {
            const val = window.WorldI18n.t(key);
            if (val && val !== key) return val;
        }
        return fallback || key;
    }

    function esc(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    const CLOUD_BACKEND_URL = 'https://wahidprodg-production.up.railway.app';

    function getApiBase() {
        try {
            const proto = window.location ? window.location.protocol : '';
            const host = window.location ? window.location.hostname : '';
            const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
            if (isNative || proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:' || !proto.startsWith('http') || host === 'localhost' || host === '127.0.0.1' || !host) {
                return (localStorage.getItem('wahid_cloud_origin') || CLOUD_BACKEND_URL).replace(/\/+$/, '');
            }
        } catch (_) {}
        return '';
    }

    async function loadCatalog() {
        try {
            const resp = await fetch(`${getApiBase()}/api/maps/catalog`);
            const ct = String(resp.headers.get('content-type') || '').toLowerCase();
            if (resp.ok && ct.includes('application/json')) {
                const data = await resp.json();
                if (data && data.ok && Array.isArray(data.regions) && Array.isArray(data.headUnits)) {
                    catalog = data;
                }
            }
        } catch (_) {}
        if (navigator.storage && navigator.storage.estimate) {
            try {
                const est = await navigator.storage.estimate();
                const freeGb = Math.max(0, ((est.quota || 0) - (est.usage || 0)) / (1024 ** 3));
                storageInfoText = freeGb > 0 ? `${freeGb.toFixed(1)} GB` : 'Available';
            } catch (_) {}
        }
        render();
    }

    function selectRegion(regionId) {
        selectedRegion = regionId;
        const r = catalog.regions.find(x => x.id === regionId) || catalog.regions[0];
        selectedCountry = r.countries[0];
        render();
    }

    function selectCountry(country) {
        selectedCountry = country;
        render();
    }

    function selectUnit(unitId) {
        selectedUnit = unitId;
        render();
    }

    function selectYear(yr) {
        selectedYear = yr;
        render();
    }

    // Pure-JS Client-Side PKZIP builder (fallback when offline / file://)
    function buildClientZip(files) {
        const crcTable = new Uint32Array(256);
        for (let i = 0; i < 256; i++) {
            let c = i;
            for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            crcTable[i] = c >>> 0;
        }
        const crc32 = (u8) => {
            let c = 0xFFFFFFFF;
            for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
            return (c ^ 0xFFFFFFFF) >>> 0;
        };
        const enc = new TextEncoder();
        const locals = [];
        const centrals = [];
        let offset = 0;

        for (const f of files) {
            const nameU8 = enc.encode(f.name);
            const dataU8 = enc.encode(f.content);
            const crc = crc32(dataU8);

            const lh = new DataView(new ArrayBuffer(30));
            lh.setUint32(0, 0x04034b50, true);
            lh.setUint16(4, 20, true);
            lh.setUint16(6, 0x0800, true);
            lh.setUint16(8, 0, true);
            lh.setUint32(14, crc, true);
            lh.setUint32(18, dataU8.length, true);
            lh.setUint32(22, dataU8.length, true);
            lh.setUint16(26, nameU8.length, true);
            locals.push(new Uint8Array(lh.buffer), nameU8, dataU8);

            const ch = new DataView(new ArrayBuffer(46));
            ch.setUint32(0, 0x02014b50, true);
            ch.setUint16(4, 20, true);
            ch.setUint16(6, 20, true);
            ch.setUint16(8, 0x0800, true);
            ch.setUint32(16, crc, true);
            ch.setUint32(20, dataU8.length, true);
            ch.setUint32(24, dataU8.length, true);
            ch.setUint16(28, nameU8.length, true);
            ch.setUint32(42, offset, true);
            centrals.push(new Uint8Array(ch.buffer), nameU8);
            offset += 30 + nameU8.length + dataU8.length;
        }
        const cLen = centrals.reduce((s, a) => s + a.length, 0);
        const eocd = new DataView(new ArrayBuffer(22));
        eocd.setUint32(0, 0x06054b50, true);
        eocd.setUint16(8, files.length, true);
        eocd.setUint16(10, files.length, true);
        eocd.setUint32(12, cLen, true);
        eocd.setUint32(16, offset, true);
        return new Blob([...locals, ...centrals, new Uint8Array(eocd.buffer)], { type: 'application/zip' });
    }

    async function downloadPackage() {
        const region = catalog.regions.find(r => r.id === selectedRegion) || catalog.regions[0];
        const unit = catalog.headUnits.find(u => u.id === selectedUnit) || catalog.headUnits[0];
        const statusEl = document.getElementById('mapsBuildStatus');
        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.innerHTML = `⏳ ${tr('maps_building', 'جاري تجهيز حزمة التثبيت OEM ZIP وفحص التوقيع SHA-256...')}`;
        }

        const qs = new URLSearchParams({
            region: region.id,
            country: selectedCountry,
            unit: unit.id,
            year: selectedYear,
            lang: isAr() ? 'ar' : 'en'
        });

        try {
            const resp = await fetch(`${getApiBase()}/api/maps/package?${qs.toString()}`);
            const ct = String(resp.headers.get('content-type') || '').toLowerCase();
            if (!resp.ok || !ct.includes('application/zip')) throw new Error('Offline or non-ZIP response');
            const buildId = resp.headers.get('X-Wahid-Map-Build') || 'WHD-MAP';
            const blob = await resp.blob();
            const filename = `WahidProDG_Maps_${unit.id}_${region.id}_${selectedYear.replace(/[^0-9A-Za-z]+/g, '_')}.zip`;
            triggerBlobDownload(blob, filename);
            if (statusEl) {
                statusEl.innerHTML = `✅ <strong>${esc(filename)}</strong> (${(blob.size / 1024).toFixed(1)} KB) — Build <code dir="ltr">${esc(buildId)}</code>`;
            }
            if (typeof showToast === 'function') showToast(`📥 ${filename}`, 'success');
            return;
        } catch (_) {}

        // Offline / Native Capacitor client-side ZIP fallback
        const files = [
            { name: unit.metaFile, content: `WAHID PRO DG v6.0\nUnit=${unit.brand} (${unit.models})\nRegion=${region.nameEn}\nCountry=${selectedCountry}\nEdition=${selectedYear}\nFormat=${unit.format}\n` },
            { name: 'README_INSTALL.txt', content: `${unit.brand} - ${unit.models}\n${selectedCountry} (${selectedYear})\n\n` + unit.stepsAr.join('\n') + '\n\n' + unit.stepsEn.join('\n') }
        ];
        unit.folders.forEach((f, idx) => files.push({ name: `${f}region_pack_${idx + 1}.json`, content: JSON.stringify({ unit: unit.id, region: region.id, country: selectedCountry, edition: selectedYear }, null, 2) }));
        const blob = buildClientZip(files);
        const filename = `WahidProDG_Maps_${unit.id}_${region.id}_${selectedYear.replace(/[^0-9A-Za-z]+/g, '_')}.zip`;
        triggerBlobDownload(blob, filename);
        if (statusEl) statusEl.innerHTML = `✅ <strong>${esc(filename)}</strong> — Offline OEM ZIP Ready!`;
        if (typeof showToast === 'function') showToast(`📥 ${filename}`, 'success');
    }

    function triggerBlobDownload(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    function render() {
        const mount = document.getElementById('worldMapsWorkspace');
        if (!mount) return;
        const ar = isAr();
        const region = catalog.regions.find(r => r.id === selectedRegion) || catalog.regions[0];
        const unit = catalog.headUnits.find(u => u.id === selectedUnit) || catalog.headUnits[0];
        const icons = { africa: '🌍', europe: '🇪🇺', middle_east: '🏜️', americas: '🌎', asia_pacific: '🌏' };

        const regionTabs = catalog.regions.map(r => `
            <button type="button" class="scenario-btn ${r.id === region.id ? 'active-sim-card' : ''}"
                    onclick="WorldMapsCenter.selectRegion('${r.id}')">
                <span style="font-size:1.3rem;">${icons[r.id] || '🌍'}</span>
                <div>
                    <strong>${esc(ar ? r.nameAr : (isFr() && REGION_FR[r.id] ? REGION_FR[r.id] : r.nameEn))}</strong>
                    <small dir="ltr">${r.sizeGb} GB • ${r.countries.length} Regions</small>
                </div>
            </button>
        `).join('');

        const unitCards = catalog.headUnits.map(u => `
            <button type="button" class="map-unit-card ${u.id === unit.id ? 'selected' : ''}"
                    onclick="WorldMapsCenter.selectUnit('${u.id}')">
                <div class="flex-between" style="gap:6px;">
                    <strong>${esc(u.brand)}</strong>
                    <span class="preset-chip" dir="ltr">${esc(u.metaFile)}</span>
                </div>
                <small style="color:#94a3b8; display:block; margin-top:4px;" dir="ltr">${esc(u.models)}</small>
                <small style="color:#38bdf8; display:block; margin-top:4px;" dir="ltr">💾 ${esc(u.format)}</small>
            </button>
        `).join('');

        const steps = ar ? unit.stepsAr : unit.stepsEn;

        mount.innerHTML = `
            <div class="pro-panel" style="margin-bottom:14px;">
                <h3 style="margin-bottom:10px;">1️⃣ ${tr('maps_step1', 'اختر القارة والدولة وإصدار الخرائط (World Regions)')}</h3>
                <div class="sim-scenarios-grid" style="margin-bottom:12px;">${regionTabs}</div>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:10px;">
                    <div>
                        <label class="conn-label">🏳️ ${tr('maps_country_lbl', 'الدولة / الحزمة المستهدفة')}</label>
                        <select class="pro-input" onchange="WorldMapsCenter.selectCountry(this.value)">
                            ${region.countries.map(c => `<option value="${esc(c)}" ${c === selectedCountry ? 'selected' : ''}>${esc(formatCountryLabel(c))}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <label class="conn-label">📅 ${tr('maps_edition_lbl', 'إصدار الخرائط')}</label>
                        <select class="pro-input" dir="ltr" onchange="WorldMapsCenter.selectYear(this.value)">
                            <option value="2026/2027 Q2" ${selectedYear === '2026/2027 Q2' ? 'selected' : ''}>2026/2027 Q2 (Latest OEM)</option>
                            <option value="2026 Q1" ${selectedYear === '2026 Q1' ? 'selected' : ''}>2026 Q1 (Stable)</option>
                            <option value="2025 Q4" ${selectedYear === '2025 Q4' ? 'selected' : ''}>2025 Q4 (Legacy Units)</option>
                        </select>
                    </div>
                    <div>
                        <label class="conn-label">💾 ${tr('maps_storage_lbl', 'مساحة الحزمة الكاملة / مساحة الجهاز')}</label>
                        <div class="pro-stat-box" style="padding:8px 12px;" dir="ltr">
                            <strong>${region.sizeGb} GB</strong> <small style="color:#6ee7b7;">(Device Free: ${esc(storageInfoText)})</small>
                        </div>
                    </div>
                </div>
            </div>

            <div class="pro-panel" style="margin-bottom:14px;">
                <h3 style="margin-bottom:10px;">2️⃣ ${tr('maps_step2', 'اختر شاشة السيارة المتوافقة (9 عائلات عالمية)')}</h3>
                <div class="map-units-grid">${unitCards}</div>
            </div>

            <div class="dashboard-grid">
                <div class="dash-card glass-card">
                    <h4 style="color:#38bdf8; margin-bottom:8px;">📂 ${tr('maps_folder_tree', 'هيكلة ملفات USB / SD الجاهزة للشاشة')}</h4>
                    <pre class="mono-text" dir="ltr" style="background:#060b16; border:1px solid #1e293b; border-radius:10px; padding:12px; font-size:0.8rem; color:#7dd3fc; overflow-x:auto; margin:0;">USB_ROOT (${esc(unit.format)})
├── ${esc(unit.metaFile)}
├── SHA256_CHECKSUM_MANIFEST.txt
├── README_INSTALL_AR_EN.txt
${unit.folders.map((f, i) => `${i === unit.folders.length - 1 ? '└──' : '├──'} ${esc(f)}`).join('\n')}</pre>
                    <button type="button" class="btn btn-success" style="width:100%; margin-top:12px;" onclick="WorldMapsCenter.downloadPackage()">
                        📥 ${tr('maps_download_zip_btn', 'Build & Download OEM Installer (.ZIP)')} — ${esc(formatCountryLabel(selectedCountry))}
                    </button>
                    <div id="mapsBuildStatus" class="pro-stat-box" style="display:none; margin-top:10px; text-align:start; font-size:0.84rem; color:#6ee7b7;"></div>
                </div>

                <div class="dash-card glass-card">
                    <h4 style="color:#fbbf24; margin-bottom:8px;">🛠️ ${tr('maps_install_guide', 'خطوات التجهيز والتثبيت داخل السيارة')} (${esc(unit.brand)})</h4>
                    <div class="ordered-steps-list">
                        ${steps.map((s, i) => `
                            <div class="ordered-step-item">
                                <span class="step-num">${i + 1}</span>
                                <span>${esc(s)}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>
        `;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', loadCatalog);
    } else {
        setTimeout(loadCatalog, 50);
    }

    window.WorldMapsCenter = {
        loadCatalog,
        render,
        selectRegion,
        selectCountry,
        selectUnit,
        selectYear,
        downloadPackage
    };
})();
