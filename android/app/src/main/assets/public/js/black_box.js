/**
 * WahidProDG - Black Box (Flight Recorder) Module
 * Records driving data for analysis
 */

const BlackBox = {
    isRecording: false,
    isPaused: false,
    records: [],
    startTime: null,
    maxRecords: 10000, // ~3 hours at 100ms intervals

    /**
     * Start recording
     */
    start: function () {
        if (this.isRecording) {
            console.warn('[BlackBox] Already recording');
            return false;
        }

        this.isRecording = true;
        this.isPaused = false;
        this.records = [];
        this.startTime = new Date();

        console.log('[BlackBox] Recording started at', this.startTime.toLocaleTimeString());

        // Update UI indicator
        this.updateIndicator(true);

        return true;
    },

    /**
     * Pause recording
     */
    pause: function () {
        this.isPaused = true;
        console.log('[BlackBox] Recording paused');
    },

    /**
     * Resume recording
     */
    resume: function () {
        this.isPaused = false;
        console.log('[BlackBox] Recording resumed');
    },

    /**
     * Stop recording
     */
    stop: function () {
        this.isRecording = false;
        this.isPaused = false;
        this.updateIndicator(false);

        const duration = this.getRecordingDuration();
        console.log(`[BlackBox] Recording stopped. Duration: ${duration}, Frames: ${this.records.length}`);

        return {
            duration: duration,
            frames: this.records.length,
            data: this.records
        };
    },

    /**
     * Record a data frame
     * @param {object} data - Live data from PIDScheduler
     */
    recordFrame: function (data) {
        if (!this.isRecording || this.isPaused) return;

        // Limit records to prevent memory issues
        if (this.records.length >= this.maxRecords) {
            this.records.shift();
        }

        const frame = {
            timestamp: new Date().toLocaleTimeString('en-GB'),
            elapsed: this.getElapsedSeconds(),
            rpm: data.rpm || 0,
            speed: data.speed || 0,
            temp: data.temp || 0,
            boost: data.boost || 0,
            load: data.load || 0,
            throttle: data.throttle || 0,
            fuel: data.fuel || 0,
            voltage: data.voltage || 0
        };

        this.records.push(frame);
    },

    /**
     * Get elapsed seconds since start
     */
    getElapsedSeconds: function () {
        if (!this.startTime) return 0;
        return Math.floor((new Date() - this.startTime) / 1000);
    },

    /**
     * Get formatted recording duration
     */
    getRecordingDuration: function () {
        const seconds = this.getElapsedSeconds();
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    },

    /**
     * Export to CSV
     */
    exportCSV: function () {
        if (this.records.length === 0) {
            console.warn('[BlackBox] No data to export');
            return false;
        }

        // Build CSV header
        let csv = 'Time,Elapsed(s),RPM,Speed(km/h),Temp(°C),Boost(bar),Load(%),Throttle(%),Fuel(%),Voltage(V)\n';

        // Add data rows
        this.records.forEach(r => {
            csv += `${r.timestamp},${r.elapsed},${r.rpm},${r.speed},${r.temp},${r.boost.toFixed(2)},${r.load.toFixed(1)},${r.throttle.toFixed(1)},${r.fuel.toFixed(1)},${r.voltage.toFixed(2)}\n`;
        });

        // Create download
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `WahidProDG_FlightLog_${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        console.log('[BlackBox] CSV exported:', a.download);
        return true;
    },

    /**
     * Export to JSON
     */
    exportJSON: function () {
        if (this.records.length === 0) return false;

        const data = {
            vehicle: localStorage.getItem('vehicleProfile') ?
                JSON.parse(localStorage.getItem('vehicleProfile')) : {},
            recordingDate: new Date().toISOString(),
            duration: this.getRecordingDuration(),
            frames: this.records.length,
            data: this.records
        };

        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `WahidProDG_FlightLog_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        return true;
    },

    /**
     * Get statistics from recorded data
     */
    getStats: function () {
        if (this.records.length === 0) return null;

        const stats = {
            maxRPM: 0,
            maxSpeed: 0,
            maxTemp: 0,
            avgRPM: 0,
            avgSpeed: 0
        };

        let rpmSum = 0, speedSum = 0;

        this.records.forEach(r => {
            stats.maxRPM = Math.max(stats.maxRPM, r.rpm);
            stats.maxSpeed = Math.max(stats.maxSpeed, r.speed);
            stats.maxTemp = Math.max(stats.maxTemp, r.temp);
            rpmSum += r.rpm;
            speedSum += r.speed;
        });

        stats.avgRPM = Math.round(rpmSum / this.records.length);
        stats.avgSpeed = Math.round(speedSum / this.records.length);

        return stats;
    },

    /**
     * Update UI indicator
     */
    updateIndicator: function (recording) {
        const indicator = document.getElementById('recIndicator');
        const status = document.getElementById('recStatus');

        if (indicator) {
            indicator.classList.toggle('recording', recording);
        }
        if (status) {
            const pick = (a, e, f) => (window.WorldI18n && WorldI18n.pick ? WorldI18n.pick(a, e, f) : e);
            status.textContent = recording
                ? pick('جاري التسجيل...', 'Recording...', 'Enregistrement en cours...')
                : pick('جاهز للتسجيل', 'Ready to record', 'Prêt à enregistrer');
        }
    },

    /**
     * Get recording status
     */
    getStatus: function () {
        return {
            isRecording: this.isRecording,
            isPaused: this.isPaused,
            duration: this.getRecordingDuration(),
            frames: this.records.length
        };
    }
};

// Export
if (typeof window !== 'undefined') {
    window.BlackBox = BlackBox;
}
