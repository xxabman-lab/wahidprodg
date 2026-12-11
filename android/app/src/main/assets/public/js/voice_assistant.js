/**
 * WahidProDG - Voice Assistant Module
 * Text-to-Speech for DTC announcements and warnings
 */

const WahidVoice = {
    // Current language
    lang: 'ar-SA',
    rate: 0.85,
    pitch: 1.0,
    volume: 1.0,
    enabled: true,

    /**
     * Set language for speech
     * @param {string} langCode - 'ar', 'en', or 'fr'
     */
    setLanguage: function (langCode) {
        const langMap = {
            'ar': 'ar-SA',
            'en': 'en-US',
            'fr': 'fr-FR'
        };
        this.lang = langMap[langCode] || 'ar-SA';
    },

    /**
     * Speak text
     * @param {string} text - Text to speak
     */
    speak: function (text) {
        if (!this.enabled || !('speechSynthesis' in window)) {
            console.log('[WahidVoice] Speech not available');
            return;
        }

        // Cancel any ongoing speech
        window.speechSynthesis.cancel();

        const msg = new SpeechSynthesisUtterance();
        msg.text = text;
        msg.lang = this.lang;
        msg.rate = this.rate;
        msg.pitch = this.pitch;
        msg.volume = this.volume;

        window.speechSynthesis.speak(msg);
    },

    /**
     * Announce DTC code
     * @param {string} code - DTC code (e.g., 'P0420')
     * @param {string} desc - Description in current language
     */
    announceDTC: function (code, desc) {
        const prefix = this.lang.startsWith('ar') ?
            'تم اكتشاف عطل كوده' :
            'Fault detected, code';
        const diagnosis = this.lang.startsWith('ar') ?
            'التشخيص هو' :
            'Diagnosis is';
        this.speak(`${prefix} ${code}. ${diagnosis}: ${desc}`);
    },

    /**
     * Announce connection status
     * @param {boolean} connected 
     */
    announceConnection: function (connected) {
        if (connected) {
            this.speak(this.lang.startsWith('ar') ?
                'تم الاتصال بالسيارة بنجاح' :
                'Connected to vehicle successfully');
        } else {
            this.speak(this.lang.startsWith('ar') ?
                'تم قطع الاتصال' :
                'Disconnected from vehicle');
        }
    },

    /**
     * Announce warning
     * @param {string} warning - Warning message
     */
    announceWarning: function (warning) {
        const prefix = this.lang.startsWith('ar') ? 'تحذير!' : 'Warning!';
        this.speak(`${prefix} ${warning}`);
    },

    /**
     * Announce scan complete
     * @param {number} dtcCount - Number of DTCs found
     */
    announceScanComplete: function (dtcCount) {
        if (dtcCount === 0) {
            this.speak(this.lang.startsWith('ar') ?
                'تم الفحص بنجاح. لم يتم العثور على أعطال' :
                'Scan complete. No faults found');
        } else {
            this.speak(this.lang.startsWith('ar') ?
                `تم الفحص. تم العثور على ${dtcCount} أعطال` :
                `Scan complete. Found ${dtcCount} faults`);
        }
    },

    /**
     * Toggle voice assistant
     */
    toggle: function () {
        this.enabled = !this.enabled;
        return this.enabled;
    },

    /**
     * Set speech rate
     * @param {number} rate - 0.5 to 2.0
     */
    setRate: function (rate) {
        this.rate = Math.max(0.5, Math.min(2.0, rate));
    }
};

// Export
if (typeof window !== 'undefined') {
    window.WahidVoice = WahidVoice;
}
