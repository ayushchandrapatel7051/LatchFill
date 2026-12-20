// Limit reverse lookups to ISO 3166-1 alpha-2. Intl also recognises obsolete
// aliases and regions such as the EU. Never infer a code from a name prefix.
const codes = new Set((
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT ' +
  'JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ ' +
  'NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
  'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' '));

const regions = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
const names = new Map<string, string>();
for (const code of codes) {
  const name = regions.of(code)?.toLowerCase();
  if (name) names.set(name, code);
}

export function countryCode(value: string) {
  const text = value.trim();
  return codes.has(text.toUpperCase()) ? text.toUpperCase() : names.get(text.toLowerCase());
}

// Spelling-insensitive comparison for option lists: accents, "&", "St.",
// periods, a leading "The" and punctuation do not change the place.
export function placeKey(text: string) {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[’']/g, "'").replace(/&/g, ' and ').replace(/\./g, '').replace(/[-–—,]/g, ' ')
    .replace(/\s+/g, ' ').trim().replace(/^the /, '').replace(/\bst\b/g, 'saint');
}

// Common names that differ from the English CLDR name. Only full, unambiguous names.
const countryAliases: [string, string][] = [
  ['united states of america', 'US'], ['usa', 'US'], ['us', 'US'],
  ['uk', 'GB'], ['great britain', 'GB'], ['britain', 'GB'], ['united kingdom of great britain and northern ireland', 'GB'],
  ['uae', 'AE'], ['russian federation', 'RU'], ['republic of korea', 'KR'], ['korea republic of', 'KR'], ['korea south', 'KR'],
  ["democratic people's republic of korea", 'KP'], ["korea democratic people's republic of", 'KP'], ['viet nam', 'VN'],
  ['czech republic', 'CZ'], ['turkey', 'TR'], ['ivory coast', 'CI'], ['iran islamic republic of', 'IR'],
  ['macedonia', 'MK'], ['republic of north macedonia', 'MK'], ['swaziland', 'SZ'], ['burma', 'MM'], ['cabo verde', 'CV'],
  ['east timor', 'TL'], ['macau', 'MO'], ['palestine', 'PS'], ['state of palestine', 'PS'], ['holy see', 'VA'],
  ['tanzania united republic of', 'TZ'], ['united republic of tanzania', 'TZ'], ['syrian arab republic', 'SY'],
  ["lao people's democratic republic", 'LA'], ['moldova republic of', 'MD'], ['republic of moldova', 'MD'],
  ['democratic republic of the congo', 'CD'], ['congo democratic republic of the', 'CD'], ['dr congo', 'CD'],
  ['republic of the congo', 'CG'], ['saint vincent and the grenadines', 'VC'], ['brunei darussalam', 'BN'],
  ['micronesia federated states of', 'FM'], ['bolivia plurinational state of', 'BO'], ['venezuela bolivarian republic of', 'VE'],
  ['virgin islands us', 'VI'], ['virgin islands british', 'VG'],
];
const countryKeys = new Map<string, string>(countryAliases);
for (const code of codes) {
  const name = regions.of(code);
  if (!name) continue;
  countryKeys.set(placeKey(name), code);
  // "Myanmar (Burma)" is also "Myanmar"; "Hong Kong SAR China" is also "Hong Kong".
  const short = name.replace(/ \(.*\)$/, '').replace(/ SAR China$/, '');
  if (short !== name) countryKeys.set(placeKey(short), code);
}

// "Name (CODE)", "Name - CODE" or "CODE - Name". Both halves must name the same place.
function pair(text: string) {
  const found = /^(.+?) ?\(([A-Za-z]{2,3})\)$/.exec(text) ?? /^(.+?) [-–—] ([A-Za-z]{2,3})$/.exec(text) ??
    /^([A-Za-z]{2,3}) [-–—] (.+)$/.exec(text);
  return found ? [found[1]!, found[2]!] as const : undefined;
}

function countryName(text: string) {
  if (/^[A-Za-z]{2}$/.test(text) && codes.has(text.toUpperCase())) return text.toUpperCase();
  return countryKeys.get(placeKey(text));
}

/** The ISO code for a country name, common alias or alpha-2 code. */
export function countryOf(text: string) {
  const trimmed = text.trim();
  const whole = countryName(trimmed);
  if (whole) return whole;
  const halves = pair(trimmed);
  const [a, b] = halves ? [countryName(halves[0]), countryName(halves[1])] : [];
  return a && a === b ? a : undefined;
}

const states: Record<string, Record<string, string>> = {
  US: {
    AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
    DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
    IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
    MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
    NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
    NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
    RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
    VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
    PR: 'Puerto Rico',
  },
  CA: {
    AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick', NL: 'Newfoundland and Labrador',
    NS: 'Nova Scotia', NT: 'Northwest Territories', NU: 'Nunavut', ON: 'Ontario', PE: 'Prince Edward Island',
    QC: 'Quebec', SK: 'Saskatchewan', YT: 'Yukon',
  },
  AU: {
    ACT: 'Australian Capital Territory', NSW: 'New South Wales', NT: 'Northern Territory', QLD: 'Queensland',
    SA: 'South Australia', TAS: 'Tasmania', VIC: 'Victoria', WA: 'Western Australia',
  },
};

/** The state code for a name or code, only within the saved country's own list. */
function stateOf(text: string, country: string | undefined) {
  const table = country && states[country];
  if (!table) return;
  const upper = text.trim().toUpperCase();
  if (table[upper]) return upper;
  const key = placeKey(text);
  return Object.keys(table).find(code => placeKey(table[code]!) === key);
}

/** Whether an option such as "Illinois", "IL", "Illinois (IL)" or "IL - Illinois" is the saved state. */
export function sameState(option: string, saved: string, savedCountry: string | undefined) {
  if (placeKey(option) === placeKey(saved)) return true;
  const country = savedCountry && countryOf(savedCountry);
  const target = stateOf(saved, country);
  if (!target) return false;
  const halves = pair(option.trim());
  if (halves) return stateOf(halves[0], country) === target && stateOf(halves[1], country) === target;
  return stateOf(option, country) === target;
}

export function sameCountry(option: string, saved: string) {
  const target = countryOf(saved);
  return !!target && countryOf(option) === target;
}
