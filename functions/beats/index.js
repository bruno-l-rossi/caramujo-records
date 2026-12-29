// /beats sem gênero: a lista completa mora na vitrine (03/10/2026)
import { soCabeca } from '../_lib/cabeca.js';
export function onRequestGet({ request }) {
  return Response.redirect(new URL('/#beats', request.url).href, 302);
}

export const onRequestHead = soCabeca(onRequestGet);
