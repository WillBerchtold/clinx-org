/** The five situations, as the front page for patients and the front page for clinic staff name them. */
export interface Door { slug: string; say: string; hint: string; staff: string; staffHint: string }

export const DOORS: readonly Door[] = [
  { slug: 'insurer-says-no', say: 'My insurance said no', hint: 'To care, a drug or a bill', staff: 'A plan refused care or a claim', staffHint: 'Deadlines, who may file, fast appeals' },
  { slug: 'no-doctor-in-time', say: 'I can’t get seen soon enough', hint: 'No doctor in my plan has room', staff: 'No network doctor can see them in time', staffHint: 'Network exceptions and how long a plan has' },
  { slug: 'care-interrupted', say: 'My plan or my doctor changed', hint: 'In the middle of my treatment', staff: 'Plan or doctor changed mid-treatment', staffHint: 'What can continue, and for how long' },
  { slug: 'equipment-stuck', say: 'My medical equipment is stuck', hint: 'My doctor ordered it and it hasn’t come', staff: 'An equipment order is stuck', staffHint: 'Who has to act and what the order needs' },
  { slug: 'plan-rules', say: 'I want my plan’s rules in writing', hint: 'Not just an answer on the phone', staff: 'Getting a plan’s rules in writing', staffHint: 'What to ask for and how fast it comes' },
];

export const FRONT_NOT_COVERED = 'These pages don’t cover military, veterans’ or federal employee coverage, short-term plans, or one plan for both Medicare and Medicaid.';
