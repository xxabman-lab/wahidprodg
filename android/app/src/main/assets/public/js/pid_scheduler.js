/**
 * WahidProDG - PID Scheduler Module
 * Manages live data requests with priority queues and in-flight guards.
 */

const PIDScheduler = {
    isRunning: false,
    intervalIds: [],
    inFlight: { high: false, medium: false, low: false },

    priorities: {
        high: {
            interval: 250,
            pids: ['010C', '010D'] // RPM, Speed
        },
        medium: {
            interval: 800,
            pids: ['0105', '0104', '0111', '010F'] // Temp, Load, Throttle, Intake
        },
        low: {
            interval: 2500,
            pids: ['012F', '0142', '0133'] // Fuel, Battery, Barometric
        }
    },

    currentValues: {},
    onUpdate: null,
    onError: null,

    start: function (updateCallback, errorCallback) {
        if (this.isRunning) {
            console.warn('[PIDScheduler] Already running');
            return;
        }

        console.log('[PIDScheduler] Starting...');
        this.isRunning = true;
        this.onUpdate = updateCallback;
        this.onError = errorCallback;
        this.inFlight = { high: false, medium: false, low: false };

        this.intervalIds.push(setInterval(() => this.pollPriority('high'), this.priorities.high.interval));
        this.intervalIds.push(setInterval(() => this.pollPriority('medium'), this.priorities.medium.interval));
        this.intervalIds.push(setInterval(() => this.pollPriority('low'), this.priorities.low.interval));

        console.log('[PIDScheduler] Started with 3 priority queues');
    },

    stop: function () {
        console.log('[PIDScheduler] Stopping...');
        this.isRunning = false;
        this.intervalIds.forEach(id => clearInterval(id));
        this.intervalIds = [];
        this.inFlight = { high: false, medium: false, low: false };
    },

    pollPriority: async function (priority) {
        if (!this.isRunning || this.inFlight[priority]) return;
        if (!window.OBDBridge || !OBDBridge.isConnected || !OBDBridge.isConnected()) return;

        this.inFlight[priority] = true;
        try {
            const pids = this.priorities[priority].pids;
            for (const pid of pids) {
                if (!this.isRunning) break;
                try {
                    const response = await window.OBDBridge.sendCommand(pid);
                    const parsed = window.PIDParser.parse(pid, response);
                    if (parsed && parsed.value !== null && parsed.value !== undefined) {
                        this.currentValues[pid] = {
                            value: parsed.value,
                            unit: parsed.unit,
                            name: parsed.name,
                            timestamp: Date.now()
                        };
                        if (this.onUpdate) {
                            this.onUpdate(pid, this.currentValues[pid]);
                        }
                    }
                } catch (error) {
                    console.error(`[PIDScheduler] Error polling ${pid}:`, error);
                    if (this.onError) this.onError(pid, error);
                }
            }
        } finally {
            this.inFlight[priority] = false;
        }
    },

    getValue: function (pid) {
        return this.currentValues[pid] || null;
    },

    getAllValues: function () {
        return { ...this.currentValues };
    },

    addPID: function (pid, priority = 'medium') {
        if (this.priorities[priority] && !this.priorities[priority].pids.includes(pid)) {
            this.priorities[priority].pids.push(pid);
        }
    },

    removePID: function (pid) {
        for (const priority in this.priorities) {
            const index = this.priorities[priority].pids.indexOf(pid);
            if (index > -1) {
                this.priorities[priority].pids.splice(index, 1);
                break;
            }
        }
    },

    setInterval: function (priority, ms) {
        if (this.priorities[priority]) {
            this.priorities[priority].interval = ms;
            if (this.isRunning) {
                this.stop();
                this.start(this.onUpdate, this.onError);
            }
        }
    },

    getStatus: function () {
        return {
            isRunning: this.isRunning,
            pidCount: Object.keys(this.currentValues).length,
            priorities: {
                high: this.priorities.high.pids.length,
                medium: this.priorities.medium.pids.length,
                low: this.priorities.low.pids.length
            }
        };
    }
};

if (typeof window !== 'undefined') {
    window.PIDScheduler = PIDScheduler;
}
