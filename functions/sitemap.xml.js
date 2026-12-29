// Mapa do site pro Google (26/09/2026): home, perfil do @rideblan33 e cada beat tape
// que aparece no perfil. Pasta de artista NUNCA entra (é privada). O link de beat
// (/b/...) também não: ele só redireciona pra home.
// 03/10/2026: entram as páginas de gênero (/beats/<genero>) e a de cada beat
// (/beat/<nome>), vendidos inclusive (a página deles mostra os parecidos à venda).
// 16/10/2026: /rideblan33/artistas entra quando o Quem já gravou está no ar.
// Mandar no Search Console: https://caramujorecords.com.br/sitemap.xml

import { lerPerfil, SITE } from './_lib/perfil.js';
import { dadosLoja } from './_lib/beatpagina.js';
import { soCabeca } from './_lib/cabeca.js';

export async function onRequestGet({ request, env }) {
  const [perfil, loja] = await Promise.all([
    lerPerfil(request, env).catch(() => ({ tapes: [] })),
    dadosLoja(request, env).catch(() => ({ beats: [] }))
  ]);
  const tapes = perfil.tapes || [];
  // Quem já gravou (16/10/2026): só entra com a página no ar
  const gravou = !!(perfil.gravou && perfil.gravou.noAr);
  // rodada AF (04/11/2026): <lastmod> = a última mudança do beat (criado, editado, vendido); gênero e home = a do
  // beat mais recente deles. O Google usa a data pra saber o que é novo (antes nenhuma URL tinha).
  const url = (loc, prioridade, em) =>
    `  <url><loc>${loc}</loc>${em ? `<lastmod>${em}</lastmod>` : ''}<changefreq>weekly</changefreq><priority>${prioridade}</priority></url>`;
  const maisNova = (lista) => lista.map((b) => b.em).filter(Boolean).sort().pop() || null;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const beats = (loja && loja.beats) || [];
  const generos = [...new Set(beats.map((b) => b.gslug).filter(Boolean))];
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    url(SITE + '/', '1.0', maisNova(beats)),
    url(SITE + '/rideblan33', '0.9'),
    ...(gravou ? [url(SITE + '/rideblan33/artistas', '0.7')] : []),
    ...generos.map((g) => url(esc(`${SITE}/beats/${g}`), '0.8', maisNova(beats.filter((b) => b.gslug === g)))),
    ...(tapes || []).map((t) => url(esc(`${SITE}/${t.slug}/${t.code}`), '0.7')),
    ...beats.filter((b) => b.slug).map((b) => url(esc(`${SITE}/beat/${b.slug}`), b.sold ? '0.4' : '0.6', b.em)),
    '</urlset>'
  ].join('\n');
  return new Response(xml, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });
}

export const onRequestHead = soCabeca(onRequestGet);
