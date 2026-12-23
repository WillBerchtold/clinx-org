/**
 * The files the clinic picture asks for, as script files, because the site's rules let a page load scripts from this
 * site and open no other connection:
 *   <key>.live.js   one health center's finer shapes and its counts by ZIP code, for the live map;
 *   <key>.draft.js  asked for when a reader gets the Word draft: the parts of the health center's file the draft reads,
 *                   the figures it takes from the site's own data, and the sources of what the map draws;
 *   find.js         name and town of every health center with a picture, for the box that finds one;
 *   find-zips.js    which of them reported patients from each ZIP code, asked for when a ZIP code is typed.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { findNames, findZips, keepPagePart, pictureDoc, pictureKeys, pictureMap, pictureSource } from '../../../lib/clinic-picture';
import { draftCenter } from '../../../lib/clinic-picture-cut';
import { siteFigures } from '../../../scripts/clinic-picture/draft/site';

// The two files of a health center one after the other: they are made from the same map.
export const getStaticPaths: GetStaticPaths = () => ['find', 'find-zips', ...pictureKeys().flatMap((key) => [`${key}.live`, `${key}.draft`])].map((file) => ({ params: { file: file.toLowerCase() }, props: { file } }));
export const GET: APIRoute = ({ props }) => {
  const [key = '', kind] = (props as { file: string }).file.split('.');
  const script = (body: unknown): Response => new Response(`export default ${JSON.stringify(body)};\n`, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
  if (!kind) return script(key === 'find' ? findNames() : findZips());
  if (kind === 'live') { keepPagePart(key); return script(pictureMap(key).live()); }
  const center = draftCenter(pictureDoc(key));
  return script({ center, site: siteFigures(center), mapSources: pictureSource().sources.filter((s) => s.id === 'map-lines' || (s.id === 'map-abroad' && pictureMap(key).abroad)) });
};
