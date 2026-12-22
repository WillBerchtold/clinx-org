/**
 * The pages that read Ohio's workbooks together, beside the page of all filers. Their addresses and names are
 * kept here on their own, so a menu can name them without reading the workbooks.
 */
export const ACCOUNTING_PATH = '/scorecard/oh/accounting/';
export const HEALTH_CENTERS_PATH = '/scorecard/oh/health-centers/';
export const OHIO_PAGES = [
  { href: ACCOUNTING_PATH, label: 'Where did the money go?', say: "What each filer gave as an accounting of its 340B money: figures, amounts in sentences, or words." },
] as const;
