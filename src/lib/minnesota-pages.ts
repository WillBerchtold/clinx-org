/**
 * The page that reads Minnesota's two reports together, beside the page of each one. Its address and name are
 * kept here on their own, so a menu can name it without reading the reports.
 */
export const TWO_YEARS_PATH = '/scorecard/mn/two-years/';
export const MINNESOTA_PAGES = [
  { href: TWO_YEARS_PATH, label: '2023 beside 2024', say: 'Why the state total doubled, what each year counted, and every hospital or clinic named in either report.' },
] as const;
