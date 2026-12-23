// The states and territories by name, so that "Rhode Island" is read as "RI" wherever a clinic question takes a state.
//
// This file uses nothing that only one kind of computer has.

/** Every state, the District of Columbia, and the territories and freely associated states with health centers. */
const NAMES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia',
  FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine',
  MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  AS: 'American Samoa', FM: 'Federated States of Micronesia', GU: 'Guam', MH: 'Marshall Islands', MP: 'Northern Mariana Islands', PR: 'Puerto Rico', PW: 'Palau', VI: 'U.S. Virgin Islands',
};
const ALSO = { 'washington dc': 'DC', 'virgin islands': 'VI', 'us virgin islands': 'VI', micronesia: 'FM', 'commonwealth of the northern mariana islands': 'MP', 'republic of the marshall islands': 'MH', 'republic of palau': 'PW' };

const bare = (words) => words.toLowerCase().replace(/\./g, '').replace(/[^a-z]+/g, ' ').trim();
const CODES = new Map([...Object.keys(NAMES).map((code) => [code.toLowerCase(), code]), ...Object.entries(NAMES).map(([code, name]) => [bare(name), code]), ...Object.entries(ALSO)]);

/** The two letters of a place typed as "RI", "ri", "R.I." or "Rhode Island", or nothing when it is none of these. */
export const placeCode = (words) => CODES.get(bare(String(words)));
/** "RI" as "Rhode Island". */
export const placeName = (code) => NAMES[code] ?? code;
