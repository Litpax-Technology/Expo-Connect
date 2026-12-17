/* Backup Calculator settings. API_URL comes from the root ../config.js (same GAS as Expo CRM). */
const CALC = {
  DOD: 0.90,            // usable depth of discharge (lithium)
  EFFICIENCY: 0.85,     // inverter efficiency
  HEAVY_LOAD_W: 1000,   // above this, show the "talk to an expert" note
  MAX_HOURS: 24,        // show "24+ hrs" above this
  WA_NUMBER: '',        // fallback only — WhatsApp number normally comes from Expo CRM Settings → COMPANY_WHATSAPP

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
