/**
 * ==========================================================================
 * WahidProDG v6.1 Master Edition | Original Master vs Distributed Client Copies
 * - Distributed Client Copies:
 *     * Master Control / Kill-Switch panel is COMPLETELY HIDDEN.
 *     * Auto-registers persistent deviceId, platform, OS/Browser, vehicle & page.
 *     * Supports ?license=WHD-LIC-... auto-activation and Owner License Gate.
 *     * Receives instant WebSocket events: FORCE_TERMINATE, RESTORE_ACCESS,
 *       LIVE_MESSAGE, POLICY_UPDATE, NEW_UPDATE_AVAILABLE.
 * - Original Master Edition (Owner's Own Device Only):
 *     * Activated discretely via 5 rapid taps on the WahidProDG brand logo,
 *       URL ?master=1, or Build v6.1.0 button in Settings -> Owner Master PIN.
 *     * Permanently binds this deviceId as ORIGINAL MASTER on server (protected
 *       from self-kill/block), displays gold 👑 MASTER badge, and reveals:
 *         1. Distributed Client Copy License Issuer & Revoke/Restore/Mode control
 *         2. Live Active Devices Fleet Monitor & Instant Remote Kill-Switch
 *         3. Instant Global Update / Mise à jour Bell Broadcast to all copies
 * ==========================================================================
 */

(function () {
    const DEV_ID_KEY = 'wahid_v6_device_id';
    const OWNER_TOKEN_KEY = 'wahid_v6_owner_token';
    const MASTER_FLAG_KEY = 'wahid_v6_is_master';
    const CLIENT_LIC_KEY = 'wahid_v6_client_license';

    let controlWs = null;
    let reconnectTimer = null;
    let heartbeatTimer = null;
    let currentPolicy = 'full';
    let isTerminated = false;
    let serverSaysMaster = localStorage.getItem(MASTER_FLAG_KEY) === '1';
    let latestSnapshot = { clients: [], licenses: [], requireLicenseForClients: false, onlineCount: 0, blockedCount: 0, totalCount: 0 };

    // Secret 5-tap logo activation tracker
    let logoTapCount = 0;
    let logoTapResetTimer = null;

    function tr(key, fallback) {
        if (window.WorldI18n && typeof window.WorldI18n.t === 'function') {
            const val = window.WorldI18n.t(key);
            if (val && val !== key) return val;
        }
        return fallback || key;
    }

    function pick(ar, en, fr) {
        if (window.WorldI18n && typeof window.WorldI18n.pick === 'function') {
            return window.WorldI18n.pick(ar, en, fr);
        }
        return (window.currentLang || 'ar') === 'ar' ? ar : en;
    }

    function escapeHtml(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function detectPlatform() {
        const isCap = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
        const ua = navigator.userAgent || '';
        if (isCap) {
            const p = window.Capacitor.getPlatform ? window.Capacitor.getPlatform() : '';
            if (p === 'android' || /Android/i.test(ua)) return 'Android APK';
            if (p === 'ios' || /iPhone|iPad|iPod/i.test(ua)) return 'iOS IPA';
        }
        if (/Android/i.test(ua)) return 'Android Web';
        if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS Safari';
        return 'Web Desktop';
    }

    function detectOsBrowser() {
        const ua = navigator.userAgent || '';
        let os = 'Desktop';
        if (/Windows/i.test(ua)) os = 'Windows';
        else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
        else if (/Android/i.test(ua)) os = 'Android';
        else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
        else if (/Linux/i.test(ua)) os = 'Linux';

        let br = 'Browser';
        if (/Edg\//i.test(ua)) br = 'Edge';
        else if (/Chrome\//i.test(ua)) br = 'Chrome';
        else if (/Safari\//i.test(ua)) br = 'Safari';
        else if (/Firefox\//i.test(ua)) br = 'Firefox';
        return `${os} / ${br}`;
    }

    function getDeviceId() {
        let id = '';
        try { id = localStorage.getItem(DEV_ID_KEY) || ''; } catch (_) {}
        if (!id) {
            const prefix = detectPlatform().startsWith('Android') ? 'AND' : (detectPlatform().startsWith('iOS') ? 'IOS' : 'WEB');
            const rand = Math.random().toString(36).slice(2, 10).toUpperCase();
            id = `WHD-${prefix}-${rand}`;
            try { localStorage.setItem(DEV_ID_KEY, id); } catch (_) {}
        }
        return id;
    }

    const CLOUD_BACKEND_URL = 'https://wahidprodg-production.up.railway.app';

    function isLocalOrCapacitorOrigin() {
        try {
            const proto = window.location ? window.location.protocol : '';
            const host = window.location ? window.location.hostname : '';
            const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
            return isNative || proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:' || !proto.startsWith('http') || host === 'localhost' || host === '127.0.0.1' || !host;
        } catch (_) {
            return true;
        }
    }

    function getApiBase() {
        if (isLocalOrCapacitorOrigin()) {
            return (localStorage.getItem('wahid_cloud_origin') || CLOUD_BACKEND_URL).replace(/\/+$/, '');
        }
        return '';
    }

    function getPublicOrigin() {
        if (isLocalOrCapacitorOrigin()) {
            return (localStorage.getItem('wahid_cloud_origin') || CLOUD_BACKEND_URL).replace(/\/+$/, '');
        }
        return window.location.origin;
    }

    function getWsUrl() {
        const base = getApiBase();
        if (base) return `${base.replace(/^http/i, 'ws')}/ws/control`;
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${proto}//${window.location.host}/ws/control`;
    }

    async function safeJson(resp) {
        const ct = String((resp && resp.headers && resp.headers.get('content-type')) || '').toLowerCase();
        if (!resp || !ct.includes('application/json')) {
            throw new Error(pick(
                'تعذر الاتصال بخادم السحابة — تحقق من الإنترنت وأعد المحاولة.',
                'Cloud server offline or unreachable — check internet and retry.',
                'Serveur cloud hors ligne ou inaccessible — vérifiez votre connexion.'
            ));
        }
        const data = await resp.json();
        if (!resp.ok && data && !data.error) data.error = `HTTP ${resp.status}`;
        return data;
    }

    function getActiveVehicleLabel() {
        const v = window.lastVehicleInfo || {};
        if (v.brand && v.brand !== '--') return `${v.brand} ${v.model || ''}`.trim();
        return 'DS Automobiles DS 5';
    }

    function getActivePageName() {
        const active = document.querySelector('section.page.active');
        return active ? active.id.replace('Page', '') : 'dashboard';
    }

    function getOwnerToken() {
        return sessionStorage.getItem(OWNER_TOKEN_KEY) || '';
    }

    function isMasterDevice() {
        return serverSaysMaster || !!getOwnerToken() || localStorage.getItem(MASTER_FLAG_KEY) === '1';
    }

    function getBrandEmblemHtml() {
        return window.WAHID_MASKED_MAN_SVG || `<img src="logo.png?v=6.1" alt="WahidProDG Official" style="width:100%;height:100%;object-fit:cover;border-radius:16px;border:2px solid #ef4444;">`;
    }

    // ============================================================
    // Visibility Guard: Keep Master Panel HIDDEN on Client Copies
    // ============================================================
    function syncMasterVisibility() {
        const masterUnlocked = isMasterDevice();
        const sectionCard = document.getElementById('masterControlSectionCard');
        const settingsWrap = document.getElementById('settingsMasterShortcutWrap');
        const topBadge = document.getElementById('masterModeBadge');
        const sideTag = document.getElementById('sidebarEditionTag');

        if (sectionCard) sectionCard.style.display = masterUnlocked ? 'block' : 'none';
        if (settingsWrap) settingsWrap.style.display = masterUnlocked ? 'block' : 'none';
        if (topBadge) topBadge.style.display = masterUnlocked ? 'inline-flex' : 'none';
        if (sideTag) sideTag.textContent = masterUnlocked ? 'ORIGINAL MASTER V6.1' : 'PRO WORKSHOP V6.1';
    }

    // Secret 5-Tap Logo Gesture (Owner Only)
    function onBrandLogoTap() {
        logoTapCount++;
        clearTimeout(logoTapResetTimer);
        logoTapResetTimer = setTimeout(() => { logoTapCount = 0; }, 2600);
        if (logoTapCount >= 5) {
            logoTapCount = 0;
            openMasterUnlockModal();
        }
    }

    function openMasterUnlockModal() {
        if (getOwnerToken()) {
            syncMasterVisibility();
            if (typeof window.switchPage === 'function') window.switchPage('security');
            refreshClientsList();
            return;
        }
        let modal = document.getElementById('wahidMasterAuthModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'wahidMasterAuthModal';
            modal.className = 'wahid-lock-overlay no-print';
            document.body.appendChild(modal);
        }
        modal.innerHTML = `
            <div class="wahid-lock-card">
                <div class="wahid-lock-emblem">${getBrandEmblemHtml()}</div>
                <div class="wahid-lock-brand" dir="ltr">WAHID PRO DG <span>ORIGINAL MASTER</span></div>
                <h3 style="color:#fbbf24;">👑 ${escapeHtml(tr('ctrl_owner_login_title'))}</h3>
                <p class="wahid-lock-sub">${escapeHtml(tr('ctrl_owner_login_desc'))}</p>
                <input type="email" id="modalMasterEmail" class="pro-input" dir="ltr" placeholder="owner@example.com" style="margin-bottom:8px;">
                <input type="password" id="modalMasterPin" class="pro-input wahid-lock-input" dir="ltr" placeholder="Master PIN (e.g. 202600)"
                       onkeypress="if(event.key==='Enter') WahidOwnerControl.ownerLogin('modal')">
                <div id="modalMasterErr" class="wahid-lock-error" style="display:none; margin-top:8px;"></div>
                <div style="display:flex; gap:8px; margin-top:12px;">
                    <button type="button" class="btn btn-primary btn-sm" style="flex:1;" onclick="WahidOwnerControl.ownerLogin('modal')">
                        👑 ${escapeHtml(tr('ctrl_unlock_owner_btn'))}
                    </button>
                    <button type="button" class="btn btn-glass btn-sm" onclick="document.getElementById('wahidMasterAuthModal').style.display='none'">
                        ✕ ${escapeHtml(tr('cancel_btn'))}
                    </button>
                </div>
                <small style="display:block; color:#94a3b8; margin-top:10px;" dir="ltr">Device ID: ${escapeHtml(getDeviceId())}</small>
            </div>
        `;
        modal.style.display = 'flex';
        setTimeout(() => document.getElementById('modalMasterPin')?.focus(), 80);
    }

    // ============================================================
    // Client Copy License Activation Gate (When Owner Enforces Keys)
    // ============================================================
    function showLicenseGateOverlay(message = '') {
        if (isMasterDevice()) return;
        let el = document.getElementById('wahidLicenseGateOverlay');
        if (!el) {
            el = document.createElement('div');
            el.id = 'wahidLicenseGateOverlay';
            el.className = 'wahid-lock-overlay no-print';
            document.body.appendChild(el);
        }
        el.innerHTML = `
            <div class="wahid-lock-card">
                <div class="wahid-lock-emblem">${getBrandEmblemHtml()}</div>
                <div class="wahid-lock-brand" dir="ltr">WAHID PRO DG <span>CLIENT ACTIVATION</span></div>
                <h3 style="color:#38bdf8;">${escapeHtml(tr('client_lic_gate_title'))}</h3>
                <p class="wahid-lock-sub">${escapeHtml(message || tr('client_lic_gate_desc'))}</p>
                <input type="text" id="clientLicenseKeyInput" class="pro-input wahid-lock-input" dir="ltr"
                       placeholder="WHD-LIC-XXXX-XXXX" value="${escapeHtml(localStorage.getItem(CLIENT_LIC_KEY) || '')}"
                       onkeypress="if(event.key==='Enter') WahidOwnerControl.activateClientLicense()">
                <div id="clientLicErr" class="wahid-lock-error" style="display:none; margin-top:8px;"></div>
                <button type="button" class="btn btn-primary" style="width:100%; margin-top:10px;" onclick="WahidOwnerControl.activateClientLicense()">
                    ${escapeHtml(tr('client_lic_activate_btn'))}
                </button>
                <div style="margin-top:12px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
                    <small style="color:#94a3b8;" dir="ltr">ID: ${escapeHtml(getDeviceId())}</small>
                    <button type="button" class="btn btn-glass btn-xs" onclick="WahidOwnerControl.openMasterUnlockModal()">👑 Master</button>
                </div>
            </div>
        `;
        el.style.display = 'flex';
    }

    function hideLicenseGateOverlay() {
        const el = document.getElementById('wahidLicenseGateOverlay');
        if (el) el.style.display = 'none';
    }

    async function activateClientLicense(keyOverride = '') {
        const input = document.getElementById('clientLicenseKeyInput');
        const err = document.getElementById('clientLicErr');
        const key = String(keyOverride || input?.value || '').trim().toUpperCase();
        if (err) err.style.display = 'none';
        if (!key) {
            if (err) { err.textContent = '❌ Enter License Key (WHD-LIC-...)'; err.style.display = 'block'; }
            return false;
        }
        try {
            const resp = await fetch(`${getApiBase()}/api/control/license/activate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ key, deviceId: getDeviceId() })
            });
            const data = await safeJson(resp);
            if (!data.ok) throw new Error(data.error || 'Invalid license key');
            localStorage.setItem(CLIENT_LIC_KEY, key);
            hideLicenseGateOverlay();
            hideTerminatedOverlay();
            applyPolicy(data.license?.mode || 'full');
            if (typeof showToast === 'function') {
                showToast(`✅ ${pick('تم تفعيل النسخة بنجاح', 'Client Copy Activated', 'Copie Client Activée')}: ${data.license?.holderName || key}`, 'success');
            }
            return true;
        } catch (e) {
            if (err) { err.textContent = '❌ ' + e.message; err.style.display = 'block'; }
            return false;
        }
    }

    // ============================================================
    // Remote Kill-Switch & Live Popup Overlays
    // ============================================================
    function showTerminatedOverlay(reason) {
        if (isMasterDevice()) return; // Original Master can never be locked out
        isTerminated = true;
        window.WAHID_DEVICE_TERMINATED = true;
        try { if (window.OBDBridge && OBDBridge.disconnect) OBDBridge.disconnect(); } catch (_) {}
        try { if (typeof window.stopLiveData === 'function') window.stopLiveData(); } catch (_) {}
        try { if (typeof window.stopDataLog === 'function') window.stopDataLog(); } catch (_) {}

        let el = document.getElementById('wahidKillOverlay');
        if (!el) {
            el = document.createElement('div');
            el.id = 'wahidKillOverlay';
            el.className = 'wahid-kill-overlay no-print';
            document.body.appendChild(el);
        }
        el.innerHTML = `
            <div class="wahid-kill-card">
                <div class="wahid-lock-emblem">${getBrandEmblemHtml()}</div>
                <h2 style="color:#f87171; margin:12px 0 8px;">⛔ ${escapeHtml(reason || pick('تم إيقاف صلاحية استخدام التطبيق من طرف المالك — WAHID PRO DG', 'Application access revoked by Owner — WAHID PRO DG', 'Accès révoqué par le Propriétaire — WAHID PRO DG'))}</h2>
                <p style="color:#cbd5e1; font-size:0.9rem; margin-bottom:14px;">
                    Device ID: <code dir="ltr" style="color:#38bdf8;">${escapeHtml(getDeviceId())}</code>
                </p>
                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                    <button type="button" class="btn btn-glass btn-sm" onclick="WahidOwnerControl.checkStatusNow()">
                        🔄 ${escapeHtml(tr('ctrl_recheck_btn'))}
                    </button>
                    <button type="button" class="btn btn-glass btn-xs" onclick="WahidOwnerControl.openMasterUnlockModal()">👑 Master</button>
                </div>
            </div>
        `;
        el.style.display = 'flex';
    }

    function hideTerminatedOverlay() {
        isTerminated = false;
        window.WAHID_DEVICE_TERMINATED = false;
        const el = document.getElementById('wahidKillOverlay');
        if (el) el.style.display = 'none';
    }

    function showOwnerLiveMessage(title, message) {
        let banner = document.getElementById('wahidOwnerMsgModal');
        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'wahidOwnerMsgModal';
            banner.className = 'wahid-owner-msg-overlay no-print';
            document.body.appendChild(banner);
        }
        banner.innerHTML = `
            <div class="wahid-owner-msg-card">
                <div style="display:flex; align-items:center; gap:10px; margin-bottom:10px;">
                    <img src="logo.png?v=6.1" alt="WahidProDG" style="width:36px;height:36px;border-radius:8px;object-fit:cover;border:1.5px solid #ef4444;">
                    <strong style="color:#38bdf8; font-size:1.05rem;">${escapeHtml(title || 'WAHID PRO DG')}</strong>
                </div>
                <p style="color:#f8fafc; font-size:0.96rem; line-height:1.6; margin:0 0 16px;">${escapeHtml(message)}</p>
                <button type="button" class="btn btn-primary btn-sm" style="width:100%;" onclick="document.getElementById('wahidOwnerMsgModal').style.display='none'">
                    ✅ ${escapeHtml(tr('ok_btn'))}
                </button>
            </div>
        `;
        banner.style.display = 'flex';
    }

    function applyPolicy(mode) {
        currentPolicy = mode === 'demo_only' ? 'demo_only' : 'full';
        window.WAHID_DEVICE_POLICY = currentPolicy;
        if (currentPolicy === 'demo_only' && !isMasterDevice()) {
            if (window.OBDBridge && OBDBridge.isConnected && OBDBridge.isConnected() && OBDBridge.getTransport?.() !== 'virtual') {
                try { OBDBridge.disconnect(); } catch (_) {}
            }
            if (typeof showToast === 'function') {
                showToast('🎮 ' + tr('ctrl_demo_restricted'), 'warning');
            }
        }
    }

    // ============================================================
    // Live WebSocket Fleet Registration & Heartbeat (/ws/control)
    // ============================================================
    function sendHeartbeat() {
        if (!controlWs || controlWs.readyState !== WebSocket.OPEN) return;
        try {
            controlWs.send(JSON.stringify({
                type: 'heartbeat',
                deviceId: getDeviceId(),
                platform: detectPlatform(),
                osBrowser: detectOsBrowser(),
                vehicle: getActiveVehicleLabel(),
                page: getActivePageName()
            }));
        } catch (_) {}
    }

    function connectControlSocket() {
        if (controlWs && (controlWs.readyState === WebSocket.OPEN || controlWs.readyState === WebSocket.CONNECTING)) return;
        try {
            controlWs = new WebSocket(getWsUrl());
        } catch (_) {
            return;
        }

        controlWs.onopen = () => {
            try {
                controlWs.send(JSON.stringify({
                    type: 'register',
                    deviceId: getDeviceId(),
                    platform: detectPlatform(),
                    osBrowser: detectOsBrowser(),
                    vehicle: getActiveVehicleLabel(),
                    page: getActivePageName()
                }));
                const tok = getOwnerToken();
                if (tok) controlWs.send(JSON.stringify({ type: 'owner_subscribe', token: tok }));
            } catch (_) {}
        };

        controlWs.onmessage = (evt) => {
            let msg = {};
            try { msg = JSON.parse(evt.data); } catch (_) { return; }

            if (msg.type === 'registered') {
                if (msg.isMaster) {
                    serverSaysMaster = true;
                    localStorage.setItem(MASTER_FLAG_KEY, '1');
                }
                syncMasterVisibility();
                if (msg.blocked) showTerminatedOverlay(msg.reason);
                else hideTerminatedOverlay();
                if (msg.licenseRequired && !msg.isMaster) showLicenseGateOverlay();
                else hideLicenseGateOverlay();
                applyPolicy(msg.mode || 'full');
            } else if (msg.type === 'FORCE_TERMINATE') {
                showTerminatedOverlay(msg.reason);
            } else if (msg.type === 'RESTORE_ACCESS') {
                hideTerminatedOverlay();
                hideLicenseGateOverlay();
                if (typeof showToast === 'function') showToast('✅ ' + tr('ctrl_restored'), 'success');
            } else if (msg.type === 'LIVE_MESSAGE') {
                showOwnerLiveMessage(msg.title, msg.message);
            } else if (msg.type === 'POLICY_UPDATE') {
                applyPolicy(msg.mode);
            } else if (msg.type === 'NEW_UPDATE_AVAILABLE') {
                if (window.LiveUpdatesHub && typeof LiveUpdatesHub.onPushUpdateAlert === 'function') {
                    LiveUpdatesHub.onPushUpdateAlert(msg);
                }
            } else if (msg.type === 'clients_snapshot') {
                latestSnapshot = msg;
                renderOwnerPanel();
            }
        };

        controlWs.onclose = () => {
            controlWs = null;
            clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(connectControlSocket, 5000);
        };
        controlWs.onerror = () => {};
    }

    async function checkStatusNow() {
        try {
            const resp = await fetch(`${getApiBase()}/api/control/status?deviceId=${encodeURIComponent(getDeviceId())}`);
            const data = await safeJson(resp);
            if (data.ok) {
                if (data.isMaster) {
                    serverSaysMaster = true;
                    localStorage.setItem(MASTER_FLAG_KEY, '1');
                }
                syncMasterVisibility();
                if (data.blocked) showTerminatedOverlay(data.blockReason);
                else hideTerminatedOverlay();
                if (data.licenseRequired && !data.isMaster) showLicenseGateOverlay();
                else hideLicenseGateOverlay();
                applyPolicy(data.mode || 'full');
            }
        } catch (_) {}
    }

    // ============================================================
    // Original Master Authentication & Fleet / License Control API
    // ============================================================
    async function ownerLogin(source = 'panel') {
        const email = String(document.getElementById(source === 'modal' ? 'modalMasterEmail' : 'ownerAuthEmail')?.value || '').trim();
        const pin = String(document.getElementById(source === 'modal' ? 'modalMasterPin' : 'ownerAuthPin')?.value || '').trim();
        const err = document.getElementById(source === 'modal' ? 'modalMasterErr' : 'ownerAuthErr');
        if (err) err.style.display = 'none';
        try {
            const resp = await fetch(`${getApiBase()}/api/control/owner-auth`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, pin, deviceId: getDeviceId() })
            });
            const data = await safeJson(resp);
            if (!data.ok) throw new Error(data.error || 'Authentication failed');
            sessionStorage.setItem(OWNER_TOKEN_KEY, data.token);
            serverSaysMaster = true;
            localStorage.setItem(MASTER_FLAG_KEY, '1');
            hideLicenseGateOverlay();
            hideTerminatedOverlay();
            syncMasterVisibility();

            const modal = document.getElementById('wahidMasterAuthModal');
            if (modal) modal.style.display = 'none';

            if (controlWs && controlWs.readyState === WebSocket.OPEN) {
                controlWs.send(JSON.stringify({ type: 'owner_subscribe', token: data.token }));
            }
            await refreshClientsList();
            if (source === 'modal' && typeof window.switchPage === 'function') {
                window.switchPage('security');
            }
            if (typeof showToast === 'function') showToast('👑 ' + tr('ctrl_owner_unlocked'), 'success');
        } catch (e) {
            if (err) { err.textContent = '❌ ' + e.message; err.style.display = 'block'; }
        }
    }

    function ownerLogout() {
        sessionStorage.removeItem(OWNER_TOKEN_KEY);
        renderOwnerPanel();
    }

    async function refreshClientsList() {
        const tok = getOwnerToken();
        if (!tok) return renderOwnerPanel();
        try {
            const resp = await fetch(`${getApiBase()}/api/control/clients`, {
                headers: { Authorization: `Bearer ${tok}` }
            });
            if (resp.status === 401) {
                sessionStorage.removeItem(OWNER_TOKEN_KEY);
                return renderOwnerPanel();
            }
            const data = await safeJson(resp);
            if (data.ok) {
                latestSnapshot = data;
                renderOwnerPanel();
            }
        } catch (_) {}
    }

    async function sendOwnerAction(action, deviceId, extra = {}) {
        const tok = getOwnerToken();
        if (!tok) return;
        try {
            const resp = await fetch(`${getApiBase()}/api/control/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                body: JSON.stringify({ action, deviceId, ...extra })
            });
            const data = await safeJson(resp);
            if (!data.ok) throw new Error(data.error || 'Action failed');
            if (typeof showToast === 'function') showToast(`✅ ${action} -> ${deviceId}`, 'success');
            await refreshClientsList();
        } catch (e) {
            if (typeof showToast === 'function') showToast('❌ ' + e.message, 'error');
        }
    }

    async function issueClientCopyLicense() {
        const tok = getOwnerToken();
        if (!tok) return;
        const holderName = String(document.getElementById('licHolderNameInput')?.value || '').trim() || 'Client Workshop';
        const mode = document.getElementById('licModeSelect')?.value || 'full';
        const days = Number(document.getElementById('licDaysSelect')?.value || 365);
        try {
            const resp = await fetch(`${getApiBase()}/api/control/licenses/issue`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                body: JSON.stringify({ holderName, mode, days })
            });
            const data = await safeJson(resp);
            if (!data.ok) throw new Error(data.error || 'Issue failed');
            const outBox = document.getElementById('newlyIssuedLicenseBox');
            const shareLink = `${getPublicOrigin()}/?license=${encodeURIComponent(data.license.key)}`;
            if (outBox) {
                outBox.style.display = 'block';
                outBox.innerHTML = `
                    <strong style="color:#34d399;">✅ ${pick('تم إصدار نسخة جديدة لـ', 'New Client Copy Issued for', 'Nouvelle Copie Client Créée pour')} ${escapeHtml(data.license.holderName)}</strong>
                    <div style="margin-top:6px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                        <code dir="ltr" class="mono-text" style="color:#fbbf24; font-size:1rem;">${escapeHtml(data.license.key)}</code>
                        <button type="button" class="btn btn-info btn-xs" onclick="WahidOwnerControl.copyText('${escapeHtml(shareLink)}')">📋 ${pick('نسخ رابط التفعيل المباشر', 'Copy Direct Invite Link', 'Copier Lien d’Activation')}</button>
                    </div>
                `;
            }
            if (document.getElementById('licHolderNameInput')) document.getElementById('licHolderNameInput').value = '';
            if (typeof showToast === 'function') showToast(`🔑 ${data.license.key}`, 'success');
            await refreshClientsList();
        } catch (e) {
            if (typeof showToast === 'function') showToast('❌ ' + e.message, 'error');
        }
    }

    async function updateClientLicense(key, action, extra = {}) {
        const tok = getOwnerToken();
        if (!tok) return;
        try {
            const resp = await fetch(`${getApiBase()}/api/control/licenses/update`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                body: JSON.stringify({ key, action, ...extra })
            });
            const data = await safeJson(resp);
            if (!data.ok) throw new Error(data.error || 'Update failed');
            if (typeof showToast === 'function') showToast(`✅ ${action}: ${key}`, 'success');
            await refreshClientsList();
        } catch (e) {
            if (typeof showToast === 'function') showToast('❌ ' + e.message, 'error');
        }
    }

    async function toggleRequireLicense(checked) {
        const tok = getOwnerToken();
        if (!tok) return;
        try {
            const resp = await fetch(`${getApiBase()}/api/control/settings`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                body: JSON.stringify({ requireLicenseForClients: !!checked })
            });
            const data = await safeJson(resp);
            if (!data.ok) throw new Error(data.error || 'Settings failed');
            if (typeof showToast === 'function') {
                showToast(checked
                    ? '🔒 ' + pick('تم تفعيل إلزام المفتاح لكل نسخة جديدة', 'License Key Required for New Client Copies', 'Clé de Licence Exigée pour Nouvelles Copies')
                    : '🔓 ' + pick('تم فتح الوصول بدون مفتاح إجباري', 'Open Client Access Enabled', 'Accès Libre Activé'),
                    'info');
            }
            await refreshClientsList();
        } catch (e) {
            if (typeof showToast === 'function') showToast('❌ ' + e.message, 'error');
        }
    }

    async function pushGlobalUpdateAlert() {
        const tok = getOwnerToken();
        if (!tok) return;
        const title = String(document.getElementById('pushUpdTitleInput')?.value || '').trim() || 'WAHID PRO DG — New DTCs, Cars & 2026/2027 Maps';
        const summary = String(document.getElementById('pushUpdSummaryInput')?.value || '').trim() || 'Open Live Updates Hub to sync latest codes & world maps.';
        try {
            const resp = await fetch(`${getApiBase()}/api/control/push-update`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                body: JSON.stringify({ title, summary })
            });
            const data = await safeJson(resp);
            if (!data.ok) throw new Error(data.error || 'Broadcast failed');
            if (typeof showToast === 'function') {
                const cnt = data.delivered ?? data.notified ?? 0;
                showToast(`🔔 ${pick('تم إرسال إشعار التحديث إلى', 'Update Alert Pushed to', 'Alerte Mise à Jour Envoyée à')} ${cnt} ${pick('أجهزة متصلة', 'online devices', 'appareils en ligne')}`, 'success');
            }
        } catch (e) {
            if (typeof showToast === 'function') showToast('❌ ' + e.message, 'error');
        }
    }

    function copyText(txt) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).catch(() => {});
        }
        if (typeof showToast === 'function') showToast('📋 ' + pick('تم النسخ بنجاح!', 'Copied to clipboard!', 'Copié dans le presse-papiers !'), 'success');
    }

    function promptSendMessage(deviceId) {
        const msg = window.prompt(tr('ctrl_prompt_msg'));
        if (msg && msg.trim()) {
            sendOwnerAction('send_message', deviceId, { message: msg.trim() });
        }
    }

    // ============================================================
    // Render Master Command Center UI (Visible ONLY on Master Device)
    // ============================================================
    function renderOwnerPanel() {
        syncMasterVisibility();
        const el = document.getElementById('ownerControlMount');
        if (!el || !isMasterDevice()) return;
        const tok = getOwnerToken();

        if (!tok) {
            el.innerHTML = `
                <div class="owner-auth-box">
                    <h4 style="margin-bottom:6px; color:#fbbf24;">👑 ${escapeHtml(tr('ctrl_owner_login_title'))}</h4>
                    <p class="panel-helper-text" style="margin-bottom:12px;">
                        ${escapeHtml(tr('ctrl_owner_login_desc'))}
                    </p>
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px;">
                        <input type="email" id="ownerAuthEmail" class="pro-input" dir="ltr" placeholder="owner@example.com">
                        <input type="password" id="ownerAuthPin" class="pro-input" dir="ltr" placeholder="Master PIN (e.g. 202600)"
                               onkeypress="if(event.key==='Enter') WahidOwnerControl.ownerLogin('panel')">
                    </div>
                    <div id="ownerAuthErr" class="wahid-lock-error" style="display:none; margin-top:8px;"></div>
                    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:12px;">
                        <button type="button" class="btn btn-primary btn-sm" onclick="WahidOwnerControl.ownerLogin('panel')">
                            🔐 ${escapeHtml(tr('ctrl_unlock_owner_btn'))}
                        </button>
                        <small style="color:#94a3b8;" dir="ltr">Device ID: <code>${escapeHtml(getDeviceId())}</code></small>
                    </div>
                </div>
            `;
            return;
        }

        const clients = latestSnapshot.clients || [];
        const licenses = latestSnapshot.licenses || [];
        const myId = getDeviceId();

        const licensesHtml = licenses.length === 0
            ? `<div class="empty-state" style="padding:14px;">${pick('لم تصدر أي مفاتيح نسخ للآخرين بعد — استخدم النموذج أعلاه لإصدار نسخة خاضعة لسيطرتك.', 'No distributed client copy keys issued yet — use the form above to generate one.', 'Aucune clé client générée pour le moment — utilisez le formulaire ci-dessus.')}</div>`
            : licenses.map(lic => {
                const isRevoked = lic.status === 'revoked' || !!lic.revoked;
                const expMs = lic.expiresAt ? new Date(lic.expiresAt).getTime() : 0;
                const expired = expMs > 0 && Date.now() > expMs;
                const badge = isRevoked
                    ? `<span class="sev-badge sev-critical">⛔ REVOKED</span>`
                    : (expired ? `<span class="sev-badge sev-medium">⌛ EXPIRED</span>` : `<span class="sev-badge sev-low">✅ ACTIVE</span>`);
                const shareUrl = `${getPublicOrigin()}/?license=${encodeURIComponent(lic.key)}`;
                const expTxt = lic.expiresAt ? new Date(lic.expiresAt).toLocaleDateString() : '∞ Unlimited';
                return `
                <div class="ctrl-device-card glass-card ${isRevoked ? 'is-blocked' : ''}">
                    <div class="flex-between" style="flex-wrap:wrap; gap:8px;">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            ${badge}
                            <strong>👤 ${escapeHtml(lic.holderName)}</strong>
                            <code dir="ltr" class="mono-text" style="color:#fbbf24;">${escapeHtml(lic.key)}</code>
                            <span class="preset-chip" dir="ltr">${lic.mode === 'demo_only' ? '🎮 Demo Only' : '🔓 Full OBD'}</span>
                        </div>
                        <small dir="ltr" style="color:#94a3b8;">Exp: ${escapeHtml(expTxt)} • Device: ${escapeHtml(lic.boundDeviceId || 'Unbound')}</small>
                    </div>
                    <div class="ctrl-device-actions" style="margin-top:8px;">
                        <button type="button" class="btn btn-info btn-xs" onclick="WahidOwnerControl.copyText('${escapeHtml(shareUrl)}')">📋 ${pick('نسخ الرابط', 'Copy Link', 'Copier Lien')}</button>
                        ${!isRevoked ? `
                            <button type="button" class="btn btn-danger btn-xs" onclick="WahidOwnerControl.updateClientLicense('${escapeHtml(lic.key)}','revoke')">⛔ ${escapeHtml(tr('ctrl_kill_btn'))}</button>
                        ` : `
                            <button type="button" class="btn btn-success btn-xs" onclick="WahidOwnerControl.updateClientLicense('${escapeHtml(lic.key)}','restore')">✅ ${escapeHtml(tr('ctrl_unblock_btn'))}</button>
                        `}
                        <button type="button" class="btn btn-warning btn-xs" onclick="WahidOwnerControl.updateClientLicense('${escapeHtml(lic.key)}','set_mode',{mode:'${lic.mode === 'demo_only' ? 'full' : 'demo_only'}'})">
                            ${lic.mode === 'demo_only' ? '🔓 ' + escapeHtml(tr('ctrl_allow_full_btn')) : '🎮 ' + escapeHtml(tr('ctrl_restrict_demo_btn'))}
                        </button>
                        <button type="button" class="btn btn-glass btn-xs" onclick="WahidOwnerControl.updateClientLicense('${escapeHtml(lic.key)}','extend',{extraDays:30})">⏱️ +30d</button>
                    </div>
                </div>`;
            }).join('');

        const rowsHtml = clients.length === 0
            ? `<div class="empty-state">${escapeHtml(tr('ctrl_no_clients'))}</div>`
            : clients.map(c => {
                const isMe = c.deviceId === myId;
                const statusBadge = c.isMaster
                    ? `<span class="master-owner-pill">👑 ORIGINAL MASTER</span>`
                    : (c.blocked
                        ? `<span class="sev-badge sev-critical">⛔ BLOCKED</span>`
                        : (c.online ? `<span class="sev-badge sev-low">🟢 ONLINE</span>` : `<span class="preset-chip">⚫ OFFLINE</span>`));
                const modeBadge = c.mode === 'demo_only'
                    ? `<span class="sev-badge sev-medium">🎮 Demo Only</span>`
                    : `<span class="preset-chip">🔓 Full OBD</span>`;
                const lastTime = c.lastSeen ? new Date(c.lastSeen).toLocaleTimeString() : '--';
                return `
                <div class="ctrl-device-card glass-card ${c.blocked ? 'is-blocked' : ''}">
                    <div class="flex-between" style="flex-wrap:wrap; gap:8px;">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            ${statusBadge}
                            <strong class="mono-text" dir="ltr" style="color:#38bdf8;">${escapeHtml(c.deviceId)}</strong>
                            ${isMe ? `<span class="preset-chip">⭐ ${pick('هذا الجهاز', 'This Device', 'Cet Appareil')}</span>` : ''}
                            ${c.holderName ? `<span class="preset-chip">👤 ${escapeHtml(c.holderName)}</span>` : ''}
                            ${modeBadge}
                        </div>
                        <small class="mono-text" dir="ltr" style="color:#94a3b8;">${escapeHtml(c.platform)} • ${escapeHtml(c.osBrowser)} • ${lastTime}</small>
                    </div>
                    <div class="ctrl-device-meta">
                        <div><span>${pick('IP / الموقع:', 'IP / Location:', 'IP / Localisation :')}</span> <strong dir="ltr">${escapeHtml(c.ip)} (${escapeHtml(c.location || '--')})</strong></div>
                        <div><span>${pick('السيارة النشطة:', 'Active Vehicle:', 'Véhicule Actif :')}</span> <strong>${escapeHtml(c.vehicle || '--')}</strong></div>
                        <div><span>${pick('الصفحة الحالية:', 'Current Page:', 'Page Actuelle :')}</span> <strong dir="ltr">${escapeHtml(c.page || 'dashboard')}</strong></div>
                    </div>
                    <div class="ctrl-device-actions">
                        ${c.isMaster ? `<span class="preset-chip" style="color:#fbbf24;">🛡️ ${pick('نسخة المالك الأصلية محمية من القطع', 'Original Master Protected', 'Copie Maître Protégée')}</span>` : (!c.blocked ? `
                            <button type="button" class="btn btn-danger btn-xs" onclick="WahidOwnerControl.sendOwnerAction('kill_block','${escapeHtml(c.deviceId)}',{blockIp:false})">
                                ⛔ ${escapeHtml(tr('ctrl_kill_btn'))}
                            </button>
                        ` : `
                            <button type="button" class="btn btn-success btn-xs" onclick="WahidOwnerControl.sendOwnerAction('unblock','${escapeHtml(c.deviceId)}')">
                                ✅ ${escapeHtml(tr('ctrl_unblock_btn'))}
                            </button>
                        `)}
                        <button type="button" class="btn btn-info btn-xs" onclick="WahidOwnerControl.promptSendMessage('${escapeHtml(c.deviceId)}')">
                            📢 ${escapeHtml(tr('ctrl_msg_btn'))}
                        </button>
                        ${!c.isMaster ? `
                        <button type="button" class="btn btn-warning btn-xs" onclick="WahidOwnerControl.sendOwnerAction('set_mode','${escapeHtml(c.deviceId)}',{mode:'${c.mode === 'demo_only' ? 'full' : 'demo_only'}'})">
                            ${c.mode === 'demo_only'
                                ? '🔓 ' + escapeHtml(tr('ctrl_allow_full_btn'))
                                : '🎮 ' + escapeHtml(tr('ctrl_restrict_demo_btn'))}
                        </button>` : ''}
                    </div>
                </div>`;
            }).join('');

        el.innerHTML = `
            <div class="flex-between" style="flex-wrap:wrap; gap:10px; margin-bottom:14px;">
                <div style="display:flex; gap:10px; flex-wrap:wrap;">
                    <div class="pro-stat-box" style="min-width:110px;"><span>🟢 ${escapeHtml(tr('ctrl_online_lbl'))}</span><strong dir="ltr" style="color:#34d399;">${latestSnapshot.onlineCount || 0}</strong></div>
                    <div class="pro-stat-box" style="min-width:110px;"><span>📱 ${escapeHtml(tr('ctrl_total_lbl'))}</span><strong dir="ltr" style="color:#38bdf8;">${latestSnapshot.totalCount || 0}</strong></div>
                    <div class="pro-stat-box" style="min-width:110px;"><span>🔑 ${pick('النسخ الموزعة', 'Issued Copies', 'Copies Émises')}</span><strong dir="ltr" style="color:#fbbf24;">${licenses.length}</strong></div>
                    <div class="pro-stat-box" style="min-width:110px;"><span>⛔ ${escapeHtml(tr('ctrl_blocked_lbl'))}</span><strong dir="ltr" style="color:#f87171;">${latestSnapshot.blockedCount || 0}</strong></div>
                </div>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="btn btn-glass btn-xs" onclick="WahidOwnerControl.refreshClientsList()">🔄 Refresh</button>
                    <button type="button" class="btn btn-danger btn-xs" onclick="WahidOwnerControl.ownerLogout()">🚪 ${escapeHtml(tr('ctrl_logout_btn'))}</button>
                </div>
            </div>

            <!-- 1. Client Copy License Issuer & Enforcement -->
            <div class="pro-panel" style="margin-bottom:16px; border-color:rgba(251,191,36,0.35);">
                <div class="flex-between" style="flex-wrap:wrap; gap:10px; margin-bottom:10px;">
                    <h4 style="margin:0; color:#fbbf24;">${escapeHtml(tr('master_client_mgr_title'))}</h4>
                    <label class="upd-switch-pill" style="cursor:pointer;">
                        <span>${escapeHtml(tr('master_req_lic_lbl'))}</span>
                        <span class="switch">
                            <input type="checkbox" ${latestSnapshot.requireLicenseForClients ? 'checked' : ''} onchange="WahidOwnerControl.toggleRequireLicense(this.checked)">
                            <span class="slider"></span>
                        </span>
                    </label>
                </div>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:8px;">
                    <input type="text" id="licHolderNameInput" class="pro-input" placeholder="${escapeHtml(pick('اسم الشخص أو الورشة...', 'Client / Workshop Name...', 'Nom du Client / Atelier...'))}">
                    <select id="licModeSelect" class="pro-input">
                        <option value="full">🔓 Full OBD-II / Workshop</option>
                        <option value="demo_only">🎮 Demo / Simulator Only</option>
                    </select>
                    <select id="licDaysSelect" class="pro-input" dir="ltr">
                        <option value="30">30 Days</option>
                        <option value="90">90 Days</option>
                        <option value="365" selected>365 Days (1 Year)</option>
                        <option value="0">∞ Unlimited</option>
                    </select>
                    <button type="button" class="btn btn-success btn-sm" onclick="WahidOwnerControl.issueClientCopyLicense()">
                        ${escapeHtml(tr('master_issue_btn'))}
                    </button>
                </div>
                <div id="newlyIssuedLicenseBox" class="pro-stat-box" style="display:none; margin-top:10px; text-align:start; border-color:#10b981;"></div>
                <div class="ctrl-devices-list" style="margin-top:12px;">${licensesHtml}</div>
            </div>

            <!-- 2. Instant Global Update / Mise à jour Bell Broadcast -->
            <div class="pro-panel" style="margin-bottom:16px; border-color:rgba(56,189,248,0.35);">
                <h4 style="margin:0 0 8px; color:#38bdf8;">${escapeHtml(tr('master_push_upd_title'))}</h4>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:8px;">
                    <input type="text" id="pushUpdTitleInput" class="pro-input" placeholder="e.g. New 2027 DTCs + Africa/Europe Maps Q2">
                    <input type="text" id="pushUpdSummaryInput" class="pro-input" placeholder="Summary / Notes...">
                    <button type="button" class="btn btn-info btn-sm" onclick="WahidOwnerControl.pushGlobalUpdateAlert()">
                        ${escapeHtml(tr('master_push_upd_btn'))}
                    </button>
                </div>
            </div>

            <!-- 3. Live Connected Fleet -->
            <h4 style="margin:0 0 10px; color:#34d399;">📡 ${pick('الأجهزة المتصلة حالياً (مراقبة حية والقطع الفوري)', 'Live Connected Fleet (Real-Time Monitor & Kill-Switch)', 'Appareils Connectés en Direct (Surveillance & Kill-Switch)')}</h4>
            <div class="ctrl-devices-list">${rowsHtml}</div>
        `;
    }

    function handleUrlParams() {
        try {
            const params = new URLSearchParams(window.location.search || '');
            const lic = params.get('license');
            if (lic && lic.trim().length >= 8) {
                activateClientLicense(lic.trim());
            }
            if (params.get('master') === '1') {
                setTimeout(() => openMasterUnlockModal(), 450);
            }
        } catch (_) {}
    }

    function init() {
        getDeviceId();
        syncMasterVisibility();
        connectControlSocket();
        checkStatusNow();
        handleUrlParams();
        heartbeatTimer = setInterval(sendHeartbeat, 15000);
        renderOwnerPanel();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        setTimeout(init, 60);
    }

    window.WahidOwnerControl = {
        getDeviceId,
        isMasterDevice,
        syncMasterVisibility,
        onBrandLogoTap,
        openMasterUnlockModal,
        activateClientLicense,
        checkStatusNow,
        ownerLogin,
        ownerLogout,
        refreshClientsList,
        sendOwnerAction,
        issueClientCopyLicense,
        updateClientLicense,
        toggleRequireLicense,
        pushGlobalUpdateAlert,
        copyText,
        promptSendMessage,
        renderOwnerPanel,
        sendHeartbeat
    };
})();
