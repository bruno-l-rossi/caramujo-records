// Rede de segurança das páginas (26/09/2026). Se uma função de página quebrar
// (bug num deploy, banco fora do ar), quem abriu o link vê a página de erro com
// a cara da 404 do site, e não a tela crua da Cloudflare.
// API, áudio, capa e download passam direto, sem try: o checkout, o webhook e
// o player continuam respondendo exatamente como antes.
import { paginaErro } from './_lib/erro.js';
import { aoFim } from './_lib/db.js';
import { travado, acertou } from './_lib/travapainel.js';
import { CABECALHOS } from './_lib/cabecalhos.js';

const DIRETO = /^\/(api|audio|capa|dl)\//;

// 29/12/2026: toda página sai com os cabeçalhos de proteção da home (perfil, tapes, pastas e erro
// saíam sem nenhum). Só completa o que falta. O painel fica sem a CSP: ela é a lista do que a
// vitrine carrega, e nunca foi conferida nele.
const PAINEL = /^\/painel(\/|$)/;
function protegida(r, pathname) {
  if (!/^text\/html/i.test(r.headers.get('content-type') || '')) return r;
  const saida = new Response(r.body, r);
  for (const [k, v] of Object.entries(CABECALHOS)) {
    if (saida.headers.has(k) || (k === 'Content-Security-Policy' && PAINEL.test(pathname))) continue;
    saida.headers.set(k, v);
  }
  return saida;
}

export async function onRequest(ctx) {
  const { pathname } = new URL(ctx.request.url);
  // o contador de consumo do banco grava depois da resposta (_lib/db.js, 03/10/2026)
  try { aoFim((p) => ctx.waitUntil(p)); } catch (_) { /* sem waitUntil: o banco espera, como antes */ }
  if (DIRETO.test(pathname)) return ctx.next();
  try {
    // 29/12/2026: 5 senhas erradas em 15 minutos travam o login do painel pra quem errou
    if (ctx.request.method === 'POST' && PAINEL.test(pathname)) {
      const trava = await travado(ctx.request, ctx.env);
      if (trava.cheio) {
        const r = await paginaErro(ctx.request, ctx.env, 429, { codigo: 'Painel travado', titulo: 'Espera 15 minutos', texto: 'Foram 5 senhas erradas. Quem já está dentro do painel continua normal.' });
        r.headers.set('retry-after', '900');
        return protegida(r, pathname);
      }
      const r = await ctx.next();
      if (r.status !== 401) await acertou(ctx.env, trava);
      return protegida(r, pathname);
    }
    return protegida(await ctx.next(), pathname);
  } catch (e) {
    console.error('pagina quebrou', pathname, e && e.stack || e);
    return protegida(await paginaErro(ctx.request, ctx.env, 503), pathname);
  }
}
