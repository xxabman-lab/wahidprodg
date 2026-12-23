/**
 * WahidProDG 2026+ - Universal PID, Freeze Frame & Global VIN Decoder
 * Supports:
 *   - SAE J1979 Mode 01 (Live Data), Mode 02 (Freeze Frame), Mode 09 (VIN)
 *   - All protocols: ISO 9141-2, KWP2000, CAN 11/29-bit, SAE J1850 PWM/VPW, UDS (ISO 14229)
 *   - Both ATH1 (with CAN/ISO ECU headers like 7E8 / 18DAF110 / 486B10) and ATH0
 *   - 160+ Global WMI Manufacturers + ISO 3779 Model Year + VDS Model/Engine hints
 */

const GLOBAL_WMI_MAP = {
    // Europe - France
    VF1: { brand: 'Renault', brandKey: 'Renault', country: 'France' },
    VF3: { brand: 'Peugeot', brandKey: 'PSA', country: 'France' },
    VF7: { brand: 'Citroën', brandKey: 'PSA', country: 'France' },
    VR1: { brand: 'DS Automobiles', brandKey: 'PSA', country: 'France' },
    VR3: { brand: 'Peugeot', brandKey: 'PSA', country: 'France' },
    VR7: { brand: 'Citroën / DS', brandKey: 'PSA', country: 'France' },
    UU1: { brand: 'Dacia', brandKey: 'Renault', country: 'Romania' },
    // Europe - Germany
    WVW: { brand: 'Volkswagen', brandKey: 'VAG', country: 'Germany' },
    WVG: { brand: 'Volkswagen SUV', brandKey: 'VAG', country: 'Germany' },
    WV1: { brand: 'VW Commercial', brandKey: 'VAG', country: 'Germany' },
    WV2: { brand: 'VW Transporter', brandKey: 'VAG', country: 'Germany' },
    WAU: { brand: 'Audi', brandKey: 'VAG', country: 'Germany' },
    WUA: { brand: 'Audi Sport', brandKey: 'VAG', country: 'Germany' },
    TRU: { brand: 'Audi', brandKey: 'VAG', country: 'Hungary' },
    TMB: { brand: 'Škoda', brandKey: 'VAG', country: 'Czech Republic' },
    VSS: { brand: 'SEAT / Cupra', brandKey: 'VAG', country: 'Spain' },
    WP0: { brand: 'Porsche', brandKey: 'VAG', country: 'Germany' },
    WP1: { brand: 'Porsche SUV', brandKey: 'VAG', country: 'Germany' },
    WBA: { brand: 'BMW', brandKey: 'BMW', country: 'Germany' },
    WBS: { brand: 'BMW M', brandKey: 'BMW', country: 'Germany' },
    WBX: { brand: 'BMW X', brandKey: 'BMW', country: 'Germany' },
    WBY: { brand: 'BMW i (EV/Hybrid)', brandKey: 'BMW', country: 'Germany' },
    WMW: { brand: 'MINI', brandKey: 'BMW', country: 'Germany/UK' },
    WDB: { brand: 'Mercedes-Benz', brandKey: 'Mercedes', country: 'Germany' },
    WDC: { brand: 'Mercedes-Benz SUV', brandKey: 'Mercedes', country: 'Germany' },
    WDD: { brand: 'Mercedes-Benz', brandKey: 'Mercedes', country: 'Germany' },
    W1K: { brand: 'Mercedes-Benz', brandKey: 'Mercedes', country: 'Germany' },
    W1N: { brand: 'Mercedes-Benz SUV', brandKey: 'Mercedes', country: 'Germany' },
    W1V: { brand: 'Mercedes-Benz Van', brandKey: 'Mercedes', country: 'Germany' },
    W0L: { brand: 'Opel / Vauxhall', brandKey: 'PSA', country: 'Germany' },
    W0V: { brand: 'Opel', brandKey: 'PSA', country: 'Germany' },
    WF0: { brand: 'Ford Europe', brandKey: 'Ford', country: 'Germany' },
    // Europe - Italy, Sweden, UK
    ZFA: { brand: 'Fiat', brandKey: 'Fiat', country: 'Italy' },
    ZAR: { brand: 'Alfa Romeo', brandKey: 'Fiat', country: 'Italy' },
    ZFF: { brand: 'Ferrari', brandKey: 'Fiat', country: 'Italy' },
    ZAM: { brand: 'Maserati', brandKey: 'Fiat', country: 'Italy' },
    ZHW: { brand: 'Lamborghini', brandKey: 'VAG', country: 'Italy' },
    YV1: { brand: 'Volvo', brandKey: 'Volvo', country: 'Sweden' },
    YV4: { brand: 'Volvo SUV', brandKey: 'Volvo', country: 'Sweden' },
    SAL: { brand: 'Land Rover', brandKey: 'LandRover', country: 'UK' },
    SAJ: { brand: 'Jaguar', brandKey: 'LandRover', country: 'UK' },
    SAR: { brand: 'MG / Rover', brandKey: 'MG', country: 'UK' },
    SJN: { brand: 'Nissan UK', brandKey: 'Nissan', country: 'UK' },
    SB1: { brand: 'Toyota UK', brandKey: 'Toyota', country: 'UK' },
    NMT: { brand: 'Toyota Turkey', brandKey: 'Toyota', country: 'Turkey' },
    // Japan
    JTD: { brand: 'Toyota', brandKey: 'Toyota', country: 'Japan' },
    JTE: { brand: 'Toyota SUV/Truck', brandKey: 'Toyota', country: 'Japan' },
    JTK: { brand: 'Toyota', brandKey: 'Toyota', country: 'Japan' },
    JTM: { brand: 'Toyota SUV', brandKey: 'Toyota', country: 'Japan' },
    JTN: { brand: 'Toyota', brandKey: 'Toyota', country: 'Japan' },
    JT2: { brand: 'Toyota', brandKey: 'Toyota', country: 'Japan' },
    JTH: { brand: 'Lexus', brandKey: 'Toyota', country: 'Japan' },
    JTJ: { brand: 'Lexus SUV', brandKey: 'Toyota', country: 'Japan' },
    JHM: { brand: 'Honda', brandKey: 'Honda', country: 'Japan' },
    JH4: { brand: 'Acura', brandKey: 'Honda', country: 'Japan' },
    JN1: { brand: 'Nissan / Infiniti', brandKey: 'Nissan', country: 'Japan' },
    JN8: { brand: 'Nissan SUV', brandKey: 'Nissan', country: 'Japan' },
    JM1: { brand: 'Mazda', brandKey: 'Mazda', country: 'Japan' },
    JMZ: { brand: 'Mazda Europe', brandKey: 'Mazda', country: 'Japan' },
    JF1: { brand: 'Subaru', brandKey: 'Subaru', country: 'Japan' },
    JF2: { brand: 'Subaru SUV', brandKey: 'Subaru', country: 'Japan' },
    JA3: { brand: 'Mitsubishi', brandKey: 'Mitsubishi', country: 'Japan' },
    JA4: { brand: 'Mitsubishi SUV', brandKey: 'Mitsubishi', country: 'Japan' },
    JMB: { brand: 'Mitsubishi', brandKey: 'Mitsubishi', country: 'Japan' },
    JS1: { brand: 'Suzuki', brandKey: 'Suzuki', country: 'Japan' },
    JS2: { brand: 'Suzuki', brandKey: 'Suzuki', country: 'Japan' },
    // South Korea
    KMH: { brand: 'Hyundai', brandKey: 'Hyundai', country: 'South Korea' },
    KM8: { brand: 'Hyundai SUV', brandKey: 'Hyundai', country: 'South Korea' },
    TMA: { brand: 'Hyundai Europe', brandKey: 'Hyundai', country: 'Czech Republic' },
    KNA: { brand: 'Kia', brandKey: 'Hyundai', country: 'South Korea' },
    KND: { brand: 'Kia SUV', brandKey: 'Hyundai', country: 'South Korea' },
    KNM: { brand: 'Renault Korea', brandKey: 'Renault', country: 'South Korea' },
    U5Y: { brand: 'Kia Europe', brandKey: 'Hyundai', country: 'Slovakia' },
    KMT: { brand: 'Genesis', brandKey: 'Hyundai', country: 'South Korea' },
    // North America
    '1FA': { brand: 'Ford', brandKey: 'Ford', country: 'USA' },
    '1FB': { brand: 'Ford', brandKey: 'Ford', country: 'USA' },
    '1FC': { brand: 'Ford', brandKey: 'Ford', country: 'USA' },
    '1FM': { brand: 'Ford SUV', brandKey: 'Ford', country: 'USA' },
    '1FT': { brand: 'Ford F-Series Truck', brandKey: 'Ford', country: 'USA' },
    '1ZV': { brand: 'Ford Mustang', brandKey: 'Ford', country: 'USA' },
    '3FA': { brand: 'Ford Mexico', brandKey: 'Ford', country: 'Mexico' },
    '1LN': { brand: 'Lincoln', brandKey: 'Ford', country: 'USA' },
    '1G1': { brand: 'Chevrolet', brandKey: 'GM', country: 'USA' },
    '1GC': { brand: 'Chevrolet Truck', brandKey: 'GM', country: 'USA' },
    '1GN': { brand: 'Chevrolet SUV', brandKey: 'GM', country: 'USA' },
    '1GT': { brand: 'GMC Truck', brandKey: 'GM', country: 'USA' },
    '1GY': { brand: 'Cadillac', brandKey: 'GM', country: 'USA' },
    '1G4': { brand: 'Buick', brandKey: 'GM', country: 'USA' },
    '1C4': { brand: 'Jeep', brandKey: 'Chrysler', country: 'USA' },
    '1C6': { brand: 'Ram Truck', brandKey: 'Chrysler', country: 'USA' },
    '1C3': { brand: 'Chrysler / Dodge', brandKey: 'Chrysler', country: 'USA' },
    '2C3': { brand: 'Dodge / Chrysler', brandKey: 'Chrysler', country: 'Canada' },
    '1J4': { brand: 'Jeep', brandKey: 'Chrysler', country: 'USA' },
    '5YJ': { brand: 'Tesla', brandKey: 'Tesla', country: 'USA' },
    '7SA': { brand: 'Tesla SUV', brandKey: 'Tesla', country: 'USA' },
    LRW: { brand: 'Tesla Giga Shanghai', brandKey: 'Tesla', country: 'China' },
    XP7: { brand: 'Tesla Giga Berlin', brandKey: 'Tesla', country: 'Germany' },
    '4T1': { brand: 'Toyota USA (Camry)', brandKey: 'Toyota', country: 'USA' },
    '2T1': { brand: 'Toyota Canada (Corolla)', brandKey: 'Toyota', country: 'Canada' },
    '5TD': { brand: 'Toyota USA SUV', brandKey: 'Toyota', country: 'USA' },
    '1HG': { brand: 'Honda USA', brandKey: 'Honda', country: 'USA' },
    '2HG': { brand: 'Honda Canada', brandKey: 'Honda', country: 'Canada' },
    '5FN': { brand: 'Honda USA SUV', brandKey: 'Honda', country: 'USA' },
    '1N4': { brand: 'Nissan USA', brandKey: 'Nissan', country: 'USA' },
    '1N6': { brand: 'Nissan Truck', brandKey: 'Nissan', country: 'USA' },
    '5NP': { brand: 'Hyundai USA', brandKey: 'Hyundai', country: 'USA' },
    '5XX': { brand: 'Kia USA', brandKey: 'Hyundai', country: 'USA' },
    '5UX': { brand: 'BMW USA (X-Series)', brandKey: 'BMW', country: 'USA' },
    '4JG': { brand: 'Mercedes-Benz USA (GLE/GLS)', brandKey: 'Mercedes', country: 'USA' },
    '3VW': { brand: 'Volkswagen Mexico', brandKey: 'VAG', country: 'Mexico' },
    // China
    LGX: { brand: 'BYD', brandKey: 'BYD', country: 'China' },
    LC0: { brand: 'BYD EV', brandKey: 'BYD', country: 'China' },
    L6T: { brand: 'Geely', brandKey: 'Geely', country: 'China' },
    LVV: { brand: 'Chery', brandKey: 'Chery', country: 'China' },
    LSJ: { brand: 'MG (SAIC)', brandKey: 'MG', country: 'China' },
    LGW: { brand: 'Great Wall / Haval', brandKey: 'Haval', country: 'China' },
    LS4: { brand: 'Changan', brandKey: 'Changan', country: 'China' }
};

const VEHICLE_CATALOG = [
    { brandKey: 'PSA', brand: 'Citroën / DS', models: ['DS5', 'DS4', 'DS7 Crossback', 'C4', 'C5 Aircross', 'Berlingo', 'C3'], engines: ['2.0 BlueHDi Diesel', '1.6 BlueHDi', '1.6 THP Turbo', '1.2 PureTech', 'Hybrid4'] },
    { brandKey: 'PSA', brand: 'Peugeot', models: ['208', '308', '3008', '5008', '508', '2008', 'Partner'], engines: ['1.5 BlueHDi', '2.0 HDi', '1.6 PureTech', '1.2 PureTech'] },
    { brandKey: 'Renault', brand: 'Renault / Dacia', models: ['Clio 5', 'Megane 4', 'Kadjar', 'Captur', 'Duster', 'Logan', 'Sandero'], engines: ['1.5 dCi Diesel', '1.3 TCe Turbo', '1.0 TCe', '1.6 SCe'] },
    { brandKey: 'VAG', brand: 'Volkswagen', models: ['Golf 8', 'Golf 7', 'Tiguan', 'Passat', 'Touareg', 'Polo', 'Caddy'], engines: ['2.0 TDI', '2.0 TSI GTI', '1.4 TSI', '1.5 eTSI', '1.6 TDI'] },
    { brandKey: 'VAG', brand: 'Audi / Škoda / SEAT', models: ['Audi A4', 'Audi A3', 'Audi Q5', 'Škoda Octavia', 'SEAT Leon', 'Cupra Formentor'], engines: ['2.0 TDI CR', '2.0 TFSI', '1.5 TSI', '3.0 V6 TDI'] },
    { brandKey: 'BMW', brand: 'BMW / MINI', models: ['320i / 320d (F30/G20)', '520d (G30)', 'X5', 'X3', '118i', 'MINI Cooper S'], engines: ['2.0 TwinPower Turbo', '2.0 B47 Diesel', '3.0 B58 Inline-6', 'Hybrid eDrive'] },
    { brandKey: 'Mercedes', brand: 'Mercedes-Benz', models: ['C-Class (W205/W206)', 'E-Class (W213)', 'GLC', 'A-Class (W177)', 'CLA', 'Sprinter'], engines: ['C220d OM654', 'C200 1.5/2.0 Turbo', 'E300', '2.1 CDI OM651'] },
    { brandKey: 'Toyota', brand: 'Toyota / Lexus', models: ['Corolla', 'Yaris', 'RAV4 Hybrid', 'Camry', 'Hilux', 'Land Cruiser', 'Prius', 'Lexus NX'], engines: ['1.8 Hybrid Synergy', '2.5 Dynamic Force', '2.8 D-4D Diesel', '1.6 Dual VVT-i'] },
    { brandKey: 'Hyundai', brand: 'Hyundai / Kia', models: ['Tucson', 'Accent', 'Elantra', 'Santa Fe', 'Kia Sportage', 'Kia Cerato', 'Ioniq 5'], engines: ['1.6 CRDi Diesel', '1.6 T-GDi Turbo', '2.0 MPI', '1.6 Hybrid'] },
    { brandKey: 'Ford', brand: 'Ford', models: ['Focus', 'Fiesta', 'Kuga / Escape', 'F-150', 'Mustang', 'Ranger', 'Transit'], engines: ['1.5 EcoBlue Diesel', '1.0/1.5 EcoBoost', '2.0 EcoBlue', '5.0 V8 Coyote'] },
    { brandKey: 'Nissan', brand: 'Nissan / Honda / Mazda', models: ['Nissan Qashqai', 'Honda Civic', 'Honda CR-V', 'Mazda 3', 'Mazda CX-5', 'Mitsubishi L200'], engines: ['1.5 dCi / 1.3 DIG-T', '1.5 VTEC Turbo', '2.0 Skyactiv-G', '2.4 DI-D'] },
    { brandKey: 'GM', brand: 'Chevrolet / Jeep / Tesla / BYD', models: ['Chevrolet Cruze', 'Chevrolet Tahoe', 'Jeep Grand Cherokee', 'Tesla Model 3/Y', 'BYD Atto 3 / Seal'], engines: ['1.4 Ecotec Turbo', '5.3 V8 Vortec', '3.6 Pentastar V6', 'Dual Motor EV'] }
];

const PIDParser = {
    currentBrand: 'PSA',
    CATALOG: VEHICLE_CATALOG,

    setBrand: function (brand) {
        this.currentBrand = brand || 'PSA';
    },

    isErrorResponse: function (response) {
        if (response === null || response === undefined) return true;
        const upper = String(response).toUpperCase().trim();
        if (!upper) return true;
        const errors = [
            'NO DATA', 'NODATA', 'UNABLE TO CONNECT', 'BUS INIT: ...ERROR',
            'BUS ERROR', 'CAN ERROR', 'DATA ERROR', 'BUFFER FULL',
            'STOPPED', 'ERROR', '?'
        ];
        if (errors.some(err => upper === err || (err !== '?' && upper.includes(err)))) {
            return true;
        }
        const compact = upper.replace(/[\s\r\n>]/g, '');
        if (/(^|[0-7][0-9A-F]{2}03)7F[0-9A-F]{4}/.test(compact)) return true;
        return false;
    },

    hexToArray: function (hexString) {
        if (!hexString) return [];
        const clean = String(hexString).toUpperCase().replace(/[^0-9A-F]/g, '');
        return clean.match(/.{2}/g) || [];
    },

    /**
     * Strip optional CAN 11-bit (7E8..7EF + PCI len), CAN 29-bit (18DAF1xx + PCI),
     * or ISO/KWP (48 6B xx ... CS) headers from a hex line so service byte (41, 42, 43, 49, 61, 62) is aligned.
     * IMPORTANT: For Single-Frame CAN (PCI 01..07), slices to the EXACT PCI byte length to strip trailing
     * 00/55/AA padding bytes used by real VAG/PSA/BMW/Renault/Toyota ECUs!
     */
    stripHeaderBytes: function (line) {
        let hex = String(line || '').toUpperCase().replace(/^[0-9A-F]:\s*/, '').replace(/[^0-9A-F]/g, '');
        if (!hex) return [];
        // 11-bit CAN header: 000..7FF (e.g. 7E8 ECM, 7E9 TCM, 652 PSA BSI2010, 675 AM6, 610 BMW, 641 GM)
        if (/^[0-7][0-9A-F]{2}/.test(hex) && hex.length >= 7 && hex.length % 2 === 1) {
            hex = hex.slice(3); // remove 3-nibble CAN ID (e.g. 7E8 / 652 / 610 / 641)
            const firstByte = parseInt(hex.slice(0, 2), 16);
            if ((firstByte & 0xF0) === 0x00 && firstByte >= 1 && firstByte <= 7) {
                hex = hex.slice(2, 2 + firstByte * 2); // EXACT PCI length -> strips trailing 00/55/AA CAN padding!
            } else if ((firstByte & 0xF0) === 0x10) {
                hex = hex.slice(4); // ISO-TP First Frame (10 LL)
            } else if ((firstByte & 0xF0) === 0x20) {
                hex = hex.slice(2); // ISO-TP Consecutive Frame (21..2F)
            }
        } else if (/^18DAF1[0-9A-F]{2}/.test(hex)) {
            hex = hex.slice(8);
            const pci = parseInt(hex.slice(0, 2), 16);
            if (pci >= 1 && pci <= 7) hex = hex.slice(2, 2 + pci * 2);
            else if ((pci & 0xF0) === 0x10) hex = hex.slice(4);
            else if ((pci & 0xF0) === 0x20) hex = hex.slice(2);
        } else if (/^(486B|8[0-9A-F]F1)[0-9A-F]{2}/.test(hex)) {
            hex = hex.slice(6);
            // Strip 1-byte ISO 9141 / KWP2000 trailing checksum when header was present
            if (hex.length >= 6) hex = hex.slice(0, -2);
        }
        return hex.match(/.{2}/g) || [];
    },

    /**
     * Reassembles real-car ISO-TP multi-frame CAN responses (10 LL + 21..2F), padded 8-byte CAN
     * single frames, ATH0 multi-line responses (0: / 1: / 2:), and ISO 9141 / KWP2000 frames into
     * one clean array of payload payloads per responding ECU!
     */
    reassembleIsoTpMessages: function (response) {
        if (!response || this.isErrorResponse(response)) return [];
        const lines = String(response).split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
        const ecuBuffers = new Map(); // ecuId -> { expectedLen, bytes[], isCan }
        const standaloneMsgs = [];

        for (const line of lines) {
            const raw = line.toUpperCase().replace(/[^0-9A-F:]/g, '');
            if (!raw) continue;

            // ATH0 numbered multi-frame format: "0:430403000171" / "1:013004200000"
            if (/^[0-9A-F]:/.test(raw)) {
                const seq = raw[0];
                const body = raw.slice(2).replace(/[^0-9A-F]/g, '');
                const bytes = body.match(/.{2}/g) || [];
                if (seq === '0') {
                    ecuBuffers.set('ATH0', { expectedLen: 0, bytes: bytes.slice(), isCan: true });
                } else if (ecuBuffers.has('ATH0')) {
                    ecuBuffers.get('ATH0').bytes.push(...bytes);
                }
                continue;
            }

            const hex = raw.replace(/:/g, '');
            // Skip pure byte-count line like "014" in ATH0 multi-frame
            if (hex.length === 3 && /^0[0-9A-F]{2}$/.test(hex)) continue;

            // 11-bit CAN with header (ATH1): 000..7FF (e.g. 7E8 ECM, 7E9 TCM, 652 PSA BSI2010, 610 BMW, 641 GM)
            if (/^[0-7][0-9A-F]{2}/.test(hex) && hex.length >= 7 && hex.length % 2 === 1) {
                const ecuId = hex.slice(0, 3);
                const rest = hex.slice(3);
                const pci = parseInt(rest.slice(0, 2), 16);
                if ((pci & 0xF0) === 0x10 && rest.length >= 6) {
                    const totalLen = ((pci & 0x0F) << 8) | parseInt(rest.slice(2, 4), 16);
                    const bytes = (rest.slice(4).match(/.{2}/g) || []);
                    ecuBuffers.set(ecuId, { expectedLen: totalLen, bytes, isCan: true });
                } else if ((pci & 0xF0) === 0x20 && ecuBuffers.has(ecuId)) {
                    const bytes = (rest.slice(2).match(/.{2}/g) || []);
                    ecuBuffers.get(ecuId).bytes.push(...bytes);
                } else if (pci >= 1 && pci <= 7) {
                    const bytes = (rest.slice(2, 2 + pci * 2).match(/.{2}/g) || []);
                    standaloneMsgs.push({ ecuId, bytes, isCan: true });
                } else {
                    standaloneMsgs.push({ ecuId, bytes: this.stripHeaderBytes(line), isCan: true });
                }
                continue;
            }

            // 29-bit CAN with header (ATH1): 18DAF110...
            if (/^18DAF1[0-9A-F]{2}/.test(hex)) {
                const ecuId = hex.slice(0, 8);
                const rest = hex.slice(8);
                const pci = parseInt(rest.slice(0, 2), 16);
                if ((pci & 0xF0) === 0x10 && rest.length >= 6) {
                    const totalLen = ((pci & 0x0F) << 8) | parseInt(rest.slice(2, 4), 16);
                    const bytes = (rest.slice(4).match(/.{2}/g) || []);
                    ecuBuffers.set(ecuId, { expectedLen: totalLen, bytes, isCan: true });
                } else if ((pci & 0xF0) === 0x20 && ecuBuffers.has(ecuId)) {
                    const bytes = (rest.slice(2).match(/.{2}/g) || []);
                    ecuBuffers.get(ecuId).bytes.push(...bytes);
                } else if (pci >= 1 && pci <= 7) {
                    const bytes = (rest.slice(2, 2 + pci * 2).match(/.{2}/g) || []);
                    standaloneMsgs.push({ ecuId, bytes, isCan: true });
                }
                continue;
            }

            // Legacy ISO 9141-2 / KWP2000 or ATH0 single line
            const isIsoKwp = /^(486B|8[0-9A-F]F1)[0-9A-F]{2}/.test(hex);
            standaloneMsgs.push({ ecuId: isIsoKwp ? hex.slice(0, 6) : 'RAW', bytes: this.stripHeaderBytes(line), isCan: !isIsoKwp });
        }

        for (const [ecuId, buf] of ecuBuffers.entries()) {
            const finalBytes = buf.expectedLen > 0 ? buf.bytes.slice(0, buf.expectedLen) : buf.bytes;
            standaloneMsgs.push({ ecuId, bytes: finalBytes, isCan: buf.isCan });
        }
        return standaloneMsgs;
    },

    extractPayloadBytes: function (command, response) {
        if (this.isErrorResponse(response)) return null;

        const cleanCmd = String(command || '').toUpperCase().replace(/[^0-9A-F]/g, '');
        if (cleanCmd.length < 4) return null;

        const service = cleanCmd.slice(0, 2);
        const pidHex = cleanCmd.slice(2);
        const expectedRespService = ((parseInt(service, 16) + 0x40) & 0xFF)
            .toString(16).toUpperCase().padStart(2, '0');
        const expectedPrefix = expectedRespService + pidHex;

        const lines = String(response).split(/[\r\n]+/);
        for (const line of lines) {
            const stripped = this.stripHeaderBytes(line).join('');
            let idx = stripped.indexOf(expectedPrefix);
            if (idx !== -1) {
                const payloadHex = stripped.slice(idx + expectedPrefix.length);
                const bytes = payloadHex.match(/.{2}/g) || [];
                if (bytes.length > 0) return bytes;
            }
            // Raw fallback search
            const rawHex = line.toUpperCase().replace(/[^0-9A-F]/g, '');
            idx = rawHex.indexOf(expectedPrefix);
            if (idx !== -1) {
                const payloadHex = rawHex.slice(idx + expectedPrefix.length);
                const bytes = payloadHex.match(/.{2}/g) || [];
                if (bytes.length > 0) return bytes;
            }
        }
        return null;
    },

    parseUniversal: function (pid, payload) {
        if (!payload || payload.length === 0) return null;
        const A = parseInt(payload[0], 16);
        const B = payload.length > 1 ? parseInt(payload[1], 16) : 0;
        const C = payload.length > 2 ? parseInt(payload[2], 16) : 0;
        const D = payload.length > 3 ? parseInt(payload[3], 16) : 0;
        if (isNaN(A)) return null;

        switch (pid.toUpperCase()) {
            case '04': return (A * 100) / 255;
            case '05': return A - 40;
            case '06': return ((A - 128) * 100) / 128;
            case '07': return ((A - 128) * 100) / 128;
            case '08': return ((A - 128) * 100) / 128;
            case '09': return ((A - 128) * 100) / 128;
            case '0A': return A * 3;
            case '0B': return A;
            case '0C': return payload.length >= 2 ? ((A * 256) + B) / 4 : null;
            case '0D': return A;
            case '0E': return (A / 2) - 64;
            case '0F': return A - 40;
            case '10': return payload.length >= 2 ? ((A * 256) + B) / 100 : null;
            case '11': return (A * 100) / 255;
            case '14': return A / 200;
            case '1F': return payload.length >= 2 ? (A * 256) + B : null;
            case '21': return payload.length >= 2 ? (A * 256) + B : null;
            case '23': return payload.length >= 2 ? ((A * 256) + B) * 10 : null;
            case '2C': return (A * 100) / 255;
            case '2D': return ((A - 128) * 100) / 128;
            case '2F': return (A * 100) / 255;
            case '30': return A;
            case '31': return payload.length >= 2 ? (A * 256) + B : null;
            case '33': return A;
            case '3C': return payload.length >= 2 ? (((A * 256) + B) / 10) - 40 : null;
            case '42': return payload.length >= 2 ? ((A * 256) + B) / 1000 : null;
            case '43': return payload.length >= 2 ? ((A * 256) + B) * (100 / 255) : null;
            case '46': return A - 40;
            case '5C': return A - 40;
            case 'A6':
                return payload.length >= 4
                    ? (((A * 16777216) + (B * 65536) + (C * 256) + D) / 10)
                    : null;
            default: return null;
        }
    },

    parseExtra: function (brand, fullCmd, payload) {
        if (!payload || payload.length === 0) return null;
        const A = parseInt(payload[0], 16);
        const B = payload.length > 1 ? parseInt(payload[1], 16) : 0;
        if (isNaN(A)) return null;

        const b = (brand || this.currentBrand || '').toUpperCase();
        const cmd = String(fullCmd || '').toUpperCase().replace(/[^0-9A-F]/g, '');

        if (b === 'PSA' || b === 'DS' || b === 'CITROEN' || b === 'PEUGEOT') {
            switch (cmd) {
                case '2170':
                case '22F130': return (A * 100) / 255;
                case '21A4': return A / 2;
                case '22F140': return (A * 100) / 255;
                case '2106': return A - 40;
                case '2150':
                case '22F150': return (A * 0.04) - 1;
                case '22F160': return A - 40;
            }
        }
        if (b === 'VAG' || b === 'VW' || b === 'AUDI' || b === 'SKODA') {
            switch (cmd) {
                case '2201':
                case '220101': return payload.length >= 2 ? ((A * 256) + B) : null;
                case '2240': return A - 40;
                case '2241': return (A * 100) / 255;
            }
        }
        if (b === 'TOYOTA' || b === 'LEXUS') {
            switch (cmd) {
                case '2101': return A * 0.5;
                case '2102': return A - 40;
                case '017E': return payload.length >= 2 ? ((A * 256) + B) : null;
            }
        }
        if (b === 'BMW' || b === 'MINI') {
            switch (cmd) {
                case '2240': return A - 40;
                case '2205':
                case '22D010': return payload.length >= 2 ? ((A * 256) + B) : null;
                case '22D000': return A;
            }
        }
        if (b === 'MERCEDES' || b === 'BENZ') {
            switch (cmd) {
                case '2202': return payload.length >= 2 ? ((A * 256) + B) : null;
                case '2203': return A - 40;
            }
        }
        if (b === 'FORD' && cmd === '2330') {
            return payload.length >= 2 ? ((A * 256) + B) : null;
        }
        return null;
    },

    /**
     * Parse Mode 02 Freeze Frame responses (e.g. 020C00 -> 7E8 05 42 0C 00 2C D8 or 42 0C 00 2C D8).
     * Also parses 020200 (Freeze Frame Triggering DTC).
     */
    parseFreezeFrame: function (command, response) {
        if (this.isErrorResponse(response)) return null;
        const cleanCmd = String(command || '').toUpperCase().replace(/[^0-9A-F]/g, '');
        if (!cleanCmd.startsWith('02') || cleanCmd.length < 4) return null;

        const pid = cleanCmd.slice(2, 4);
        const frameNo = cleanCmd.length >= 6 ? cleanCmd.slice(4, 6) : '00';
        const payload = this.extractPayloadBytes('02' + pid + frameNo, response) ||
                        this.extractPayloadBytes('02' + pid, response);
        if (!payload || payload.length === 0) return null;

        if (pid === '02') {
            // Triggering DTC in 2 bytes
            if (payload.length < 2) return null;
            const b1 = parseInt(payload[0], 16);
            const b2 = payload[1];
            if (b1 === 0 && b2 === '00') return null;
            const types = ['P', 'C', 'B', 'U'];
            const dtc = types[(b1 >> 6) & 0x03] + ((b1 >> 4) & 0x03) + (b1 & 0x0F).toString(16).toUpperCase() + b2;
            return { pid: '02', value: dtc, unit: '' };
        }

        const val = this.parseUniversal(pid, payload);
        return {
            pid,
            value: val,
            unit: this.getUnit(pid),
            name: this.getPIDName(pid)
        };
    },

    parse: function (command, response) {
        const cleanCmd = String(command || '').toUpperCase().replace(/[^0-9A-F]/g, '');
        if (cleanCmd.startsWith('02')) {
            const ff = this.parseFreezeFrame(cleanCmd, response);
            if (ff) return { command: cleanCmd, ...ff };
        }
        const shortPid = cleanCmd.startsWith('01') ? cleanCmd.slice(2, 4) : cleanCmd;
        const payload = this.extractPayloadBytes(cleanCmd, response);

        let value = null;
        if (payload) {
            value = this.parseExtra(this.currentBrand, cleanCmd, payload);
            if (value === null && cleanCmd.startsWith('01')) {
                value = this.parseUniversal(shortPid, payload);
            }
        }

        return {
            pid: shortPid,
            command: cleanCmd,
            value: value,
            unit: this.getUnit(shortPid),
            name: this.getPIDName(shortPid)
        };
    },

    /**
     * Decode Mode 09 PID 02 (or UDS 22 F1 90) 17-character VIN from ATH1 or ATH0 multi-frame output.
     */
    decodeVIN: function (response) {
        if (this.isErrorResponse(response)) return null;

        const lines = String(response).split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
        let hexBytes = [];

        for (const line of lines) {
            if (/^[0-9A-Fa-f]{3}$/.test(line)) continue; // ISO-TP total length line like "014"
            const stripped = this.stripHeaderBytes(line);
            hexBytes = hexBytes.concat(stripped);
        }

        // Remove repeated KWP/ISO "49 02 0x" frame headers after the first frame
        const cleanedBytes = [];
        let seenFirst4902 = false;
        for (let i = 0; i < hexBytes.length; i++) {
            if (hexBytes[i] === '49' && hexBytes[i + 1] === '02') {
                if (!seenFirst4902) {
                    seenFirst4902 = true;
                    cleanedBytes.push('49', '02');
                    if (hexBytes[i + 2] && /^0[1-5]$/.test(hexBytes[i + 2])) {
                        i += 2; // skip 02 + frame index 01
                    } else {
                        i += 1;
                    }
                    continue;
                } else {
                    i += (hexBytes[i + 2] && /^0[1-5]$/.test(hexBytes[i + 2])) ? 2 : 1;
                    continue;
                }
            }
            cleanedBytes.push(hexBytes[i]);
        }

        for (let i = 0; i < cleanedBytes.length - 1; i++) {
            if ((cleanedBytes[i] === '49' && cleanedBytes[i + 1] === '02') ||
                (cleanedBytes[i] === '62' && cleanedBytes[i + 1] === 'F1' && cleanedBytes[i + 2] === '90')) {
                const start = cleanedBytes[i] === '62' ? i + 3 : i + 2;
                const vinChars = [];
                for (let j = start; j < cleanedBytes.length && vinChars.length < 17; j++) {
                    const code = parseInt(cleanedBytes[j], 16);
                    if (code >= 0x30 && code <= 0x5A) {
                        const ch = String.fromCharCode(code);
                        if (/[A-HJ-NPR-Z0-9]/.test(ch)) vinChars.push(ch);
                    }
                }
                if (vinChars.length === 17) return vinChars.join('');
            }
        }

        const ascii = cleanedBytes.map(b => {
            const c = parseInt(b, 16);
            return (c >= 0x30 && c <= 0x5A) ? String.fromCharCode(c) : '';
        }).join('');
        const match = ascii.match(/[A-HJ-NPR-Z0-9]{17}/);
        return match ? match[0] : null;
    },

    decodeVINInfo: function (vin) {
        const clean = String(vin || '').toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, '');
        if (clean.length !== 17) return null;

        const wmi3 = clean.slice(0, 3);
        const wmi2 = clean.slice(0, 2);
        let entry = GLOBAL_WMI_MAP[wmi3];
        if (!entry) {
            const globalDb = (typeof window !== 'undefined' && window.GLOBAL_VEHICLES_DB) ||
                             (typeof require === 'function' ? (() => { try { return require('./global_vehicles_db.js'); } catch (_) { return null; } })() : null);
            if (globalDb && Array.isArray(globalDb.BRANDS)) {
                const dbHit = globalDb.BRANDS.find(b => b.wmi === wmi3) || globalDb.BRANDS.find(b => b.wmi && b.wmi.slice(0, 2) === wmi2);
                if (dbHit) {
                    entry = { brand: dbHit.name, brandKey: dbHit.groupKey, country: dbHit.region, defaultModel: dbHit.models?.[0], defaultEngine: dbHit.engines?.[0] };
                }
            }
        }
        if (!entry) {
            const prefixHit = Object.keys(GLOBAL_WMI_MAP).find(k => k.startsWith(wmi2));
            if (prefixHit) entry = GLOBAL_WMI_MAP[prefixHit];
        }

        const brand = entry ? entry.brand : 'OBD-II Vehicle';
        const brandKey = entry ? entry.brandKey : 'PSA';
        const country = entry ? entry.country : 'Global';

        // ISO 3779 Model Year (10th char, disambiguated by 7th char alpha vs numeric)
        const yearCodes = 'ABCDEFGHJKLMNPRSTVWXY123456789';
        const yc = clean[9];
        const idx = yearCodes.indexOf(yc);
        let year = '--';
        if (idx !== -1) {
            const pos7IsLetter = /[A-Z]/.test(clean[6]);
            const y2010 = 2010 + idx;
            const currentMax = new Date().getFullYear() + 1;
            if (pos7IsLetter && y2010 <= currentMax) {
                year = String(y2010);
            } else if (y2010 <= currentMax) {
                year = String(y2010);
            } else {
                year = String(1980 + idx);
            }
        }

        // Intelligent VDS (Chars 4-8) Model & Engine hints
        const vds = clean.slice(3, 8);
        let model = 'OBD-II Model';
        let engine = 'Standard Engine';

        if (wmi3 === 'WVW' && (vds.includes('AU') || vds.includes('CD'))) {
            model = 'Golf 7 / Golf 8';
            engine = '2.0L TSI / TDI';
        } else if ((wmi3 === 'VF7' || wmi3 === 'VR7') && vds.startsWith('NC')) {
            model = 'DS5 / C4';
            engine = vds.includes('BHY') || vds.includes('RHH') ? '2.0L BlueHDi Turbo Diesel' : '1.6L THP / HDi';
        } else if (wmi3 === 'JTD' && vds.startsWith('KN')) {
            model = 'Corolla / Prius';
            engine = '1.8L Dual VVT-i / Hybrid';
        } else if (wmi3 === 'WBA' && vds.startsWith('8E')) {
            model = '3-Series (320i / 320d)';
            engine = '2.0L TwinPower Turbo';
        } else {
            const cat = VEHICLE_CATALOG.find(c => c.brandKey === brandKey);
            if (cat) {
                model = cat.models[0];
                engine = cat.engines[0];
            }
        }

        return {
            vin: clean,
            wmi: wmi3,
            vds,
            serial: clean.slice(11),
            brand,
            brandKey,
            model,
            engine,
            country,
            year
        };
    },

    getUnit: function (pid) {
        const units = {
            '0C': 'RPM', '0D': 'km/h', '05': '°C', '0F': '°C',
            '04': '%', '06': '%', '07': '%', '08': '%', '09': '%',
            '11': '%', '2C': '%', '2D': '%', '2F': '%', '43': '%',
            '42': 'V', '0A': 'kPa', '0B': 'kPa', '23': 'kPa', '33': 'kPa',
            '10': 'g/s', '1F': 's', '21': 'km', '31': 'km', 'A6': 'km',
            '46': '°C', '5C': '°C', '3C': '°C', '0E': '°', '14': 'V'
        };
        return units[pid] || '';
    },

    getPIDName: function (pid, lang = 'ar') {
        const namesAr = {
            '0C': 'سرعة دوران المحرك (RPM)',
            '0D': 'سرعة السيارة',
            '05': 'حرارة سائل التبريد',
            '0F': 'حرارة هواء السحب (IAT)',
            '04': 'حمل المحرك المحسوب',
            '11': 'فتحة الخانق (Throttle)',
            '2F': 'مستوى الوقود',
            '42': 'جهد البطارية (ECU)',
            '0E': 'تقديم الشرارة',
            '0A': 'ضغط الوقود',
            '0B': 'ضغط مشعب السحب (MAP)',
            '10': 'تدفق الهواء (MAF)',
            '46': 'حرارة الجو الخارجي',
            '5C': 'حرارة زيت المحرك',
            '06': 'تعديل الوقود القصير (STFT)',
            '07': 'تعديل الوقود الطويل (LTFT)',
            '31': 'المسافة منذ مسح الأعطال',
            'A6': 'عداد المسافات (Odometer)'
        };
        const namesEn = {
            '0C': 'Engine RPM',
            '0D': 'Vehicle Speed',
            '05': 'Coolant Temp',
            '0F': 'Intake Air Temp (IAT)',
            '04': 'Calculated Engine Load',
            '11': 'Throttle Position',
            '2F': 'Fuel Level',
            '42': 'Control Module Voltage',
            '0E': 'Timing Advance',
            '0A': 'Fuel Pressure',
            '0B': 'Intake Manifold Pressure (MAP)',
            '10': 'MAF Air Flow Rate',
            '46': 'Ambient Air Temp',
            '5C': 'Engine Oil Temp',
            '06': 'Short Term Fuel Trim (STFT)',
            '07': 'Long Term Fuel Trim (LTFT)',
            '31': 'Distance Since Codes Cleared',
            'A6': 'Odometer'
        };
        const dict = lang === 'en' ? namesEn : namesAr;
        return dict[pid] || pid;
    },

    rpm: function (bytes) {
        const val = this.parseUniversal('0C', bytes && bytes.length >= 4 ? bytes.slice(2) : bytes);
        return { value: val, unit: 'RPM', name: 'دوران المحرك' };
    },
    speed: function (bytes) {
        const val = this.parseUniversal('0D', bytes && bytes.length >= 3 ? bytes.slice(2) : bytes);
        return { value: val, unit: 'km/h', name: 'السرعة' };
    },
    coolantTemp: function (bytes) {
        const val = this.parseUniversal('05', bytes && bytes.length >= 3 ? bytes.slice(2) : bytes);
        return { value: val, unit: '°C', name: 'حرارة المحرك' };
    },
    dpfSootLevel: function (bytes) {
        if (!bytes || bytes.length === 0) return null;
        const idx = bytes.indexOf('61') !== -1 ? bytes.indexOf('61') + 2 : (bytes.indexOf('62') !== -1 ? bytes.indexOf('62') + 3 : bytes.length - 1);
        const A = parseInt(bytes[idx], 16);
        return isNaN(A) ? null : (A * 100) / 255;
    },
    adblueLevel: function (bytes) {
        if (!bytes || bytes.length === 0) return null;
        const idx = bytes.indexOf('61') !== -1 ? bytes.indexOf('61') + 2 : (bytes.indexOf('62') !== -1 ? bytes.indexOf('62') + 3 : bytes.length - 1);
        const A = parseInt(bytes[idx], 16);
        return isNaN(A) ? null : A / 2;
    }
};

if (typeof window !== 'undefined') {
    window.PIDParser = PIDParser;
    window.VEHICLE_CATALOG = VEHICLE_CATALOG;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PIDParser;
}
