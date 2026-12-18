/**
 * ==========================================================================
 * WahidProDG v8.0 Global Enterprise | Unified Security, Cloud API Base & SaaS Control
 * - Global Capacitor/Mobile Cloud API Helper: window.WAHID_API_BASE & window.wahidSafeJsonFetch
 * - Bridges WahidSecurityLock (Email xxabman@gmail.com + PIN 202600 + WAHID-2026-PRO)
 *   & WahidOwnerControl (Live WebSocket Monitor, Kill & Block, Broadcast)
 * - SaaS License Plans (Free / Driver Pro / Workshop Enterprise) + Reseller Batch Generator
 * - Multi-Technician Role Permissions (Owner Admin vs. Workshop Technician)
 * ==========================================================================
 */

(function () {
    const CLOUD_ORIGIN = 'https://wahidprodg-production.up.railway.app';
    const ROLE_KEY = 'wahid_active_role_v8';
    const PLAN_KEY = 'wahid_active_plan_v8';

    function resolveApiBase() {
        try {
            const proto = window.location ? window.location.protocol : '';
            const host = window.location ? window.location.hostname : '';
            const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
            if (isNative || proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:' || !proto.startsWith('http') || host === 'localhost' || host === '127.0.0.1' || !host) {
                return (localStorage.getItem('wahid_cloud_origin') || CLOUD_ORIGIN).replace(/\/+$/, '');
            }
        } catch (_) {}
        return '';
    }

    // Global Capacitor-Safe Cloud API Base & JSON Fetch Helper
    window.WAHID_API_BASE = resolveApiBase();
    window.getWahidApiBase = resolveApiBase;

    async function wahidSafeJsonFetch(pathOrUrl, options = {}) {
        const url = /^https?:\/\//i.test(pathOrUrl)
            ? pathOrUrl
            : `${resolveApiBase()}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
        try {
            const resp = await fetch(url, options);
            const ct = String(resp.headers.get('content-type') || '').toLowerCase();
            if (!ct.includes('application/json')) {
                return { ok: false, status: resp.status, offline: !resp.ok, error: 'Non-JSON server response (offline or proxy HTML).' };
            }
            const data = await resp.json();
            return data;
        } catch (err) {
            return { ok: false, offline: true, error: err && err.message ? err.message : 'Network error' };
        }
    }
    window.wahidSafeJsonFetch = wahidSafeJsonFetch;

    function getActiveRole() {
        return localStorage.getItem(ROLE_KEY) === 'technician' ? 'technician' : 'owner';
    }

    function setActiveRole(role) {
        const clean = role === 'technician' ? 'technician' : 'owner';
        localStorage.setItem(ROLE_KEY, clean);
        if (typeof window.showToast === 'function') {
            window.showToast(clean === 'owner' ? '👑 Owner Admin Role Active (Full Permissions)' : '🔧 Workshop Technician Role Active (Restricted Admin)', 'info');
        }
        return clean;
    }

    function canPerform(permission) {
        if (getActiveRole() === 'owner') return true;
        const blockedForTech = new Set(['kill_switch', 'issue_license', 'delete_history', 'change_pin', 'wipe_vault']);
        return !blockedForTech.has(permission);
    }

    function getActivePlan() {
        return localStorage.getItem(PLAN_KEY) || 'workshop_enterprise';
    }

    function setActivePlan(plan) {
        const valid = ['free', 'driver_pro', 'workshop_enterprise'].includes(plan) ? plan : 'workshop_enterprise';
        localStorage.setItem(PLAN_KEY, valid);
        return valid;
    }

    async function issueSaaSKey({ holderName, plan = 'workshop_enterprise', days = 365, role = 'owner' }) {
        const tok = localStorage.getItem('wahid_owner_token_v6') || '';
        return await wahidSafeJsonFetch('/api/control/licenses/issue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
            body: JSON.stringify({ holderName, plan, days, role, mode: 'full' })
        });
    }

    async function issueResellerBatch({ reseller = 'Partner Shop', plan = 'driver_pro', count = 5, days = 365 }) {
        const tok = localStorage.getItem('wahid_owner_token_v6') || '';
        return await wahidSafeJsonFetch('/api/control/licenses/batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
            body: JSON.stringify({ reseller, plan, count, days })
        });
    }

    async function logObdSecurityAudit(eventType, detail, severity = 'warning') {
        const v = window.lastVehicleInfo || {};
        return await wahidSafeJsonFetch('/api/security/audit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                deviceId: localStorage.getItem('wahid_device_id_v6') || 'web-client',
                eventType,
                vehicle: `${v.brand || ''} ${v.model || ''}`.trim() || '--',
                severity,
                detail
            })
        });
    }

    window.WahidSecurityControl = {
        MASTER_EMAIL: 'xxabman@gmail.com',
        API_BASE: window.WAHID_API_BASE,
        getApiBase: resolveApiBase,
        safeJsonFetch: wahidSafeJsonFetch,
        getActiveRole,
        setActiveRole,
        canPerform,
        getActivePlan,
        setActivePlan,
        issueSaaSKey,
        issueResellerBatch,
        logObdSecurityAudit
    };
    console.log('✅ WahidSecurityControl v8.0 Global Enterprise Ready | API Base:', window.WAHID_API_BASE || '(same-origin)');
})();
