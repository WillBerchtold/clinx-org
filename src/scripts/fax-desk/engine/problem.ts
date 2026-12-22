/** Why a file could not be used, in words a person at a front desk can act on. */
export class DeskProblem extends Error {
  constructor(
    message: string,
    readonly kind: 'locked' | 'damaged' | 'other' | 'form' | 'large',
  ) {
    super(message);
    this.name = 'DeskProblem';
  }
}
