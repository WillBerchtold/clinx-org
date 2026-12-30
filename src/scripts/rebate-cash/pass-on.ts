/**
 * The words to send to someone else: the email paragraph, and the short text for an AI assistant.
 *
 * In plain words: the screen says under its figure that ordering or paying once a month can put more cash out at once.
 * Whoever gets the email never sees the screen, so the same caution goes with the figure, in the clinic's own voice.
 */
import { asPrompt, type Report } from './words';

/** The caution under the figure, as the clinic would say it. '' when the screen shows none. */
export function caution(report: Report): string {
  return report.uneven === null ? '' : report.uneven.replace('your buying', 'our buying').replace('If you order', 'If we order');
}

/** The paragraph for an email. */
export const asEmail = (report: Report): string => [report.director, caution(report)].filter((part) => part !== '').join(' ');

/** The short text for an assistant, with the caution and its amounts. It takes the place of the line that only says the buying is spread evenly. */
export const asPromptWithCaution = (report: Report, on: string, madeUp: string | null): string => asPrompt({ ...report, director: asEmail(report), uneven: null }, on, madeUp);
