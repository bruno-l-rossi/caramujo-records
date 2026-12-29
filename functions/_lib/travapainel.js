// Trava do login do painel (29/12/2026). Antes dava pra tentar senha sem parar.
// 5 erradas em 15 minutos, contadas por rede, travam só aquela rede. Quem já está logado passa direto.
// Mora na tabela meta: 1 linha por rede ('painel-erro:<rede>' = 'quantas|quando começou'). A soma é
// feita dentro do banco, então várias tentativas ao mesmo tempo contam todas.
// Banco fora do ar não trava o login: a senha continua sendo conferida.
import { db } from './db.js';
import { ipDe } from './lista.js';
import { autenticado } from './sessao.js';

export const MAX = 5;
export const JANELA = 900e3;

// IPv6: uma casa tem milhões de endereços com o mesmo começo. Conta o começo (/64), senão era só trocar o final.
export function rede(ip) {
  if (!ip || !ip.includes(':') || ip.includes('.')) return ip || '';
  const [a, b] = ip.toLowerCase().split('::');
  const p = a ? a.split(':') : [], q = b ? b.split(':') : [];
  const g = b === undefined ? p : [...p, ...Array(Math.max(0, 8 - p.length - q.length)).fill('0'), ...q];
  return g.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

async function chaveDe(request, env) {
  const ip = rede(request.headers.get('cf-connecting-ip') || '');
  const h = await ipDe(new Request('https://x/', { headers: ip ? { 'x-forwarded-for': ip } : {} }), env.PAINEL_SENHA || '');
  return 'painel-erro:' + (h || 'sem-rede');
}

// { cheio, chave }: cheio = nem confere a senha. A tentativa conta ANTES da conferência (e some se a
// senha estiver certa): 100 tentativas no mesmo instante não passam na frente da soma.
export async function travado(request, env) {
  let chave = null;
  try {
    if (await autenticado(request, env)) return { cheio: false, chave };
    const d = await db(env), agora = Date.now(), corte = agora - JANELA;
    const k = await chaveDe(request, env);
    const r = await d.prepare('SELECT valor FROM meta WHERE chave = ?').bind(k).first();
    const [n, desde] = String((r && r.valor) || '0|0').split('|').map(Number);
    if (n >= MAX && desde >= corte) return { cheio: true, chave };   // já travado: não grava mais nada
    const DESDE = "CAST(substr(valor, instr(valor, '|') + 1) AS INTEGER)";
    const g = await d.prepare(`INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor =
      CASE WHEN ${DESDE} < ? THEN excluded.valor ELSE (CAST(valor AS INTEGER) + 1) || '|' || ${DESDE} END RETURNING valor`).bind(k, '1|' + agora, corte).first();
    chave = k;
    if (n === 0) await d.prepare(`DELETE FROM meta WHERE chave LIKE 'painel-erro:%' AND ${DESDE} < ?`).bind(corte).run();
    return { cheio: parseInt(g && g.valor, 10) > MAX, chave };
  } catch (e) { console.error('[painel] trava', e && e.message); return { cheio: false, chave }; }
}

export async function acertou(env, { chave }) {
  if (!chave) return;
  try { await (await db(env)).prepare('DELETE FROM meta WHERE chave = ?').bind(chave).run(); } catch (_) { /* a janela de 15 minutos resolve */ }
}
