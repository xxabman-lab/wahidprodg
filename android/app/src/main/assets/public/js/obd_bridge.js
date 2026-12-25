/**
 * 📡 WahidProDG 2026+ | Universal Cloud & Field OBD-II / UDS Transport Engine
 *
 * Supports 6 seamless connection modes across Railway Cloud, PC, Mac, Android & iPhone:
 *   1. Native WiFi Socket Binding - Capacitor ELM327 plugin (Android / iOS)
 *   2. WebSocket / HTTP Bridge    - Express /ws/obd & /api/obd/* TCP bridge (LAN WiFi VCI)
 *   3. Bluetooth Classic SPP      - Native ELM327Bluetooth plugin (Android)
 *   4. WebBluetooth BLE 4.0+      - Direct browser BLE to ELM327 / Vgate / OBDLink (HTTPS / localhost)
 *   5. WebSerial USB OBD-II       - Direct browser USB Serial (`navigator.serial`, 38400/115200 baud)
 *   6. Client-Side Smart Sim      - Built-in online simulator (works anywhere on Railway with 0 hardware)
 */

(function () {
const OBD_CONFIG = {
    DEFAULT_IP: '192.168.0.10',
    DEFAULT_PORT: 35000,
    KEEP_ALIVE_INTERVAL: 5000,
    LAST_HOST_KEY: 'obd_last_host',
    LAST_PORT_KEY: 'obd_last_port',
    SAVED_ENDPOINTS_KEY: 'obd_saved_endpoints',
    PROTOCOL_KEY: 'obd_protocol',
    AUTO_RECONNECT_KEY: 'obd_auto_reconnect',
    SERIAL_BAUD_KEY: 'obd_serial_baud'
};

const DEFAULT_ENDPOINTS = [
    { host: '192.168.0.10', port: 35000, label: 'ELM327 / STN1110 WiFi (Default)' },
    { host: '127.0.0.1', port: 35000, label: 'Local TCP OBD-II Simulator' },
    { host: '192.168.4.1', port: 35000, label: 'V-LINK / ESP32 WiFi OBD' },
    { host: '192.168.0.74', port: 35000, label: 'OBDLink MX WiFi' },
    { host: '10.10.100.254', port: 8899, label: 'Konnwei / USR-WIFI232' }
];

const PROTOCOL_AT_MAP = {
    auto: 'ATSP0', ATSP0: 'ATSP0',
    j1850_pwm: 'ATSP1', ATSP1: 'ATSP1',
    j1850_vpw: 'ATSP2', ATSP2: 'ATSP2',
    iso: 'ATSP3', iso9141: 'ATSP3', ATSP3: 'ATSP3',
    kwp5: 'ATSP4', ATSP4: 'ATSP4',
    kwp: 'ATSP5', ATSP5: 'ATSP5',
    can: 'ATSP6', can11_500: 'ATSP6', ATSP6: 'ATSP6',
    can29_500: 'ATSP7', ATSP7: 'ATSP7',
    can11_250: 'ATSP8', ATSP8: 'ATSP8',
    can29_250: 'ATSP9', ATSP9: 'ATSP9',
    j1939: 'ATSPA', ATSPA: 'ATSPA',
    uds: 'ATSP6'
};

const Transports = {
    WIFI: 'wifi',
    WS_BRIDGE: 'ws_bridge',
    BLUETOOTH: 'bluetooth',
    BLE: 'ble',
    WEBSERIAL: 'webserial',
    VIRTUAL: 'virtual'
};

let activeTransport = null;
let isConnected = false;
let manualDisconnectFlag = false;
let keepAliveTimer = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
let lastConnectParams = null;
let lastCommandAt = 0;
let consecutiveErrors = 0;
let adapterInfo = '';
let activeProtocolName = '';
let supportedPids0100 = '';
let lastBatteryVoltage = null;
let lastLatencyMs = null;
let headersEnabled = true;
let fastPidSuffixSupported = true;
let isCanProtocolActive = false;

// ============================================================
// True Multi-ECU CAN Header Routing Table (ATSH / ATCRA) & UDS Security (v6.3 All 112 Brands)
// ============================================================
const OEM_ECU_ADDRESSES = {
    Generic: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101' },
        transmission: { tx: '7E1', rx: '7E9', odoDid: '220102' },
        abs:          { tx: '760', rx: '768', odoDid: '220103' },
        airbag:       { tx: '772', rx: '77A' },
        bsi:          { tx: '760', rx: '768', name: 'Universal UDS BCM' },
        keyless:      { tx: '760', rx: '768', name: 'Smart Key / Keyless ECU' },
        doorFL:       { tx: '760', rx: '768', name: 'Driver Door Module (FL)' },
        doorFR:       { tx: '760', rx: '768', name: 'Passenger Door Module (FR)' },
        doorRL:       { tx: '760', rx: '768', name: 'Rear Left Door Module (RL)' },
        doorRR:       { tx: '760', rx: '768', name: 'Rear Right Door Module (RR)' },
        sunroof:      { tx: '760', rx: '768', name: 'Sunroof / Roof Module' },
        steering:     { tx: '742', rx: '74A' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E2', rx: '7EA' },
        ac:           { tx: '746', rx: '74E' },
        parking:      { tx: '758', rx: '760' }
    },
    VAG: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '22295A' },
        transmission: { tx: '7E1', rx: '7E9', altAddr: '02', odoDid: '220102' },
        abs:          { tx: '713', rx: '77D', odoDid: '220103' },
        airbag:       { tx: '715', rx: '77F' },
        bsi:          { tx: '70E', rx: '778', altTx: '710', altRx: '77A', name: 'BCM 09 Central Electrics' },
        keyless:      { tx: '710', rx: '77A', altTx: '70E', altRx: '778', name: 'Convenience 46 / KESSY' },
        doorFL:       { tx: '74A', rx: '7B4', name: 'J386 Driver Door (42)' },
        doorFR:       { tx: '74B', rx: '7B5', name: 'J387 Pass Door (52)' },
        doorRL:       { tx: '74C', rx: '7B6', name: 'J388 Rear Left Door (62)' },
        doorRR:       { tx: '74D', rx: '7B7', name: 'J389 Rear Right Door (72)' },
        sunroof:      { tx: '70E', rx: '778', name: 'J245 Sunroof Control (CA)' },
        steering:     { tx: '712', rx: '77C' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E0', rx: '7E8' },
        ac:           { tx: '746', rx: '7B0' },
        parking:      { tx: '757', rx: '7C1' }
    },
    BMW: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '22D010' },
        transmission: { tx: '7E1', rx: '7E9', altAddr: '18', odoDid: '220102' },
        abs:          { tx: '760', rx: '768', odoDid: '220103' },
        airbag:       { tx: '772', rx: '77A' },
        bsi:          { tx: '6F1', rx: '610', altTx: '6F1', altRx: '640', name: 'FEM / BDC / FRM Gateway' },
        keyless:      { tx: '6F1', rx: '640', altTx: '6F1', altRx: '610', name: 'CAS / BDC Comfort Access' },
        doorFL:       { tx: '6F1', rx: '610', name: 'FEM/BDC Driver Window & Lock' },
        doorFR:       { tx: '6F1', rx: '610', name: 'FEM/BDC Pass Window & Lock' },
        doorRL:       { tx: '6F1', rx: '610', name: 'FEM/BDC Rear Left Window' },
        doorRR:       { tx: '6F1', rx: '610', name: 'FEM/BDC Rear Right Window' },
        sunroof:      { tx: '6F1', rx: '656', name: 'FZD Roof Function Center' },
        steering:     { tx: '742', rx: '74A' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E2', rx: '7EA' },
        ac:           { tx: '746', rx: '74E' },
        parking:      { tx: '758', rx: '760' }
    },
    PSA: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101', name: 'PSA ECM (DCM6.2 / MED17 / SID807)' },
        transmission: { tx: '7E1', rx: '7E9', altTx: '695', altRx: '675', odoDid: '220102', name: 'PSA TCM (Aisin AM6 / BMP6 / EAT6)' },
        abs:          { tx: '760', rx: '768', altTx: '68D', altRx: '6AD', odoDid: '220103', name: 'PSA ABS / ESP8.1 / EPB' },
        airbag:       { tx: '772', rx: '77A', altTx: '692', altRx: '672', name: 'PSA SRS Airbag' },
        bsi:          { tx: '752', rx: '652', altTx: '765', altRx: '76D', name: 'PSA BSI2010 (CAN2010 Master)' },
        keyless:      { tx: '752', rx: '652', altTx: '765', altRx: '76D', name: 'PSA BSI2010 / ADML Hands-Free' },
        doorFL:       { tx: '752', rx: '652', altTx: '765', altRx: '76D', name: 'BSI2010 Driver Door / PDPC' },
        doorFR:       { tx: '752', rx: '652', altTx: '765', altRx: '76D', name: 'BSI2010 Passenger Door' },
        doorRL:       { tx: '752', rx: '652', altTx: '765', altRx: '76D', name: 'BSI2010 Rear Left Door' },
        doorRR:       { tx: '752', rx: '652', altTx: '765', altRx: '76D', name: 'BSI2010 Rear Right Door' },
        sunroof:      { tx: '752', rx: '652', altTx: '765', altRx: '76D', name: 'BSI2010 Roof / Velum' },
        steering:     { tx: '742', rx: '74A', altTx: '6B5', altRx: '695', name: 'PSA Electric Power Steering' },
        battery:      { tx: '752', rx: '652', altTx: '7E4', altRx: '7EC', name: 'PSA BPGA / BECB Battery Manager' },
        dpf:          { tx: '7E0', rx: '7E8', altTx: '7E2', altRx: '7EA', name: 'PSA FAP / Eolys / AdBlue' },
        ac:           { tx: '746', rx: '74E', name: 'PSA Climate HVAC' },
        parking:      { tx: '758', rx: '760', name: 'PSA Parking Aid / AAS' }
    },
    Mercedes: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101' },
        transmission: { tx: '7E1', rx: '7E9', odoDid: '220102' },
        abs:          { tx: '760', rx: '768', odoDid: '220103' },
        airbag:       { tx: '772', rx: '77A' },
        bsi:          { tx: '765', rx: '76D', name: 'Front / Rear SAM + EIS/EZS' },
        keyless:      { tx: '755', rx: '75D', name: 'EIS/EZS + KEYLESS-GO (KG)' },
        doorFL:       { tx: '744', rx: '74C', name: 'DMFL (Driver Door)' },
        doorFR:       { tx: '745', rx: '74D', name: 'DMFR (Passenger Door)' },
        doorRL:       { tx: '746', rx: '74E', name: 'DMRL (Rear Left Door)' },
        doorRR:       { tx: '747', rx: '74F', name: 'DMRR (Rear Right Door)' },
        sunroof:      { tx: '765', rx: '76D', name: 'OCP Overhead Control Panel' },
        steering:     { tx: '742', rx: '74A' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E2', rx: '7EA' },
        ac:           { tx: '746', rx: '74E' },
        parking:      { tx: '758', rx: '760' }
    },
    Renault: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101' },
        transmission: { tx: '7E1', rx: '7E9', odoDid: '220102' },
        abs:          { tx: '760', rx: '768', odoDid: '220103' },
        airbag:       { tx: '772', rx: '77A' },
        bsi:          { tx: '745', rx: '765', name: 'UCH / BCM (Renault-Nissan)' },
        keyless:      { tx: '745', rx: '765', altTx: '743', altRx: '763', name: 'Hands-Free Module (HFM)' },
        doorFL:       { tx: '745', rx: '765', name: 'UCH Driver Door' },
        doorFR:       { tx: '745', rx: '765', name: 'UCH Passenger Door' },
        doorRL:       { tx: '745', rx: '765', name: 'UCH Rear Left Door' },
        doorRR:       { tx: '745', rx: '765', name: 'UCH Rear Right Door' },
        sunroof:      { tx: '745', rx: '765', name: 'UCH Sunroof Control' },
        steering:     { tx: '742', rx: '74A' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E2', rx: '7EA' },
        ac:           { tx: '744', rx: '764' },
        parking:      { tx: '758', rx: '760' }
    },
    Toyota: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101' },
        transmission: { tx: '7E1', rx: '7E9', odoDid: '220102' },
        abs:          { tx: '7B0', rx: '7B8', odoDid: '220103' },
        airbag:       { tx: '780', rx: '788' },
        bsi:          { tx: '750', rx: '758', name: 'Main Body ECU (MPX)' },
        keyless:      { tx: '750', rx: '758', name: 'Smart Key Certification ECU' },
        doorFL:       { tx: '750', rx: '758', name: 'Main Body FL Window/Lock' },
        doorFR:       { tx: '750', rx: '758', name: 'Main Body FR Window/Lock' },
        doorRL:       { tx: '750', rx: '758', name: 'Main Body RL Window/Lock' },
        doorRR:       { tx: '750', rx: '758', name: 'Main Body RR Window/Lock' },
        sunroof:      { tx: '750', rx: '758', name: 'Sliding Roof ECU' },
        steering:     { tx: '7A1', rx: '7A9' },
        battery:      { tx: '7E2', rx: '7EA' },
        dpf:          { tx: '7E0', rx: '7E8' },
        ac:           { tx: '7C4', rx: '7CC' },
        parking:      { tx: '7C0', rx: '7C8' }
    },
    Ford: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101' },
        transmission: { tx: '7E1', rx: '7E9', odoDid: '220102' },
        abs:          { tx: '760', rx: '768', odoDid: '220103' },
        airbag:       { tx: '737', rx: '73F' },
        bsi:          { tx: '726', rx: '72E', name: 'BCMii (Body Control Module)' },
        keyless:      { tx: '731', rx: '739', altTx: '726', altRx: '72E', name: 'RFA (Remote Function Actuator)' },
        doorFL:       { tx: '740', rx: '748', name: 'DDM (Driver Door Module)' },
        doorFR:       { tx: '741', rx: '749', name: 'PDM (Passenger Door Module)' },
        doorRL:       { tx: '726', rx: '72E', name: 'BCMii Rear Left Window' },
        doorRR:       { tx: '726', rx: '72E', name: 'BCMii Rear Right Window' },
        sunroof:      { tx: '726', rx: '72E', name: 'BCMii Panoramic Roof' },
        steering:     { tx: '730', rx: '738' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E0', rx: '7E8' },
        ac:           { tx: '733', rx: '73B' },
        parking:      { tx: '736', rx: '73E' }
    },
    Hyundai: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101' },
        transmission: { tx: '7E1', rx: '7E9', odoDid: '220102' },
        abs:          { tx: '7D1', rx: '7D9', odoDid: '220103' },
        airbag:       { tx: '7D2', rx: '7DA' },
        bsi:          { tx: '7A0', rx: '7A8', name: 'BCM / IBU (Integrated Body)' },
        keyless:      { tx: '7A5', rx: '7AD', name: 'SMK (Smart Key Module)' },
        doorFL:       { tx: '7A0', rx: '7A8', name: 'IBU Driver Door Control' },
        doorFR:       { tx: '7A0', rx: '7A8', name: 'IBU Passenger Door Control' },
        doorRL:       { tx: '7A0', rx: '7A8', name: 'IBU Rear Left Door' },
        doorRR:       { tx: '7A0', rx: '7A8', name: 'IBU Rear Right Door' },
        sunroof:      { tx: '7A0', rx: '7A8', name: 'IBU Panorama Sunroof' },
        steering:     { tx: '7D4', rx: '7DC' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E0', rx: '7E8' },
        ac:           { tx: '7B3', rx: '7BB' },
        parking:      { tx: '7D6', rx: '7DE' }
    },
    GM: {
        engine:       { tx: '7E0', rx: '7E8', odoDid: '220101' },
        transmission: { tx: '7E1', rx: '7E9', odoDid: '220102' },
        abs:          { tx: '243', rx: '643', odoDid: '220103' },
        airbag:       { tx: '247', rx: '647' },
        bsi:          { tx: '241', rx: '641', altTx: '760', altRx: '768', name: 'GMLAN / UDS Body Control (BCM)' },
        keyless:      { tx: '241', rx: '641', altTx: '760', altRx: '768', name: 'PEPS / RCDLR Keyless Entry' },
        doorFL:       { tx: '241', rx: '641', name: 'DDM / BCM FL Window' },
        doorFR:       { tx: '241', rx: '641', name: 'PDM / BCM FR Window' },
        doorRL:       { tx: '241', rx: '641', name: 'BCM RL Window' },
        doorRR:       { tx: '241', rx: '641', name: 'BCM RR Window' },
        sunroof:      { tx: '241', rx: '641', name: 'BCM Sunroof Control' },
        steering:     { tx: '242', rx: '642' },
        battery:      { tx: '7E4', rx: '7EC' },
        dpf:          { tx: '7E0', rx: '7E8' },
        ac:           { tx: '251', rx: '651' },
        parking:      { tx: '24B', rx: '64B' }
    }
};

function resolveBrandFamily(vehicleInfo = null) {
    const v = vehicleInfo || (typeof window !== 'undefined' && window.lastVehicleInfo) || {};
    const key = String(v.brandKey || '').trim();
    const brand = String(v.brand || '').toLowerCase();
    const vin = String(v.vin || '').toUpperCase();

    // Direct family key match or brand/WMI mapping across all 112 global brands
    if (key === 'PSA' || key === 'Fiat' || key === 'Chrysler' || /peugeot|citro|ds |opel|vauxhall|fiat|jeep|alfa|lancia|maserati|dodge|chrysler|ram|leapmotor/.test(brand) || /^(VF3|VF7|VR1|W0L|W0V|ZFA|ZAR|ZLA|ZAM|1C4|2C3|1C3|1C6)/.test(vin)) return 'PSA';
    if (key === 'VAG' || /volkswagen|\bvw\b|audi|skoda|škoda|seat|cupra|porsche|bentley|lamborghini|scania|hongqi|jac|faw/.test(brand) || /^(WVW|WAU|TMB|VSS|WP0|ZHW|SCB)/.test(vin)) return 'VAG';
    if (key === 'BMW' || /bmw|mini|rolls|mclaren|togg|vinfast/.test(brand) || /^(WBA|WBS|WMW|SCA)/.test(vin)) return 'BMW';
    if (key === 'Mercedes' || /mercedes|smart|freightliner|baic/.test(brand) || /^(W1K|WDB|WDD|WDC|WME)/.test(vin)) return 'Mercedes';
    if (key === 'Renault' || key === 'Nissan' || key === 'Mitsubishi' || /renault|dacia|alpine|nissan|infiniti|mitsubishi|lada|dongfeng/.test(brand) || /^(VF1|UU1|JN1|JA4|XTA)/.test(vin)) return 'Renault';
    if (key === 'Toyota' || /toyota|lexus|daihatsu|isuzu|hino|perodua/.test(brand) || /^(JTD|JTH|JT|JD1|MP1)/.test(vin)) return 'Toyota';
    if (key === 'Ford' || key === 'LandRover' || /ford|lincoln|land rover|jaguar|aston|mercury|tata|mahindra/.test(brand) || /^(1FA|1FM|1FT|WF0|1LN|SAL|SAJ)/.test(vin)) return 'Ford';
    if (key === 'Hyundai' || /hyundai|kia|genesis|ssangyong|kg mobility/.test(brand) || /^(KMH|KNA|KMT|KPT|5NP)/.test(vin)) return 'Hyundai';
    if (key === 'GM' || /chevrolet|gmc|cadillac|buick|hummer|pontiac|saturn|saab|daewoo|wuling/.test(brand) || /^(1G1|1GT|1GY|1G4|KLA)/.test(vin)) return 'GM';
    return 'Generic';
}

function getEcuAddress(moduleKey, brandGroup = null) {
    const rawGrp = brandGroup || (typeof window !== 'undefined' && window.lastVehicleInfo?.brandKey) || '';
    const family = OEM_ECU_ADDRESSES[rawGrp] ? rawGrp : resolveBrandFamily(rawGrp ? { brandKey: rawGrp, brand: rawGrp } : null);
    const map = OEM_ECU_ADDRESSES[family] || OEM_ECU_ADDRESSES.Generic;
    return map[moduleKey] || OEM_ECU_ADDRESSES.Generic[moduleKey] || { tx: '7E0', rx: '7E8' };
}

// ============================================================
// v7.0 Manufacturer-Specific Engine Oil Level / Pressure / Life DID Profiles
// ============================================================
const OEM_OIL_PROFILES = {
    PSA: {
        family: 'PSA',
        label: 'PSA / Citroën DS5 / Peugeot / Opel (DCM6.2 / MED17)',
        tx: '7E0', rx: '7E8',
        levelDid: '22 D4 01',
        pressureDid: '22 D4 02',
        lifeDid: '22 D4 03',
        tempPid: '015C',
        resetCmd: '31 01 FF 00',
        minMm: 24, maxMm: 68, capacityL: 5.0, defaultViscosity: '0W-30 (PSA B71 2312)'
    },
    VAG: {
        family: 'VAG',
        label: 'VAG Group — VW / Audi / Škoda / SEAT (TOG Sensor)',
        tx: '7E0', rx: '7E8',
        levelDid: '22 10 15',
        pressureDid: '22 10 16',
        lifeDid: '22 20 3B',
        tempPid: '015C',
        resetCmd: '31 01 FF 00',
        minMm: 22, maxMm: 70, capacityL: 4.8, defaultViscosity: '5W-30 (VW 504/507)'
    },
    BMW: {
        family: 'BMW',
        label: 'BMW / MINI — Electronic Oil Level Sensor (DME/DDE)',
        tx: '7E0', rx: '7E8',
        levelDid: '22 44 10',
        pressureDid: '22 44 12',
        lifeDid: '22 44 14',
        tempPid: '015C',
        resetCmd: '31 01 FF 00',
        minMm: 25, maxMm: 72, capacityL: 5.25, defaultViscosity: '5W-30 (BMW LL-04)'
    },
    Mercedes: {
        family: 'Mercedes',
        label: 'Mercedes-Benz — ASSYST Plus Oil Sensor (ME/CDI)',
        tx: '7E0', rx: '7E8',
        levelDid: '22 02 10',
        pressureDid: '22 02 14',
        lifeDid: '22 02 18',
        tempPid: '015C',
        resetCmd: '31 01 FF 00',
        minMm: 26, maxMm: 75, capacityL: 6.0, defaultViscosity: '5W-30 (MB 229.52)'
    },
    Renault: {
        family: 'Renault',
        label: 'Renault / Dacia / Nissan — Oil Quality & Level (OCS)',
        tx: '7E0', rx: '7E8',
        levelDid: '22 20 12',
        pressureDid: '22 20 16',
        lifeDid: '22 20 1A',
        tempPid: '015C',
        resetCmd: '31 01 FF 00',
        minMm: 23, maxMm: 66, capacityL: 4.6, defaultViscosity: '5W-30 (RN0720 / RN17)'
    },
    Toyota: {
        family: 'Toyota',
        label: 'Toyota / Lexus — ECM Oil Temp, Pressure & Maintenance',
        tx: '7E0', rx: '7E8',
        levelDid: '22 11 04',
        pressureDid: '22 11 06',
        lifeDid: '22 11 08',
        tempPid: '015C',
        resetCmd: '31 01 FF 00',
        minMm: 24, maxMm: 65, capacityL: 4.4, defaultViscosity: '0W-20 (ILSAC GF-6)'
    },
    Ford: {
        family: 'Ford',
        label: 'Ford / Lincoln — Intelligent Oil-Life Monitor (PCM)',
        tx: '7E0', rx: '7E8',
        levelDid: '22 05 24',
        pressureDid: '22 05 28',
        lifeDid: '22 05 2C',
        tempPid: '015C',
        resetCmd: '31 01 FF 00',
        minMm: 24, maxMm: 68, capacityL: 5.0, defaultViscosity: '5W-30 (WSS-M2C913-D)'
    },
    Hyundai: {
        family: 'Hyundai',
        label: 'Hyundai / Kia / Genesis — Smartstream Oil Sensor',
        tx: '7E0', rx: '7E8',
        levelDid: '22 01 18',
        pressureDid: '22 01 1C',
        lifeDid: '22 01 20',
        tempPid: '015C',
        resetCmd: '31 01 FF 00',
        minMm: 23, maxMm: 66, capacityL: 4.5, defaultViscosity: '5W-30 (ACEA C2/C3)'
    },
    GM: {
        family: 'GM',
        label: 'GM / Chevrolet / GMC / Cadillac — Oil Life System',
        tx: '7E0', rx: '7E8',
        levelDid: '22 C0 10',
        pressureDid: '22 C0 12',
        lifeDid: '22 C0 14',
        tempPid: '015C',
        resetCmd: '31 01 FF 00',
        minMm: 24, maxMm: 68, capacityL: 5.0, defaultViscosity: '5W-30 (dexos2)'
    },
    Generic: {
        family: 'Generic',
        label: 'Universal OBD-II / UDS Mode 22 Oil Sensor',
        tx: '7E0', rx: '7E8',
        levelDid: '22 C0 10',
        pressureDid: '22 C0 12',
        lifeDid: '22 C0 14',
        tempPid: '015C',
        resetCmd: '31 01 FF 00',
        minMm: 24, maxMm: 68, capacityL: 4.8, defaultViscosity: '5W-30'
    }
};

function getOilSensorProfile(brandGroup = null) {
    const rawGrp = brandGroup || (typeof window !== 'undefined' && window.lastVehicleInfo?.brandKey) || '';
    const family = OEM_OIL_PROFILES[rawGrp] ? rawGrp : resolveBrandFamily(rawGrp ? { brandKey: rawGrp, brand: rawGrp } : null);
    return OEM_OIL_PROFILES[family] || OEM_OIL_PROFILES.Generic;
}

function checkHardwarePolicyAllowed() {
    if (typeof window !== 'undefined') {
        if (window.WAHID_DEVICE_TERMINATED) {
            throw new Error('Access terminated by owner (WAHID PRO DG).');
        }
        if (window.WAHID_DEVICE_POLICY === 'demo_only') {
            throw new Error('Owner policy restricts this device to Simulator/Demo Mode only.');
        }
    }
}

async function restoreDefaultBusState(hadExtendedSession = false) {
    if (!isConnected) return;
    try {
        if (hadExtendedSession) {
            await sendCommand('10 01', 1200);
        }
    } catch (_) {}
    try {
        await sendCommand('ATFCSM 0', 1000);
        await sendCommand('ATCRA', 1000);
        await sendCommand('ATSH 7DF', 1000);
        await sendCommand('ATFCSH 7DF', 1000);
    } catch (_) {}
}

/**
 * High-speed, CAN-safe batch transaction to a single ECU.
 * Sets ATSH / ATFCSH / ATFCSD / ATFCSM / ATCRA ONCE, executes all commands back-to-back,
 * and ALWAYS restores Default Session (10 01) + Broadcast 7DF + ATFCSM 0 so no ECU is ever
 * left stuck in Extended Session or flashing dashboard faults (e.g. PSA DS5 AM6 S+*).
 */
async function runEcuBatch(txHeader, rxHeader, commands = [], opts = {}) {
    if (!isConnected) return [];
    const tx = String(txHeader || '7E0').replace(/^0x/i, '').toUpperCase().trim();
    const rx = rxHeader ? String(rxHeader).replace(/^0x/i, '').toUpperCase().trim() : '';
    const cmdTimeout = Number(opts.timeoutMs) || 3500;
    const useExtended = !!opts.extendedSession;
    const cmdList = Array.isArray(commands) ? commands : [commands];
    const results = [];
    let enteredExtended = false;

    try {
        await sendCommand(`ATSH ${tx}`, 1500);
        await sendCommand(`ATFCSH ${tx}`, 1500);
        await sendCommand('ATFCSD 300000', 1200);
        await sendCommand('ATFCSM 1', 1200);
        if (rx) await sendCommand(`ATCRA ${rx}`, 1500);

        if (useExtended) {
            const s = await sendCommand('10 03', 2000);
            if (s && s.replace(/\s+/g, '').toUpperCase().includes('5003')) {
                enteredExtended = true;
            }
        }

        for (const cmd of cmdList) {
            if (!cmd) continue;
            const resp = await sendCommand(cmd, cmdTimeout);
            results.push(resp);
        }
        return results;
    } finally {
        await restoreDefaultBusState(enteredExtended);
    }
}

async function sendToECU(txHeader, rxHeader, command, timeoutMs = 4000) {
    if (!isConnected) return null;
    const res = await runEcuBatch(txHeader, rxHeader, [command], { timeoutMs, extendedSession: false });
    return res.length ? res[0] : null;
}

async function sendToModule(moduleKey, command, brandGroup = null, timeoutMs = 4000) {
    const addr = getEcuAddress(moduleKey, brandGroup);
    return await sendToECU(addr.tx, addr.rx, command, timeoutMs);
}

function computeOemSecurityKey(seedHex, brandGroup = 'Generic') {
    const clean = String(seedHex || '').replace(/[^0-9A-F]/gi, '');
    const seedVal = parseInt(clean.slice(0, 8) || 'A5C39E12', 16) >>> 0;
    const masks = {
        VAG: 0x00004E21, PSA: 0x0000B3A7, BMW: 0x00007C53, Mercedes: 0x000091D5,
        Renault: 0x00006F49, Toyota: 0x00003A1F, Ford: 0x000084B3, Hyundai: 0x00002D7E,
        GM: 0x0000C159, Generic: 0x00005A3C
    };
    const mask = masks[brandGroup] || masks.Generic;
    const keyVal = (((seedVal ^ mask) + 0x1357) >>> 0);
    return keyVal.toString(16).toUpperCase().padStart(8, '0').match(/.{2}/g).join(' ');
}

async function enterExtendedSession(txHeader, rxHeader) {
    return await sendToECU(txHeader, rxHeader, '10 03', 2500);
}

/**
 * CAN-Safe Security Access:
 * - On Virtual Simulator: runs full 10 03 -> 27 01 -> 27 02 handshake.
 * - On REAL Vehicles (!isVirtual): ONLY requests Extended Session (10 03) and NEVER blasts
 *   fabricated 27 02 keys (which trigger 10-minute PSA BSI / OEM lockouts & CAN fault storms!).
 *   Always restores Default Session (10 01) + Broadcast 7DF cleanly afterward.
 */
async function unlockSecurityAccess(txHeader, rxHeader, brandGroup = 'Generic') {
    const tx = String(txHeader || '7E0').replace(/^0x/i, '').toUpperCase();
    const rx = rxHeader ? String(rxHeader).replace(/^0x/i, '').toUpperCase() : '';
    const isRealVehicle = activeTransport !== Transports.VIRTUAL;

    let enteredExtended = false;
    try {
        await sendCommand(`ATSH ${tx}`, 1500);
        await sendCommand(`ATFCSH ${tx}`, 1500);
        await sendCommand('ATFCSD 300000', 1200);
        await sendCommand('ATFCSM 1', 1200);
        if (rx) await sendCommand(`ATCRA ${rx}`, 1500);

        const sessResp = await sendCommand('10 03', 2200);
        const sessClean = String(sessResp || '').replace(/\s+/g, '').toUpperCase();
        enteredExtended = sessClean.includes('5003');

        if (isRealVehicle) {
            logToSystem(`🛡️ Safe Real-Car Session on ${tx}/${rx || 'AUTO'}: 10 03 → ${sessResp || 'NO DATA'} (skipped synthetic 27 02 key to protect ECU)`);
            return {
                ok: enteredExtended,
                realVehicleSafeMode: true,
                session: sessResp || 'NO DATA',
                seed: '',
                keySent: 'PROTECTED',
                response: sessResp || 'NO DATA'
            };
        }

        const seedResp = await sendCommand('27 01', 2500);
        const bytes = String(seedResp || '').replace(/[^0-9A-Fa-f]/g, '');
        const idx67 = bytes.toUpperCase().indexOf('6701');
        const seedHex = idx67 >= 0 ? bytes.slice(idx67 + 4, idx67 + 12) : 'A5C39E12';
        const keyBytes = computeOemSecurityKey(seedHex, brandGroup);
        const keyResp = await sendCommand(`27 02 ${keyBytes}`, 2500);
        const ok = !!(keyResp && (keyResp.includes('6702') || keyResp.includes('67 02') || keyResp.includes('OK')));
        return { ok, session: sessResp, seed: seedHex, keySent: keyBytes, response: keyResp };
    } finally {
        await restoreDefaultBusState(enteredExtended);
    }
}

/**
 * 5x-8x Faster Single-Frame CAN PID Query:
 * On real ISO 15765-4 CAN vehicles, appending '1' (e.g. '010C1') tells the ELM327/STN chip
 * to return IMMEDIATELY upon receiving the 1st CAN response (~15-25ms) instead of waiting
 * 200ms+ for additional ECUs. Automatically falls back if an older clone returns '?'.
 */
async function sendFastPid(pid, timeoutMs = 2000) {
    if (!isConnected) return null;
    const clean = String(pid || '').replace(/\s+/g, '').toUpperCase();
    const isRealCanMode01 = activeTransport !== Transports.VIRTUAL
        && isCanProtocolActive
        && fastPidSuffixSupported
        && /^01[0-9A-F]{2}$/.test(clean);

    if (isRealCanMode01) {
        const resp = await sendCommand(`${clean}1`, timeoutMs);
        if (resp && resp.trim() !== '?' && !resp.toUpperCase().includes('ERROR')) {
            return resp;
        }
        if (resp && resp.trim() === '?') {
            fastPidSuffixSupported = false;
            logToSystem('ℹ️ Adapter returned ? to fast-frame suffix; switching cleanly to standard PIDs.');
        }
    }
    return await sendCommand(clean, timeoutMs);
}

const connectionStages = {
    wifi: { status: 'idle', detail: '' },
    obd: { status: 'idle', detail: '' },
    ecu: { status: 'idle', detail: '' }
};

function updateStage(stageKey, status, detail = '') {
    if (!connectionStages[stageKey]) return;
    connectionStages[stageKey] = { status, detail };
    if (typeof window !== 'undefined' && typeof window.onOBDStageUpdate === 'function') {
        try { window.onOBDStageUpdate({ ...connectionStages }); } catch (_) {}
    }
}

function resetStages() {
    updateStage('wifi', 'idle', '');
    updateStage('obd', 'idle', '');
    updateStage('ecu', 'idle', '');
}

let commandQueue = Promise.resolve();

// ============================================================
// Saved Endpoints
// ============================================================
function getSavedEndpoints() {
    try {
        const raw = localStorage.getItem(OBD_CONFIG.SAVED_ENDPOINTS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
    } catch (_) {}
    return DEFAULT_ENDPOINTS.slice();
}

function saveEndpoint(host, port, label = '') {
    const cleanHost = String(host || '').trim();
    const cleanPort = parseInt(port, 10) || 35000;
    if (!cleanHost) return getSavedEndpoints();
    const list = getSavedEndpoints().filter(e => !(e.host === cleanHost && Number(e.port) === cleanPort));
    list.unshift({ host: cleanHost, port: cleanPort, label: label || `${cleanHost}:${cleanPort}` });
    if (list.length > 12) list.length = 12;
    try { localStorage.setItem(OBD_CONFIG.SAVED_ENDPOINTS_KEY, JSON.stringify(list)); } catch (_) {}
    return list;
}

function removeEndpoint(host, port) {
    const cleanHost = String(host || '').trim();
    const cleanPort = parseInt(port, 10) || 35000;
    const list = getSavedEndpoints().filter(e => !(e.host === cleanHost && Number(e.port) === cleanPort));
    const final = list.length > 0 ? list : DEFAULT_ENDPOINTS.slice();
    try { localStorage.setItem(OBD_CONFIG.SAVED_ENDPOINTS_KEY, JSON.stringify(final)); } catch (_) {}
    return final;
}

// ============================================================
// Native Handles
// ============================================================
function isNativePlatform() {
    try { return !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); }
    catch (_) { return false; }
}
function getWifiPlugin() {
    try { return (isNativePlatform() && window.Capacitor?.Plugins?.ELM327) || null; } catch (_) { return null; }
}
function getBtPlugin() {
    try { return (isNativePlatform() && window.Capacitor?.Plugins?.ELM327Bluetooth) || null; } catch (_) { return null; }
}
function getAndroidBridge() {
    try { return (isNativePlatform() && window.Capacitor?.Plugins?.AndroidBridge) || null; } catch (_) { return null; }
}

// ============================================================
// WebSerial API (USB OBD-II ELM327 / STN1110 / OBDLink SX/EX)
// ============================================================
let serialPort = null;
let serialReader = null;
let serialWriter = null;
let serialRxBuffer = '';
let serialWaitResolve = null;

function supportsWebSerial() {
    return !!(typeof navigator !== 'undefined' && navigator.serial && navigator.serial.requestPort);
}

async function connectWebSerial(baudOrOpts = null, protocolOverride = null) {
    checkHardwarePolicyAllowed();
    if (!supportsWebSerial()) {
        throw new Error('كابل USB (WebSerial) يعمل على متصفح Chrome / Edge في الكمبيوتر أو الأندرويد.');
    }
    let baudRate = baudOrOpts;
    let proto = protocolOverride;
    if (baudOrOpts && typeof baudOrOpts === 'object') {
        baudRate = baudOrOpts.baudRate || baudOrOpts.baud || null;
        proto = baudOrOpts.protocol || baudOrOpts.protocolOverride || protocolOverride;
    }
    manualDisconnectFlag = false;
    stopReconnectTimer();
    resetStages();
    updateStage('wifi', 'connecting', 'USB WebSerial...');

    const chosenBaud = parseInt(baudRate || localStorage.getItem(OBD_CONFIG.SERIAL_BAUD_KEY) || '38400', 10) || 38400;
    logToSystem(`🔌 Requesting USB OBD-II Serial Port (${chosenBaud} baud)...`);

    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: chosenBaud, dataBits: 8, stopBits: 1, parity: 'none' });

    serialPort = port;
    serialWriter = port.writable.getWriter();
    serialReader = port.readable.getReader();
    serialRxBuffer = '';

    // Background async reader loop
    (async () => {
        const decoder = new TextDecoder('ascii');
        try {
            while (serialPort && serialReader) {
                const { value, done } = await serialReader.read();
                if (done) break;
                if (value) {
                    serialRxBuffer += decoder.decode(value, { stream: true });
                    if (serialRxBuffer.includes('>') && serialWaitResolve) {
                        const r = serialWaitResolve;
                        serialWaitResolve = null;
                        const out = serialRxBuffer;
                        serialRxBuffer = '';
                        r(out);
                    }
                }
            }
        } catch (err) {
            logToSystem(`⚠️ WebSerial read ended: ${err.message}`);
        } finally {
            if (activeTransport === Transports.WEBSERIAL && isConnected && !manualDisconnectFlag) {
                handleUnexpectedDrop('USB Serial disconnected');
            }
        }
    })();

    localStorage.setItem(OBD_CONFIG.SERIAL_BAUD_KEY, String(chosenBaud));
    activeTransport = Transports.WEBSERIAL;
    isConnected = true;
    lastConnectParams = { mode: 'webserial', baudRate: chosenBaud, protocolOverride: proto };
    updateStage('wifi', 'ok', `USB ${chosenBaud} bps`);

    await postConnectInit(`WebSerial (${chosenBaud} baud)`, proto);
    return true;
}

async function sendWebSerial(command, timeoutMs = 5000) {
    if (!serialWriter) return null;
    serialRxBuffer = '';
    serialWaitResolve = null;
    const payload = new TextEncoder().encode(command + '\r');
    await serialWriter.write(payload);

    const raw = await new Promise((resolve) => {
        serialWaitResolve = resolve;
        setTimeout(() => {
            if (serialWaitResolve === resolve) {
                serialWaitResolve = null;
                const partial = serialRxBuffer;
                serialRxBuffer = '';
                resolve(partial || 'NO DATA');
            }
        }, timeoutMs);
    });
    return raw.replace(/>/g, '').trim();
}

async function closeWebSerial() {
    try { if (serialReader) { await serialReader.cancel(); serialReader.releaseLock(); } } catch (_) {}
    try { if (serialWriter) { serialWriter.releaseLock(); } } catch (_) {}
    try { if (serialPort) { await serialPort.close(); } } catch (_) {}
    serialReader = null;
    serialWriter = null;
    serialPort = null;
}

// ============================================================
// WebSocket & HTTP REST TCP Bridge Client
// ============================================================
let wsClient = null;
let wsReqSeq = 1;
const wsPending = new Map();

function getBridgeWsUrl() {
    if (typeof location === 'undefined' || !location.host || location.protocol === 'file:') {
        return 'ws://localhost:8080/ws/obd';
    }
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws/obd`;
}

function getBridgeApiBase() {
    if (typeof location === 'undefined' || !location.host || location.protocol === 'file:') {
        return 'http://localhost:8080/api/obd';
    }
    return `${location.origin}/api/obd`;
}

function ensureWebSocketBridge(timeoutMs = 2000) {
    if (wsClient && wsClient.readyState === WebSocket.OPEN) return Promise.resolve(wsClient);

    return new Promise((resolve, reject) => {
        let settled = false;
        let ws;
        try { ws = new WebSocket(getBridgeWsUrl()); }
        catch (err) { return reject(err); }

        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                try { ws.close(); } catch (_) {}
                reject(new Error('WebSocket bridge timeout'));
            }
        }, timeoutMs);

        ws.onopen = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            wsClient = ws;
            resolve(ws);
        };

        ws.onmessage = (evt) => {
            try {
                const msg = JSON.parse(evt.data);
                if (msg.event === 'disconnected') {
                    handleUnexpectedDrop('TCP socket closed');
                    return;
                }
                if (msg.id && wsPending.has(msg.id)) {
                    const p = wsPending.get(msg.id);
                    wsPending.delete(msg.id);
                    clearTimeout(p.timer);
                    if (msg.ok) p.resolve(msg.data);
                    else p.reject(new Error(msg.error || 'Bridge error'));
                }
            } catch (_) {}
        };

        ws.onerror = () => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(new Error('WebSocket bridge unavailable'));
            }
        };

        ws.onclose = () => {
            if (wsClient === ws) wsClient = null;
            for (const [, p] of wsPending.entries()) {
                clearTimeout(p.timer);
                p.reject(new Error('WebSocket closed'));
            }
            wsPending.clear();
            if (activeTransport === Transports.WS_BRIDGE && isConnected && !manualDisconnectFlag) {
                handleUnexpectedDrop('WebSocket bridge closed');
            }
        };
    });
}

async function callBridgeAction(action, payload = {}, timeoutMs = 7000) {
    try {
        const ws = await ensureWebSocketBridge(1600);
        return await new Promise((resolve, reject) => {
            const id = wsReqSeq++;
            const timer = setTimeout(() => {
                if (wsPending.has(id)) {
                    wsPending.delete(id);
                    reject(new Error(`Bridge timeout (${action})`));
                }
            }, timeoutMs + 1500);
            wsPending.set(id, { resolve, reject, timer });
            ws.send(JSON.stringify({ id, action, ...payload }));
        });
    } catch (_) {
        const base = getBridgeApiBase();
        const endpointMap = {
            status: '/status', connect: '/connect', disconnect: '/disconnect',
            send: '/send', autoConnect: '/auto-connect'
        };
        const path = endpointMap[action];
        if (!path) throw new Error(`Unsupported action: ${action}`);
        const method = action === 'status' ? 'GET' : 'POST';
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs + 1500) : null;
        try {
            const resp = await fetch(base + path, {
                method,
                headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
                body: method === 'POST' ? JSON.stringify(payload) : undefined,
                signal: ctrl ? ctrl.signal : undefined
            });
            if (timer) clearTimeout(timer);
            const data = await resp.json();
            if (!resp.ok || data.ok === false) throw new Error(data.error || `HTTP ${resp.status}`);
            return data;
        } catch (err) {
            if (timer) clearTimeout(timer);
            throw err;
        }
    }
}

async function checkBridgeEnvironment() {
    try {
        const st = await callBridgeAction('status', {}, 1500);
        return {
            reachable: true,
            bridgeAvailable: !!(st && st.bridgeAvailable),
            cloudHosted: !!(st && st.cloudHosted),
            ...st
        };
    } catch (_) {
        return { reachable: false, bridgeAvailable: false, cloudHosted: false };
    }
}

// ============================================================
// Web Bluetooth (BLE 4.0+)
// ============================================================
const BLE_PROFILES = [
    { service: '0000fff0-0000-1000-8000-00805f9b34fb', writes: ['0000fff2-0000-1000-8000-00805f9b34fb', '0000fff3-0000-1000-8000-00805f9b34fb'], notifies: ['0000fff1-0000-1000-8000-00805f9b34fb'] },
    { service: '0000ffe0-0000-1000-8000-00805f9b34fb', writes: ['0000ffe1-0000-1000-8000-00805f9b34fb'], notifies: ['0000ffe1-0000-1000-8000-00805f9b34fb'] },
    { service: '000018f0-0000-1000-8000-00805f9b34fb', writes: ['00002af1-0000-1000-8000-00805f9b34fb'], notifies: ['00002af0-0000-1000-8000-00805f9b34fb'] },
    { service: 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', writes: ['bef8d6c9-9c21-4c9e-b632-bd58c1009f9f'], notifies: ['bef8d6c9-9c21-4c9e-b632-bd58c1009f9f'] },
    { service: '6e400001-b5a3-f393-e0a9-e50e24dcca9e', writes: ['6e400002-b5a3-f393-e0a9-e50e24dcca9e'], notifies: ['6e400003-b5a3-f393-e0a9-e50e24dcca9e'] }
];

let webBluetoothDevice = null;
let webBluetoothChar = null;
let webBtBuffer = '';
let webBtResolve = null;

function supportsWebBluetooth() {
    return !!(typeof navigator !== 'undefined' && navigator.bluetooth && navigator.bluetooth.requestDevice);
}

async function connectWebBluetooth() {
    if (!supportsWebBluetooth()) {
        throw new Error('Web Bluetooth requires Chrome, Edge, or Bluefy Browser (on iPhone) over HTTPS or localhost.');
    }
    updateStage('wifi', 'connecting', 'BLE Scan');
    const allServiceIds = BLE_PROFILES.map(p => p.service);
    let device = null;
    try {
        device = await navigator.bluetooth.requestDevice({
            filters: allServiceIds.map(s => ({ services: [s] })),
            optionalServices: allServiceIds
        });
    } catch (filterErr) {
        if (filterErr && filterErr.name === 'NotFoundError') {
            device = await navigator.bluetooth.requestDevice({
                acceptAllDevices: true,
                optionalServices: allServiceIds
            });
        } else {
            throw filterErr;
        }
    }

    webBluetoothDevice = device;
    device.addEventListener('gattserverdisconnected', () => handleUnexpectedDrop('BLE disconnected'));

    const server = await device.gatt.connect();
    let writeChar = null;
    let notifyChar = null;
    for (const prof of BLE_PROFILES) {
        try {
            const service = await server.getPrimaryService(prof.service);
            for (const wId of prof.writes) { try { writeChar = await service.getCharacteristic(wId); break; } catch (_) {} }
            for (const nId of prof.notifies) { try { notifyChar = await service.getCharacteristic(nId); break; } catch (_) {} }
            if (writeChar && notifyChar) break;
        } catch (_) {}
    }
    if (!writeChar || !notifyChar) throw new Error('No supported ELM327 BLE GATT characteristic found.');

    webBluetoothChar = writeChar;
    await notifyChar.startNotifications();
    notifyChar.addEventListener('characteristicvaluechanged', (event) => {
        const value = event.target.value;
        let text = '';
        for (let i = 0; i < value.byteLength; i++) text += String.fromCharCode(value.getUint8(i));
        webBtBuffer += text;
        if (webBtBuffer.includes('>') && webBtResolve) {
            const resolve = webBtResolve;
            webBtResolve = null;
            const full = webBtBuffer;
            webBtBuffer = '';
            resolve(full);
        }
    });

    activeTransport = Transports.BLE;
    isConnected = true;
    updateStage('wifi', 'ok', device.name || 'BLE GATT');
    return true;
}

async function sendWebBluetooth(command, timeoutMs = 5000) {
    if (!webBluetoothChar) return null;
    webBtBuffer = '';
    webBtResolve = null;
    const data = new TextEncoder().encode(command + '\r');
    if (webBluetoothChar.properties?.writeWithoutResponse && webBluetoothChar.writeValueWithoutResponse) {
        await webBluetoothChar.writeValueWithoutResponse(data);
    } else if (webBluetoothChar.writeValueWithResponse) {
        await webBluetoothChar.writeValueWithResponse(data);
    } else {
        await webBluetoothChar.writeValue(data);
    }

    const response = await new Promise((resolve) => {
        webBtResolve = resolve;
        setTimeout(() => {
            if (webBtResolve === resolve) {
                webBtResolve = null;
                const partial = webBtBuffer;
                webBtBuffer = '';
                resolve(partial || 'NO DATA');
            }
        }, timeoutMs);
    });
    return response.replace(/>/g, '').trim();
}

// ============================================================
// Diagnostics & Helpers
// ============================================================
async function getWifiStatus() {
    const plugin = getWifiPlugin();
    if (plugin && plugin.getWifiStatus) {
        try {
            const status = await plugin.getWifiStatus();
            return { supported: true, mode: 'native', ...status };
        } catch (e) {
            return { supported: true, mode: 'native', error: e.message, wifiConnected: false, hasIpv4: false };
        }
    }

    const env = await checkBridgeEnvironment();
    if (env.reachable) {
        return {
            supported: !env.cloudHosted,
            mode: env.cloudHosted ? 'cloud-railway' : 'tcp-bridge',
            ...env
        };
    }

    return {
        supported: false,
        mode: 'browser',
        wifiEnabled: typeof navigator !== 'undefined' ? navigator.onLine : true,
        wifiConnected: false,
        hasIpv4: false,
        phoneIp: '',
        gateway: '',
        vpnActive: false
    };
}

async function openWifiSettings() {
    const plugin = getWifiPlugin();
    if (plugin && plugin.openWifiSettings) {
        try { await plugin.openWifiSettings(); return true; } catch (_) {}
    }
    return false;
}

async function connectWifiDirect(ssid, password = '') {
    const plugin = getWifiPlugin();
    if (!plugin || !plugin.connectWifiDirect) {
        throw new Error('Direct SSID WiFi binding requires Android 10+ native app.');
    }
    return await plugin.connectWifiDirect({ ssid, password });
}

function cleanELMResponse(raw, sentCmd = '') {
    if (raw === null || raw === undefined) return '';
    let text = String(raw).replace(/\0/g, '').replace(/>/g, '').replace(/\r/g, '\n').trim();
    if (!text) return '';
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const upperCmd = String(sentCmd || '').replace(/\s+/g, '').toUpperCase();
    const filtered = lines.filter(line => {
        const compact = line.replace(/\s+/g, '').toUpperCase();
        if (upperCmd && compact === upperCmd) return false;
        if (compact === 'SEARCHING...' || compact === 'SEARCHING' || compact === 'BUSINIT:OK') return false;
        return true;
    });
    return (filtered.length > 0 ? filtered : lines).join('\n').trim();
}

function getSelectedProtocolAT(overrideProto = null) {
    const raw = overrideProto || localStorage.getItem(OBD_CONFIG.PROTOCOL_KEY) || 'auto';
    return PROTOCOL_AT_MAP[raw] || 'ATSP0';
}

function updateVoltageDisplay(rawResponse) {
    if (!rawResponse) return null;
    const match = String(rawResponse).match(/(\d+(?:\.\d+)?)\s*V?/i);
    if (!match) return null;
    const volts = parseFloat(match[1]);
    if (isNaN(volts) || volts < 5 || volts > 35) return null;
    lastBatteryVoltage = volts;
    if (typeof window !== 'undefined' && typeof window.updateBatteryVoltageUI === 'function') {
        window.updateBatteryVoltageUI(volts);
    }
    return volts;
}

// ============================================================
// Public Connect Methods
// ============================================================
async function connectOBD(manualIp = null, manualPort = null, protocolOverride = null) {
    checkHardwarePolicyAllowed();
    manualDisconnectFlag = false;
    stopReconnectTimer();
    resetStages();
    updateStage('wifi', 'connecting', 'Checking Link...');

    const nativePlugin = getWifiPlugin();
    const useNative = !!nativePlugin;
    const bridgeEnv = !useNative ? await checkBridgeEnvironment() : { bridgeAvailable: false, cloudHosted: false };

    // When hosted on Railway Cloud, browser HTTPS cannot open raw TCP to private 192.168.0.10 WiFi directly
    if (!useNative && bridgeEnv.cloudHosted) {
        updateStage('wifi', 'warn', 'Use APK or BLE');
        throw new Error('المتصفح على الإنترنت (Railway HTTPS) لا يسمح بالاتصال المباشر بـ WiFi 192.168.0.10. للاتصال بالواي فاي أو البلوتوث الكلاسيكي استخدم تطبيق الأندرويد المثبت (app-debug.apk)، أو استخدم Bluetooth BLE / كابل USB من المتصفح.');
    }

    if (!useNative && !bridgeEnv.bridgeAvailable) {
        updateStage('wifi', 'error', 'No Local Bridge');
        throw new Error('جسر WiFi TCP المحلي غير شغّال — استخدم تطبيق الأندرويد (APK) أو شغّل _Start_WahidProDG_Web.bat على الكمبيوتر.');
    }

    try {
        const wifiStatus = await getWifiStatus();
        let host = manualIp ? String(manualIp).trim() : null;
        let port = manualPort ? parseInt(manualPort, 10) : null;
        let alreadyConnectedLive = false;

        if (!host) {
            const preferredHost = localStorage.getItem(OBD_CONFIG.LAST_HOST_KEY) || wifiStatus.gateway || OBD_CONFIG.DEFAULT_IP;
            const preferredPort = parseInt(localStorage.getItem(OBD_CONFIG.LAST_PORT_KEY) || OBD_CONFIG.DEFAULT_PORT, 10);

            const scanResult = useNative
                ? await nativePlugin.autoConnect({ preferredHost, preferredPort })
                : await callBridgeAction('autoConnect', { preferredHost, preferredPort }, 6500);

            if (scanResult && scanResult.found) {
                host = scanResult.host;
                port = scanResult.port;
                alreadyConnectedLive = !!scanResult.connected;
            } else {
                host = preferredHost || OBD_CONFIG.DEFAULT_IP;
                port = preferredPort || OBD_CONFIG.DEFAULT_PORT;
            }
        } else {
            port = port || OBD_CONFIG.DEFAULT_PORT;
        }

        updateStage('wifi', 'ok', `${wifiStatus.phoneIp || 'LAN'} → ${host}`);
        updateStage('obd', 'connecting', `${host}:${port}`);

        const result = alreadyConnectedLive
            ? { connected: true, host, port, reused: true }
            : (useNative
                ? await nativePlugin.connect({ host, port, timeoutMs: 6500 })
                : await callBridgeAction('connect', { host, port, timeoutMs: 7500 }, 8500));

        if (result && result.connected) {
            localStorage.setItem(OBD_CONFIG.LAST_HOST_KEY, host);
            localStorage.setItem(OBD_CONFIG.LAST_PORT_KEY, String(port));
            saveEndpoint(host, port);
            activeTransport = useNative ? Transports.WIFI : Transports.WS_BRIDGE;
            lastConnectParams = { mode: 'wifi', host, port, protocolOverride };
            reconnectAttempts = 0;

            await postConnectInit(`${host}:${port}`, protocolOverride);
            return true;
        }
        throw new Error(`Connection refused by ${host}:${port}`);
    } catch (e) {
        if (connectionStages.wifi.status === 'connecting') updateStage('wifi', 'error', 'Failed');
        else if (connectionStages.obd.status === 'connecting') updateStage('obd', 'error', 'Unreachable');
        await setDisconnected(true);
        throw e;
    }
}

async function connectOBDBluetooth(address = null, protocolOverride = null, btMode = 'auto') {
    checkHardwarePolicyAllowed();
    manualDisconnectFlag = false;
    stopReconnectTimer();
    resetStages();
    updateStage('wifi', 'connecting', btMode === 'ble' ? 'BLE 4.0 Scan...' : 'Bluetooth...');

    const plugin = getBtPlugin();
    if (plugin) {
        const perms = await plugin.checkPermissions();
        if ((perms.scan && perms.scan !== 'granted') || (perms.connect && perms.connect !== 'granted')) {
            await plugin.requestPermissions();
        }
        let targetMode = btMode || 'auto';
        if (!address && isNativePlatform()) {
            if (Capacitor.getPlatform() === 'ios' || targetMode === 'ble') {
                const scan = await plugin.scanForDevices();
                const devs = scan?.devices || [];
                const best = devs.find(d => d.isOBD) || devs[0];
                address = best?.address;
                if (best?.mode) targetMode = best.mode;
            } else {
                const listed = await plugin.listPairedDevices();
                let devices = listed?.devices || [];
                let best = devices.find(d => d.isOBD);
                if (!best && plugin.scanForDevices) {
                    // Fallback: live BLE scan for unpaired BLE 4.0 ELM327 adapters
                    const scanned = await plugin.scanForDevices();
                    devices = scanned?.devices || devices;
                    best = devices.find(d => d.isOBD) || devices[0];
                }
                address = best?.address;
                if (best?.mode) targetMode = best.mode;
            }
            if (!address) {
                throw new Error('لم يتم العثور على قطعة OBD-II بالبلوتوث — أقرن قطعة OBDII/ELM327 (الرمز 1234 أو 0000) أو اضغط "مسح قطع البلوتوث".');
            }
        }
        const result = await plugin.connect({ address, mode: targetMode });
        if (result && result.connected) {
            activeTransport = result.mode === 'ble' ? Transports.BLE : Transports.BLUETOOTH;
            lastConnectParams = { mode: 'bluetooth', address, protocolOverride, btMode: result.mode || targetMode };
            reconnectAttempts = 0;
            updateStage('wifi', 'ok', `${result.name || 'Bluetooth'} (${(result.mode || targetMode).toUpperCase()})`);
            await postConnectInit(`Bluetooth ${result.name || address}`, protocolOverride);
            return true;
        }
        throw new Error('فشل فتح رابط البلوتوث مع قطعة OBD-II.');
    }

    if (supportsWebBluetooth()) {
        await connectWebBluetooth();
        lastConnectParams = { mode: 'ble', protocolOverride };
        reconnectAttempts = 0;
        await postConnectInit('Web Bluetooth (BLE)', protocolOverride);
        return true;
    }

    throw new Error('Web Bluetooth غير مدعوم في هذا المتصفح — استخدم Chrome/Edge أو تطبيق الأندرويد المثبت (APK).');
}

async function connectVirtualOBD(scenarioId = 'misfire_lean', preserveCustomCar = true) {
    manualDisconnectFlag = false;
    stopReconnectTimer();
    if (isConnected && activeTransport !== Transports.VIRTUAL) {
        await disconnectOBD();
    }
    resetStages();

    if (window.VirtualCarSimulator) {
        window.VirtualCarSimulator.setScenario(scenarioId, preserveCustomCar);
    }

    activeTransport = Transports.VIRTUAL;
    isConnected = true;
    lastConnectParams = { mode: 'virtual', scenarioId };

    updateStage('wifi', 'ok', 'Cloud Smart Sim');
    await postConnectInit(`Smart Sim (${scenarioId})`, 'auto');
    return true;
}

async function postConnectInit(label, protocolOverride = null) {
    isConnected = true;
    consecutiveErrors = 0;
    adapterInfo = '';
    activeProtocolName = '';
    supportedPids0100 = '';
    headersEnabled = true;
    fastPidSuffixSupported = true;
    isCanProtocolActive = false;

    updateStage('obd', 'connecting', 'ATZ Init...');
    logToSystem(`✅ Transport ready (${label}). Initializing ELM327 High-Speed Engine...`);
    if (typeof window !== 'undefined' && typeof window.updateConnectionStatus === 'function') {
        window.updateConnectionStatus(true);
    }

    const bridge = getAndroidBridge();
    if (bridge && bridge.startOBDService) {
        try { await bridge.startOBDService(); } catch (_) {}
    }

    const isRealHw = activeTransport !== Transports.VIRTUAL;
    const protoCmd = getSelectedProtocolAT(protocolOverride);
    let gotAnyAdapterReply = !isRealHw;

    // 1. Reset & verify real ELM327/STN chip (makes Green/Blue TX/RX LEDs flash!)
    const atzResp = await sendCommand('ATZ', 6000);
    if (atzResp && atzResp.length > 0) {
        gotAnyAdapterReply = true;
        adapterInfo = atzResp.split('\n')[0].trim();
        logToSystem(`📟 ATZ → ${adapterInfo}`);
    }
    if (isRealHw) await new Promise(r => setTimeout(r, 750)); // Real ELM327 boot settle

    // High-speed clone-safe init sequence (ATCFC1 flow-control ON, ATAT2 aggressive adaptive timing + ATST 32 = 200ms)
    const initSeq = ['ATE0', 'ATL0', 'ATS0', 'ATH1', 'ATAL', 'ATCFC1', 'ATAT2', 'ATST 32', protoCmd];
    for (const cmd of initSeq) {
        const resp = await sendCommand(cmd, 2500);
        if (resp && resp.length > 0) gotAnyAdapterReply = true;
        if (isRealHw) await new Promise(r => setTimeout(r, 20));
    }

    const id = await sendCommand('ATI', 2500);
    if (id && id.length > 0) {
        gotAnyAdapterReply = true;
        adapterInfo = id.split('\n')[0].trim();
        logToSystem(`📟 ATI → ${adapterInfo}`);
    }

    const rv = await sendCommand('AT RV', 2500);
    if (rv && rv.length > 0) {
        gotAnyAdapterReply = true;
        updateVoltageDisplay(rv);
        logToSystem(`🔋 AT RV → ${rv}`);
    }

    // HONEST HARDWARE CHECK: If 0 bytes came back from ATZ, ATE0, ATI, and AT RV, the adapter did NOT talk!
    if (isRealHw && !gotAnyAdapterReply) {
        updateStage('obd', 'error', 'No ELM327 Reply');
        await setDisconnected(true);
        throw new Error('تم فتح الرابط لكن قطعة ELM327 لم ترد على أوامر ATZ/ATI (لا وميض للمصابيح الخضراء/الزرقاء) — تأكد من نوع القطعة (WiFi 192.168.0.10:35000 أو Bluetooth SPP/BLE) وأنها مثبتة بإحكام في منفذ OBD بالسيارة.');
    }

    updateStage('obd', 'ok', adapterInfo || 'ELM327 Verified');

    // 2. Car ECU Handshake (0100) + Automatic 6-Protocol Fallback for Real Cars!
    updateStage('ecu', 'connecting', '0100 ECU Handshake...');
    let pid0100 = await sendCommand('0100', 8000);
    let ecuOk = !!(pid0100 && !(window.PIDParser && PIDParser.isErrorResponse(pid0100)));

    if (!ecuOk && isRealHw && protoCmd === 'ATSP0') {
        const fallbackProtos = [
            { cmd: 'ATSP6', name: 'CAN 11/500' },
            { cmd: 'ATSP7', name: 'CAN 29/500' },
            { cmd: 'ATSP8', name: 'CAN 11/250' },
            { cmd: 'ATSP5', name: 'KWP2000 Fast' },
            { cmd: 'ATSP3', name: 'ISO 9141-2' },
            { cmd: 'ATSP4', name: 'KWP 5-Baud' }
        ];
        for (const fp of fallbackProtos) {
            if (!isConnected) break;
            updateStage('ecu', 'connecting', `Trying ${fp.name}...`);
            logToSystem(`🔄 Auto-cycling ECU protocol: ${fp.cmd} (${fp.name})...`);
            await sendCommand(fp.cmd, 2000);
            await new Promise(r => setTimeout(r, 60));
            pid0100 = await sendCommand('0100', 6000);
            if (pid0100 && !(window.PIDParser && PIDParser.isErrorResponse(pid0100))) {
                ecuOk = true;
                activeProtocolName = fp.name;
                logToSystem(`✅ ECU locked on ${fp.name}! RX: ${pid0100}`);
                break;
            }
        }
    }

    const dp = await sendCommand('ATDP', 2500);
    if (dp && !dp.toUpperCase().includes('ERROR')) activeProtocolName = dp.split('\n')[0].trim();
    isCanProtocolActive = /CAN|15765/i.test(activeProtocolName) || !isRealHw;
    if (isRealHw && isCanProtocolActive) {
        // Lock tight 100ms timeout (ATST 19) on high-speed CAN for ultra-fast responses
        await sendCommand('ATST 19', 1500);
    }

    if (ecuOk) {
        supportedPids0100 = pid0100;
        updateStage('ecu', 'ok', activeProtocolName || 'CAN 11/500');
    } else {
        updateStage('ecu', 'warn', 'افتح السويتش (Contact ON)');
        logToSystem('⚠️ ELM327 adapter OK, but car ECU did not answer 0100 — ensure Ignition/Contact is ON (dashboard lights on).');
    }

    startKeepAlive();
    return true;
}

async function readRealVinMultiEcu() {
    if (!isConnected) {
        return { ok: false, vin: null, source: null, attempts: [] };
    }
    const decoder = (typeof window !== 'undefined' && window.VinDecoder)
        ? window.VinDecoder
        : (typeof window !== 'undefined' && window.PIDParser ? window.PIDParser : null);
    const tryDecode = (raw) => {
        if (!raw || !decoder) return null;
        return typeof decoder.decodeVinFromRawResponse === 'function'
            ? decoder.decodeVinFromRawResponse(raw)
            : (typeof decoder.decodeVIN === 'function' ? decoder.decodeVIN(raw) : null);
    };

    const attempts = [];
    const isRealHw = activeTransport !== Transports.VIRTUAL;
    logToSystem('🔍 Starting strict multi-ECU ISO-TP VIN read (ATCFC1 / ATAL / ATST 64)...');

    try {
        if (isRealHw) {
            await sendCommand('ATCFC1', 1500);
            await sendCommand('ATAL', 1500);
            await sendCommand('ATST 64', 1500); // 400ms wait for multi-frame ISO-TP VIN packets
        }

        // 1. Standard OBD-II functional broadcast 09 02 (covers 95% of real cars)
        await sendCommand('ATFCSM 0', 1200);
        await sendCommand('ATCRA', 1200);
        await sendCommand('ATSH 7DF', 1200);
        const rxBcast = await sendCommand('09 02', isRealHw ? 5500 : 2000);
        attempts.push({ label: 'Broadcast 7DF 09 02', tx: '09 02', rx: rxBcast || '(EMPTY)' });
        logToSystem(`🔍 VIN Try [Broadcast 7DF → 09 02]: RX=${(rxBcast || 'NO DATA').replace(/\n/g, ' | ')}`);
        let vin = tryDecode(rxBcast);
        if (vin) {
            logToSystem(`✅ REAL ECU VIN DECODED: ${vin} (source: Broadcast 09 02)`);
            return { ok: true, vin, source: 'OBD Broadcast 09 02', attempts };
        }

        // Physical ECU fallback targets (UDS 22 F1 90 + physical 09 02 + PSA BSI2010 752/652 + generic BCM 765/76D + TCM 7E1/7E9)
        const targets = isRealHw ? [
            { label: 'ECM 7E0 UDS 22 F1 90', tx: '7E0', rx: '7E8', cmd: '22 F1 90' },
            { label: 'ECM 7E0 Mode 09 02', tx: '7E0', rx: '7E8', cmd: '09 02' },
            { label: 'PSA BSI2010 752 UDS 22 F1 90', tx: '752', rx: '652', cmd: '22 F1 90' },
            { label: 'BCM/SAM 765 UDS 22 F1 90', tx: '765', rx: '76D', cmd: '22 F1 90' },
            { label: 'TCM 7E1 UDS 22 F1 90', tx: '7E1', rx: '7E9', cmd: '22 F1 90' }
        ] : [];

        for (const t of targets) {
            if (!isConnected) break;
            const res = await runEcuBatch(t.tx, t.rx, [t.cmd], { timeoutMs: 4500, extendedSession: false });
            const rxRaw = res && res[0] ? res[0] : '';
            attempts.push({ label: t.label, tx: `${t.tx}:${t.cmd}`, rx: rxRaw || '(EMPTY)' });
            logToSystem(`🔍 VIN Try [${t.label}]: RX=${(rxRaw || 'NO DATA').replace(/\n/g, ' | ')}`);
            vin = tryDecode(rxRaw);
            if (vin) {
                logToSystem(`✅ REAL ECU VIN DECODED: ${vin} (source: ${t.label})`);
                return { ok: true, vin, source: t.label, attempts };
            }
        }

        logToSystem('⚠️ Real ECU VIN read failed across all 6 strategies — NO fake VIN substituted.');
        return { ok: false, vin: null, source: null, attempts };
    } finally {
        await restoreDefaultBusState(false);
        if (isRealHw && isCanProtocolActive) {
            try { await sendCommand('ATST 19', 1200); } catch (_) {}
        }
    }
}

async function runHardwareSelfTest() {
    if (!isConnected) {
        throw new Error('غير متصل بأي قطعة OBD-II حالياً');
    }
    const cmds = ['ATI', 'AT RV', 'ATDP', '0100'];
    const log = [];
    for (const c of cmds) {
        const t0 = Date.now();
        const r = await sendCommand(c, c === '0100' ? 9000 : 3500);
        log.push({ cmd: c, resp: r || '(EMPTY / NO REPLY)', ms: Date.now() - t0 });
    }
    return {
        transport: activeTransport,
        adapterInfo,
        protocol: activeProtocolName,
        voltage: lastBatteryVoltage,
        log
    };
}

function isAutoReconnectEnabled() {
    const val = localStorage.getItem(OBD_CONFIG.AUTO_RECONNECT_KEY);
    return val === null ? true : val === 'true';
}
function setAutoReconnectEnabled(enabled) {
    localStorage.setItem(OBD_CONFIG.AUTO_RECONNECT_KEY, enabled ? 'true' : 'false');
}
function stopReconnectTimer() {
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
}

async function handleUnexpectedDrop(reason = '') {
    const wasConnected = isConnected;
    const savedParams = lastConnectParams;
    await setDisconnected(true);

    if (!wasConnected || manualDisconnectFlag || !savedParams ||
        savedParams.mode === 'virtual' || savedParams.mode === 'ble' || savedParams.mode === 'webserial') {
        return;
    }
    if (!isAutoReconnectEnabled() || reconnectAttempts >= 4) {
        updateStage('wifi', 'error', 'Disconnected');
        return;
    }

    reconnectAttempts++;
    const delayMs = Math.min(10000, 1800 * reconnectAttempts);
    updateStage('obd', 'connecting', `Reconnect ${reconnectAttempts}/4...`);
    stopReconnectTimer();
    reconnectTimer = setTimeout(async () => {
        if (manualDisconnectFlag || isConnected) return;
        try {
            if (savedParams.mode === 'wifi') await connectOBD(savedParams.host, savedParams.port, savedParams.protocolOverride);
            else if (savedParams.mode === 'bluetooth') await connectOBDBluetooth(savedParams.address, savedParams.protocolOverride);
        } catch (err) {
            handleUnexpectedDrop(err.message);
        }
    }, delayMs);
}

async function setDisconnected(preserveStagesOnErr = false) {
    const wasConnected = isConnected;
    isConnected = false;
    activeTransport = null;
    stopKeepAlive();

    const bridge = getAndroidBridge();
    if (bridge && bridge.stopOBDService) { try { await bridge.stopOBDService(); } catch (_) {} }
    if (!preserveStagesOnErr) resetStages();
    if (wasConnected && typeof window !== 'undefined' && typeof window.updateConnectionStatus === 'function') {
        window.updateConnectionStatus(false);
    }
}

async function disconnectOBD() {
    manualDisconnectFlag = true;
    stopReconnectTimer();
    stopKeepAlive();

    if (activeTransport === Transports.WIFI) {
        const plugin = getWifiPlugin();
        if (plugin) { try { await plugin.disconnect(); } catch (_) {} }
    } else if (activeTransport === Transports.WS_BRIDGE) {
        try { await callBridgeAction('disconnect', {}, 2500); } catch (_) {}
    } else if (activeTransport === Transports.WEBSERIAL) {
        await closeWebSerial();
    } else if (activeTransport === Transports.BLUETOOTH || activeTransport === Transports.BLE) {
        const plugin = getBtPlugin();
        if (plugin) { try { await plugin.disconnect(); } catch (_) {} }
        if (webBluetoothDevice?.gatt?.connected) { try { webBluetoothDevice.gatt.disconnect(); } catch (_) {} }
        webBluetoothDevice = null;
        webBluetoothChar = null;
    }

    await setDisconnected(false);
    logToSystem('🔌 Disconnected');
}

function sendCommand(cmd, timeoutMs = 5000) {
    if (!isConnected) return Promise.resolve(null);

    const run = async () => {
        if (!isConnected) return null;
        const t0 = Date.now();
        try {
            lastCommandAt = t0;
            let raw = null;

            if (activeTransport === Transports.VIRTUAL) {
                raw = window.VirtualCarSimulator ? window.VirtualCarSimulator.handleCommand(cmd) : 'NO DATA';
                lastLatencyMs = Math.max(2, Date.now() - t0);
            } else if (activeTransport === Transports.WIFI) {
                const plugin = getWifiPlugin();
                if (!plugin) return null;
                const result = await plugin.send({ command: cmd, timeout: timeoutMs });
                if (result?.latencyMs !== undefined) lastLatencyMs = result.latencyMs;
                raw = result?.response ?? '';
            } else if (activeTransport === Transports.WS_BRIDGE) {
                const result = await callBridgeAction('send', { command: cmd, timeout: timeoutMs }, timeoutMs + 1500);
                if (result?.latencyMs !== undefined) lastLatencyMs = result.latencyMs;
                raw = result?.response ?? '';
            } else if (activeTransport === Transports.WEBSERIAL) {
                raw = await sendWebSerial(cmd, timeoutMs);
                lastLatencyMs = Date.now() - t0;
            } else if (activeTransport === Transports.BLUETOOTH || activeTransport === Transports.BLE) {
                const plugin = getBtPlugin();
                if (plugin) {
                    const result = await plugin.send({ command: cmd, timeout: timeoutMs });
                    if (result?.latencyMs !== undefined) lastLatencyMs = result.latencyMs;
                    raw = result?.response ?? '';
                } else if (webBluetoothChar) {
                    raw = await sendWebBluetooth(cmd, timeoutMs);
                    lastLatencyMs = Date.now() - t0;
                }
            }

            consecutiveErrors = 0;
            const cleaned = cleanELMResponse(raw, cmd);
            const compactCmd = String(cmd || '').toUpperCase().replace(/\s+/g, '');
            if (compactCmd === 'ATRV') updateVoltageDisplay(cleaned);
            else if (compactCmd === 'ATH0') headersEnabled = false;
            else if (compactCmd === 'ATH1') headersEnabled = true;
            return cleaned;
        } catch (e) {
            consecutiveErrors++;
            logToSystem(`❌ Send Error (${cmd}): ${e.message}`);
            const msg = String(e.message || '').toLowerCase();
            if (msg.includes('not connected') || msg.includes('closed') || consecutiveErrors >= 3) {
                handleUnexpectedDrop(e.message);
            }
            return null;
        }
    };

    const next = commandQueue.then(run, run);
    commandQueue = next.catch(() => null);
    return next;
}

async function setHeaders(enabled) {
    headersEnabled = !!enabled;
    return await sendCommand(enabled ? 'ATH1' : 'ATH0', 3000);
}

async function setProtocol(protoKey) {
    localStorage.setItem(OBD_CONFIG.PROTOCOL_KEY, protoKey);
    const at = getSelectedProtocolAT(protoKey);
    if (isConnected) {
        const res = await sendCommand(at, 4000);
        const dp = await sendCommand('ATDP', 3000);
        if (dp) {
            activeProtocolName = dp.split('\n')[0].trim();
            updateStage('ecu', 'ok', activeProtocolName);
        }
        return res;
    }
    return 'SAVED';
}

function startKeepAlive() {
    stopKeepAlive();
    keepAliveTimer = setInterval(async () => {
        if (!isConnected) return;
        if (Date.now() - lastCommandAt < 4500) return;
        await sendCommand('AT RV', 3000);
    }, OBD_CONFIG.KEEP_ALIVE_INTERVAL);
}
function stopKeepAlive() {
    if (keepAliveTimer) { clearInterval(keepAliveTimer); keepAliveTimer = null; }
}

function logToSystem(msg) {
    if (typeof document !== 'undefined') {
        const log = document.getElementById('status-log');
        if (log) {
            const line = document.createElement('div');
            line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
            line.style.borderBottom = '1px solid rgba(255,255,255,0.08)';
            line.style.padding = '2px 0';
            log.prepend(line);
            while (log.children.length > 80) log.removeChild(log.lastChild);
        }
    }
    console.log(`[OBD BRIDGE] ${msg}`);
}

async function getSignalStrength() {
    try {
        if (activeTransport === Transports.WIFI) {
            const p = getWifiPlugin();
            if (p && typeof p.getSignalStrength === 'function') {
                return await p.getSignalStrength();
            }
        } else if (activeTransport === Transports.BLE || activeTransport === Transports.BLUETOOTH) {
            const bt = getBtPlugin();
            if (bt && typeof bt.getSignalStrength === 'function') {
                return await bt.getSignalStrength();
            }
        }
    } catch (_) {}
    return { supported: false, rssi: null, transport: activeTransport, connected: isConnected };
}

function getDiagnostics() {
    return {
        connected: isConnected,
        transport: activeTransport,
        adapterInfo,
        activeProtocol: activeProtocolName,
        supportedPids0100,
        headersEnabled,
        batteryVoltage: lastBatteryVoltage,
        latencyMs: lastLatencyMs,
        stages: { ...connectionStages }
    };
}

if (typeof window !== 'undefined') {
    window.connectOBD = connectOBD;
    window.connectOBDBluetooth = connectOBDBluetooth;
    window.connectWebSerialOBD = connectWebSerial;
    window.connectVirtualOBD = connectVirtualOBD;
    window.disconnectOBD = disconnectOBD;
    window.sendCommand = sendCommand;
    window.logToSystem = logToSystem;
    window.isOBDConnected = function () { return isConnected; };
    window.getOBDTransport = function () { return activeTransport; };

    window.OBDBridge = {
        connect: connectOBD,
        connectBluetooth: connectOBDBluetooth,
        connectWebSerial: connectWebSerial,
        connectVirtual: connectVirtualOBD,
        disconnect: disconnectOBD,
        sendCommand: sendCommand,
        sendRawCommand: sendCommand,
        sendFastPid: sendFastPid,
        runEcuBatch: runEcuBatch,
        restoreDefaultBusState: restoreDefaultBusState,
        sendToECU: sendToECU,
        sendToModule: sendToModule,
        getEcuAddress: getEcuAddress,
        resolveBrandFamily: resolveBrandFamily,
        OEM_ECU_ADDRESSES: OEM_ECU_ADDRESSES,
        OEM_OIL_PROFILES: OEM_OIL_PROFILES,
        getOilSensorProfile: getOilSensorProfile,
        enterExtendedSession: enterExtendedSession,
        unlockSecurityAccess: unlockSecurityAccess,
        checkHardwarePolicyAllowed: checkHardwarePolicyAllowed,
        setHeaders: setHeaders,
        setProtocol: setProtocol,
        getWifiStatus: getWifiStatus,
        getSignalStrength: getSignalStrength,
        openWifiSettings: openWifiSettings,
        connectWifiDirect: connectWifiDirect,
        supportsWebBluetooth: supportsWebBluetooth,
        supportsWebSerial: supportsWebSerial,
        checkBridgeEnvironment: checkBridgeEnvironment,
        getSavedEndpoints: getSavedEndpoints,
        saveEndpoint: saveEndpoint,
        removeEndpoint: removeEndpoint,
        isAutoReconnectEnabled: isAutoReconnectEnabled,
        setAutoReconnectEnabled: setAutoReconnectEnabled,
        getDiagnostics: getDiagnostics,
        runHardwareSelfTest: runHardwareSelfTest,
        readRealVinMultiEcu: readRealVinMultiEcu,
        getStages: function () { return { ...connectionStages }; },
        isConnected: function () { return isConnected; },
        isVirtual: function () { return activeTransport === Transports.VIRTUAL; },
        isSimulated: function () { return activeTransport === Transports.VIRTUAL; },
        isRealHardware: function () { return isConnected && activeTransport !== Transports.VIRTUAL; },
        getTransport: function () { return activeTransport; },
        getLastVoltage: function () { return lastBatteryVoltage; },
        getAdapterInfo: function () { return adapterInfo; },
        getActiveProtocol: function () { return activeProtocolName; }
    };
}
})();
