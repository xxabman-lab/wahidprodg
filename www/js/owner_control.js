/**
 * ==========================================================================
 * WahidProDG v6.0 | Live Active Users Monitor & Remote Kill-Switch Client
 * - Auto-registers persistent deviceId, platform (Android/iOS/Web), OS/Browser,
 *   active vehicle & current page over /ws/control WebSocket.
 * - Handles instant Owner Remote Events:
 *     1. FORCE_TERMINATE -> Disconnects OBD, wipes active session, locks UI
 *     2. RESTORE_ACCESS  -> Unblocks client immediately
 *     3. LIVE_MESSAGE    -> Displays instant owner broadcast popup banner
 *     4. POLICY_UPDATE   -> Switches client between Full OBD & Demo-Only mode
 * - Provides Owner Live Control Center dashboard (authenticated via Master PIN)
 * ==========================================================================
 */

(function () {
    const DEV_ID_KEY = 'wahid_v6_device_id';
    const OWNER_TOKEN_KEY = 'wahid_v6_owner_token';

    let controlWs = null;
    let reconnectTimer = null;
    let heartbeatTimer = null;
    let currentPolicy = 'full';
    let isTerminated = false;
    let latestSnapshot = { clients: [], onlineCount: 0, blockedCount: 0, totalCount: 0 };

    function tr(key, fallback) {
        if (window.WorldI18n && typeof window.WorldI18n.t === 'function') {
            const val = window.WorldI18n.t(key);
            if (val && val !== key) return val;
        }
        return fallback || key;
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
        else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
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

    function getApiBase() {
        if (window.location && window.location.protocol.startsWith('http')) return '';
        return localStorage.getItem('wahid_cloud_origin') || 'https://wahidprodg-production.up.railway.app';
    }

    function getWsUrl() {
        if (window.location && window.location.protocol.startsWith('http')) {
            const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            return `${proto}//${window.location.host}/ws/control`;
        }
        const origin = getApiBase().replace(/^http/, 'ws');
        return `${origin}/ws/control`;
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

    function showTerminatedOverlay(reason) {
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
        const svg = window.WAHID_MASKED_MAN_SVG || '';
        el.innerHTML = `
            <div class="wahid-kill-card">
                <div class="wahid-lock-emblem">${svg}</div>
                <h2 style="color:#f87171; margin:12px 0 8px;">⛔ ${escapeHtml(reason || 'تم إيقاف صلاحية استخدام التطبيق من طرف المالك — WAHID PRO DG')}</h2>
                <p style="color:#cbd5e1; font-size:0.9rem; margin-bottom:14px;">
                    Device ID: <code dir="ltr" style="color:#38bdf8;">${escapeHtml(getDeviceId())}</code>
                </p>
                <button type="button" class="btn btn-glass btn-sm" onclick="WahidOwnerControl.checkStatusNow()">
                    🔄 ${tr('ctrl_recheck_btn', 'إعادة فحص الصلاحية')}
                </button>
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
                    <span style="font-size:1.6rem;">📢</span>
                    <strong style="color:#38bdf8; font-size:1.05rem;">${escapeHtml(title || 'WAHID PRO DG')}</strong>
                </div>
                <p style="color:#f8fafc; font-size:0.96rem; line-height:1.6; margin:0 0 16px;">${escapeHtml(message)}</p>
                <button type="button" class="btn btn-primary btn-sm" style="width:100%;" onclick="document.getElementById('wahidOwnerMsgModal').style.display='none'">
                    ✅ ${tr('ok_btn', 'موافق / OK')}
                </button>
            </div>
        `;
        banner.style.display = 'flex';
    }

    function applyPolicy(mode) {
        currentPolicy = mode === 'demo_only' ? 'demo_only' : 'full';
        window.WAHID_DEVICE_POLICY = currentPolicy;
        if (currentPolicy === 'demo_only') {
            if (window.OBDBridge && OBDBridge.isConnected && OBDBridge.isConnected() && OBDBridge.getTransport?.() !== 'virtual') {
                try { OBDBridge.disconnect(); } catch (_) {}
            }
            if (typeof showToast === 'function') {
                showToast('🎮 ' + tr('ctrl_demo_restricted', 'تم تقييد هذا الجهاز بوضع المحاكي فقط من طرف المالك'), 'warning');
            }
        }
    }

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
                if (msg.blocked) showTerminatedOverlay(msg.reason);
                else hideTerminatedOverlay();
                applyPolicy(msg.mode || 'full');
            } else if (msg.type === 'FORCE_TERMINATE') {
                showTerminatedOverlay(msg.reason);
            } else if (msg.type === 'RESTORE_ACCESS') {
                hideTerminatedOverlay();
                if (typeof showToast === 'function') showToast('✅ ' + tr('ctrl_restored', 'تمت إعادة تفعيل صلاحية التطبيق'), 'success');
            } else if (msg.type === 'LIVE_MESSAGE') {
                showOwnerLiveMessage(msg.title, msg.message);
            } else if (msg.type === 'POLICY_UPDATE') {
                applyPolicy(msg.mode);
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
            const data = await resp.json();
            if (data.ok) {
                if (data.blocked) showTerminatedOverlay(data.blockReason);
                else hideTerminatedOverlay();
                applyPolicy(data.mode || 'full');
            }
        } catch (_) {}
    }

    // ============================================================
    // Owner Authentication & Control Dashboard UI
    // ============================================================
    async function ownerLogin() {
        const email = String(document.getElementById('ownerAuthEmail')?.value || '').trim();
        const pin = String(document.getElementById('ownerAuthPin')?.value || '').trim();
        const err = document.getElementById('ownerAuthErr');
        if (err) err.style.display = 'none';
        try {
            const resp = await fetch(`${getApiBase()}/api/control/owner-auth`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, pin })
            });
            const data = await resp.json();
            if (!data.ok) throw new Error(data.error || 'Authentication failed');
            sessionStorage.setItem(OWNER_TOKEN_KEY, data.token);
            if (controlWs && controlWs.readyState === WebSocket.OPEN) {
                controlWs.send(JSON.stringify({ type: 'owner_subscribe', token: data.token }));
            }
            await refreshClientsList();
            if (typeof showToast === 'function') showToast('👑 ' + tr('ctrl_owner_unlocked', 'تم فتح مركز تحكم المالك بنجاح'), 'success');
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
            const data = await resp.json();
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
            const data = await resp.json();
            if (!data.ok) throw new Error(data.error || 'Action failed');
            if (typeof showToast === 'function') showToast(`✅ ${action} -> ${deviceId}`, 'success');
            await refreshClientsList();
        } catch (e) {
            if (typeof showToast === 'function') showToast('❌ ' + e.message, 'error');
        }
    }

    function promptSendMessage(deviceId) {
        const msg = window.prompt(tr('ctrl_prompt_msg', 'اكتب الرسالة المباشرة لإرسالها فوراً لشاشة المستخدم:'));
        if (msg && msg.trim()) {
            sendOwnerAction('send_message', deviceId, { message: msg.trim() });
        }
    }

    function renderOwnerPanel() {
        const el = document.getElementById('ownerControlMount');
        if (!el) return;
        const tok = getOwnerToken();

        if (!tok) {
            el.innerHTML = `
                <div class="owner-auth-box">
                    <h4 style="margin-bottom:6px; color:#38bdf8;">👑 ${tr('ctrl_owner_login_title', 'تسجيل دخول المالك — مركز المراقبة والتحكم عن بُعد')}</h4>
                    <p class="panel-helper-text" style="margin-bottom:12px;">
                        ${tr('ctrl_owner_login_desc', 'أدخل بريد المالك والرمز الرئيسي (Master PIN / Code) لمراقبة جميع الأجهزة المتصلة وتنفيذ القطع الفوري Kill-Switch.')}
                    </p>
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px;">
                        <input type="email" id="ownerAuthEmail" class="pro-input" dir="ltr" placeholder="owner@example.com">
                        <input type="password" id="ownerAuthPin" class="pro-input" dir="ltr" placeholder="Master PIN (e.g. 202600 / OWNER_MASTER_CODE)"
                               onkeypress="if(event.key==='Enter') WahidOwnerControl.ownerLogin()">
                    </div>
                    <div id="ownerAuthErr" class="wahid-lock-error" style="display:none; margin-top:8px;"></div>
                    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:12px;">
                        <button type="button" class="btn btn-primary btn-sm" onclick="WahidOwnerControl.ownerLogin()">
                            🔐 ${tr('ctrl_unlock_owner_btn', 'فتح لوحة المالك الحية')}
                        </button>
                        <small style="color:#94a3b8;">ID هذا الجهاز: <code dir="ltr">${escapeHtml(getDeviceId())}</code></small>
                    </div>
                </div>
            `;
            return;
        }

        const clients = latestSnapshot.clients || [];
        const myId = getDeviceId();

        const rowsHtml = clients.length === 0
            ? `<div class="empty-state">${tr('ctrl_no_clients', 'لا توجد أجهزة مسجلة حتى الآن.')}</div>`
            : clients.map(c => {
                const isMe = c.deviceId === myId;
                const statusBadge = c.blocked
                    ? `<span class="sev-badge sev-critical">⛔ BLOCKED</span>`
                    : (c.online ? `<span class="sev-badge sev-low">🟢 ONLINE</span>` : `<span class="preset-chip">⚫ OFFLINE</span>`);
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
                            ${isMe ? '<span class="preset-chip">⭐ هذا الجهاز</span>' : ''}
                            ${modeBadge}
                        </div>
                        <small class="mono-text" dir="ltr" style="color:#94a3b8;">${escapeHtml(c.platform)} • ${escapeHtml(c.osBrowser)} • ${lastTime}</small>
                    </div>
                    <div class="ctrl-device-meta">
                        <div><span>IP / الموقع:</span> <strong dir="ltr">${escapeHtml(c.ip)} (${escapeHtml(c.location || '--')})</strong></div>
                        <div><span>السيارة النشطة:</span> <strong>${escapeHtml(c.vehicle || '--')}</strong></div>
                        <div><span>الصفحة الحالية:</span> <strong dir="ltr">${escapeHtml(c.page || 'dashboard')}</strong></div>
                    </div>
                    <div class="ctrl-device-actions">
                        ${!c.blocked ? `
                            <button type="button" class="btn btn-danger btn-xs" onclick="WahidOwnerControl.sendOwnerAction('kill_block','${escapeHtml(c.deviceId)}',{blockIp:false})">
                                ⛔ ${tr('ctrl_kill_btn', 'قطع وحظر الجهاز فوراً')}
                            </button>
                        ` : `
                            <button type="button" class="btn btn-success btn-xs" onclick="WahidOwnerControl.sendOwnerAction('unblock','${escapeHtml(c.deviceId)}')">
                                ✅ ${tr('ctrl_unblock_btn', 'إعادة التفعيل')}
                            </button>
                        `}
                        <button type="button" class="btn btn-info btn-xs" onclick="WahidOwnerControl.promptSendMessage('${escapeHtml(c.deviceId)}')">
                            📢 ${tr('ctrl_msg_btn', 'إرسال تنبيه مباشر')}
                        </button>
                        <button type="button" class="btn btn-warning btn-xs" onclick="WahidOwnerControl.sendOwnerAction('set_mode','${escapeHtml(c.deviceId)}',{mode:'${c.mode === 'demo_only' ? 'full' : 'demo_only'}'})">
                            ${c.mode === 'demo_only'
                                ? '🔓 ' + tr('ctrl_allow_full_btn', 'منح وصول OBD كامل')
                                : '🎮 ' + tr('ctrl_restrict_demo_btn', 'تقييد للمحاكي فقط')}
                        </button>
                    </div>
                </div>`;
            }).join('');

        el.innerHTML = `
            <div class="flex-between" style="flex-wrap:wrap; gap:10px; margin-bottom:14px;">
                <div style="display:flex; gap:10px; flex-wrap:wrap;">
                    <div class="pro-stat-box" style="min-width:115px;"><span>🟢 ${tr('ctrl_online_lbl', 'متصل الآن')}</span><strong dir="ltr" style="color:#34d399;">${latestSnapshot.onlineCount || 0}</strong></div>
                    <div class="pro-stat-box" style="min-width:115px;"><span>📱 ${tr('ctrl_total_lbl', 'إجمالي الأجهزة')}</span><strong dir="ltr" style="color:#38bdf8;">${latestSnapshot.totalCount || 0}</strong></div>
                    <div class="pro-stat-box" style="min-width:115px;"><span>⛔ ${tr('ctrl_blocked_lbl', 'محظور')}</span><strong dir="ltr" style="color:#f87171;">${latestSnapshot.blockedCount || 0}</strong></div>
                </div>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="btn btn-glass btn-xs" onclick="WahidOwnerControl.refreshClientsList()">🔄 Refresh</button>
                    <button type="button" class="btn btn-danger btn-xs" onclick="WahidOwnerControl.ownerLogout()">🚪 ${tr('ctrl_logout_btn', 'خروج المالك')}</button>
                </div>
            </div>
            <div class="ctrl-devices-list">${rowsHtml}</div>
        `;
    }

    function init() {
        getDeviceId();
        connectControlSocket();
        checkStatusNow();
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
        getPolicy: () => currentPolicy,
        isTerminated: () => isTerminated,
        sendHeartbeat,
        checkStatusNow,
        ownerLogin,
        ownerLogout,
        refreshClientsList,
        sendOwnerAction,
        promptSendMessage,
        renderOwnerPanel
    };
})();
