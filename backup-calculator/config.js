/* Backup Calculator settings. API_URL comes from the root ../config.js (same GAS as Expo CRM). */
const CALC = {
  DOD: 0.90,            // usable depth of discharge (lithium)
  EFFICIENCY: 0.85,     // inverter efficiency
  HEAVY_LOAD_W: 1000,   // above this, show the "talk to an expert" note
  MAX_HOURS: 24,        // show "24+ hrs" above this
  WA_NUMBER: '',        // fallback only — WhatsApp number normally comes from Expo CRM Settings → COMPANY_WHATSAPP

  // Default appliance list — watts are typical values, change freely
  APPLIANCES: [
    { name: 'LED Bulb',               w: 9,    icon: '💡' },
    { name: 'LED Tube Light',         w: 20,   icon: '💡' },
    { name: 'Ceiling Fan',            w: 75,   icon: '🌀' },
    { name: 'BLDC Fan',               w: 30,   icon: '🌀' },
    { name: 'Table / Pedestal Fan',   w: 55,   icon: '🌀' },
    { name: 'Exhaust Fan',            w: 40,   icon: '🌀' },
    { name: 'Air Cooler',             w: 200,  icon: '❄️' },
    { name: 'LED TV 32"',             w: 60,   icon: '📺' },
    { name: 'LED TV 43" & above',     w: 100,  icon: '📺' },
    { name: 'Set-top Box',            w: 15,   icon: '📡' },
    { name: 'WiFi Router',            w: 10,   icon: '📶' },
    { name: 'Mobile Charger',         w: 10,   icon: '📱' },
    { name: 'Laptop',                 w: 65,   icon: '💻' },
    { name: 'Desktop PC + Monitor',   w: 200,  icon: '🖥️' },
    { name: 'CCTV (4 cam + DVR)',     w: 40,   icon: '📹' },
    { name: 'Fridge (Single Door)',   w: 150,  icon: '🧊' },
    { name: 'Fridge (Double Door)',   w: 250,  icon: '🧊' },
    { name: 'Washing Machine',        w: 500,  icon: '🧺' },
    { name: 'Water Pump 0.5 HP',      w: 375,  icon: '🚰' },
    { name: 'Water Pump 1 HP',        w: 750,  icon: '🚰' },
    { name: 'Mixer Grinder',          w: 500,  icon: '🥤' },
    { name: 'Iron',                   w: 1000, icon: '👔' },
    { name: 'Microwave',              w: 1200, icon: '🍲' },
    { name: 'AC 1.5 Ton (Inverter)',  w: 1500, icon: '❄️' }
  ]
};
