/**
 * ☁️ WahidProDG 2026+ - Unified Bilingual DTC Knowledge Engine & Report Store
 *
 * Loads 2,953+ Arabic/English codes from `data/dtc_database.json`, enriches them
 * with Zone-Specific Automotive Engineering Profiles (symptoms, causes, ordered
 * easiest-to-hardest repair steps, location zone, pricing), and falls back to an
 * SAE J2012 subsystem synthesizer for any rare 5-char OBD-II code.
 */

const ZONE_PROFILES = {
    air_intake: {
        locAr: 'مسار سحب الهواء — بين فلتر الهواء وبوابة المحرك',
        locEn: 'Air Intake Duct — Between Air Filter Box & Throttle Body',
        symAr: ['تذبذب عداد RPM عند التباطؤ', 'ضعف استجابة الدعسة وزيادة استهلاك الوقود'],
        symEn: ['Unstable idle RPM', 'Hesitation on acceleration and increased fuel burn'],
        cauAr: ['اتساخ عنصر الحساس بالغبار أو بخار الزيت', 'تهريب هواء (Vacuum Leak) في خرطوم السحب بعد الحساس', 'ارتخاء الفيشة أو تلف الحساس'],
        cauEn: ['Sensor element contaminated by dust/oil mist', 'Unmetered air leak in intake boot/vacuum hose', 'Loose connector or faulty sensor'],
        stpAr: [
            '1. افحص خرطوم الهواء من علبة الفلتر حتى المحرك وتأكد من عدم وجود شقوق أو قفيز مرتخٍ.',
            '2. نظّف شريحة الحساس ببخاخ تنظيف حساسات MAF/MAP المخصص واتركه يجف تماماً.',
            '3. راقب قراءة MAF (جم/ث) وتعديلات الوقود STFT/LTFT في قسم البيانات الحية.',
            '4. افحص تغذية الفيشة (5V / 12V والأرضي) واستبدل الحساس إذا بقيت القراءة خارج النطاق.'
        ],
        stpEn: [
            '1. Inspect air filter box, intake boot, and vacuum hoses for cracks or loose clamps.',
            '2. Clean sensor element with dedicated MAF/electronics cleaner spray and let dry.',
            '3. Check live MAF/MAP and STFT/LTFT fuel trim values in Live Data.',
            '4. Test connector reference voltage & ground; replace sensor if out of spec.'
        ]
    },
    fuel_rail: {
        locAr: 'أعلى المحرك — مسطرة الوقود، البخاخات، ومضخة الضغط العالي',
        locEn: 'Cylinder Head / Fuel Rail — Injectors, Pressure Sensor & HPFP',
        symAr: ['تأخر التشغيل أو تقطيع تحت الحمل العالي', 'فقدان مفاجئ للعزم ودخول وضع الحماية Limp Mode'],
        symEn: ['Long cranking or stumbling under load', 'Sudden power loss and Limp Mode'],
        cauAr: ['انسداد فلتر الوقود (الأسهل والأكثر شيوعاً)', 'خلل في منظم/حساس ضغط المسطرة أو اتساخ أحد البخاخات', 'ضعف مضخة الوقود في الخزان أو مضخة الضغط العالي'],
        cauEn: ['Clogged fuel filter (easiest & most common)', 'Faulty rail pressure regulator/sensor or clogged injector', 'Weak in-tank lift pump or high-pressure fuel pump'],
        stpAr: [
            '1. ابدأ بفحص واستبدال فلتر الوقود إذا لم يُستبدل مؤخراً وتأكد من عدم وجود هواء بالدائرة.',
            '2. افحص فيشة حساس ضغط المسطرة وفيشات البخاخات للتأكد من عدم وجود أكسدة أو ارتخاء.',
            '3. قارن ضغط الوقود الفعلي مع المطلوب في البيانات الحية أثناء الدعس.',
            '4. اختبر راجع البخاخات أو نظّفها على جهاز الفحص، ثم افحص مضخة الوقود.'
        ],
        stpEn: [
            '1. Replace clogged fuel filter first and inspect fuel lines for leaks or air.',
            '2. Check fuel rail pressure sensor, regulator, and injector connectors.',
            '3. Monitor Live Fuel Rail Pressure under idle and load.',
            '4. Perform injector balance/leak-off test and verify fuel pump output.'
        ]
    },
    ignition: {
        locAr: 'أعلى رأس المحرك — الكويلات وشمعات الإشعال (البواجي)',
        locEn: 'Top of Cylinder Head — Ignition Coils & Spark/Glow Plugs',
        symAr: ['اهتزاز ورجة واضحة في المحرك وتفتفة عند التسارع', 'وميض لمبة المكينة ورائحة وقود غير محترق'],
        symEn: ['Engine shaking/misfire vibration on acceleration', 'Flashing Check Engine Light & raw fuel smell'],
        cauAr: ['انتهاء عمر شمعات الإشعال (البواجي) أو اتساع فجوتها', 'ضعف أو احتراق أحد كويلات الإشعال', 'انسداد البخاخ المقابل أو ضعف انضغاط الأسطوانة'],
        cauEn: ['Worn or fouled spark plugs', 'Failing ignition coil pack/boot', 'Clogged cylinder injector or low mechanical compression'],
        stpAr: [
            '1. افحص شمعات الإشعال (البواجي) بحثاً عن تآكل أو زيت أو كربون واستبدلها إذا لزم.',
            '2. بدّل كويل الأسطوانة المشتبه بها مع أسطوانة سليمة: إذا انتقل الكود فالكويل تالف 100%.',
            '3. افحص فيش ضفيرة الكويلات وتأكد من عدم تكسر الأقفال بسبب حرارة المحرك.',
            '4. إذا استمر الخلل افحص بخاخ الأسطوانة وقِس ضغط البستم (Compression Test).'
        ],
        stpEn: [
            '1. Remove and inspect spark plugs for wear, oil fouling, or cracked porcelain.',
            '2. Swap the suspect cylinder ignition coil with an adjacent cylinder to see if misfire moves.',
            '3. Inspect coil harness plugs and boots for heat damage or arcing.',
            '4. If unresolved, test cylinder fuel injector and perform a compression test.'
        ]
    },
    timing_vvt: {
        locAr: 'مقدمة وأعلى المحرك — غطاء التوقيت وصمام/حساس الكامات VVT',
        locEn: 'Front Timing Cover & Upper Head — VVT Solenoid & Camshaft Sensor',
        symAr: ['تأخر التشغيل وخشونة صوت المحرك', 'ضعف العزم وارتفاع استهلاك الوقود'],
        symEn: ['Extended cranking and rough idle noise', 'Sluggish power delivery and poor MPG'],
        cauAr: ['نقص أو اتساخ زيت المحرك وانسداد شبك صمام VVT', 'تلف صمام VVT أو حساس عمود الكامات CMP', 'ارتخاء جنزير التوقيت أو ضعف الشداد'],
        cauEn: ['Low/dirty engine oil clogging VVT oil screen', 'Stuck VVT solenoid or faulty Camshaft sensor', 'Stretched timing chain or worn tensioner'],
        stpAr: [
            '1. افحص مستوى وجودة زيت المحرك أولاً؛ الزيت القديم أو الثقيل يعطّل صمام VVT فوراً.',
            '2. فك صمام VVT ونظّف المصفاة المعدنية الدقيقة واختبر حركته على 12V.',
            '3. افحص فيشة وحساس موضع عمود الكامات (CMP) من أي رايش معدني.',
            '4. إذا ظهر كود عدم تطابق (مثل P0016) افحص علامات جنزير التوقيت والشداد.'
        ],
        stpEn: [
            '1. Check engine oil level and condition first; change dirty/wrong-grade oil & filter.',
            '2. Remove VVT oil control solenoid, clean mesh screen, and bench-test actuation.',
            '3. Inspect Camshaft Position (CMP) sensor tip and connector.',
            '4. For correlation faults (e.g. P0016), inspect timing chain stretch and tensioner.'
        ]
    },
    turbo: {
        locAr: 'جانب المحرك — شاحن التيربو، صمام التحكم (Wastegate/N75)، والإنتركولر',
        locEn: 'Turbocharger Assembly, Wastegate/VNT Solenoid & Intercooler Pipes',
        symAr: ['فصل مفاجئ للعزم على السرعات أو المرتفعات (Limp Mode)', 'صوت صفير هواء أو دخان أسود عند الدعس'],
        symEn: ['Sudden power cut under load (Limp Mode)', 'Hissing boost leak sound or black smoke'],
        cauAr: ['تشقق أو انفلات خراطيم الهواء المضغوط أو ليات الخلخلة الصغيرة', 'تلف صمام تحكم التيربو الكهربائي (Boost Solenoid / N75)', 'تراكم الكربون وإعاقة ريش التيربو المتغيرة VNT'],
        cauEn: ['Split boost charge hose or cracked vacuum control tube', 'Faulty turbo boost control solenoid (N75)', 'Carbon sticking variable geometry VNT vanes'],
        stpAr: [
            '1. افحص جميع ليات الخلخلة الرفيعة وخراطيم الإنتركولر وتأكد من عدم وجود شقوق أو تسريب.',
            '2. راقب ضغط السحب (MAP kPa) في البيانات الحية أثناء التسارع لملاحظة الفرق عن الطبيعي.',
            '3. اختبر صمام تحكم التيربو (N75) وحركة ذراع الـ Actuator بحرية دون تعليق.',
            '4. نظّف بوابة/ريش التيربو VNT من الكربون إذا كانت تعلق تحت الحمل العالي.'
        ],
        stpEn: [
            '1. Pressure/smoke-test intercooler charge pipes and inspect all vacuum hoses.',
            '2. Log live MAP/Boost pressure (kPa) under load in Live Data.',
            '3. Test turbo boost solenoid valve resistance/vacuum and check wastegate rod travel.',
            '4. Clean sticking VNT turbo vanes if overboost occurs at highway load.'
        ]
    },
    cooling: {
        locAr: 'مقدمة المحرك — الرديتر، كوع الثرموستات، وحساس الحرارة ECT',
        locEn: 'Front Cooling Loop — Radiator Fan, Thermostat Housing & ECT Sensor',
        symAr: ['اضطراب مؤشر الحرارة أو دوران المروحة باستمرار', 'سخونة المحرك أو تأخر وصوله للحرارة الطبيعية'],
        symEn: ['Erratic temp gauge or fans stuck on high', 'Engine overheating or slow warm-up'],
        cauAr: ['نقص سائل التبريد أو وجود هواء في دورة التبريد', 'تلف حساس حرارة الماء ECT أو فيشته', 'علقان بلف الحرارة (الثرموستات) أو تعطل كتاوت المروحة'],
        cauEn: ['Low coolant level or air pocket in cooling system', 'Faulty ECT temperature sensor or corroded plug', 'Stuck thermostat or failed cooling fan relay/motor'],
        stpAr: [
            '1. افحص مستوى سائل التبريد (والمحرك بارد تماماً!) وتأكد من عدم وجود تسريب.',
            '2. قارن قراءة حرارة المحرك في البيانات الحية مع حرارة الجو صباحاً قبل التشغيل.',
            '3. شغّل اختبار المراوح وتأكد من عمل السرعتين البطيئة والسريعة.',
            '4. استبدل حساس الحرارة ECT أو الثرموستات حسب القراءة المكتشفة.'
        ],
        stpEn: [
            '1. Check coolant level when engine is cold and inspect for leaks.',
            '2. Compare cold-soak ECT reading in Live Data with ambient air temp.',
            '3. Verify low and high speed radiator cooling fan operation and relays.',
            '4. Replace faulty ECT sensor or sticking thermostat.'
        ]
    },
    throttle: {
        locAr: 'مدخل مشعب السحب — بوابة الهواء الإلكترونية ودواسة الوقود',
        locEn: 'Intake Manifold Inlet — Electronic Throttle Body & Pedal Sensor',
        symAr: ['تأخر أو انعدام استجابة الدعسة وإضاءة لمبة EPC/المحرك', 'تذبذب عداد RPM عند التوقف'],
        symEn: ['Reduced power / limp mode and unresponsive pedal', 'Hunting or high idle speed'],
        cauAr: ['تراكم الكربون حول قرص بوابة الهواء الإلكترونية', 'خلل في حساس موضع البوابة TPS أو حساس دواسة الوقود APP', 'الحاجة لإعادة تعريف/برمجة البوابة بعد فك البطارية أو التنظيف'],
        cauEn: ['Carbon ring buildup around throttle plate', 'Worn TPS or Accelerator Pedal Position (APP) sensor', 'Throttle adaptation reset needed after cleaning'],
        stpAr: [
            '1. نظّف بوابة الهواء الإلكترونية برفق بمنظف Throttle Body والسيارة مطفأة.',
            '2. افحص فيشة البوابة وأسلاكها من أي ارتخاء أو رطوبة.',
            '3. راقب نسبة فتحة الخانق (%) في البيانات الحية مع تحريك الدواسة تدريجياً.',
            '4. نفّذ إعادة ضبط التكيفات (Reset Adaptations) أو استبدل البوابة إذا كانت التروس متآكلة.'
        ],
        stpEn: [
            '1. Clean carbon deposits from electronic throttle bore with ignition OFF.',
            '2. Inspect throttle body and pedal sensor harness connectors.',
            '3. Observe smooth Throttle Position (%) sweep in Live Data.',
            '4. Perform throttle relearn adaptation or replace faulty throttle actuator.'
        ]
    },
    egr: {
        locAr: 'أعلى/خلف المحرك — صمام تدوير العادم EGR وممرات السحب',
        locEn: 'Upper/Rear Engine — EGR Valve, Cooler & Intake Passages',
        symAr: ['ضعف السحب أو تقطيع خفيف على السرعات الثابتة', 'دخان عادم وخشونة في صوت المحرك'],
        symEn: ['Hesitation at steady cruise or rough idle', 'Increased exhaust smoke and knocking'],
        cauAr: ['تراكم الكربون والسناج وانسداد صمام EGR', 'تشقق ليات التبخير EVAP أو عدم إحكام غطاء الوقود', 'تلف المحرك الكهربائي أو حساس موضع صمام EGR'],
        cauEn: ['Heavy carbon buildup jamming EGR valve pintle', 'Cracked EVAP hose or loose fuel cap (for P044x)', 'Failed EGR stepper motor or position sensor'],
        stpAr: [
            '1. إذا كان الكود يخص التبخير (P0440–P0457): تأكد أولاً من إغلاق وسلامة جلدة غطاء تانك الوقود.',
            '2. إذا كان الكود يخص EGR (P0400–P0409): فك صمام EGR ونظّف الكربون المتراكم داخله وفي المجرى.',
            '3. افحص فيشة الصمام واختبر حركته عبر قسم الاختبارات النشطة في التطبيق.',
            '4. استبدل الصمام إذا كان ملفه الكهربائي محترقاً ثم امسح الأعطال.'
        ],
        stpEn: [
            '1. For EVAP codes (P0440-P0457): inspect fuel filler cap seal and purge valve hoses first.',
            '2. For EGR codes (P0400-P0409): remove EGR valve and clean carbon from pintle and ports.',
            '3. Command EGR test and check connector voltage/ground.',
            '4. Replace failed valve/solenoid and clear adaptations.'
        ]
    },
    exhaust_o2: {
        locAr: 'قزوز العادم قبل دبة البيئة — حساس الأكسجين العلوي / NOx',
        locEn: 'Exhaust Manifold / Downpipe — Upstream O2 / AFR / NOx Sensor',
        symAr: ['ارتفاع استهلاك الوقود بشكل ملحوظ', 'رائحة عادم قوية وضعف في التسارع'],
        symEn: ['Noticeably higher fuel consumption', 'Rich exhaust odor and mild hesitation'],
        cauAr: ['انتهاء العمر الافتراضي لحساس الأكسجين/NOx وتلوثه بالكربون', 'احتراق فيوز سخان الحساس أو تلامس سلكه مع الشكمان الساخن', 'تنسيم في وجه قزوز العادم قبل الحساس'],
        cauEn: ['Aged or carbon-fouled O2 / AFR / NOx sensor', 'Blown O2 heater fuse or wire melted on hot exhaust', 'Exhaust manifold leak ahead of sensor'],
        stpAr: [
            '1. افحص سلك وفيشة حساس الأكسجين تحت السيارة وتأكد أنه غير ملامس لماسورة العادم الساخنة.',
            '2. تحقق من فيوز سخان حساس الأكسجين (O2 Heater Fuse) في علبة الفيوزات.',
            '3. راقب تذبذب جهد حساس الأكسجين (0.1V – 0.9V) في البيانات الحية والمحرك ساخن.',
            '4. فك الحساس بمفتاح O2 المخصص واستبدله بحساس مطابق لرقم OEM.'
        ],
        stpEn: [
            '1. Inspect O2/NOx sensor harness routing for heat damage against exhaust pipe.',
            '2. Check O2 sensor heater fuse in engine bay fuse box.',
            '3. Verify live O2 sensor voltage switching (0.1V-0.9V) at operating temperature.',
            '4. Replace worn sensor with OEM-grade unit using an O2 sensor socket.'
        ]
    },
    exhaust_cat: {
        locAr: 'أسفل وسط السيارة — دبة التلوث (المحول الحفاز) وحساس الأكسجين الخلفي',
        locEn: 'Underbody Exhaust — Catalytic Converter & Downstream O2 Sensor',
        symAr: ['إضاءة لمبة Check Engine والرسوب في فحص الانبعاثات', 'كتمة في عزم السيارة عند انسداد الدبة'],
        symEn: ['Check Engine Light and failed emissions inspection', 'Muffled power at high RPM if catalyst is restricted'],
        cauAr: ['تنسيم في مواسير العادم أو تلف حساس الأكسجين الخلفي (Sensor 2)', 'تآكل أو انسداد خلية المحول الحفاز بسبب أعطال إشعال سابقة', 'استخدام وقود رديء أو احتراق زيت المحرك'],
        cauEn: ['Exhaust leak or faulty downstream O2 sensor (Sensor 2)', 'Degraded catalytic converter core from prior misfires', 'Oil consumption or poor fuel quality poisoning catalyst'],
        stpAr: [
            '1. أصلح أي أكواد إشعال (P030x) أو خليط وقود (P0171/P0172) أولاً لأنها سبب تلف الدبة.',
            '2. افحص الشكمان من أي ثقب أو تنسيم حول دبة التلوث واختبر حساس الأكسجين الخلفي.',
            '3. جرّب منظف محول حفاز عالي الجودة مع قيادة منتظمة على طريق سريع.',
            '4. إذا بقيت قراءة الحساس الخلفي مطابقة للأمامي، استبدل المحول الحفاز.'
        ],
        stpEn: [
            '1. Fix any misfire (P030x) or fuel trim (P0171/P0172) codes first to protect the catalyst.',
            '2. Check exhaust flanges for leaks and verify downstream O2 Sensor 2 signal.',
            '3. Run a highway thermal cycle with catalytic system cleaner.',
            '4. If rear O2 still mirrors front O2 waveform, replace catalytic converter.'
        ]
    },
    exhaust_dpf: {
        locAr: 'خط العادم السفلي — فلتر جزيئات الديزل DPF ونظام AdBlue / SCR',
        locEn: 'Underbody Diesel Exhaust — DPF Particulate Filter & SCR / AdBlue Unit',
        symAr: ['رسالة عطل نظام التلوث وتحديد سرعة وعزم السيارة', 'إضاءة لمبة DPF أو عداد تنازلي لـ AdBlue'],
        symEn: ['Antipollution / DPF fault message and engine power limp mode', 'DPF warning light or AdBlue start countdown'],
        cauAr: ['تشقق أو انسداد أنبوبي حساس فرق ضغط الـ DPF', 'امتلاء فلتر DPF بالسناج بسبب المشاوير القصيرة داخل المدينة', 'تبلور سائل AdBlue حول بخاخ اليوريا أو نقص سائل Eolys'],
        cauEn: ['Cracked or blocked DPF differential pressure rubber hoses', 'High DPF soot load due to short city driving', 'Crystallized AdBlue injector or low DPF additive'],
        stpAr: [
            '1. افحص الخرطومين المتصلين بحساس فرق ضغط الـ DPF؛ تشققهما شائع جداً ورخيص الإصلاح.',
            '2. إذا كان الكود يخص AdBlue: افحص بخاخ AdBlue ونظّف التكلسات البيضاء بالماء الدافئ.',
            '3. نفّذ دورة تجديد فلتر البيئة (DPF Regeneration) أو قد السيارة 25 دقيقة بسرعة ثابتة فوق 2500 RPM.',
            '4. إذا تجاوز الرماد الحد الأقصى، قم بغسيل فلتر DPF احترافياً وتصفير قيمه في الكمبيوتر.'
        ],
        stpEn: [
            '1. Inspect the two rubber hoses on the DPF differential pressure sensor for splits/blockage.',
            '2. For SCR/AdBlue codes: clean white urea crystals from the AdBlue dosing injector.',
            '3. Run an active DPF Regeneration or drive 25 mins on highway above 2,500 RPM.',
            '4. Professionally clean ash-loaded DPF and reset DPF learned values.'
        ]
    },
    fuel_tank: {
        locAr: 'خلف السيارة — خزان الوقود، الغطاء، وصمام تبخير البنزين EVAP',
        locEn: 'Rear Underbody — Fuel Tank Filler Cap, Charcoal Canister & EVAP Valve',
        symAr: ['إضاءة لمبة المكينة بدون تغير في العزم', 'رائحة بخار وقود أو صعوبة تشغيل مباشرة بعد تعبئة البنزين'],
        symEn: ['MIL illuminated with normal driving', 'Fuel vapor smell or hard start right after refueling'],
        cauAr: ['غطاء خزان الوقود غير مغلق بإحكام أو تآكل جلدته', 'علقان صمام تطهير التبخير EVAP Purge Valve', 'تشقق أحد خراطيم علبة الفحم'],
        cauEn: ['Loose fuel cap or cracked rubber O-ring', 'Stuck EVAP canister purge solenoid', 'Split vapor hose at charcoal canister'],
        stpAr: [
            '1. فك غطاء تانك البنزين، نظّف الجلدة المطاطية وأحكم ربطه حتى تسمع صوت الطقة.',
            '2. اختبر صمام EVAP Purge أعلى المحرك (لا يجب أن يمرر هواءً وهو مفصول كهربائياً).',
            '3. افحص الخراطيم المتصلة بعلبة الفحم (Canister) أسفل السيارة.',
            '4. امسح الكود وراقب اكتمال مراقب EVAP في فحص الجاهزية.'
        ],
        stpEn: [
            '1. Inspect fuel cap rubber seal and tighten securely until it clicks.',
            '2. Bench-test EVAP Purge Valve on engine (must hold vacuum when de-energized).',
            '3. Check charcoal canister vent valve and rubber vapor lines.',
            '4. Clear code and verify EVAP readiness monitor.'
        ]
    },
    battery_alt: {
        locAr: 'حجرة المحرك الأمامية — البطارية 12V والدينامو (المولد الكهربائي)',
        locEn: 'Front Engine Bay — 12V Battery, Ground Straps & Alternator',
        symAr: ['ضعف دقة السلف وظهور لمبة البطارية أو لمبات متعددة', 'تذبذب شدة الإضاءة عند تشغيل المكيف'],
        symEn: ['Slow cranking and battery/ABS warning lights', 'Headlight flickering under electrical load'],
        cauAr: ['تكلس أو ارتخاء أصابع البطارية أو كابل السالب الأرضي بالشاسيه', 'ضعف البطارية أو تلف منظم/فحمات الدينامو', 'ارتخاء سير الدينامو'],
        cauEn: ['Corroded/loose battery terminals or chassis ground strap', 'Aged 12V battery or worn alternator regulator/brushes', 'Loose serpentine drive belt'],
        stpAr: [
            '1. نظّف أصابع البطارية الموجب والسالب وكابل التأريض الرئيسي وشدّها جيداً.',
            '2. افتح قسم "فحص البطارية" في التطبيق: يجب أن يكون الجهد 12.5V+ والمحرك مطفأ، و 13.6V–14.6V والمحرك يعمل.',
            '3. افحص شد سير الدينامو والفيوز الرئيسي على إصبع البطارية الموجب.',
            '4. استبدل البطارية إذا هبط جهدها دون 10V أثناء التشغيل، أو أصلح الدينامو إذا لم يتجاوز الشحن 13.2V.'
        ],
        stpEn: [
            '1. Clean and tighten positive/negative battery clamps and engine-to-chassis ground.',
            '2. Run the in-app Battery Test: verify 12.5V+ key-off and 13.6V-14.6V engine running.',
            '3. Check alternator drive belt tension and main fusible link.',
            '4. Replace weak 12V battery or service alternator voltage regulator as indicated.'
        ]
    },
    transmission: {
        locAr: 'أسفل المحرك — ناقل الحركة (القير)، مخ القير (Valve Body)، ووحدة TCM',
        locEn: 'Transmission Housing — Valve Body Solenoids, Speed Sensors & TCM',
        symAr: ['نتعة أو تأخر في تبديل الغيارات أو تعليق القير على غيار واحد', 'إضاءة لمبة التروس أو Check Engine'],
        symEn: ['Harsh shifting, delayed engagement, or stuck in single gear', 'Transmission warning / MIL ON'],
        cauAr: ['نقص مستوى زيت القير أو احتراقه واتساخ الفلتر', 'ارتخاء أو تلوث الفيشة الخارجية للقير بالزيت', 'تلف أحد صمامات التبديل الكهربائية (Shift Solenoids) أو حساس سرعة القير'],
        cauEn: ['Low or burnt transmission fluid (ATF)', 'Oil contamination in transmission main harness plug', 'Sticking shift solenoid or faulty input/output speed sensor'],
        stpAr: [
            '1. افحص مستوى ولون ورائحة زيت ناقل الحركة وفق درجة الحرارة المحددة من الصانع.',
            '2. افحص الفيشة الدائرية/الرئيسية على جسم القير من الخارج ونظّفها بمنظف إلكترونيات.',
            '3. افحص جهد البطارية (انخفاض الجهد يسبب أخطاء صمامات القير فوراً).',
            '4. افحص مقاومة صمامات البلف بدي (Solenoids) أو حساسات سرعة الدخول والخروج.'
        ],
        stpEn: [
            '1. Check transmission fluid (ATF) level and condition at proper temperature.',
            '2. Inspect external transmission harness connector for ATF wicking or corrosion.',
            '3. Ensure battery/charging voltage is above 13.5V.',
            '4. Test shift solenoid resistance and input/output shaft speed sensors.'
        ]
    },
    wheels_abs: {
        locAr: 'خلف العجلات الأربع وحجرة المحرك — حساسات سرعة العجلات ووحدة ABS/ESP',
        locEn: 'Wheel Hubs & Brake Lines — ABS Wheel Speed Sensors & Hydraulic Module',
        symAr: ['إضاءة لمبة ABS ومانع الانزلاق ESP في الطبلون', 'فقدان عمل مانع الانغلاق أو ثقل في المقود الكهربائي'],
        symEn: ['ABS and ESP/Traction Control lamps ON', 'ABS inactive under hard braking'],
        cauAr: ['تراكم برادة الفرامل أو الطين على رأس حساس سرعة العجلة', 'قطع في كابل حساس ABS داخل رفرف العجلة بسبب الالتفاف', 'احتراق فيوز ABS أو تلف الحلقة المغناطيسية في رمان العجلة'],
        cauEn: ['Metallic brake dust fouling wheel speed sensor tip', 'Broken sensor wire inside wheel well flex loop', 'Blown ABS fuse or damaged magnetic hub bearing ring'],
        stpAr: [
            '1. افحص فيوزات ABS في علبة الفيوزات الأمامية وتأكد من سلامة جهد البطارية.',
            '2. فك العجلة المحددة في الكود، تتبّع سلك حساس ABS وتأكد من عدم وجود قطع أو جرح.',
            '3. أخرج حساس ABS بمسماره الواحد وامسح رأسه المغناطيسي والحلقة المقابلة له برفق.',
            '4. قِس مقاومة الحساس أو بدّله وامسح الكود؛ ستختفي اللمبة بعد السير بضعة أمتار.'
        ],
        stpEn: [
            '1. Check ABS pump/module fuses in the engine bay fuse box.',
            '2. Inspect the wheel speed sensor cable inside the wheel arch for breaks.',
            '3. Unbolt the ABS sensor and clean metallic debris from the sensor tip and tone ring.',
            '4. Replace faulty wheel speed sensor, clear code, and roll vehicle above 15 km/h.'
        ]
    },
    cabin_srs: {
        locAr: 'داخل المقصورة — تحت المقاعد، المقود، ووحدة تحكم الجسم BCM/BSI',
        locEn: 'Vehicle Cabin — Under-Seat SRS Plugs, Steering Clock Spring & BCM/BSI',
        symAr: ['إضاءة لمبة الإيرباج SRS أو تعطل إحدى وظائف المقصورة/التكييف', 'رسالة تحذير في شاشة المعلومات'],
        symEn: ['SRS Airbag light ON or cabin/HVAC accessory malfunction', 'Dashboard service message'],
        cauAr: ['ارتخاء الفيش الصفراء تحت مقعد السائق أو الراكب عند تحريك المقعد', 'قطع في الشريط الحلزوني خلف المقود (Clock Spring)', 'احتراق فيوز في علبة فيوزات المقصورة الداخلية (BSI/BCM)'],
        cauEn: ['Loose yellow SRS plug under front seats after moving seat', 'Broken steering wheel clock spring cable', 'Blown interior cabin BCM/BSI fuse'],
        stpAr: [
            '1. تحذير أمان: افصل إصبع البطارية السالب وانتظر 5 دقائق قبل لمس أي فيشة إيرباج صفراء!',
            '2. افحص وثبّت الفيش الصفراء أسفل مقعد السائق والراكب، ونظّفها ببخاخ تلامس إلكتروني.',
            '3. لأعطال المقصورة/التكييف (B1xxx): افحص علبة الفيوزات الداخلية تحت المقود.',
            '4. أعد توصيل البطارية وامسح الكود؛ إذا كان الكود B0001 فافحص شريط المقود Clock Spring.'
        ],
        stpEn: [
            '1. SAFETY: Disconnect 12V negative battery terminal and wait 5 minutes before touching yellow SRS connectors!',
            '2. Reseat and secure yellow airbag/pretensioner connectors beneath front seats.',
            '3. For B1xxx body/HVAC codes, check interior BCM/BSI fuses.',
            '4. Reconnect battery and clear DTC; inspect steering clock spring if driver stage code returns.'
        ]
    },
    ecu_can: {
        locAr: 'علبة الكمبيوتر والفيوزات — كمبيوتر السيارة ECU وشبكة CAN Bus',
        locEn: 'Engine Bay Electronics Box — ECU / PCM, Main Relays & CAN Bus Network',
        symAr: ['فقدان الاتصال بإحدى الوحدات أو إضاءة عدة لمبات تحذير معاً', 'عدم دوران المحرك أو توقف المؤشرات'],
        symEn: ['Multiple warning lights or module offline', 'Intermittent no-start or gauge dropout'],
        cauAr: ['ضعف جهد البطارية أو احتراق فيوز/كتاوت تغذية الوحدة المفقودة', 'أكسدة أو دخول رطوبة لفيشة الكمبيوتر أو علبة الفيوزات', 'قطع أو التماس في سلكي شبكة CAN High / CAN Low'],
        cauEn: ['Low battery voltage or blown power fuse/relay for target module', 'Water intrusion or pin corrosion at module harness plug', 'Open/short on CAN-High & CAN-Low bus wires'],
        stpAr: [
            '1. قِس جهد البطارية أولاً (أكواد U0xxx تظهر بكثرة بمجرد هبوط البطارية تحت 11.5V).',
            '2. افحص الفيوز والكتاوت المسؤول عن تغذية الوحدة المذكورة في الكود (ECM / ABS / TCM).',
            '3. افحص فيشة الوحدة للتأكد من إحكام قفلها وخلو الدبابيس من الماء والأكسدة.',
            '4. قِس مقاومة شبكة CAN عبر منفذ OBD2 (بين سن 6 وسن 14 والبطارية مفصولة: يجب أن تساوي 60 أوم).'
        ],
        stpEn: [
            '1. Verify 12V battery health first (low voltage frequently triggers false U-codes).',
            '2. Check power fuses and main relay feeding the offline control module.',
            '3. Inspect module main connector for water ingress, bent pins, or loose latch.',
            '4. Measure CAN bus termination resistance across OBD pins 6 & 14 (battery off: ~60 Ohms).'
        ]
    },
    engine_bottom: {
        locAr: 'أسفل المحرك — قرب بكرة الكرنك أو الحذاف (حساس الكرنك / حساس الطرق)',
        locEn: 'Lower Engine Block — Near Crank Pulley / Bellhousing (CKP & Knock Sensor)',
        symAr: ['تأخر التشغيل أو انطفاء المحرك فجأة عند السخونة', 'ضعف العزم وتأخير توقيت الشرارة'],
        symEn: ['Cranks but no-start, or stalls suddenly when warm', 'Retarded timing and sluggish power'],
        cauAr: ['تلف حساس عمود الكرنك CKP بفعل الحرارة والزيت', 'تلوث رأس الحساس المغناطيسي بالرايش المعدني', 'تلف ضفيرة حساس الطرق أو حساس الكرنك قرب القزوز'],
        cauEn: ['Heat-degraded Crankshaft Position (CKP) sensor coil', 'Metal shavings on magnetic sensor tip', 'Oil/heat damaged sensor wiring harness'],
        stpAr: [
            '1. افحص فيشة وسلك حساس الكرنك/الطرق أسفل المحرك من أي تلامس مع الزيت أو الحرارة.',
            '2. راقب عداد RPM في البيانات الحية أثناء دقة السلف (إذا بقي 0 فحساس الكرنك لا يرسل إشارة).',
            '3. فك الحساس وامسح رأسه المغناطيسي وتأكد من سلامة الجلدة.',
            '4. استبدل حساس الكرنك بقطعة أصلية (OEM) لضمان دقة نبضات التوقيت.'
        ],
        stpEn: [
            '1. Inspect lower block sensor connector and harness for oil/heat deterioration.',
            '2. Watch Live RPM while cranking (0 RPM during crank confirms missing CKP signal).',
            '3. Remove sensor and clean metallic debris from magnetic tip.',
            '4. Replace with an OEM-spec sensor and clear fault codes.'
        ]
    }
};

ZONE_PROFILES.engine_top = ZONE_PROFILES.air_intake;

const CloudSync = {
    API_ENDPOINT: '',
    API_KEY: '',
    dtcMap: {},
    dbLoaded: false,
    loadingPromise: null,

    loadLocalJsonDB: async function () {
        if (this.dbLoaded) return this.dtcMap;
        if (this.loadingPromise) return this.loadingPromise;

        this.loadingPromise = (async () => {
            try {
                const resp = await fetch('data/dtc_database.json');
                if (resp.ok) {
                    const json = await resp.json();
                    if (json.codes && typeof json.codes === 'object') {
                        for (const [code, entry] of Object.entries(json.codes)) {
                            this.dtcMap[code.toUpperCase()] = entry;
                        }
                    }
                    this.dbLoaded = true;
                    this.restorePersistedLiveDtcs();
                    console.log(`📚 Loaded ${Object.keys(this.dtcMap).length} bilingual DTC entries`);
                }
            } catch (e) {
                console.warn('Could not load dtc_database.json:', e);
                this.restorePersistedLiveDtcs();
            }
            return this.dtcMap;
        })();

        return this.loadingPromise;
    },

    mergeLiveDtcs: function (dtcsArray = []) {
        if (!Array.isArray(dtcsArray)) return 0;
        let added = 0;
        for (const item of dtcsArray) {
            const code = String(item?.code || '').toUpperCase().trim();
            if (!code) continue;
            if (!this.dtcMap[code]) added++;
            this.dtcMap[code] = {
                ar: item.ar || `كود محدث ${code}`,
                en: item.en || `Updated Fault ${code}`,
                sev: item.sev || item.severity || 'medium',
                zone: item.zone || 'ecu_can',
                pAr: item.pAr || item.part_ar || 'وحدة الفحص',
                pEn: item.pEn || item.part_en || 'Diagnostic Component',
                pr: item.pr || item.price || '$60 - $280',
                isLiveSynced: true
            };
        }
        return added;
    },

    restorePersistedLiveDtcs: function () {
        try {
            if (typeof localStorage === 'undefined') return;
            const raw = localStorage.getItem('wahid_live_updates_bundle_v5');
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed?.dtcs)) {
                this.mergeLiveDtcs(parsed.dtcs);
            }
        } catch (_) {}
    },

    getTotalLoadedCount: function () {
        return Object.keys(this.dtcMap).length;
    },

    getZoneProfile: function (zoneKey) {
        return ZONE_PROFILES[zoneKey] || ZONE_PROFILES.air_intake;
    },

    synthesizeSaeJ2012: function (upper) {
        if (!/^[PCBU][0-9A-F]{4}$/.test(upper)) return null;
        const sys = upper[0];
        const stdType = upper[1];
        const sub = upper[2];
        const isOem = stdType === '1';

        const pSub = {
            '0': ['قياس الوقود والهواء والانبعاثات', 'Fuel, Air & Emission Control', 'air_intake', 'حساس السحب والوقود', 'Air/Fuel Sensor'],
            '1': ['قياس الهواء والحرارة والخانق', 'Fuel & Air Metering (MAF/MAP/ECT/TPS)', 'air_intake', 'حساس الهواء / الحرارة', 'MAF / MAP / ECT Sensor'],
            '2': ['دائرة البخاخات وضغط الوقود والتيربو', 'Injector / Fuel Rail & Turbo Boost', 'fuel_rail', 'بخاخ الوقود / صمام التيربو', 'Fuel Injector / Boost Solenoid'],
            '3': ['منظومة الإشعال وحساس التوقيت', 'Ignition System / Misfire / CKP & CMP', 'ignition', 'الكويلات والبواجي وحساس التوقيت', 'Ignition Coil / Spark Plug'],
            '4': ['منظومة البيئة (EGR / EVAP / دبة التلوث)', 'Auxiliary Emissions (EGR / Catalyst / EVAP)', 'exhaust_cat', 'صمام EGR / دبة البيئة', 'EGR Valve / Catalyst'],
            '5': ['سرعة المركبة، التباطؤ، وجهد الشحن', 'Speed, Idle Control & System Voltage', 'battery_alt', 'دائرة التباطؤ والشحن', 'Idle / Charging Circuit'],
            '6': ['كمبيوتر المحرك ECU ودوائر التغذية', 'ECM / PCM Internal & Relay Circuit', 'ecu_can', 'كمبيوتر المحرك والمرحلات', 'Engine Control Module & Relays'],
            '7': ['ناقل الحركة (القير TCM)', 'Transmission Control & Solenoids', 'transmission', 'صمامات وحساسات القير', 'Transmission Solenoid / Sensor'],
            '8': ['ضغط زيت ناقل الحركة والقابض', 'Transmission Pressure & Clutch', 'transmission', 'حساس ضغط القير', 'Transmission Pressure Switch']
        };

        const otherSys = {
            C: ['نظام الشاسيه والفرامل ABS/ESP', 'Chassis ABS / ESP / Steering', 'wheels_abs', 'حساس سرعة العجلة / ABS', 'ABS Wheel Speed Sensor'],
            B: ['وحدة المقصورة والوسائد الهوائية SRS', 'Body Control / SRS Airbag & HVAC', 'cabin_srs', 'وحدة المقصورة / حساس SRS', 'Body Control / SRS Connector'],
            U: ['شبكة الاتصالات الإلكترونية CAN/LIN', 'CAN / LIN Network Communication', 'ecu_can', 'شبكة CAN وفيوزات الوحدات', 'CAN Bus & Module Fuse']
        };

        const picked = sys === 'P' ? (pSub[sub] || pSub['0']) : otherSys[sys];
        return {
            ar: `${isOem ? 'كود خاص بالشركة' : 'كود قياسي'} - ${picked[0]} (${upper})`,
            en: `${isOem ? 'Manufacturer Specific' : 'SAE Standard'} - ${picked[1]} (${upper})`,
            sev: (sys === 'C' || sys === 'U' || sub === '3' || sub === '2') ? 'critical' : 'medium',
            zone: picked[2],
            pAr: picked[3],
            pEn: picked[4],
            pr: '$25 - $160'
        };
    },

    getDTCInfo: function (code) {
        const upper = String(code || '').toUpperCase().trim();
        if (!upper) return null;

        const d = this.dtcMap[upper] || this.synthesizeSaeJ2012(upper);
        if (!d) return null;

        const zoneKey = d.zone || 'air_intake';
        const zp = this.getZoneProfile(zoneKey);
        const sevRaw = d.sev || d.severity || 'medium';
        const sevNorm = (sevRaw === 'critical' || sevRaw === 'high')
            ? 'critical'
            : (sevRaw === 'low' ? 'low' : 'medium');

        const symAr = d.symAr || d.symptoms_ar || zp.symAr;
        const symEn = d.symEn || d.symptoms_en || zp.symEn;
        const cauAr = d.cauAr || d.causes_ar || zp.cauAr;
        const cauEn = d.cauEn || d.causes_en || zp.cauEn;
        const stpAr = d.stpAr || d.steps_ar || zp.stpAr;
        const stpEn = d.stpEn || d.steps_en || zp.stpEn;

        return {
            code: upper,
            ar: d.ar,
            en: d.en,
            description_ar: `${upper} - ${d.ar}`,
            description_en: `${upper} - ${d.en}`,
            severity: sevNorm,
            zone: zoneKey,
            location_ar: zp.locAr,
            location_en: zp.locEn,
            part_ar: d.pAr || d.part_ar || 'قطعة الفحص',
            part_en: d.pEn || d.part_en || 'Diagnostic Component',
            part: d.pAr || d.part_ar || '',
            price: d.pr || d.price || '$30 - $150',
            symptoms_ar: symAr,
            symptoms_en: symEn,
            causes_list_ar: cauAr,
            causes_list_en: cauEn,
            causes_ar: cauAr.join('، '),
            causes_en: cauEn.join(', '),
            steps_ar: stpAr,
            steps_en: stpEn,
            fix_ar: stpAr.join(' '),
            fix_en: stpEn.join(' ')
        };
    },

    searchDTCs: async function (query, limit = 30) {
        await this.loadLocalJsonDB();
        const q = String(query || '').trim().toUpperCase();
        if (!q) {
            const featured = ['P0300', 'P0171', 'P0234', 'P0420', 'P0087', 'P0101', 'P2002', 'P0562', 'C0035', 'B0001', 'U0100', 'U0121'];
            return featured.map(c => this.getDTCInfo(c)).filter(Boolean);
        }

        const results = [];
        if (this.dtcMap[q]) results.push(this.getDTCInfo(q));

        const qLow = q.toLowerCase();
        for (const [code, entry] of Object.entries(this.dtcMap)) {
            if (results.length >= limit) break;
            if (code === q) continue;
            if (code.includes(q) ||
                (entry.ar && entry.ar.toLowerCase().includes(qLow)) ||
                (entry.en && entry.en.toLowerCase().includes(qLow)) ||
                (entry.pAr && entry.pAr.toLowerCase().includes(qLow)) ||
                (entry.pEn && entry.pEn.toLowerCase().includes(qLow))) {
                results.push(this.getDTCInfo(code));
            }
        }

        if (results.length === 0 && /^[PCBU][0-9A-F]{4}$/.test(q)) {
            const synth = this.getDTCInfo(q);
            if (synth) results.push(synth);
        }
        return results;
    },

    lookupDTC: async function (code) {
        await this.loadLocalJsonDB();
        const upper = String(code || '').toUpperCase().trim();
        const local = this.getDTCInfo(upper);
        if (local) return { found: true, ...local };
        return { found: false };
    },

    backupReport: async function (reportData) {
        try {
            const reports = JSON.parse(localStorage.getItem('wahid_reports') || '[]');
            const record = {
                id: 'RPT-' + Date.now(),
                data: reportData,
                timestamp: new Date().toISOString()
            };
            reports.unshift(record);
            if (reports.length > 30) reports.length = 30;
            localStorage.setItem('wahid_reports', JSON.stringify(reports));
            return { success: true, id: record.id };
        } catch (e) {
            return { success: false, error: e.message };
        }
    },

    getSavedReports: function () {
        try {
            return JSON.parse(localStorage.getItem('wahid_reports') || '[]');
        } catch (_) {
            return [];
        }
    }
};

if (typeof window !== 'undefined') {
    window.CloudSync = CloudSync;
    window.ZONE_PROFILES = ZONE_PROFILES;
    document.addEventListener('DOMContentLoaded', () => {
        CloudSync.loadLocalJsonDB();
    });
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = CloudSync;
}
