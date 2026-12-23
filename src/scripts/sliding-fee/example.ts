/**
 * An invented family and an invented clinic, to try the tool with. The limits and amounts belong to no
 * clinic, and each class says so, so that nobody takes them for the usual ones.
 */
import type { Clinic } from './clinic';
import type { IncomeBoxes, Place } from './engine';

export const EXAMPLE_FAMILY: { people: string; place: Place; incomes: IncomeBoxes[] } = {
  people: '5',
  place: 'states',
  incomes: [
    { id: 1, label: 'First job', amount: '1,240', often: 'two-weeks' },
    { id: 2, label: 'Second job', amount: '820', often: 'twice-month' },
    { id: 3, label: 'Child support', amount: '300', often: 'month' },
  ],
};

export const EXAMPLE_CLINIC: Clinic = {
  clinic: 'An invented clinic',
  place: 'states',
  classes: [
    { name: 'Green', upTo: 1000n, pays: '$11 a visit, invented' },
    { name: 'Blue', upTo: 1400n, pays: '$27 a visit, invented' },
    { name: 'Yellow', upTo: 1700n, pays: '$43 a visit, invented' },
    { name: 'Orange', upTo: 2000n, pays: '$61 a visit, invented' },
  ],
  above: { name: 'Gray', pays: 'The full charge, invented' },
  family: '',
  income: '',
  guidelines: {},
  sheet: '',
  saved: '2026-12-23',
};
