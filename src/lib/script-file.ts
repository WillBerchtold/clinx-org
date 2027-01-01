/** A table as a script file of this site: the site's policy lets a page import one, and lets nothing else be asked for. */
export const scriptFile = (table: unknown): Response => new Response(`export default ${JSON.stringify(table)};\n`, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
