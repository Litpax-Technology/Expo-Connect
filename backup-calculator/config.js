/* Backup Calculator settings. API_URL comes from the root ../config.js (same GAS as Expo CRM). */
const CALC = {
  // Capacity rule (as per the sales team's notes): needed Wh = load × backup hours.
  // For a safety margin set USABLE to e.g. 0.8 → needed Wh = load × hours ÷ 0.8.
  USABLE: 1,
  MAX_HOURS: 48,        // show "48+ hrs" above this
  WA_NUMBER: '',        // fallback only — WhatsApp number normally comes from Expo CRM Settings → COMPANY_WHATSAPP

  // ---- How much backup the customer needs ----
  BACKUP_CHIPS: [2, 4, 6, 8, 10, 12],   // hours shown as quick buttons (+ a Custom button)
  MAX_CUSTOM_HOURS: 48,

  // ---- Inverter suggestion ----
  // ---- Inverter + battery voltage by load (live list = Expo CRM sheet → CalcRules tab) ----
  // Used only if the CalcRules tab is empty / not reachable. A load above the last band → "talk to our expert".
  RULES: [
    { minW: 0,    maxW: 900,  inverter: '1100 VA Inverter', va: 1100,  volts: [12.8] },
    { minW: 900,  maxW: 2000, inverter: '2400 VA Inverter', va: 2400,  volts: [25.6] },
    { minW: 2000, maxW: 4500, inverter: '5 kVA Inverter',   va: 5000,  volts: [51.2] },
    { minW: 4500, maxW: 9000, inverter: '10 kVA Inverter',  va: 10000, volts: [51.2, 96, 120] }
  ],
  VOLT_TOLERANCE: 0.08,   // 12V and 12.8V count as the same group (8% either way)
  // The generic size above is used only for batteries that have no row there.

  // ---- Marketing copy shown with the results (edit freely) ----
  PERKS_TITLE: 'Why Litpax Lithium?',
  PERKS: [
    { icon: 'zap',          title: 'Charges much faster', text: 'Ready again before the next power cut' },
    { icon: 'droplets',     title: 'Zero maintenance',    text: 'No water top-ups, no acid, no fumes' },
    { icon: 'shield-check', title: 'Smart BMS protection',text: 'Guards against overcharge & short circuit' },
    { icon: 'feather',      title: 'Light & compact',     text: 'Far less space than a tubular battery' },
    { icon: 'trending-up',  title: 'Lasts years longer',  text: 'Save on frequent replacements' },
    { icon: 'factory',      title: 'Made in India',       text: 'Built in our own Haryana plant' }
  ],
  // Line under each suggested battery. {extra} = extra backup over what the customer asked for.
  BEST_LINE: 'Just right for your need — no paying for extra capacity',
  MORE_LINE: '{extra} extra backup for longer power cuts',
  CTA_LINE: 'Get today\'s best price on WhatsApp — straight from the manufacturer',
  OFFER_TEXT: '',       // e.g. 'Expo special: free installation for visitors who book today'. Empty = no offer banner.

  // Appliance list — watts are typical values, change freely. icon = icon name from ICONS in app.js
  GROUPS: ['Lights & Fans', 'TV & Work', 'Kitchen & Home', 'Heavy Load'],
  APPLIANCES: [
    { name: 'LED Bulb',              w: 9,    icon: 'lightbulb',       group: 'Lights & Fans' },
    { name: 'LED Tube Light',        w: 20,   icon: 'lamp-ceiling',    group: 'Lights & Fans' },
    { name: 'Ceiling Fan',           w: 75,   icon: 'fan',             group: 'Lights & Fans' },
    { name: 'BLDC Fan',              w: 30,   icon: 'fan',             group: 'Lights & Fans' },
    { name: 'Table / Pedestal Fan',  w: 55,   icon: 'fan',             group: 'Lights & Fans' },
    { name: 'Exhaust Fan',           w: 40,   icon: 'air-vent',        group: 'Lights & Fans' },
    { name: 'Air Cooler',            w: 200,  icon: 'wind',            group: 'Lights & Fans' },
    { name: 'LED TV 32"',            w: 60,   icon: 'tv',              group: 'TV & Work' },
    { name: 'LED TV 43"+',           w: 100,  icon: 'tv',              group: 'TV & Work' },
    { name: 'Set-top Box',           w: 15,   icon: 'radio-receiver',  group: 'TV & Work' },
    { name: 'WiFi Router',           w: 10,   icon: 'router',          group: 'TV & Work' },
    { name: 'Mobile Charger',        w: 10,   icon: 'smartphone',      group: 'TV & Work' },
    { name: 'Laptop',                w: 65,   icon: 'laptop',          group: 'TV & Work' },
    { name: 'Desktop PC',            w: 200,  icon: 'monitor',         group: 'TV & Work' },
    { name: 'CCTV (4 cam + DVR)',    w: 40,   icon: 'cctv',            group: 'TV & Work' },
    { name: 'Fridge (Single Door)',  w: 150,  icon: 'refrigerator',    group: 'Kitchen & Home' },
    { name: 'Fridge (Double Door)',  w: 250,  icon: 'refrigerator',    group: 'Kitchen & Home' },
    { name: 'Mixer Grinder',         w: 500,  icon: 'blender',         group: 'Kitchen & Home' },
    { name: 'Washing Machine',       w: 500,  icon: 'washing-machine', group: 'Kitchen & Home' },
    { name: 'Water Pump 0.5 HP',     w: 375,  icon: 'droplets',        group: 'Heavy Load' },
    { name: 'Water Pump 1 HP',       w: 750,  icon: 'droplets',        group: 'Heavy Load' },
    { name: 'Iron',                  w: 1000, icon: 'shirt',           group: 'Heavy Load' },
    { name: 'Microwave',             w: 1200, icon: 'microwave',       group: 'Heavy Load' },
    { name: 'AC 1.5 Ton (Inverter)', w: 1500, icon: 'snowflake',       group: 'Heavy Load' }
  ]
};
