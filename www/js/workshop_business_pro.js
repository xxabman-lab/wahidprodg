/**
 * ==========================================================================
 * WahidProDG v8.0 Global Enterprise | Workshop Business Pro (Features 25–30)
 *   + Enterprise Pro Suite 5-Tab Hub (window.EnterpriseProHub)
 * 25. Workshop Invoice & Devis PDF Builder (Logo, DTCs, Parts/Labor, Tax, Signature)
 * 26. Service Queue & WhatsApp Client Notifier (Inspecting / Waiting Parts / Ready)
 * 27. SaaS License Keys & Subscription Manager (Free / Driver Pro / Enterprise + Reseller)
 * 28. Offline-First Sync Queue (IndexedDB queue + Auto-Flush to Railway when online)
 * 29. Offline OBD-II 16-Pinout & Standard Sensor Cheat-Sheet Library (SVG J1962)
 * 30. Multi-Technician Role Switcher (Owner Admin vs. Workshop Technician)
 * ==========================================================================
 */

(function () {
    const QUEUE_KEY = 'wahid_service_queue_v8';
    const OFFLINE_IDB_NAME = 'WahidOfflineSyncDB';
    const OFFLINE_STORE = 'syncQueue';

    function pick(ar, en, fr) { return window.WorldI18n && WorldI18n.pick ? WorldI18n.pick(ar, en, fr) : en; }
    function esc(s) { return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

    let serviceQueue = [];
    let offlinePendingCount = 0;
    let lastIssuedBatch = [];
    let invoiceItems = [
        { desc: 'Full OBD-II / UDS Multi-System Diagnostic Scan', qty: 1, unitPrice: 250 },
        { desc: 'Engine Oil 5W-30 Full Synth + Oil Filter Vidange', qty: 1, unitPrice: 650 }
    ];
    let activeEnterpriseTab = 'mech'; // 'mech' | 'vision' | 'perf' | 'vault' | 'business'

    function loadQueue() {
        try { serviceQueue = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); if (!Array.isArray(serviceQueue)) serviceQueue = []; } catch (_) { serviceQueue = []; }
        return serviceQueue;
    }
    function saveQueue() { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(serviceQueue.slice(0, 60))); } catch (_) {} }

    // ------------------------------------------------------------
    // 25. Workshop Invoice & Devis PDF Builder + Signature Canvas
    // ------------------------------------------------------------
    function addInvoiceLine() {
        const desc = String(document.getElementById('invLineDesc')?.value || '').trim();
        const price = parseFloat(document.getElementById('invLinePrice')?.value || '0') || 0;
        if (!desc) return;
        invoiceItems.push({ desc, qty: 1, unitPrice: price });
        rerender();
    }

    function removeInvoiceLine(idx) {
        invoiceItems.splice(idx, 1);
        rerender();
    }

    function initSignaturePad() {
        const cv = document.getElementById('clientSignCanvas');
        if (!cv || cv.dataset.wired) return;
        cv.dataset.wired = '1';
        const ctx = cv.getContext('2d');
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        let drawing = false;
        const pos = (e) => {
            const rect = cv.getBoundingClientRect();
            const pt = e.touches ? e.touches[0] : e;
            return { x: (pt.clientX - rect.left) * (cv.width / rect.width), y: (pt.clientY - rect.top) * (cv.height / rect.height) };
        };
        const start = (e) => { drawing = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
        const move = (e) => { if (!drawing) return; e.preventDefault(); const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); };
        const end = () => { drawing = false; };
        cv.addEventListener('mousedown', start); cv.addEventListener('mousemove', move); window.addEventListener('mouseup', end);
        cv.addEventListener('touchstart', start, { passive: false }); cv.addEventListener('touchmove', move, { passive: false }); window.addEventListener('touchend', end);
    }

    function clearSignaturePad() {
        const cv = document.getElementById('clientSignCanvas');
        if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
    }

    function printWorkshopInvoice() {
        const client = String(document.getElementById('invClientName')?.value || 'Client').trim();
        const currency = String(document.getElementById('invCurrencySel')?.value || 'MAD');
        const taxPct = parseFloat(document.getElementById('invTaxPct')?.value || '20') || 0;
        const v = window.lastVehicleInfo || {};
        const dtcs = (window.lastDetectedDTCs || []).map(d => d.code).join(', ') || '0 DTC (Clean)';
        const sub = invoiceItems.reduce((s, it) => s + (it.qty * it.unitPrice), 0);
        const tax = sub * (taxPct / 100);
        const total = sub + tax;
        const cv = document.getElementById('clientSignCanvas');
        const sigData = cv ? cv.toDataURL('image/png') : '';

        const w = window.open('', '_blank', 'width=820,height=920');
        if (!w) { if (typeof showToast === 'function') showToast('Allow popups to print Invoice PDF', 'warning'); return; }
        w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>WAHID PRO DG — Invoice / Devis</title><style>body{font-family:Segoe UI,Tahoma,sans-serif;padding:28px;color:#0f172a;}table{width:100%;border-collapse:collapse;margin:16px 0;}th,td{border:1px solid #cbd5e1;padding:8px 10px;text-align:left;}th{background:#f1f5f9;}</style></head><body>
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0284c7;padding-bottom:14px;">
                <div style="display:flex;align-items:center;gap:12px;"><img src="${location.origin}/logo.png?v=8.0" style="width:62px;height:62px;border-radius:12px;border:2px solid #ef4444;"><div><h2 style="margin:0;">WAHID PRO DG — WORKSHOP INVOICE / DEVIS</h2><small>Global Enterprise v8.0 • ${new Date().toLocaleDateString()}</small></div></div>
                <div style="text-align:right;"><strong>Invoice #WHD-${Date.now().toString(36).toUpperCase()}</strong><div>Client: ${esc(client)}</div></div>
            </div>
            <p><strong>Vehicle:</strong> ${esc(v.brand || '--')} ${esc(v.model || '')} (${esc(v.year || '--')}) • <strong>VIN:</strong> ${esc(v.vin || '--')} • <strong>DTCs:</strong> ${esc(dtcs)}</p>
            <table><thead><tr><th>#</th><th>Description</th><th>Qty</th><th>Amount (${esc(currency)})</th></tr></thead><tbody>
                ${invoiceItems.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.desc)}</td><td>${it.qty}</td><td>${(it.qty * it.unitPrice).toFixed(2)}</td></tr>`).join('')}
            </tbody></table>
            <div style="text-align:right;font-size:1.05rem;"><div>Subtotal: ${sub.toFixed(2)} ${esc(currency)}</div><div>Tax (${taxPct}%): ${tax.toFixed(2)} ${esc(currency)}</div><h3 style="margin:6px 0;color:#0284c7;">TOTAL: ${total.toFixed(2)} ${esc(currency)}</h3></div>
            <div style="margin-top:24px;display:flex;justify-content:space-between;align-items:flex-end;"><div><strong>Client Signature:</strong><br>${sigData ? `<img src="${sigData}" style="height:64px;border-bottom:1px solid #64748b;">` : '_____________________'}</div><div><strong>WAHID PRO DG Official Stamp</strong></div></div>
            <script>setTimeout(()=>window.print(),300);<\/script></body></html>`);
        w.document.close();
    }

    // ------------------------------------------------------------
    // 26. Service Queue & WhatsApp Client Notifier
    // ------------------------------------------------------------
    function addQueueJob() {
        loadQueue();
        const client = String(document.getElementById('qClientInput')?.value || '').trim();
        const phone = String(document.getElementById('qPhoneInput')?.value || '').trim();
        const car = String(document.getElementById('qCarInput')?.value || `${window.lastVehicleInfo?.brand || 'Car'} ${window.lastVehicleInfo?.model || ''}`).trim();
        if (!client) return;
        serviceQueue.unshift({ id: 'JOB-' + Date.now().toString(36).toUpperCase(), client, phone, car, status: 'inspecting', updated: new Date().toLocaleTimeString() });
        saveQueue();
        rerender();
    }

    function setQueueStatus(id, status) {
        loadQueue();
        const j = serviceQueue.find(x => x.id === id);
        if (!j) return;
        j.status = status; j.updated = new Date().toLocaleTimeString();
        saveQueue();
        rerender();
    }

    function notifyQueueWhatsApp(id) {
        loadQueue();
        const j = serviceQueue.find(x => x.id === id);
        if (!j) return;
        const digits = String(j.phone || '').replace(/[^0-9]/g, '');
        const stMap = {
            inspecting: pick('قيد الفحص والتشخيص حالياً 🔍', 'Currently under diagnostic inspection 🔍', 'En cours de diagnostic 🔍'),
            waiting_parts: pick('بانتظار وصول قطع الغيار 📦', 'Waiting for replacement parts 📦', 'En attente de pièces 📦'),
            ready: pick('جاهزة للاستلام الآن ✅', 'READY FOR PICKUP NOW ✅', 'PRÊT POUR RETRAIT ✅')
        };
        const msg = `WAHID PRO DG — ${j.client}\n🚗 ${j.car}\n📌 Status: ${stMap[j.status] || j.status}`;
        window.open(`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    }

    // ------------------------------------------------------------
    // 27. SaaS License Keys & Reseller Batch Generator
    // ------------------------------------------------------------
    async function generateSaaSBatch() {
        if (window.WahidSecurityControl && !WahidSecurityControl.canPerform('issue_license')) {
            if (typeof showToast === 'function') showToast('🔒 Owner Admin Role required to generate SaaS keys!', 'warning');
            return;
        }
        const reseller = String(document.getElementById('saasResellerInput')?.value || 'Partner Shop').trim();
        const plan = String(document.getElementById('saasPlanSelect')?.value || 'workshop_enterprise');
        const count = parseInt(document.getElementById('saasCountInput')?.value || '3', 10) || 3;
        const days = parseInt(document.getElementById('saasDaysInput')?.value || '365', 10) || 365;

        const res = window.WahidSecurityControl
            ? await WahidSecurityControl.issueResellerBatch({ reseller, plan, count, days })
            : { ok: false };
        if (res && res.ok && Array.isArray(res.licenses)) {
            lastIssuedBatch = res.licenses;
            if (typeof showToast === 'function') showToast(`✅ Issued ${res.licenses.length} ${plan} SaaS Keys!`, 'success');
        } else {
            // Generate preview keys offline if owner not signed in yet
            lastIssuedBatch = Array.from({ length: Math.min(5, count) }, (_, i) => ({
                key: `WHD-${plan === 'driver_pro' ? 'DRV' : (plan === 'free' ? 'FREE' : 'ENT')}-${Math.random().toString(16).slice(2, 6).toUpperCase()}-${Math.random().toString(16).slice(2, 6).toUpperCase()}`,
                plan,
                holderName: `${reseller} #${i + 1}`,
                note: 'Sign in as Owner on Security Page to bind on Railway'
            }));
            if (typeof showToast === 'function') showToast('ℹ️ Sign in as Owner in Security Page to register keys on Railway cloud', 'info');
        }
        rerender();
    }

    // ------------------------------------------------------------
    // 28. Offline-First Sync Queue (IndexedDB + Auto-Flush to Railway)
    // ------------------------------------------------------------
    function openSyncIdb() {
        return new Promise((resolve, reject) => {
            if (!window.indexedDB) return reject(new Error('No IndexedDB'));
            const req = indexedDB.open(OFFLINE_IDB_NAME, 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(OFFLINE_STORE)) db.createObjectStore(OFFLINE_STORE, { keyPath: 'id' });
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    async function enqueueOfflineRecord(type = 'diagnostic_snapshot', payload = null) {
        const rec = {
            id: 'OFF-' + Date.now().toString(36).toUpperCase(),
            type,
            ts: Date.now(),
            payload: payload || { vehicle: window.lastVehicleInfo || {}, dtcs: (window.lastDetectedDTCs || []).length }
        };
        try {
            const db = await openSyncIdb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(OFFLINE_STORE, 'readwrite');
                tx.objectStore(OFFLINE_STORE).put(rec);
                tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
            });
            await refreshOfflineCount();
            if (typeof showToast === 'function') showToast(`📦 Queued offline record (${rec.id}) in IndexedDB`, 'info');
        } catch (_) {}
    }

    async function refreshOfflineCount() {
        try {
            const db = await openSyncIdb();
            const items = await new Promise((resolve, reject) => {
                const tx = db.transaction(OFFLINE_STORE, 'readonly');
                const req = tx.objectStore(OFFLINE_STORE).getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => reject(req.error);
            });
            offlinePendingCount = items.length;
            rerender();
            return items;
        } catch (_) { return []; }
    }

    async function flushOfflineSyncQueue() {
        const items = await refreshOfflineCount();
        if (!items.length) {
            if (typeof showToast === 'function') showToast('✅ Offline Queue Empty — Everything Synced!', 'success');
            return;
        }
        const res = window.wahidSafeJsonFetch
            ? await window.wahidSafeJsonFetch('/api/enterprise/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) })
            : { ok: false };
        if (res && res.ok) {
            try {
                const db = await openSyncIdb();
                await new Promise((resolve) => {
                    const tx = db.transaction(OFFLINE_STORE, 'readwrite');
                    tx.objectStore(OFFLINE_STORE).clear();
                    tx.oncomplete = resolve;
                });
            } catch (_) {}
            offlinePendingCount = 0;
            rerender();
            if (typeof showToast === 'function') showToast(`☁️ Synced ${res.synced || items.length} offline records to Railway!`, 'success');
        } else {
            if (typeof showToast === 'function') showToast('📴 Still offline — queue remains safely stored in IndexedDB', 'warning');
        }
    }

    window.addEventListener('online', () => { flushOfflineSyncQueue().catch(() => {}); });

    // ------------------------------------------------------------
    // 29. Offline OBD-II 16-Pinout SVG + Sensor Cheat-Sheet
    // ------------------------------------------------------------
    function buildJ1962PinoutSvg() {
        const topPins = [1, 2, 3, 4, 5, 6, 7, 8];
        const botPins = [9, 10, 11, 12, 13, 14, 15, 16];
        const keyColors = { 4: '#64748b', 5: '#64748b', 6: '#38bdf8', 7: '#a855f7', 14: '#0ea5e9', 16: '#ef4444' };
        const pinRects = (arr, y) => arr.map((p, i) => `
            <rect x="${18 + i * 38}" y="${y}" width="30" height="24" rx="5" fill="${keyColors[p] || '#1e293b'}" stroke="#94a3b8" stroke-width="1"/>
            <text x="${33 + i * 38}" y="${y + 16}" fill="#fff" font-size="11" font-weight="700" text-anchor="middle" font-family="monospace">${p}</text>
        `).join('');
        return `<svg viewBox="0 0 340 94" style="width:100%; max-width:360px; background:#060c18; border-radius:10px; border:1px solid #334155;" xmlns="http://www.w3.org/2000/svg">
            <polygon points="8,10 332,10 318,84 22,84" fill="none" stroke="#38bdf8" stroke-width="2"/>
            ${pinRects(topPins, 18)}
            ${pinRects(botPins, 52)}
        </svg>`;
    }

    function renderBusinessHtml() {
        loadQueue();
        const role = window.WahidSecurityControl ? WahidSecurityControl.getActiveRole() : 'owner';
        return `
            <div class="dashboard-grid">
                <!-- 25. Workshop Invoice & Devis PDF Builder -->
                <div class="dash-card glass-card" style="grid-column:1 / -1;">
                    <div class="flex-between" style="margin-bottom:10px; flex-wrap:wrap; gap:8px;">
                        <h4 style="margin:0;">🧾 25. ${pick('منشئ فواتير وعروض أسعار الورشة PDF مع التوقيع (Invoice & Devis)', 'Workshop Invoice & Devis PDF Builder + Client Signature', 'Créateur Facture & Devis Atelier PDF + Signature')}</h4>
                        <button type="button" class="btn btn-success btn-sm" onclick="WorkshopBusinessPro.printWorkshopInvoice()">🖨️ ${pick('طباعة / تصدير الفاتورة PDF', 'Print / Export Invoice PDF', 'Imprimer Devis / Facture PDF')}</button>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:8px; margin-bottom:8px;">
                        <input type="text" id="invClientName" class="pro-input" placeholder="${pick('اسم العميل', 'Client Name', 'Nom Client')}">
                        <select id="invCurrencySel" class="pro-input" dir="ltr"><option value="MAD">MAD</option><option value="SAR">SAR</option><option value="EUR">EUR</option><option value="USD">USD</option></select>
                        <input type="number" id="invTaxPct" class="pro-input mono-text" dir="ltr" value="20" placeholder="Tax %">
                        <input type="text" id="invLineDesc" class="pro-input" placeholder="${pick('وصف القطعة / الخدمة', 'Part / Labor Item', 'Pièce / Main d’œuvre')}">
                        <div style="display:flex; gap:5px;">
                            <input type="number" id="invLinePrice" class="pro-input mono-text" dir="ltr" placeholder="Price">
                            <button type="button" class="btn btn-primary btn-xs" onclick="WorkshopBusinessPro.addInvoiceLine()">➕</button>
                        </div>
                    </div>
                    <table class="pdf-table" style="font-size:0.8rem; margin-bottom:8px;">
                        <thead><tr><th>Item</th><th>Amount</th><th></th></tr></thead>
                        <tbody>${invoiceItems.map((it, i) => `<tr><td>${esc(it.desc)}</td><td dir="ltr">${it.unitPrice.toFixed(2)}</td><td><button type="button" class="btn btn-danger btn-xs" onclick="WorkshopBusinessPro.removeInvoiceLine(${i})">✕</button></td></tr>`).join('')}</tbody>
                    </table>
                    <div class="flex-between" style="flex-wrap:wrap; gap:8px; align-items:center;">
                        <small style="color:#94a3b8;">✍️ ${pick('توقيع العميل (ارسم بالإصبع أو الماوس):', 'Client Signature Pad:', 'Signature Client :')}</small>
                        <button type="button" class="btn btn-glass btn-xs" onclick="WorkshopBusinessPro.clearSignaturePad()">🧹 Clear</button>
                    </div>
                    <canvas id="clientSignCanvas" width="460" height="72" style="width:100%; max-width:460px; margin-top:4px; border-radius:8px; border:1px dashed #38bdf8; background:#060c18; touch-action:none;"></canvas>
                </div>

                <!-- 26. Service Queue & WhatsApp Notifier -->
                <div class="dash-card glass-card">
                    <h4>📋 26. ${pick('طابور الورشة وإشعار العملاء بواتساب', 'Service Queue & WhatsApp Notifier', 'File d’Atelier & Notifications WhatsApp')}</h4>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin:8px 0;">
                        <input type="text" id="qClientInput" class="pro-input" placeholder="${pick('العميل', 'Client', 'Client')}">
                        <input type="tel" id="qPhoneInput" class="pro-input mono-text" dir="ltr" placeholder="+212...">
                        <input type="text" id="qCarInput" class="pro-input" placeholder="${pick('السيارة', 'Vehicle', 'Véhicule')}">
                        <button type="button" class="btn btn-primary btn-xs" onclick="WorkshopBusinessPro.addQueueJob()">➕ ${pick('إضافة للطابور', 'Add Job', 'Ajouter')}</button>
                    </div>
                    <div style="display:grid; gap:6px; max-height:160px; overflow-y:auto;">
                        ${serviceQueue.length
                            ? serviceQueue.slice(0, 6).map(j => `
                                <div class="pro-stat-box" style="text-align:start; padding:8px;">
                                    <div class="flex-between" style="gap:6px; flex-wrap:wrap;"><strong>${esc(j.client)} — ${esc(j.car)}</strong><button type="button" class="btn btn-success btn-xs" onclick="WorkshopBusinessPro.notifyQueueWhatsApp('${esc(j.id)}')">📲 WA</button></div>
                                    <div style="display:flex; gap:4px; margin-top:6px; flex-wrap:wrap;">
                                        <button type="button" class="preset-chip ${j.status === 'inspecting' ? 'active' : ''}" onclick="WorkshopBusinessPro.setQueueStatus('${esc(j.id)}','inspecting')">🔍 Inspecting</button>
                                        <button type="button" class="preset-chip ${j.status === 'waiting_parts' ? 'active' : ''}" onclick="WorkshopBusinessPro.setQueueStatus('${esc(j.id)}','waiting_parts')">📦 Parts</button>
                                        <button type="button" class="preset-chip ${j.status === 'ready' ? 'active' : ''}" onclick="WorkshopBusinessPro.setQueueStatus('${esc(j.id)}','ready')">✅ Ready</button>
                                    </div>
                                </div>`).join('')
                            : `<div class="empty-state" style="padding:10px;">${pick('لا توجد سيارات في الطابور حالياً', 'Queue is empty', 'File vide')}</div>`}
                    </div>
                </div>

                <!-- 27. SaaS License Keys & Reseller Batch Generator -->
                <div class="dash-card glass-card">
                    <h4>🔑 27. ${pick('مولد تراخيص SaaS والموزعين (Free / Pro / Enterprise)', 'SaaS License Keys & Reseller Generator', 'Licences SaaS & Générateur Revendeur')}</h4>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin:8px 0;">
                        <input type="text" id="saasResellerInput" class="pro-input" value="AutoShop Pro" placeholder="Holder / Reseller">
                        <select id="saasPlanSelect" class="pro-input" dir="ltr">
                            <option value="free">Free Tier</option>
                            <option value="driver_pro">Driver Pro</option>
                            <option value="workshop_enterprise" selected>Workshop Enterprise</option>
                        </select>
                        <input type="number" id="saasCountInput" class="pro-input mono-text" dir="ltr" value="3" min="1" max="25">
                        <input type="number" id="saasDaysInput" class="pro-input mono-text" dir="ltr" value="365" placeholder="Days">
                    </div>
                    <button type="button" class="btn btn-warning btn-sm" style="width:100%;" onclick="WorkshopBusinessPro.generateSaaSBatch()">⚡ ${pick('توليد مفاتيح SaaS الآن', 'Generate SaaS Keys', 'Générer Clés SaaS')}</button>
                    ${lastIssuedBatch.length ? `<div style="margin-top:8px; font-size:0.75rem;" dir="ltr">${lastIssuedBatch.map(l => `<div style="padding:4px 6px; background:#060c18; border-radius:6px; margin-bottom:4px;"><code>${esc(l.key)}</code> (${esc(l.plan)})</div>`).join('')}</div>` : ''}
                </div>

                <!-- 28. Offline-First Sync Queue (IndexedDB) + 30. Multi-Technician Role Switcher -->
                <div class="dash-card glass-card">
                    <h4>☁️ 28. ${pick('طابور المزامنة بدون إنترنت (IndexedDB Offline-First)', 'Offline-First Sync Queue (IndexedDB)', 'File de Synchronisation Hors-Ligne')}</h4>
                    <div class="flex-between" style="margin:8px 0; flex-wrap:wrap; gap:6px;">
                        <span class="sev-badge ${navigator.onLine ? 'sev-low' : 'sev-medium'}" dir="ltr">${navigator.onLine ? '🌐 ONLINE' : '📴 OFFLINE'} • Pending: ${offlinePendingCount}</span>
                        <div style="display:flex; gap:5px;">
                            <button type="button" class="btn btn-glass btn-xs" onclick="WorkshopBusinessPro.enqueueOfflineRecord()">📦 Queue Test</button>
                            <button type="button" class="btn btn-primary btn-xs" onclick="WorkshopBusinessPro.flushOfflineSyncQueue()">☁️ Sync Now</button>
                        </div>
                    </div>
                    <hr style="border-color:rgba(148,163,184,0.16); margin:12px 0;">
                    <h4>👥 30. ${pick('مبدّل صلاحيات الفنيين (المالك مقابل الفني)', 'Multi-Technician Role Switcher', 'Sélecteur de Rôle (Admin vs Technicien)')}</h4>
                    <div style="display:flex; gap:8px; margin-top:8px;">
                        <button type="button" class="btn btn-sm ${role === 'owner' ? 'btn-warning' : 'btn-glass'}" style="flex:1;" onclick="WahidSecurityControl.setActiveRole('owner'); EnterpriseProHub.render();">👑 Owner Admin</button>
                        <button type="button" class="btn btn-sm ${role === 'technician' ? 'btn-info' : 'btn-glass'}" style="flex:1;" onclick="WahidSecurityControl.setActiveRole('technician'); EnterpriseProHub.render();">🔧 Technician</button>
                    </div>
                </div>

                <!-- 29. Offline OBD-II 16-Pinout & Sensor Cheat-Sheet -->
                <div class="dash-card glass-card">
                    <h4>🔌 29. ${pick('مكتبة مخطط فيشة OBD-II (16 Pin) وقيم الحساسات أوفلاين', 'Offline OBD-II 16-Pinout & Sensor Cheat-Sheet', 'Brochage OBD-II 16 Broches & Valeurs Capteurs')}</h4>
                    <div style="text-align:center; margin:8px 0;">${buildJ1962PinoutSvg()}</div>
                    <div dir="ltr" style="font-size:0.76rem; color:#cbd5e1; display:grid; gap:3px;">
                        <div>• <strong>Pin 4 & 5:</strong> Chassis / Signal Ground (0 Ω to Bat-)</div>
                        <div>• <strong>Pin 6 (CAN-H):</strong> 2.5V–3.5V • <strong>Pin 14 (CAN-L):</strong> 1.5V–2.5V (<strong>60 Ω</strong> ignition OFF)</div>
                        <div>• <strong>Pin 7:</strong> ISO 9141 / KWP2000 K-Line • <strong>Pin 16:</strong> +12V Constant Battery</div>
                        <div>• <strong>MAF Idle:</strong> 2.0–4.5 g/s • <strong>Fuel Trim:</strong> ±10% • <strong>O2 Upstream:</strong> 0.1–0.9V</div>
                    </div>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // Enterprise Pro Suite 5-Tab Hub Coordinator (#enterprisePage)
    // =========================================================================
    function setTab(tab) {
        activeEnterpriseTab = tab;
        renderHub();
    }

    function renderHub() {
        const root = document.getElementById('enterpriseWorkspace');
        if (!root) return;
        const tabs = [
            { id: 'mech', icon: '🔧', label: pick('مختبر الميكانيك (1–7)', 'Mech Lab (1–7)', 'Labo Mécanique (1–7)') },
            { id: 'vision', icon: '🤖', label: pick('الرؤية والصوت والتكلفة (8–13)', 'AI Vision & Voice (8–13)', 'Vision IA & Voix (8–13)') },
            { id: 'perf', icon: '🏎️', label: pick('الأداء والداينو (14–19)', 'Performance & Dyno (14–19)', 'Perf & Banc (14–19)') },
            { id: 'vault', icon: '🔐', label: pick('خزنة الأمان والتكويد (20–24)', 'Security Vault (20–24)', 'Coffre Sécurité (20–24)') },
            { id: 'business', icon: '🏢', label: pick('إدارة الورشة والفواتير (25–30)', 'Workshop Business (25–30)', 'Gestion Atelier (25–30)') }
        ];
        let body = '';
        if (activeEnterpriseTab === 'mech' && window.MechLabPro) body = MechLabPro.renderHtml();
        else if (activeEnterpriseTab === 'vision' && window.AIVisionVoice) body = AIVisionVoice.renderHtml();
        else if (activeEnterpriseTab === 'perf' && window.DrivingPerformance) body = DrivingPerformance.renderHtml();
        else if (activeEnterpriseTab === 'vault' && window.SecurityVaultPro) body = SecurityVaultPro.renderHtml();
        else body = renderBusinessHtml();

        root.innerHTML = `
            <div class="pro-panel" style="margin-bottom:14px;">
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    ${tabs.map(t => `<button type="button" class="btn btn-sm ${activeEnterpriseTab === t.id ? 'btn-primary' : 'btn-glass'}" onclick="EnterpriseProHub.setTab('${t.id}')">${t.icon} ${esc(t.label)}</button>`).join('')}
                </div>
            </div>
            ${body}
        `;

        if (activeEnterpriseTab === 'mech' && window.MechLabPro) setTimeout(() => MechLabPro.drawCanvases(), 30);
        if (activeEnterpriseTab === 'perf' && window.DrivingPerformance) setTimeout(() => DrivingPerformance.drawCanvases(), 30);
        if (activeEnterpriseTab === 'business') setTimeout(() => initSignaturePad(), 30);
    }

    function rerender() { renderHub(); }

    loadQueue();
    refreshOfflineCount().catch(() => {});

    window.WorkshopBusinessPro = {
        renderBusinessHtml,
        addInvoiceLine,
        removeInvoiceLine,
        clearSignaturePad,
        printWorkshopInvoice,
        addQueueJob,
        setQueueStatus,
        notifyQueueWhatsApp,
        generateSaaSBatch,
        enqueueOfflineRecord,
        flushOfflineSyncQueue,
        refreshOfflineCount
    };

    window.EnterpriseProHub = {
        render: renderHub,
        setTab
    };
    console.log('✅ WorkshopBusinessPro & EnterpriseProHub v8.0 (Features 25–30) Ready');
})();
