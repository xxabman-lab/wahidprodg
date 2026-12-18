/**
 * ==========================================================================
 * WahidProDG v6.0 | Masked Man Brand Emblem & Email-Linked PIN App Lock
 * - Inline Cyber-Diagnostic Phantom SVG emblem shared across Header, Drawer,
 *   Lock Screen, and A4 PDF Report.
 * - Salted SHA-256 PIN/Password protection linked to Recovery Email.
 * - Forgot PIN / Send OTP to Email (/api/security/send-otp & /verify-otp)
 *   with Owner Master Recovery Fallback.
 * ==========================================================================
 */

(function () {
    const SEC_STORAGE_KEY = 'wahid_v6_security_cfg';
    const SESSION_UNLOCK_KEY = 'wahid_v6_unlocked';

    const BRAND_PHOTO_HTML = `<img src="logo.png?v=8.0" alt="WahidProDG Official" class="wahid-brand-photo-emblem" style="width:100%;height:100%;object-fit:cover;border-radius:16px;border:2px solid #ef4444;box-shadow:0 0 20px rgba(239,68,68,0.45);">`;
    const MASKED_MAN_SVG = BRAND_PHOTO_HTML;

    window.WAHID_MASKED_MAN_SVG = BRAND_PHOTO_HTML;
    window.WAHID_BRAND_LOGO_URL = 'logo.png?v=8.0';

    function tr(key, fallback) {
        if (window.WorldI18n && typeof window.WorldI18n.t === 'function') {
            const val = window.WorldI18n.t(key);
            if (val && val !== key) return val;
        }
        return fallback || key;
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

    async function safeParseJson(resp) {
        const ct = String((resp && resp.headers && resp.headers.get('content-type')) || '').toLowerCase();
        if (!resp || !ct.includes('application/json')) {
            throw new Error('Cloud server offline or unreachable — check internet connection and retry.');
        }
        return await resp.json();
    }

    // Salted SHA-256 hash using Web Crypto (with pure-JS fallback for non-HTTPS file://)
    async function hashCredential(secret, salt) {
        const text = `${salt}::WAHID_PRO_DG_V6::${secret}`;
        if (window.crypto && window.crypto.subtle) {
            const data = new TextEncoder().encode(text);
            const buf = await window.crypto.subtle.digest('SHA-256', data);
            return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
        }
        // Fallback deterministic FNV/SHA-like mixer
        let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
        for (let i = 0; i < text.length; i++) {
            const ch = text.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
    }

    function randomSalt() {
        const arr = new Uint8Array(12);
        if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(arr);
        else for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
        return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    function loadConfig() {
        try {
            const raw = localStorage.getItem(SEC_STORAGE_KEY);
            if (raw) return JSON.parse(raw);
        } catch (_) {}
        return { enabled: false, email: '', salt: '', hash: '', updatedAt: '' };
    }

    function saveConfig(cfg) {
        try { localStorage.setItem(SEC_STORAGE_KEY, JSON.stringify(cfg)); } catch (_) {}
    }

    function isUnlockedThisSession() {
        return sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1';
    }

    function showLockOverlay(force = false) {
        const cfg = loadConfig();
        if (!force && (!cfg.enabled || !cfg.hash || isUnlockedThisSession())) return;

        let overlay = document.getElementById('wahidAppLockOverlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'wahidAppLockOverlay';
            overlay.className = 'wahid-lock-overlay no-print';
            document.body.appendChild(overlay);
        }

        const maskedEmail = cfg.email
            ? cfg.email.replace(/(^.).*(@.*$)/, '$1***$2')
            : '';

        overlay.innerHTML = `
            <div class="wahid-lock-card">
                <div class="wahid-lock-emblem">${BRAND_PHOTO_HTML}</div>
                <div class="wahid-lock-brand" dir="ltr">WAHID PRO DG <span>v8.0 SECURITY</span></div>
                <h3 data-lang="sec_lock_title">${tr('sec_lock_title', '🔒 التطبيق محمي برقم سري')}</h3>
                <p class="wahid-lock-sub">${tr('sec_lock_prompt', 'أدخل الرقم السري أو كلمة المرور للوصول إلى منظومة الفحص')}</p>

                <div id="lockUnlockForm">
                    <input type="password" id="lockPinInput" class="pro-input wahid-lock-input"
                           placeholder="••••••" autocomplete="off"
                           onkeypress="if(event.key==='Enter') WahidSecurityLock.verifyUnlock()">
                    <div id="lockErrorMsg" class="wahid-lock-error" style="display:none;"></div>
                    <button type="button" class="btn btn-primary" style="width:100%; margin-top:10px;" onclick="WahidSecurityLock.verifyUnlock()">
                        🔓 ${tr('sec_unlock_btn', 'فتح التطبيق')}
                    </button>
                    <button type="button" class="btn btn-glass btn-sm" style="width:100%; margin-top:8px;" onclick="WahidSecurityLock.openForgotFlow()">
                        📧 ${tr('sec_forgot_btn', 'نسيت الرقم السري؟ إرسال رمز للإيميل')}
                    </button>
                </div>

                <div id="lockForgotForm" style="display:none; text-align:start; margin-top:10px;">
                    <div class="wahid-lock-hint">
                        📧 ${tr('sec_recovery_email', 'الإيميل المرتبط')}: <strong dir="ltr">${maskedEmail || 'Not set'}</strong>
                    </div>
                    <button type="button" class="btn btn-info btn-sm" style="width:100%; margin-top:8px;" onclick="WahidSecurityLock.sendRecoveryOtp()">
                        📨 ${tr('sec_send_otp_btn', 'إرسال رمز التحقق للإيميل الآن')}
                    </button>
                    <div id="lockOtpInfo" class="wahid-lock-hint" style="display:none; margin-top:8px; color:#7dd3fc;"></div>
                    <input type="text" id="lockOtpCodeInput" class="pro-input" dir="ltr" style="margin-top:10px;"
                           placeholder="6-Digit Email OTP or Owner Master Code">
                    <input type="password" id="lockNewPinInput" class="pro-input" style="margin-top:8px;"
                           placeholder="${tr('sec_new_pin_ph', 'الرقم السري الجديد (4–8 خانات) أو اتركه فارغاً لإلغاء القفل')}">
                    <div id="lockOtpError" class="wahid-lock-error" style="display:none;"></div>
                    <div style="display:flex; gap:8px; margin-top:10px;">
                        <button type="button" class="btn btn-success btn-sm" style="flex:1;" onclick="WahidSecurityLock.verifyRecoveryOtp()">
                            ✅ ${tr('sec_verify_reset_btn', 'تحقق وفتح التطبيق')}
                        </button>
                        <button type="button" class="btn btn-glass btn-sm" onclick="WahidSecurityLock.closeForgotFlow()">
                            ← ${tr('cancel_btn', 'رجوع')}
                        </button>
                    </div>
                </div>
            </div>
        `;
        overlay.style.display = 'flex';
        setTimeout(() => document.getElementById('lockPinInput')?.focus(), 80);
    }

    async function verifyUnlock() {
        const input = document.getElementById('lockPinInput');
        const err = document.getElementById('lockErrorMsg');
        const val = String(input?.value || '').trim();
        const cfg = loadConfig();
        if (!val) {
            if (err) { err.textContent = tr('sec_enter_pin_err', 'يرجى إدخال الرقم السري'); err.style.display = 'block'; }
            return;
        }
        const computed = await hashCredential(val, cfg.salt);
        if (computed === cfg.hash) {
            sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
            const overlay = document.getElementById('wahidAppLockOverlay');
            if (overlay) overlay.style.display = 'none';
            if (typeof showToast === 'function') showToast('🔓 ' + tr('sec_unlocked_ok', 'تم فتح التطبيق بنجاح'), 'success');
        } else {
            if (err) {
                err.textContent = '❌ ' + tr('sec_wrong_pin', 'الرقم السري غير صحيح — حاول مجدداً أو استخدم الاستعادة عبر الإيميل');
                err.style.display = 'block';
            }
            if (input) { input.value = ''; input.focus(); }
        }
    }

    function openForgotFlow() {
        const a = document.getElementById('lockUnlockForm');
        const b = document.getElementById('lockForgotForm');
        if (a) a.style.display = 'none';
        if (b) b.style.display = 'block';
    }

    function closeForgotFlow() {
        const a = document.getElementById('lockUnlockForm');
        const b = document.getElementById('lockForgotForm');
        if (a) a.style.display = 'block';
        if (b) b.style.display = 'none';
    }

    async function sendRecoveryOtp() {
        const cfg = loadConfig();
        const info = document.getElementById('lockOtpInfo');
        const err = document.getElementById('lockOtpError');
        if (err) err.style.display = 'none';
        if (!cfg.email) {
            if (err) { err.textContent = 'No recovery email linked — enter your Owner Master Recovery Code.'; err.style.display = 'block'; }
            return;
        }
        try {
            const resp = await fetch(`${getApiBase()}/api/security/send-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: cfg.email, deviceId: window.WahidOwnerControl?.getDeviceId?.() || '' })
            });
            const data = await safeParseJson(resp);
            if (!data.ok) throw new Error(data.error || 'OTP error');
            if (info) {
                info.textContent = data.delivery === 'smtp'
                    ? `✅ ${tr('sec_otp_sent', 'تم إرسال رمز التحقق إلى بريدك الإلكتروني بنجاح (صالح لمدة 10 دقائق).')}`
                    : `ℹ️ ${data.message}`;
                info.style.display = 'block';
            }
        } catch (e) {
            if (err) { err.textContent = '❌ ' + e.message; err.style.display = 'block'; }
        }
    }

    async function verifyRecoveryOtp() {
        const cfg = loadConfig();
        const code = String(document.getElementById('lockOtpCodeInput')?.value || '').trim();
        const newPin = String(document.getElementById('lockNewPinInput')?.value || '').trim();
        const err = document.getElementById('lockOtpError');
        if (err) err.style.display = 'none';
        if (!code) {
            if (err) { err.textContent = '❌ Enter verification code or Owner Master Code'; err.style.display = 'block'; }
            return;
        }
        try {
            const resp = await fetch(`${getApiBase()}/api/security/verify-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: cfg.email, code })
            });
            const data = await safeParseJson(resp);
            if (!data.ok) throw new Error(data.error || 'Verification failed');

            if (newPin.length >= 4) {
                const salt = randomSalt();
                const hash = await hashCredential(newPin, salt);
                saveConfig({ ...cfg, enabled: true, salt, hash, updatedAt: new Date().toISOString() });
            } else {
                saveConfig({ ...cfg, enabled: false, updatedAt: new Date().toISOString() });
            }
            sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
            const overlay = document.getElementById('wahidAppLockOverlay');
            if (overlay) overlay.style.display = 'none';
            renderAllMounts();
            if (typeof showToast === 'function') showToast('✅ ' + tr('sec_reset_done', 'تم التحقق وإعادة ضبط الحماية بنجاح'), 'success');
        } catch (e) {
            if (err) { err.textContent = '❌ ' + e.message; err.style.display = 'block'; }
        }
    }

    async function saveLockSettings(prefix = 'sec') {
        const emailEl = document.getElementById(`${prefix}EmailInput`);
        const pinEl = document.getElementById(`${prefix}PinInput`);
        const confirmEl = document.getElementById(`${prefix}PinConfirmInput`);
        const toggleEl = document.getElementById(`${prefix}EnableToggle`);

        const cfg = loadConfig();
        const email = String(emailEl?.value || cfg.email || '').trim();
        const pin = String(pinEl?.value || '').trim();
        const confirmPin = String(confirmEl?.value || '').trim();
        const wantEnabled = toggleEl ? !!toggleEl.checked : true;

        if (wantEnabled && !email) {
            if (typeof showToast === 'function') showToast('⚠️ ' + tr('sec_email_req', 'يرجى إدخال بريد إلكتروني للاستعادة أولاً'), 'warning');
            return;
        }
        if (pin) {
            if (pin.length < 4) {
                if (typeof showToast === 'function') showToast('⚠️ ' + tr('sec_pin_min', 'يجب أن يكون الرقم السري 4 خانات على الأقل'), 'warning');
                return;
            }
            if (pin !== confirmPin) {
                if (typeof showToast === 'function') showToast('⚠️ ' + tr('sec_pin_mismatch', 'تأكيد الرقم السري غير متطابق'), 'warning');
                return;
            }
            const salt = randomSalt();
            const hash = await hashCredential(pin, salt);
            saveConfig({ enabled: wantEnabled, email, salt, hash, updatedAt: new Date().toISOString() });
            sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
        } else {
            if (wantEnabled && !cfg.hash) {
                if (typeof showToast === 'function') showToast('⚠️ ' + tr('sec_set_pin_first', 'أدخل رقماً سرياً (4–8 خانات) لتفعيل القفل'), 'warning');
                if (toggleEl) toggleEl.checked = false;
                return;
            }
            saveConfig({ ...cfg, enabled: wantEnabled, email, updatedAt: new Date().toISOString() });
        }

        renderAllMounts();
        if (typeof showToast === 'function') {
            showToast(wantEnabled ? '🔒 ' + tr('sec_saved_on', 'تم تفعيل قفل التطبيق برقم سري بنجاح') : '🔓 ' + tr('sec_saved_off', 'تم إلغاء قفل التطبيق'), 'success');
        }
    }

    function toggleLockSwitch(checked) {
        const cfg = loadConfig();
        if (checked && !cfg.hash) {
            if (typeof showToast === 'function') showToast('ℹ️ ' + tr('sec_set_pin_first', 'أدخل الإيميل والرقم السري واضغط حفظ لتفعيل القفل'), 'info');
            return;
        }
        saveConfig({ ...cfg, enabled: !!checked, updatedAt: new Date().toISOString() });
        renderAllMounts();
        if (typeof showToast === 'function') {
            showToast(checked ? '🔒 ' + tr('sec_saved_on', 'تم تفعيل القفل') : '🔓 ' + tr('sec_saved_off', 'تم تعطيل القفل'), 'success');
        }
    }

    function lockNow() {
        const cfg = loadConfig();
        if (!cfg.hash) {
            if (typeof showToast === 'function') showToast('⚠️ ' + tr('sec_set_pin_first', 'احفظ رقماً سرياً أولاً'), 'warning');
            return;
        }
        saveConfig({ ...cfg, enabled: true });
        sessionStorage.removeItem(SESSION_UNLOCK_KEY);
        showLockOverlay(true);
    }

    function renderMount(containerId, prefix = 'sec') {
        const el = document.getElementById(containerId);
        if (!el) return;
        const cfg = loadConfig();
        el.innerHTML = `
            <div class="sec-panel-grid">
                <div class="setting-row" style="border-bottom:1px solid rgba(148,163,184,0.14); padding-bottom:12px;">
                    <div>
                        <strong style="color:#f8fafc;">🔒 ${tr('sec_toggle_lbl', 'تفعيل / إلغاء قفل التطبيق برقم سري')}</strong>
                        <small style="display:block; color:var(--text-gray); margin-top:2px;">
                            ${cfg.enabled
                                ? '✅ ' + tr('sec_status_active', 'الحماية مفعّلة — يُطلب الرقم السري عند فتح التطبيق')
                                : '⭕ ' + tr('sec_status_off', 'القفل معطّل حالياً — يمكنك تفعيله في أي وقت')}
                        </small>
                    </div>
                    <label class="switch">
                        <input type="checkbox" id="${prefix}EnableToggle" ${cfg.enabled ? 'checked' : ''} onchange="WahidSecurityLock.toggleLockSwitch(this.checked)">
                        <span class="slider"></span>
                    </label>
                </div>

                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:10px; margin-top:12px;">
                    <div>
                        <label class="conn-label">📧 ${tr('sec_recovery_email', 'البريد الإلكتروني للاستعادة')}</label>
                        <input type="email" id="${prefix}EmailInput" class="pro-input" dir="ltr" value="${(cfg.email || '').replace(/"/g, '&quot;')}" placeholder="owner@example.com">
                    </div>
                    <div>
                        <label class="conn-label">🔑 ${tr('sec_pin_lbl', 'PIN / Password (4–8+)')}</label>
                        <input type="password" id="${prefix}PinInput" class="pro-input" placeholder="${cfg.hash ? '••••••••' : '123456'}">
                    </div>
                    <div>
                        <label class="conn-label">✅ ${tr('sec_pin_confirm_lbl', 'تأكيد الرقم السري')}</label>
                        <input type="password" id="${prefix}PinConfirmInput" class="pro-input" placeholder="••••••">
                    </div>
                </div>

                <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;">
                    <button type="button" class="btn btn-primary btn-sm" onclick="WahidSecurityLock.saveLockSettings('${prefix}')">
                        💾 ${tr('sec_save_btn', 'حفظ إعدادات الحماية')}
                    </button>
                    <button type="button" class="btn btn-warning btn-sm" onclick="WahidSecurityLock.lockNow()">
                        🔒 ${tr('sec_lock_now_btn', 'قفل الشاشة الآن للاختبار')}
                    </button>
                </div>
                <small style="display:block; color:#94a3b8; margin-top:8px;">
                    🛡️ ${tr('sec_hash_note', 'يتم تشفير الرقم السري محلياً بخوارزمية SHA-256 مملّحة مع دعم الاستعادة عبر OTP على خادم Railway.')}
                </small>
            </div>
        `;
    }

    function renderAllMounts() {
        renderMount('securityLockMount', 'secPage');
        renderMount('settingsSecurityLockMount', 'secSet');
    }

    // Boot lock check immediately when DOM is ready
    function init() {
        renderAllMounts();
        const cfg = loadConfig();
        if (cfg.enabled && cfg.hash && !isUnlockedThisSession()) {
            showLockOverlay(true);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        setTimeout(init, 10);
    }

    window.WahidSecurityLock = {
        MASKED_MAN_SVG,
        init,
        renderAllMounts,
        saveLockSettings,
        toggleLockSwitch,
        lockNow,
        showLockOverlay,
        verifyUnlock,
        openForgotFlow,
        closeForgotFlow,
        sendRecoveryOtp,
        verifyRecoveryOtp,
        getConfig: loadConfig
    };
})();
