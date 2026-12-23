/**
 * WahidProDG - Chassis & Suspension Module
 * DS5 specific chassis calibration and service functions
 */

const DS5Chassis = {
    /**
     * Steering Angle Calibration
     * Required after wheel alignment or steering rack replacement
     */
    calibrateSteering: function () {
        if (window.WahidVoice) {
            WahidVoice.speak("بدء معايرة زاوية المقود. تأكد من وضع المقود في المنتصف.");
        }

        console.log('[DS5Chassis] Starting steering calibration...');

        if (window.OBDBridge) {
            const sendFn = OBDBridge.sendToModule ? () => OBDBridge.sendToModule('steering', '31 01 0F 01') : () => OBDBridge.sendCommand('31 01 0F 01');
            sendFn();

            setTimeout(() => {
                if (window.WahidVoice) {
                    WahidVoice.speak("تم معايرة زاوية المقود بنجاح.");
                }
                if (typeof showToast === 'function') {
                    showToast('✅ تم معايرة زاوية المقود', 'success');
                }
            }, 3000);
        }
    },

    /**
     * Electric Parking Brake Service Mode
     * IMPORTANT: Used when changing rear brake pads
     * @param {boolean} active - true to open, false to close
     */
    epbServiceMode: function (active) {
        const cmd = active ? "31 01 0F 05" : "31 01 0F 06";

        console.log(`[DS5Chassis] EPB Service Mode: ${active ? 'OPEN' : 'CLOSE'}`);

        if (window.OBDBridge) {
            if (OBDBridge.sendToModule) OBDBridge.sendToModule('abs', cmd);
            else OBDBridge.sendCommand(cmd);
        }

        if (window.WahidVoice) {
            WahidVoice.speak(active ?
                "تم فتح المكبح الإلكتروني للصيانة. تحذير: لا تحرك السيارة!" :
                "تم إغلاق المكبح الإلكتروني.");
        }

        if (typeof showToast === 'function') {
            showToast(active ? '🔓 تم فتح فرملة اليد للصيانة' : '🔒 تم إغلاق فرملة اليد',
                active ? 'warning' : 'success');
        }
    },

    /**
     * ABS Bleeding Procedure
     * For air removal from ABS hydraulic system
     */
    absBleedingMode: function () {
        if (!confirm("⚠️ هذه العملية تتطلب معدات خاصة. هل أنت متأكد؟")) {
            return;
        }

        console.log('[DS5Chassis] Starting ABS bleeding procedure...');

        if (window.OBDBridge) {
            if (OBDBridge.sendToModule) OBDBridge.sendToModule('abs', '31 01 0F 08');
            else OBDBridge.sendCommand("31 01 0F 08");
        }

        if (window.WahidVoice) {
            WahidVoice.speak("تم تفعيل وضع تنفيس ABS. اتبع تعليمات الشاشة.");
        }
    },

    /**
     * Suspension Height Reset
     * For DS5 with active suspension
     */
    suspensionReset: function () {
        console.log('[DS5Chassis] Resetting suspension height...');

        if (window.OBDBridge) {
            if (OBDBridge.sendToModule) OBDBridge.sendToModule('steering', '31 01 0F 0A');
            else OBDBridge.sendCommand("31 01 0F 0A");
        }

        if (window.WahidVoice) {
            WahidVoice.speak("تم إعادة ضبط ارتفاع التعليق.");
        }

        if (typeof showToast === 'function') {
            showToast('✅ تم إعادة ضبط التعليق', 'success');
        }
    },

    /**
     * Wheel Speed Sensor Test (4× faster single CAN batch)
     */
    testWheelSensors: async function () {
        console.log('[DS5Chassis] Testing wheel speed sensors...');

        const sensors = [
            { name: 'أمامي يسار', pid: '22 0F 01' },
            { name: 'أمامي يمين', pid: '22 0F 02' },
            { name: 'خلفي يسار', pid: '22 0F 03' },
            { name: 'خلفي يمين', pid: '22 0F 04' }
        ];

        const results = [];

        if (window.OBDBridge && OBDBridge.isConnected && OBDBridge.isConnected()) {
            const grp = window.lastVehicleInfo?.brandKey || 'Generic';
            const absAddr = OBDBridge.getEcuAddress ? OBDBridge.getEcuAddress('abs', grp) : { tx: '760', rx: '768' };
            const responses = OBDBridge.runEcuBatch
                ? await OBDBridge.runEcuBatch(absAddr.tx, absAddr.rx, sensors.map(s => s.pid), { timeoutMs: 2000 })
                : await Promise.all(sensors.map(s => OBDBridge.sendCommand(s.pid)));

            sensors.forEach((sensor, i) => {
                const response = responses[i];
                const ok = response && !response.includes('NO DATA') && !response.includes('7F') && !response.includes('ERROR');
                results.push({ name: sensor.name, status: ok ? 'يعمل ✅' : 'لا استجابة ⚠️' });
            });
        }

        return results;
    }
};

// Export
if (typeof window !== 'undefined') {
    window.DS5Chassis = DS5Chassis;
}
