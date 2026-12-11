/**
 * WahidProDG 2026+ - Unified 12V Battery, Alternator & Hybrid/EV BMS Diagnostic Module
 * Compatible with ATH1 (CAN/ISO headers) and ATH0 across real adapters & simulator.
 */

const BatteryPro = {
    brandConfigs: {
        DS5: { type: 'NiMH', cells: 20, nominalV: 1.2, protocol: 'PSA' },
        PSA: { type: 'NiMH', cells: 20, nominalV: 1.2, protocol: 'PSA' },
        Toyota: { type: 'NiMH', cells: 28, nominalV: 1.2, protocol: 'Toyota' },
        BMW: { type: 'Li-ion', cells: 96, nominalV: 3.7, protocol: 'BMW' },
        Tesla: { type: 'Li-ion', cells: 7104, nominalV: 3.7, protocol: 'Tesla' },
        Hyundai: { type: 'Li-polymer', cells: 180, nominalV: 3.7, protocol: 'Hyundai' }
    },

    getUIElements: function () {
        return {
            resultDiv: document.getElementById('batteryStatus') || document.getElementById('batteryResult'),
            sohText: document.getElementById('batteryPercent') || document.getElementById('batterySOH'),
            circle: document.getElementById('batteryCircle'),
            socOrV: document.getElementById('socVal') || document.getElementById('cellV'),
            tempEl: document.getElementById('tempVal') || document.getElementById('batTemp'),
            volt12El: document.getElementById('battery12vVal'),
            altStatusEl: document.getElementById('alternatorStatusVal')
        };
    },

    getHealth: async function (brand) {
        return this.getReport(brand);
    },

    getReport: async function (brand) {
        const ui = this.getUIElements();
        const lang = (document.documentElement.lang === 'en') ? 'en' : 'ar';
        const selectedBrand = brand || (window.PIDParser ? PIDParser.currentBrand : 'PSA') || 'PSA';

        if (ui.resultDiv) {
            ui.resultDiv.style.display = 'block';
            ui.resultDiv.style.background = 'rgba(14, 165, 233, 0.16)';
            ui.resultDiv.style.color = '#38bdf8';
            ui.resultDiv.innerHTML = lang === 'en'
                ? '⏳ Testing 12V Battery, Alternator output & BMS health...'
                : '⏳ جاري فحص كفاءة البطارية 12V وشحن الدينامو ونظام BMS...';
        }

        if (!window.OBDBridge || !OBDBridge.isConnected || !OBDBridge.isConnected()) {
            if (typeof window.ensureInteractiveConnection === 'function') {
                await window.ensureInteractiveConnection();
            } else {
                this.showNotConnected(ui, '', lang);
                return { health: null, status: 'disconnected' };
            }
        }

        try {
            const ecuVoltResp = await OBDBridge.sendCommand('0142', 3500);
            const adapterVoltResp = await OBDBridge.sendCommand('AT RV', 3000);
            const rpmResp = await OBDBridge.sendCommand('010C', 3000);

            let voltage12 = null;
            let currentRpm = 0;
            if (window.PIDParser) {
                const parsedV = PIDParser.parse('0142', ecuVoltResp);
                if (parsedV && parsedV.value !== null && parsedV.value > 5) {
                    voltage12 = parsedV.value;
                }
                const parsedRpm = PIDParser.parse('010C', rpmResp);
                if (parsedRpm && parsedRpm.value !== null) currentRpm = parsedRpm.value;
            }
            if (voltage12 === null && adapterVoltResp) {
                const m = String(adapterVoltResp).match(/(\d+(?:\.\d+)?)/);
                if (m) voltage12 = parseFloat(m[1]);
            }

            let bmsPid = '223001';
            if (selectedBrand === 'PSA' || selectedBrand === 'DS') bmsPid = '222002';
            else if (selectedBrand === 'Toyota') bmsPid = '2101';
            else if (selectedBrand === 'BMW') bmsPid = '223002';

            const bmsResp = await OBDBridge.sendCommand(bmsPid, 3000);
            const tempResp = await OBDBridge.sendCommand('223003', 3000);

            const hvSoh = this.parseSOH(bmsPid, bmsResp);
            const hvTemp = this.parseTemp('223003', tempResp);

            let finalPercent = null;
            let tempDisplay = hvTemp !== null ? `${hvTemp}°C` : '--°C';
            const secDisplay = voltage12 !== null ? `${voltage12.toFixed(2)} V` : '--%';

            // Evaluate 12V battery & alternator health accurately
            if (voltage12 !== null) {
                if (voltage12 >= 13.5 && voltage12 <= 14.8) finalPercent = 96;
                else if (voltage12 >= 12.6) finalPercent = currentRpm > 500 ? 78 : 93;
                else if (voltage12 >= 12.2) finalPercent = 72;
                else if (voltage12 >= 11.7) finalPercent = 48;
                else finalPercent = 24;

                if (typeof window.updateBatteryVoltageUI === 'function') {
                    window.updateBatteryVoltageUI(voltage12);
                }
            } else if (hvSoh !== null) {
                finalPercent = hvSoh;
            }

            if (hvTemp === null) {
                const ambResp = await OBDBridge.sendCommand('0146', 2500);
                const ambParsed = window.PIDParser ? PIDParser.parse('0146', ambResp) : null;
                if (ambParsed && ambParsed.value !== null) {
                    tempDisplay = `${Math.round(ambParsed.value)}°C`;
                }
            }

            if (finalPercent === null) {
                if (ui.resultDiv) {
                    ui.resultDiv.style.background = 'rgba(245, 158, 11, 0.18)';
                    ui.resultDiv.style.color = '#fbbf24';
                    ui.resultDiv.innerHTML = lang === 'en'
                        ? '⚠️ No voltage response from ECU (Ensure ignition is ON)'
                        : '⚠️ لم ترد قراءة جهد من كمبيوتر السيارة (تأكد من تشغيل السويتش ON)';
                }
                return { health: null, status: 'no_response' };
            }

            let altStatus = '';
            let detailMsg = '';
            if (voltage12 !== null) {
                if (voltage12 > 14.9) {
                    altStatus = lang === 'en' ? 'Overcharging (>14.9V)' : 'شحن زائد خطر (>14.9V)';
                    detailMsg = lang === 'en'
                        ? `⚠️ Regulator Overcharging (${voltage12.toFixed(2)}V)`
                        : `⚠️ منظم الدينامو يشحن بجهد زائد (${voltage12.toFixed(2)}V)`;
                } else if (voltage12 >= 13.4) {
                    altStatus = lang === 'en' ? 'Charging Optimal' : 'شحن الدينامو ممتاز';
                    detailMsg = lang === 'en'
                        ? `⚡ Alternator Charging Optimal (${voltage12.toFixed(2)}V)`
                        : `⚡ شحن الدينامو ممتاز ومستقر (${voltage12.toFixed(2)}V)`;
                } else if (voltage12 >= 12.4) {
                    altStatus = currentRpm > 550
                        ? (lang === 'en' ? 'Alternator Not Charging!' : 'الدينامو لا يشحن!')
                        : (lang === 'en' ? 'Resting Voltage Healthy' : 'جهد البطارية سليم');
                    detailMsg = currentRpm > 550
                        ? (lang === 'en' ? `⚠️ Engine running (${Math.round(currentRpm)} RPM) but alternator output low (${voltage12.toFixed(2)}V)` : `⚠️ المحرك يعمل (${Math.round(currentRpm)} RPM) لكن شحن الدينامو ضعيف (${voltage12.toFixed(2)}V)`)
                        : (lang === 'en' ? `🔋 Resting 12V Battery Healthy (${voltage12.toFixed(2)}V)` : `🔋 جهد البطارية في وضع السكون ممتاز (${voltage12.toFixed(2)}V)`);
                } else {
                    altStatus = lang === 'en' ? 'Low Voltage / Weak' : 'ضعيفة / شحن منخفض';
                    detailMsg = lang === 'en'
                        ? `🚨 Weak Battery / Undercharging (${voltage12.toFixed(2)}V) — Check battery & alternator!`
                        : `🚨 البطارية أو الدينامو ضعيف (${voltage12.toFixed(2)}V) — افحص البطارية وسير/منظم الدينامو!`;
                }
            }

            if (ui.altStatusEl) ui.altStatusEl.textContent = altStatus;
            this.displayResults(finalPercent, secDisplay, tempDisplay, detailMsg, ui, voltage12, lang);
            return { health: finalPercent, voltage12, alternatorStatus: altStatus, temp: hvTemp, status: 'OK' };
        } catch (e) {
            this.showNotConnected(ui, e.message, lang);
            return { health: null, status: 'error' };
        }
    },

    showNotConnected: function (ui, extraMsg = '', lang = 'ar') {
        if (ui.sohText) ui.sohText.textContent = '--%';
        if (ui.circle) ui.circle.style.strokeDasharray = '0, 283';
        if (ui.socOrV) ui.socOrV.textContent = '--.- V';
        if (ui.tempEl) ui.tempEl.textContent = '--°C';

        if (ui.resultDiv) {
            ui.resultDiv.style.display = 'block';
            ui.resultDiv.style.background = 'rgba(239, 68, 68, 0.18)';
            ui.resultDiv.style.color = '#f87171';
            ui.resultDiv.innerHTML = extraMsg
                ? `❌ ${extraMsg}`
                : (lang === 'en' ? '❌ Not connected — Connect OBD-II or start Virtual Simulator first.' : '❌ غير متصل — اتصل بقطعة OBD-II أو فعّل المحاكي الفوري أولاً.');
        }
    },

    displayResults: function (soh, secDisplay, tempDisplay, detailMsg, ui, voltage12, lang = 'ar') {
        if (ui.sohText) ui.sohText.textContent = `${soh}%`;
        if (ui.circle) {
            ui.circle.style.strokeDasharray = `${(283 * soh / 100).toFixed(1)}, 283`;
            ui.circle.style.stroke = soh >= 80 ? '#10b981' : (soh >= 60 ? '#f59e0b' : '#ef4444');
        }
        if (ui.socOrV) ui.socOrV.textContent = secDisplay;
        if (ui.tempEl) ui.tempEl.textContent = tempDisplay;
        if (ui.volt12El && voltage12 !== null) ui.volt12El.textContent = `${voltage12.toFixed(2)} V`;

        let bgColor, textColor, tag;
        if (soh >= 85) {
            tag = lang === 'en' ? 'EXCELLENT' : 'ممتازة';
            bgColor = 'rgba(16, 185, 129, 0.16)';
            textColor = '#34d399';
        } else if (soh >= 65) {
            tag = lang === 'en' ? 'GOOD' : 'جيدة';
            bgColor = 'rgba(14, 165, 233, 0.16)';
            textColor = '#38bdf8';
        } else if (soh >= 45) {
            tag = lang === 'en' ? 'FAIR / CHECK' : 'متوسطة / تحتاج متابعة';
            bgColor = 'rgba(245, 158, 11, 0.18)';
            textColor = '#fbbf24';
        } else {
            tag = lang === 'en' ? 'CRITICAL / REPLACE' : 'ضعيفة جداً / استبدال';
            bgColor = 'rgba(239, 68, 68, 0.18)';
            textColor = '#f87171';
        }

        const fullMsg = `<strong>${tag} (${soh}%)</strong> — ${detailMsg}`;
        if (ui.resultDiv) {
            ui.resultDiv.style.display = 'block';
            ui.resultDiv.style.background = bgColor;
            ui.resultDiv.style.color = textColor;
            ui.resultDiv.innerHTML = fullMsg;
        }
    },

    parseSOH: function (cmd, response) {
        if (!response || (window.PIDParser && PIDParser.isErrorResponse(response))) return null;
        const payload = window.PIDParser ? PIDParser.extractPayloadBytes(cmd, response) : null;
        if (!payload || payload.length === 0) return null;
        const val = parseInt(payload[payload.length - 1], 16);
        return (!isNaN(val) && val <= 100) ? val : null;
    },

    parseTemp: function (cmd, response) {
        if (!response || (window.PIDParser && PIDParser.isErrorResponse(response))) return null;
        const payload = window.PIDParser ? PIDParser.extractPayloadBytes(cmd, response) : null;
        if (!payload || payload.length === 0) return null;
        const val = parseInt(payload[payload.length - 1], 16) - 40;
        return isNaN(val) ? null : val;
    }
};

if (typeof window !== 'undefined') {
    window.BatteryPro = BatteryPro;
    window.HybridPro = BatteryPro;
    window.checkBattery = function () { return BatteryPro.getReport(); };
}
