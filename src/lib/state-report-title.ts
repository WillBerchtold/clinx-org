/**
 * The title of a state's 340B report page in the Scorecard: "Minnesota 340B report". The page's title and its
 * heading both start with it, and every state added to the Scorecard is given it by its page's layout. "Hospital"
 * is not in it: some states' reports cover health centers too (Rhode Island's filers are hospitals and health
 * centers).
 */
export function stateReportTitle(name: string): string {
  return `${name} 340B report`;
}
