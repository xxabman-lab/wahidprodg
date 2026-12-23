/**
 * 🌍 WahidProDG 2026+ | Global Vehicle Encyclopedia (112 World Automotive Brands)
 * Covers European, Japanese, Korean, American, Chinese & Global EV/Commercial Makes
 * with Models, Production Years, Powertrains, WMI Prefixes & 10-ECU Topologies.
 */

const GLOBAL_VEHICLES_DB = (function () {
    // Region definitions
    const RAW_BRANDS = [
        // ==================== EUROPE (38 Brands) ====================
        ['mercedes', 'Mercedes-Benz', '🇩🇪', 'Europe', 'Mercedes', 'W1K', ['C-Class (W206/W205)', 'E-Class (W214/W213)', 'S-Class (W223)', 'GLC / GLE / GLS', 'A-Class (W177)', 'CLA / CLS', 'G-Class', 'EQS / EQE EV', 'Sprinter / Vito'], ['2.0L OM654 Diesel', '2.0L M254 Mild-Hybrid', '3.0L Inline-6 Turbo', '2.1L CDI OM651', 'EQ Dual-Motor EV']],
        ['bmw', 'BMW', '🇩🇪', 'Europe', 'BMW', 'WBA', ['3 Series (G20/F30)', '5 Series (G60/G30)', '7 Series', 'X5 / X6 / X7', 'X1 / X3', '1 Series', 'M3 / M4', 'i4 / iX / i5 EV'], ['2.0L B48 TwinPower Turbo', '2.0L B47 Turbo Diesel', '3.0L B58 Inline-6', 'eDrive High-Voltage EV']],
        ['audi', 'Audi', '🇩🇪', 'Europe', 'VAG', 'WAU', ['A3 / S3', 'A4 / S4', 'A6 / A7 / A8', 'Q3 / Q5 / Q7 / Q8', 'e-tron GT / Q4 e-tron', 'TT / R8'], ['2.0L TFSI Quattro', '2.0L TDI Evo', '3.0L V6 TDI / TFSI', 'e-tron Dual Motor']],
        ['volkswagen', 'Volkswagen', '🇩🇪', 'Europe', 'VAG', 'WVW', ['Golf 8 / Golf 7 GTI', 'Tiguan', 'Passat', 'Touareg', 'Polo', 'T-Roc / Taigo', 'ID.4 / ID.3 / ID.7', 'Caddy / Transporter'], ['2.0L TSI Turbo', '2.0L TDI Common-Rail', '1.5L eTSI Mild-Hybrid', '1.4L TSI', 'APP310 Electric']],
        ['porsche', 'Porsche', '🇩🇪', 'Europe', 'VAG', 'WP0', ['911 Carrera (992)', 'Cayenne', 'Macan', 'Panamera', 'Taycan EV', '718 Cayman'], ['3.0L Twin-Turbo Flat-6', '2.9L / 4.0L V8 Biturbo', '800V E-Performance EV']],
        ['opel', 'Opel', '🇩🇪', 'Europe', 'PSA', 'W0L', ['Astra', 'Corsa', 'Mokka', 'Grandland', 'Insignia', 'Crossland', 'Vivaro'], ['1.2L Turbo', '1.5L Diesel CDTI', '1.6L Plug-in Hybrid', 'Electric 54kWh']],
        ['smart', 'Smart', '🇩🇪', 'Europe', 'Mercedes', 'WME', ['Smart #1', 'Smart #3', 'Fortwo EQ', 'Forfour'], ['200kW Rear/AWD EV', '0.9L Turbo']],
        ['peugeot', 'Peugeot', '🇫🇷', 'Europe', 'PSA', 'VF3', ['208 / e-208', '308', '2008', '3008', '5008', '508', '408', 'Partner / Rifter'], ['1.5L BlueHDi 130 Diesel', '1.2L PureTech Turbo', '2.0L BlueHDi', '1.6L Hybrid 225']],
        ['renault', 'Renault', '🇫🇷', 'Europe', 'Renault', 'VF1', ['Clio 5', 'Megane / Megane E-Tech', 'Austral / Kadjar', 'Captur', 'Arkana', 'Rafale', 'Kangoo / Master'], ['1.5L Blue dCi Diesel', '1.3L TCe Turbo', '1.6L E-Tech Full Hybrid', '1.0L TCe']],
        ['citroen', 'Citroën', '🇫🇷', 'Europe', 'PSA', 'VF7', ['C3 / e-C3', 'C4 / C4 X', 'C5 Aircross', 'C5 X', 'Berlingo', 'Jumpy'], ['1.5L BlueHDi Diesel', '2.0L HDi', '1.2L PureTech', '1.6L PHEV']],
        ['ds', 'DS Automobiles', '🇫🇷', 'Europe', 'PSA', 'VR1', ['DS 3', 'DS 4', 'DS 5', 'DS 7 Crossback', 'DS 9'], ['2.0L BlueHDi 180', '1.6L E-Tense PHEV 300', '1.5L BlueHDi 130', '1.6L THP']],
        ['dacia', 'Dacia', '🇷🇴', 'Europe', 'Renault', 'UU1', ['Duster', 'Sandero Stepway', 'Logan', 'Jogger Hybrid', 'Spring EV'], ['1.5L Blue dCi 115', '1.0L ECO-G 100 LPG', '1.6L Hybrid 140', '1.3L TCe']],
        ['alpine', 'Alpine', '🇫🇷', 'Europe', 'Renault', 'VF1', ['A110 / A110 S', 'A290 EV'], ['1.8L TCe 300 Turbo', '160kW E-Tech EV']],
        ['volvo', 'Volvo', '🇸🇪', 'Europe', 'Volvo', 'YV1', ['XC60', 'XC90', 'XC40 / EX40', 'EX30 / EX90', 'S60 / S90', 'V60 / V90'], ['2.0L B5 Mild-Hybrid', '2.0L T8 Recharge PHEV', '2.0L D4/D5 Diesel', 'Twin Motor EV']],
        ['polestar', 'Polestar', '🇸🇪', 'Europe', 'Volvo', 'LPS', ['Polestar 2', 'Polestar 3', 'Polestar 4'], ['Dual Motor Long Range EV', 'Single Motor 82kWh EV']],
        ['skoda', 'Škoda', '🇨🇿', 'Europe', 'VAG', 'TMB', ['Octavia', 'Superb', 'Kodiaq', 'Karoq', 'Kamiq', 'Fabia', 'Enyaq iV'], ['2.0L TDI SCR', '1.5L TSI ACT', '2.0L TSI RS', '82kWh MEB EV']],
        ['seat', 'SEAT', '🇪🇸', 'Europe', 'VAG', 'VSS', ['Leon', 'Ibiza', 'Ateca', 'Arona', 'Tarraco'], ['1.5L TSI', '2.0L TDI', '1.0L EcoTSI']],
        ['cupra', 'Cupra', '🇪🇸', 'Europe', 'VAG', 'VSS', ['Formentor', 'Leon VZ', 'Terramar', 'Tavascan', 'Born EV'], ['2.0L TSI 310HP', '1.5L e-Hybrid', '170kW e-Boost EV']],
        ['fiat', 'Fiat', '🇮🇹', 'Europe', 'Fiat', 'ZFA', ['500 / 500e', 'Tipo', 'Panda', '600e', 'Pulse / Toro', 'Ducato / Doblo'], ['1.3L / 1.6L MultiJet Diesel', '1.0L FireFly Hybrid', '1.4L T-Jet', '42kWh EV']],
        ['alfaromeo', 'Alfa Romeo', '🇮🇹', 'Europe', 'Fiat', 'ZAR', ['Giulia', 'Stelvio', 'Tonale', 'Junior'], ['2.0L Turbo MultiAir 280', '2.2L JTDM Diesel', '2.9L V6 Bi-Turbo', '1.3L PHEV Q4']],
        ['ferrari', 'Ferrari', '🇮🇹', 'Europe', 'Fiat', 'ZFF', ['296 GTB', 'SF90 Stradale', 'Roma', 'Purosangue', 'F8 Tributo'], ['3.0L V6 Hybrid', '3.9L Twin-Turbo V8', '6.5L V12']],
        ['lamborghini', 'Lamborghini', '🇮🇹', 'Europe', 'VAG', 'ZHW', ['Urus S / SE', 'Revuelto', 'Huracán'], ['4.0L Twin-Turbo V8', '6.5L V12 Hybrid', '5.2L V10']],
        ['maserati', 'Maserati', '🇮🇹', 'Europe', 'Fiat', 'ZAM', ['Grecale', 'Levante', 'Ghibli', 'GranTurismo', 'MC20'], ['3.0L V6 Nettuno', '2.0L Mild-Hybrid 330', 'Folgore Tri-Motor EV']],
        ['lancia', 'Lancia', '🇮🇹', 'Europe', 'PSA', 'ZLA', ['Ypsilon (2024+)', 'Delta'], ['1.2L Mild-Hybrid', '115kW Electric']],
        ['iveco', 'Iveco', '🇮🇹', 'Europe', 'Fiat', 'ZCF', ['Daily', 'Eurocargo', 'S-Way'], ['2.3L / 3.0L F1C Diesel']],
        ['landrover', 'Land Rover', '🇬🇧', 'Europe', 'LandRover', 'SAL', ['Range Rover', 'Range Rover Sport', 'Defender 110/90', 'Velar', 'Evoque', 'Discovery'], ['3.0L Ingenium D300 Diesel', '3.0L P400 Mild-Hybrid', '4.4L Twin-Turbo V8', 'P460e PHEV']],
        ['jaguar', 'Jaguar', '🇬🇧', 'Europe', 'LandRover', 'SAJ', ['F-Pace', 'E-Pace', 'I-Pace EV', 'XF', 'F-Type'], ['2.0L Ingenium Turbo / Diesel', '3.0L Supercharged', '90kWh AWD EV']],
        ['mini', 'MINI', '🇬🇧', 'Europe', 'BMW', 'WMW', ['Cooper / Cooper S', 'Countryman', 'Aceman', 'Clubman'], ['2.0L TwinPower Turbo', '1.5L Turbo', 'Cooper SE Electric']],
        ['vauxhall', 'Vauxhall', '🇬🇧', 'Europe', 'PSA', 'W0V', ['Corsa', 'Astra', 'Mokka', 'Grandland'], ['1.2L Turbo', '1.5L Turbo D', 'Electric']],
        ['bentley', 'Bentley', '🇬🇧', 'Europe', 'VAG', 'SCB', ['Continental GT', 'Bentayga', 'Flying Spur'], ['4.0L V8 Hybrid / Twin-Turbo', '6.0L W12']],
        ['rollsroyce', 'Rolls-Royce', '🇬🇧', 'Europe', 'BMW', 'SCA', ['Cullinan', 'Ghost', 'Phantom', 'Spectre EV'], ['6.75L Twin-Turbo V12', 'Dual-Motor EV']],
        ['astonmartin', 'Aston Martin', '🇬🇧', 'Europe', 'Ford', 'SCF', ['DBX707', 'Vantage', 'DB12'], ['4.0L Twin-Turbo V8', '5.2L V12']],
        ['mclaren', 'McLaren', '🇬🇧', 'Europe', 'BMW', 'SBM', ['750S / 720S', 'Artura Hybrid', 'GT'], ['3.0L V6 PHEV', '4.0L Twin-Turbo V8']],
        ['lotus', 'Lotus', '🇬🇧', 'Europe', 'Geely', 'SCC', ['Eletre EV', 'Emeya EV', 'Emira'], ['800V Dual-Motor EV', '2.0L AMG Turbo / 3.5L V6']],
        ['saab', 'Saab', '🇸🇪', 'Europe', 'GM', 'YS3', ['9-3 Aero', '9-5'], ['2.0T EcoPower', '1.9 TiD']],
        ['scania', 'Scania', '🇸🇪', 'Europe', 'VAG', 'YS2', ['R-Series', 'S-Series', 'G-Series'], ['13L DC13 Euro-6', '16L V8']],
        ['lada', 'Lada', '🇷🇺', 'Europe', 'Renault', 'XTA', ['Vesta', 'Niva Travel / Legend', 'Granta'], ['1.6L 16V MPI', '1.7L 4x4']],
        ['togg', 'Togg', '🇹🇷', 'Europe', 'BMW', 'NL1', ['T10X SUV', 'T10F Fastback'], ['160kW RWD / 320kW AWD EV']],

        // ==================== JAPAN & KOREA (20 Brands) ====================
        ['toyota', 'Toyota', '🇯🇵', 'Japan & Korea', 'Toyota', 'JTD', ['Corolla', 'RAV4 Hybrid', 'Camry', 'Yaris / Yaris Cross', 'Hilux', 'Land Cruiser 300/Prado', 'Prius', 'C-HR', 'bZ4X'], ['1.8L / 2.5L Hybrid Synergy', '2.8L D-4D Turbo Diesel', '2.0L Dynamic Force', '3.5L V6 Twin-Turbo']],
        ['lexus', 'Lexus', '🇯🇵', 'Japan & Korea', 'Toyota', 'JTH', ['NX 350h/450h+', 'RX 350/500h', 'ES 300h', 'IS 350', 'LX 600', 'UX 300e', 'RZ 450e'], ['2.5L Lexus Hybrid Drive', '2.4L Turbo Hybrid', '3.5L Twin-Turbo V6']],
        ['honda', 'Honda', '🇯🇵', 'Japan & Korea', 'Honda', 'JHM', ['Civic / Type R', 'CR-V e:HEV', 'Accord', 'HR-V / ZR-V', 'Jazz / City', 'Prologue EV'], ['1.5L VTEC Turbo', '2.0L e:HEV Full Hybrid', '2.0L K20C1 VTEC Turbo']],
        ['acura', 'Acura', '🇯🇵', 'Japan & Korea', 'Honda', 'JH4', ['MDX', 'RDX', 'Integra', 'TLX', 'ZDX EV'], ['2.0L VTEC Turbo', '3.0L V6 Type S']],
        ['nissan', 'Nissan', '🇯🇵', 'Japan & Korea', 'Nissan', 'JN1', ['Qashqai e-POWER', 'X-Trail / Rogue', 'Juke', 'Sentra / Altima', 'Patrol', 'Navara', 'Ariya / Leaf EV'], ['1.3L DIG-T Mild-Hybrid', '1.5L e-POWER Hybrid', '1.5L dCi', '5.6L V8 / 3.5L V6 Twin-Turbo']],
        ['infiniti', 'Infiniti', '🇯🇵', 'Japan & Korea', 'Nissan', 'JN1', ['QX60', 'QX80', 'QX50', 'Q50'], ['2.0L VC-Turbo', '3.5L Twin-Turbo V6']],
        ['mazda', 'Mazda', '🇯🇵', 'Japan & Korea', 'Mazda', 'JMZ', ['Mazda3', 'CX-5', 'CX-30', 'CX-60 / CX-90', 'MX-5 Miata', 'Mazda6'], ['2.0L / 2.5L Skyactiv-G', '3.3L e-Skyactiv D/Turbo', '2.5L PHEV']],
        ['subaru', 'Subaru', '🇯🇵', 'Japan & Korea', 'Subaru', 'JF1', ['Forester', 'Outback', 'Crosstrek / XV', 'WRX', 'Solterra EV'], ['2.5L Boxer AWD', '2.4L Turbo Boxer', '2.0L e-Boxer Hybrid']],
        ['mitsubishi', 'Mitsubishi', '🇯🇵', 'Japan & Korea', 'Mitsubishi', 'JA4', ['Outlander PHEV', 'L200 / Triton', 'ASX', 'Eclipse Cross', 'Pajero Sport'], ['2.4L Twin-Motor PHEV', '2.4L DI-D MIVEC Diesel', '1.5L Turbo MIVEC']],
        ['suzuki', 'Suzuki', '🇯🇵', 'Japan & Korea', 'Suzuki', 'JS1', ['Vitara', 'Swift', 'Jimny', 'S-Cross', 'Baleno'], ['1.4L Boosterjet Hybrid', '1.2L Dualjet', '1.5L K15B']],
        ['isuzu', 'Isuzu', '🇯🇵', 'Japan & Korea', 'Toyota', 'MP1', ['D-Max', 'MU-X', 'NPR Truck'], ['1.9L / 3.0L BluePower Turbo Diesel']],
        ['daihatsu', 'Daihatsu', '🇯🇵', 'Japan & Korea', 'Toyota', 'JD1', ['Rocky', 'Terios', 'Tanto', 'Mira'], ['1.2L e-SMART Hybrid', '1.0L Turbo']],
        ['hino', 'Hino', '🇯🇵', 'Japan & Korea', 'Toyota', 'JH6', ['300 Series', '500 Series'], ['4.0L N04C Common-Rail Diesel']],
        ['hyundai', 'Hyundai', '🇰🇷', 'Japan & Korea', 'Hyundai', 'KMH', ['Tucson', 'Elantra / i30', 'Santa Fe', 'Kona', 'Accent / i20', 'IONIQ 5 / IONIQ 6', 'Palisade'], ['1.6L T-GDi Smartstream', '1.6L CRDi Diesel', '1.6L Turbo Hybrid', '800V E-GMP Electric']],
        ['kia', 'Kia', '🇰🇷', 'Japan & Korea', 'Hyundai', 'KNA', ['Sportage', 'Sorento', 'Ceed / Cerato / K4', 'Seltos', 'Picanto / Rio', 'EV6 / EV9 / EV3', 'Telluride'], ['1.6L T-GDi / Hybrid', '2.2L Smartstream CRDi', '2.0L MPI', '800V E-GMP Electric']],
        ['genesis', 'Genesis', '🇰🇷', 'Japan & Korea', 'Hyundai', 'KMT', ['GV70', 'GV80', 'G70', 'G80', 'GV60 EV'], ['2.5L T-GDi', '3.5L Twin-Turbo V6', '168kW/320kW EV']],
        ['ssangyong', 'KG Mobility (SsangYong)', '🇰🇷', 'Japan & Korea', 'Hyundai', 'KPT', ['Torres / Torres EVX', 'Rexton', 'Korando', 'Musso'], ['1.5L T-GDi', '2.2L e-XDi Diesel', '73.4kWh LFP EV']],
        ['daewoo', 'Daewoo', '🇰🇷', 'Japan & Korea', 'GM', 'KLA', ['Lacetti', 'Matiz', 'Nubira'], ['1.6L DOHC', '0.8L MPI']],
        ['proton', 'Proton', '🇲🇾', 'Japan & Korea', 'Geely', 'PL1', ['X50', 'X70', 'X90', 'S70', 'Saga'], ['1.5L TGDi Mild-Hybrid', '1.3L VVT']],
        ['perodua', 'Perodua', '🇲🇾', 'Japan & Korea', 'Toyota', 'PM2', ['Myvi', 'Ativa', 'Axia', 'Alza'], ['1.0L Turbo', '1.5L Dual VVT-i']],

        // ==================== AMERICA (19 Brands) ====================
        ['ford', 'Ford', '🇺🇸', 'America', 'Ford', '1FA', ['F-150 / Lightning', 'Focus', 'Puma / Fiesta', 'Kuga / Escape', 'Explorer', 'Mustang / Mach-E', 'Ranger', 'Transit'], ['2.0L EcoBlue Diesel', '1.0L / 1.5L / 2.3L EcoBoost', '3.5L PowerBoost V6', '5.0L Coyote V8']],
        ['lincoln', 'Lincoln', '🇺🇸', 'America', 'Ford', '1LN', ['Navigator', 'Aviator', 'Nautilus', 'Corsair'], ['3.5L Twin-Turbo V6', '2.0L Turbo Hybrid']],
        ['chevrolet', 'Chevrolet', '🇺🇸', 'America', 'GM', '1G1', ['Silverado 1500', 'Tahoe / Suburban', 'Equinox / Blazer', 'Cruze / Malibu', 'Corvette C8', 'Captiva'], ['5.3L / 6.2L EcoTec3 V8', '1.5L Turbo', '3.0L Duramax Diesel', 'Ultium EV']],
        ['gmc', 'GMC', '🇺🇸', 'America', 'GM', '1GT', ['Sierra 1500/HD', 'Yukon Denali', 'Terrain / Acadia', 'Hummer EV'], ['6.2L V8', '6.6L Duramax V8 Diesel', 'Tri-Motor Ultium EV']],
        ['cadillac', 'Cadillac', '🇺🇸', 'America', 'GM', '1GY', ['Escalalade', 'LYRIQ EV', 'XT5 / XT6', 'CT5-V Blackwing'], ['6.2L V8 / Supercharged', '2.0L Turbo', '102kWh Ultium EV']],
        ['buick', 'Buick', '🇺🇸', 'America', 'GM', '1G4', ['Enclave', 'Encore GX', 'Envista'], ['1.3L / 2.0L Ecotec Turbo']],
        ['jeep', 'Jeep', '🇺🇸', 'America', 'Chrysler', '1C4', ['Grand Cherokee 4xe', 'Wrangler Rubicon', 'Compass', 'Renegade', 'Avenger', 'Wagoneer'], ['3.6L Pentastar V6', '2.0L Turbo 4xe PHEV', '3.0L Hurricane Twin-Turbo I6', '1.3L GSE Turbo']],
        ['dodge', 'Dodge', '🇺🇸', 'America', 'Chrysler', '2C3', ['Charger', 'Challenger', 'Durango', 'Hornet'], ['5.7L / 6.4L HEMI V8', '3.6L Pentastar V6', '2.0L Hurricane4']],
        ['chrysler', 'Chrysler', '🇺🇸', 'America', 'Chrysler', '1C3', ['Pacifica Hybrid', '300C'], ['3.6L Pentastar V6 / eHybrid']],
        ['ram', 'Ram', '🇺🇸', 'America', 'Chrysler', '1C6', ['1500', '2500 / 3500 Heavy Duty', 'Rampage'], ['3.0L Hurricane I6', '5.7L HEMI eTorque', '6.7L Cummins Turbo Diesel']],
        ['tesla', 'Tesla', '🇺🇸', 'America', 'Tesla', '5YJ', ['Model 3 Highland', 'Model Y', 'Model S Plaid', 'Model X', 'Cybertruck'], ['Dual Motor AWD EV', 'Single Motor LFP RWD', 'Tri-Motor Plaid']],
        ['rivian', 'Rivian', '🇺🇸', 'America', 'Tesla', '7FC', ['R1T', 'R1S', 'R2'], ['Dual / Quad-Motor Enduro EV']],
        ['lucid', 'Lucid', '🇺🇸', 'America', 'Tesla', '50E', ['Air Pure / Touring / Sapphire', 'Gravity SUV'], ['900V Dual / Tri-Motor EV']],
        ['hummer', 'Hummer', '🇺🇸', 'America', 'GM', '1GT', ['Hummer EV Pickup / SUV', 'H2 / H3'], ['1000HP Ultium EV', '6.2L Vortec V8']],
        ['pontiac', 'Pontiac', '🇺🇸', 'America', 'GM', '1G2', ['G8', 'Vibe', 'Solstice'], ['2.4L Ecotec', '6.0L LS V8']],
        ['mercury', 'Mercury', '🇺🇸', 'America', 'Ford', '2ME', ['Grand Marquis', 'Mariner'], ['4.6L Modular V8']],
        ['saturn', 'Saturn', '🇺🇸', 'America', 'GM', '1G8', ['Vue', 'Aura', 'Sky'], ['2.4L Ecotec']],
        ['freightliner', 'Freightliner', '🇺🇸', 'America', 'Mercedes', '1FU', ['Cascadia', 'Sprinter USA'], ['Detroit DD15 Diesel', '2.0L Turbo Diesel']],
        ['kenworth', 'Kenworth', '🇺🇸', 'America', 'Ford', '1XK', ['T680', 'W990'], ['PACCAR MX-13 Euro-6']],

        // ==================== CHINA & GLOBAL NEW ENERGY (35 Brands) ====================
        ['byd', 'BYD', '🇨🇳', 'China & Global EV', 'BYD', 'LGX', ['Atto 3 (Yuan Plus)', 'Seal / Seal U DM-i', 'Dolphin', 'Han EV', 'Tang EV', 'Song Plus DM-i', 'Seagull'], ['Blade Battery e-Platform 3.0 EV', '1.5L Xiaoyun DM-i Super Hybrid']],
        ['chery', 'Chery', '🇨🇳', 'China & Global EV', 'Chery', 'LVV', ['Tiggo 8 Pro Max', 'Tiggo 7 Pro', 'Tiggo 4 Pro', 'Arrizo 6 / 8'], ['1.6L / 2.0L ACTECO TGDI', '1.5L C-DM Plug-in Hybrid']],
        ['geely', 'Geely', '🇨🇳', 'China & Global EV', 'Geely', 'L6T', ['Coolray', 'Monjaro (Xingyue L)', 'Starray', 'Emgrand', 'Geometry C'], ['1.5L / 2.0L NordThor Turbo', '3-Speed DHT Hybrid', 'Pure EV']],
        ['mg', 'MG', '🇨🇳', 'China & Global EV', 'MG', 'LSJ', ['MG4 Electric', 'MG ZS / ZS EV', 'MG HS / EHS PHEV', 'MG5', 'MG3 Hybrid+', 'Cyberster'], ['1.5L Turbo GDI', '1.5L Hybrid+ 195HP', '64kWh MSP Electric']],
        ['haval', 'Haval', '🇨🇳', 'China & Global EV', 'Haval', 'LGW', ['Jolion / Jolion HEV', 'H6 / H6 GT', 'Dargo (Big Dog)', 'H9'], ['1.5L DHT Hybrid', '2.0L GDIT Turbo AWD']],
        ['gwm', 'Great Wall (GWM)', '🇨🇳', 'China & Global EV', 'Haval', 'LGW', ['Poer / Cannon Pickup', 'Wingle 7'], ['2.0L Turbo Diesel 4WD', '2.0L Petrol Turbo']],
        ['changan', 'Changan', '🇨🇳', 'China & Global EV', 'Changan', 'LS4', ['CS35 Plus', 'CS55 Plus', 'CS75 Plus', 'UNI-K / UNI-T / UNI-V', 'Alsvin'], ['1.5L / 2.0L BlueCore NE TGDI', 'iDD PHEV']],
        ['nio', 'NIO', '🇨🇳', 'China & Global EV', 'BYD', 'LJC', ['ET5 / ET5T', 'ET7', 'ES6 / EL6', 'ES8 / EL8'], ['Dual-Motor NT2.0 Battery-Swap EV']],
        ['xpeng', 'XPeng', '🇨🇳', 'China & Global EV', 'BYD', 'L1N', ['G6', 'G9', 'P7i', 'X9'], ['800V SiC XPower EV']],
        ['liauto', 'Li Auto', '🇨🇳', 'China & Global EV', 'BYD', 'HLX', ['L6', 'L7', 'L8', 'L9', 'MEGA'], ['1.5T Range-Extender Dual-Motor EREV']],
        ['zeekr', 'Zeekr', '🇨🇳', 'China & Global EV', 'Geely', 'L6T', ['Zeekr 001', 'Zeekr X', 'Zeekr 007', 'Zeekr 009'], ['800V SEA Dual-Motor EV']],
        ['lynkco', 'Lynk & Co', '🇨🇳', 'China & Global EV', 'Geely', 'L6T', ['01 PHEV', '03+', '05', '08 EM-P', '09'], ['2.0L Drive-E Turbo', '1.5T EM-P Plug-in Hybrid']],
        ['jetour', 'Jetour', '🇨🇳', 'China & Global EV', 'Chery', 'LVV', ['T2 (Traveller)', 'Dashing', 'X70 Plus', 'X90 Plus'], ['2.0L Kunpeng TGDI', '1.5T C-DM Hybrid']],
        ['omoda', 'Omoda', '🇨🇳', 'China & Global EV', 'Chery', 'LVV', ['Omoda C5 / 5', 'Omoda E5 EV'], ['1.5T / 1.6T TGDI', '61kWh Blade LFP EV']],
        ['jaecoo', 'Jaecoo', '🇨🇳', 'China & Global EV', 'Chery', 'LVV', ['Jaecoo J7', 'Jaecoo J8'], ['1.6L TGDI AWD', '1.5T SHS PHEV']],
        ['exeed', 'Exeed', '🇨🇳', 'China & Global EV', 'Chery', 'LVV', ['VX', 'RX', 'TXL', 'LX'], ['2.0L TGDI 261HP']],
        ['tank', 'TANK', '🇨🇳', 'China & Global EV', 'Haval', 'LGW', ['Tank 300', 'Tank 500 Hi4-T'], ['2.0T Off-Road 4WD', '3.0T V6 Mild-Hybrid / Hi4-T']],
        ['ora', 'ORA', '🇨🇳', 'China & Global EV', 'Haval', 'LGW', ['Funky Cat (03)', '07 Lightning Cat'], ['126kW Pure EV']],
        ['gac', 'GAC Trumpchi / Aion', '🇨🇳', 'China & Global EV', 'BYD', 'LMG', ['GS8', 'Empow', 'Emkoo', 'Aion Y Plus', 'Aion V', 'Hyper SSR'], ['2.0T MegaWave Hybrid', 'Magazine Battery EV']],
        ['hongqi', 'Hongqi', '🇨🇳', 'China & Global EV', 'VAG', 'LFP', ['H9', 'HS5', 'E-HS9 EV', 'Ousado H5'], ['2.0T / 3.0T Supercharged V6', '99kWh AWD EV']],
        ['dongfeng', 'Dongfeng', '🇨🇳', 'China & Global EV', 'Renault', 'LGD', ['Shine Max', 'Forthing T5 EVO', 'Mage', 'Box EV'], ['1.5T Mach Power']],
        ['voyah', 'Voyah', '🇨🇳', 'China & Global EV', 'BYD', 'LGD', ['Free', 'Dream', 'Passion'], ['Dual-Motor EV / EREV']],
        ['deepal', 'Deepal', '🇨🇳', 'China & Global EV', 'Changan', 'LS4', ['S07 (S7)', 'L07 (SL03)', 'G318'], ['Super Range-Extender / Pure EV']],
        ['avatr', 'Avatr', '🇨🇳', 'China & Global EV', 'Changan', 'LS4', ['Avatr 11', 'Avatr 12'], ['Huawei DriveONE Dual-Motor EV']],
        ['leapmotor', 'Leapmotor', '🇨🇳', 'China & Global EV', 'PSA', 'LFZ', ['C10', 'T03', 'C11'], ['170kW CTC Electric / EREV']],
        ['seres', 'Seres / AITO', '🇨🇳', 'China & Global EV', 'BYD', 'LS5', ['Seres 5 / SF5', 'AITO M5 / M7 / M9'], ['1.5T Range-Extender AWD']],
        ['baic', 'BAIC', '🇨🇳', 'China & Global EV', 'Mercedes', 'LNB', ['BJ40 Plus', 'BJ80', 'X55 II', 'EU5'], ['2.0T Off-Road / 1.5T Magic Core']],
        ['jac', 'JAC', '🇨🇳', 'China & Global EV', 'VAG', 'LJ1', ['JS4 / JS6', 'J7', 'T8 Pro Pickup', 'E30X EV'], ['1.5T VVT / 2.0L CTI Diesel']],
        ['maxus', 'Maxus / LDV', '🇨🇳', 'China & Global EV', 'MG', 'LSF', ['T60 / T90', 'D90', 'MIFA 9', 'eDeliver 9'], ['2.0L Bi-Turbo Diesel', '90kWh EV']],
        ['wuling', 'Wuling', '🇨🇳', 'China & Global EV', 'GM', 'LZW', ['Bingo EV', 'Air EV', 'Almaz RS'], ['1.5T / Compact City EV']],
        ['faw', 'FAW Bestune', '🇨🇳', 'China & Global EV', 'VAG', 'LFV', ['T77', 'T99', 'B70'], ['1.5T / 2.0T CA4GC']],
        ['roewe', 'Roewe', '🇨🇳', 'China & Global EV', 'MG', 'LSA', ['RX5', 'i5', 'D7 DMH'], ['1.5T GI / DMH Hybrid']],
        ['tata', 'Tata Motors', '🇮🇳', 'China & Global EV', 'LandRover', 'MAT', ['Nexon / Nexon.ev', 'Harrier', 'Safari', 'Punch'], ['1.2L Revotron', '2.0L Kryotec Diesel', 'Ziptron EV']],
        ['mahindra', 'Mahindra', '🇮🇳', 'China & Global EV', 'Ford', 'MA1', ['XUV700', 'Scorpio-N', 'Thar 4x4'], ['2.2L mHawk Diesel', '2.0L mStallion Turbo']],
        ['vinfast', 'VinFast', '🇻🇳', 'China & Global EV', 'BMW', 'RLV', ['VF 8', 'VF 9', 'VF 6', 'VF 3'], ['Dual-Motor AWD Smart EV']]
    ];

    const BRANDS = RAW_BRANDS.map(([id, name, flag, region, groupKey, wmi, models, engines]) => ({
        id,
        name,
        flag,
        region,
        groupKey,
        wmi,
        models,
        engines
    }));

    // Generate a deterministic, valid 17-char VIN for any brand + year when simulating
    const YEAR_CHAR_MAP = {
        2010: 'A', 2011: 'B', 2012: 'C', 2013: 'D', 2014: 'E', 2015: 'F', 2016: 'G', 2017: 'H',
        2018: 'J', 2019: 'K', 2020: 'L', 2021: 'M', 2022: 'N', 2023: 'P', 2024: 'R', 2025: 'S', 2026: 'T', 2027: 'V'
    };

    function generateVinForVehicle(brandObj, modelStr = '', yearNum = 2023) {
        const wmi = String((brandObj && brandObj.wmi) || 'WVW').padEnd(3, 'X').slice(0, 3).toUpperCase();
        const mClean = String(modelStr || 'MOD').toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, '').padEnd(4, 'Z').slice(0, 4);
        const yChar = YEAR_CHAR_MAP[yearNum] || 'R';
        let hash = 0;
        const seed = `${wmi}${modelStr}${yearNum}`;
        for (let i = 0; i < seed.length; i++) hash = ((hash * 31) + seed.charCodeAt(i)) & 0xFFFFFF;
        const serial = String(100000 + (hash % 899999));
        // 3 (WMI) + 4 (VDS) + 1 ('A' alpha pos 8) + 1 ('6' check) + 1 (Year pos 10) + 1 ('W' plant) + 6 (serial) = 17
        return `${wmi}${mClean}A6${yChar}W${serial}`;
    }

    // Generate realistic 10-ECU Topology with OEM Supplier & Software Version for any selected vehicle
    function getEcuTopologyForVehicle(vehicleInfo = {}, activeDtcs = []) {
        const brandName = String(vehicleInfo.brand || 'Vehicle');
        const isEv = /EV|Electric|Tesla|BYD|NIO|XPeng|Lucid|Rivian|Polestar|Zeekr/i.test(`${brandName} ${vehicleInfo.engine || ''}`);
        let seed = 0;
        for (let i = 0; i < brandName.length; i++) seed += brandName.charCodeAt(i);
        const swBase = 960000 + (seed * 137) % 39000;

        const suppliers = {
            PSA: 'Continental / Valeo',
            VAG: 'Bosch / Continental',
            BMW: 'Bosch / ZF',
            Mercedes: 'Bosch / Temic',
            Toyota: 'Denso / Aisin',
            Honda: 'Keihin / Hitachi',
            Nissan: 'Hitachi / Bosch',
            Hyundai: 'Kefico / Mobis',
            Ford: 'FoMoCo / Bosch',
            GM: 'ACDelco / Delphi',
            Tesla: 'Tesla Autopilot HW4',
            BYD: 'BYD FinDreams'
        };
        const grp = BRANDS.find(b => brandName.toLowerCase().includes(b.name.toLowerCase()))?.groupKey || 'VAG';
        const sup = suppliers[grp] || 'Bosch / Continental';

        const modules = [
            { id: 'engine', canId: '0x7E0', icon: '⚙️', nameEn: isEv ? 'VCU Drive Inverter Unit' : 'Engine Control Module (ECM)', nameAr: isEv ? 'وحدة قيادة المحرك الكهربائي (VCU)' : 'كمبيوتر المحرك (ECM / PCM)', sw: `SW-${swBase}-01`, supplier: sup, prefixMatch: ['P00', 'P01', 'P02', 'P03', 'P05', 'P06', 'P1'] },
            { id: 'transmission', canId: '0x7E1', icon: '⚡', nameEn: isEv ? 'Single-Speed Reducer Unit' : 'Transmission Control (TCM)', nameAr: isEv ? 'وحدة تخفيض الحركة' : 'كمبيوتر ناقل الحركة (TCM)', sw: `SW-${swBase + 14}-TC`, supplier: sup, prefixMatch: ['P07', 'P08', 'P09', 'P17', 'P18', 'P27', 'U0101', 'U0103'] },
            { id: 'abs', canId: '0x760', icon: '🛞', nameEn: 'ABS / ESP Dynamic Stability', nameAr: 'وحدة الفرامل والثبات (ABS / ESP)', sw: `ESP9-${swBase + 29}`, supplier: 'Bosch Chassis', prefixMatch: ['C0', 'C12', 'U0121'] },
            { id: 'airbag', canId: '0x772', icon: '🛡️', nameEn: 'SRS Airbag & Restraints', nameAr: 'وحدة الوسائد الهوائية (SRS)', sw: `SRS-${swBase + 41}`, supplier: 'Autoliv / TRW', prefixMatch: ['B00'] },
            { id: 'bsi', canId: '0x765', icon: '🔌', nameEn: 'Body Control Module (BCM / BSI)', nameAr: 'وحدة التحكم بالمقصورة (BCM / BSI)', sw: `BCM-${swBase + 55}`, supplier: sup, prefixMatch: ['B10', 'U01', 'U00'] },
            { id: 'steering', canId: '0x742', icon: '🎯', nameEn: 'Electric Power Steering (EPS)', nameAr: 'التوجيه الكهربائي وحساس المقود (EPS)', sw: `EPS-${swBase + 63}`, supplier: 'ZF / JTEKT', prefixMatch: ['C11'] },
            { id: 'battery', canId: '0x7E4', icon: '🔋', nameEn: isEv ? 'High-Voltage BMS Pack' : '12V BMS & Smart Alternator', nameAr: isEv ? 'إدارة البطارية عالية الجهد (BMS)' : 'إدارة البطارية والشحن (BMS)', sw: `BMS-${swBase + 77}`, supplier: sup, prefixMatch: ['P056', 'P30'] },
            { id: 'dpf', canId: '0x7E2', icon: '🔥', nameEn: isEv ? 'Thermal Heat-Pump Controller' : 'Emissions / Catalyst / DPF / SCR', nameAr: isEv ? 'إدارة التبريد والمضخة الحرارية' : 'وحدة الانبعاثات وفلتر البيئة (DPF/CAT)', sw: `EMS-${swBase + 88}`, supplier: sup, prefixMatch: ['P04', 'P14', 'P20', 'P22', 'P24'] },
            { id: 'ac', canId: '0x746', icon: '❄️', nameEn: 'HVAC Dual-Zone Climate', nameAr: 'وحدة التكييف والمناخ (HVAC)', sw: `CLM-${swBase + 92}`, supplier: 'Valeo / Denso', prefixMatch: ['B108'] },
            { id: 'parking', canId: '0x758', icon: '🅿️', nameEn: 'Parking Aid & Radar ADAS', nameAr: 'حساسات الركن والرادار (ADAS)', sw: `PDC-${swBase + 99}`, supplier: 'Valeo / Bosch', prefixMatch: ['B12'] }
        ];

        return modules.map(m => {
            const faults = (activeDtcs || []).filter(d =>
                m.prefixMatch.some(pref => String(d.code || '').startsWith(pref))
            );
            return {
                ...m,
                faultCount: faults.length,
                faults
            };
        });
    }

    const NEWGEN_STORAGE_KEY = 'wahid_newgen_2020_cars_v10';

    function isNewGen2020Plus(year) {
        const y = parseInt(year, 10);
        return !isNaN(y) && y >= 2020;
    }

    function getNewGen2020Vehicles() {
        try {
            if (typeof localStorage === 'undefined') return [];
            const raw = localStorage.getItem(NEWGEN_STORAGE_KEY);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch (_) {
            return [];
        }
    }

    function addNewGen2020Vehicle(v = {}) {
        const brandName = String(v.brandName || v.brand || 'Custom').trim();
        const model = String(v.model || '').trim();
        const yearNum = Math.max(2020, parseInt(v.year, 10) || 2025);
        if (!model) return null;
        const brandId = String(v.brandId || brandName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'custom');
        const entry = {
            id: v.id || `ng2020-${brandId}-${model.toLowerCase().replace(/[^a-z0-9]/g, '')}-${yearNum}`,
            brandId,
            brandName,
            flag: v.flag || '✨',
            region: v.region || 'Europe',
            groupKey: v.groupKey || 'VAG',
            wmi: v.wmi || 'WVW',
            model,
            year: String(yearNum),
            yearNum,
            engine: v.engine || '2020+ Hybrid / Turbo / EV',
            protocol: v.protocol || 'UDS CAN-FD / DoIP',
            ecuCount: v.ecuCount || 11,
            isNewGen2020Plus: true
        };
        try {
            if (typeof localStorage !== 'undefined') {
                const list = getNewGen2020Vehicles();
                if (!list.some(x => x.id === entry.id)) {
                    list.unshift(entry);
                    localStorage.setItem(NEWGEN_STORAGE_KEY, JSON.stringify(list.slice(0, 120)));
                }
            }
        } catch (_) {}
        mergeLiveVehicles([entry]);
        return entry;
    }

    function searchBrands(query = '', region = 'ALL') {
        const q = String(query || '').trim().toLowerCase();
        return BRANDS.filter(b => {
            if (region === 'NEW2020') {
                if (!b.hasNewGen2020 && !b.isLiveSynced) return false;
            } else if (region && region !== 'ALL' && b.region !== region) {
                return false;
            }
            if (!q) return true;
            return b.name.toLowerCase().includes(q) ||
                b.id.includes(q) ||
                b.region.toLowerCase().includes(q) ||
                b.models.some(m => m.toLowerCase().includes(q));
        });
    }

    function mergeLiveVehicles(vehiclesList = []) {
        if (!Array.isArray(vehiclesList)) return 0;
        let mergedCount = 0;
        for (const v of vehiclesList) {
            if (!v || (!v.brandId && !v.brandName && !v.brand) || !v.model) continue;
            const bName = v.brandName || v.brand || v.brandId;
            const bId = v.brandId || String(bName).toLowerCase().replace(/[^a-z0-9]/g, '') || 'custom';
            const yrNum = parseInt(v.year, 10) || 0;
            const isNew2020 = !!(v.isNewGen2020Plus || yrNum >= 2020);
            let brandObj = BRANDS.find(b => b.id === bId || b.name.toLowerCase() === String(bName).toLowerCase());
            if (!brandObj) {
                brandObj = {
                    id: bId,
                    name: bName,
                    flag: v.flag || '🚗',
                    region: v.region || 'China & Global EV',
                    groupKey: v.groupKey || 'BYD',
                    wmi: v.wmi || 'WVW',
                    models: [v.model],
                    engines: v.engine ? [v.engine] : ['Electric / Hybrid'],
                    isLiveSynced: true,
                    hasNewGen2020: isNew2020,
                    newGenYears: isNew2020 && yrNum ? [yrNum] : []
                };
                BRANDS.unshift(brandObj);
                mergedCount++;
            } else {
                if (!brandObj.models.includes(v.model)) {
                    brandObj.models.unshift(v.model);
                    mergedCount++;
                }
                if (v.engine && !brandObj.engines.includes(v.engine)) {
                    brandObj.engines.unshift(v.engine);
                }
                if (isNew2020) {
                    brandObj.hasNewGen2020 = true;
                    if (!Array.isArray(brandObj.newGenYears)) brandObj.newGenYears = [];
                    if (yrNum >= 2020 && !brandObj.newGenYears.includes(yrNum)) brandObj.newGenYears.push(yrNum);
                }
            }
        }
        return mergedCount;
    }

    // Mark flagship 2020+ brands by default & hydrate user-added 2020+ cars
    ['peugeot','citroen','ds','renault','dacia','volkswagen','mercedes','bmw','audi','toyota','hyundai','kia','tesla','ford','byd','geely','chery','mg','rivian','nio','xpeng','zeekr','polestar','cupra','togg','leapmotor','xiaomi'].forEach(id => {
        const b = BRANDS.find(x => x.id === id);
        if (b) { b.hasNewGen2020 = true; b.newGenYears = [2020, 2021, 2022, 2023, 2024, 2025, 2026]; }
    });
    try {
        const saved2020 = getNewGen2020Vehicles();
        if (saved2020.length > 0) mergeLiveVehicles(saved2020);
    } catch (_) {}

    return {
        BRANDS,
        REGIONS: ['ALL', 'NEW2020', 'Europe', 'Japan & Korea', 'America', 'China & Global EV'],
        searchBrands,
        generateVinForVehicle,
        getEcuTopologyForVehicle,
        mergeLiveVehicles,
        isNewGen2020Plus,
        getNewGen2020Vehicles,
        addNewGen2020Vehicle
    };
})();

if (typeof window !== 'undefined') {
    window.GLOBAL_VEHICLES_DB = GLOBAL_VEHICLES_DB;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = GLOBAL_VEHICLES_DB;
}
