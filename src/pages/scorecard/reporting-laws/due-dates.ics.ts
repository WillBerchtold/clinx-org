import type { APIRoute } from 'astro';
import { dueCalendarFile } from '../../../lib/reporting-laws';

/** The coming due dates of the state reporting laws as one file a calendar app can open or subscribe to. */
export const GET: APIRoute = () => new Response(dueCalendarFile(), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
