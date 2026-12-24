/** The letter about one law, as a Word file (src/lib/law-letter.ts): /laws/letters/<law>.docx. Made at build time. */
import type { APIRoute, GetStaticPaths } from 'astro';
import { letterFile } from '../../../lib/law-letter';
import { hasLetter, whenBroken, type Broken } from '../../../lib/when-broken';

export const getStaticPaths = (() => whenBroken().filter(hasLetter).map((b) => ({ params: { law: b.law.lawId }, props: { b } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(Uint8Array.from(letterFile((props as { b: Broken }).b)), {
    headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  });
