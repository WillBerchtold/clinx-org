/**
 * The pages that read Ohio's workbooks together, beside the page of all filers. Their addresses and names are
 * kept here on their own, so a menu can name them without reading the workbooks.
 */
export const ACCOUNTING_PATH = '/scorecard/oh/accounting/';
export const HEALTH_CENTERS_PATH = '/scorecard/oh/health-centers/';
export const MONEY_PATH = '/scorecard/oh/money/';
export const OHIO_PAGES = [
  { href: MONEY_PATH, label: 'Where does the money come in?', say: "Own pharmacies, contract pharmacies and clinic drugs: what each left after drug costs, and what went to pharmacies and administrators." },
  { href: ACCOUNTING_PATH, label: 'Where did the money go?', say: "What each filer gave as an accounting of its 340B money: a line of figures, amounts in sentences, or words only." },
  { href: HEALTH_CENTERS_PATH, label: '340B beside the federal grant', say: "What 340B left Ohio's health centers after drug costs, next to the federal grants each one reported." },
] as const;
