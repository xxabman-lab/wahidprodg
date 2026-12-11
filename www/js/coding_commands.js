/**
 * WahidProDG - DS5 Coding Commands (Async-safe UDS 22/2E)
 */

const WahidCodingDS5 = {
    backups: {},

    execute: async function (id, hexValue) {
        if (!window.OBDBridge || !OBDBridge.isConnected || !OBDBridge.isConnected()) {
            if (typeof showToast === 'function') {
                showToast('❌ غير متصل بالسيارة - اتصل بـ ELM327 أولاً', 'error');
            }
            return false;
        }

        if (window.SafetyChecker) {
            const check = window.SafetyChecker.canEnable('coding');
            if (!check.allowed) {
                if (window.WahidVoice) WahidVoice.speak('خطأ: لا يمكن التكويد والمحرك يعمل أو السيارة تتحرك!');
                if (typeof showToast === 'function') showToast(`⚠️ ${check.message}`, 'warning');
                return false;
            }
        }

        await this.backupValue(id);

        const command = `2E ${id} ${hexValue}`;
        console.log(`[DS5Coding] Sending: ${command}`);
        const resp = await OBDBridge.sendCommand(command);

        if (resp && (resp.includes('6E') || resp.includes('OK'))) {
            if (window.WahidVoice) WahidVoice.speak('تمت البرمجة بنجاح. يرجى إعادة تشغيل السيارة لتفعيل الإعدادات.');
            if (typeof showToast === 'function') showToast('✅ تمت البرمجة بنجاح', 'success');
            return true;
        } else {
            if (typeof showToast === 'function') showToast(`⚠️ استجابة الوحدة: ${resp || 'لا توجد استجابة'}`, 'warning');
            return false;
        }
    },

    backupValue: async function (id) {
        if (window.OBDBridge && OBDBridge.isConnected && OBDBridge.isConnected()) {
            const currentValue = await OBDBridge.sendCommand(`22 ${id}`);
            if (currentValue && !currentValue.includes('NO DATA') && !currentValue.includes('7F')) {
                this.backups[id] = currentValue;
                localStorage.setItem(`coding_backup_${id.replace(/\s/g, '')}`, currentValue);
                console.log(`[DS5Coding] Backed up ${id}: ${currentValue}`);
                return currentValue;
            }
        }
        return null;
    },

    restoreValue: async function (id) {
        const backup = this.backups[id] || localStorage.getItem(`coding_backup_${id.replace(/\s/g, '')}`);
        if (backup) {
            const bytes = backup.replace(/[^0-9A-Fa-f]/g, '').match(/.{2}/g);
            const payload = bytes && bytes.length > 3 ? bytes.slice(3).join(' ') : backup;
            return await this.execute(id, payload);
        }
        return false;
    },

    features: {
        autoMirrorFold: (enable) => WahidCodingDS5.execute('1A 05', enable ? '01' : '00'),
        welcomeLightDuration: (seconds = 60) => WahidCodingDS5.execute('20 F1', seconds.toString(16).toUpperCase().padStart(2, '0')),
        autoLock: (enable) => WahidCodingDS5.execute('05 DA', enable ? '01' : '00'),
        seatbeltAlarm: (enable) => {
            if (!enable && !confirm('⚠️ تحذير: تعطيل صفارة الحزام قد يؤثر على سلامتك. هل أنت متأكد؟')) return false;
            return WahidCodingDS5.execute('09 22', enable ? '01' : '00');
        },
        rearDRL: (enable) => WahidCodingDS5.execute('15 44', enable ? '01' : '00'),
        rearWiperReverse: (enable) => WahidCodingDS5.execute('08 BB', enable ? '01' : '00'),
        corneringLights: (enable) => WahidCodingDS5.execute('1D 02', enable ? '01' : '00'),
        autoWindowClose: (enable) => WahidCodingDS5.execute('05 BB', enable ? '01' : '00'),
        digitalSpeedo: (enable) => WahidCodingDS5.execute('21 A0', enable ? '01' : '00'),
        rainSensorSensitivity: (level) => {
            const levels = { low: '01', mid: '02', high: '03' };
            return WahidCodingDS5.execute('1A 44', levels[level] || '02');
        },
        autoRelock: (enable) => WahidCodingDS5.execute('05 DC', enable ? '01' : '00'),
        needleSweep: (enable) => WahidCodingDS5.execute('21 B0', enable ? '01' : '00'),
        emergencyBrakeFlash: (enable) => WahidCodingDS5.execute('15 50', enable ? '01' : '00')
    }
};

window.WahidCodingDS5 = WahidCodingDS5;
window.DS5Coding = WahidCodingDS5;
