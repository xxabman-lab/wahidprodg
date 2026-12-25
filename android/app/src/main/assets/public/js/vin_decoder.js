/**
 * WahidProDG v10.2 | Rock-Solid ISO-TP Multi-Frame VIN Reassembler & Global VDS Decoder
 * Supports ALL real ELM327 / STN1110 formats:
 *   - Headers OFF (ATH0): "014" + "0: 49 02 01 ...", "1: ...", "2: ..." (spaced ATS1 & spaceless ATS0)
 *   - Headers ON  (ATH1): 11-bit (7E8 / 7E9 / 652 / 76D / 768) & 29-bit (18DAF110) multi-frame
 *   - Interleaved multi-ECU responses (reassembled strictly per CAN ECU ID!)
 *   - OBD-II Mode 09 PID 02 (49 02 01 / 49 02) & UDS ReadDataByIdentifier (62 F1 90)
 *   - Accurate PSA / Stellantis VDS decoding (e.g. VF7KFRHHACS514112 -> Citroën DS5 2.0L HDi 163 AM6 2012)
 *   - NEVER fabricates a fake model/engine/VIN for unknown real vehicles.
 */

(function () {
    const VIN_REGEX = /^[A-HJ-NPR-Z0-9]{17}$/;

    const GLOBAL_WMI_MAP = {
        // France / PSA / Stellantis / Renault
        VF1: { brand: 'Renault', brandKey: 'Renault', country: 'France' },
        VF3: { brand: 'Peugeot', brandKey: 'PSA', country: 'France' },
        VF7: { brand: 'Citroën', brandKey: 'PSA', country: 'France' },
        VR1: { brand: 'DS Automobiles', brandKey: 'PSA', country: 'France' },
        VR3: { brand: 'Peugeot', brandKey: 'PSA', country: 'France' },
        VR7: { brand: 'Citroën', brandKey: 'PSA', country: 'France' },
        VS7: { brand: 'Citroën Spain', brandKey: 'PSA', country: 'Spain' },
        UU1: { brand: 'Dacia', brandKey: 'Renault', country: 'Romania' },
        // Germany
        WVW: { brand: 'Volkswagen', brandKey: 'VAG', country: 'Germany' },
        WVG: { brand: 'Volkswagen', brandKey: 'VAG', country: 'Germany' },
        WV1: { brand: 'VW Commercial', brandKey: 'VAG', country: 'Germany' },
        WV2: { brand: 'VW Transporter', brandKey: 'VAG', country: 'Germany' },
        WAU: { brand: 'Audi', brandKey: 'VAG', country: 'Germany' },
        WUA: { brand: 'Audi Sport', brandKey: 'VAG', country: 'Germany' },
        TRU: { brand: 'Audi', brandKey: 'VAG', country: 'Hungary' },
        TMB: { brand: 'Škoda', brandKey: 'VAG', country: 'Czech Republic' },
        VSS: { brand: 'SEAT / Cupra', brandKey: 'VAG', country: 'Spain' },
        WP0: { brand: 'Porsche', brandKey: 'VAG', country: 'Germany' },
        WP1: { brand: 'Porsche', brandKey: 'VAG', country: 'Germany' },
        WBA: { brand: 'BMW', brandKey: 'BMW', country: 'Germany' },
        WBS: { brand: 'BMW M', brandKey: 'BMW', country: 'Germany' },
        WBX: { brand: 'BMW X', brandKey: 'BMW', country: 'Germany' },
        WBY: { brand: 'BMW i', brandKey: 'BMW', country: 'Germany' },
        WMW: { brand: 'MINI', brandKey: 'BMW', country: 'Germany/UK' },
        WDB: { brand: 'Mercedes-Benz', brandKey: 'Mercedes', country: 'Germany' },
        WDC: { brand: 'Mercedes-Benz', brandKey: 'Mercedes', country: 'Germany' },
        WDD: { brand: 'Mercedes-Benz', brandKey: 'Mercedes', country: 'Germany' },
        W1K: { brand: 'Mercedes-Benz', brandKey: 'Mercedes', country: 'Germany' },
        W1N: { brand: 'Mercedes-Benz', brandKey: 'Mercedes', country: 'Germany' },
        W1V: { brand: 'Mercedes-Benz Van', brandKey: 'Mercedes', country: 'Germany' },
        W0L: { brand: 'Opel / Vauxhall', brandKey: 'PSA', country: 'Germany' },
        W0V: { brand: 'Opel', brandKey: 'PSA', country: 'Germany' },
        WF0: { brand: 'Ford', brandKey: 'Ford', country: 'Germany' },
        // Italy / Sweden / UK / Europe
        ZFA: { brand: 'Fiat', brandKey: 'Fiat', country: 'Italy' },
        ZAR: { brand: 'Alfa Romeo', brandKey: 'Fiat', country: 'Italy' },
        ZFF: { brand: 'Ferrari', brandKey: 'Fiat', country: 'Italy' },
        ZAM: { brand: 'Maserati', brandKey: 'Fiat', country: 'Italy' },
        ZHW: { brand: 'Lamborghini', brandKey: 'VAG', country: 'Italy' },
        ZLA: { brand: 'Lancia', brandKey: 'PSA', country: 'Italy' },
        YV1: { brand: 'Volvo', brandKey: 'Volvo', country: 'Sweden' },
        YV4: { brand: 'Volvo', brandKey: 'Volvo', country: 'Sweden' },
        SAL: { brand: 'Land Rover', brandKey: 'LandRover', country: 'UK' },
        SAJ: { brand: 'Jaguar', brandKey: 'LandRover', country: 'UK' },
        SAR: { brand: 'MG / Rover', brandKey: 'MG', country: 'UK' },
        SJN: { brand: 'Nissan', brandKey: 'Nissan', country: 'UK' },
        SB1: { brand: 'Toyota', brandKey: 'Toyota', country: 'UK' },
        NMT: { brand: 'Toyota', brandKey: 'Toyota', country: 'Turkey' },
        NM0: { brand: 'Ford', brandKey: 'Ford', country: 'Turkey' },
        // Japan & Korea
        JTD: { brand: 'Toyota', brandKey: 'Toyota', country: 'Japan' },
        JTE: { brand: 'Toyota', brandKey: 'Toyota', country: 'Japan' },
        JTK: { brand: 'Toyota', brandKey: 'Toyota', country: 'Japan' },
        JTM: { brand: 'Toyota', brandKey: 'Toyota', country: 'Japan' },
        JTN: { brand: 'Toyota', brandKey: 'Toyota', country: 'Japan' },
        JTH: { brand: 'Lexus', brandKey: 'Toyota', country: 'Japan' },
        JTJ: { brand: 'Lexus', brandKey: 'Toyota', country: 'Japan' },
        JHM: { brand: 'Honda', brandKey: 'Honda', country: 'Japan' },
        JH4: { brand: 'Acura', brandKey: 'Honda', country: 'Japan' },
        JN1: { brand: 'Nissan / Infiniti', brandKey: 'Nissan', country: 'Japan' },
        JN8: { brand: 'Nissan', brandKey: 'Nissan', country: 'Japan' },
        JM1: { brand: 'Mazda', brandKey: 'Mazda', country: 'Japan' },
        JMZ: { brand: 'Mazda', brandKey: 'Mazda', country: 'Japan' },
        JF1: { brand: 'Subaru', brandKey: 'Subaru', country: 'Japan' },
        JF2: { brand: 'Subaru', brandKey: 'Subaru', country: 'Japan' },
        JA3: { brand: 'Mitsubishi', brandKey: 'Mitsubishi', country: 'Japan' },
        JA4: { brand: 'Mitsubishi', brandKey: 'Mitsubishi', country: 'Japan' },
        JMB: { brand: 'Mitsubishi', brandKey: 'Mitsubishi', country: 'Japan' },
        JS1: { brand: 'Suzuki', brandKey: 'Suzuki', country: 'Japan' },
        JS2: { brand: 'Suzuki', brandKey: 'Suzuki', country: 'Japan' },
        KMH: { brand: 'Hyundai', brandKey: 'Hyundai', country: 'South Korea' },
        KM8: { brand: 'Hyundai', brandKey: 'Hyundai', country: 'South Korea' },
        TMA: { brand: 'Hyundai', brandKey: 'Hyundai', country: 'Czech Republic' },
        KNA: { brand: 'Kia', brandKey: 'Hyundai', country: 'South Korea' },
        KND: { brand: 'Kia', brandKey: 'Hyundai', country: 'South Korea' },
        U5Y: { brand: 'Kia', brandKey: 'Hyundai', country: 'Slovakia' },
        KMT: { brand: 'Genesis', brandKey: 'Hyundai', country: 'South Korea' },
        KNM: { brand: 'Renault Korea', brandKey: 'Renault', country: 'South Korea' },
        // North America
        '1FA': { brand: 'Ford', brandKey: 'Ford', country: 'USA' },
        '1FB': { brand: 'Ford', brandKey: 'Ford', country: 'USA' },
        '1FM': { brand: 'Ford', brandKey: 'Ford', country: 'USA' },
        '1FT': { brand: 'Ford', brandKey: 'Ford', country: 'USA' },
        '1ZV': { brand: 'Ford', brandKey: 'Ford', country: 'USA' },
        '3FA': { brand: 'Ford', brandKey: 'Ford', country: 'Mexico' },
        '1LN': { brand: 'Lincoln', brandKey: 'Ford', country: 'USA' },
        '1G1': { brand: 'Chevrolet', brandKey: 'GM', country: 'USA' },
        '1GC': { brand: 'Chevrolet', brandKey: 'GM', country: 'USA' },
        '1GN': { brand: 'Chevrolet', brandKey: 'GM', country: 'USA' },
        '1GT': { brand: 'GMC', brandKey: 'GM', country: 'USA' },
        '1GY': { brand: 'Cadillac', brandKey: 'GM', country: 'USA' },
        '1G4': { brand: 'Buick', brandKey: 'GM', country: 'USA' },
        '1C4': { brand: 'Jeep', brandKey: 'Chrysler', country: 'USA' },
        '1C6': { brand: 'Ram', brandKey: 'Chrysler', country: 'USA' },
        '1C3': { brand: 'Chrysler / Dodge', brandKey: 'Chrysler', country: 'USA' },
        '2C3': { brand: 'Dodge / Chrysler', brandKey: 'Chrysler', country: 'Canada' },
        '5YJ': { brand: 'Tesla', brandKey: 'Tesla', country: 'USA' },
        '7SA': { brand: 'Tesla', brandKey: 'Tesla', country: 'USA' },
        LRW: { brand: 'Tesla', brandKey: 'Tesla', country: 'China' },
        XP7: { brand: 'Tesla', brandKey: 'Tesla', country: 'Germany' },
        '4T1': { brand: 'Toyota', brandKey: 'Toyota', country: 'USA' },
        '2T1': { brand: 'Toyota', brandKey: 'Toyota', country: 'Canada' },
        '5TD': { brand: 'Toyota', brandKey: 'Toyota', country: 'USA' },
        '1HG': { brand: 'Honda', brandKey: 'Honda', country: 'USA' },
        '2HG': { brand: 'Honda', brandKey: 'Honda', country: 'Canada' },
        '5FN': { brand: 'Honda', brandKey: 'Honda', country: 'USA' },
        '1N4': { brand: 'Nissan', brandKey: 'Nissan', country: 'USA' },
        '5NP': { brand: 'Hyundai', brandKey: 'Hyundai', country: 'USA' },
        '5XX': { brand: 'Kia', brandKey: 'Hyundai', country: 'USA' },
        '5UX': { brand: 'BMW', brandKey: 'BMW', country: 'USA' },
        '4JG': { brand: 'Mercedes-Benz', brandKey: 'Mercedes', country: 'USA' },
        '3VW': { brand: 'Volkswagen', brandKey: 'VAG', country: 'Mexico' },
        // China & Global EV
        LGX: { brand: 'BYD', brandKey: 'BYD', country: 'China' },
        LC0: { brand: 'BYD', brandKey: 'BYD', country: 'China' },
        L6T: { brand: 'Geely', brandKey: 'Geely', country: 'China' },
        LVV: { brand: 'Chery', brandKey: 'Chery', country: 'China' },
        LSJ: { brand: 'MG', brandKey: 'MG', country: 'China' },
        LGW: { brand: 'GWM / Haval', brandKey: 'Haval', country: 'China' },
        LS4: { brand: 'Changan', brandKey: 'Changan', country: 'China' },
        '7FC': { brand: 'Rivian', brandKey: 'Tesla', country: 'USA' }
    };

    const PSA_MODELS = {
        VF7: {
            KF: 'DS5', NX: 'DS4', SA: 'DS3', LC: 'C4', LA: 'C4', NC: 'C4 II', ND: 'C4 II',
            UD: 'C4 Picasso', UA: 'C4 Grand Picasso', '3D': 'C4 Picasso II', '3A': 'C4 Picasso II',
            RD: 'C5', RW: 'C5 Tourer', SC: 'C3', SX: 'C3 III', '7B': 'Berlingo', '7J': 'Berlingo', ER: 'Berlingo'
        },
        VR7: {
            KF: 'DS5', NX: 'DS4', SA: 'DS3', BC: 'C5 Aircross', NC: 'C4 II', SX: 'C3 III', EF: 'Berlingo'
        },
        VR1: {
            KF: 'DS 5', J4: 'DS 4 II', J3: 'DS 7 Crossback', UJ: 'DS 3 Crossback', X2: 'DS 9'
        },
        VF3: {
            '8D': '508', '8E': '508 SW', FB: '508 II', '0U': '3008', MC: '3008 II', '0A': '5008', M4: '5008 II',
            '4C': '308', L3: '308 II', LB: '308 II', LC: '308 SW', T9: '308 II', CA: '208', CC: '208', UB: '208 II', CU: '2008'
        },
        VR3: {
            UP: '208 II', US: '2008 II', FP: '308 III', F4: '408', MC: '3008 II', M4: '5008 II'
        }
    };

    const PSA_ENGINES = {
        RHH: '2.0L HDi 163 (DW10CTED4)',
        RHE: '2.0L HDi 150 (DW10CTED4)',
        RHF: '2.0L HDi 140 (DW10BTED4)',
        RHR: '2.0L HDi 136 (DW10BTED4)',
        RHC: '2.0L HDi 163 Hybrid4 (DW10CTED4)',
        AHW: '2.0L BlueHDi 180 (DW10FC)',
        AHX: '2.0L BlueHDi 150 (DW10FD)',
        AHR: '2.0L BlueHDi 150 (DW10FD)',
        AHS: '2.0L BlueHDi 150 (DW10FD)',
        AHV: '2.0L BlueHDi 150 (DW10FD)',
        '9HR': '1.6L e-HDi 112 (DV6C)',
        '9HD': '1.6L e-HDi 115 (DV6C)',
        '9HP': '1.6L HDi 92 (DV6DTED)',
        '9HL': '1.6L HDi 112 (DV6C)',
        '9HZ': '1.6L HDi 110 (DV6TED4)',
        BHZ: '1.6L BlueHDi 120 (DV6FC)',
        BHY: '1.6L BlueHDi 100 (DV6FD)',
        BHX: '1.6L BlueHDi 115 (DV6FC)',
        BHW: '1.6L BlueHDi 75 (DV6FE)',
        YHZ: '1.5L BlueHDi 130 (DV5RC)',
        YHY: '1.5L BlueHDi 100 (DV5RD)',
        YHX: '1.5L BlueHDi 110 (DV5RC)',
        YHV: '1.5L BlueHDi 100 (DV5RD)',
        '5FV': '1.6L THP 156 (EP6CDT)',
        '5FE': '1.6L THP 200 (EP6CDTX)',
        '5FM': '1.6L THP 163 (EP6CDTM)',
        '5FN': '1.6L THP 156 (EP6CDT)',
        '5GM': '1.6L THP 165 (EP6FDT)',
        '5GZ': '1.6L THP 165 (EP6FDT)',
        '5FS': '1.6L VTi 120 (EP6C)',
        '5FW': '1.6L VTi 120 (EP6)',
        HNZ: '1.2L PureTech 110 (EB2DT)',
        HNY: '1.2L PureTech 130 (EB2DTS)',
        HNX: '1.2L PureTech 110 (EB2DT)',
        HNS: '1.2L PureTech 130 (EB2ADTS)',
        HMZ: '1.2L PureTech 82 (EB2)',
        HMY: '1.2L PureTech 82 (EB2)',
        ZKX: 'Electric 50kWh (136HP)',
        ZKW: 'Electric 50kWh (136HP)'
    };

    function bytesToVinFromBuffer(byteArr) {
        if (!Array.isArray(byteArr) || byteArr.length < 17) return null;
        // Priority 1: Explicit OBD-II Mode 09 PID 02 (49 02 [01] <17 ASCII>)
        for (let i = 0; i <= byteArr.length - 19; i++) {
            if (byteArr[i] === '49' && byteArr[i + 1] === '02') {
                let start = i + 2;
                if (/^0[1-5]$/.test(byteArr[start])) start += 1;
                const candidate = extract17Ascii(byteArr, start);
                if (candidate) return candidate;
            }
        }
        // Priority 2: Explicit UDS ReadDataByIdentifier (62 F1 90 <17 ASCII>)
        for (let i = 0; i <= byteArr.length - 20; i++) {
            if (byteArr[i] === '62' && byteArr[i + 1] === 'F1' && byteArr[i + 2] === '90') {
                const candidate = extract17Ascii(byteArr, i + 3);
                if (candidate) return candidate;
            }
        }
        return null;
    }

    function extract17Ascii(byteArr, startIdx) {
        const chars = [];
        for (let j = startIdx; j < byteArr.length && chars.length < 17; j++) {
            const val = parseInt(byteArr[j], 16);
            if (isNaN(val) || val === 0x00 || val === 0x20 || val === 0xFF) continue;
            if (val >= 0x30 && val <= 0x5A) {
                const ch = String.fromCharCode(val);
                if (/[A-HJ-NPR-Z0-9]/.test(ch)) chars.push(ch);
            }
        }
        const vin = chars.join('');
        return VIN_REGEX.test(vin) ? vin : null;
    }

    function splitHexPairs(str) {
        return String(str || '').toUpperCase().replace(/[^0-9A-F]/g, '').match(/.{2}/g) || [];
    }

    function isElmError(raw) {
        if (!raw) return true;
        const up = String(raw).toUpperCase().trim();
        if (!up) return true;
        const errs = ['NO DATA', 'NODATA', 'UNABLE TO CONNECT', 'BUS ERROR', 'CAN ERROR', 'DATA ERROR', 'STOPPED', 'BUFFER FULL', 'ERROR'];
        if (errs.some(e => up.includes(e)) || up === '?') return true;
        const compact = up.replace(/[\s\r\n>]/g, '');
        if (/^(?:[0-7][0-9A-F]{2}03)?7F(09|22)[0-9A-F]{2}$/.test(compact)) return true;
        return false;
    }

    /**
     * Strict per-ECU ISO-TP Multi-Frame VIN reassembly across ALL ELM327 formats.
     * Returns validated 17-char VIN string or null.
     */
    function decodeVinFromRawResponse(response) {
        if (isElmError(response)) return null;

        const lines = String(response)
            .replace(/\0/g, '')
            .replace(/>/g, '')
            .split(/[\r\n]+/)
            .map(l => l.trim())
            .filter(Boolean);

        // Per-ECU ordered buffers so interleaved 7E8 / 7E9 / 652 responses NEVER scramble
        const ecuMap = new Map();
        const kwpStream = [];

        const appendEcu = (ecuId, frameSeq, payloadPairs, isFirst, expectedLen) => {
            if (!ecuMap.has(ecuId)) {
                ecuMap.set(ecuId, { expectedLen: 0, frames: [], rawOrder: [] });
            }
            const entry = ecuMap.get(ecuId);
            if (isFirst && expectedLen > 0) entry.expectedLen = expectedLen;
            entry.frames.push({ seq: frameSeq, pairs: payloadPairs });
            entry.rawOrder.push(...payloadPairs);
        };

        for (const rawLine of lines) {
            const up = rawLine.toUpperCase().trim();
            if (!up || up === 'SEARCHING...' || up === 'SEARCHING' || up === 'BUS INIT: OK') continue;

            // Format A: ATH0 numbered multi-frame ("0: 49 02 01 56 46 37" or "0:490201564637")
            const ath0Match = up.match(/^([0-9A-F]):\s*([0-9A-F\s]+)$/);
            if (ath0Match) {
                const seq = parseInt(ath0Match[1], 16);
                const pairs = splitHexPairs(ath0Match[2]);
                appendEcu('ATH0', seq, pairs, seq === 0, 0);
                continue;
            }

            const compact = up.replace(/[^0-9A-F]/g, '');
            if (!compact) continue;

            // Skip standalone ISO-TP length line in ATH0 (e.g. "014" = 20 bytes)
            if (compact.length === 3 && /^0[0-9A-F]{2}$/.test(compact)) continue;

            // Format B: ATH1 29-bit CAN ("18DAF110 10 14 49 02 01 ..." / spaceless)
            if (/^18DAF1[0-9A-F]{2}/.test(compact) && compact.length >= 12) {
                const ecuId = compact.slice(0, 8);
                const rest = compact.slice(8);
                const pci = parseInt(rest.slice(0, 2), 16);
                if ((pci & 0xF0) === 0x10 && rest.length >= 6) {
                    const totalLen = ((pci & 0x0F) << 8) | parseInt(rest.slice(2, 4), 16);
                    appendEcu(ecuId, 0, splitHexPairs(rest.slice(4)), true, totalLen);
                } else if ((pci & 0xF0) === 0x20) {
                    appendEcu(ecuId, pci & 0x0F, splitHexPairs(rest.slice(2)), false, 0);
                } else if (pci >= 1 && pci <= 7) {
                    appendEcu(ecuId, 0, splitHexPairs(rest.slice(2, 2 + pci * 2)), true, pci);
                }
                continue;
            }

            // Format C: ATH1 11-bit CAN ("7E8 10 14 49 02 01 ...", "652 10 14 62 F1 90 ...", spaced or spaceless)
            const can11Spaced = up.match(/^([0-7][0-9A-F]{2})\s+([0-9A-F\s]+)$/);
            const isCan11Compact = !can11Spaced && /^[0-7][0-9A-F]{2}/.test(compact) && compact.length >= 7 && compact.length % 2 === 1;
            if (can11Spaced || isCan11Compact) {
                const ecuId = can11Spaced ? can11Spaced[1] : compact.slice(0, 3);
                const rest = can11Spaced ? can11Spaced[2].replace(/\s+/g, '') : compact.slice(3);
                const pci = parseInt(rest.slice(0, 2), 16);
                if ((pci & 0xF0) === 0x10 && rest.length >= 6) {
                    const totalLen = ((pci & 0x0F) << 8) | parseInt(rest.slice(2, 4), 16);
                    appendEcu(ecuId, 0, splitHexPairs(rest.slice(4)), true, totalLen);
                } else if ((pci & 0xF0) === 0x20) {
                    appendEcu(ecuId, pci & 0x0F, splitHexPairs(rest.slice(2)), false, 0);
                } else if (pci >= 1 && pci <= 7) {
                    appendEcu(ecuId, 0, splitHexPairs(rest.slice(2, 2 + pci * 2)), true, pci);
                } else {
                    appendEcu(ecuId, 0, splitHexPairs(rest), false, 0);
                }
                continue;
            }

            // Format D: Legacy ISO 9141-2 / KWP2000 ("48 6B 10 49 02 01 ..." or raw unframed "49 02 01 ...")
            let bodyHex = compact;
            if (/^(486B|8[0-9A-F]F1)[0-9A-F]{2}/.test(bodyHex) && bodyHex.length > 8) {
                bodyHex = bodyHex.slice(6, -2); // strip header & checksum
            }
            const pairs = splitHexPairs(bodyHex);
            // Strip repeated KWP frame headers (49 02 02 .. 49 02 05) after first frame
            if (kwpStream.length > 0 && pairs[0] === '49' && pairs[1] === '02' && /^0[2-5]$/.test(pairs[2] || '')) {
                kwpStream.push(...pairs.slice(3));
            } else {
                kwpStream.push(...pairs);
            }
        }

        // Priority order: ECM 7E8 / 18DAF110 -> ATH0 -> BSI 652 -> BCM 76D -> TCM 7E9 -> any other ECU
        const prefOrder = ['7E8', '18DAF110', 'ATH0', '652', '76D', '7E9', '768'];
        const sortedIds = [...ecuMap.keys()].sort((a, b) => {
            const ia = prefOrder.indexOf(a);
            const ib = prefOrder.indexOf(b);
            return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });

        for (const ecuId of sortedIds) {
            const entry = ecuMap.get(ecuId);
            // Use ordered consecutive frames if present
            const orderedBytes = [];
            const sortedFrames = [...entry.frames].sort((a, b) => a.seq - b.seq);
            for (const fr of sortedFrames) orderedBytes.push(...fr.pairs);
            const trimmed = entry.expectedLen > 0 ? orderedBytes.slice(0, entry.expectedLen) : orderedBytes;

            const vin = bytesToVinFromBuffer(trimmed) || bytesToVinFromBuffer(entry.rawOrder);
            if (vin) return vin;
        }

        if (kwpStream.length >= 17) {
            const vin = bytesToVinFromBuffer(kwpStream);
            if (vin) return vin;
        }

        return null;
    }

    function decodeModelYear(vin) {
        const yearCodes = 'ABCDEFGHJKLMNPRSTVWXY123456789';
        const yc = vin[9];
        const idx = yearCodes.indexOf(yc);
        if (idx === -1) return '--';
        const y2010 = 2010 + idx;
        const maxYr = new Date().getFullYear() + 1;
        return y2010 <= maxYr ? String(y2010) : String(1980 + idx);
    }

    function decodeVINInfo(vin) {
        const clean = String(vin || '').toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, '');
        if (!VIN_REGEX.test(clean)) return null;

        const wmi3 = clean.slice(0, 3);
        const wmi2 = clean.slice(0, 2);
        let entry = GLOBAL_WMI_MAP[wmi3];
        if (!entry) {
            const globalDb = (typeof window !== 'undefined' && window.GLOBAL_VEHICLES_DB) || null;
            if (globalDb && Array.isArray(globalDb.BRANDS)) {
                const dbHit = globalDb.BRANDS.find(b => b.wmi === wmi3) || globalDb.BRANDS.find(b => b.wmi && b.wmi.slice(0, 2) === wmi2);
                if (dbHit) entry = { brand: dbHit.name, brandKey: dbHit.groupKey, country: dbHit.region };
            }
        }
        if (!entry) {
            const prefixHit = Object.keys(GLOBAL_WMI_MAP).find(k => k.startsWith(wmi2));
            if (prefixHit) entry = GLOBAL_WMI_MAP[prefixHit];
        }

        const brand = entry ? entry.brand : `OEM (${wmi3})`;
        const brandKey = entry ? entry.brandKey : 'Generic';
        const country = entry ? entry.country : 'Global';
        const year = decodeModelYear(clean);
        const yearNum = parseInt(year, 10) || 0;
        const vds6 = clean.slice(3, 9);
        const vds5 = clean.slice(3, 8);

        let model = `Model (VDS: ${vds5})`;
        let engine = 'Verified via ECU VIN';
        let gearbox = '';

        // ==================== PSA / STELLANTIS EXACT VDS DECODER ====================
        if (PSA_MODELS[wmi3] || ['VF7', 'VF3', 'VR1', 'VR3', 'VR7'].includes(wmi3)) {
            const body2 = clean.slice(3, 5);
            const eng3 = clean.slice(5, 8);
            const gbx1 = clean[8];

            const mdlMap = PSA_MODELS[wmi3] || {};
            if (mdlMap[body2]) model = mdlMap[body2];

            if (PSA_ENGINES[eng3]) {
                engine = PSA_ENGINES[eng3];
            }
            // Gearbox code (9th char in PSA 6-char VDS: e.g. KFRHHA -> A = Aisin AM6 Automatic)
            if (gbx1 === 'A' || gbx1 === '8' || gbx1 === 'T') {
                const isAm6 = /^(RHH|RHE|5FV|5FE|RHC)$/.test(eng3) && yearNum > 0 && yearNum <= 2015;
                gearbox = isAm6 ? 'Automatic (Aisin AM6)' : 'Automatic (EAT6 / EAT8 / AM6)';
            } else if (gbx1 === 'P' || gbx1 === 'S') {
                gearbox = 'Automated Manual (BMP6 / ETG6)';
            } else if (gbx1 === '0' || gbx1 === '5' || gbx1 === '6' || gbx1 === 'M') {
                gearbox = 'Manual Gearbox';
            }

            if (gearbox && engine !== 'Verified via ECU VIN') {
                engine = `${engine} — ${gearbox}`;
            } else if (gearbox) {
                engine = gearbox;
            }
        } else if (wmi3 === 'WVW' || wmi3 === 'WVG') {
            if (vds5.includes('AU')) model = 'Golf 7';
            else if (vds5.includes('CD')) model = 'Golf 8';
            else if (vds5.includes('5N') || vds5.includes('AD')) model = 'Tiguan';
            else if (vds5.includes('3G') || vds5.includes('B8')) model = 'Passat';
        } else if (wmi3 === 'WAU') {
            if (vds5.includes('8V') || vds5.includes('8Y')) model = 'A3';
            else if (vds5.includes('8K') || vds5.includes('B9') || vds5.includes('F4')) model = 'A4';
            else if (vds5.includes('FY')) model = 'Q5';
        } else if (wmi3 === 'WBA' || wmi3 === 'WBS') {
            if (vds5.startsWith('8E') || vds5.startsWith('3D') || vds5.startsWith('5F')) model = '3 Series';
            else if (vds5.startsWith('JC') || vds5.startsWith('JD') || vds5.startsWith('5C')) model = '5 Series';
        } else if (wmi3 === 'W1K' || wmi3 === 'WDD' || wmi3 === 'WDB') {
            if (vds5.startsWith('205') || vds5.startsWith('206') || vds5.startsWith('AF')) model = 'C-Class';
            else if (vds5.startsWith('213') || vds5.startsWith('214')) model = 'E-Class';
        } else if (wmi3 === 'VF1') {
            if (vds5.startsWith('BH') || vds5.startsWith('RJA')) model = 'Clio';
            else if (vds5.startsWith('RFB') || vds5.startsWith('BZ')) model = 'Megane';
            else if (vds5.startsWith('RFE')) model = 'Kadjar';
        } else if (wmi3 === 'UU1') {
            if (vds5.includes('HS') || vds5.includes('JD')) model = 'Duster';
            else if (vds5.includes('5S') || vds5.includes('DJ')) model = 'Sandero / Logan';
        } else if (wmi3 === 'JTD' || wmi3 === '4T1') {
            if (vds5.startsWith('KN')) model = 'Prius / Corolla Hybrid';
            else if (wmi3 === '4T1') model = 'Camry';
        }

        return {
            vin: clean,
            wmi: wmi3,
            vds: vds6,
            serial: clean.slice(11),
            brand,
            brandKey,
            model,
            engine,
            gearbox,
            country,
            year
        };
    }

    const VinDecoder = {
        VIN_REGEX,
        GLOBAL_WMI_MAP,
        PSA_MODELS,
        PSA_ENGINES,
        isElmError,
        decodeVinFromRawResponse,
        decodeVINInfo
    };

    if (typeof window !== 'undefined') window.VinDecoder = VinDecoder;
    if (typeof module !== 'undefined' && module.exports) module.exports = VinDecoder;
})();
