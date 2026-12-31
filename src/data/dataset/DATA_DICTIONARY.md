# Data dictionary

Every file in `data/` is UTF-8 with a header row and `\n` line ends. `340b-state-filings.json` holds the filings tables in one document, with `dataset_version` and `license`, except `drug_lists.csv`, which is a file of its own; `340b-state-laws.json` does the same for the state laws. Columns ending `_as_filed` are copied from the filing without correction.

Seven states are in the dataset (Minnesota with two reports), and each record names the form it was made on (`filings.csv`, column `form`). Rhode Island's form prints schedule letters and line numbers. Vermont's page, Minnesota's tables, Idaho's, Maine's and Indiana's reports and Ohio's workbooks print none, so for those states `schedule` and `line` in `line_items.csv` hold short keys assigned by this dataset (listed under `line_items.csv` below). A column that does not apply to a form is blank for that form's records; a blank is never a zero.

Rhode Island and Vermont records are an entity's own filing. Minnesota's are not: they are the figures the Minnesota Department of Health printed about the covered entities it names, in its report to the legislature, one figure each (the report is titled 2025 and covers 2024 data). For Minnesota, "as filed" in a column name means as printed in the State's report, and a "filing" is one printed row of the report's Appendix Table 6.1, or the statewide record. `filings.csv` column `record_kind` tells the three kinds apart.

Ohio's records are each covered entity's own report, posted by the Department of Health as an Excel workbook. For Ohio, "as filed" means as the workbook stores it, and a "page" is the template sheet (page 1).

Idaho's one record is the State Controller's report of statewide totals; the entities' own filings are confidential and the report names none of them. For Idaho, "as filed" means as printed in that report.

Indiana's one record is the Department of Health's report of statewide totals; the hospitals' own filings are confidential and the report names none of them. For Indiana, "as filed" means as printed in that report.

Maine's one record is the Maine Health Data Organization's first report, on the 27 hospitals that reported; it holds no hospital's own filing. Its drug-table figures are totals across the hospitals that named each drug, and a row's hospital count can be 1. For Maine, "as filed" means as printed in that report. Minnesota has two reports, one for 2023 data (the report dated 25 November 2024, whose tables are Appendix Tables 5 and 6) and one for 2024 data (Appendix Tables 6.1 and 6.2). Each has its own records and its own `reporting_year`.

## filings.csv

One row per filing.

| Column | Meaning |
|---|---|
| `filing_id` | State, reporting year and a short name, for example `ri-2025-east-bay-cap`. Minnesota: `mn-<year>-<key>` (year 2023 or 2024), with a key assigned by this dataset from the printed name, and `mn-<year>-statewide`. Idaho: `id-2025-statewide`. Maine: `me-2024-statewide`. Indiana: `in-2025-statewide` |
| `entity_id` | The filer, constant across years |
| `state` | Two-letter state code |
| `reporting_year` | The year the filing covers. Rhode Island: the calendar year. Vermont: the year of the period the page prints as `FY2025` (see `period_as_filed`). Minnesota: the data year, 2023 or 2024 (the reports are titled 2024 and 2025). Idaho and Indiana: the calendar year the report covers. Maine: 2024, the fiscal year the report covers (`period_as_filed` prints `fiscal year 2024`) |
| `form_revision` | The form and revision, or the document's title, as printed on the pages. Minnesota: `340B Covered Entity Report, 2025`. Idaho: `Idaho 340B Drug Pricing Program, Inaugural Report, Calendar Year 2025`. Minnesota 2023 data: `340B Covered Entity Report: Report to the Minnesota Legislature, November 25, 2024`. Maine: `1st Annual 340B Drug Program Transparency Report, April 2, 2026`. Indiana: `Annual 340B Report pursuant to IC §16-40-6, Nov. 15, 2026` |
| `reporting_basis_as_filed` | Cash or accrual, as printed on the cover page. Blank for Vermont: its page prints none |
| `recertification_date_as_filed` | As printed on the cover page. Blank for Vermont: its page prints none |
| `corporate_address_as_filed` | As printed on the cover page. Blank for Vermont: its page prints none |
| `source_url` | Where the PDF was retrieved from |
| `source_file` | The PDF's file name in `sources/` |
| `retrieved_at` | When it was retrieved (UTC) |
| `pdf_sha256` | SHA-256 of the archived PDF |
| `pdf_bytes` | Size of the PDF |
| `page_count` | Pages in the PDF |
| `scanned` | `true` when the PDF has no text layer |
| `form` | The form the filing was made on: `ri-oag-340b` (Rhode Island's Form RIOAG-340B), `vt-gmcb-340b-financial` (Vermont's 340B Program Financial Reporting Detail) `mn-mdh-340b-report` (Minnesota's report to the legislature: Appendix Tables 6.1 and 6.2 for 2024 data, Appendix Tables 5 and 6 for 2023 data), `id-sco-340b-report` (the Idaho State Controller's statewide report), `me-mhdo-340b-report` (the Maine Health Data Organization's report), `in-idoh-340b-report` (the Indiana Department of Health's statewide report) or `oh-odh-340b-report` (the Ohio Department of Health's covered entity reporting template, an Excel workbook). It decides the rows, units, sums and measures that apply |
| `status_as_filed` | The status the page prints. Vermont: `draft`. Blank for Rhode Island: its form prints none |
| `status_notice_as_filed` | The notice that carries the status, quoted exactly as printed (its line break written as a space). Blank for Rhode Island |
| `period_as_filed` | The period the page prints. Vermont: `FY2025`. Blank for Rhode Island |
| `submission_as_filed` | The line the page prints about its submission. Vermont: `As Submitted to the Green Mountain Care Board in 2026`. Blank for Rhode Island |
| `cover_page_url` | The state web page that lists the document, when the manifest records one (Vermont). Blank for Rhode Island, Minnesota, Idaho and Indiana |
| `record_kind` | `filing`: an entity's own filing (Rhode Island, Vermont, Ohio). `state_report_row`: one printed row of Minnesota's Table 6.1, a figure the State published about one entity. `state_report_totals`: the one record (`mn-2024-statewide`) that holds Minnesota's Table 6.2 and the report's running text around the tables; it is not an entity. Idaho's only record (`id-2025-statewide`) is of this kind: the whole statewide report. So are Maine's (`me-2024-statewide`) and Indiana's (`in-2025-statewide`), and Minnesota's 2023 statewide record (`mn-2023-statewide`) holds Table 6 and the running text around Tables 5 and 6 |
| `other_entity_ids` | Ohio: when a workbook names more than one 340B ID, it is one filing for all of them. `entity_id` is the first ID (the one in the file name) and this column lists the others, separated by `; `. Blank everywhere else |

## entities.csv

One row per filer.

| Column | Meaning |
|---|---|
| `entity_id` | The filer |
| `state` | Two-letter state code |
| `entity_type` | `health_center` or `hospital` (Rhode Island); `hospital` (Vermont). Minnesota: `hospital` when the printed type (`entity_type_as_filed`) contains the word Hospital, `other` for any other printed type, and `state_total` for the statewide record. Idaho, Maine and Indiana: `state_total`. Nothing is read into an abbreviation |
| `name_as_filed` | The covered entity name on the cover page (Vermont: the name printed as the page's heading; Minnesota: the name in the Covered Entity Name column, with a wrapped name joined by single spaces). Blank for `mn-statewide`, `id-statewide` and `me-statewide`: the reports print no name for them |
| `opais_ids_as_filed` | The 340B ID numbers on the cover page. Blank for Vermont and Minnesota: they print none |
| `entity_type_as_filed` | Minnesota: the 340B Covered Entity Type column, as printed (for example `Disproportionate Share Hospital`, `CHD Treatment Center`). Blank for Rhode Island, Vermont and `mn-statewide` |
| `city_as_filed` | Minnesota: the City column, as printed. Blank for Rhode Island, Vermont and `mn-statewide` |
| `hrsa_name` | Ohio only: the name HRSA's public list of covered entities holds for the ID, with the site's subdivision name in brackets when it has one. It is HRSA's name, read on the day in `hrsa_list_date`; Ohio's workbooks print no entity name, so `name_as_filed` is blank for Ohio. Blank when HRSA's list does not hold the ID, and blank for every other state |
| `hrsa_id_spelling` | Ohio only: the ID as HRSA writes it (`CAH361300-00`), where the workbook's file name writes `CAH36130000`. Blank when `hrsa_match` says the ID is not in the list, and for every other state |
| `hrsa_list_date` | Ohio only: the day HRSA's list was saved (`2026-11-11`). Blank for every other state |
| `hrsa_match` | Ohio only: how the ID was found. `exact`; `with or without the 00 ending` (HRSA's spelling ends in `-00` and the file name's does not, or the other way round); `found by the ID typed in the workbook` (the file name's ID is not in the list and the ID typed in the workbook is); `in HRSA's list, outside Ohio` (the list gives the entity an address in another state; one entity); `not in HRSA's list` (neither ID is in the list for any state, and the name is blank; three entities). Blank for every other state |
| `opais_ids_as_filed` (Ohio) | The 340B ID typed in the workbook, as typed. The ID in the file name is in `entity_id` and in `filings.csv` `source_file`; the two differ in 37 workbooks and both are kept. Empty for six workbooks that give the ID only in two parts (`id_prefix` and `id_number` in `line_items.csv`) |

## line_items.csv

One row per printed row of a schedule. This is the dataset.

| Column | Meaning |
|---|---|
| `filing_id` | The filing |
| `schedule` | Rhode Island: `A` to `I`. Vermont: a key assigned by this dataset, because the page prints no schedule letters: `payments`, `acquisition`, `expenses`, `result`, or `page_note` for text the page prints below the figures. Minnesota 2024 data: `table_6_1` (an entity's two figures), `table_6_2` (the totals table), or `page_note` (the report's running text around the tables). Minnesota 2023 data: `table_5` (an entity's four cells), `table_6` (the totals table) or `page_note`. Maine: `summary`, `top3_costly`, `top3_frequent` or `page_note`. Idaho: `key_highlights`, `key_financial_metrics`, `submissions`, `acquisition_cost`, `payments_received`, `contract_pharmacy_payments`, `claims`, `savings_use`, or `page_note`. Indiana: `table_1` to `table_7`, `table_1_5`, `table_7_5`, `statewide` or `page_note` (see below) |
| `line` | Rhode Island: the printed line number. `under_5000` is the form's one row for items each below $5,000. `total` is the printed total row. `12@p9` is a line number the filing prints a second time, with the page. `u1`, `u2` are rows printed without a number. Vermont: a key assigned by this dataset, because the page prints no line numbers (see the table below). Minnesota, Idaho, Maine and Indiana: a key assigned by this dataset (see below). The printed label is in `label_as_filed` |
| `row_kind` | `detail`, `below_threshold` or `total` |
| `label_as_filed` | The row's printed description (Schedules A, C, F, H, I and total rows). Vermont: the label the page prints on every row; for a `page_note` row, the text the page prints. Minnesota: the entity name as printed (`table_6_1` rows) or the Dimension as printed (`table_6_2` rows); for a `page_note` row, the text exactly as printed, a wrapped line joined with a space. Idaho: the row's printed label (a payer type, a savings use, a tile's caption, a bar's label), the same way for a `page_note` row. Indiana: the row's printed label; for a `statewide` row, the words printed beside the figure; for a `page_note` row, the sentence |
| `name_as_filed` | The vendor, pharmacy, category or drug named on the row (Schedules B, D, E, G). In the one Ohio workbook that lists its contract pharmacies one by one, the pharmacy whose block the row is in, on one line |
| `normalized_vendor` | One spelling for the company named (Schedules B, D, E); blank when the row names several companies or none |
| `category` | Schedule E only: `third_party_administrator`, `referral_capture`, `consulting_audit` or `other` |
| `description_as_filed` | Schedule E's description cell; Schedule I's explanation cell. Minnesota: the column heading the figure is printed under (`Net 340B Revenue ($)`, `% of Statewide Net 340B Revenue`, `% of Total`). Idaho: the column heading too (for example `Aggregate Payments Received`, `% of Total Payments`); blank for a tile or a chart label, which have none. Indiana: the column heading; blank for a figure given in a sentence |
| `ndc_as_filed` | Schedule G's National Drug Code cell, punctuation kept |
| `amount_as_filed` | The amount as printed, without the `$` sign. `-` is a printed dash. Blank is an empty cell. Parentheses, a minus sign and a `%` sign are kept as printed. `N/R` and `N/A` are kept as printed |
| `amount` | The amount as a number, at the scale filed. A dash is `0`. Blank when the cell is empty or prints words (`N/A`, `N/R`). A percentage is the number without its `%` sign (`-33.30%` is `-33.30`); its `unit` says it is a percentage |
| `unit` | What the `amount` is: `usd` (dollars), `percent` (a percentage, as printed: Minnesota's `26.1%` is `26.1`), `count` (a number of items: Idaho's claim totals, submissions, child sites and covered entities; Indiana's reports, hospital systems, prescriptions, claims and patients. Rhode Island's claim counts are in `claims`, beside the amount on the same row), or `none` (the row carries no figure: a Schedule I answer, or text printed on the page, which for Idaho includes a rounded tile such as `$812.9M`, kept in `answer_as_filed`). The unit is fixed by the form and the row's schedule and line |
| `claims_as_filed` | The claim count as printed (Schedules C and G). Empty when `claims_withheld` is not empty |
| `claims` | The claim count as a whole number. Empty when `claims_withheld` is not empty |
| `claims_withheld` | Empty when the figure is published. `reveals_small` is used by Ohio only (see Ohio's keys). `fewer_than_6`: the count on this row is 1 to 5, or a fraction above 0 and below 6, and is not republished; the filing's PDF prints it on the page in `page`. `beside_small`: the figure is 6 or more (or a printed total) and is not republished, because it would let a reader work out a `fewer_than_6` count from the printed total or the other counts. See METHODS.md section 9 |
| `answer_as_filed` | Schedule I: `YES`, `NO`, `YES and NO`, or blank |
| `page` | The PDF page the row is printed on; the first page is 1. Minnesota: 42 to 45 (both reports). Idaho: 2 to 7. Maine: 3 and 5 to 9. Indiana: 3 to 12. Ohio: always 1, the template sheet of the workbook; `source_cell` names the cell |
| `verification` | `text_and_image`, `two_image_reads`, `two_file_reads` (a workbook cell read by two different programs that agree), `adjudicated` or `unreadable`. See METHODS.md section 3 |
| `note` | A note the filer printed beside the row (`Printed note: …`), or what was seen when a row was adjudicated |
| `source_cell` | Ohio only: the address of the workbook cell the row was read from (`I19`). Rows are found by the label printed beside them, so a workbook whose filer inserted rows names the cell it actually used. Blank for every other state |

### Vermont's keys

Vermont's page prints these 12 figure rows, in this order. The keys are assigned by this dataset; the labels are as printed.

| `schedule` | `line` | `label_as_filed` | `unit` |
|---|---|---|---|
| `payments` | `in_house_pharmacy` | In-House Pharmacy Dispensed | `usd` |
| `payments` | `contract_pharmacy` | Contract Pharmacy Dispensed | `usd` |
| `payments` | `administered_paid_separately` | Administered Drugs Paid Separately | `usd` |
| `payments` | `administered_bundled` | Administered Drugs Bundled Payments | `usd` |
| `payments` | `total` | Total 340B Payments Received | `usd` |
| `acquisition` | `cost` | 340B Prescription Drug Acquisition Costs | `usd` |
| `expenses` | `contract_pharmacies` | Payments Made to Contract Pharmacies | `usd` |
| `expenses` | `internal` | Internal 340B Program Expenses | `usd` |
| `expenses` | `outside_vendors` | Payments Made to Outside Vendors | `usd` |
| `expenses` | `total` | Total 340B Expenses | `usd` |
| `result` | `net_revenue` | 340B Net Revenue | `usd` |
| `result` | `operating_margin` | 340B Operating Margin | `percent` |

The page prints "(payments received minus acquisition costs minus expenses)" under 340B Net Revenue; it is kept in that row's `note`. Text printed below the figures is a `page_note` row, `note_1`, `note_2` and so on, with the text in `label_as_filed`. Every Vermont row is on page 1. Rhode Island's rows have unit `usd`, except Schedule I rows, which are `none`.

### Minnesota's keys

Every entity record (`state_report_row`) has these two rows, on the page the entity's row is printed on. Neither key is printed by the report; `label_as_filed` is the entity's name and `description_as_filed` the column heading.

| `schedule` | `line` | Column printed | `unit` |
|---|---|---|---|
| `table_6_1` | `net_revenue` | Net 340B Revenue ($) | `usd` |
| `table_6_1` | `pct_of_statewide` | % of Statewide Net 340B Revenue | `percent` |

The statewide record (`state_report_totals`) has, for each of the six rows of Table 6.2, a `net_revenue` row and a `pct_of_total` row. The line is the dimension key and the column key joined by an underscore, for example `top_unadjusted_net_revenue` and `total_adjusted_pct_of_total`. Unadjusted rows are on page 44 and adjusted rows on page 45.

| Dimension key | `label_as_filed` | `row_kind` |
|---|---|---|
| `top_unadjusted` | Top 25, unadjusted | `detail` |
| `remaining_unadjusted` | Remaining 156, unadjusted | `detail` |
| `total_unadjusted` | Total, unadjusted | `total` |
| `top_adjusted` | Top 25, adjusted | `detail` |
| `remaining_adjusted` | Remaining 156, adjusted | `detail` |
| `total_adjusted` | Total, adjusted | `total` |

The statewide record also has six `page_note` rows, `note_1` to `note_6`, in the order the text is printed: the paragraph above Table 6.1 (page 42), the title of Table 6.1 (42), the "Source:" line under Table 6.1 (44), the paragraph above Table 6.2 (44), the title of Table 6.2 (44) and the "Source:" line under Table 6.2 (45). The text is in `label_as_filed`. The table's printed order is not a column: nothing in the data is a rank or a place in an order.

### Minnesota's keys for the 2023-data report

The report's tables are Appendix Table 5 (entities, pages 42 to 44) and Appendix Table 6 (totals, page 45). Every entity record (`mn-2023-<key>`, `state_report_row`) has four rows on the page the entity's row is printed on. None of these keys is printed by the report; `label_as_filed` is the entity's name and `description_as_filed` the column heading.

| `schedule` | `line` | Column printed | `unit` |
|---|---|---|---|
| `table_5` | `scope` | Scope of Reported Data (`Dispensed Only` or `Administered & Dispensed`, in `answer_as_filed`) | `none` |
| `table_5` | `net_revenue` | Net 340B Revenue ($) | `usd` |
| `table_5` | `pct_of_statewide` | % of Statewide Net 340B Revenue (printed as a whole percent, or to one decimal below 1%) | `percent` |
| `table_5` | `pct_mhcp` | % of Entity's 340B Net Revenue attributed to Minnesota Health Care Programs | `percent` |

The statewide record `mn-2023-statewide` has a row for each cell of Table 6: for each grouping, five dollar rows `<group>_<payer>` with `<payer>` one of `commercial`, `medicare`, `mhcp`, `other`, `total` (`usd`; a negative figure is kept with its minus sign), and for each grouping but the last a `<group>_major_type` row (`Hospital` or `Grantee`, in `answer_as_filed`, `none`). `<group>` is `general_acute_care`, `critical_access`, `other_hospitals`, `disease_specific_grantees`, `safety_net_grantees` or `total` (the Total row, `row_kind` `total`). The printed label of each grouping is in `label_as_filed`. It also has six `page_note` rows: the paragraph above Table 5 (page 42), the title of Table 5 (42), the "Source:" line and the "Note:" line under Table 5 (44), the title of Table 6 (45) and the "Source:" line under Table 6 (45).

An entity named in both reports is one entity (`entity_id` `mn-<key>`) with a record in each year. `entities.csv` has one row for it, and its name, type and city are those of the latest year. How entities were matched is in METHODS.md.

### Maine's keys

The one record (`me-2024-statewide`) has a row for each figure the report prints in its summary and its two tables of drugs. None of these keys is printed by the report; `label_as_filed` is the sentence the figure is printed in (summary rows) or the drug description (drug rows). The 27 hospitals' own descriptions of their programs are text and are listed in `attachments.csv` (pages 10 to 25); the 27 hospital names are kept in that attachment's `note`.

| `schedule` | What it is | `line` | `unit` |
|---|---|---|---|
| `summary` | The summary page (page 3) | `hospitals_reporting` | `count` |
| `summary` | | `pct_of_drug_spend` | `percent` |
| `summary` | | `acquisition_cost`, `estimated_savings`: rounded figures such as `$409.9M`, kept as text in `answer_as_filed` | `none` |
| `top3_costly` | Each hospital's three most costly drugs (pages 5 and 6) | `<ndc>_acquisition_cost`, `<ndc>_estimated_savings` | `usd` |
| `top3_costly` | | `<ndc>_hospitals`: how many of the hospitals named the drug | `count` |
| `top3_costly` | | `pct_of_acquisition_cost`: the sentence's share of the hospitals' spending | `percent` |
| `top3_frequent` | Each hospital's three most frequently dispensed drugs (pages 7 to 9) | the same four lines | as above |
| `page_note` | A heading or sentence the tables are under, in `label_as_filed` | `note_1`, `note_2`, ... | `none` |

`<ndc>` is the drug's eleven-digit NDC as printed; it is also in `ndc_as_filed`. The drug's therapeutic class is in `name_as_filed`, and `description_as_filed` names the column printed (the total acquisition cost, the total estimated savings, or the number of hospitals with the NDC in their top three). Each table's `hospitals` figures add up to three times the number of hospitals that reported, because each hospital names three drugs. The report prints a percentage in one sentence under each table, and the dataset keeps it under `pct_of_acquisition_cost`.

### Idaho's keys

The one record (`id-2025-statewide`) has a row for every cell the report prints. None of these keys is printed by the report; `label_as_filed` is the row's printed label and `description_as_filed` the column heading.

| `schedule` | What it is | `line` | `unit` |
|---|---|---|---|
| `key_highlights` | The four tiles under KEY HIGHLIGHTS | `total_claims`, `covered_entities` | `count` |
| `key_highlights` | | `payments_received`, `savings_to_community`: rounded figures such as `$812.9M`, kept as text in `answer_as_filed` | `none` |
| `key_financial_metrics` | The four labels of the chart | `contract_pharmacy_payments`, `acquisition_cost`, `savings_utilized`, `payments_received` | `usd` |
| `submissions` | The submissions table | `received_count`, `child_sites_count`, `complete_count` | `count` |
| `submissions` | | `complete_pct`: the percentage printed in the same cell as `complete_count` (`62 (100%)`) | `percent` |
| `submissions` | | `received_notes`, `complete_notes`: the words in the Notes column, in `answer_as_filed` | `none` |
| `acquisition_cost`, `payments_received`, `contract_pharmacy_payments` | The three tables of dollars by payer type | `<payer>_amount` | `usd` |
| `claims` | Number of Claims by Payer Type | `<payer>_claims` | `count` |
| the four tables above | Their percentage columns | `<payer>_pct` | `percent` |
| `savings_use` | 340B Savings Utilization | `<use>_amount` | `usd` |
| `savings_use` | | `<use>_pct` | `percent` |
| `page_note` | A sentence that states a figure, the chart's title, or the labels of its value axis, in `label_as_filed` | `note_1`, `note_2`, ... | `none` |

`<payer>` is `commercial`, `medicare`, `medicaid`, `self_pay`, `other`, `uninsured` or `total` (the TOTAL row, `row_kind` `total`). `<use>` is `under_reimbursement`, `uncompensated_care`, `patient_financial_assistance`, `prescription_assistance`, `community_health`, `subsidized_services`, `health_professional_education`, `access_barriers`, `other_uses` or `total`; the printed wording of each is in `label_as_filed`.

### Indiana's keys

The one record (`in-2025-statewide`) has a row for every cell of the report's nine tables. The tables are numbered as the report numbers them. The keys are assigned by this dataset; `label_as_filed` is the row's printed label and `description_as_filed` the column heading.

| `schedule` | What it is | `line` |
|---|---|---|
| `table_1`, `table_1_5`, `table_2` | Reports, dollars and prescriptions by ownership, by size of nonprofit, and by federal designation | `<row>_<figure>` |
| `table_3`, `table_4` | Payments received by payer, by ownership and by designation | `<row>_reports`, `<row>_payments_<payer>` |
| `table_5`, `table_6` | Number of claims by payer, by ownership and by designation | `<row>_reports`, `<row>_claims_<payer>` |
| `table_7`, `table_7_5` | Reports, charity care costs and patients on a sliding fee scale, by ownership and by size of nonprofit | `<row>_reports`, `<row>_charity_care_costs`, `<row>_sliding_fee_patients` |
| `table_1_5` | The second number of the cell printed `35 (representing 5 hospital systems)` | `lrg_np_systems` |
| `statewide` | A figure the report gives in a sentence | the figure's key: `contract_pharmacy_payments`, or one of those below |
| `page_note` | A sentence of the report, in `label_as_filed` | `note_1`, `note_2`, ... |

`<row>` is `gov` (government) or `np` (nonprofit); `lrg_np` (nonprofit with more than $2 billion in prior-year reported revenue) or `sml_np` (the other nonprofits); `sch`, `rrc`, `cah` or `dsh` (Sole Community Hospital, Rural Referral Center, Critical Access Hospital, Disproportionate Share Hospital); or `total` (the table's last row, `row_kind` `total`). `<figure>` is `reports`, `acquisition_cost`, `payments_<payer>`, `contract_pharmacy_<payer>`, `management_fees`, `other_admin`, `prescriptions` or `operating_costs`. `<payer>` is `commercial`, `medicaid`, `medicare`, `uninsured` or, for the Total column, `all_payers`. `unit` is `usd` for a figure printed with a dollar sign and `count` for the others.

Do not add the rows of `table_1_5` to those of `table_1`: both tables' last rows are the amounts of all 70 reports.

### Ohio's keys

Each of the 244 workbooks is one filing on the form `oh-odh-340b-report` (the Ohio Department of Health's ORC 3701.88 covered entity reporting template). The workbook has no pages: the template sheet is page 1 and every row says `page` 1. Every key is assigned by this dataset. `label_as_filed` is the label the workbook prints beside the row and `description_as_filed` is the heading of the column; `source_cell` is the cell. A prescription count is kept in the claim columns (`claims_as_filed`, `claims`) so that the small-number rule can apply to it; every other figure is in `amount_as_filed` and `amount`, exactly as the workbook stores it (`602.56000000000006` is kept as stored). A cell that holds words or an error where a figure belongs (`N/A`, `#DIV/0!`) keeps the words and has no amount. A formula cell is read as its stored result; when the file stores none, the row's `note` says so. A percentage row whose cell is formatted as a percentage stores a fraction of one, and its `note` says so.

| `schedule` | What it is | `line` | `unit` |
|---|---|---|---|
| `in_house_acquisition_cost`, `in_house_payments_received` | Drugs dispensed in house: aggregate acquisition cost and payments received | `<payer>` | `usd` |
| `in_house_rx_all`, `in_house_rx_340b` | Total prescriptions, and 340B prescriptions | `<payer>` | `count` |
| `in_house_rx_pct` | Percentage of prescriptions that were 340B | `<payer>` | `percent` |
| `contract_acquisition_cost`, `contract_payments_received` | Contract pharmacies: the same, in dollars | `<payer>`, `indeterminate` | `usd` |
| `contract_rx_all`, `contract_rx_340b`, `contract_rx_pct` | Contract pharmacies: counts and the percentage | `<payer>`, `indeterminate` | `count`, `percent` |
| `administered_acquisition_cost`, `administered_payments_actual`, `administered_payments_estimated`, `administered_payments_total` | Administered drugs: dollars | `<payer>` | `usd` |
| `administered_rx_all`, `administered_rx_340b`, `administered_rx_pct` | Administered drugs: counts and the percentage | `<payer>` | `count`, `percent` |
| `costs` | Payments to outside parties and the entity's own 340B costs | `contract_pharmacies`, `third_party_administrators`, `consultants`, `software_it`, `other_external`, `staffing`, `internal_it`, `other_internal` | `usd` |
| `contract_pharmacies` | The entity's number of contract pharmacies | `count`: a number of pharmacies, not of prescriptions, so it is in `amount` | `count` |
| `contract_pharmacies` | One workbook only: the name and NPI of each contract pharmacy it lists, in `answer_as_filed` | `pharmacy_<n>_name` | `none` |
| `contract_pharmacy_notes` | The explanation asked for when "Indeterminate" is used | `indeterminate_explanation` | `none` |
| `identity` | The reporting period, the HRSA ID as typed (`hrsa_id`, or `id_prefix` and `id_number` when the workbook splits it) and the NPIs | `reporting_period`, `hrsa_id`, `id_prefix`, `id_number`, `npi_1`, `npi_2`, ... | `none` |
| `uses` | How the entity used 340B income | `program_1_description`, `program_1_amount`, ..., `equipment_1_description`, `equipment_1_amount`, ..., `other_uses_description`, `other_uses_amount`, `narrative`, `alternative_narrative` | `usd` for amounts, otherwise `none` |
| `other_cells` | A cell a filer typed outside the template's cells, kept as text in `answer_as_filed` | `cell_<address>` | `none` |

`<payer>` is `commercial`, `medicare`, `medicaid`, `other_third_party`, `uninsured` or `total` (the TOTAL cell, `row_kind` `total`). In the contract pharmacy tables the template's total leaves out `indeterminate`; where a filer's total includes it, the note in `discrepancies.csv` says so. A cell a filer typed beside the template's columns in one of these rows is the line `cell_<column letter>` of the row's schedule.

One workbook, `oh-2025-dsh360003`, uses an earlier layout that has a block of rows for each contract pharmacy in place of one table. Its rows in the five contract pharmacy schedules have the lines `pharmacy_<n>_<payer>`, where `<n>` is the block's place in the workbook, 1 to 11, and `name_as_filed` is the pharmacy. There is one `total` row for each pharmacy and none for all of them: add the `row_kind` `total` rows of the schedule to get the entity's total. No other Ohio filing has more than one `total` row in a schedule.

The other filled sheets of eleven workbooks are not in `line_items.csv`. They are in `other_sheets.csv` and `other_sheet_cells.csv`, below.

The three contact cells (name, e-mail address, telephone number) are never copied into any file; the cells files show `[contact detail withheld]` in their place, and any e-mail address or telephone number anywhere is replaced by a marker.

A withheld Ohio cell has an empty `amount_as_filed`, `amount`, `claims_as_filed` and `claims` and a `claims_withheld` reason: `fewer_than_6` (the count is 1 to 5, or a fraction above 0 and below 6), `beside_small` (a count or total withheld so that a small count cannot be worked out from the printed sums, or any other count of a contract pharmacy that has a small one, in the workbook that lists them one by one) or `reveals_small` (a percentage that would give a withheld count away; its figure is the percentage, in `amount`, and is empty). Rows that print words keep them.

## other_sheets.csv

One row for each filled sheet of an Ohio workbook beside the sheet its filing is read from: 14 sheets of 11 workbooks. [METHODS.md](METHODS.md) section 6 says what each one is.

| Column | Meaning |
|---|---|
| `filing_id` | The filing whose workbook holds the sheet |
| `sheet_number` | The sheet's place in the workbook, from 1 |
| `sheet_name` | The sheet's name, as the workbook has it |
| `kind` | `words`: the filer's own text. `income_and_expenses`: dollar figures of income and expenses, set out by the filer. `template_copy`: the State's template, filled in once more |
| `relation` | What the sheet is to the filing's own rows. `adds_words`: text that the filing's rows do not hold; an amount in it stays in the sentence it is in. `restates_figures`: figures the filed sheet holds too, and sums of them. `part_of_filed_sheet`: one part (a site or a pharmacy arrangement) of the filed sheet, so its figures are already in the filing's, except where `note` says they differ. `other_340b_id`: a report made out to another 340B ID |
| `filled_cells` | The number of filled cells on the sheet |
| `row_count` | The number of its rows in `other_sheet_cells.csv`. The template's own labels and the contact cells have no row |
| `note` | What the figures show: what adds up to the filed sheet and each place that does not, with both figures |

## other_sheet_cells.csv

One row for each filled cell of those sheets, except the template's own labels and the contact cells. These rows are not line items: do not add them to a filing's figures.

| Column | Meaning |
|---|---|
| `filing_id`, `sheet_number` | The sheet, as in `other_sheets.csv` |
| `schedule`, `line` | On a `template_copy`, Ohio's keys, the same as in `line_items.csv`: the filed sheet's cell for the same line has the same `filing_id`, `schedule` and `line` there. On the other kinds, `line` is `cell_<address>` and `schedule` is `income_and_expenses` for a dollar figure on an `income_and_expenses` sheet and `other_cells` for everything else |
| `source_cell` | The address of the cell |
| `row_kind`, `label_as_filed`, `description_as_filed`, `amount_as_filed`, `amount`, `unit`, `claims_as_filed`, `claims`, `claims_withheld`, `answer_as_filed`, `verification`, `note` | As in `line_items.csv`. On an `income_and_expenses` sheet `label_as_filed` is the text beside the figure and `description_as_filed` the filer's reference to the template's row and column |

## discrepancies.csv

One row per place where two figures in one filing differ.

| Column | Meaning |
|---|---|
| `filing_id` | The filing |
| `rule` | The rule's short name, for example `B.total=A1`. Minnesota's rules compare figures across the report's records and sit on the record they describe (METHODS.md section 4). Idaho's, Maine's and Indiana's are all on their one record |
| `basis` | `form` when the form itself says the two figures agree; `comparison` when it does not and the figures are only shown together |
| `description` | The rule in words |
| `expected` | The figure the rule is measured against |
| `filed` | The figure it is compared with |
| `difference` | `filed` minus `expected` |
| `unit` | The unit of `expected`, `filed` and `difference`: `usd`, `percent` (percentage points) or `count` |
| `note` | What the filing prints. Never a reason |

## measures.csv

One row per filing and measure.

| Column | Meaning |
|---|---|
| `filing_id` | The filing |
| `measure` | `gross_margin`, `external_cost`, `external_share_of_margin`, or `schedule_e_<category>` (Rhode Island only: Vermont's page has no Schedule E). Minnesota has no measures: its reports print acquisition costs and payments to pharmacies and vendors only as totals, not for each entity, so this file has no Minnesota rows. Idaho, Maine and Indiana have none either: each has one record, a statewide total |
| `formula` | The calculation in words, naming the rows of the filing's own form |
| `value` | The result; blank when it cannot be calculated |

## vendors.csv

One row per name as filed that has a normalized name.

| Column | Meaning |
|---|---|
| `normalized_name` | The one spelling used in `line_items.normalized_vendor` |
| `vendor_type` | `wholesaler`, `distributor`, `manufacturer`, `pharmacy`, `program_vendor` or `unclassified` |
| `alias_as_filed` | A name exactly as a filing prints it |
| `note` | The reason for a mapping that is more than a spelling difference |

## attachments.csv

One row per run of pages a filer added to the form. These pages are archived in the PDF. They are not transcribed, except where `transcribed_in` names a file.

| Column | Meaning |
|---|---|
| `filing_id` | The filing |
| `first_page`, `last_page` | The page range |
| `kind` | `cover_letter`, `notes`, `appendix`, `supplemental_detail`, `blank_page`, `narrative` or `other`. `narrative` is a separate PDF the state lists beside the filing (Vermont's 340B Narrative Reporting) |
| `title_as_filed` | The first heading on the pages, if any. Blank for Vermont's narratives |
| `note` | One sentence saying what the pages are |
| `document_file` | When the attachment is a separate PDF: its file name in `sources/`. Blank when the pages are inside the filing's own PDF (Rhode Island) |
| `document_url` | The address that separate PDF was retrieved from |
| `document_cover_page_url` | The state web page that lists it |
| `document_sha256` | SHA-256 of the archived PDF |
| `document_bytes` | Size of the PDF. Its page count is `last_page` (`first_page` is 1) |
| `transcribed_in` | The file in `data/` that holds the pages, line by line: `drug_lists.csv` for `ri-2025-wellone`. Blank for every other row: those pages are not transcribed |

## drug_lists.csv

One row per printed line of the drug lists a filer added to its form. One filing has them, `ri-2025-wellone` (PDF pages 9 to 80), with two lists.

**Do not add these rows to `line_items.csv`, or to each other.** The lists are detail behind the two Schedule G rows of the same filing, whose costs and claims `line_items.csv` already holds. Each drug is in a list twice: on its own line, and again as the NDC lines under it. For one total, keep one list and one `row_kind`. METHODS.md section 2 says what the lists add up to and how that compares with the printed totals.

| Column | Meaning |
|---|---|
| `filing_id` | The filing |
| `list` | `walgreens` (pages 9 to 35) or `wellpartner` (pages 36 to 80) |
| `list_title_as_filed` | The title printed on the list's pages |
| `line` | The line's place in its list, from 1, in printed order. Assigned by this dataset |
| `row_kind` | `drug`: a drug, with its cost and claims. `ndc`: one NDC of the drug above it. `total`: a grand total. The Walgreens list prints three: its own, the Wellpartner list's, and that of all contracts |
| `label_as_filed` | The first column as printed: a drug name, an NDC or the words of a total. An NDC is printed as eleven digits in the Walgreens list and with dashes in the Wellpartner list. Four NDCs are in the Walgreens list under two drugs each. `(blank)` is what the page prints on one drug line and the NDC line under it |
| `drug_name_as_filed` | The name on the drug line this line belongs to. Blank on a total |
| `amount_as_filed` | The drug cost as printed, without the dollar sign. The Walgreens list prints almost every cost in parentheses |
| `amount` | The same figure as a number, negative where it is printed in parentheses. Schedule G prints the Walgreens total without them |
| `unit` | `usd` |
| `claims_as_filed`, `claims` | The claim count as printed, and as a number. Both empty where the count is withheld |
| `claims_withheld` | `fewer_than_6`: the count is 1 to 5. `beside_small`: the count of a drug is 6 or more, and an NDC line under it is withheld. Empty where the count is published. METHODS.md section 9 |
| `page` | The PDF page |
| `verification` | `text_and_image` or `adjudicated`, as in `line_items.csv` |
| `note` | On an `adjudicated` line, what was seen |

## state-laws.csv

One row per enacted state law that names the 340B program. Kept by hand in `laws/laws.csv`; METHODS.md section 10 says how. Rows are in order of state, session year and `law_id`.

| Column | Meaning |
|---|---|
| `law_id` | The row's name: state, session year, then the bill number or, where the official page prints no bill number, the chapter or code section. Example: `co-2025-sb25-071`, `mt-2019-ch215` |
| `state` | Two-letter state code |
| `kinds` | One or more of the seven kinds in `laws/kinds.csv`, joined by `\|`, in that file's order. In the JSON file this is a list |
| `title` | The act's short title, where the act gives itself one. Otherwise blank |
| `citation` | Where the law sits in the state's code, or in the act where the page prints no code number |
| `bill` | The bill as the official page prints it. Blank where the page does not print it |
| `session_year` | The year of the session that passed the act |
| `act` | The act, chapter or public law number as printed. Blank where the page does not print it |
| `signed_date` | The day the act was signed or approved, `YYYY-MM-DD`. Blank unless a saved page prints it |
| `effective_date` | The day the act, or its 340B part, took effect. Blank unless a saved page prints it as that |
| `binds` | Who the law puts a duty on |
| `summary` | What the law does, in plain words |
| `limits` | What it leaves out, and when it starts or ends |
| `enforcement` | Penalties, who enforces and who may sue, in short. Blank where the text and the sections it names give none. `state-laws-who-can-act.csv` has the same in columns, with quotes |
| `quote` | One passage from the law that names the program, word for word as in the saved text |
| `source_url` | The official page the law was read on |
| `source_form` | How that page was read: `web page`, `pdf` or `scanned pdf` |
| `source_text`, `source_sha256` | The saved text of that page in this repository, and its SHA-256 fingerprint |
| `more_url`, `more_text`, `more_sha256` | A second official page (a bill's history, or a code section), its saved text and fingerprint. All three blank where there is none |
| `source_note` | A note about the saved pages themselves, for anyone checking a row: for example that a page prints no effective date, or prints an act's chapter and not its bill number. Blank where there is nothing to note |
| `retrieved` | The day the pages were saved |

## state-laws-who-can-act.csv

Who can act when a law is broken: one row for each row of `state-laws.csv`, in the same order. Kept by hand in `laws/who-can-act.csv`; METHODS.md section 10 says how. Where a cell holds more than one entry, they are joined by ` \| `, and the columns that belong together have the same number of entries in the same order.

| Column | Meaning |
|---|---|
| `law_id` | The law, as in `state-laws.csv` |
| `clinic_can_sue` | Whether a covered entity can sue over a breach: `yes`, `no`, `not said` or `not settled`. `no` means that the law itself says that a breach gives no private suit. `not said` means that neither the law nor the laws it sends a breach to give or bar a suit; it does not mean no. `not settled` means that the words can be read two ways, or that a general law of the state may give a suit |
| `pharmacy_can_sue` | The same for the covered entity's contract pharmacy |
| `sue_for` | What a court may give. Blank unless one of the two answers is `yes` |
| `sue_section` | The section the answer rests on. Blank where both answers are `not said`. For `not settled`, the words that leave the question open |
| `sue_quote` | The section's words, exactly as in the saved text |
| `sue_text` | The saved file in this repository the words stand in |
| `agency` | Who can act on a breach. Blank where neither the law nor the sections it leads to name one. An agency that only approves contracts, or only writes rules other than rules that must set penalties, is not listed |
| `agency_can` | What each agency can do, with the section that gives the power in parentheses. Where a court ruling says what an agency can do, the cell names the court, the case, the docket and the date |
| `penalty` | Each amount or class of offense, what it is counted by, and any condition the section puts on it. Amounts for breaking an order already made are not listed |
| `penalty_section`, `penalty_quote`, `penalty_text` | For each penalty: its section, its words and the saved file |
| `complaint_to`, `complaint_url` | The office whose page takes complaints of this kind, and the page. Rhode Island's names two offices, and the page is the regulation that sets out both routes. Blank where no page that fits was read |
| `complaint_note` | Who may use the page and what it asks for |
| `open_point` | What the law's words leave open, or what a court has said about it. Blank where there is nothing to say |
| `read_on` | The day the sections were read, `YYYY-MM-DD` |

## state-laws-not-listed.csv

Laws that came up and are not in the table. Kept by hand in `laws/not-listed.csv`.

| Column | Meaning |
|---|---|
| `state` | Two-letter state code |
| `name` | The law, as it is usually cited |
| `reason` | The reason it is not listed, in a sentence |
| `source_url` | Its official page, where one was read. Otherwise blank |

## 340b-state-laws.json

`dataset_version`, `license`, then `kinds` (the seven kinds, each with a label and a description), `laws` (the rows of `state-laws.csv`, with `kinds` as a list, and `who_can_act`, an object with the columns of `state-laws-who-can-act.csv` after `law_id`) and `not_listed`, then `sites`: each official site a law links to, with its `host`, its `state` and `owner`, the office that publishes it.

## Working files

These are not part of the published data, but they are in the repository.

- `transcriptions/<state>/<year>/<filing_id>.csv`: the columns are those of the transcription, in the order the file has them. A file that leaves out any claim count has a last column, `claims_withheld`, with the same values as in `line_items.csv`. On such a row `claims_as_filed` is empty. A file with no left-out count has no such column.
- `verification/oh/2025/<filing_id>.file-read.csv`: for an Ohio workbook, the second read (made by a different program) in the layout of an image read: `page`, `schedule`, `line`, `amount`, `claims`, `answer`, and the same last column when a cell is withheld.
- `sources/oh/2025/manifest.csv`, `cells/<name>.csv` (`sheet`, `cell`, `value`: every filled cell of the template sheet and then of the workbook's other sheets, contact cells masked and withheld cells marked), `workbook-contents.csv` (every sheet of every workbook by name, state and number of filled cells) and `workbook-objects.csv` (every picture, drawing, embedded object, macro or link found inside a workbook). The workbooks themselves are not committed.
- `transcriptions/oh/2025/<filing_id>.sheet-<n>.csv` and `verification/oh/2025/<filing_id>.sheet-<n>.file-read.csv`: the two reads of sheet `<n>` of a workbook, for the 14 sheets of `other_sheets.csv`, in the layouts above. `page` is the sheet's number.
- `reference/oh-other-sheets.csv`: `filing_id`, `sheet_number`, `kind`, `relation` and `note` of those sheets, kept by hand.
- `reference/hrsa-oh-extract.csv` and `.source.toml`: what HRSA's list holds for each Ohio ID, with the day of the list and the size and SHA-256 of the export it was made from.
- `verification/<state>/<year>/<filing_id>.image-read.csv`: `page`, `schedule`, `line`, `amount`, `claims`, `answer`, and the same last column `claims_withheld` when a row is left out. On such a row `claims` is empty.
- `transcriptions/ri/2025/ri-2025-wellone.drug-lists.csv`: the first read of the drug lists, with the columns `drug_lists.csv` is built from.
- `verification/ri/2025/ri-2025-wellone.drug-lists.image-read.csv`: the second read of the same lines, made from pictures of the pages: `page`, `list`, `line`, `label`, `amount`, `claims`, `claims_withheld`. A name is kept as the character reader wrote it.
- `verification/<state>/<year>/claim-sums.csv`: `filing_id`, `schedule`, and `claim_sum`, the sum of the claim counts of the schedule's rows, not counting the printed total. It has a row for each filing and schedule that has a left-out count.
- `laws/laws.csv`, `laws/who-can-act.csv`, `laws/not-listed.csv`: the three published laws tables, as kept by hand. `laws/kinds.csv`: `kind`, `label`, `description`. `laws/hosts.csv`: `host`, `state`, `owner`, one row for each official site a law, a code section or a complaint page links to. `laws/code-sections.csv`: `state`, `section`, `url`, `text`, `sha256`, `read_on`; `url` is the page the section was read on or, for sections of the Arkansas and Tennessee codes, the state's page that links to the code.
- `sources/laws/<state>/<law_id>.txt` and `<law_id>.more.txt`: the saved text of a law's official page and of its second page. `sources/laws/<state>/code/<section>.txt`: a section of the state code that a row of `who-can-act.csv` quotes or names.
- `private/small-counts.csv` (never committed): `filing_id`, `schedule`, `line`, `claims_as_filed` (the count as transcribed) and `image_read_claims` (the count the second reader wrote).

## external-share-light.svg, external-share-dark.svg

The chart in the README, drawn from `measures.csv` by the same build. It shows the Rhode Island filings only; its title and its groups (health centers, hospitals) are Rhode Island's. Minnesota is not in the chart.
