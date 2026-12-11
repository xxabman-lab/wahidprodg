/**
 * WahidProDG - OEM Safety Checker Module
 * Prevents dangerous coding operations based on vehicle state
 */

const SafetyChecker = {
    // Vehicle state
    vehicleState: {
        ignitionOn: false,
        engineRunning: false,
        vehicleSpeed: 0,
        gearPosition: 'P', // P, R, N, D
        parkingBrakeOn: true,
        doorsLocked: false
    },

    // Safety rules per coding feature
    safetyRules: {
        // Auto Lock requires: Ignition ON, Engine OFF, Speed = 0
        autoLock: {
            conditions: ['ignitionOn', '!engineRunning', 'speed0'],
            message_ar: 'يرجى إيقاف المحرك مع الإبقاء على الاتصال قبل تفعيل هذه الميزة',
            message_en: 'Please turn engine OFF but keep ignition ON before enabling this feature'
        },

        // Welcome Light: Same as autoLock
        welcomeLight: {
            conditions: ['ignitionOn', '!engineRunning', 'speed0'],
            message_ar: 'يرجى إيقاف المحرك قبل تعديل إضاءة الترحيب',
            message_en: 'Please stop the engine before modifying welcome light settings'
        },

        // DRL: Can only be changed when engine is OFF
        drl: {
            conditions: ['ignitionOn', '!engineRunning'],
            message_ar: 'يرجى إيقاف المحرك قبل تعديل أضواء النهار',
            message_en: 'Please stop the engine before modifying DRL settings'
        },

        // Seatbelt Chime: Critical safety - double confirmation required
        seatbelt: {
            conditions: ['ignitionOn', '!engineRunning', 'speed0', 'parkingBrake'],
            requireConfirmation: true,
            confirmMessage_ar: '⚠️ تحذير: تعطيل صفارة الحزام قد يعرض سلامتك للخطر. هل أنت متأكد؟',
            confirmMessage_en: '⚠️ Warning: Disabling seatbelt chime may compromise your safety. Are you sure?',
            message_ar: 'يرجى إيقاف السيارة تماماً وتفعيل فرامل الانتظار',
            message_en: 'Please stop the vehicle completely and engage parking brake'
        },

        // Auto Windows: Ignition only
        autoWindows: {
            conditions: ['ignitionOn', 'speed0'],
            message_ar: 'يرجى إيقاف السيارة قبل تعديل إعدادات النوافذ',
            message_en: 'Please stop the vehicle before modifying window settings'
        },

        // Mirror Fold: Engine can be running, speed must be 0
        autoMirror: {
            conditions: ['ignitionOn', 'speed0'],
            message_ar: 'يرجى إيقاف السيارة قبل تعديل إعدادات المرايا',
            message_en: 'Please stop the vehicle before modifying mirror settings'
        },

        // Anti-Hijack: Critical safety feature
        antiHijack: {
            conditions: ['ignitionOn', '!engineRunning', 'speed0', 'parkingBrake'],
            requireConfirmation: true,
            confirmMessage_ar: '⚠️ تحذير: تعديل نظام مكافحة السرقة. متأكد؟',
            confirmMessage_en: '⚠️ Warning: Modifying anti-theft system. Are you sure?',
            message_ar: 'يرجى إيقاف السيارة تماماً وتفعيل فرامل الانتظار',
            message_en: 'Please stop vehicle completely and engage parking brake'
        },

        // Auto Relock
        autoRelock: {
            conditions: ['ignitionOn', '!engineRunning', 'speed0'],
            message_ar: 'يرجى إيقاف المحرك قبل تعديل إعدادات القفل التلقائي',
            message_en: 'Please stop engine before modifying auto relock settings'
        },

        // DPF Regeneration: Critical - engine must be OFF
        dpfRegen: {
            conditions: ['ignitionOn', '!engineRunning', 'speed0', 'parkingBrake'],
            requireConfirmation: true,
            confirmMessage_ar: '⚠️ سيتم تشغيل دورة تجديد DPF. قد يستغرق 20-30 دقيقة. متأكد؟',
            confirmMessage_en: '⚠️ DPF regeneration will start. May take 20-30 minutes. Continue?',
            message_ar: 'يرجى إيقاف السيارة في مكان آمن وجيد التهوية',
            message_en: 'Please stop in a safe, well-ventilated area'
        },

        // Reset Adaptations
        resetAdaptations: {
            conditions: ['ignitionOn', '!engineRunning', 'speed0'],
            requireConfirmation: true,
            confirmMessage_ar: '⚠️ إعادة ضبط التكيفات ستحذف جميع قيم التعلم. متأكد؟',
            confirmMessage_en: '⚠️ Reset adaptations will erase all learned values. Continue?',
            message_ar: 'يرجى إيقاف المحرك مع الإبقاء على الاتصال',
            message_en: 'Please stop engine but keep ignition ON'
        }
    },

    /**
     * Update vehicle state from live data
     */
    updateState: function (pid, value) {
        switch (pid) {
            case '010C': // RPM
                this.vehicleState.engineRunning = value > 50;
                break;
            case '010D': // Speed
                this.vehicleState.vehicleSpeed = value;
                break;
        }
    },

    /**
     * Set ignition state manually (from BSI/BCM)
     */
    setIgnition: function (isOn) {
        this.vehicleState.ignitionOn = isOn;
    },

    /**
     * Set parking brake state
     */
    setParkingBrake: function (isOn) {
        this.vehicleState.parkingBrakeOn = isOn;
    },

    /**
     * Check if a coding feature can be enabled
     * @param {string} feature - Feature name (e.g., 'autoLock')
     * @param {string} lang - Language ('ar' or 'en')
     * @returns {object} { allowed: boolean, message: string, requiresConfirmation: boolean }
     */
    canEnable: function (feature, lang = 'ar') {
        const rule = this.safetyRules[feature];

        if (!rule) {
            return { allowed: true, message: '', requiresConfirmation: false };
        }

        // Check all conditions
        for (const condition of rule.conditions) {
            if (!this.checkCondition(condition)) {
                return {
                    allowed: false,
                    message: lang === 'ar' ? rule.message_ar : rule.message_en,
                    requiresConfirmation: false
                };
            }
        }

        // All conditions met
        return {
            allowed: true,
            message: rule.requireConfirmation ?
                (lang === 'ar' ? rule.confirmMessage_ar : rule.confirmMessage_en) : '',
            requiresConfirmation: rule.requireConfirmation || false
        };
    },

    /**
     * Check single condition
     */
    checkCondition: function (condition) {
        switch (condition) {
            case 'ignitionOn':
                return this.vehicleState.ignitionOn;
            case '!engineRunning':
                return !this.vehicleState.engineRunning;
            case 'engineRunning':
                return this.vehicleState.engineRunning;
            case 'speed0':
                return this.vehicleState.vehicleSpeed === 0;
            case 'parkingBrake':
                return this.vehicleState.parkingBrakeOn;
            case 'doorsLocked':
                return this.vehicleState.doorsLocked;
            default:
                return true;
        }
    },

    /**
     * Get current vehicle state
     */
    getState: function () {
        return { ...this.vehicleState };
    },

    /**
     * Show safety warning modal
     */
    showWarning: function (message, onConfirm, onCancel) {
        // Create modal HTML
        const modalHtml = `
            <div class="safety-modal-overlay" id="safetyModal">
                <div class="safety-modal glass-card">
                    <div class="safety-icon">⚠️</div>
                    <p class="safety-message">${message}</p>
                    <div class="safety-buttons">
                        <button class="btn btn-danger" onclick="SafetyChecker.confirmAction(true)">متابعة</button>
                        <button class="btn btn-secondary" onclick="SafetyChecker.confirmAction(false)">إلغاء</button>
                    </div>
                </div>
            </div>
        `;

        // Store callbacks
        this.pendingConfirm = onConfirm;
        this.pendingCancel = onCancel;

        // Insert into DOM
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    /**
     * Handle modal confirmation
     */
    confirmAction: function (confirmed) {
        const modal = document.getElementById('safetyModal');
        if (modal) {
            modal.remove();
        }

        if (confirmed && this.pendingConfirm) {
            this.pendingConfirm();
        } else if (!confirmed && this.pendingCancel) {
            this.pendingCancel();
        }

        this.pendingConfirm = null;
        this.pendingCancel = null;
    },

    /**
     * Log safety event
     */
    logEvent: function (feature, action, allowed) {
        const event = {
            timestamp: new Date().toISOString(),
            feature: feature,
            action: action,
            allowed: allowed,
            vehicleState: { ...this.vehicleState }
        };

        console.log('[SafetyChecker] Event:', event);

        // Store in localStorage for audit
        const logs = JSON.parse(localStorage.getItem('safetyLogs') || '[]');
        logs.push(event);
        if (logs.length > 100) logs.shift(); // Keep last 100
        localStorage.setItem('safetyLogs', JSON.stringify(logs));
    }
};

// Export for use in app.js
if (typeof window !== 'undefined') {
    window.SafetyChecker = SafetyChecker;
}
