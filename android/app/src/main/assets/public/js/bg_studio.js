/**
 * ==========================================================================
 * 🖼️ WahidProDG 2026+ | Custom Application Background Image Studio
 *    & Bulletproof Mobile Scrollable Bar / Floating Popover Controller
 *
 * Features:
 *   1. Upload any image from Phone Gallery or PC (<input type="file" accept="image/*">)
 *   2. Offscreen HTML5 <canvas> HD Auto-Compression (max 1920px, WebP/JPEG 0.85)
 *   3. Persistent IndexedDB Storage (`WahidProDGBgStudioDB`) + localStorage fallback
 *   4. Live Overlay Darkness Slider (0%–90%, default 55%), Blur Slider (0px–20px,
 *      default 2px), and Image Fit Selector (Cover / Contain / Center)
 *   5. 3 Sleek Dark Automotive / Carbon / Garage Gradient Presets + Reset Default
 *   6. RTL/LTR-safe Edge Gradient Fade Hints & Viewport-Clamped Fixed Popovers
 * ==========================================================================
 */

(function () {
    'use strict';

    const DB_NAME = 'WahidProDGBgStudioDB';
    const DB_VERSION = 1;
    const STORE_NAME = 'background_store';
    const RECORD_KEY = 'active_bg_v5';

    const LS_META_KEY = 'wahid_bg_studio_meta_v5';
    const LS_IMG_FALLBACK_KEY = 'wahid_bg_studio_img_v5';

    const DEFAULT_STATE = {
        mode: 'default', // 'default' | 'custom' | 'preset'
        presetId: '',
        imageData: '',
        imageMeta: null,
        darkness: 55,    // 0 to 90 (%)
        blur: 2,         // 0 to 20 (px)
        fit: 'cover'     // 'cover' | 'contain' | 'center'
    };

    const PRESETS = {
        carbon: {
            id: 'carbon',
            labelKey: 'bg_preset_carbon',
            cssBackground: [
                'radial-gradient(circle at 20% 0%, rgba(14, 165, 233, 0.28) 0%, transparent 52%)',
                'radial-gradient(circle at 85% 95%, rgba(16, 185, 129, 0.18) 0%, transparent 48%)',
                'repeating-linear-gradient(45deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 3px, rgba(0,0,0,0.35) 3px, rgba(0,0,0,0.35) 8px)',
                'repeating-linear-gradient(-45deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 3px, rgba(7,11,20,0.6) 3px, rgba(7,11,20,0.6) 8px)',
                'linear-gradient(160deg, #090e1a 0%, #111827 50%, #060911 100%)'
            ].join(', ')
        },
        garage: {
            id: 'garage',
            labelKey: 'bg_preset_garage',
            cssBackground: [
                'radial-gradient(ellipse 80% 26% at 50% 0%, rgba(56, 189, 248, 0.34) 0%, transparent 70%)',
                'linear-gradient(90deg, transparent 0%, rgba(56,189,248,0.05) 49.5%, rgba(255,255,255,0.12) 50%, rgba(56,189,248,0.05) 50.5%, transparent 100%)',
                'repeating-linear-gradient(0deg, rgba(148,163,184,0.04) 0px, rgba(148,163,184,0.04) 1px, transparent 1px, transparent 44px)',
                'repeating-linear-gradient(90deg, rgba(148,163,184,0.04) 0px, rgba(148,163,184,0.04) 1px, transparent 1px, transparent 44px)',
                'linear-gradient(180deg, #0a1324 0%, #141e30 48%, #070b14 100%)'
            ].join(', ')
        },
        cockpit: {
            id: 'cockpit',
            labelKey: 'bg_preset_cockpit',
            cssBackground: [
                'radial-gradient(circle at 12% 20%, rgba(14, 165, 233, 0.36) 0%, transparent 45%)',
                'radial-gradient(circle at 88% 18%, rgba(168, 85, 247, 0.28) 0%, transparent 45%)',
                'radial-gradient(circle at 50% 90%, rgba(16, 185, 129, 0.25) 0%, transparent 55%)',
                'linear-gradient(135deg, #050914 0%, #0f1b36 50%, #070b16 100%)'
            ].join(', ')
        }
    };

    let state = { ...DEFAULT_STATE };

    function t(key) {
        return window.WorldI18n ? WorldI18n.t(key, window.currentLang || 'ar') : key;
    }

    function esc(str) {
        return String(str === null || str === undefined ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    // ============================================================
    // IndexedDB + localStorage Persistence
    // ============================================================
    function openBgDb() {
        return new Promise((resolve, reject) => {
            if (!window.indexedDB) {
                return reject(new Error('IndexedDB unavailable'));
            }
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                }
            };
            req.onsuccess = (e) => resolve(e.target.result);
            req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
        });
    }

    async function persistState() {
        const metaOnly = {
            mode: state.mode,
            presetId: state.presetId,
            imageMeta: state.imageMeta,
            darkness: state.darkness,
            blur: state.blur,
            fit: state.fit
        };
        try {
            localStorage.setItem(LS_META_KEY, JSON.stringify(metaOnly));
            if (state.mode === 'custom' && state.imageData) {
                try {
                    localStorage.setItem(LS_IMG_FALLBACK_KEY, state.imageData);
                } catch (_) {
                    // Quota exceeded for large fallback; IndexedDB handles primary storage
                }
            } else {
                localStorage.removeItem(LS_IMG_FALLBACK_KEY);
            }
        } catch (_) {}

        try {
            const db = await openBgDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                tx.objectStore(STORE_NAME).put({
                    id: RECORD_KEY,
                    ...state,
                    updatedAt: Date.now()
                });
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
        } catch (_) {}
    }

    async function clearPersistedState() {
        try {
            localStorage.removeItem(LS_META_KEY);
            localStorage.removeItem(LS_IMG_FALLBACK_KEY);
        } catch (_) {}

        try {
            const db = await openBgDb();
            await new Promise((resolve) => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                tx.objectStore(STORE_NAME).delete(RECORD_KEY);
                tx.oncomplete = () => resolve();
                tx.onerror = () => resolve();
            });
        } catch (_) {}
    }

    async function hydrateState() {
        // 1. Fast synchronous hydrate from localStorage to prevent visual flash
        try {
            const rawMeta = localStorage.getItem(LS_META_KEY);
            if (rawMeta) {
                const parsed = JSON.parse(rawMeta);
                state = { ...DEFAULT_STATE, ...parsed };
                if (state.mode === 'custom') {
                    const fallbackImg = localStorage.getItem(LS_IMG_FALLBACK_KEY);
                    if (fallbackImg) state.imageData = fallbackImg;
                }
                applyBackgroundToDOM();
            }
        } catch (_) {}

        // 2. Authoritative hydrate from IndexedDB
        try {
            const db = await openBgDb();
            const record = await new Promise((resolve) => {
                const tx = db.transaction(STORE_NAME, 'readonly');
                const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => resolve(null);
            });
            if (record) {
                state = {
                    mode: record.mode || 'default',
                    presetId: record.presetId || '',
                    imageData: record.imageData || '',
                    imageMeta: record.imageMeta || null,
                    darkness: typeof record.darkness === 'number' ? record.darkness : 55,
                    blur: typeof record.blur === 'number' ? record.blur : 2,
                    fit: record.fit || 'cover'
                };
                applyBackgroundToDOM();
                syncControlsUI();
            }
        } catch (_) {}
    }

    // ============================================================
    // Offscreen HTML5 <canvas> Image Resize & Compression
    // (Max dimension 1920px, WebP / JPEG quality 0.85)
    // ============================================================
    function compressUploadedImage(file) {
        return new Promise((resolve, reject) => {
            if (!file || !String(file.type || '').startsWith('image/')) {
                return reject(new Error('Please select a valid image file'));
            }
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('Failed reading image file'));
            reader.onload = (ev) => {
                const img = new Image();
                img.onerror = () => reject(new Error('Unsupported image format'));
                img.onload = () => {
                    try {
                        const MAX_DIM = 1920;
                        let w = img.naturalWidth || img.width || 1280;
                        let h = img.naturalHeight || img.height || 720;

                        if (w > MAX_DIM || h > MAX_DIM) {
                            const scale = Math.min(MAX_DIM / w, MAX_DIM / h);
                            w = Math.max(1, Math.round(w * scale));
                            h = Math.max(1, Math.round(h * scale));
                        }

                        const canvas = document.createElement('canvas');
                        canvas.width = w;
                        canvas.height = h;
                        const ctx = canvas.getContext('2d');
                        ctx.fillStyle = '#070b14';
                        ctx.fillRect(0, 0, w, h);
                        ctx.imageSmoothingEnabled = true;
                        if ('imageSmoothingQuality' in ctx) {
                            ctx.imageSmoothingQuality = 'high';
                        }
                        ctx.drawImage(img, 0, 0, w, h);

                        let dataUrl = '';
                        try {
                            dataUrl = canvas.toDataURL('image/webp', 0.85);
                        } catch (_) {}
                        if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
                            dataUrl = canvas.toDataURL('image/jpeg', 0.85);
                        }

                        const sizeKb = Math.round((dataUrl.length * 3) / 4 / 1024);
                        resolve({
                            dataUrl,
                            meta: {
                                name: String(file.name || 'background.jpg').slice(0, 48),
                                width: w,
                                height: h,
                                sizeKb
                            }
                        });
                    } catch (err) {
                        reject(err);
                    }
                };
                img.src = ev.target.result;
            };
            reader.readAsDataURL(file);
        });
    }

    // ============================================================
    // Live Background Layers & Glassmorphism DOM Application
    // ============================================================
    function ensureBgLayers() {
        let imgLayer = document.getElementById('appCustomBgLayer');
        let ovLayer = document.getElementById('appCustomBgOverlay');
        if (!imgLayer) {
            imgLayer = document.createElement('div');
            imgLayer.id = 'appCustomBgLayer';
            imgLayer.className = 'app-custom-bg-layer no-print';
            document.body.prepend(imgLayer);
        }
        if (!ovLayer) {
            ovLayer = document.createElement('div');
            ovLayer.id = 'appCustomBgOverlay';
            ovLayer.className = 'app-custom-bg-overlay no-print';
            imgLayer.insertAdjacentElement('afterend', ovLayer);
        }
        return { imgLayer, ovLayer };
    }

    function applyBackgroundToDOM() {
        if (!document.body) return;
        const { imgLayer, ovLayer } = ensureBgLayers();

        const isActive = (state.mode === 'custom' && !!state.imageData) ||
            (state.mode === 'preset' && !!PRESETS[state.presetId]);

        document.body.classList.toggle('has-custom-bg', isActive);

        if (!isActive) {
            imgLayer.style.display = 'none';
            imgLayer.style.backgroundImage = 'none';
            ovLayer.style.display = 'none';
            return;
        }

        imgLayer.style.display = 'block';
        ovLayer.style.display = 'block';

        if (state.mode === 'custom' && state.imageData) {
            imgLayer.style.backgroundImage = `url("${state.imageData}")`;
            imgLayer.style.backgroundRepeat = 'no-repeat';
            imgLayer.style.backgroundPosition = 'center center';
            if (state.fit === 'contain') {
                imgLayer.style.backgroundSize = 'contain';
            } else if (state.fit === 'center') {
                imgLayer.style.backgroundSize = 'auto';
            } else {
                imgLayer.style.backgroundSize = 'cover';
            }
        } else if (state.mode === 'preset' && PRESETS[state.presetId]) {
            imgLayer.style.backgroundImage = PRESETS[state.presetId].cssBackground;
            imgLayer.style.backgroundSize = 'cover';
            imgLayer.style.backgroundPosition = 'center center';
            imgLayer.style.backgroundRepeat = 'no-repeat';
        }

        const blurPx = Math.max(0, Math.min(20, Number(state.blur) || 0));
        const darkPct = Math.max(0, Math.min(90, Number(state.darkness) ?? 55));

        imgLayer.style.filter = blurPx > 0 ? `blur(${blurPx}px)` : 'none';
        imgLayer.style.transform = blurPx > 0 ? 'scale(1.04)' : 'scale(1)';
        ovLayer.style.background = `rgba(5, 9, 18, ${(darkPct / 100).toFixed(2)})`;
    }

    // ============================================================
    // Interactive Actions & Multi-Mount Studio UI
    // ============================================================
    async function handleFileInput(inputEl) {
        const file = inputEl && inputEl.files && inputEl.files[0];
        if (!file) return;
        try {
            const result = await compressUploadedImage(file);
            state.mode = 'custom';
            state.presetId = '';
            state.imageData = result.dataUrl;
            state.imageMeta = result.meta;

            applyBackgroundToDOM();
            syncControlsUI();
            await persistState();

            if (typeof window.showToast === 'function') {
                window.showToast(`${t('bg_saved_toast')} (${result.meta.width}×${result.meta.height} • ${result.meta.sizeKb} KB)`, 'success');
            }
        } catch (err) {
            if (typeof window.showToast === 'function') {
                window.showToast('❌ ' + err.message, 'error');
            }
        } finally {
            inputEl.value = '';
        }
    }

    function setDarkness(val, commit = false) {
        state.darkness = Math.max(0, Math.min(90, parseInt(val, 10) || 0));
        applyBackgroundToDOM();
        syncControlsUI();
        if (commit) persistState();
    }

    function setBlur(val, commit = false) {
        state.blur = Math.max(0, Math.min(20, parseInt(val, 10) || 0));
        applyBackgroundToDOM();
        syncControlsUI();
        if (commit) persistState();
    }

    function setFit(fitVal) {
        if (!['cover', 'contain', 'center'].includes(fitVal)) return;
        state.fit = fitVal;
        applyBackgroundToDOM();
        syncControlsUI();
        persistState();
    }

    async function applyPreset(presetId) {
        if (!PRESETS[presetId]) return;
        state.mode = 'preset';
        state.presetId = presetId;
        applyBackgroundToDOM();
        syncControlsUI();
        await persistState();
        if (typeof window.showToast === 'function') {
            window.showToast(`🎨 ${t(PRESETS[presetId].labelKey)}`, 'success');
        }
    }

    async function resetDefault() {
        state = { ...DEFAULT_STATE };
        applyBackgroundToDOM();
        await clearPersistedState();
        syncControlsUI();
        if (typeof window.showToast === 'function') {
            window.showToast(t('bg_reset_toast'), 'info');
        }
    }

    function buildStudioWidgetHtml(mountKey) {
        const inputId = `bgUploadInput_${mountKey}`;
        const hasCustom = state.mode === 'custom' && !!state.imageData;
        const previewStyle = hasCustom
            ? `background-image:url('${state.imageData}'); background-size:cover; background-position:center;`
            : (state.mode === 'preset' && PRESETS[state.presetId]
                ? `background-image:${PRESETS[state.presetId].cssBackground}; background-size:cover;`
                : 'background:radial-gradient(circle at 20% 0%, #152544 0%, #070b14 75%);');

        const metaBadge = hasCustom && state.imageMeta
            ? `${esc(state.imageMeta.name)} (${state.imageMeta.width}×${state.imageMeta.height} • ${state.imageMeta.sizeKb} KB)`
            : (state.mode === 'preset' && PRESETS[state.presetId]
                ? esc(t(PRESETS[state.presetId].labelKey))
                : 'Default MaxiSys Dark');

        return `
            <div class="bg-studio-widget">
                <div class="bg-studio-top-row">
                    <div class="bg-preview-thumb" data-bg-preview="1" style="${previewStyle}">
                        <div class="bg-preview-overlay-sim" data-bg-preview-ov="1" style="background:rgba(5,9,18,${(state.darkness / 100).toFixed(2)});">
                            <span dir="ltr" class="mono-text" data-bg-meta-lbl="1">${metaBadge}</span>
                        </div>
                    </div>
                    <div class="bg-upload-actions">
                        <label for="${inputId}" class="btn btn-primary btn-sm bg-upload-label">
                            <span>${esc(t('bg_choose_img'))}</span>
                        </label>
                        <input type="file" id="${inputId}" accept="image/*" class="bg-hidden-file-input"
                            onchange="BgStudio.handleFileInput(this)">
                        <button type="button" class="btn btn-glass btn-sm" onclick="BgStudio.resetDefault()">
                            <span>${esc(t('bg_reset_btn'))}</span>
                        </button>
                    </div>
                </div>

                <div class="bg-sliders-grid">
                    <div class="bg-slider-control">
                        <div class="flex-between">
                            <label>${esc(t('bg_darkness_lbl'))}</label>
                            <strong dir="ltr" class="mono-text" data-bg-dark-val="1">${state.darkness}%</strong>
                        </div>
                        <input type="range" min="0" max="90" value="${state.darkness}" data-bg-dark-slider="1"
                            oninput="BgStudio.setDarkness(this.value, false)"
                            onchange="BgStudio.setDarkness(this.value, true)">
                    </div>

                    <div class="bg-slider-control">
                        <div class="flex-between">
                            <label>${esc(t('bg_blur_lbl'))}</label>
                            <strong dir="ltr" class="mono-text" data-bg-blur-val="1">${state.blur}px</strong>
                        </div>
                        <input type="range" min="0" max="20" value="${state.blur}" data-bg-blur-slider="1"
                            oninput="BgStudio.setBlur(this.value, false)"
                            onchange="BgStudio.setBlur(this.value, true)">
                    </div>

                    <div class="bg-slider-control">
                        <label>${esc(t('bg_fit_lbl'))}</label>
                        <select class="pro-input" data-bg-fit-select="1" onchange="BgStudio.setFit(this.value)">
                            <option value="cover" ${state.fit === 'cover' ? 'selected' : ''}>${esc(t('bg_fit_cover'))}</option>
                            <option value="contain" ${state.fit === 'contain' ? 'selected' : ''}>${esc(t('bg_fit_contain'))}</option>
                            <option value="center" ${state.fit === 'center' ? 'selected' : ''}>${esc(t('bg_fit_center'))}</option>
                        </select>
                    </div>
                </div>

                <div class="bg-presets-block">
                    <small class="conn-label">${esc(t('bg_presets_lbl'))}</small>
                    <div class="bg-presets-row">
                        <button type="button" class="bg-preset-chip ${state.mode === 'preset' && state.presetId === 'carbon' ? 'active' : ''}" data-bg-preset="carbon" onclick="BgStudio.applyPreset('carbon')">
                            ${esc(t('bg_preset_carbon'))}
                        </button>
                        <button type="button" class="bg-preset-chip ${state.mode === 'preset' && state.presetId === 'garage' ? 'active' : ''}" data-bg-preset="garage" onclick="BgStudio.applyPreset('garage')">
                            ${esc(t('bg_preset_garage'))}
                        </button>
                        <button type="button" class="bg-preset-chip ${state.mode === 'preset' && state.presetId === 'cockpit' ? 'active' : ''}" data-bg-preset="cockpit" onclick="BgStudio.applyPreset('cockpit')">
                            ${esc(t('bg_preset_cockpit'))}
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    function renderAllMounts() {
        const mounts = [
            ['modalBgStudioMount', 'modal'],
            ['pageBgStudioMount', 'page'],
            ['themesBgStudioMount', 'themes']
        ];
        for (const [id, key] of mounts) {
            const el = document.getElementById(id);
            if (el) el.innerHTML = buildStudioWidgetHtml(key);
        }
    }

    function syncControlsUI() {
        document.querySelectorAll('[data-bg-dark-slider]').forEach(el => { el.value = state.darkness; });
        document.querySelectorAll('[data-bg-dark-val]').forEach(el => { el.textContent = `${state.darkness}%`; });
        document.querySelectorAll('[data-bg-blur-slider]').forEach(el => { el.value = state.blur; });
        document.querySelectorAll('[data-bg-blur-val]').forEach(el => { el.textContent = `${state.blur}px`; });
        document.querySelectorAll('[data-bg-fit-select]').forEach(el => { el.value = state.fit; });
        document.querySelectorAll('[data-bg-preset]').forEach(btn => {
            btn.classList.toggle('active', state.mode === 'preset' && btn.getAttribute('data-bg-preset') === state.presetId);
        });
        document.querySelectorAll('[data-bg-preview-ov]').forEach(el => {
            el.style.background = `rgba(5,9,18,${(state.darkness / 100).toFixed(2)})`;
        });

        const hasCustom = state.mode === 'custom' && !!state.imageData;
        const metaBadge = hasCustom && state.imageMeta
            ? `${state.imageMeta.name} (${state.imageMeta.width}×${state.imageMeta.height} • ${state.imageMeta.sizeKb} KB)`
            : (state.mode === 'preset' && PRESETS[state.presetId]
                ? t(PRESETS[state.presetId].labelKey)
                : 'Default MaxiSys Dark');

        document.querySelectorAll('[data-bg-meta-lbl]').forEach(el => {
            el.textContent = metaBadge;
        });

        document.querySelectorAll('[data-bg-preview]').forEach(el => {
            if (hasCustom) {
                el.style.backgroundImage = `url("${state.imageData}")`;
                el.style.backgroundSize = 'cover';
                el.style.backgroundPosition = 'center';
            } else if (state.mode === 'preset' && PRESETS[state.presetId]) {
                el.style.backgroundImage = PRESETS[state.presetId].cssBackground;
                el.style.backgroundSize = 'cover';
            } else {
                el.style.background = 'radial-gradient(circle at 20% 0%, #152544 0%, #070b14 75%)';
            }
        });
    }

    // ============================================================
    // RTL/LTR-Safe Scrollable Bar Edge Fade Hints & Fixed Popovers
    // ============================================================
    function computePhysicalScrollEdges(track) {
        if (!track) return { hasLeft: false, hasRight: false };
        const maxScroll = track.scrollWidth - track.clientWidth;
        if (maxScroll <= 3) return { hasLeft: false, hasRight: false };

        const dir = getComputedStyle(track).direction || document.documentElement.dir || 'ltr';
        const sl = track.scrollLeft;

        if (dir === 'rtl') {
            // Modern Chrome/Safari/Firefox RTL: scrollLeft is 0 at right start and negative (-maxScroll) at left end
            // Legacy WebKit fallback: scrollLeft is maxScroll at right start and 0 at left end
            if (sl <= 0) {
                const distFromRight = Math.abs(sl);
                const distFromLeft = maxScroll - distFromRight;
                return {
                    hasLeft: distFromLeft > 4,
                    hasRight: distFromRight > 4
                };
            } else {
                return {
                    hasLeft: sl > 4,
                    hasRight: (maxScroll - sl) > 4
                };
            }
        }
        return {
            hasLeft: sl > 4,
            hasRight: (maxScroll - sl) > 4
        };
    }

    function updateEdgeFadeShell(trackId, shellId) {
        const track = document.getElementById(trackId);
        const shell = document.getElementById(shellId);
        if (!track || !shell) return;
        const { hasLeft, hasRight } = computePhysicalScrollEdges(track);
        shell.classList.toggle('show-fade-left', hasLeft);
        shell.classList.toggle('show-fade-right', hasRight);
    }

    function refreshAllScrollEdgeFades() {
        updateEdgeFadeShell('topBarScrollTrack', 'topControlsShell');
        updateEdgeFadeShell('workflowRibbonTrack', 'workflowRibbonShell');
        updateEdgeFadeShell('mobileDockTrack', 'bottomNavBar');
    }

    function positionFloatingPopover(triggerBtn, popoverEl) {
        if (!triggerBtn || !popoverEl) return;
        const rect = triggerBtn.getBoundingClientRect();
        const vw = window.innerWidth || document.documentElement.clientWidth || 360;
        const popW = Math.min(popoverEl.offsetWidth || 290, vw - 16);
        const isRtl = (document.documentElement.dir || 'rtl') === 'rtl';

        let leftPx = isRtl ? rect.left : (rect.right - popW);
        leftPx = Math.max(8, Math.min(vw - popW - 8, leftPx));

        popoverEl.style.position = 'fixed';
        popoverEl.style.top = `${Math.round(rect.bottom + 8)}px`;
        popoverEl.style.left = `${Math.round(leftPx)}px`;
        popoverEl.style.right = 'auto';
        popoverEl.style.maxWidth = `${vw - 16}px`;
    }

    function realignOpenPopovers() {
        const langPop = document.getElementById('langMenuPopover');
        const langBtn = document.getElementById('quickLangToggleBtn');
        if (langPop && langPop.classList.contains('open') && langBtn) {
            positionFloatingPopover(langBtn, langPop);
        }
        const bellPop = document.getElementById('updatesBellPopover');
        const bellBtn = document.getElementById('topUpdatesBellBtn');
        if (bellPop && bellPop.classList.contains('open') && bellBtn) {
            positionFloatingPopover(bellBtn, bellPop);
        }
    }

    function initScrollAndPopoverObservers() {
        const topTrack = document.getElementById('topBarScrollTrack');
        const wfTrack = document.getElementById('workflowRibbonTrack');
        const dockTrack = document.getElementById('mobileDockTrack');

        if (topTrack) {
            topTrack.addEventListener('scroll', () => {
                updateEdgeFadeShell('topBarScrollTrack', 'topControlsShell');
                realignOpenPopovers();
            }, { passive: true });
        }
        if (wfTrack) {
            wfTrack.addEventListener('scroll', () => {
                updateEdgeFadeShell('workflowRibbonTrack', 'workflowRibbonShell');
            }, { passive: true });
        }
        if (dockTrack) {
            dockTrack.addEventListener('scroll', () => {
                updateEdgeFadeShell('mobileDockTrack', 'bottomNavBar');
            }, { passive: true });
        }

        window.addEventListener('resize', () => {
            refreshAllScrollEdgeFades();
            realignOpenPopovers();
        }, { passive: true });

        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(() => refreshAllScrollEdgeFades());
            if (topTrack) ro.observe(topTrack);
            if (wfTrack) ro.observe(wfTrack);
            if (dockTrack) ro.observe(dockTrack);
        }

        setTimeout(refreshAllScrollEdgeFades, 120);
    }

    function init() {
        ensureBgLayers();
        renderAllMounts();
        hydrateState();
        initScrollAndPopoverObservers();
    }

    document.addEventListener('DOMContentLoaded', init);

    window.positionFloatingPopover = positionFloatingPopover;
    window.refreshAllScrollEdgeFades = refreshAllScrollEdgeFades;

    window.BgStudio = {
        handleFileInput,
        setDarkness,
        setBlur,
        setFit,
        applyPreset,
        resetDefault,
        renderAllMounts,
        syncControlsUI,
        refreshAllScrollEdgeFades,
        getState: function () { return { ...state }; }
    };
})();
