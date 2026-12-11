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
            // Send calibration command
            OBDBridge.sendCommand("31 01 0F 01");

            // Wait for completion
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
            OBDBridge.sendCommand(cmd);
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
            OBDBridge.sendCommand("31 01 0F 08");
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
            OBDBridge.sendCommand("31 01 0F 0A");
        }

        if (window.WahidVoice) {
            WahidVoice.speak("تم إعادة ضبط ارتفاع التعليق.");
        }

        if (typeof showToast === 'function') {
            showToast('✅ تم إعادة ضبط التعليق', 'success');
        }
    },

    /**
     * Wheel Speed Sensor Test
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

        for (const sensor of sensors) {
            if (window.OBDBridge && OBDBridge.isConnected && OBDBridge.isConnected()) {
                const response = await OBDBridge.sendCommand(sensor.pid);
                const ok = response && !response.includes('NO DATA') && !response.includes('7F') && !response.includes('ERROR');
                results.push({ name: sensor.name, status: ok ? 'يعمل ✅' : 'لا استجابة ⚠️' });
            }
        }

        return results;
    }
};

// Export
if (typeof window !== 'undefined') {
    window.DS5Chassis = DS5Chassis;
}
