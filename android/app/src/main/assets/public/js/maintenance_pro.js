/**
 * WahidProDG - Maintenance Pro Module
 * DPF Regeneration, AdBlue, Oil Reset for DS5 Diesel
 */

const PSA_Maintenance = {
    /**
     * Forced DPF Regeneration
     * CAUTION: This raises exhaust temperatures significantly
     */
    startDPFRegen: function () {
        // Safety warnings
        if (!confirm("⚠️ تحذير مهم:\n\n" +
            "• يجب أن تكون السيارة في مكان مفتوح جيد التهوية\n" +
            "• لا تترك المحرك يعمل في مكان مغلق\n" +
            "• لا تطفئ المحرك أثناء العملية\n" +
            "• قد تستغرق العملية 20-30 دقيقة\n\n" +
            "هل تريد المتابعة؟")) {
            return false;
        }

        console.log('[PSA_Maintenance] Starting forced DPF regeneration...');

        if (!this.requireConnection()) return false;

        if (window.OBDBridge) {
            if (OBDBridge.sendToModule) OBDBridge.sendToModule('dpf', '31 01 0F 02');
            else OBDBridge.sendCommand("31 01 0F 02");
        }

        if (window.WahidVoice) {
            WahidVoice.speak("بدء عملية تنظيف فلتر الجزيئات. يرجى عدم إطفاء المحرك حتى اكتمال العملية.");
        }

        // Update UI
        if (typeof showToast === 'function') {
            showToast('🔥 جاري تجديد DPF - لا تطفئ المحرك!', 'warning');
        }

        // Monitor progress
        this.monitorDPFRegen();

        return true;
    },

    /**
     * Monitor DPF regeneration progress by reading the live soot level.
     * Progress is derived from the actual DPF soot % reported by the car.
     */
    monitorDPFRegen: async function () {
        const progressBar = document.getElementById('dpfProgress');
        let idleReads = 0;

        const poll = async () => {
            const soot = await this.checkDPFSoot();

            if (soot === null || soot === undefined) {
                idleReads++;
                if (idleReads > 3) {
                    if (window.WahidVoice) {
                        WahidVoice.speak("تعذر قراءة نسبة السناج. توقف المراقبة.");
                    }
                    if (typeof showToast === 'function') {
                        showToast('⚠️ تعذر مراقبة عملية تجديد DPF', 'warning');
                    }
                    return;
                }
            } else {
                idleReads = 0;
                // Progress = inverse of soot level
                const progress = Math.max(0, Math.min(100, Math.round(100 - soot)));

                if (progressBar) {
                    progressBar.style.width = `${progress}%`;
                    progressBar.textContent = `${progress}%`;
                }
                console.log(`[PSA_Maintenance] DPF Regen progress: ${progress}% (soot ${soot}%)`);

                if (progress >= 95 || soot <= 3) {
                    if (window.WahidVoice) {
                        WahidVoice.speak("تمت عملية تنظيف فلتر الجزيئات بنجاح.");
                    }
                    if (typeof showToast === 'function') {
                        showToast('✅ اكتملت عملية تجديد DPF', 'success');
                    }
                    return;
                }
            }

            // Poll again in 30s (real regeneration takes 15-30 min)
            setTimeout(poll, 30000);
        };

        poll();
    },

    /**
     * Check DPF Soot Level
     * @returns {number|null} soot % or null when unavailable
     */
    checkDPFSoot: async function () {
        console.log('[PSA_Maintenance] Checking DPF soot level...');

        if (!window.OBDBridge || !OBDBridge.isConnected || !OBDBridge.isConnected()) {
            return null;
        }

        try {
            const response = OBDBridge.sendToModule
                ? await OBDBridge.sendToModule('dpf', '21 70')
                : await OBDBridge.sendCommand("21 70");
            if (!response) return null;

            if (window.PIDParser) {
                const sootLevel = PIDParser.dpfSootLevel(PIDParser.hexToArray(response));
                console.log(`[PSA_Maintenance] DPF Soot: ${sootLevel}%`);
                return sootLevel;
            }

            const bytes = response.replace(/[\s\r\n>]/g, '').match(/.{1,2}/g);
            if (!bytes || bytes.length < 2) return null;
            const val = parseInt(bytes[bytes.length - 1], 16);
            return isNaN(val) ? null : (val * 100) / 255;
        } catch (e) {
            console.error('[PSA_Maintenance] Soot read failed:', e);
            return null;
        }
    },

    /**
     * Reset AdBlue Counter after refilling
     */
    resetAdBlue: function () {
        if (!confirm("هل قمت بتعبئة خزان الأدبلو؟")) {
            return false;
        }

        console.log('[PSA_Maintenance] Resetting AdBlue counter...');

        if (!this.requireConnection()) return false;

        if (window.OBDBridge) {
            if (OBDBridge.sendToModule) OBDBridge.sendToModule('dpf', '31 01 0F 10');
            else OBDBridge.sendCommand("31 01 0F 10");
        }

        if (window.WahidVoice) {
            WahidVoice.speak("تم إعادة ضبط عداد الأدبلو بنجاح.");
        }

        if (typeof showToast === 'function') {
            showToast('✅ تم إعادة ضبط عداد AdBlue', 'success');
        }

        return true;
    },

    /**
     * Check AdBlue Level
     * @returns {number|null} level % or null when unavailable
     */
    checkAdBlueLevel: async function () {
        console.log('[PSA_Maintenance] Checking AdBlue level...');

        if (!window.OBDBridge || !OBDBridge.isConnected || !OBDBridge.isConnected()) {
            return null;
        }

        try {
            const response = OBDBridge.sendToModule
                ? await OBDBridge.sendToModule('dpf', '21 A4')
                : await OBDBridge.sendCommand("21 A4");
            if (!response) return null;

            if (window.PIDParser) {
                const level = PIDParser.adblueLevel(PIDParser.hexToArray(response));
                console.log(`[PSA_Maintenance] AdBlue: ${level}%`);
                return level;
            }

            const bytes = response.replace(/[\s\r\n>]/g, '').match(/.{1,2}/g);
            if (!bytes || bytes.length < 2) return null;
            const val = parseInt(bytes[bytes.length - 1], 16);
            return isNaN(val) ? null : val / 2;
        } catch (e) {
            console.error('[PSA_Maintenance] AdBlue read failed:', e);
            return null;
        }
    },

    /**
     * Verify a live OBD connection before issuing a service command.
     * @returns {boolean} true when connected
     */
    requireConnection: function () {
        if (window.OBDBridge && OBDBridge.isConnected && OBDBridge.isConnected()) {
            return true;
        }
        if (typeof showToast === 'function') {
            showToast('❌ غير متصل بالسيارة - اتصل بـ ELM327 أولاً', 'error');
        }
        if (window.WahidVoice) {
            WahidVoice.speak("يجب الاتصال بالسيارة أولاً.");
        }
        return false;
    },

    /**
     * Reset Oil Service Interval
     */
    resetOilService: function () {
        if (!confirm("هل قمت بتغيير زيت المحرك والفلتر؟")) {
            return false;
        }

        console.log('[PSA_Maintenance] Resetting oil service interval...');

        if (!this.requireConnection()) return false;

        if (window.OBDBridge) {
            if (OBDBridge.sendToModule) OBDBridge.sendToModule('engine', '31 01 0F 20');
            else OBDBridge.sendCommand("31 01 0F 20");
        }

        if (window.WahidVoice) {
            WahidVoice.speak("تم إعادة ضبط فترة تغيير الزيت بنجاح.");
        }

        if (typeof showToast === 'function') {
            showToast('✅ تم إعادة ضبط عداد الزيت', 'success');
        }

        return true;
    },

    /**
     * Reset Brake Pad Wear Warning
     */
    resetBrakePadWear: function () {
        console.log('[PSA_Maintenance] Resetting brake pad wear warning...');

        if (!this.requireConnection()) return;

        if (window.OBDBridge) {
            if (OBDBridge.sendToModule) OBDBridge.sendToModule('abs', '31 01 0F 25');
            else OBDBridge.sendCommand("31 01 0F 25");
        }

        if (typeof showToast === 'function') {
            showToast('✅ تم إعادة ضبط تحذير الفحمات', 'success');
        }
    },

    /**
     * EGR Valve Reset
     */
    resetEGR: function () {
        console.log('[PSA_Maintenance] Resetting EGR valve adaptation...');

        if (!this.requireConnection()) return;

        if (window.OBDBridge) {
            if (OBDBridge.sendToModule) OBDBridge.sendToModule('engine', '31 01 0F 30');
            else OBDBridge.sendCommand("31 01 0F 30");
        }

        if (window.WahidVoice) {
            WahidVoice.speak("تم إعادة ضبط صمام EGR. قد تحتاج لإعادة تشغيل السيارة.");
        }

        if (typeof showToast === 'function') {
            showToast('✅ تم إعادة ضبط EGR', 'success');
        }
    },

    /**
     * Injector Reset (after replacement)
     */
    resetInjectors: function () {
        if (!confirm("⚠️ هل قمت بتغيير البخاخات؟ هذا الإجراء ضروري بعد تغيير البخاخات فقط.")) {
            return false;
        }

        console.log('[PSA_Maintenance] Resetting injector adaptations...');

        if (!this.requireConnection()) return false;

        if (window.OBDBridge) {
            if (OBDBridge.sendToModule) OBDBridge.sendToModule('engine', '31 01 0F 35');
            else OBDBridge.sendCommand("31 01 0F 35");
        }

        if (typeof showToast === 'function') {
            showToast('✅ تم إعادة ضبط تكيفات البخاخات', 'success');
        }

        return true;
    },

    /**
     * Battery Registration (after replacement)
     */
    registerBattery: function (capacity = 70) {
        console.log(`[PSA_Maintenance] Registering new battery: ${capacity}Ah`);

        if (!this.requireConnection()) return;

        if (window.OBDBridge) {
            const hexCapacity = capacity.toString(16).padStart(2, '0');
            if (OBDBridge.sendToModule) OBDBridge.sendToModule('battery', `31 01 0F 40 ${hexCapacity}`);
            else OBDBridge.sendCommand(`31 01 0F 40 ${hexCapacity}`);
        }

        if (window.WahidVoice) {
            WahidVoice.speak(`تم تسجيل البطارية الجديدة بسعة ${capacity} أمبير.`);
        }

        if (typeof showToast === 'function') {
            showToast('✅ تم تسجيل البطارية الجديدة', 'success');
        }
    }
};

// Export
if (typeof window !== 'undefined') {
    window.PSA_Maintenance = PSA_Maintenance;
}
