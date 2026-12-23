/**
 * ==========================================================================
 * WahidProDG v6.3 | Multi-Manufacturer BCM, Keyless & Comfort Coding Tables
 * - Preserves 100% backward compatibility with WahidCodingDS5 / DS5Coding.
 * - Adds Universal Multi-Brand UDS 2E / 31 01 coding profiles for all 9
 *   global automotive platform families (covering all 112 brands).
 * ==========================================================================
 */

const UniversalCodingTables = {
    PSA: {
        family: 'PSA',
        label: 'PSA / Stellantis (Citroën DS5, Peugeot, DS, Opel, Fiat, Jeep, Alfa)',
        bcmName: 'PSA BSI2010 (CAN2010 Master)',
        keylessName: 'BSI2010 / ADML Hands-Free',
        bcmAddr: { tx: '752', rx: '652', altTx: '765', altRx: '76D' },
        keylessAddr: { tx: '752', rx: '652', altTx: '765', altRx: '76D' },
        doorAddrs: {
            FL: { tx: '752', rx: '652', name: 'BSI2010 Driver Window (FL)' },
            FR: { tx: '752', rx: '652', name: 'BSI2010 Pass Window (FR)' },
            RL: { tx: '752', rx: '652', name: 'BSI2010 Rear Left (RL)' },
            RR: { tx: '752', rx: '652', name: 'BSI2010 Rear Right (RR)' },
            SR: { tx: '752', rx: '652', name: 'BSI2010 Sunroof / Velum' }
        },
        gatewayWarning: { type: 'SGW', minYear: 2018, noteEn: 'Stellantis SGW (2018+): Connect SGW Bypass Cable or AutoAuth for live UDS 2E writes.', noteAr: 'بوابة حماية Stellantis SGW (2018+): استخدم كابل Bypass أو AutoAuth للكتابة المباشرة.', noteFr: 'Passerelle SGW Stellantis (2018+) : Câble Bypass ou AutoAuth requis pour écriture UDS 2E.' },
        dids: {
            globalWindowClose:  { did: '05 BB', on: '01', off: '00', note: 'BSI Fermeture globale vitres (Télécommande / ADML)' },
            handleComfortClose: { did: '05 BC', on: '01', off: '00', note: 'ADML Poignée fermeture vitres sans maintien long' },
            selectiveUnlock:    { did: '05 DF', on: '01', off: '00', note: '00=All Doors | 01=Driver Door Only (Déverrouillage sélectif)' },
            autoMirrorFold:     { did: '1A 05', on: '01', off: '00', note: 'Rétroviseurs rabattables auto au verrouillage' },
            autoLockDrive:      { did: '05 DA', on: '01', off: '00', note: 'Verrouillage auto en roulant (>10 km/h)' }
        },
        routines: {
            lockAll: '31 01 B0 01',
            unlockAll: '31 01 B0 02',
            unlockDriver: '31 01 B0 03',
            comfortRollUpAll: '31 01 05 01',
            calibrateAllWindows: '31 01 B0 30'
        }
    },
    VAG: {
        family: 'VAG',
        label: 'VAG Group (VW, Audi, Škoda, SEAT, Cupra, Porsche)',
        bcmName: 'Central Electrics BCM 09',
        keylessName: 'KESSY / Convenience 46',
        bcmAddr: { tx: '70E', rx: '778', altTx: '710', altRx: '77A' },
        keylessAddr: { tx: '710', rx: '77A', altTx: '70E', altRx: '778' },
        doorAddrs: {
            FL: { tx: '74A', rx: '7B4', name: 'J386 Driver Door (42)' },
            FR: { tx: '74B', rx: '7B5', name: 'J387 Pass Door (52)' },
            RL: { tx: '74C', rx: '7B6', name: 'J388 Rear Left (62)' },
            RR: { tx: '74D', rx: '7B7', name: 'J389 Rear Right (72)' },
            SR: { tx: '70E', rx: '778', name: 'J245 Sunroof (CA)' }
        },
        gatewayWarning: { type: 'SFD', minYear: 2020, noteEn: 'VAG SFD Protection (2020+ MQB Evo / MEB): SFD token unlock required on BCM 09.', noteAr: 'حماية VAG SFD (2020+): يتطلب فتح SFD على وحدة BCM 09 للكتابة.', noteFr: 'Protection SFD VAG (2020+) : Déverrouillage SFD requis sur BCM 09.' },
        dids: {
            globalWindowClose:  { did: '06 01', on: '01', off: '00', note: 'BCM 09 Komfortschließen über Funkfernbedienung (Comfort Close)' },
            handleComfortClose: { did: 'B0 21', on: '01', off: '00', note: 'KESSY Keyless Door Handle 1-Touch Comfort Closing' },
            selectiveUnlock:    { did: '06 02', on: '01', off: '00', note: '00=All Doors | 01=Single Door Opening (Einzeltüröffnung)' },
            autoMirrorFold:     { did: '06 05', on: '01', off: '00', note: 'Spiegelanklappen über Funk / KESSY' },
            autoLockDrive:      { did: '06 08', on: '01', off: '00', note: 'Auto-Lock at 15 km/h' }
        },
        routines: {
            lockAll: '31 01 B0 01',
            unlockAll: '31 01 B0 02',
            unlockDriver: '31 01 B0 03',
            comfortRollUpAll: '31 01 05 01',
            calibrateAllWindows: '31 01 B0 30'
        }
    },
    BMW: {
        family: 'BMW',
        label: 'BMW & MINI (FEM / BDC / CAS / FRM)',
        bcmName: 'FEM / BDC / FRM Gateway',
        keylessName: 'CAS / BDC Comfort Access',
        bcmAddr: { tx: '6F1', rx: '610' },
        keylessAddr: { tx: '6F1', rx: '640' },
        doorAddrs: {
            FL: { tx: '6F1', rx: '610', name: 'FEM/BDC Window FL' },
            FR: { tx: '6F1', rx: '610', name: 'FEM/BDC Window FR' },
            RL: { tx: '6F1', rx: '610', name: 'FEM/BDC Window RL' },
            RR: { tx: '6F1', rx: '610', name: 'FEM/BDC Window RR' },
            SR: { tx: '6F1', rx: '656', name: 'FZD Sunroof Module' }
        },
        gatewayWarning: null,
        dids: {
            globalWindowClose:  { did: '31 10', on: '01', off: '00', note: 'KOMFORTSCHLIESSUNG_FB (Zero-Delay Remote Comfort Close)' },
            handleComfortClose: { did: 'B0 21', on: '01', off: '00', note: 'KOMFORTSCHLIESSUNG_PA (Comfort Access Handle 0.0s Delay)' },
            selectiveUnlock:    { did: 'B0 22', on: '01', off: '00', note: '00=All Doors | 01=Driver Only (CAS/BDC Selective Unlock)' },
            autoMirrorFold:     { did: '31 11', on: '01', off: '00', note: 'ASP_BEIKLAPPEN_BEI_KOMFORTSCHLIESSEN' },
            autoLockDrive:      { did: '31 12', on: '01', off: '00', note: 'VERRIEGELN_AUT_AB_X_KMH' }
        },
        routines: {
            lockAll: '31 01 B0 01',
            unlockAll: '31 01 B0 02',
            unlockDriver: '31 01 B0 03',
            comfortRollUpAll: '31 01 05 01',
            calibrateAllWindows: '31 01 B0 30'
        }
    },
    Mercedes: {
        family: 'Mercedes',
        label: 'Mercedes-Benz & Smart (EIS / EZS + Front/Rear SAM + DMFL/DMFR)',
        bcmName: 'Front / Rear SAM + EIS',
        keylessName: 'EIS/EZS + KEYLESS-GO',
        bcmAddr: { tx: '765', rx: '76D' },
        keylessAddr: { tx: '755', rx: '75D' },
        doorAddrs: {
            FL: { tx: '744', rx: '74C', name: 'DMFL Driver Door' },
            FR: { tx: '745', rx: '74D', name: 'DMFR Pass Door' },
            RL: { tx: '746', rx: '74E', name: 'DMRL Rear Left' },
            RR: { tx: '747', rx: '74F', name: 'DMRR Rear Right' },
            SR: { tx: '765', rx: '76D', name: 'OCP Panoramic Roof' }
        },
        gatewayWarning: null,
        dids: {
            globalWindowClose:  { did: 'B0 20', on: '01', off: '00', note: 'SAM / DMFL Summer Convenience Close (Komfortschließung)' },
            handleComfortClose: { did: 'B0 21', on: '01', off: '00', note: 'KEYLESS-GO Handle Touch All-Window Close' },
            selectiveUnlock:    { did: 'B0 22', on: '01', off: '00', note: '00=Global Unlock | 01=Selective Driver Door Only' },
            autoMirrorFold:     { did: 'B0 23', on: '01', off: '00', note: 'DMFL/DMFR Auto-Fold Mirrors on Lock' },
            autoLockDrive:      { did: 'B0 24', on: '01', off: '00', note: 'EIS/SAM Auto Door Lock on Drive' }
        },
        routines: {
            lockAll: '31 01 B0 01',
            unlockAll: '31 01 B0 02',
            unlockDriver: '31 01 B0 03',
            comfortRollUpAll: '31 01 05 01',
            calibrateAllWindows: '31 01 B0 30'
        }
    },
    Renault: {
        family: 'Renault',
        label: 'Renault / Dacia / Nissan / Mitsubishi (UCH / BCM / HFM)',
        bcmName: 'UCH / BCM (745/765)',
        keylessName: 'Hands-Free Module (HFM)',
        bcmAddr: { tx: '745', rx: '765' },
        keylessAddr: { tx: '745', rx: '765', altTx: '743', altRx: '763' },
        doorAddrs: {
            FL: { tx: '745', rx: '765', name: 'UCH Window FL' },
            FR: { tx: '745', rx: '765', name: 'UCH Window FR' },
            RL: { tx: '745', rx: '765', name: 'UCH Window RL' },
            RR: { tx: '745', rx: '765', name: 'UCH Window RR' },
            SR: { tx: '745', rx: '765', name: 'UCH Sunroof' }
        },
        gatewayWarning: { type: 'SGW', minYear: 2018, noteEn: 'Renault/Nissan SGW (2018+): Use SGW Bypass adapter for UCH/HFM coding.', noteAr: 'بوابة Renault SGW (2018+): يلزم وصلة Bypass لكتابة تكويد UCH/HFM.', noteFr: 'Passerelle SGW Renault (2018+) : Adaptateur Bypass requis pour UCH/HFM.' },
        dids: {
            globalWindowClose:  { did: 'B0 20', on: '01', off: '00', note: 'UCH Super-Lock / Fermeture auto des 4 vitres' },
            handleComfortClose: { did: 'B0 21', on: '01', off: '00', note: 'HFM Carte Mains-Libres Fermeture Vitres à l’éloignement' },
            selectiveUnlock:    { did: 'B0 22', on: '01', off: '00', note: '00=Toutes Portes | 01=Porte Conducteur Seule' },
            autoMirrorFold:     { did: 'B0 23', on: '01', off: '00', note: 'Rabattement Rétros Auto UCH' },
            autoLockDrive:      { did: 'B0 24', on: '01', off: '00', note: 'CAR (Condamnation Auto en Roulant)' }
        },
        routines: {
            lockAll: '31 01 B0 01',
            unlockAll: '31 01 B0 02',
            unlockDriver: '31 01 B0 03',
            comfortRollUpAll: '31 01 05 01',
            calibrateAllWindows: '31 01 B0 30'
        }
    },
    Toyota: {
        family: 'Toyota',
        label: 'Toyota & Lexus (Main Body ECU / Smart Key Certification 750/758)',
        bcmName: 'Main Body ECU (MPX)',
        keylessName: 'Smart Key Certification ECU',
        bcmAddr: { tx: '750', rx: '758' },
        keylessAddr: { tx: '750', rx: '758' },
        doorAddrs: {
            FL: { tx: '750', rx: '758', name: 'Main Body Power Window FL' },
            FR: { tx: '750', rx: '758', name: 'Main Body Power Window FR' },
            RL: { tx: '750', rx: '758', name: 'Main Body Power Window RL' },
            RR: { tx: '750', rx: '758', name: 'Main Body Power Window RR' },
            SR: { tx: '750', rx: '758', name: 'Sliding Roof ECU' }
        },
        gatewayWarning: null,
        dids: {
            globalWindowClose:  { did: 'B0 20', on: '01', off: '00', note: 'Techstream Wireless Power Window Up (All Windows + Moonroof)' },
            handleComfortClose: { did: 'B0 21', on: '01', off: '00', note: 'Smart Entry Door Handle Lock Auto Window Up' },
            selectiveUnlock:    { did: 'B0 22', on: '01', off: '00', note: '00=All Doors | 01=2-Step Driver Door Only' },
            autoMirrorFold:     { did: 'B0 23', on: '01', off: '00', note: 'Auto Retractable Mirrors Linked to Door Lock' },
            autoLockDrive:      { did: 'B0 24', on: '01', off: '00', note: 'Speed-Linked / Shift-P Auto Door Lock' }
        },
        routines: {
            lockAll: '31 01 B0 01',
            unlockAll: '31 01 B0 02',
            unlockDriver: '31 01 B0 03',
            comfortRollUpAll: '31 01 05 01',
            calibrateAllWindows: '31 01 B0 30'
        }
    },
    Ford: {
        family: 'Ford',
        label: 'Ford / Lincoln / JLR (BCMii 726/72E • DDM 740/748 • PDM 741/749)',
        bcmName: 'BCMii (726/72E)',
        keylessName: 'RFA / Keyless Entry (731/739)',
        bcmAddr: { tx: '726', rx: '72E' },
        keylessAddr: { tx: '731', rx: '739', altTx: '726', altRx: '72E' },
        doorAddrs: {
            FL: { tx: '740', rx: '748', name: 'DDM Driver Door (740)' },
            FR: { tx: '741', rx: '749', name: 'PDM Pass Door (741)' },
            RL: { tx: '726', rx: '72E', name: 'BCMii Rear Left' },
            RR: { tx: '726', rx: '72E', name: 'BCMii Rear Right' },
            SR: { tx: '726', rx: '72E', name: 'BCMii Sunroof' }
        },
        gatewayWarning: null,
        dids: {
            globalWindowClose:  { did: '72 61', on: '01', off: '00', note: 'BCMii + DDM/PDM Global Close (As-Built 726-17 / 740-05)' },
            handleComfortClose: { did: 'B0 21', on: '01', off: '00', note: 'Intelligent Access Handle Touch Global Close' },
            selectiveUnlock:    { did: 'B0 22', on: '01', off: '00', note: '00=All Doors | 01=Two-Stage Driver Unlock' },
            autoMirrorFold:     { did: '74 03', on: '01', off: '00', note: 'DDM/PDM Lincoln-Style Auto-Fold Mirrors' },
            autoLockDrive:      { did: '72 62', on: '01', off: '00', note: 'BCMii Auto-Lock at 20 km/h' }
        },
        routines: {
            lockAll: '31 01 B0 01',
            unlockAll: '31 01 B0 02',
            unlockDriver: '31 01 B0 03',
            comfortRollUpAll: '31 01 05 01',
            calibrateAllWindows: '31 01 B0 30'
        }
    },
    Hyundai: {
        family: 'Hyundai',
        label: 'Hyundai / Kia / Genesis (BCM / IBU 7A0/7A8 • SMK 7A5/7AD)',
        bcmName: 'BCM / IBU (7A0/7A8)',
        keylessName: 'SMK Smart Key (7A5/7AD)',
        bcmAddr: { tx: '7A0', rx: '7A8' },
        keylessAddr: { tx: '7A5', rx: '7AD' },
        doorAddrs: {
            FL: { tx: '7A0', rx: '7A8', name: 'IBU Safety Window FL' },
            FR: { tx: '7A0', rx: '7A8', name: 'IBU Safety Window FR' },
            RL: { tx: '7A0', rx: '7A8', name: 'IBU Safety Window RL' },
            RR: { tx: '7A0', rx: '7A8', name: 'IBU Safety Window RR' },
            SR: { tx: '7A0', rx: '7A8', name: 'IBU Panorama Roof' }
        },
        gatewayWarning: null,
        dids: {
            globalWindowClose:  { did: 'B0 20', on: '01', off: '00', note: 'IBU Remote Safety Power Window Close' },
            handleComfortClose: { did: 'B0 21', on: '01', off: '00', note: 'SMK Door Handle Button Auto Window Roll-Up' },
            selectiveUnlock:    { did: 'B0 22', on: '01', off: '00', note: '00=All Doors | 01=Two-Press Driver Door Unlock' },
            autoMirrorFold:     { did: 'B0 23', on: '01', off: '00', note: 'Welcome Mirror Auto Fold/Unfold' },
            autoLockDrive:      { did: 'B0 24', on: '01', off: '00', note: 'Auto Door Lock on Speed / Shift' }
        },
        routines: {
            lockAll: '31 01 B0 01',
            unlockAll: '31 01 B0 02',
            unlockDriver: '31 01 B0 03',
            comfortRollUpAll: '31 01 05 01',
            calibrateAllWindows: '31 01 B0 30'
        }
    },
    GM: {
        family: 'GM',
        label: 'GM (Chevrolet, GMC, Cadillac) • GMLAN / UDS (241/641)',
        bcmName: 'GMLAN BCM (241/641)',
        keylessName: 'PEPS / RCDLR Passive Entry',
        bcmAddr: { tx: '241', rx: '641' },
        keylessAddr: { tx: '241', rx: '641' },
        doorAddrs: {
            FL: { tx: '241', rx: '641', name: 'DDM / BCM FL' },
            FR: { tx: '241', rx: '641', name: 'PDM / BCM FR' },
            RL: { tx: '241', rx: '641', name: 'BCM RL' },
            RR: { tx: '241', rx: '641', name: 'BCM RR' },
            SR: { tx: '241', rx: '641', name: 'BCM Sunroof' }
        },
        gatewayWarning: null,
        dids: {
            globalWindowClose:  { did: 'B0 20', on: '01', off: '00', note: 'GM Remote Express-Up All Windows' },
            handleComfortClose: { did: 'B0 21', on: '01', off: '00', note: 'PEPS Passive Lock Window Roll-Up' },
            selectiveUnlock:    { did: 'B0 22', on: '01', off: '00', note: '00=All Doors | 01=Driver Door First' },
            autoMirrorFold:     { did: 'B0 23', on: '01', off: '00', note: 'Remote Auto-Fold Mirrors' },
            autoLockDrive:      { did: 'B0 24', on: '01', off: '00', note: 'Auto Lock on Shift Out of Park' }
        },
        routines: {
            lockAll: '31 01 B0 01',
            unlockAll: '31 01 B0 02',
            unlockDriver: '31 01 B0 03',
            comfortRollUpAll: '31 01 05 01',
            calibrateAllWindows: '31 01 B0 30'
        }
    },
    Generic: {
        family: 'Generic',
        label: 'Honda / Acura / Mazda / Subaru / Volvo / Chinese EV & Global UDS (760/768)',
        bcmName: 'MICU / Universal UDS BCM (760/768)',
        keylessName: 'Smart Entry / Keyless Access (760/768)',
        bcmAddr: { tx: '760', rx: '768' },
        keylessAddr: { tx: '760', rx: '768' },
        doorAddrs: {
            FL: { tx: '760', rx: '768', name: 'Body ECU Window FL' },
            FR: { tx: '760', rx: '768', name: 'Body ECU Window FR' },
            RL: { tx: '760', rx: '768', name: 'Body ECU Window RL' },
            RR: { tx: '760', rx: '768', name: 'Body ECU Window RR' },
            SR: { tx: '760', rx: '768', name: 'Body ECU Sunroof' }
        },
        gatewayWarning: null,
        dids: {
            globalWindowClose:  { did: 'B0 20', on: '01', off: '00', note: 'Global Remote Comfort Window Roll-Up (UDS 2E)' },
            handleComfortClose: { did: 'B0 21', on: '01', off: '00', note: 'Keyless Door Handle Auto Window Close' },
            selectiveUnlock:    { did: 'B0 22', on: '01', off: '00', note: '00=All Doors | 01=Driver Door Only' },
            autoMirrorFold:     { did: 'B0 23', on: '01', off: '00', note: 'Auto Power-Folding Mirrors' },
            autoLockDrive:      { did: 'B0 24', on: '01', off: '00', note: 'Speed Auto-Lock' }
        },
        routines: {
            lockAll: '31 01 B0 01',
            unlockAll: '31 01 B0 02',
            unlockDriver: '31 01 B0 03',
            comfortRollUpAll: '31 01 05 01',
            calibrateAllWindows: '31 01 B0 30'
        }
    }
};

function getUniversalCodingProfile(overrideFamily = 'AUTO') {
    if (overrideFamily && overrideFamily !== 'AUTO' && UniversalCodingTables[overrideFamily]) {
        return UniversalCodingTables[overrideFamily];
    }
    const fam = window.OBDBridge && typeof OBDBridge.resolveBrandFamily === 'function'
        ? OBDBridge.resolveBrandFamily(window.lastVehicleInfo)
        : 'Generic';
    return UniversalCodingTables[fam] || UniversalCodingTables.Generic;
}

const WahidCodingDS5 = {
    backups: {},

    execute: async function (id, hexValue, customAddr = null, brandFamily = null) {
        if (!window.OBDBridge || !OBDBridge.isConnected || !OBDBridge.isConnected()) {
            if (typeof window.ensureInteractiveConnection === 'function') {
                await window.ensureInteractiveConnection(true);
            } else {
                if (typeof showToast === 'function') showToast('❌ Connect OBD-II / Simulator first', 'error');
                return false;
            }
        }

        if (window.SafetyChecker) {
            const check = window.SafetyChecker.canEnable('coding');
            if (!check.allowed) {
                if (typeof showToast === 'function') showToast(`⚠️ ${check.message}`, 'warning');
                return false;
            }
        }

        const profile = getUniversalCodingProfile(brandFamily || 'AUTO');
        const target = customAddr || profile.bcmAddr;

        await this.backupValue(id, target);

        const command = `2E ${id} ${hexValue}`;
        console.log(`[UniversalCoding] ${profile.family} (${target.tx}/${target.rx}) -> ${command}`);
        if (OBDBridge.unlockSecurityAccess) {
            await OBDBridge.unlockSecurityAccess(target.tx, target.rx, profile.family);
        }
        const resp = OBDBridge.sendToECU
            ? await OBDBridge.sendToECU(target.tx, target.rx, command, 4500)
            : await OBDBridge.sendCommand(command);

        if (resp && (resp.includes('6E') || resp.includes('OK'))) {
            if (typeof showToast === 'function') showToast(`✅ UDS 2E ${id} ${hexValue} (${profile.family} ${target.tx})`, 'success');
            return { ok: true, tx: target.tx, rx: target.rx, command, response: resp };
        }
        if (typeof showToast === 'function') showToast(`⚠️ ECU Response: ${resp || 'NO DATA'}`, 'warning');
        return { ok: false, tx: target.tx, rx: target.rx, command, response: resp || 'NO DATA' };
    },

    backupValue: async function (id, customAddr = null) {
        if (window.OBDBridge && OBDBridge.isConnected && OBDBridge.isConnected()) {
            const currentValue = customAddr && OBDBridge.sendToECU
                ? await OBDBridge.sendToECU(customAddr.tx, customAddr.rx, `22 ${id}`, 2500)
                : await OBDBridge.sendCommand(`22 ${id}`);
            if (currentValue && !currentValue.includes('NO DATA') && !currentValue.includes('7F')) {
                this.backups[id] = currentValue;
                try { localStorage.setItem(`coding_backup_${id.replace(/\s/g, '')}`, currentValue); } catch (_) {}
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
            if (!enable && !confirm('⚠️ Disable seatbelt chime warning?')) return false;
            return WahidCodingDS5.execute('09 22', enable ? '01' : '00');
        },
        rearDRL: (enable) => WahidCodingDS5.execute('15 44', enable ? '01' : '00'),
        rearWiperReverse: (enable) => WahidCodingDS5.execute('08 BB', enable ? '01' : '00'),
        corneringLights: (enable) => WahidCodingDS5.execute('1D 02', enable ? '01' : '00'),
        autoWindowClose: (enable) => {
            const p = getUniversalCodingProfile('AUTO');
            const d = p.dids.globalWindowClose;
            return WahidCodingDS5.execute(d.did, enable ? d.on : d.off, p.bcmAddr, p.family);
        },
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

window.UniversalCodingTables = UniversalCodingTables;
window.getUniversalCodingProfile = getUniversalCodingProfile;
window.WahidCodingDS5 = WahidCodingDS5;
window.DS5Coding = WahidCodingDS5;
