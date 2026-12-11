/**
 * WahidProDG 2026+ - I/M Readiness & Emissions Inspection Scanner
 * Supports Mode 01 PID 01 with both ATH1 (CAN/ISO headers) and ATH0,
 * Spark Ignition (Gasoline) & Compression Ignition (Diesel), and AR/EN localization.
 */

const ReadinessScanner = {
    milOn: false,
    storedDtcCount: 0,
    ignitionType: 'spark',

    monitors: {
        misfire: { name_ar: 'مراقبة الاشتعال (Misfire)', name_en: 'Misfire Monitor', status: 'unknown' },
        fuel: { name_ar: 'منظومة الوقود (Fuel System)', name_en: 'Fuel System', status: 'unknown' },
        components: { name_ar: 'المكونات الشاملة (Components)', name_en: 'Comprehensive Components', status: 'unknown' },
        catalyst: { name_ar: 'المحول الحفاز (Catalyst)', name_en: 'Catalyst Monitor', status: 'unknown' },
        heatedCatalyst: { name_ar: 'المحول الحفاز المسخّن', name_en: 'Heated Catalyst', status: 'unknown' },
        evap: { name_ar: 'نظام تبخير الوقود (EVAP)', name_en: 'Evaporative System (EVAP)', status: 'unknown' },
        secondaryAir: { name_ar: 'نظام الهواء الثانوي', name_en: 'Secondary Air System', status: 'unknown' },
        o2Sensor: { name_ar: 'حساس الأكسجين (O2 Sensor)', name_en: 'O2 Sensor Monitor', status: 'unknown' },
        o2SensorHeater: { name_ar: 'سخان حساس الأكسجين', name_en: 'O2 Sensor Heater', status: 'unknown' },
        egr: { name_ar: 'نظام تدوير العادم (EGR/VVT)', name_en: 'EGR / VVT System', status: 'unknown' },
        dpf: { name_ar: 'فلتر الجزيئات (DPF/PM)', name_en: 'NMHC / PM DPF Filter', status: 'unknown' },
        nox: { name_ar: 'معالجة أكاسيد النيتروجين (NOx/SCR)', name_en: 'NOx / SCR Aftertreatment', status: 'unknown' },
        boostPressure: { name_ar: 'ضغط التيربو (Boost Pressure)', name_en: 'Boost Pressure Monitor', status: 'unknown' }
    },

    statusIcons: {
        ready: '✅',
        incomplete: '⚠️',
        failed: '❌',
        not_supported: '➖',
        unknown: '❓'
    },

    scan: async function (lang = 'ar') {
        if (!window.OBDBridge || !window.OBDBridge.isConnected || !window.OBDBridge.isConnected()) {
            return this.getEmptyStatus(lang);
        }

        try {
            const response = await window.OBDBridge.sendCommand('0101', 5000);
            const parsed = this.parseReadiness(response, lang);
            if (parsed === null) {
                return this.getEmptyStatus(lang);
            }
            return parsed;
        } catch (error) {
            console.error('[ReadinessScanner] Scan error:', error);
            return this.getEmptyStatus(lang);
        }
    },

    getEmptyStatus: function (lang = 'ar') {
        for (const key in this.monitors) {
            this.monitors[key].status = 'unknown';
        }
        return [];
    },

    /**
     * Parse Mode 01 PID 01 response safely whether ATH1 (7E8 06 41 01 ...) or ATH0 (41 01 ...).
     */
    parseReadiness: function (response, lang = 'ar') {
        if (!response) return null;

        let payload = null;
        const parser = (typeof window !== 'undefined' && window.PIDParser) || (typeof PIDParser !== 'undefined' ? PIDParser : null);
        if (parser && parser.extractPayloadBytes) {
            payload = parser.extractPayloadBytes('0101', response);
        } else {
            const hex = String(response).toUpperCase().replace(/[^0-9A-F]/g, '');
            const idx = hex.indexOf('4101');
            if (idx !== -1) {
                payload = hex.slice(idx + 4).match(/.{2}/g);
            }
        }

        if (!payload || payload.length < 4) return null;

        for (const key in this.monitors) {
            this.monitors[key].status = 'not_supported';
        }

        const A = parseInt(payload[0], 16);
        const B = parseInt(payload[1], 16);
        const C = parseInt(payload[2], 16);
        const D = parseInt(payload[3], 16);
        if (isNaN(A) || isNaN(B) || isNaN(C) || isNaN(D)) return null;

        this.milOn = (A & 0x80) !== 0;
        this.storedDtcCount = A & 0x7F;
        this.ignitionType = (B & 0x08) ? 'compression' : 'spark';

        // Continuous monitors (bits 0..2 availability in B4..B6, completeness in B0..B2)
        this.monitors.misfire.status = (B & 0x10) ? ((B & 0x01) ? 'incomplete' : 'ready') : 'not_supported';
        this.monitors.fuel.status = (B & 0x20) ? ((B & 0x02) ? 'incomplete' : 'ready') : 'not_supported';
        this.monitors.components.status = (B & 0x40) ? ((B & 0x04) ? 'incomplete' : 'ready') : 'not_supported';

        if (this.ignitionType === 'spark') {
            this.monitors.catalyst.status = (C & 0x01) ? ((D & 0x01) ? 'incomplete' : 'ready') : 'not_supported';
            this.monitors.heatedCatalyst.status = (C & 0x02) ? ((D & 0x02) ? 'incomplete' : 'ready') : 'not_supported';
            this.monitors.evap.status = (C & 0x04) ? ((D & 0x04) ? 'incomplete' : 'ready') : 'not_supported';
            this.monitors.secondaryAir.status = (C & 0x08) ? ((D & 0x08) ? 'incomplete' : 'ready') : 'not_supported';
            this.monitors.o2Sensor.status = (C & 0x20) ? ((D & 0x20) ? 'incomplete' : 'ready') : 'not_supported';
            this.monitors.o2SensorHeater.status = (C & 0x40) ? ((D & 0x40) ? 'incomplete' : 'ready') : 'not_supported';
            this.monitors.egr.status = (C & 0x80) ? ((D & 0x80) ? 'incomplete' : 'ready') : 'not_supported';
        } else {
            this.monitors.dpf.status = (C & 0x40) || (C & 0x01) ? (((D & 0x40) || (D & 0x01)) ? 'incomplete' : 'ready') : 'not_supported';
            this.monitors.nox.status = (C & 0x02) ? ((D & 0x02) ? 'incomplete' : 'ready') : 'not_supported';
            this.monitors.boostPressure.status = (C & 0x08) ? ((D & 0x08) ? 'incomplete' : 'ready') : 'not_supported';
            this.monitors.egr.status = (C & 0x80) ? ((D & 0x80) ? 'incomplete' : 'ready') : 'not_supported';
        }

        return this.getStatus(lang);
    },

    getStatus: function (lang = 'ar') {
        const results = [];
        for (const key in this.monitors) {
            const monitor = this.monitors[key];
            if (monitor.status !== 'not_supported' && monitor.status !== 'unknown') {
                results.push({
                    key,
                    name: lang === 'en' ? monitor.name_en : monitor.name_ar,
                    status: monitor.status,
                    icon: this.statusIcons[monitor.status],
                    statusText: this.getStatusText(monitor.status, lang)
                });
            }
        }
        return results;
    },

    getStatusText: function (status, lang = 'ar') {
        const texts = {
            ready: { ar: 'جاهز', en: 'Ready' },
            incomplete: { ar: 'غير مكتمل', en: 'Incomplete' },
            failed: { ar: 'فشل', en: 'Failed' },
            not_supported: { ar: 'غير مدعوم', en: 'Not Supported' },
            unknown: { ar: 'غير معروف', en: 'Unknown' }
        };
        return texts[status]?.[lang === 'en' ? 'en' : 'ar'] || status;
    },

    isReadyForInspection: function (lang = 'ar') {
        let readyCount = 0;
        let incompleteCount = 0;
        let failedCount = 0;

        for (const key in this.monitors) {
            const st = this.monitors[key].status;
            if (st === 'ready') readyCount++;
            else if (st === 'incomplete') incompleteCount++;
            else if (st === 'failed') failedCount++;
        }

        const pass = !this.milOn && failedCount === 0 && incompleteCount === 0;
        let message;
        if (lang === 'en') {
            if (this.milOn) message = `❌ Check Engine (MIL) is ON (${this.storedDtcCount} DTCs) — Will NOT pass inspection`;
            else if (incompleteCount > 0) message = '⚠️ Some emission monitors are incomplete — Drive cycle required';
            else message = '✅ All emission monitors READY — Vehicle ready for inspection';
        } else {
            if (this.milOn) message = `❌ لمبة المكينة (MIL) مضاءة (${this.storedDtcCount} أعطال) — يجب الإصلاح قبل الفحص التقني`;
            else if (incompleteCount > 0) message = '⚠️ بعض المراقبات غير مكتملة بعد — تحتاج دورة قيادة قصيرة';
            else message = '✅ جميع أنظمة الانبعاثات جاهزة لاجتياز الفحص التقني بنجاح';
        }

        return {
            ready: pass,
            milOn: this.milOn,
            storedDtcCount: this.storedDtcCount,
            readyCount,
            incompleteCount,
            failedCount,
            message
        };
    }
};

if (typeof window !== 'undefined') {
    window.ReadinessScanner = ReadinessScanner;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ReadinessScanner;
}
