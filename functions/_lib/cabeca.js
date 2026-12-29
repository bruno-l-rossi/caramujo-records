// HEAD nas páginas (29/12/2026). Robô que só confere se o link existe pergunta com HEAD, e a página
// que só tinha onRequestGet caía na 404. Aqui a mesma função da página responde, sem o corpo.
// De fora de propósito: /pedido, /dl, /audio, /capa e /api (arquivo de compra, contagem e mídia).
export const soCabeca = (get) => async ({ request, env, params, data, waitUntil, next }) => {
  const r = await get({ request: new Request(request, { method: 'GET' }), env, params, data, waitUntil, next });
  return new Response(null, { status: r.status, statusText: r.statusText, headers: r.headers });
};
