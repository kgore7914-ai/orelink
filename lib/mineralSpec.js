// What the "Trade minerals" form asks for, per mineral: units, grade, price label,
// licences and a short legal note. Approved design: units, grade, price and
// documents follow the mineral chosen (no "price per gram" for diamonds).
// 'I do not have one yet' must stay spelled exactly like LICT[7] in lib/market.js.

const NONE = 'I do not have one yet'
const TITLE = ['Registered mining claim', 'Special grant', 'Mining lease']
const MMCZ = 'MMCZ registration'
const EXPORT = 'Ministry of Mines export authority'
const MMCZ_NOTE = 'Minerals other than gold and silver must be exported through the Minerals Marketing Corporation of Zimbabwe (MMCZ).'
const RAW_NOTE = 'Raw ore and concentrate cannot be exported without Ministry of Mines approval. Sell to a licensed local processor or check with MMCZ.'

const base = (tonPct, sym, ex, price) => ({
  units: ['tonnes'],
  grade: { label: sym + ' grade (%)', ph: 'e.g. ' + ex },
  price: { label: 'Price per tonne (USD)', ph: 'e.g. ' + price },
  assay: 'Assay report available',
  sell: ['Select', ...TITLE, MMCZ, 'Other', NONE],
  buy: ['Select', MMCZ, 'Other', NONE],
  note: MMCZ_NOTE,
})

export const SPEC = {
  Gold: {
    forms: [['bullion', 'Gold (smelted or sponge)'], ['ore', 'Gold ore']],
    units: { bullion: ['g', 'kg'], ore: ['tonnes'] },
    grade: { bullion: { label: 'Purity (%)', ph: 'e.g. 90% and above' }, ore: { label: 'Grade (g/t)', ph: 'e.g. 12 g/t' } },
    price: { bullion: { label: 'Price per gram (USD)', ph: 'e.g. 108' }, ore: { label: 'Price per tonne (USD)', ph: 'e.g. 450' } },
    assay: 'Assay report available',
    sell: ['Select', ...TITLE, 'Gold buyer or dealer licence (RBZ)', 'Gold Trade Act permit', 'Other', NONE],
    buy: ['Select', 'Gold buyer or dealer licence (RBZ)', 'Gold Trade Act permit', 'Other', NONE],
    note: 'Gold must be sold to Fidelity Gold Refinery or a licensed gold buyer. Only licence holders may buy, sell or hold gold.',
    needsLicence: true,
  },
  Diamonds: {
    units: ['ct'],
    grade: { label: 'Carat size, colour and clarity', ph: 'e.g. 1.2 ct, G colour, VS1' },
    price: { label: 'Price per carat (USD)', ph: 'e.g. 450' },
    assay: 'Valuation certificate available',
    sell: ['Select', ...TITLE, 'Precious Stones Trade licence', MMCZ, 'Kimberley Process certificate', 'Other', NONE],
    buy: ['Select', 'Precious Stones Trade licence', MMCZ, 'Other', NONE],
    note: 'Diamonds are sold through MMCZ and need a Kimberley Process certificate to leave the country. Only licensed dealers may buy or sell them.',
    needsLicence: true,
  },
  Lithium: { ...base(1, 'Li₂O', '6% spodumene', '1,060'), sell: ['Select', ...TITLE, MMCZ, EXPORT, 'Other', NONE], note: RAW_NOTE },
  Chrome: { ...base(1, 'Cr₂O₃', '42%', '362'), note: RAW_NOTE },
  Nickel: base(1, 'Ni', '1.5%', '15,800'),
  Copper: base(1, 'Cu', '2.5%', '9,500'),
  Coal: { ...base(1, 'Coal', '', '90'), grade: { label: 'Calorific value and ash', ph: 'e.g. 6,000 kcal/kg, 12% ash' } },
  Tantalite: {
    ...base(1, 'Ta₂O₅', '30%', '120'),
    units: ['kg', 'tonnes'],
    price: { label: 'Price per kg (USD)', ph: 'e.g. 120' },
  },
  Other: {
    units: ['g', 'kg', 'tonnes', 'ct'],
    grade: { label: 'Grade or quality', ph: 'e.g. 85% purity, 12 g/t' },
    price: { label: 'Price per unit (USD)', ph: 'e.g. 130' },
    assay: 'Assay report available',
    sell: ['Select', ...TITLE, 'Gold buyer or dealer licence (RBZ)', 'Precious Stones Trade licence', MMCZ, EXPORT, 'Other', NONE],
    buy: ['Select', 'Gold buyer or dealer licence (RBZ)', 'Precious Stones Trade licence', MMCZ, 'Other', NONE],
    note: MMCZ_NOTE,
  },
}

const UNIT_WORD = { g: 'gram', kg: 'kg', tonnes: 'tonne', ct: 'carat' }

// Everything the form needs for one mineral, form ('bullion' | 'ore') and side ('supply' | 'demand').
export function specFor(mineral, form, side) {
  const s = SPEC[mineral] || SPEC.Other
  const f = s.forms ? (form || s.forms[0][0]) : null
  const pick = (x) => (f && x && x[f] ? x[f] : x)
  const units = pick(s.units)
  return {
    forms: s.forms || null,
    form: f,
    units,
    grade: pick(s.grade),
    price: pick(s.price),
    assay: s.assay,
    lic: side === 'demand' ? s.buy : s.sell,
    note: s.note,
    needsLicence: !!s.needsLicence,
    perWord: (u) => (units.length > 1 ? 'Price per ' + (UNIT_WORD[u] || 'unit') + ' (USD)' : null),
  }
}
