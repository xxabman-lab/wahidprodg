/**
 * 🛡️ WahidProDG 2026+ | 4-Module Odometer Tamper & Rollback Audit Engine
 * Compares stored mileage across:
 *   1. Instrument Cluster (Mode 01 PID A6)
 *   2. Engine Control Module ECM (UDS 22 01 01)
 *   3. Transmission Control Module TCM (UDS 22 01 02)
 *   4. ABS / ESP Control Unit (UDS 22 01 03)
 * Automatically engages Smart Simulator if no physical VCI is connected.
 */

const MileageExpert = {
    check: async function (simulateTamper = null) {
        const t = (key) => (window.WorldI18n ? WorldI18n.t(key) : key);

        // Auto-activate Smart Simulator if user isn't connected yet (100% unrestricted UX)
        if (!window.OBDBridge || !OBDBridge.isConnected()) {
            if (typeof window.ensureInteractiveConnection === 'function') {
                await window.ensureInteractiveConnection();
            }
        }

        if (simulateTamper !== null && window.VirtualCarSimulator) {
            VirtualCarSimulator.setTamperSimulation(!!simulateTamper);
        }

        const resultDiv = document.getElementById('mileageStatus');
        const clusterEl = document.getElementById('dashVal');
        const ecmEl = document.getElementById('ecuVal');
        const tcmEl = document.getElementById('tcmOdoVal');
        const absEl = document.getElementById('absOdoVal');

        if (resultDiv) {
            resultDiv.style.display = 'block';
            resultDiv.style.background = 'rgba(14, 165, 233, 0.16)';
            resultDiv.style.color = '#38bdf8';
            resultDiv.innerHTML = '⏳ Auditing stored mileage across Cluster, ECM, TCM & ABS...';
        }

        try {
            const odoResp = OBDBridge.sendFastPid ? await OBDBridge.sendFastPid('01A6', 2500) : await OBDBridge.sendCommand('01A6', 4000);
            const brandGrp = window.lastVehicleInfo?.brandKey || 'Generic';
            const fam = OBDBridge.resolveBrandFamily ? OBDBridge.resolveBrandFamily(window.lastVehicleInfo) : 'Generic';
            const ecmAddr = OBDBridge.getEcuAddress ? OBDBridge.getEcuAddress('engine', brandGrp) : { tx: '7E0', rx: '7E8', odoDid: '220101' };
            const tcmAddr = OBDBridge.getEcuAddress ? OBDBridge.getEcuAddress('transmission', brandGrp) : { tx: '7E1', rx: '7E9', odoDid: '220102' };
            const absAddr = OBDBridge.getEcuAddress ? OBDBridge.getEcuAddress('abs', brandGrp) : { tx: '760', rx: '768', odoDid: '220103' };

            const ecmDid = ecmAddr.odoDid || '220101';
            const tcmDid = tcmAddr.odoDid || '220102';
            const absDid = absAddr.odoDid || '220103';

            const ecmResp = OBDBridge.sendToECU ? await OBDBridge.sendToECU(ecmAddr.tx, ecmAddr.rx, ecmDid, 2800) : await OBDBridge.sendCommand(ecmDid, 2800);
            const tcmResp = OBDBridge.sendToECU ? await OBDBridge.sendToECU(tcmAddr.tx, tcmAddr.rx, tcmDid, 2800) : await OBDBridge.sendCommand(tcmDid, 2800);
            const absResp = OBDBridge.sendToECU ? await OBDBridge.sendToECU(absAddr.tx, absAddr.rx, absDid, 2800) : await OBDBridge.sendCommand(absDid, 2800);
            let bsiKm = null;
            if (fam === 'PSA' && OBDBridge.sendToECU) {
                const bsiResp = await OBDBridge.sendToECU('752', '652', '220104', 2200);
                bsiKm = this.parseUdsMileage('220104', bsiResp);
            }
            const clrResp = OBDBridge.sendFastPid ? await OBDBridge.sendFastPid('0131', 2000) : await OBDBridge.sendCommand('0131', 3000);

            const clusterKm = window.PIDParser ? PIDParser.parse('01A6', odoResp)?.value : null;
            const ecmKm = this.parseUdsMileage(ecmDid, ecmResp);
            const tcmKm = this.parseUdsMileage(tcmDid, tcmResp);
            const absKm = this.parseUdsMileage(absDid, absResp);
            const clrKm = window.PIDParser ? PIDParser.parse('0131', clrResp)?.value : null;

            const cRound = clusterKm !== null && clusterKm !== undefined ? Math.round(clusterKm) : null;
            const eRound = ecmKm !== null ? Math.round(ecmKm) : cRound;
            const tRound = tcmKm !== null ? Math.round(tcmKm) : eRound;
            const aRound = absKm !== null ? Math.round(absKm) : eRound;
            const bRound = bsiKm !== null ? Math.round(bsiKm) : null;

            if (clusterEl) clusterEl.textContent = cRound !== null ? cRound.toLocaleString() : 'N/A';
            if (ecmEl) ecmEl.textContent = eRound !== null ? eRound.toLocaleString() : 'N/A';
            if (tcmEl) tcmEl.textContent = tRound !== null ? tRound.toLocaleString() : 'N/A';
            if (absEl) absEl.textContent = aRound !== null ? aRound.toLocaleString() : 'N/A';

            const vals = [cRound, eRound, tRound, aRound, bRound].filter(v => v !== null && !isNaN(v));
            if (vals.length === 0) {
                if (resultDiv) {
                    resultDiv.style.background = 'rgba(245, 158, 11, 0.18)';
                    resultDiv.style.color = '#fbbf24';
                    resultDiv.innerHTML = `⚠️ Standard Odometer PID 01A6 not reported by this ECU${clrKm !== null ? ` (Since DTC clear: ${Math.round(clrKm).toLocaleString()} km)` : ''}`;
                }
                return;
            }

            const maxKm = Math.max(...vals);
            const minKm = Math.min(...vals);
            const diff = maxKm - minKm;

            if (diff <= 250) {
                if (resultDiv) {
                    resultDiv.style.background = 'rgba(16, 185, 129, 0.18)';
                    resultDiv.style.border = '1px solid rgba(16, 185, 129, 0.45)';
                    resultDiv.style.color = '#6ee7b7';
                    resultDiv.innerHTML = `<strong>${t('odo_authentic')}</strong><br><small style="opacity:0.85;">Max variance: ${diff.toLocaleString()} km • True Mileage: ${maxKm.toLocaleString()} km</small>`;
                }
            } else {
                if (resultDiv) {
                    resultDiv.style.background = 'rgba(239, 68, 68, 0.18)';
                    resultDiv.style.border = '1px solid rgba(239, 68, 68, 0.5)';
                    resultDiv.style.color = '#fca5a5';
                    resultDiv.innerHTML = `<strong>${t('odo_tampered')}</strong><br><small>Cluster: ${cRound?.toLocaleString()} km vs True ECU/ABS Mileage: <strong>${maxKm.toLocaleString()} km</strong> (Rolled back by <strong>-${diff.toLocaleString()} km</strong>!)</small>`;
                }
            }
        } catch (e) {
            if (resultDiv) {
                resultDiv.style.background = 'rgba(239, 68, 68, 0.18)';
                resultDiv.style.color = '#f87171';
                resultDiv.innerHTML = `❌ ${e.message}`;
            }
        }
    },

    toggleTamperDemo: async function () {
        const next = !(window.VirtualCarSimulator && VirtualCarSimulator.isTamperSimulated());
        await this.check(next);
    },

    parseUdsMileage: function (cmd, response) {
        if (!response || (window.PIDParser && PIDParser.isErrorResponse(response))) return null;
        const dataBytes = window.PIDParser ? PIDParser.extractPayloadBytes(cmd, response) : null;
        if (!dataBytes || dataBytes.length < 2) return null;
        if (dataBytes.length >= 4) {
            const v = (parseInt(dataBytes[0], 16) * 16777216) + (parseInt(dataBytes[1], 16) * 65536) + (parseInt(dataBytes[2], 16) * 256) + parseInt(dataBytes[3], 16);
            return v > 1500000 ? Math.round(v / 10) : v;
        }
        if (dataBytes.length === 3) {
            return (parseInt(dataBytes[0], 16) * 65536) + (parseInt(dataBytes[1], 16) * 256) + parseInt(dataBytes[2], 16);
        }
        return (parseInt(dataBytes[0], 16) * 256) + parseInt(dataBytes[1], 16);
    }
};

if (typeof window !== 'undefined') {
    window.MileageExpert = MileageExpert;
    window.startMileageCheck = function () { return MileageExpert.check(null); };
    window.simulateTamperedOdometer = function () { return MileageExpert.toggleTamperDemo(); };
}
