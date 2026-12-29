/* Vitrine (caramujorecords.com.br): o código da página, fora do index.html desde 10/10/2026
   pra ficar guardado no navegador. Cada bloco aqui era um script separado da página, na mesma
   ordem. O que o servidor lê ou escreve (BEATS, PRICE_BEAT, PRICE_STEMS, GENRE_LABELS) segue no
   index.html. Desde 03/11/2026 o site serve o vitrine.min.js, gerado deste arquivo. Mexeu aqui:
   node testes/vitrine-versao.mjs (gera o .min e troca o ?v=). */
/* ── MERCADO PAGO ─────────────────────────────────── */
const MP_PUBLIC_KEY = 'APP_USR-31288966-8cae-422f-abe4-09ef24baaeb6';
let mp, brickController, contractPdfData = null;

// O SDK do Mercado Pago só baixa quando a pessoa abre o checkout. Quem entra
// só pra ouvir beat não paga esse peso. Abrir o checkout já dispara o
// download; o CONTINUAR espera ele terminar. Se falhar, o catch do
// goToPayment mostra o PIX manual, como sempre mostrou.
let mpPronto=null;
function carregarMP(){
  if(window.MercadoPago) return Promise.resolve();
  if(!mpPronto) mpPronto=new Promise(function(ok,falha){
    var s=document.createElement('script');
    s.src='https://sdk.mercadopago.com/js/v2';
    s.onload=function(){ window.MercadoPago?ok():(mpPronto=null,falha(new Error('SDK do Mercado Pago veio vazio'))); };
    s.onerror=function(){ mpPronto=null; falha(new Error('SDK do Mercado Pago nao carregou')); };
    document.head.appendChild(s);
  });
  return mpPronto;
}

function downloadContract() {
  if (!contractPdfData) return;
  const name = (document.getElementById('mpName').value.trim() || 'comprador').replace(/\s+/g, '-');
  const html = decodeURIComponent(escape(atob(contractPdfData)));

  // Download direto via Blob: sem pop-up, sem diálogo de impressão.
  // Funciona no celular, onde window.open costumava ser bloqueado.
  try {
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `contrato-caramujo-${name}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('Contrato baixado. Ele também está no seu email.', 5000);
  } catch (e) {
    showToast('Não deu pra baixar por aqui, mas o contrato foi enviado no seu email.', 5000);
  }
}

/* cursor: o cursor próprio saiu no redesenho (CSS esconde .cur), mas o código
   seguia mexendo em dois elementos invisíveis a cada movimento do mouse. Saiu (03/10/2026). */

/* beats data: BEATS e PRICE_BEAT ficam no index.html (o servidor lê e escreve lá). O PRICE_STEMS segue lá só pro servidor,
   que ainda sabe ler pedido antigo com stems; a vitrine não usa mais. */
let cart=[], curFilt='todos', showAvailOnly=false; // vendidos visíveis por padrão (prova social)
let sortMode='padrao', shuffleOrder=null;
function toggleAvail(btn){
  showAvailOnly=!showAvailOnly;
  // 16/10/2026: virou a chave "Só à venda" da barra (desligada ao abrir; o estado mora no aria-checked)
  btn.classList.toggle('on',showAvailOnly);
  btn.setAttribute('aria-checked',showAvailOnly?'true':'false');
  curPage=1; renderCards();
}
// Ordem da lista (17/10/2026: + "Mais novos" e "BPM"). Mais novos = a beat tape do beat na ordem
// do perfil (nv, da /api/vitrine; a 1ª tape do perfil = a mais nova); dentro da tape, a ordem
// do catálogo. BPM = do mais lento pro mais rápido (sem BPM no fim). Sort estável: empate
// fica na ordem do catálogo.
// rodada AJ (11/11/2026): ordem pelo título da coluna, no computador. Sufixo -d = ao contrário. Vazio vai pro fim.
const COLUNAS=(()=>{
  const dur=b=>Number(((window.__VIT||{})[String(b.id)]||{}).dur)||0;
  const txt=f=>(a,b)=>{ const x=f(a), y=f(b); return (!x)-(!y) || String(x).localeCompare(String(y),'pt-BR',{sensitivity:'base'}); };
  const num=f=>(a,b)=>{ const x=f(a), y=f(b); return (!x)-(!y) || x-y; };
  const base={ nome:txt(b=>b.name), genero:txt(b=>GENRE_LABELS[b.genre]||b.genre), tom:txt(b=>b.key), dur:num(dur), 'bpm-c':num(b=>Number(b.bpm)||0) };
  const out={ nome:base.nome, genero:base.genero, tom:base.tom, dur:base.dur };
  // ao contrário: inverte só quem tem valor (o vazio continua no fim)
  const inv=(c,f)=>(a,b)=>{ const va=!f(a), vb=!f(b); return va-vb || c(b,a); };
  out['nome-d']=inv(base.nome,b=>b.name); out['genero-d']=inv(base.genero,b=>b.genre); out['tom-d']=inv(base.tom,b=>b.key);
  out['dur-d']=inv(base.dur,dur); out['bpm-d']=inv(base['bpm-c'],b=>Number(b.bpm)||0);
  return out;
})();
function ordenarBeats(src){
  if(sortMode==='aleatorio'&&shuffleOrder) src.sort((a,b)=>shuffleOrder.indexOf(a.id)-shuffleOrder.indexOf(b.id));
  else if(sortMode==='novos'){ const nv=b=>{ const f=(window.__VIT||{})[String(b.id)]; return f&&typeof f.nv==='number'?f.nv:9999; }; src.sort((a,b)=>nv(a)-nv(b)); }
  else if(sortMode==='bpm'){ const bp=b=>Number(b.bpm)||9999; src.sort((a,b)=>bp(a)-bp(b)); }
  else if(COLUNAS[sortMode]) src.sort(COLUNAS[sortMode]);
  return src;
}
function sortBeats(v){
  sortMode=v;
  if(v==='aleatorio'){ // embaralha de novo a cada seleção
    shuffleOrder=BEATS.map(b=>b.id);
    for(let i=shuffleOrder.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [shuffleOrder[i],shuffleOrder[j]]=[shuffleOrder[j],shuffleOrder[i]];
    }
  }
  curPage=1; renderCards();
}
let relogioLic=null;
const noCelular=()=>{ try{ return window.matchMedia('(max-width:860px)').matches; }catch(_){ return false; } };

// No celular o balão é position:fixed: sem isso ele nasceria no canto da tela.
// Mede o botão, encaixa embaixo dele e trava dentro da janela.
function posicionarLic(){
  const box=document.getElementById('licBox'), bt=document.querySelector('.lic-toggle');
  if(!box||!bt) return;
  if(!noCelular()){ box.style.cssText=''; return; }
  const r=bt.getBoundingClientRect();
  const larg=Math.min(window.innerWidth-16,360);
  const esq=Math.min(Math.max(8,r.left+r.width/2-larg/2),window.innerWidth-larg-8);
  box.style.width=larg+'px';
  box.style.left=esq+'px';
  box.style.top=(r.bottom+10)+'px';
}
function fecharLic(){
  const box=document.getElementById('licBox');
  if(box) box.classList.remove('open');
  clearTimeout(relogioLic);
}
function contarLic(){                     // some sozinho, mas com tempo de ler
  clearTimeout(relogioLic);
  relogioLic=setTimeout(fecharLic,9000);
}
function toggleLic(e){
  e.stopPropagation();
  const box=document.getElementById('licBox');
  if(!box) return;
  if(box.classList.contains('open')){ fecharLic(); return; }
  posicionarLic();
  box.classList.add('open');
  contarLic();
}
document.addEventListener('click',ev=>{
  const box=document.getElementById('licBox');
  if(!box||!box.classList.contains('open')) return;
  if(ev.target.closest('.lic-wrap')) { contarLic(); return; }   // leu de novo, ganha mais tempo
  fecharLic();
});
window.addEventListener('scroll',()=>{
  const box=document.getElementById('licBox');
  if(box&&box.classList.contains('open')) fecharLic();
},{passive:true});
window.addEventListener('resize',()=>{
  const box=document.getElementById('licBox');
  if(box&&box.classList.contains('open')) posicionarLic();
});
document.addEventListener('keydown',ev=>{ if(ev.key==='Escape') fecharLic(); });
/* GENRE_LABELS fica no index.html (o servidor lê os rótulos de lá) */

/* ── FILTER & RENDER ─────────────────────────────── */
// pílula de gênero é link da página do gênero (pro Google e pra abrir em outra aba);
// o clique normal continua filtrando aqui mesmo (04/10/2026)
function filtLink(e,g,el){ if(e&&(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button)) return true; filt(g,el); return false; }
// "Todos os beats" do menu BEATS: volta o filtro e deixa o link descer até a lista
function filtTodos(){ var b=document.querySelector('.ftabs .ft'); if(b&&curFilt!=='todos') filt('todos',b); return true; }
function filt(g,btn){
  document.querySelectorAll('.ft:not(#filtAvail)').forEach(b=>b.classList.remove('on'));
  btn.classList.add('on'); curFilt=g; curPage=1; beatQuery='';
  // limpa busca ao trocar filtro
  const st=document.getElementById('beatSearchTop');
  const sb=document.getElementById('beatSearchBottom');
  if(st) st.value='';
  if(sb) sb.value='';
  renderCards();
}


const ICO_PLAY='<svg viewBox="0 0 24 24" fill="currentColor" width="13" height="13"><path d="M7 4.5v15l13-7.5z"/></svg>';
const ICO_PAUSE='<svg viewBox="0 0 24 24" fill="currentColor" width="13" height="13"><rect x="6" y="4.5" width="4" height="15"/><rect x="14" y="4.5" width="4" height="15"/></svg>';
// carrinho com + (Bruno, 27/09): o botão pede a ação, não parece etiqueta de preço
const ICO_CART='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><circle cx="9.5" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/><path d="M2.5 3.5h2.3l2.4 11.1a1.8 1.8 0 001.8 1.4h7.6a1.8 1.8 0 001.8-1.4L21.5 7.4H5.6"/><path d="M14.5 .8v5.4M11.8 3.5h5.4" stroke-width="2"/></svg>';
const ICO_OK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
function fmtDur(s){s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
// endereço da página de cada beat (04/10/2026): o mesmo slug do servidor (functions/_lib/casar.js)
function paginaDoBeat(nome){return '/beat/'+String(nome||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');}

// rodada AJ (11/11/2026): no computador (a partir de 861px) a lista mostra 20 por página; no celular seguem 10
const computador=()=>{ try{ return window.matchMedia('(min-width:861px)').matches; }catch(_){ return false; } };
const porPagina=()=>computador()?20:10;
let curPage = 1;
let beatQuery = '';

// a linha de um beat na lista (n = o número que aparece). Usada pela lista e pela busca sem resultado
function linhaBeat(b,n){
  const inBeat=cart.some(c=>c.beatId===b.id&&c.stems===false);
  const f=(window.__VIT||{})[String(b.id)]||{};
  const genreLabel=GENRE_LABELS[b.genre]||b.genre;
  const resto=[b.bpm?b.bpm+' BPM':'',b.key||''].filter(Boolean).join('  ·  ');
  const capa=f.capa
    ? `<img class="capa" src="${f.capa}" alt="" loading="lazy" decoding="async">`
    : `<div class="capa vazia"><img src="assets/brand/selo-creme.svg" alt="" width="26" height="26"></div>`;
  return `<div class="item${b.sold?' fora':''}" data-bid="${b.id}">
    <div class="cel-num" role="button" tabindex="0" aria-label="Tocar ${escA(b.name)}"><i>${String(n).padStart(2,'0')}</i><b>${ICO_PLAY}</b><span class="eq3"><s></s><s></s><s></s></span></div>
    ${capa}
    <div class="info">
      <a class="nome" href="${paginaDoBeat(b.name)}">${b.name}</a>
      <div class="ficha"><em>${genreLabel}</em>${resto?'  ·  '+resto:''}</div>
    </div>
    <span class="col c-gen">${genreLabel}</span><span class="col c-bpm">${b.bpm||''}</span><span class="col c-tom">${b.key||''}</span>
    <span class="dur">${f.dur?fmtDur(f.dur):''}</span>
    ${b.sold
      ? `<a class="vendido" href="${paginaDoBeat(b.name)}#parecidos" data-de="vendido" onclick="event.stopPropagation()" aria-label="${escA(b.name)} já foi vendido: ver beats parecidos"><i>Vendido</i><span>Parecidos<b>›</b></span></a>`
      : `<button class="preco${inBeat?' on':''}" id="bb${b.id}" type="button" onclick="event.stopPropagation();botaoBeat(${b.id})" aria-label="${inBeat?escA(b.name)+' está no carrinho: abrir o carrinho':'Pôr '+escA(b.name)+' no carrinho'}">${rotuloBotao(inBeat)}</button>`}
    <i class="corrida"></i>
  </div>`;
}

// Busca sem resultado (29/12/2026, desenho i1 de 20/11): os beats à venda mais perto do que a pessoa pediu.
// Primeiro o que casa mas o filtro escondeu; depois mesmo tom com BPM ±10; só o BPM; só o tom. O gênero
// digitado vale sempre. Sem tom, BPM nem gênero no texto, não invento: volta null.
function maisPerto(){
  const V=window.__VIT||{}, venda=BEATS.filter(b=>!b.sold&&(!window.__VIT_OK||(V[String(b.id)]||{}).mp3));
  const fora=venda.filter(casaBusca);
  if(fora.length) return {rot:'Fora do filtro',l:ordenarBeats(fora)};
  const ts=lerBusca(beatQuery), g=(ts.find(t=>t.g)||{}).g, tom=(ts.find(t=>t.tom)||{}).tom, r=ts.find(t=>t.bpm||t.de);
  const de=r?(r.de||r.bpm)-10:0, ate=r?(r.ate||r.bpm)+10:0, meio=(de+ate)/2;
  const noTom=b=>{ const k=tomDoBeat(b.key); return !!k&&k.pc===tom.pc&&(!tom.q||tom.q===k.q); };
  const noBpm=b=>b.bpm>=de&&b.bpm<=ate;
  const R=g?[GENRE_LABELS[g]||g]:[], G=b=>!g||b.genre===g, rotB=de+' a '+ate+' BPM', tent=[];
  if(tom&&r) tent.push([R.concat('Mesmo tom',rotB),b=>G(b)&&noTom(b)&&noBpm(b)]);
  if(r) tent.push([R.concat(rotB),b=>G(b)&&noBpm(b)]);
  if(tom) tent.push([R.concat('Mesmo tom'),b=>G(b)&&noTom(b)]);
  if(g) tent.push([R,G]);
  for(const [rot,casa] of tent){
    const l=ordenarBeats(venda.filter(casa));
    if(l.length){ if(r) l.sort((a,b)=>Math.abs(a.bpm-meio)-Math.abs(b.bpm-meio)); return {rot:rot.join(' · '),l:l}; }
  }
  return null;
}

function renderCards(){
  const wrap=document.getElementById('beatCards');
  let src=curFilt==='todos'?BEATS.slice():BEATS.filter(b=>b.genre===curFilt);
  // beat sem MP3 guardado não aparece. Se a vitrine não respondeu, mostro todos:
  // loja no ar vale mais que player perfeito.
  if(window.__VIT_OK) src=src.filter(b=>(window.__VIT[String(b.id)]||{}).mp3);
  if(showAvailOnly) src=src.filter(b=>!b.sold);
  if(beatQuery) src=src.filter(casaBusca);
  // BPM em faixas e tom por toque (20/11/2026, ganho 3): o filtro mora no bloco GANHOS
  if(typeof window.__filtroExtra==='function') src=src.filter(window.__filtroExtra);
  // salvos (rodada Y): com "♡ Salvos" aberto, só os beats salvos neste aparelho
  if(window.__svModo&&window.__svTem) src=src.filter(b=>window.__svTem(b.id));
  ordenarBeats(src);
  if(src.length===0){
    wrap.innerHTML=`<div style="padding:2.5rem;text-align:center;color:var(--fosco);font-size:.78rem;">Nenhum beat disponível neste filtro no momento.</div>`;
    // busca sem resultado (27/10/2026): diz o que dá pra procurar
    if(beatQuery){
      const vz=wrap.firstChild, bx=document.getElementById('beatSearchTop'), pt=maisPerto(), n=pt?pt.l.length:0;
      vz.className='busca-vazia';
      vz.textContent='Nada com “'+((bx&&bx.value.trim())||beatQuery)+'”. '+(pt?'O mais perto:':'Dá pra buscar por nome, gênero, BPM (ex.: 140) ou tom (ex.: Dm).');
      if(pt){
        vz.classList.add('tem'); vz.removeAttribute('style');
        vz.insertAdjacentHTML('afterend',`<div class="bv-cab"><b>${pt.rot}</b><small>${n>3?'3 de ':''}${n} beat${n===1?'':'s'}</small></div>${pt.l.slice(0,3).map((b,i)=>linhaBeat(b,i+1)).join('')}`);
      }
    }
    document.getElementById('pagination').style.display='flex';
    ['pgPrev','pgNext','pgPrevTop','pgNextTop'].forEach(id=>{
      const el=document.getElementById(id); if(el) el.style.visibility='hidden';
    });
    document.getElementById('pgInfo').style.display='none';
    document.getElementById('pgInfoTop').style.display='none';
    document.getElementById('pgNums').innerHTML='';
    document.getElementById('pgNumsTop').innerHTML='';
    if(typeof window.pintarBarra==='function') window.pintarBarra(0,0);
    if(typeof window.pintarVerMais==='function') window.pintarVerMais(0,0);
    return;
  }
  const totalPages=Math.ceil(src.length/porPagina());
  if(curPage>totalPages) curPage=totalPages;
  // 20/11/2026 (ganho 4): no celular a lista cresce no lugar ("Ver mais 10"); curPage = quantos blocos de 10 estão abertos.
  // No computador seguem as páginas de 20.
  const start=computador()?(curPage-1)*porPagina():0;
  const pageSrc=src.slice(start,curPage*porPagina());

  wrap.innerHTML=pageSrc.map((b,i)=>linhaBeat(b,start+i+1)).join('');

  // Barras sempre visíveis (contêm a busca); apenas botões somem com 1 página
  document.getElementById('pagination').style.display = 'flex';
  const hideNav = totalPages <= 1;
  ['pgPrev','pgNext','pgPrevTop','pgNextTop'].forEach(id=>{
    const el=document.getElementById(id);
    if(el) el.style.visibility = hideNav ? 'hidden' : 'visible';
  });
  document.getElementById('pgInfo').style.display    = hideNav ? 'none' : '';
  document.getElementById('pgInfoTop').style.display = hideNav ? 'none' : '';
  const infoText = `${src.length} BEAT${src.length!==1?'S':''}`;
  document.getElementById('pgInfo').textContent = infoText;
  document.getElementById('pgInfoTop').textContent = infoText;
  renderPageNums(totalPages);
  document.getElementById('pgPrev').disabled    = (curPage===1);
  document.getElementById('pgNext').disabled    = (curPage===totalPages);
  document.getElementById('pgPrevTop').disabled = (curPage===1);
  document.getElementById('pgNextTop').disabled = (curPage===totalPages);
  if(typeof window.pintarBarra==='function') window.pintarBarra(src.length,totalPages);
  if(typeof window.pintarVerMais==='function') window.pintarVerMais(src.length,pageSrc.length);
  setTimeout(bindPlayers,30);
}

// Paginação numerada: 1 … 6 [7] 8 … 14 — acesso direto a qualquer página
function renderPageNums(totalPages){
  const build=()=>{
    if(totalPages<=1) return '';
    let pages=[];
    if(totalPages<=7){ pages=Array.from({length:totalPages},(_,i)=>i+1); }
    else{
      pages=[1];
      if(curPage>3) pages.push('…');
      for(let p=Math.max(2,curPage-1);p<=Math.min(totalPages-1,curPage+1);p++) pages.push(p);
      if(curPage<totalPages-2) pages.push('…');
      pages.push(totalPages);
    }
    return pages.map(p=>p==='…'
      ?`<span class="pg-dots">…</span>`
      :`<button class="pg-num${p===curPage?' pg-cur':''}" onclick="gotoPage(${p})" aria-label="Página ${p}">${p}</button>`
    ).join('');
  };
  const html=build();
  document.getElementById('pgNums').innerHTML=html;
  document.getElementById('pgNumsTop').innerHTML=html;
}

function gotoPage(p){
  if(p===curPage) return;
  curPage=p;
  renderCards();
  document.getElementById('beats').scrollIntoView({behavior:'smooth',block:'start'});
}

// Sincroniza os botões dos cards sem re-render: adicionar/tirar do carrinho
// não recria os iframes, então o beat que estiver tocando segue tocando.
function syncBeatButtons(){
  if(typeof window.pintarPrecoPe==='function') window.pintarPrecoPe();
  if(typeof window.pintarHeroAdd==='function') window.pintarHeroAdd();
  document.querySelectorAll('#beatCards .preco').forEach(btn=>{
    const m=(btn.id||'').match(/^bb(\d+)$/); if(!m) return;
    const id=Number(m[1]);
    const inBeat=cart.some(c=>c.beatId===id&&c.stems===false);
    btn.classList.toggle('on',inBeat);
    btn.innerHTML=rotuloBotao(inBeat);
    const b=BEATS.find(x=>x.id===id);
    if(b) btn.setAttribute('aria-label',inBeat?b.name+' está no carrinho: abrir o carrinho':'Pôr '+b.name+' no carrinho');
  });
}

// Botão do beat na lista (11/10/2026): igual ao do player do rodapé. 1º toque põe no
// carrinho; já no carrinho, o toque abre o carrinho. Tirar fica só dentro do carrinho.
const escA=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
// 16/10/2026 (opção D do Bruno): com beat no carrinho, o botão dos outros já mostra quanto o
// próximo sai pelo Leve mais (R$119 riscado e "+ R$100"). Só mostra: a conta de verdade continua
// no aplicarLeveMais e no servidor.
function precoDoProximo(){
  const n=cart.filter(c=>c.type==='Beat'&&!c.stems).length;
  if(!n) return PRICE_BEAT;
  const p=totalDosBeats(n+1)-totalDosBeats(n);
  return p>0&&p<PRICE_BEAT?p:PRICE_BEAT;
}
function rotuloBotao(no){
  if(no) return ICO_OK+'<span class="rotulo">No carrinho</span><span class="ir" aria-hidden="true">›</span>';
  const p=precoDoProximo();
  return ICO_CART+(p<PRICE_BEAT?'<span class="rotulo lm-prox"><s>R$'+PRICE_BEAT+'</s>+ R$'+p+'</span>':'<span class="rotulo">R$'+PRICE_BEAT+'</span>');
}
function botaoBeat(id){
  if(cart.some(c=>c.beatId===id&&c.stems===false)){ openCart(); return; }
  toggleBeat(id,false);
}

// Player contínuo: pausa os outros ao dar play; ao terminar, toca o próximo.
// No fim da página, avança pra próxima e segue tocando (modo rádio).
// O scroll automático só acontece se o catálogo estiver visível: se o usuário
// estiver lendo outra seção (ou digitando no formulário), a página não pula.
function catalogVisible(){
  const el=document.getElementById('beats');
  if(!el) return false;
  const r=el.getBoundingClientRect();
  return r.top<window.innerHeight && r.bottom>0;
}
let autoPlayFirst=false;
let luckyPlayId=null; // beat sorteado pelo "Estou com sorte"
function bindPlayers(){
  // Não existe mais iframe pra ligar. Depois de cada render eu só repinto o
  // estado do player e resolvo o que ficou pendente: página nova em modo rádio
  // e o beat sorteado no "Estou com sorte".
  if(typeof window.repintarPlayer==='function') window.repintarPlayer();
  if(autoPlayFirst){
    autoPlayFirst=false;
    var primeiro=document.querySelector('#beatCards .item');
    if(primeiro){
      if(catalogVisible()) primeiro.scrollIntoView({behavior:'smooth',block:'center'});
      setTimeout(function(){ window.tocarBeat(primeiro.dataset.bid); },300);
    }
  }
  if(luckyPlayId!==null){
    var alvo=luckyPlayId; luckyPlayId=null;
    setTimeout(function(){ window.tocarBeat(alvo); },200);
  }
}

// Sorteia um beat disponível (respeita o filtro de gênero ativo) e toca
function feelingLucky(){
  const pool=(curFilt==='todos'?BEATS:BEATS.filter(b=>b.genre===curFilt)).filter(b=>!b.sold);
  if(pool.length===0){ showToast('Nenhum beat disponível neste filtro.'); return; }
  const pick=pool[Math.floor(Math.random()*pool.length)];
  // limpa a busca pra garantir que o sorteado esteja na lista
  beatQuery='';
  const st=document.getElementById('beatSearchTop');
  const sb=document.getElementById('beatSearchBottom');
  if(st) st.value=''; if(sb) sb.value='';
  // recalcula a lista na mesma ordem do renderCards pra achar a página do sorteado
  let src=curFilt==='todos'?BEATS.slice():BEATS.filter(b=>b.genre===curFilt);
  if(showAvailOnly) src=src.filter(b=>!b.sold);
  ordenarBeats(src);
  const idx=src.findIndex(b=>b.id===pick.id);
  curPage=Math.floor(idx/porPagina())+1;
  luckyPlayId=pick.id;
  renderCards();
  // Scroll + destaque imediatos (independem do player carregar; o play vem no bindPlayers)
  setTimeout(()=>{
    const card=document.querySelector(`#beatCards .item[data-bid="${pick.id}"]`);
    if(card){
      card.scrollIntoView({behavior:'smooth',block:'center'});
      card.classList.add('lucky-hit');
      setTimeout(()=>card.classList.remove('lucky-hit'),2800);
    }
  },120);
  showToast(`✦ Na sorte: "${pick.name}"`);
}

// Schema.org: catálogo como lista de produtos (SEO). Desde 03/10/2026 cada beat leva a
// capa da beat tape dele (quando a vitrine responde, a lista é refeita com as capas).
window.__ldCatalogo=(function(){
  const SITE_IMAGE="https://caramujorecords.com.br/og-image.png";
  const GENRE_LABEL={trap:'trap',boombap:'boom bap',plug:'plug',hoodtrap:'hood trap',experimental:'experimental',hard:'hard',detroit:'detroit',drumless:'drumless',funk:'funk',pluggnb:'plugg&b',bounce:'bounce',nomelody:'no melody',drill:'drill'};
  const imagem=(b)=>{ const f=(window.__VIT||{})[String(b.id)]; const c=f&&(f.capaF||f.capaG); return c ? (/^https?:/.test(c)?c:'https://caramujorecords.com.br'+c) : SITE_IMAGE; };
  // cada beat tem a página dele desde 03/10/2026 (/beat/<nome>): o Google liga o item a ela
  const pagina=(b)=>'https://caramujorecords.com.br/beat/'+String(b.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  let tag=null;
  return function monta(){
  const ld={"@context":"https://schema.org","@type":"ItemList","name":"Catálogo de beats — Caramujo Records",
    "itemListElement":BEATS.map((b,i)=>({"@type":"ListItem","position":i+1,
      "item":{"@type":"Product","name":b.name,"url":pagina(b),
        "image":imagem(b),
        "description":`Beat ${GENRE_LABEL[b.genre]||b.genre}, ${b.bpm} BPM, tom ${b.key}. Produzido por @rideblan33 (Caramujo Records). Licença exclusiva: a faixa sai do catálogo assim que é vendida.`,
        "brand":{"@type":"Brand","name":"Caramujo Records"},
        "offers":{"@type":"Offer","priceCurrency":"BRL","price":PRICE_BEAT,
          "availability":b.sold?"https://schema.org/SoldOut":"https://schema.org/InStock",
          "hasMerchantReturnPolicy":{"@type":"MerchantReturnPolicy",
            "returnPolicyCategory":"https://schema.org/MerchantReturnNotPermitted",
            "applicableCountry":"BR"},
          "shippingDetails":{"@type":"OfferShippingDetails",
            "shippingRate":{"@type":"MonetaryAmount","value":"0","currency":"BRL"},
            "shippingDestination":{"@type":"DefinedRegion","addressCountry":"BR"},
            "deliveryTime":{"@type":"ShippingDeliveryTime",
              "handlingTime":{"@type":"QuantitativeValue","minValue":0,"maxValue":0,"unitCode":"DAY"},
              "transitTime":{"@type":"QuantitativeValue","minValue":0,"maxValue":1,"unitCode":"DAY"}}}}}}))};
  if(!tag){ tag=document.createElement('script'); tag.type='application/ld+json'; tag.id='ldCatalogo'; document.head.appendChild(tag); }
  tag.textContent=JSON.stringify(ld);
  };
})();
// as duas chamadas que rodam na abertura ficam protegidas (10/10/2026): antes este bloco era um
// script separado; se uma delas quebrar, o resto do arquivo (menu, carrinho, checkout) segue rodando
try{ window.__ldCatalogo(); }catch(e){ setTimeout(function(){ throw e; }); }

function changePage(dir,doScroll=true){
  curPage+=dir;
  renderCards();
  if(doScroll) document.getElementById('beats').scrollIntoView({behavior:'smooth',block:'start'});
}

function normalizeStr(s){ return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(); }

/* BUSCA POR NOME, GÊNERO, BPM E TOM (27/10/2026, pedido do Bruno): "trap 140", "Dm", "boom bap",
   "ré menor", "130-140". Cada palavra precisa bater em alguma coisa do beat (nome, gênero, BPM com
   3 de folga ou tom); o nome inteiro digitado também vale ("fundo do fundo"). Tom casa pela nota:
   C#m acha Dbm. Letra solta (a, e, d) só procura no nome. */
var BUSCA_NOTA={c:0,'c#':1,db:1,d:2,'d#':3,eb:3,e:4,f:5,'f#':6,gb:6,g:7,'g#':8,ab:8,a:9,'a#':10,bb:10,b:11};
var BUSCA_PT={'do':'c','re':'d','mi':'e','fa':'f','sol':'g','la':'a','si':'b'};
var BUSCA_FORA={de:1,da:1,em:1,com:1,bpm:1,bpms:1,tom:1,beat:1,beats:1,type:1,e:1};
function buscaTom(t){
  var m=/^([a-g])(#|b)?(m|min|minor|maj|major)?$/.exec(t);
  if(!m||(!m[2]&&!m[3])) return null;
  var pc=BUSCA_NOTA[m[1]+(m[2]||'')]; if(pc==null) return null;
  return {pc:pc, q:m[3]?(m[3].charAt(0)==='m'&&m[3].indexOf('maj')!==0?'m':'M'):''};
}
function tomDoBeat(k){
  var t=buscaTom(normalizeStr(String(k||'')).replace(/\s+/g,'')); if(t) return t;
  var m=/^([a-g])(#|b)?$/.exec(normalizeStr(String(k||'')).trim()); // "C" = dó maior
  return m&&BUSCA_NOTA[m[1]+(m[2]||'')]!=null?{pc:BUSCA_NOTA[m[1]+(m[2]||'')],q:'M'}:null;
}
var _busca={q:null,ts:null};
function lerBusca(q){
  if(_busca.q===q) return _busca.ts;
  var s=' '+q.replace(/[\/,;+]+/g,' ').replace(/\s+/g,' ')+' ';
  // tom em português: "re menor", "fa sustenido maior", "si bemol menor"
  s=s.replace(/ (do|re|mi|fa|sol|la|si) ?(sustenido|#|bemol)? (menor|maior|m) /g,function(_,n,a,q2){
    return ' '+BUSCA_PT[n]+(a?(a==='bemol'?'b':'#'):'')+(q2==='maior'?'maj':'m')+' ';});
  // gênero com espaço ou sem: "boom bap", "hood trap", "no melody", "boombap"
  var gs=[]; for(var g in GENRE_LABELS){ gs.push([g,normalizeStr(GENRE_LABELS[g])]); }
  gs.sort(function(x,y){return y[1].length-x[1].length;});
  gs.forEach(function(x){
    [x[1],x[1].replace(/\s+/g,''),x[1].replace(/\s+/g,'-'),x[0]].forEach(function(v){
      s=s.split(' '+v+' ').join(' §'+x[0]+' ');
    });
  });
  var ts=[];
  s.trim().split(' ').forEach(function(t){
    if(!t||BUSCA_FORA[t]) return;
    if(t.charAt(0)==='§'){ ts.push({g:t.slice(1)}); return; }
    var r=/^(\d{2,3})-(\d{2,3})$/.exec(t);
    if(r){ ts.push({txt:t,de:Math.min(+r[1],+r[2]),ate:Math.max(+r[1],+r[2])}); return; }
    var n=/^(\d{2,3})(bpm)?$/.exec(t);
    var o={txt:n?n[1]:t};
    if(n&&+n[1]>=40&&+n[1]<=300) o.bpm=+n[1];
    var k=buscaTom(t); if(k) o.tom=k;
    ts.push(o);
  });
  _busca={q:q,ts:ts};
  return ts;
}
function casaBusca(b){
  var nome=normalizeStr(String(b.name||''));
  if(nome.indexOf(beatQuery)>-1) return true;
  var ts=lerBusca(beatQuery); if(!ts.length) return true;
  var bpm=Number(b.bpm)||0, tb=null, achouTom=false;
  return ts.every(function(t){
    if(t.g) return b.genre===t.g;
    if(t.de) return bpm>=t.de&&bpm<=t.ate;
    if(t.txt&&nome.indexOf(t.txt)>-1) return true;
    if(t.bpm&&bpm&&Math.abs(bpm-t.bpm)<=3) return true;
    if(t.tom){ if(!achouTom){tb=tomDoBeat(b.key);achouTom=true;} if(tb&&tb.pc===t.tom.pc&&(!t.tom.q||t.tom.q===tb.q)) return true; }
    return false;
  });
}
function searchBeats(query){
  beatQuery = normalizeStr(query.trim());
  curPage = 1;
  // sincroniza os dois campos
  const top=document.getElementById('beatSearchTop');
  const bot=document.getElementById('beatSearchBottom');
  if(top && top.value!==query) top.value=query;
  if(bot && bot.value!==query) bot.value=query;
  renderCards();
}

/* ── CART ────────────────────────────────────────── */
let cartOpenedOnce=false; // abre o painel só na 1ª adição; depois, toast

function openCart(){
  document.getElementById('cartPanel').classList.add('open');
  document.getElementById('overlay').classList.add('on');
}

// 1ª adição: abre o carrinho (confirma que funcionou e mostra o upsell).
// Das seguintes em diante: toast + pulso no botão, sem sequestrar a tela.
function confirmAdd(label){
  if(!cartOpenedOnce){ cartOpenedOnce=true; openCart(); }
  else showToast(`✓ ${label} no carrinho`);
}

// 12/11/2026 (ok do Bruno): o produto "beat + stems" saiu do site em 11/10 e o código dele saiu daqui. O item do
// carrinho segue com stems:false porque a tape, a página do beat e o servidor leem esse campo.
function toggleBeat(beatId){
  const beat=BEATS.find(b=>b.id===beatId);
  const existing=cart.findIndex(c=>c.beatId===beatId&&c.stems===false);
  if(existing===-1){
    // Verifica se o beat já está reservado em algum pacote no carrinho
    const inPkg=cart
      .filter(c=>c.type==='Pacote'&&c.pkgBeats)
      .flatMap(c=>c.pkgBeats.flat())
      .some(b=>Number(b.id)===Number(beatId));
    if(inPkg){
      showToast(`"${beat.name}" já está reservado em um pacote no carrinho.`);
      return;
    }
    cart.push({id:Date.now(),beatId:beat.id,name:beat.name,price:PRICE_BEAT,orig:PRICE_BEAT,type:'Beat',stems:false});
    updateCart(); syncBeatButtons();
    piscar(document.getElementById('bb'+beat.id));
    piscar(document.getElementById('navCart'));
    confirmAdd(`"${beat.name}"`);
  } else {
    cart.splice(existing,1);
    updateCart(); syncBeatButtons();
  }
  const cb=document.querySelector('.cart-btn');
  cb.style.transform='scale(1.07)';setTimeout(()=>{cb.style.transform='';},200);
}

// 12/10/2026: a seção Pacotes e o seletor de beats do pacote saíram (o desconto é por quantidade,
// faixa "Leve mais, pague menos" em cima da lista e régua no carrinho). Carrinho guardado com
// pacote volta como os beats dele (restaurar).

function addSvc(name,unitPrice){
  const existing=cart.find(c=>c.name===name&&c.type==='Servico');
  if(existing){
    existing.qty++;
    existing.price=existing.unitPrice*existing.qty;
  } else {
    cart.push({id:Date.now(),name,price:unitPrice,unitPrice,type:'Servico',qty:1,beatId:null,stems:false});
  }
  updateCart();
  confirmAdd(name);
}

function changeQty(id,delta){
  const item=cart.find(c=>c.id===id);
  if(!item) return;
  item.qty=Math.max(1,item.qty+delta);
  item.price=item.unitPrice*item.qty;
  updateCart();
}

function removeItem(id){
  cart=cart.filter(c=>c.id!==id);
  updateCart();renderCards();
}

function clearCart(){
  cart=[];
  // Limpa cupom aplicado
  activeCoupon=null;
  const inp=document.getElementById('cpCouponInput');
  if(inp) inp.value='';
  showCouponMsg('','');
  updateCart();renderCards();
}

/* ── COUPON SYSTEM ───────────────────────────────── */
// Os códigos e limites vivem no servidor (functions/coupons.json).
// O front só envia o código digitado pra /api/validate-coupon.
let activeCoupon = null; // { code, pct?, fixedPrice? }

/* ── LEVE MAIS, PAGUE MENOS (11/10/2026; curva nova em 17/10/2026) ─────────────────────────
   Desconto por quantidade de beats, sozinho no carrinho. Desde 17/10: o 1º R$119, o 2º R$99 e do
   3º em diante R$79 cada (LEVE_MAIS={'2':218,'3':297,'+':79} no index.html: '+' = quanto soma cada
   beat depois do último degrau). O servidor refaz a mesma conta com a mesma tabela. No carrinho,
   cada beat mostra o preço cheio riscado e o que ele custa a mais (119, 99, 79, 79…). */
function totalDosBeats(n){
  if(n<=0) return 0;
  if(n===1) return PRICE_BEAT;
  const t=(typeof LEVE_MAIS==='object'&&LEVE_MAIS)||{};
  if(t[String(n)]) return t[String(n)];
  if(t['+']){
    let k=0; Object.keys(t).forEach(x=>{ if(/^\d+$/.test(x)&&Number(x)<n&&Number(x)>k) k=Number(x); });
    return (k?t[String(k)]:PRICE_BEAT)+(n-(k||1))*t['+'];
  }
  let cada=0, desde=0;
  Object.keys(t).forEach(k=>{ const m=k.match(/^(\d+)\+$/); if(m&&n>=Number(m[1])&&Number(m[1])>desde){ desde=Number(m[1]); cada=t[k]; } });
  return cada ? cada*n : PRICE_BEAT*n;
}
function precosDosBeats(n){
  const out=[];
  // curva por beat a mais: cada beat mostra o que ele soma (119, 99, 79…)
  const t=(typeof LEVE_MAIS==='object'&&LEVE_MAIS)||{};
  if(n<=3||t['+']){ for(let i=1;i<=n;i++) out.push(totalDosBeats(i)-totalDosBeats(i-1)); return out; }
  const tot=totalDosBeats(n), cada=Math.floor(tot/n);
  for(let i=0;i<n;i++) out.push(i<n-1?cada:tot-cada*(n-1));
  return out;
}
// Tabela do "Leve 2 ou mais e pague menos" (16/10/2026, opção B): de 1 a 5 beats, sempre o total
// (4 e 5 também, pedido do Bruno) com o % off; embaixo, quanto sai cada beat do 6º em diante.
function pintarLeveMais(){
  const el=document.getElementById('lmTab'); if(!el||el.dataset.ok) return;
  const T=n=>totalDosBeats(n);
  const linhas=[1,2,3,4,5].map(n=>{
    const off=Math.round((1-T(n)/(PRICE_BEAT*n))*100);
    return `<div class="lm-l"><span>${n} ${n===1?'beat':'beats'}</span><span>R$${T(n)}${off>0?` <i>${off}% off</i>`:''}</span></div>`;
  }).join('');
  const seis=T(6)-T(5), LM=(typeof LEVE_MAIS==='object'&&LEVE_MAIS)||{};
  // 17/10/2026: com a curva por beat a mais, o pé conta a regra inteira
  const regra=LM['+']?`O 2º sai por R$${T(2)-T(1)} e do 3º em diante, R$${T(3)-T(2)} cada. `:(seis>0&&seis<PRICE_BEAT?`Do 6º em diante, R$${seis} cada. `:'');
  const pe=regra+'O desconto entra sozinho no carrinho, e o cupom da lista vale em cima.';
  el.innerHTML=linhas+`<p class="lm-pe">${pe}</p>`; el.dataset.ok='1';
}
try{ pintarLeveMais(); }catch(e){ setTimeout(function(){ throw e; }); }
function aplicarLeveMais(){
  const beats=cart.filter(c=>c.type==='Beat'&&!c.stems);
  const p=precosDosBeats(beats.length);
  beats.forEach((c,i)=>{ c.orig=PRICE_BEAT; c.price=p[i]; });
}
function descontoLeveMais(){
  const beats=cart.filter(c=>c.type==='Beat'&&!c.stems);
  return beats.length*PRICE_BEAT-totalDosBeats(beats.length);
}

// PIX com desconto (17/10/2026): PIX_OFF no index.html (5%); o servidor cobra igual (valorPix)
function pixOff(){ return (typeof PIX_OFF==='number'&&PIX_OFF>0)?PIX_OFF:0; }
function valorPix(total){ const o=pixOff(); return o?Math.round(total*(100-o))/100:total; }
function reais(v){ return Number.isInteger(v)?String(v):v.toFixed(2).replace('.',','); }
// De onde veio quem compra (17/10/2026): a visita desta aba (cr_origem, o mesmo do funil) e a
// 1ª visita do aparelho (cr_primeira, 90 dias). Vai junto do pagamento; o servidor guarda.
function origemCompra(){
  let visita=null, primeira=null;
  try{ visita=sessionStorage.getItem('cr_origem'); }catch(_){}
  try{ const p=JSON.parse(localStorage.getItem('cr_primeira')||'null'); if(p&&p.o&&Date.now()-p.t<90*864e5) primeira=p.o; }catch(_){}
  return { visita: visita||null, primeira: primeira||visita||null };
}
function calcDiscount(subtotal) {
  if (!activeCoupon) return 0;
  if (activeCoupon.fixedPrice !== undefined && activeCoupon.fixedPrice !== null) return Math.max(0, subtotal - activeCoupon.fixedPrice);
  // cupom só dos beats (o da lista, 11/10/2026): a % sobre os beats, já com o Leve mais
  if (activeCoupon.escopo === 'beats') return Math.round(totalDosBeats(cart.filter(c=>c.type==='Beat'&&!c.stems).length) * activeCoupon.pct / 100);
  return Math.round(subtotal * activeCoupon.pct / 100);
}

async function applyCoupon() {
  const input = document.getElementById('cpCouponInput');
  const btn = document.getElementById('cpCouponBtn');
  const code = input.value.trim().toUpperCase();
  if (!code) { showCouponMsg('Digite um cupom.', false); return; }
  btn.disabled = true; btn.textContent = '...';
  try {
    const r = await fetch('/api/validate-coupon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const d = await r.json();
    if (!d.valid) {
      activeCoupon = null;
      showCouponMsg(d.reason === 'expired' ? 'Cupom expirado.' : 'Cupom inválido.', false);
      updateCart();
      return;
    }
    activeCoupon = { code, pct: d.pct, fixedPrice: d.fixedPrice, escopo: d.escopo || null };
    const label = (d.fixedPrice !== undefined && d.fixedPrice !== null) ? `preço fixo R$${d.fixedPrice}!` : d.escopo === 'beats' ? `${d.pct}% nos beats do catálogo!` : `${d.pct}% de desconto!`;
    showCouponMsg(`✓ ${code} aplicado — ${label}`, true);
    updateCart();
  } catch (e) {
    showCouponMsg('Não deu pra validar agora. Tenta de novo em instantes.', false);
  } finally {
    btn.disabled = false; btn.textContent = 'APLICAR';
  }
}

function removeCoupon() {
  activeCoupon = null;
  document.getElementById('cpCouponInput').value = '';
  document.getElementById('cpCouponMsg').textContent = '';
  document.getElementById('cpCouponMsg').className = 'cp-coupon-msg';
  updateCart();
}

function showCouponMsg(text, ok) {
  const msg = document.getElementById('cpCouponMsg');
  msg.textContent = text;
  msg.className = 'cp-coupon-msg ' + (ok ? 'ok' : 'err');
}

// piscada curta: no celular o carrinho fica lá em cima, então o item tem que
// dar um sinal de que entrou.
function piscar(el){
  if(!el) return;
  el.classList.remove('piscou');
  void el.offsetWidth;                 // reinicia a animação se clicar de novo
  el.classList.add('piscou');
  setTimeout(function(){ el.classList.remove('piscou'); }, 700);
}

// o carrinho vazio mora no index.html ("Já comprou aqui?", 29/12/2026): guardo pra repor quando esvaziar
const CP_VAZIO=document.getElementById('cpBody').innerHTML;
function updateCart(){
  // Badge conta unidades (pacote de 3 + 2 mixagens = 5), não linhas do carrinho
  const units=cart.reduce((s,c)=>s+(c.qty||1),0);
  document.getElementById('cartN').textContent=units;
  document.getElementById('cartBtn').classList.toggle('has-items',cart.length>0);
  // no celular o carrinho mora no topo: a bolha flutuante tapava os botões de preço
  var nc=document.getElementById('navCart'), nn=document.getElementById('cartNTopo');
  if(nn) nn.textContent=units;
  if(nc) nc.classList.toggle('has-items',cart.length>0);
  aplicarLeveMais(); const subtotal=cart.reduce((s,c)=>s+c.price,0);
  const discount=calcDiscount(subtotal);
  const total=subtotal - discount;
  const totEl=document.getElementById('cpTot');
  // a conta embaixo (11/10/2026): preço cheio, desconto dos beats, cupom e o total
  const qtdOff=descontoLeveMais(), nBeats=cart.filter(c=>c.type==='Beat'&&!c.stems).length;
  const conta=document.getElementById('cpConta');
  if(conta){
    const linhas=[];
    if(qtdOff>0||discount>0) linhas.push(`<div class="cp-l"><span>Total sem desconto</span><span>R$${subtotal+qtdOff}</span></div>`);
    if(qtdOff>0) linhas.push(`<div class="cp-l off"><span>Desconto · ${nBeats} beats</span><span>−R$${qtdOff}</span></div>`);
    if(discount>0) linhas.push(`<div class="cp-l off"><span>Cupom ${activeCoupon&&activeCoupon.code?activeCoupon.code:''}</span><span>−R$${discount}</span></div>`);
    conta.innerHTML=linhas.join('');
    conta.hidden=!linhas.length;
  }
  totEl.textContent=`R$ ${total}`;
  const parc=document.getElementById('cpParc');
  if(parc) parc.innerHTML = pixOff()&&total>0 ? `No PIX <b>R$ ${reais(valorPix(total))}</b> (${pixOff()}% off) ou cartão em até 12x` : 'PIX ou cartão em até 12x';
  const pb=document.getElementById('cpBody');
  document.getElementById('cartPanel').classList.toggle('vazio',!cart.length);
  if(cart.length===0){
    if(!pb.querySelector('.cp-empty')) pb.innerHTML=CP_VAZIO;   // já vazio: não apaga o e-mail que a pessoa digitou
    return;
  }
  pb.innerHTML=cart.map(c=>`
    <div class="ci">
      <div style="flex:1;min-width:0;">
        <div class="ci-n">${(c.type==='Servico'||c.type==='Pacote')&&c.qty>1?`${c.name} ×${c.qty}`:c.name}</div>
        ${c.type==='Pacote'&&c.pkgBeats?`<div class="ci-t" style="line-height:1.6;">${c.pkgBeats.map((g,i)=>g.map(b=>b.name).join(', ')).join(' · ')}</div>`:`<div class="ci-t">${c.type}</div>`}
      </div>
      <div style="display:flex;align-items:center">
        ${c.type==='Servico'?`
          <div class="ci-qty">
            <button class="ci-qty-btn" onclick="changeQty(${c.id},-1)">−</button>
            <div class="ci-qty-n">${c.qty}</div>
            <button class="ci-qty-btn" onclick="changeQty(${c.id},1)">+</button>
          </div>`:''
        }
        <span class="ci-p">${c.type==='Beat'&&c.orig&&c.orig>c.price?`<s>R$${c.orig}</s> `:''}R$${c.price}</span>
        <button class="ci-rm" onclick="removeItem(${c.id})">✕</button>
      </div>
    </div>`).join('');

  // Upsell: sempre mostrar o próximo degrau de custo-benefício
  const ups=[];

  // — beats: régua do Leve mais, pague menos (12/10/2026, opção C) —
  let regua='';
  if(nBeats>=1){
    const T=n=>totalDosBeats(n), prox=nBeats+1, cada=n=>T(n)/n;
    let msg;
    const LM=(typeof LEVE_MAIS==='object'&&LEVE_MAIS)||{}, mais=T(prox)-T(nBeats);
    // 17/10/2026: curva por beat a mais (o 2º R$99, do 3º em diante R$79)
    if(LM['+']){
      if(nBeats===1) msg=`Põe mais 1 beat e o 2º sai por <b>R$${mais}</b>. Do 3º em diante, R$${T(3)-T(2)} cada.`;
      else msg=`Cada beat a mais sai por <b>R$${mais}</b>.`;
    }
    else if(nBeats>=5||!(cada(prox)<cada(nBeats))) msg=`Você chegou no menor preço: <b>R$${Math.round(cada(nBeats))}</b> cada beat.`;
    else if(prox>=4&&T(prox)%prox===0) msg=`Põe mais 1 e os ${prox} saem por <b>R$${T(prox)/prox}</b> cada (R$${T(prox)}).`;
    else msg=`Põe mais 1 beat e o ${prox}º sai por <b>R$${T(prox)-T(nBeats)}</b>.`;
    if(!LM['+']&&nBeats<=2&&T(4)%4===0) msg+=` Com 4, cada um sai por R$${T(4)/4}; com 5 ou mais, R$${Math.round(cada(5))}.`;
    const seg=[1,2,3,4,5].map(k=>`<i${k<=nBeats?' class="on"':''}></i>`).join('');
    const num=[1,2,3,4,5].map(k=>`<span${k<=nBeats?' class="on"':''}>${k===5&&!LM['+']?'5+':k} · ${T(k)}</span>`).join('');
    regua=`<div class="lm-reg" id="lmRegua"><p>${msg}</p><div class="lm-bar" aria-hidden="true">${seg}</div><div class="lm-num" aria-hidden="true">${num}</div></div>`;
  }

  // 14/11/2026: o aviso de combo saiu junto com a Mixagem e a Masterização avulsas (ficou só o Mix & Master)

  if(regua) pb.innerHTML+=regua;
  ups.forEach(u=>{
    pb.innerHTML+=`<div class="cp-upsell"><span class="cp-upsell-tag">melhor custo-benefício</span>${u.msg}<a class="cp-upsell-link" href="${u.href}" onclick="closeAll()">${u.cta}</a></div>`;
  });
}


function addMoreItems(){ toggleCart(); }

function toggleCart(){
  const panel=document.getElementById('cartPanel');
  const ov=document.getElementById('overlay');
  panel.classList.toggle('open');
  ov.classList.toggle('on');
}

function closeAll(){
  document.getElementById('cartPanel').classList.remove('open');
  document.getElementById('overlay').classList.remove('on');
}

/* ── CHECKOUT FLOW ───────────────────────────────── */
function openCheckout(){
  carregarMP().catch(function(){});
  if(cart.length===0){
    showToast('Adicione pelo menos um item ao carrinho.');
    return;
  }
  aplicarLeveMais(); const subtotal=cart.reduce((s,c)=>s+c.price,0);
  const discount=calcDiscount(subtotal);
  const total=subtotal - discount;
  const unitsCk=cart.reduce((s,c)=>s+(c.qty||1),0);
  const items=cart.map(c=>c.qty&&c.qty>1?`${c.name} x${c.qty}`:c.name).join(', ');
  const discountStr=discount>0?` (${activeCoupon.code} ${(activeCoupon.fixedPrice!==undefined&&activeCoupon.fixedPrice!==null)?`→ R$${activeCoupon.fixedPrice}`:`-${activeCoupon.pct}%`})`:'';
  document.getElementById('mpModalSub').textContent=`${unitsCk} ite${unitsCk===1?'m':'ns'} · R$ ${total}${discountStr}`;
  document.getElementById('mpStep1').style.display='block';
  document.getElementById('mpStep2').style.display='none';
  document.getElementById('mpStep3').style.display='none';
  document.getElementById('mpEmail').value='';
  document.getElementById('mpArtist').value='';
  document.getElementById('mpName').value='';
  document.getElementById('mpCpf').value='';
  document.getElementById('mpEmailErr').textContent='';
  document.getElementById('mpArtistErr').textContent='';
  document.getElementById('mpCpfErr').textContent='';
  document.getElementById('mpTermsCheck').checked=false;
  document.getElementById('mpTermsErr').textContent='';
  document.querySelector('.mp-terms-box').classList.remove('error');
  contractPdfData = null;
  document.getElementById('mpContractDownload').style.display='none';
  document.getElementById('mpPixPending').style.display='none';
  document.getElementById('mpPixConfirmed').style.display='none';
  document.getElementById('mpPixStatusText').textContent='Aguardando pagamento…';
  document.getElementById('mpPixStatusDot').style.background='var(--rust)';
  if(pixPollingTimer){clearTimeout(pixPollingTimer);pixPollingTimer=null;}
  const errBox = document.getElementById('mpBrickError');
  if(errBox) errBox.style.display='none';
  document.getElementById('overlay').classList.add('on');
  document.getElementById('mpModal').classList.add('open');
  closeAll();
}

function closeCheckout(){
  document.getElementById('mpModal').classList.remove('open');
  document.getElementById('overlay').classList.remove('on');
  if(brickController){try{brickController.unmount();}catch(e){}brickController=null;}
  if(pixPollingTimer){clearTimeout(pixPollingTimer);pixPollingTimer=null;}
}

function mpValidateEmail(){
  const v=document.getElementById('mpEmail').value;
  const ok=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  document.getElementById('mpEmailErr').textContent=v&&!ok?'Email inválido':'';
  return ok;
}

function mpMaskCpf(el){
  let v=el.value.replace(/\D/g,'').slice(0,11);
  if(v.length>9) v=v.replace(/(\d{3})(\d{3})(\d{3})(\d{0,2})/,'$1.$2.$3-$4');
  else if(v.length>6) v=v.replace(/(\d{3})(\d{3})(\d{0,3})/,'$1.$2.$3');
  else if(v.length>3) v=v.replace(/(\d{3})(\d{0,3})/,'$1.$2');
  el.value=v;
}

function mpValidateCpf(){
  const raw=document.getElementById('mpCpf').value.replace(/\D/g,'');
  const ok=raw.length===11;
  document.getElementById('mpCpfErr').textContent=raw.length>0&&!ok?'CPF incompleto':'';
  return ok;
}

function mpToggleTerms(){
  if(document.getElementById('mpTermsCheck').checked){
    document.querySelector('.mp-terms-box').classList.remove('error');
    document.getElementById('mpTermsErr').textContent='';
  }
}

// Recado do servidor no pagamento (25/09/2026), na mesma caixa dos erros do cartão.
function avisoPagamento(msg){
  try{
    let box=document.getElementById('mpBrickError');
    if(!box){
      box=document.createElement('div'); box.id='mpBrickError';
      box.style.cssText='margin:-.5rem 0 .8rem;padding:.7rem 1rem;background:var(--mole);border:1px solid var(--wire);border-left:3px solid var(--blood);color:var(--bone);font-size:.74rem;font-family:"IBM Plex Mono",monospace;line-height:1.5;';
      const c=document.getElementById('mpBrickContainer'); if(!c) return; c.before(box);
    }
    box.textContent=msg; box.style.display='block';
    clearTimeout(box._t); box._t=setTimeout(()=>{ box.style.display='none'; },12000);
  }catch(_){}
}

async function goToPayment(){
  const emailOk=mpValidateEmail();
  const cpfOk=mpValidateCpf();
  const name=document.getElementById('mpName').value.trim();
  const artistName=document.getElementById('mpArtist').value.trim();
  const termsChecked=document.getElementById('mpTermsCheck').checked;

  if(!emailOk){document.getElementById('mpEmailErr').textContent='Informe um email válido.';return;}
  if(!artistName){document.getElementById('mpArtist').focus();document.getElementById('mpArtist').style.borderColor='var(--fire)';setTimeout(()=>{document.getElementById('mpArtist').style.borderColor='';},2000);document.getElementById('mpArtistErr').textContent='Informe seu nome artístico.';return;}
  if(!name){document.getElementById('mpName').focus();document.getElementById('mpName').style.borderColor='var(--fire)';setTimeout(()=>{document.getElementById('mpName').style.borderColor='';},2000);showModalErr('Informe seu nome completo.');return;}
  if(!cpfOk){document.getElementById('mpCpfErr').textContent='Informe o CPF completo.';return;}
  if(!termsChecked){
    const box=document.querySelector('.mp-terms-box');
    box.classList.add('error');
    // 11/10/2026: o aviso diz o que fazer (antes: "Você precisa aceitar os termos", pequeno e solto)
    document.getElementById('mpTermsErr').textContent='Falta um passo: marque a caixa acima pra confirmar que você leu e aceita os Termos de Licença. Aí é só tocar em CONTINUAR de novo.';
    box.scrollIntoView({behavior:'smooth',block:'center'});
    try{ document.getElementById('mpTermsCheck').focus({preventScroll:true}); }catch(_){}
    return;
  }
  const btn=document.getElementById('mpStep1Btn');
  btn.disabled=true;btn.textContent='CARREGANDO...';

  try{
    // init MP SDK
    if(!mp){ await carregarMP(); mp=new MercadoPago(MP_PUBLIC_KEY,{locale:'pt-BR'}); }

    document.getElementById('mpStep1').style.display='none';
    document.getElementById('mpStep2').style.display='block';

    // Limpar container e remover controller anterior se existir
    if(brickController){
      try{ await brickController.unmount(); }catch(e){}
      brickController=null;
    }
    const container=document.getElementById('mpBrickContainer');
    container.innerHTML='<div style="padding:2rem;text-align:center;color:var(--fosco);font-size:.75rem;letter-spacing:.1em;">CARREGANDO PAGAMENTO…</div>';

    // Aguardar container estar visível no DOM
    await new Promise(r=>setTimeout(r,300));

    aplicarLeveMais(); const subtotalPay=cart.reduce((s,c)=>s+c.price,0);
    const discountPay=calcDiscount(subtotalPay);
    const total=subtotalPay - discountPay;
    const itemsDesc=cart.map(c=>c.qty&&c.qty>1?`${c.name} x${c.qty}`:c.name).join(' + ');
    const av=document.getElementById('mpPixAviso');
    if(av){ av.hidden=!pixOff(); if(pixOff()) av.innerHTML=`No PIX sai por <b>R$ ${reais(valorPix(total))}</b> (${pixOff()}% off). No cartão, R$ ${reais(total)} em até 12x.`; }
    const email=document.getElementById('mpEmail').value.trim();
    const cpf=document.getElementById('mpCpf').value.replace(/\D/g,'');

    // Limpar container antes de montar o Brick
    container.innerHTML='';

    const bricksBuilder=mp.bricks();
    brickController=await bricksBuilder.create('payment','mpBrickContainer',{
      initialization:{
        amount:total,
        payer:{email,firstName:name.split(' ')[0],lastName:name.split(' ').slice(1).join(' ')||'-',identification:{type:'CPF',number:cpf}},
      },
      customization:{
        paymentMethods:{
          bankTransfer:'all',
          creditCard:'all',
          maxInstallments:12,
          defaultPaymentTypeId:'bank_transfer',
        },
        texts:{
          emailSectionTitle:'Confirme seu e-mail',
          email:{label:'E-mail', placeholder:'seu@email.com'},
          cardholderName:{label:'Nome do titular como aparece no cartão', placeholder:'Nome Sobrenome'},
          bankTransfer:{
            emailSectionTitle:'Confirme seu e-mail',
            emailSectionDescription:' ',
            emailInputLabel:' ',
          },
        },
        visual:{
          style:{
            theme:'dark',
            customVariables:{
              // paleta da casa (03/10/2026; antes vermelho/laranja da paleta antiga).
              // errorColor fica o do Mercado Pago: o blood some no fundo escuro.
              baseColor:'#b98f5e',
              baseColorFirstVariant:'#c3a074',
              baseColorSecondVariant:'#A87B4A',
              outlinePrimaryColor:'#b98f5e',
              outlineSecondaryColor:'#332c22',
              buttonTextColor:'#14110d',
              textPrimaryColor:'#E8E0CF',
              textSecondaryColor:'#b89e72',
              inputBackgroundColor:'#221e18',
              formBackgroundColor:'#1A1815',
              fontSizeExtraSmall:'11px',
              fontSizeSmall:'13px',
              fontSizeMedium:'14px',
              borderRadiusSmall:'0px',
              borderRadiusMedium:'0px',
              borderRadiusLarge:'0px',
            }
          },
          hideFormTitle:true,
          hidePaymentButton:false,
        },
      },
      callbacks:{
        onReady:()=>{btn.disabled=false;btn.textContent='CONTINUAR → PAGAMENTO';},
        onSubmit:({selectedPaymentMethod,formData})=>{
          return new Promise(async (resolve,reject)=>{
            const termsAcceptance = {
              accepted: true,
              version: 'caramujo-termos-v1-2026',
              timestamp: new Date().toISOString(),
              userAgent: navigator.userAgent,
              pageUrl: window.location.href,
            };
            try {
              const res = await fetch('/api/create-payment',{
                method:'POST',
                headers:{'Content-Type':'application/json'},
                body: JSON.stringify({
                  formData, selectedPaymentMethod,
                  amount: (formData&&formData.payment_method_id==='pix') ? valorPix(total) : total,
                  description: itemsDesc,
                  email, name, artistName,
                  cpf: document.getElementById('mpCpf').value.replace(/\D/g,''),
                  items: cart.map(c=>({name:c.qty&&c.qty>1?`${c.name} x${c.qty}`:c.name,price:c.price,type:c.type,pkgBeats:c.pkgBeats||null})),
                  termsAcceptance,
                  couponCode: activeCoupon ? activeCoupon.code : null,
                  origem: origemCompra(),
                }),
              });
              const data = await res.json();
              if (!res.ok || !data.success) {
                // mostra o motivo (beat que saiu, valor que mudou, cupom): o Brick só diz "erro"
                avisoPagamento(data.error || 'Erro ao processar pagamento.');
                reject(data.error || 'Erro ao processar pagamento.');
                return;
              }
              resolve();
              mostrarPagamentoFeito(data);
            } catch(err) {
              reject('Erro de conexão. Tente novamente.');
            }
          });
        },
        onError:(err)=>{
          console.error('MP Brick error:', JSON.stringify(err));
          // Mapeia erros comuns do MP para mensagens amigáveis
          const cause = err?.cause?.[0]?.code || '';
          const friendlyErrors = {
            'E301': 'Número do cartão inválido. Verifique e tente novamente.',
            'E302': 'Data de vencimento inválida. Use o formato MM/AA.',
            'E303': 'Código de segurança (CVV) inválido.',
            'E304': 'Nome do titular inválido. Digite como aparece no cartão.',
            'E305': 'Documento (CPF) inválido.',
            'E401': 'Cartão recusado. Verifique os dados ou tente outro cartão.',
            'E501': 'E-mail inválido. Verifique e tente novamente.',
            '205':  'Preencha o número do cartão.',
            '208':  'Preencha o mês de vencimento.',
            '209':  'Preencha o ano de vencimento.',
            '212':  'Preencha o CPF do titular.',
            '213':  'CPF inválido.',
            '214':  'Preencha o nome do titular.',
            '220':  'Preencha o banco emissor.',
            '221':  'Preencha o nome como está no cartão.',
            '224':  'Preencha o código de segurança (CVV).',
          };
          const msg = friendlyErrors[cause]
            || (err?.message ? err.message : null)
            || (err?.cause?.[0]?.description ? err.cause[0].description : null)
            || 'Verifique os dados do cartão e tente novamente.';
          // Mostra mensagem inline no Brick em vez de alert
          let errBox = document.getElementById('mpBrickError');
          if (!errBox) {
            errBox = document.createElement('div');
            errBox.id = 'mpBrickError';
            errBox.style.cssText = 'margin:-.5rem 0 .8rem;padding:.7rem 1rem;background:var(--mole);border:1px solid var(--wire);border-left:3px solid var(--blood);color:var(--bone);font-size:.74rem;font-family:"IBM Plex Mono",monospace;line-height:1.5;';
            document.getElementById('mpBrickContainer').before(errBox);
          }
          errBox.textContent = msg;
          errBox.style.display = 'block';
          // Some automaticamente após 6s
          clearTimeout(errBox._t);
          errBox._t = setTimeout(() => { errBox.style.display = 'none'; }, 6000);
        },
      },
    });
  } catch(err){
    console.error('MP init error:',err);
    btn.disabled=false;btn.textContent='CONTINUAR → PAGAMENTO';
    aplicarLeveMais(); const subtotalFallback=cart.reduce((s,c)=>s+c.price,0);
    const discountFallback=calcDiscount(subtotalFallback);
    const totalFallback=subtotalFallback - discountFallback;
    // 14/10/2026: quando o módulo do cartão (Brick) não carrega, o PIX sai direto do servidor (o PIX
    // do Mercado Pago não precisa do SDK no navegador). Antes: "envie via PIX para contato@", que não
    // é chave PIX e não criava pedido nem entrega.
    document.getElementById('mpStep1').style.display='none';
    document.getElementById('mpStep2').style.display='block';
    document.getElementById('mpBrickContainer').innerHTML=`
      <div class="pix-reserva" style="padding:1.5rem;border:1px solid var(--wire);background:var(--mole);">
        <p style="font-family:'Cormorant Garamond',sans-serif;font-size:1rem;color:var(--cream);letter-spacing:.1em;margin-bottom:.5rem;">PAGAMENTO VIA PIX</p>
        <p style="font-size:.7rem;color:var(--amber);margin-bottom:1rem;line-height:1.6;">O cartão não carregou agora. Dá pra pagar com PIX: o código sai na hora e a entrega é a mesma.</p>
        <p style="font-size:.76rem;color:var(--fosco);line-height:1.8;">Total no PIX: <strong style="color:var(--cream)">R$ ${reais(valorPix(totalFallback))}</strong>${pixOff()?` (${pixOff()}% off)`:''}</p>
        <button class="mp-btn-primary" id="mpPixDireto" type="button" style="margin-top:1rem;" onclick="pagarPixDireto(this)">GERAR O PIX</button>
        <p id="mpPixDiretoErr" role="alert" style="font-size:.7rem;color:var(--bone);line-height:1.6;margin-top:.8rem;"></p>
        <p style="font-size:.66rem;color:var(--fosco);line-height:1.7;margin-top:.8rem;">Prefere cartão? <button type="button" onclick="location.reload()" style="all:unset;cursor:pointer;color:var(--amber);text-decoration:underline;">Recarregue a página</button>. Qualquer problema, chama o <strong style="color:var(--bone)">@rideblan33</strong> no Instagram.</p>
      </div>`;
  }
}

// Mostra o resultado do /api/create-payment: QR do PIX (aguardando) ou confirmado (cartão aprovado).
function mostrarPagamentoFeito(data){
  // armazena PDF do contrato para download
  if (data.contractPdf) {
    contractPdfData = data.contractPdf;
  }
  if(brickController){try{brickController.unmount();}catch(e){}brickController=null;}
  document.getElementById('mpStep2').style.display='none';
  document.getElementById('mpStep3').style.display='block';

  if (data.pix && data.pix.qrCodeBase64) {
    // Mostra tela PIX com QR code
    document.getElementById('mpPixPending').style.display='block';
    document.getElementById('mpPixConfirmed').style.display='none';
    document.getElementById('mpPixQrImg').src = 'data:image/png;base64,' + data.pix.qrCodeBase64;
    document.getElementById('mpPixCode').value = data.pix.qrCode || '';
    startPixPolling(data.paymentId);
  } else {
    // Pagamento já aprovado (cartão) — vai direto para confirmado
    showPixConfirmed();
  }
}

// PIX sem o Brick (14/10/2026): mesmo pedido que o Brick manda, com payment_method_id 'pix'.
async function pagarPixDireto(btn){
  const err=document.getElementById('mpPixDiretoErr');
  if(err) err.textContent='';
  if(btn){ btn.disabled=true; btn.textContent='GERANDO O PIX…'; }
  aplicarLeveMais(); const sub=cart.reduce((s,c)=>s+c.price,0);
  const total=sub - calcDiscount(sub);
  try{
    const res=await fetch('/api/create-payment',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({
        formData:{ payment_method_id:'pix' }, selectedPaymentMethod:'bank_transfer',
        amount: valorPix(total),
        description: cart.map(c=>c.qty&&c.qty>1?`${c.name} x${c.qty}`:c.name).join(' + '),
        email: document.getElementById('mpEmail').value.trim(),
        name: document.getElementById('mpName').value.trim(),
        artistName: document.getElementById('mpArtist').value.trim(),
        cpf: document.getElementById('mpCpf').value.replace(/\D/g,''),
        items: cart.map(c=>({name:c.qty&&c.qty>1?`${c.name} x${c.qty}`:c.name,price:c.price,type:c.type,pkgBeats:c.pkgBeats||null})),
        termsAcceptance:{ accepted:true, version:'caramujo-termos-v1-2026', timestamp:new Date().toISOString(), userAgent:navigator.userAgent, pageUrl:window.location.href },
        couponCode: activeCoupon ? activeCoupon.code : null,
        origem: origemCompra(),
      }),
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok || !data.success){
      if(err) err.textContent=data.error || 'Não consegui gerar o PIX. Tenta de novo em instantes.';
      if(btn){ btn.disabled=false; btn.textContent='GERAR O PIX'; }
      return;
    }
    mostrarPagamentoFeito(data);
  }catch(e){
    if(err) err.textContent='Sem conexão agora. Confere a internet e toca de novo.';
    if(btn){ btn.disabled=false; btn.textContent='GERAR O PIX'; }
  }
}

let pixPollingTimer = null;

function copyPixCode() {
  const code = document.getElementById('mpPixCode').value;
  if (!code) return;
  navigator.clipboard.writeText(code).then(() => {
    const btn = document.getElementById('mpPixCopyBtn');
    btn.textContent = '✓ COPIADO!';
    setTimeout(() => { btn.textContent = 'COPIAR'; }, 2500);
  }).catch(() => {
    // fallback para browsers antigos
    document.getElementById('mpPixCode').select();
    document.execCommand('copy');
    const btn = document.getElementById('mpPixCopyBtn');
    btn.textContent = '✓ COPIADO!';
    setTimeout(() => { btn.textContent = 'COPIAR'; }, 2500);
  });
}

function showPixConfirmed() {
  if (pixPollingTimer) { clearTimeout(pixPollingTimer); pixPollingTimer = null; }
  // O incremento de uso do cupom é feito no servidor (payment-webhook)
  // Zera carrinho e cupom automaticamente ao confirmar pagamento
  clearCart();
  document.getElementById('mpPixPending').style.display = 'none';
  document.getElementById('mpPixConfirmed').style.display = 'block';
  if (contractPdfData) {
    document.getElementById('mpContractDownload').style.display = 'block';
  }
}

function startPixPolling(paymentId) {
  if (!paymentId) return;
  let attempts = 0;
  let consecutiveErrors = 0;
  const MAX_ATTEMPTS = 72; // ~10 min com backoff
  function getDelay(n) { return n < 6 ? 5000 : n < 20 ? 8000 : 12000; }
  function schedule() {
    if (attempts >= MAX_ATTEMPTS) {
      document.getElementById('mpPixStatusText').textContent = 'Tempo esgotado. Se o pagamento foi feito, aguarde o email de confirmação.';
      return;
    }
    pixPollingTimer = setTimeout(poll, getDelay(attempts));
  }
  async function poll() {
    attempts++;
    try {
      const res = await fetch(`/api/check-payment?id=${paymentId}`);
      if (!res.ok) { consecutiveErrors++; if (consecutiveErrors < 5) schedule(); return; }
      consecutiveErrors = 0;
      const data = await res.json();
      if (data.status === 'approved') { showPixConfirmed(); return; }
      if (data.status === 'rejected' || data.status === 'cancelled') {
        document.getElementById('mpPixStatusText').textContent = 'Pagamento não aprovado. Feche e tente novamente.';
        document.getElementById('mpPixStatusDot').style.background = 'var(--blood)';
        return;
      }
      schedule();
    } catch(e) { consecutiveErrors++; if (consecutiveErrors < 5) schedule(); }
  }
  schedule();
}

function backToStep1(){
  if(brickController){try{brickController.unmount();}catch(e){}brickController=null;}
  document.getElementById('mpStep2').style.display='none';
  document.getElementById('mpStep1').style.display='block';
  const btn=document.getElementById('mpStep1Btn');
  btn.disabled=false;btn.textContent='CONTINUAR → PAGAMENTO';
}


/* ── TOAST & MODAL ERROR ─────────────────────────── */
function showToast(msg, duration=3500) {
  let t = document.getElementById('siteToast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'siteToast';
    t.style.cssText = 'position:fixed;bottom:1.5rem;left:50%;transform:translateX(-50%) translateY(20px);background:#1e1a12;border:1px solid var(--ember);color:var(--bone);font-family:"IBM Plex Mono",monospace;font-size:.74rem;padding:.65rem 1.4rem;z-index:10000;opacity:0;transition:opacity .2s,transform .2s;pointer-events:none;max-width:90vw;text-align:center;';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  // o aviso não pode cair em cima de botão: com o carrinho aberto ele sobe pro
  // topo, com o player tocando ele senta em cima da barra.
  var painel = document.getElementById('cartPanel');
  var barra = document.getElementById('npBar');
  if (painel && painel.classList.contains('open')) {
    t.style.top = '70px'; t.style.bottom = 'auto';
  } else {
    t.style.top = 'auto';
    t.style.bottom = (barra && barra.classList.contains('on'))
      ? (barra.offsetHeight + 14) + 'px' : '1.5rem';
  }
  t.style.opacity = '1'; t.style.transform = 'translateX(-50%) translateY(0)';
  clearTimeout(t._t);
  t._t = setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(-50%) translateY(20px)'; }, duration);
}

function showModalErr(msg) {
  let e = document.getElementById('mpStep1Err');
  if (!e) {
    e = document.createElement('div');
    e.id = 'mpStep1Err';
    e.style.cssText = 'margin-bottom:.8rem;padding:.6rem 1rem;background:var(--mole);border:1px solid var(--wire);border-left:3px solid var(--blood);color:var(--bone);font-size:.72rem;font-family:"IBM Plex Mono",monospace;';
    const btn = document.getElementById('mpStep1Btn');
    btn.parentNode.insertBefore(e, btn);
  }
  e.textContent = msg;
  e.style.display = 'block';
  clearTimeout(e._t);
  e._t = setTimeout(() => { e.style.display = 'none'; }, 4000);
}

/* ── SCROLL REVEAL ───────────────────────────────── */
// navegador sem IntersectionObserver (10/10/2026): mostra tudo de uma vez em vez de parar o
// resto do código da página (que agora mora no mesmo arquivo)
const ro=('IntersectionObserver' in window) ? new IntersectionObserver(entries=>{
  entries.forEach(e=>{if(e.isIntersecting)e.target.classList.add('in');});
},{threshold:.08}) : { observe:function(el){ el.classList.add('in'); } };
document.querySelectorAll('.rv').forEach(el=>ro.observe(el));
try{ renderCards(); }catch(e){ setTimeout(function(){ throw e; }); }
setTimeout(()=>document.querySelectorAll('.rv').forEach(el=>ro.observe(el)),200);

/* ─────────────────────────────────────────────────────────────── */
try{
(function(){
  /* 03/11/2026: o beat em destaque saiu (o card já tinha saído do hero no H1, 02/11; o "Pôr no destaque"
     do painel saiu junto). O "Ouvir os beats" toca a 1ª da lista. */

  /* ── O PLAYER ──────────────────────────────────────────────────────
     Um <audio> só pra página inteira, tocando o MP3 que o conversor guardou
     no R2 a partir do meu Drive. Zero SoundCloud, zero iframe. O endereço de
     cada MP3, a capa da beat tape e a duração vêm de /api/vitrine. */
  var $=function(i){return document.getElementById(i);};
  var som=new Audio(); som.preload='none';
  window.__npSom=function(){ return som; };   // o compartilhar pega o trecho que está tocando
  var atual=null;
  var nada=function(){};
  window.__VIT={}; window.__VIT_OK=false;
  window.__npCurrent={widget:null,bid:null};
  if(typeof window.__npVol!=='number') window.__npVol=100;

  var ICO_P='<svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15"><path d="M7 4.5v15l13-7.5z"/></svg>';
  var ICO_PA='<svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15"><rect x="6" y="4.5" width="4" height="15"/><rect x="14" y="4.5" width="4" height="15"/></svg>';

  function beat(id){for(var i=0;i<BEATS.length;i++){if(String(BEATS[i].id)===String(id))return BEATS[i];}return null;}
  function fonte(id){return window.__VIT[String(id)]||null;}
  function glab(b){return (typeof GENRE_LABELS!=='undefined'&&GENRE_LABELS[b.genre])||b.genre||'';}
  function mm(s){s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
  function capaHTML(f,id){
    return (f&&f.capa)
      ? '<img class="capa" id="'+id+'" src="'+f.capa+'" alt="">'
      : '<div class="capa vazia" id="'+id+'"><img src="assets/brand/selo-creme.svg" alt="" width="26" height="26"></div>';
  }

  window.tocarBeat=function(id){
    var b=beat(id), f=fonte(id);
    if(!b||!f||!f.mp3) return;                    // beat vendido TOCA: é prova social
    if(String(atual)===String(id)){ if(som.paused) som.play().catch(nada); else som.pause(); return; }
    atual=b.id;
    som.src=f.mp3;
    if(window.__csPreparar) window.__csPreparar();
    som.volume=Math.max(0,Math.min(1,window.__npVol/100));
    som.play().catch(nada);
    window.__npCurrent={widget:null,bid:b.id};
    var bar=$('npBar'); if(bar){ bar.dataset.bid=String(b.id); bar.classList.add('on'); }
    document.body.classList.add('tocando');   // abre espaço embaixo pra barra não cobrir faixa
    if($('npName')){ var nm=$('npName'); nm.textContent=''; var sp=document.createElement('span'); sp.textContent=b.name; nm.appendChild(sp); rolaNome(); }
    if($('npMeta')) $('npMeta').innerHTML='<span class="quem">@rideblan33  ·  </span>'+
      glab(b)+(b.bpm?'  ·  '+b.bpm+' BPM':'')+(b.key?'  ·  '+b.key:'');
    var c=$('npCapa'); if(c) c.outerHTML=capaHTML(f,'npCapa');
    var lk=$('npLink'); if(lk){ lk.href=paginaDoBeat(b.name); lk.setAttribute('aria-label','Abrir a página de '+b.name); rotuloBarra(); }
    if($('npTime')) $('npTime').textContent=mm(f.dur);
    window.pintarPrecoPe();
    sistema(b,f);
    try{ if(typeof window.npSet==='function') window.npSet(null,b.id); }catch(_){}
    repintar();
  };

  // nome e capa na tela de bloqueio do celular
  function sistema(b,f){
    try{
      if(!('mediaSession' in navigator)) return;
      navigator.mediaSession.metadata=new MediaMetadata({
        title:b.name, artist:'@rideblan33', album:'Caramujo Records',
        artwork:f.capa?[{src:f.capaG||f.capa,sizes:'1000x1000',type:'image/jpeg'}]:[]
      });
      navigator.mediaSession.setActionHandler('play',function(){som.play().catch(nada);});
      navigator.mediaSession.setActionHandler('pause',function(){som.pause();});
      navigator.mediaSession.setActionHandler('previoustrack',function(){window.npPrev();});
      navigator.mediaSession.setActionHandler('nexttrack',function(){window.npNext();});
    }catch(_){}
  }

  // O relógio do áudio chama o repintar ~4 vezes por segundo. Trocar o ícone só
  // quando ele muda poupa refazer o SVG de cada linha a cada tique (com a lista
  // do pacote aberta eram mais de 100 botões por tique). 03/10/2026.
  function ico(el,h){ if(el.__ico!==h||!el.firstChild){ el.innerHTML=h; el.__ico=h; } }
  function repintar(){
    var f=som.duration?som.currentTime/som.duration:0;
    var tocando=atual!==null && !som.paused;
    if($('npSeekFill')) $('npSeekFill').style.width=(f*100)+'%';
    if($('npSeek')) $('npSeek').setAttribute('aria-valuenow',String(Math.round(f*100)));
    if($('npSeek')) $('npSeek').classList.toggle('zerada',!(f>0.004));
    if($('npTAgora')) $('npTAgora').textContent=mm(som.currentTime);
    if(som.duration && $('npTime')) $('npTime').textContent=mm(som.duration);
    if($('npPlay')){ ico($('npPlay'),tocando?ICO_PA:ICO_P);
      $('npPlay').setAttribute('aria-label',tocando?'Pausar':'Tocar'); }
    var linhas=document.querySelectorAll('#beatCards .item');
    for(var i=0;i<linhas.length;i++){
      var el=linhas[i], meu=String(el.dataset.bid)===String(atual);
      el.classList.toggle('tocando',meu);
      el.classList.toggle('rodando',meu&&tocando);
      var b=el.querySelector('.cel-num b'); if(b) ico(b,(meu&&tocando)?ICO_PAUSE:ICO_PLAY);
      var bt=el.querySelector('.cel-num'), nm=el.querySelector('.nome'), rot=((meu&&tocando)?'Pausar ':'Tocar ')+(nm?nm.textContent:'');
      if(bt&&bt.getAttribute('aria-label')!==rot) bt.setAttribute('aria-label',rot);
      var c=el.querySelector('.corrida'); if(c) c.style.width=meu?(f*100)+'%':'0';
    }
    // modal do pacote: play/pause em cada beat e a linha de progresso embaixo
    var pk=document.querySelectorAll('#pkgBeatList .pkg-play');
    for(var k=0;k<pk.length;k++){
      var meu2=String(pk[k].dataset.bid)===String(atual), item=pk[k].parentNode;
      ico(pk[k],(meu2&&tocando)?ICO_PA:ICO_P);
      pk[k].setAttribute('aria-pressed',meu2&&tocando?'true':'false');
      item.classList.toggle('tocando',meu2);
      var cr=item.querySelector('.pkg-corrida'); if(cr) cr.style.width=meu2?(f*100)+'%':'0';
    }
  }
  window.repintarPlayer=repintar;

  function ordem(){
    var out=[], linhas=document.querySelectorAll('#beatCards .item');
    for(var i=0;i<linhas.length;i++) out.push(linhas[i].dataset.bid);
    return out;
  }
  function rolarPara(id){
    var el=document.querySelector('#beatCards .item[data-bid="'+id+'"]');
    if(el && typeof catalogVisible==='function' && catalogVisible()) el.scrollIntoView({behavior:'smooth',block:'center'});
  }
  function anda(d,auto){
    var lista=ordem();
    if(!lista.length) return;
    var i=lista.indexOf(String(atual));
    var prox=i>-1 ? lista[i+d] : lista[0];
    if(prox!=null){ if(auto) rolarPara(prox); return window.tocarBeat(prox); }
    // acabou a página: em modo rádio, vira a página e toca a primeira
    var bt=$(d>0?'pgNext':'pgPrev');
    // celular (ganho 4, 20/11/2026): abre mais 10 no lugar e segue pro beat seguinte
    if(auto && d>0 && bt && !bt.disabled && !computador()){ curPage++; renderCards(); var l2=ordem(), nx=l2[i+1]; if(nx!=null){ rolarPara(nx); return window.tocarBeat(nx); } }
    if(auto && bt && !bt.disabled){ autoPlayFirst=true; changePage(d,catalogVisible()); return; }
    window.tocarBeat(d>0?lista[0]:lista[lista.length-1]);
  }
  window.npNext=function(){anda(1,false);};
  window.npPrev=function(){anda(-1,false);};
  window.npToggle=function(){
    if(atual===null) return anda(1,false);
    if(som.paused) som.play().catch(nada); else som.pause();
  };
  window.npSet=function(_,bid){ window.__npCurrent={widget:null,bid:bid}; };
  window.pausarBeat=function(){ if(!som.paused){ window.__npResume=true; som.pause(); } };
  window.retomarBeat=function(){ if(window.__npResume){ window.__npResume=false; som.play().catch(nada); } };
  window.npSetVolume=function(v){
    v=Math.max(0,Math.min(100,Math.round(Number(v)||0)));
    window.__npVol=v; som.volume=v/100;
    var sl=$('npVol'); if(sl&&String(sl.value)!==String(v)) sl.value=v;
  };
  // 3,5s parado e o volume se recolhe sozinho. Qualquer mexida reinicia a conta.
  var relogioVol=null, abriuVolEm=0, abriuVolY=0;
  function contarVol(){
    clearTimeout(relogioVol);
    relogioVol=setTimeout(function(){ window.npVolFechar(); }, 3500);
  }
  function marcarVol(aberto){
    document.body.classList.toggle('vol-aberto', !!aberto);   // tira o carrinho da frente
    if(aberto){ abriuVolEm=Date.now(); abriuVolY=window.pageYOffset||0; contarVol(); }
    else clearTimeout(relogioVol);
  }
  window.npVolToggle=function(e){ var w=$('npVolWrap'); if(w) w.classList.toggle('open');
    var pop=$('npVolPop'); if(pop) pop.classList.toggle('on');
    marcarVol(pop && pop.classList.contains('on'));
    if(e) e.stopPropagation(); };
  // no celular não tem hover pra fechar: some no toque fora, no Esc, ao rolar a
  // página e sozinho depois de 3,5s parado.
  window.npVolFechar=function(){ var w=$('npVolWrap'), p=$('npVolPop');
    if(w) w.classList.remove('open'); if(p) p.classList.remove('on');
    document.body.classList.remove('vol-aberto'); clearTimeout(relogioVol); };
  document.addEventListener('click',function(e){
    var p=$('npVolPop'); if(!p||!p.classList.contains('on')) return;
    if(e.target&&e.target.closest&&e.target.closest('#npVolWrap')) return;
    window.npVolFechar();
  });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape') window.npVolFechar(); });
  window.addEventListener('scroll',function(){
    var p=$('npVolPop'); if(!p || !p.classList.contains('on')) return;
    if(Date.now()-abriuVolEm < 450) return;                 // rolagem que já vinha correndo
    if(Math.abs((window.pageYOffset||0)-abriuVolY) < 30) return;   // tremidinha não conta
    window.npVolFechar();
  },{passive:true});
  (function(){
    var w=$('npVolWrap'); if(!w) return;
    // mexer no slider (dedo, mouse ou teclado) segura o popup aberto
    ['pointerdown','input','keydown','touchstart'].forEach(function(ev){
      w.addEventListener(ev,function(){ if($('npVolPop').classList.contains('on')) contarVol(); },{passive:true});
    });
    // no computador quem manda é o mouse: entrou, o carrinho sai da frente
    w.addEventListener('pointerenter',function(e){ if(e.pointerType==='mouse') marcarVol(true); });
    w.addEventListener('pointerleave',function(e){
      if(e.pointerType!=='mouse') return;
      clearTimeout(relogioVol);
      if(!$('npVolPop').classList.contains('on')) document.body.classList.remove('vol-aberto');
    });
  })();
  // Caminho A (04/10/2026, escolha do Bruno): o 1º toque põe no carrinho; com o beat
  // lá dentro, o toque abre o carrinho (tirar fica no carrinho). Antes era liga/desliga,
  // e o ícone de carrinho fazia parecer que abria o carrinho.
  window.npAddCurrent=function(){
    var bid=$('npBar').dataset.bid; if(!bid) return;
    var no=false; try{ no=cart.some(function(c){return c.beatId===Number(bid)&&c.stems===false;}); }catch(_){}
    if(no){ try{ openCart(); }catch(_){} return; }
    try{ toggleBeat(Number(bid),false); }catch(_){}
    window.pintarPrecoPe();
  };
  var ICO_MAIS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" width="13" height="13" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  // "+ R$119" antes; "No carrinho ›" (aceso) depois, que abre o carrinho.
  window.pintarPrecoPe=function(){
    var pr=$('npPreco'), bid=$('npBar')&&$('npBar').dataset.bid; if(!pr) return;
    var b=bid?beat(bid):null;
    if(!b||b.sold){ pr.style.display='none'; return; }
    pr.style.display='';
    var no=false; try{ no=cart.some(function(c){return c.beatId===b.id&&c.stems===false;}); }catch(_){}
    pr.classList.toggle('on',no);
    pr.setAttribute('aria-label',no?b.name+' está no carrinho: abrir o carrinho':'Pôr '+b.name+' no carrinho');
    // rodada AH (10/11/2026): o pé mostra o preço do próximo beat (Leve mais), igual à linha da lista
    var px=(typeof precoDoProximo==='function')?precoDoProximo():PRICE_BEAT;
    pr.innerHTML=(no?ICO_OK:ICO_MAIS)+'<span class="rotulo">'+(no?'No carrinho':(px<PRICE_BEAT?'<s>R$'+PRICE_BEAT+'</s>R$'+px:'R$'+PRICE_BEAT))+'</span>'+(no?'<span class="ir" aria-hidden="true">›</span>':'');
  };
  /* seek: clique e arrasto, no pé */
  function ligarSeek(el){
    if(!el) return;
    var arrastando=false;
    function em(x){
      var r=el.getBoundingClientRect();
      var f=Math.max(0,Math.min(1,(x-r.left)/r.width));
      if(som.duration){ som.currentTime=f*som.duration; }
      repintar();
    }
    el.addEventListener('pointerdown',function(e){arrastando=true;try{el.setPointerCapture(e.pointerId);}catch(_){}em(e.clientX);e.preventDefault();});
    el.addEventListener('pointermove',function(e){if(arrastando)em(e.clientX);});
    el.addEventListener('pointerup',function(e){if(arrastando){arrastando=false;em(e.clientX);}});
    el.addEventListener('pointercancel',function(){arrastando=false;});
  }

  /* a barra engorda quando o mouse chega perto, antes de encostar */
  document.addEventListener('mousemove',function(e){
    var sk=$('npSeek'), bar=$('npBar');
    if(!sk||!bar||!bar.classList.contains('on')) return;
    var r=sk.getBoundingClientRect();
    sk.classList.toggle('perto', e.clientY>r.top-30 && e.clientY<r.bottom+30);
  });
  document.addEventListener('click',function(e){
    var w=$('npVolWrap'); if(w&&!w.contains(e.target)){ w.classList.remove('open'); var p=$('npVolPop'); if(p)p.classList.remove('on'); }
  });

  /* teclado: espaço toca, setas andam e mexem no volume */
  document.addEventListener('keydown',function(e){
    var t=(e.target&&e.target.tagName)||'';
    if(t==='INPUT'||t==='TEXTAREA'||t==='SELECT'||e.target.isContentEditable) return;
    // espaço num botão ou link focado é do botão (teclado): antes ele tocava o beat
    // em vez de, por exemplo, pôr no carrinho (03/10/2026)
    if(e.code==='Space' && (t==='BUTTON'||t==='A'||(e.target.getAttribute&&e.target.getAttribute('role')==='button'))) return;
    if(e.code==='Space'){ e.preventDefault(); window.npToggle(); return; }
    // 20/11/2026 (ganho 6): ← → trocam de beat; com Shift andam 5 s dentro dele. S salva, A põe no carrinho, / busca
    if(e.metaKey||e.ctrlKey||e.altKey) return;
    var k=(e.key||'').toLowerCase();
    if((k==='arrowright'||k==='arrowleft')&&e.shiftKey){ if(atual===null) return; e.preventDefault();
      som.currentTime=k==='arrowright'?Math.min(som.duration||0,som.currentTime+5):Math.max(0,som.currentTime-5); repintar(); }
    else if(k==='arrowright'||k==='arrowleft'){ if(!document.querySelector('#beatCards .item')) return; e.preventDefault(); anda(k==='arrowright'?1:-1,true); }
    else if(k==='s'&&atual!==null&&typeof window.svToque==='function'){ window.svToque(Number(atual)); }
    else if(k==='a'&&atual!==null&&typeof botaoBeat==='function'){ var bb=BEATS.find(function(x){return String(x.id)===String(atual);});
      if(bb&&!bb.sold&&!cart.some(function(c){return c.beatId===bb.id&&!c.stems;})) botaoBeat(bb.id); }
    else if(k==='/'){ var bx=$('beatSearchTop'); if(bx&&bx.offsetParent){ e.preventDefault(); bx.focus(); } }
    else if(e.key==='ArrowUp'){ e.preventDefault(); window.npSetVolume(window.__npVol+10); }
    else if(e.key==='ArrowDown'){ e.preventDefault(); window.npSetVolume(window.__npVol-10); }
  });

  som.addEventListener('timeupdate',repintar);
  // A próxima da lista já fica pronta (03/10/2026): passou da metade da faixa, um pedido
  // de 2 bytes faz o servidor guardar a próxima inteira na borda. No modo rádio, e pra
  // quem toca em "próxima", ela começa sem a espera de ir buscar no armazenamento.
  var aquecidos={};
  som.addEventListener('timeupdate',function(){
    try{
      if(atual===null||!som.duration||som.currentTime/som.duration<0.5) return;
      var lista=ordem(), i=lista.indexOf(String(atual)); if(i<0) return;
      var prox=lista[i+1]; if(prox==null||aquecidos[prox]) return;
      var fx=fonte(prox); if(!fx||!fx.mp3) return;
      aquecidos[prox]=1;
      fetch(fx.mp3,{headers:{Range:'bytes=0-1'},cache:'no-store'}).catch(nada);
    }catch(_){}
  });
  som.addEventListener('play',repintar);
  som.addEventListener('pause',repintar);
  som.addEventListener('ended',function(){ anda(1,true); });

  /* clique na linha do catálogo (vale pra qualquer render) */
  document.addEventListener('click',function(e){
    var alvo=e.target;
    if(alvo.closest && alvo.closest('.preco')) return;
    if(alvo.closest && alvo.closest('#beatCards a.nome')) return;   // computador: o nome abre a página do beat
    var linha=alvo.closest?alvo.closest('#beatCards .item'):null;
    if(linha) window.tocarBeat(linha.dataset.bid);
  });
  // 28/12/2026: o mesmo play pelo teclado. O Tab para no número da linha; Enter ou espaço toca e pausa
  document.addEventListener('keydown',function(e){
    if((e.key!=='Enter'&&e.code!=='Space')||e.repeat||e.metaKey||e.ctrlKey||e.altKey) return;
    var n=e.target&&e.target.closest?e.target.closest('#beatCards .cel-num'):null, l=n&&n.closest('.item');
    if(!l) return;
    e.preventDefault(); window.tocarBeat(l.dataset.bid);
  });

  // (o "Ouvir os beats" do hero, window.ouvirCatalogo, saiu com o hero em 04/11/2026: a 1ª linha já está na 1ª tela)




  // Plano B (26/09/2026): a última lista boa fica guardada no navegador. Se a
  // API falhar (bug num deploy, banco fora do ar, limite do dia), quem já
  // visitou continua ouvindo com essa cópia. Quem nunca visitou vê o aviso.
  var GUARDA_VIT='caramujo-vitrine';
  function aplicaVitrine(beats){
    var m={};
    // capaP/capaG vêm prontas do R2 (10/10/2026); capaF = /capa/<id> do site (lista do Google)
    beats.forEach(function(b){ m[String(b.id)]={mp3:b.mp3,capa:b.capaP||(b.capa?b.capa+'?p':null),capaG:b.capaG||b.capa,capaF:b.capa,dur:b.dur,tpn:b.tpn||'',tpu:b.tpu||''}; });
    window.__VIT=m; window.__VIT_OK=true;
    try{ if(window.__ldCatalogo) window.__ldCatalogo(); }catch(_){}    // lista do Google com as capas
    var av=$('foraAr'); if(av && !av.dataset.lista) av.remove();
    if(typeof renderCards==='function') renderCards();
    repintar();
    setTimeout(aquecerPrimeiro,300);
  }
  // 04/11/2026 (oportunidade 1, escolha do Bruno): o começo do 1º beat da lista chega enquanto a abertura
  // roda (ou logo depois da lista, sem abertura). Um <audio> à parte, mudo, com preload=metadata: o navegador
  // baixa só o começo, a conexão com o som.caramujorecords.com.br fica aberta e a borda da Cloudflare já tem o
  // arquivo quando o ▶ pede. Uma vez por página; economia de dados ou 2G = não baixa nada.
  function aquecerPrimeiro(){
    if(window.__aquecido) return;
    try{ var c=navigator.connection; if(c&&(c.saveData||/(^|-)2g$/.test(c.effectiveType||''))) return; }catch(_){}
    var linha=document.querySelector('#beatCards .item'); if(!linha) return;
    var f=fonte(linha.dataset.bid); if(!f||!f.mp3||atual!==null) return;
    window.__aquecido=f.mp3;
    try{ var a=new Audio(); a.muted=true; a.preload='metadata'; a.src=f.mp3; window.__aquece=a; }catch(_){}
  }
  function avisoForaDoAr(){
    if($('foraAr')) return;
    var lista=$('beatCards'); if(!lista||!lista.parentNode) return;
    // sem lista (o banco caiu e não tinha cópia guardada) o texto muda
    var semLista=!!window.__LOJA_FORA;
    var d=document.createElement('div'); d.className='fora-ar'; d.id='foraAr'; d.setAttribute('role','status');
    if(semLista) d.dataset.lista='1';
    d.innerHTML='<img src="/assets/brand/selo-creme.svg" alt="" width="62" height="70">'
      +'<div><p class="codigo">Fora do ar</p><h3>'+(semLista?'Os beats voltam em instantes':'O player volta em instantes')+'</h3>'
      +'<p class="texto">'+(semLista?'A lista de beats não carregou agora.':'Os beats estão aqui embaixo, mas o áudio não carregou agora.')+' Tenta de novo daqui a pouco ou chama o @rideblan33 no Instagram.</p>'
      +'<div class="saidas"><button class="fogo" type="button" id="foraArDeNovo">Tentar de novo</button>'
      +'<a class="fantasma" href="https://ig.me/m/rideblan33" target="_blank" rel="noopener">Instagram</a></div></div>';
    lista.parentNode.insertBefore(d,lista);
    var b=$('foraArDeNovo'); if(b) b.addEventListener('click',function(){
      b.textContent='Carregando…';
      if(semLista){ location.reload(); return; }
      carregarVitrine(function(){ b.textContent='Tentar de novo'; });
    });
  }
  function carregarVitrine(depoisDeFalhar){
    if(typeof fetch!=='function') return;      // navegador muito velho: loja segue de pé
    var ctl=null; try{ ctl=new AbortController(); setTimeout(function(){ try{ctl.abort();}catch(_){} },9000); }catch(_){ ctl=null; }
    fetch('/api/vitrine',ctl?{signal:ctl.signal}:undefined).then(function(r){ if(!r.ok) throw new Error('vitrine '+r.status); return r.json(); }).then(function(j){
      if(!j||!j.beats||!j.beats.length) throw new Error('vitrine vazia');
      try{ localStorage.setItem(GUARDA_VIT,JSON.stringify({at:Date.now(),beats:j.beats})); }catch(_){}
      aplicaVitrine(j.beats);
    }).catch(function(){
      var c=null; try{ c=JSON.parse(localStorage.getItem(GUARDA_VIT)||'null'); }catch(_){}
      if(c&&c.beats&&c.beats.length){ aplicaVitrine(c.beats); return; }
      window.__VIT_OK=false;
      // a lista só desenhava depois da API; sem ela, ficava vazia. Agora desenha
      // todos os beats (loja de pé, dá pra comprar) com o aviso em cima.
      if(typeof renderCards==='function') renderCards();
      avisoForaDoAr();
      if(typeof depoisDeFalhar==='function') depoisDeFalhar();
    });
  }


  // iPhone não deixa mexer no volume por software. Testo de verdade: se o
  // aparelho ignorar, o slider some e o carrinho fica no lugar dele no celular.
  function ehIOS(){
    try{
      var ua=navigator.userAgent||'';
      if(/iPad|iPhone|iPod/.test(ua)) return true;
      // iPad moderno se apresenta como Mac; o toque entrega
      return navigator.platform==='MacIntel' && navigator.maxTouchPoints>1;
    }catch(_){ return false; }
  }
  function volumeMexe(){
    // iPhone/iPad aceitam escrever em som.volume e ignoram o valor: só o
    // botão físico manda. Não adianta testar, tem que reconhecer o aparelho.
    if(ehIOS()) return false;
    try{
      var v=som.volume;
      som.volume=0.42;
      var ok=Math.abs(som.volume-0.42)<0.01;
      som.volume=v;
      return ok;
    }catch(_){ return false; }
  }

  // nome grande na barra do pé: mede quanto sobra e liga o deslizar (CSS v32)
  function rolaNome(){
    var nm=$('npName'); if(!nm) return;
    var ajusta=function(){
      nm.classList.remove('rola');
      var sobra=nm.scrollWidth-nm.clientWidth;
      if(sobra>2){
        nm.style.setProperty('--d',-(sobra+6)+'px');
        // ~30px por segundo em cada ida (30% do ciclo), no mínimo 7s
        nm.style.setProperty('--dur',Math.max(7,(sobra+6)/30/0.3).toFixed(1)+'s');
        nm.classList.add('rola');
      }
    };
    if(window.requestAnimationFrame) requestAnimationFrame(ajusta); else ajusta();
  }
  window.rolaNome=rolaNome;
  (function(){
    var t; window.addEventListener('resize',function(){ clearTimeout(t); t=setTimeout(rolaNome,150); });
    try{ if(document.fonts&&document.fonts.ready) document.fonts.ready.then(rolaNome); }catch(_){}
  })();

  // altura real do menu fixo vira o recuo das âncoras (ver CSS v28)
  function medirMenu(){
    try{
      var n=document.querySelector('nav');
      if(n) document.documentElement.style.setProperty('--nav-h',Math.round(n.getBoundingClientRect().height)+'px');
      var f=document.querySelector('footer');
      if(f) document.documentElement.style.setProperty('--rodape-h',Math.floor(f.getBoundingClientRect().height)+'px');
    }catch(_){}
  }

  // No computador o volume fica colado nos controles (ponta direita) e o
  // compartilhar vai pra direita, do lado do preço. No celular o HTML original
  // vale: compartilhar no fim dos controles, volume no canto do nome.
  function arrumaBarra(){
    var tr=document.querySelector('.np-bar .transporte'), dir=document.querySelector('.np-bar .pe-dir');
    var vol=$('npVolWrap'), sh=$('npShare');
    if(!tr||!dir||!vol||!sh) return;
    var cel=false; try{ cel=matchMedia('(max-width: 600px)').matches; }catch(_){}
    if(cel){ if(sh.parentNode!==tr) tr.appendChild(sh); if(vol.parentNode!==dir) dir.insertBefore(vol,dir.firstChild); }
    else { if(vol.parentNode!==tr) tr.appendChild(vol); if(sh.parentNode!==dir) dir.insertBefore(sh,dir.firstChild); }
  }

  // Player numa linha no celular (01/11/2026): fechado, o toque na capa ou no nome abre a barra
  // inteira (linha do tempo, aleatório, anterior, próxima e compartilhar); aberto, o mesmo toque
  // leva pra página do beat, como antes. A alça de cima fecha. Acima de 600px nada muda.
  function barraCel(){ try{ return matchMedia('(max-width: 600px)').matches; }catch(_){ return false; } }
  function rotuloBarra(){
    var bar=$('npBar'), lk=$('npLink'); if(!bar||!lk) return;
    var b=beat(bar.dataset.bid), nome=b?b.name:'', fechada=barraCel()&&!bar.classList.contains('aberta');
    if(nome) lk.setAttribute('aria-label',fechada?'Abrir o player de '+nome:'Abrir a página de '+nome);
    if(barraCel()) lk.setAttribute('aria-expanded',fechada?'false':'true'); else lk.removeAttribute('aria-expanded');
  }
  window.npAbrirBarra=function(sim){ var bar=$('npBar'); if(!bar) return; bar.classList.toggle('aberta',!!sim); rotuloBarra(); };
  function ligarBarraCel(){
    var lk=$('npLink'), fe=$('npFecha');
    if(lk) lk.addEventListener('click',function(e){
      var bar=$('npBar'); if(!bar||!barraCel()||bar.classList.contains('aberta')) return;
      e.preventDefault(); window.npAbrirBarra(true);
    });
    if(fe) fe.addEventListener('click',function(){ window.npAbrirBarra(false); });
    window.addEventListener('resize',rotuloBarra);
    rotuloBarra();
  }

  function boot(){
    medirMenu();
    arrumaBarra();
    ligarBarraCel();
    window.addEventListener('resize',arrumaBarra);
    window.addEventListener('resize',medirMenu);
    document.body.classList.toggle('sem-volume',!volumeMexe());
    ligarSeek($('npSeek'));
    if($('npPlay')) $('npPlay').innerHTML=ICO_P;
    if(window.__LOJA_FORA) avisoForaDoAr();
    carregarVitrine();
  }
  if(document.readyState!=='loading')boot();else document.addEventListener('DOMContentLoaded',boot);
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */
function toggleMenu(){var b=document.getElementById('navBurger');var l=document.querySelector('.nav-links');if(!b||!l)return;var open=l.classList.toggle('open');b.classList.toggle('open',open);}
document.querySelectorAll('.nav-links a').forEach(function(a){a.addEventListener('click',function(e){
  // celular: BEATS abre e fecha os gêneros (acordeão, 04/10/2026) em vez de descer pra lista
  if(a.parentNode.classList.contains('tem-sub')&&window.matchMedia&&matchMedia('(max-width:860px)').matches){ e.preventDefault(); var li=a.parentNode, on=!li.classList.contains('abre'); li.classList.toggle('abre',on); a.setAttribute('aria-expanded',on?'true':'false'); return; }
  var l=document.querySelector('.nav-links');var b=document.getElementById('navBurger');if(l)l.classList.remove('open');if(b)b.classList.remove('open');});});
// quantos à venda: no total ("Todos os beats") e por gênero, pelo slug das pílulas
(function(){ try{
  var chave={}; document.querySelectorAll('.ftabs a.ft[href^="/beats/"]').forEach(function(p){ var m=(p.getAttribute('onclick')||'').match(/filtLink\(event,'([^']+)'/); if(m) chave[p.getAttribute('href')]=m[1]; });
  var venda=BEATS.filter(function(b){ return !b.sold; });
  var td=document.querySelector('.nav-links .sub-gen a.sg-todos');
  if(td){ td.innerHTML='<span>'+td.textContent+'</span>'+(venda.length?'<i>'+venda.length+' à venda</i>':''); }
  document.querySelectorAll('.nav-links .sub-gen .sg-lista a').forEach(function(a){ var k=chave[a.getAttribute('href')]; var n=k?venda.filter(function(b){ return b.genre===k; }).length:0; if(n) a.insertAdjacentHTML('beforeend','<i>'+n+'</i>'); });
}catch(_){} })();

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── CARRINHO QUE NÃO SOME ────────────────────────────────────────
   O carrinho vivia só na memória da aba: recarregou, fechou ou abriu
   noutra aba, zerava. Agora ele volta do navegador, conferido contra os
   beats e os preços de hoje. Roda ANTES do deep-link, pra um #add= somar
   ao que já estava lá em vez de começar do zero. */
(function(){
  var CHAVE='caramujo_carrinho_v1', VALIDADE=7*864e5;

  function guardar(){
    try{
      if(!cart.length){ localStorage.removeItem(CHAVE); return; }
      localStorage.setItem(CHAVE, JSON.stringify({ em:Date.now(), itens:cart }));
    }catch(_){}
  }

  // Os preços de hoje moram no próprio HTML (o onclick de cada botão + chama addSvc com o nome e o preço).
  // Leio de lá na volta: carrinho velho nunca fecha num preço que não está mais
  // na página. Nome com dois preços diferentes é ambíguo, e aí eu não decido: cai.
  function tabela(fn){
    var achados={};
    try{
      document.querySelectorAll('[onclick*="'+fn+'("]').forEach(function(el){
        var m=(el.getAttribute('onclick')||'').match(new RegExp(fn+"\\(\\s*'([^']*)'\\s*,\\s*(\\d+(?:\\.\\d+)?)"));
        if(!m) return;
        (achados[m[1]]=achados[m[1]]||[]).push(Number(m[2]));
      });
    }catch(_){}
    var mapa={};
    Object.keys(achados).forEach(function(k){
      var unicos=achados[k].filter(function(v,i,a){return a.indexOf(v)===i});
      mapa[k]= unicos.length===1 ? unicos[0] : null;
    });
    return mapa;
  }

  function beatVivo(id){
    var b=BEATS.find(function(x){return Number(x.id)===Number(id)});
    return (b && !b.sold) ? b : null;
  }

  function restaurar(){
    // loja fora do ar (lista vazia): o carrinho salvo fica guardado pra depois
    if(!BEATS.length) return;
    var bruto=null;
    try{ bruto=localStorage.getItem(CHAVE); }catch(_){ return; }
    if(!bruto) return;
    var dados=null;
    try{ dados=JSON.parse(bruto); }catch(_){}
    if(!dados || !Array.isArray(dados.itens) || !dados.em || Date.now()-dados.em>VALIDADE){
      try{ localStorage.removeItem(CHAVE); }catch(_){}
      return;
    }

    var svc=tabela('addSvc'), caiu=0, mexidos=0, bons=[];
    var marca=Date.now();

    dados.itens.forEach(function(it,i){
      if(!it || !it.type){ caiu++; return; }

      if(it.type==='Beat'){
        var b=beatVivo(it.beatId);
        if(!b){ caiu++; return; }                       // vendido ou sumiu do catálogo
        // carrinho guardado com "+ Stems" (de antes de 11/10) volta como o beat sozinho, no preço de hoje
        if(Number(it.orig!=null?it.orig:it.price)!==PRICE_BEAT) mexidos++;   // 11/10: price já vem com o desconto
        bons.push({ id:it.id||marca+i, beatId:b.id, name:b.name,
          price: PRICE_BEAT,   // preço de hoje, não o guardado
          type:'Beat', stems:false });
        return;
      }

      if(it.type==='Servico'){
        var ps=svc[it.name];
        if(ps==null){ caiu++; return; }                 // serviço saiu da página, ou preço ambíguo
        if(Number(it.unitPrice)!==ps) mexidos++;
        var q=Math.max(1, Number(it.qty)||1);
        bons.push({ id:it.id||marca+i, name:it.name, price:ps*q, unitPrice:ps,
          type:'Servico', qty:q, beatId:null, stems:false });
        return;
      }

      if(it.type==='Pacote'){
        var grupos=Array.isArray(it.pkgBeats)?it.pkgBeats:[];
        if(!grupos.length){ caiu++; return; }
        var inteiro=grupos.every(function(g){
          return Array.isArray(g) && g.length && g.every(function(x){ return !!beatVivo(x && x.id); });
        });
        if(!inteiro){ caiu++; return; }                 // um beat do pacote foi vendido
        // 11/10/2026: pacote guardado volta como os beats dele (o desconto é por quantidade)
        grupos.forEach(function(g){ g.forEach(function(x,k){
          var bb=beatVivo(x.id); if(!bb||bons.some(function(o){return o.beatId===bb.id;})) return;
          bons.push({ id:marca+i*100+k, beatId:bb.id, name:bb.name, price:PRICE_BEAT, orig:PRICE_BEAT, type:'Beat', stems:false });
        }); });
        return;
      }

      caiu++;
    });

    if(!bons.length && !caiu) return;
    cart.length=0;
    bons.forEach(function(x){ cart.push(x); });
    if(typeof updateCart==='function') updateCart();
    if(typeof syncBeatButtons==='function') syncBeatButtons();
    var avisos=[];
    if(caiu) avisos.push(caiu===1 ? '1 item saiu do carrinho' : caiu+' itens saíram do carrinho');
    if(mexidos) avisos.push(mexidos===1 ? '1 mudou de preço' : mexidos+' mudaram de preço');
    if(avisos.length && typeof showToast==='function') showToast(avisos.join(' e ')+'.');
  }

  // Toda mudança do carrinho passa por updateCart. É o único lugar que precisa saber.
  var _updateCart=window.updateCart;
  if(typeof _updateCart==='function'){
    window.updateCart=function(){ var r=_updateCart.apply(this,arguments); guardar(); return r; };
  }

  if(document.readyState!=='loading') restaurar();
  else document.addEventListener('DOMContentLoaded',restaurar);
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── CUPOM QUE VEM DO E-MAIL (25/10/2026) ─────────────────────────
   O botão do e-mail da lista leva ?cupom=LISTA-XXXX (e-mail não roda botão de copiar). A vitrine guarda o
   código (7 dias) e aplica pelo applyCoupon de sempre quando o carrinho tem beat; antes disso, o código já
   fica escrito no campo de cupom. Inválido ou vencido: esquece. Nada do carrinho é reescrito. */
(function(){
  var K='cr_cupom_email', pend=null, tentando=false, veio=/[?&]cupom=/.test(location.search);
  try{
    var q=(new URLSearchParams(location.search).get('cupom')||'').trim().toUpperCase();
    if(/^[A-Z0-9-]{3,30}$/.test(q)){ localStorage.setItem(K,JSON.stringify({c:q,em:Date.now()})); pend=q; }
    // o código sai da barra de endereço (quem copiar o link não leva o cupom); o ?de= fica pro funil
    if(/[?&]cupom=/.test(location.search)&&history.replaceState){ var u=new URLSearchParams(location.search); u.delete('cupom'); var r=u.toString(); history.replaceState(null,'',location.pathname+(r?'?'+r:'')+location.hash); }
    else { var g=JSON.parse(localStorage.getItem(K)||'null'); if(g&&g.c&&Date.now()-g.em<7*864e5) pend=g.c; else localStorage.removeItem(K); }
  }catch(_){}
  if(!pend) return;
  function esquece(){ pend=null; try{ localStorage.removeItem(K); }catch(_){} }
  function tenta(){
    if(!pend||tentando||typeof applyCoupon!=='function') return;
    var inp=document.getElementById('cpCouponInput'); if(inp&&!inp.value) inp.value=pend;
    if(typeof activeCoupon!=='undefined'&&activeCoupon){ if(activeCoupon.code===pend) esquece(); return; }
    if(!cart.some(function(x){ return x.type==='Beat'; })) return;
    tentando=true;
    Promise.resolve(applyCoupon()).then(function(){ tentando=false; esquece(); },function(){ tentando=false; });
  }
  var uc=window.updateCart;
  if(typeof uc==='function') window.updateCart=function(){ var r=uc.apply(this,arguments); setTimeout(tenta,0); return r; };
  function chegou(){
    var inp=document.getElementById('cpCouponInput'); if(inp&&!inp.value) inp.value=pend;
    if(veio&&typeof showToast==='function') showToast('Cupom '+pend+' guardado: ele entra no carrinho quando você escolher um beat.');
    tenta();
  }
  if(document.readyState!=='loading') setTimeout(chegou,300); else document.addEventListener('DOMContentLoaded',function(){ setTimeout(chegou,300); });
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── CARRINHO QUE AVISA (04/11/2026, rodada AF) ─────────────────────
   Quem está na lista (deu o e-mail numa beat tape ou chegou pelo cupom do e-mail) tem os ids dos beats
   do carrinho guardados também no servidor. Carrinho parado ~20 h sem pedido = 1 e-mail (functions/_lib/
   carrinho.js: 1 a cada 7 dias, e de novo só se mexer no carrinho depois disso). Quem não está na lista:
   nada sai daqui. Nada do carrinho é reescrito: só embrulha o updateCart. O avisaCarr é o AVISA_JS do
   carrinho.js, igual no catalogo/app.html e na página do beat. */
(function(){
  function avisaCarr(){try{var q=JSON.parse(localStorage.getItem('cr_avisa')||'null')||{},l=JSON.parse(localStorage.getItem('caramujo_lista_v1')||'null');if(l&&l.email)q.e=l.email;if(!q.e&&!q.c)return;var c=JSON.parse(localStorage.getItem('caramujo_carrinho_v1')||'null'),ids=((c&&c.itens)||[]).filter(function(x){return x&&x.type==='Beat'&&!x.stems&&x.beatId;}).map(function(x){return Number(x.beatId);}).sort(function(a,b){return a-b;}),s=ids.join('.');if(s===(q.s||''))return;fetch('/api/lista',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({carrinho:ids,email:q.e||undefined,cupom:q.c||undefined}),keepalive:true}).then(function(r){if(r.ok){q.s=s;localStorage.setItem('cr_avisa',JSON.stringify(q));}}).catch(function(){});}catch(_){}}
  try{ var g=JSON.parse(localStorage.getItem('cr_cupom_email')||'null'); if(g&&/^LISTA-[A-Z0-9]{4}$/.test(g.c||'')){ var q=JSON.parse(localStorage.getItem('cr_avisa')||'null')||{}; if(q.c!==g.c){ q.c=g.c; localStorage.setItem('cr_avisa',JSON.stringify(q)); } } }catch(_){}
  var t=null, uc=window.updateCart;
  if(typeof uc==='function') window.updateCart=function(){ var r=uc.apply(this,arguments); clearTimeout(t); t=setTimeout(avisaCarr,1500); return r; };
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── CUPOM EM LINHA (02/11/2026, opção B do Bruno) ────────────────────
   No carrinho, no lugar do campo sempre aberto, a linha "Cupom · Adicionar ›". O toque abre o campo de
   sempre (applyCoupon); aplicado, a linha mostra o código, o % e o × (removeCoupon). Campo com código
   (o do link do e-mail) ou com erro fica aberto. Nada do carrinho é reescrito: só embrulha o updateCart
   e o showCouponMsg, como o cupom do e-mail faz. */
(function(){
  var area=document.getElementById('cpCouponArea'), bt=document.getElementById('cpCupomBt'), v=document.getElementById('cpCupomV'),
      x=document.getElementById('cpCupomX'), inp=document.getElementById('cpCouponInput'), msg=document.getElementById('cpCouponMsg'), pn=document.getElementById('cartPanel');
  if(!area||!bt||!v||!x||!inp||!msg) return;
  var aberto=false;
  function pintar(){
    var c=(typeof activeCoupon!=='undefined'&&activeCoupon)||null;
    var abre=!c&&(aberto||!!inp.value||/\berr\b/.test(msg.className));
    area.classList.toggle('aberto',abre); area.classList.toggle('aplicado',!!c);
    if(c){ v.textContent=''; var b=document.createElement('b'); b.textContent=c.code; v.appendChild(b);
      v.appendChild(document.createTextNode((c.fixedPrice!==undefined&&c.fixedPrice!==null)?'R$'+c.fixedPrice:c.pct+'% off')); }
    else v.textContent='Adicionar ›';
    x.hidden=!c; bt.setAttribute('aria-expanded',abre?'true':'false');
  }
  bt.addEventListener('click',function(){ if(typeof activeCoupon!=='undefined'&&activeCoupon) return; aberto=true; pintar(); try{ inp.focus(); }catch(_){} });
  x.addEventListener('click',function(){ aberto=false; if(typeof removeCoupon==='function') removeCoupon(); pintar(); });
  var uc=window.updateCart; if(typeof uc==='function') window.updateCart=function(){ var r=uc.apply(this,arguments); pintar(); return r; };
  var sm=window.showCouponMsg; if(typeof sm==='function') window.showCouponMsg=function(){ var r=sm.apply(this,arguments); pintar(); return r; };
  if(pn&&window.MutationObserver) new MutationObserver(pintar).observe(pn,{attributes:true,attributeFilter:['class']});
  pintar();
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── AVISO DE ADIÇÃO (17/11/2026, ganho rápido do redesenho, prancha O) ─────────────────
   No lugar da meia tela (celular) e do cartão no canto (computador): uma faixa curta presa em cima do player,
   sem véu e sem roubar o foco. Diz o que entrou, quanto sai o próximo beat (Leve mais) e leva pro carrinho.
   Some sozinha em 6 s; mouse em cima ou foco dentro seguram. Só embrulha o confirmAdd: toggleBeat e addSvc
   não mudam. Com o carrinho aberto na tela fica o de antes (toast). */
(function(){
  var $=function(i){return document.getElementById(i);};
  var fx=$('cfFaixa'); if(!fx) return;
  var SOME=6000, relogio=0, apaga=0;
  function nBeats(){ try{ return cart.filter(function(c){ return c.type==='Beat'&&!c.stems; }).length; }catch(_){ return 0; } }
  function item(label){
    var nome=String(label||'').replace(/^"|"$/g,'');
    for(var i=cart.length-1;i>=0;i--){ if(cart[i].name===nome) return cart[i]; }
    return cart[cart.length-1]||null;
  }
  function proximo(){
    var n=nBeats(); if(!n) return '';
    try{ var p=totalDosBeats(n+1)-totalDosBeats(n), cheio=totalDosBeats(1); return p<cheio?'Próximo beat: R$'+p:''; }catch(_){ return ''; }
  }
  // fica logo acima do player quando ele está na tela
  function posicionar(){
    var bar=$('npBar'), h=0;
    if(bar&&bar.classList.contains('on')&&!bar.classList.contains('aberta')){ var r=bar.getBoundingClientRect(); h=Math.max(0,innerHeight-r.top); }
    fx.style.bottom=(h+8)+'px';
  }
  function parar(){ clearTimeout(relogio); clearTimeout(apaga); fx.classList.remove('saindo'); }
  function agendar(ms){ parar(); relogio=setTimeout(function(){ fx.classList.add('saindo'); apaga=setTimeout(fechar,400); },ms); }
  function fechar(){ parar(); fx.hidden=true; }
  function mostrar(label){
    var c=item(label); if(!c) return;
    $('cfNome').textContent=c.name;
    var px=proximo(); $('cfProx').textContent=c.type==='Beat'?px:'Entrega em 2 a 3 semanas';
    $('cfProx').hidden=!$('cfProx').textContent;
    $('cfVer').setAttribute('aria-label','Ver carrinho, '+cart.reduce(function(s,x){ return s+(x.qty||1); },0)+' itens');
    posicionar(); fx.hidden=false; fx.classList.remove('saindo');
    agendar(SOME);
  }
  // só o mouse de verdade segura (no celular o toque gera "mouse em cima" e a faixa nunca sumiria)
  fx.addEventListener('pointerenter',function(e){ if(e.pointerType==='mouse') parar(); });
  fx.addEventListener('pointerleave',function(e){ if(e.pointerType==='mouse'&&!fx.hidden) agendar(SOME/2); });
  fx.addEventListener('focusin',function(e){ if(e.target&&e.target.matches&&e.target.matches(':focus-visible')) parar(); });
  fx.addEventListener('focusout',function(){ if(!fx.hidden) agendar(SOME/2); });
  addEventListener('resize',function(){ if(!fx.hidden) posicionar(); });
  window.fecharAvisoCarrinho=fechar;
  window.verCarrinhoDoAviso=function(){ fechar(); try{ openCart(); }catch(_){} };
  var ca=window.confirmAdd, pn=$('cartPanel');
  if(typeof ca==='function') window.confirmAdd=function(label){ if(pn&&pn.classList.contains('open')) return ca.apply(this,arguments); try{ cartOpenedOnce=true; }catch(_){} mostrar(label); };
  if(pn&&window.MutationObserver) new MutationObserver(function(){ if(pn.classList.contains('open')) fechar(); }).observe(pn,{attributes:true,attributeFilter:['class']});
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── DEEP-LINK POR BEAT (#beat=slug e #add=slug) ──────────────────
   Abre o site direto num beat: acha pelo nome, mostra, rola e toca.
   #add faz o mesmo e ainda joga o beat no carrinho, já aberto: é o link
   do botão de carrinho das beat tapes.
   Ao tocar qualquer beat, atualiza a URL (link compartilhável). */
(function(){
  function slugify(s){return (s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');}
  function beatSlug(b){return slugify(b&&b.name);}

  // espera a linha do beat existir na página e o MP3 dele estar conhecido, aí toca
  function deepLinkPlay(id){
    var start=Date.now();
    (function espera(){
      var pronto=window.__VIT_OK && (window.__VIT[String(id)]||{}).mp3;
      if(pronto && document.querySelector('#beatCards .item[data-bid="'+id+'"]')){
        try{ window.tocarBeat(id); }catch(_){}
        return;
      }
      if(Date.now()-start<15000) setTimeout(espera,250);
    })();
  }

  // Veio do catálogo de uma beat tape: joga no carrinho e abre o carrinho,
  // pronto pro checkout. Beat que já estava lá dentro não é tirado.
  function paraOCarrinho(b){
    try{
      if(b.sold) return;
      var ja = typeof cart!=='undefined' && cart.some(function(c){return c.beatId===b.id&&!c.stems;});
      if(!ja && typeof toggleBeat==='function') toggleBeat(b.id,false);
      if(typeof openCart==='function') openCart();
      if(history.replaceState) history.replaceState(null,'','#beat='+beatSlug(b));
    }catch(_){}
  }

  function openBeatFromHash(){
    var m=(location.hash||'').match(/^#(beat|add)=(.+)$/i);
    if(!m) return;
    var modo=m[1].toLowerCase();
    var target=slugify(decodeURIComponent(m[2]));
    if(!target) return;
    var b=BEATS.find(function(x){return beatSlug(x)===target;});
    if(!b) return;
    // reseta filtros pra garantir que o beat apareça
    curFilt='todos'; showAvailOnly=false; beatQuery='';
    var st=document.getElementById('beatSearchTop'); if(st)st.value='';
    var sb=document.getElementById('beatSearchBottom'); if(sb)sb.value='';
    document.querySelectorAll('.ft:not(#filtAvail)').forEach(function(x){var oc=x.getAttribute('onclick')||'';x.classList.toggle('on',oc.indexOf("'todos'")>-1);});
    var fa=document.getElementById('filtAvail'); if(fa){fa.classList.remove('on');fa.setAttribute('aria-checked','false');}
    // acha a página na mesma ordenação do renderCards
    var src=BEATS.slice();
    if(typeof ordenarBeats==='function') ordenarBeats(src);
    var idx=src.findIndex(function(x){return x.id===b.id;});
    if(idx>=0) curPage=Math.floor(idx/porPagina())+1;
    renderCards();
    // rola até o card e destaca
    setTimeout(function(){
      var card=document.querySelector('#beatCards .item[data-bid="'+b.id+'"]');
      if(card){card.scrollIntoView({behavior:'smooth',block:'center'});card.classList.add('lucky-hit');setTimeout(function(){card.classList.remove('lucky-hit');},2800);}
    },220);
    if(modo==='add') paraOCarrinho(b);
    deepLinkPlay(b.id);   // beat vendido também toca: prova social
  }

  // ao tocar um beat, grava #beat=slug na URL (sem recarregar nem re-disparar o deep-link)
  var _npSet=window.npSet;
  if(typeof _npSet==='function'){
    window.npSet=function(w,bid){
      _npSet(w,bid);
      try{var b=BEATS.find(function(x){return String(x.id)===String(bid);});if(b&&history.replaceState)history.replaceState(null,'','#beat='+beatSlug(b));}catch(_){}
    };
  }

  // o voltar que só fechou uma folha (carrinho, checkout...) não reabre o beat do endereço (03/10/2026)
  window.addEventListener('hashchange',function(){ if(Date.now()-(window.__folhaVolta||0)<800) return; if(/^#(beat|add)=/i.test(location.hash)) openBeatFromHash(); });
  if(/^#(beat|add)=/i.test(location.hash)){
    if(document.readyState!=='loading') openBeatFromHash();
    else document.addEventListener('DOMContentLoaded',openBeatFromHash);
  }

  // #carrinho (03/10/2026): o carrinho do topo das páginas de beat e de gênero abre o
  // carrinho daqui, com o que a pessoa já tinha guardado. O endereço volta limpo.
  function abreCarrinhoDoLink(){
    try{
      if(typeof openCart==='function') openCart();
      if(history.replaceState) history.replaceState(null,'',location.pathname+location.search);
    }catch(_){}
  }
  if(location.hash==='#carrinho'){
    if(document.readyState!=='loading') setTimeout(abreCarrinhoDoLink,300);
    else document.addEventListener('DOMContentLoaded',function(){ setTimeout(abreCarrinhoDoLink,300); });
  }
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── LINK DE BEAT + FUNIL DE VENDA (24/09/2026) ───────────────────────
   1) Compartilhar: o botão da barra do pé manda caramujorecords.com.br/b/<slug>,
      que abre com prévia (capa, nome, ficha) no Direct, no WhatsApp e no story.
   2) Funil: avisa /api/funil em que etapa a visita chegou (visita, play,
      carrinho, checkout, pagamento, pago), uma vez por etapa por aba.
      Nada pessoal: a sessão é um número aleatório que morre com a aba.
      As funções do checkout NÃO foram editadas: eu só envelopo por fora. */
(function(){
  function slugify(s){return (s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');}
  function beatAtual(){
    try{
      var bar=document.getElementById('npBar'); var id=bar&&bar.dataset.bid;
      return id?BEATS.find(function(b){return String(b.id)===String(id);}):null;
    }catch(_){ return null; }
  }

  /* ---------- compartilhar ---------- */
  // Folha do assets/story.js: prévia, texto do cupom, "Postar no story" (vídeo de 15s
  // com o trecho que está tocando, ou a arte) e "Enviar o link". O link do story leva
  // ?de=story pro funil saber de onde veio. O arquivo vem uns segundos depois do
  // primeiro play (20KB), pra folha abrir na hora quando a pessoa tocar em compartilhar.
  var storyJs=null;
  function carregarStory(){
    if(window.CaramujoStory) return Promise.resolve();
    if(storyJs) return storyJs;
    storyJs=new Promise(function(ok,falha){
      var s=document.createElement('script'); s.src='/assets/story.js?v=2026-10-10a';
      s.onload=ok; s.onerror=function(){ storyJs=null; falha(); };
      document.head.appendChild(s);
    });
    return storyJs;
  }
  // Safari antigo só grava o som do vídeo com o áudio destravado NESTE toque
  function destravarSom(){
    try{
      if(window.AudioEncoder||!window.MediaRecorder) return;
      var AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
      if(!window.__csAC) window.__csAC=new AC();
      if(window.__csAC.state==='suspended') window.__csAC.resume();
    }catch(_){}
  }
  // a prévia do trecho toca num player da folha; o celular só deixa tocar depois de um
  // toque, então ele nasce aqui, no toque de compartilhar (mudo até a folha achar o trecho)
  function destravarPrevia(src){
    try{
      var a=window.__csPrevia||(window.__csPrevia=new Audio());
      a.preload='auto';
      if(a.__src!==src){ a.src=src; a.__src=src; }
      a.muted=true;
      var p=a.play(); if(p&&p.catch) p.catch(function(){});
    }catch(_){}
  }
  function soltarPrevia(){ try{ if(window.__csPrevia) window.__csPrevia.pause(); }catch(_){} }
  function soLink(url){
    var computador=false; try{ computador=matchMedia('(hover: hover) and (pointer: fine)').matches; }catch(_){}
    if(navigator.share && !computador){ navigator.share({url:url}).catch(function(){}); return; }
    var aviso=function(){ try{ showToast('Link do beat copiado'); }catch(_){} };
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(aviso,function(){ prompt('Copia o link do beat:',url); });
    else prompt('Copia o link do beat:',url);
  }
  window.__csPreparar=function(){
    var ocioso=window.requestIdleCallback||function(f){ setTimeout(f,1500); };
    setTimeout(function(){ ocioso(function(){ carregarStory().catch(function(){}); }); },3000);
    window.__csPreparar=function(){};
  };
  window.npCompartilhar=function(){
    var b=beatAtual(); if(!b) return;
    destravarSom();
    var sl=slugify(b.name);
    var url=location.origin+'/b/'+sl;
    var f=(window.__VIT||{})[String(b.id)]||{};
    var som=window.__npSom&&window.__npSom();
    // o beat do site para e a folha toca o trecho que vai pro story
    if(som&&!som.paused) som.pause();
    if(f.mp3) destravarPrevia(f.mp3);
    carregarStory().then(function(){
      window.CaramujoStory.abrir({
        tema:'site', titulo:b.name,
        url:url, urlStory:url+'?de=story', nomeArquivo:'caramujo-'+sl,
        arte:{ capa:f.capaG||null, titulo:b.name,
          ficha:[(typeof GENRE_LABELS!=='undefined'&&GENRE_LABELS[b.genre])||b.genre, b.bpm?b.bpm+' BPM':'', b.key] },
        // o trecho sai dos 15s mais fortes do beat (onda); sem onda, de onde está tocando
        audio:f.mp3?{ src:f.mp3, inicio:(som&&som.currentTime)||0, dur:f.dur||(som&&som.duration)||0 }:null,
        pausar:function(){ if(som&&!som.paused) som.pause(); },   // não toca junto com o Instagram nem com a prévia do trecho
        avisar:function(m){ try{ showToast(m); }catch(_){} }
      });
    }).catch(function(){ soltarPrevia(); soLink(url); });   // sem a folha, o compartilhar de sempre
  };

  /* ---------- funil ---------- */
  var ls=function(k,v){ try{ if(v===undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k,v); }catch(_){ return null; } };
  try{ if(navigator.webdriver) return; }catch(_){}

  var sessao=ls('cr_sessao');
  if(!sessao){
    try{ var r=new Uint32Array(3); crypto.getRandomValues(r); sessao=Array.prototype.map.call(r,function(n){return n.toString(36);}).join('').slice(0,24); }
    catch(_){ sessao=(Date.now().toString(36)+Math.random().toString(36).slice(2)).slice(0,24); }
    if(sessao.length<10) sessao=(sessao+'0000000000').slice(0,10);
    ls('cr_sessao',sessao);
  }
  var aparelho=(function(){ try{ return (matchMedia('(max-width: 760px)').matches||/Mobi|Android|iPhone/i.test(navigator.userAgent))?'celular':'computador'; }catch(_){ return 'computador'; } })();

  // De onde veio: ?de=<rótulo> manda (bio do Instagram, link de beat, story);
  // senão, o app que abriu o link ou o site anterior. Guardado na aba.
  var origem=ls('cr_origem');
  if(!origem){
    var de=null; try{ de=new URLSearchParams(location.search).get('de'); }catch(_){}
    var ua=navigator.userAgent||'', ref=''; try{ ref=document.referrer?new URL(document.referrer).hostname:''; }catch(_){}
    if(de) origem=de.toLowerCase().replace(/[^a-z0-9-]/g,'').slice(0,40)||'direto';
    else if(/^#add=/i.test(location.hash)) origem='beat-tape';
    else if(/Instagram/i.test(ua)||/instagram\.com$/.test(ref)) origem='instagram';
    else if(/FBAN|FBAV/i.test(ua)||/facebook\.com$/.test(ref)) origem='facebook';
    else if(/WhatsApp/i.test(ua)||/whatsapp/.test(ref)) origem='whatsapp';
    else if(/TikTok|musical_ly|BytedanceWebview/i.test(ua)||/tiktok\.com$/.test(ref)) origem='tiktok';
    else if(/youtube\.com$|youtu\.be$/.test(ref)) origem='youtube';
    else if(/(^|\.)google\./.test(ref)) origem='google';
    else if(/bing\.com$|duckduckgo\.com$/.test(ref)) origem='busca';
    else if(ref && ref===location.hostname){                     // veio de uma página de tape
      var cam=''; try{ cam=new URL(document.referrer).pathname.split('/').filter(Boolean); }catch(_){ cam=[]; }
      origem=cam[0]==='beat' ? 'pagina-beat' : cam[0]==='beats' ? 'pagina-genero'
        : (cam.length===2 && cam[0]!=='b') ? ('tape-'+cam[0]).slice(0,40) : 'beat-tape';
    }
    else if(ref) origem='outro-site';
    else origem='direto';
    ls('cr_origem',origem);
  }
  // a 1ª visita do aparelho (17/10/2026): por onde a pessoa conheceu; vale 90 dias (vai junto da compra)
  try{ var pr=JSON.parse(localStorage.getItem('cr_primeira')||'null'); if(!pr||!pr.o||Date.now()-pr.t>90*864e5) localStorage.setItem('cr_primeira',JSON.stringify({o:origem,t:Date.now()})); }catch(_){}
  // o ?de= já cumpriu o papel: sai da barra de endereço (o #beat= fica)
  try{ if(/[?&]de=/.test(location.search)&&history.replaceState) history.replaceState(null,'',location.pathname+location.hash); }catch(_){}

  // um aviso por beat por visita: quais beats tocaram e quais foram pro carrinho
  function porBeat(tipo,beatId){
    var n=Number(beatId); if(!(n>0)) return;
    if(ls('cr_b_'+tipo+'_'+n)) return;
    ls('cr_b_'+tipo+'_'+n,'1');
    var txt=JSON.stringify({s:sessao,e:tipo,a:aparelho,o:origem,b:n});
    try{
      if(navigator.sendBeacon && navigator.sendBeacon('/api/funil',txt)) return;
      fetch('/api/funil',{method:'POST',body:txt,keepalive:true}).catch(function(){});
    }catch(_){}
  }

  function marca(etapa,beatId){
    if(ls('cr_f_'+etapa)) return;
    ls('cr_f_'+etapa,'1');
    var corpo={s:sessao,e:etapa,a:aparelho,o:origem};
    var n=Number(beatId); if(n>0) corpo.b=n;
    var txt=JSON.stringify(corpo);
    try{
      if(navigator.sendBeacon && navigator.sendBeacon('/api/funil',txt)) return;
      fetch('/api/funil',{method:'POST',body:txt,keepalive:true}).catch(function(){});
    }catch(_){}
  }
  window.__funil=marca;
  // 14/11/2026: a visita usou um recurso da vitrine (fileira, busca, ficha, salvar). 1 aviso por recurso por aba, sem nada pessoal.
  window.__uso=function(recurso){ marca('uso-'+recurso); };

  function envolve(nome,antes,depois){
    var orig=window[nome]; if(typeof orig!=='function') return;
    window[nome]=function(){
      var ctx=antes?antes.apply(this,arguments):null;
      var r=orig.apply(this,arguments);
      try{ depois&&depois(ctx,arguments,r); }catch(_){}
      return r;
    };
  }
  var qtd=function(){ try{ return cart.reduce(function(s,c){return s+(c.qty||1);},0); }catch(_){ return 0; } };

  // play só conta quando o som sai de verdade: link aberto sem toque (deep-link)
  // pode ter o autoplay barrado pelo celular. O ícone de pause (rect) é a prova.
  var tocandoMesmo=function(){ var b=document.getElementById('npPlay'); return !!(b&&/rect/.test(b.innerHTML)); };
  var confere=function(id){ [700,2500].forEach(function(t){ setTimeout(function(){ if(tocandoMesmo()){ marca('play',id); porBeat('toque',id); } },t); }); };
  envolve('tocarBeat',null,function(_,a){ confere(a[0]); });
  envolve('npToggle',null,function(){ var b=beatAtual(); confere(b&&b.id); });
  ['toggleBeat','addSvc'].forEach(function(nome){
    envolve(nome,function(){ return qtd(); },function(antes,a){
      if(qtd()>antes){ marca('carrinho',nome==='toggleBeat'?a[0]:null); if(nome==='toggleBeat') porBeat('adicao',a[0]); }
    });
  });
  envolve('openCheckout',null,function(){ try{ if(cart.length) marca('checkout'); }catch(_){} });
  // goToPayment é async: conta quando a promessa termina com o passo 2 na tela
  // (formulário válido e pagamento montado, ou o PIX manual de reserva)
  var passo2=function(){ try{ return document.getElementById('mpStep2').style.display==='block'; }catch(_){ return false; } };
  envolve('goToPayment',null,function(_,__,r){
    if(passo2()) marca('pagamento');
    if(r&&typeof r.then==='function') r.then(function(){ if(passo2()) marca('pagamento'); },function(){});
  });
  envolve('showPixConfirmed',null,function(){ marca('pago'); });
  envolve('updateCart',null,function(){ if(window.pintarPrecoPe) window.pintarPrecoPe(); });

  if(document.readyState==='complete') marca('visita');
  else window.addEventListener('load',function(){ marca('visita'); });
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── PIX: VOLTOU DO APP DO BANCO (03/10/2026) ──────────────────────────
   No celular a pessoa copia o código, paga no app do banco e volta pro site.
   1) A conferência automática roda de 5 em 5 (depois 8, 12) segundos; quando a aba
      volta a aparecer, confiro na hora, e o PEDIDO CONFIRMADO aparece sem espera.
   2) O PIX gerado fica guardado no navegador por 2 horas. Se o celular recarregou a
      página na volta do banco (o iPhone faz isso) ou a pessoa fechou no X, aparece a
      faixa "Seu PIX de R$ X tá aguardando" com VER O PIX e DESCARTAR. Pagamento
      aprovado nesse meio tempo: abre o PEDIDO CONFIRMADO de sempre.
   Só envelopo por fora: startPixPolling, showPixConfirmed e closeCheckout seguem iguais. */
(function(){
  var pagamento=null, conferindo=false;
  var CHAVE='caramujo_pix_v1', VALE=2*3600e3;
  var $=function(i){ return document.getElementById(i); };
  var orig=window.startPixPolling;
  if(typeof orig!=='function') return;

  function lerGuardado(){
    try{ var g=JSON.parse(localStorage.getItem(CHAVE)||'null'); if(g&&g.id&&g.at&&Date.now()-g.at<VALE) return g; localStorage.removeItem(CHAVE); }catch(_){}
    return null;
  }
  function esquecer(){ try{ localStorage.removeItem(CHAVE); }catch(_){} }
  function guardar(id){
    try{
      var ant=lerGuardado();
      if(ant&&ant.id===String(id)) return;          // reaberto pela faixa: vale o que foi guardado
      aplicarLeveMais(); var sub=cart.reduce(function(s,c){return s+c.price;},0), total=sub-calcDiscount(sub);
      var itens=cart.map(function(c){ return c.qty&&c.qty>1 ? c.name+' x'+c.qty : c.name; }).join(', ');
      var g={ id:String(id), at:Date.now(), total:total, itens:itens,
        un:cart.reduce(function(s,c){return s+(c.qty||1);},0),
        qr:($('mpPixQrImg')||{}).src||'', code:($('mpPixCode')||{}).value||'' };
      localStorage.setItem(CHAVE,JSON.stringify(g));
    }catch(_){}
  }

  window.startPixPolling=function(id){
    pagamento=id||null;
    if(id) guardar(id);
    esconderFaixa();
    return orig.apply(this,arguments);
  };
  var origOk=window.showPixConfirmed;
  if(typeof origOk==='function') window.showPixConfirmed=function(){ esquecer(); esconderFaixa(); return origOk.apply(this,arguments); };
  var origFecha=window.closeCheckout;
  if(typeof origFecha==='function') window.closeCheckout=function(){
    var r=origFecha.apply(this,arguments);
    // fechou no X com o PIX ainda aberto: a faixa fica como caminho de volta
    try{ var g=lerGuardado(); if(g) mostrarFaixa(g); }catch(_){}
    return r;
  };

  function pendente(){
    var p=$('mpPixPending'), m=$('mpModal');
    return !!(pagamento && p && p.style.display==='block' && m && m.classList.contains('open'));
  }
  document.addEventListener('visibilitychange',function(){
    if(document.visibilityState!=='visible' || conferindo || !pendente()) return;
    conferindo=true;
    fetch('/api/check-payment?id='+encodeURIComponent(pagamento),{cache:'no-store'})
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(d){ if(d && d.status==='approved' && pendente()) showPixConfirmed(); })
      .catch(function(){})
      .then(function(){ conferindo=false; });
  });

  /* ---------- a faixa ---------- */
  function rs(v){ return 'R$ '+String(v); }
  function esconderFaixa(){ var f=$('pixVolta'); if(f) f.hidden=true; }
  function mostrarFaixa(g){
    var f=$('pixVolta'); if(!f) return;
    $('pixVoltaTit').textContent='Seu PIX de '+rs(g.total)+' tá aguardando';
    $('pixVoltaSub').textContent=g.itens||'';
    f.hidden=false;
  }
  function abrirPix(g){
    esconderFaixa();
    try{
      $('mpModalSub').textContent=g.un+' ite'+(g.un===1?'m':'ns')+' · '+rs(g.total);
      $('mpStep1').style.display='none'; $('mpStep2').style.display='none'; $('mpStep3').style.display='block';
      $('mpPixConfirmed').style.display='none'; $('mpPixPending').style.display='block';
      $('mpContractDownload').style.display='none';
      if(g.qr) $('mpPixQrImg').src=g.qr;
      $('mpPixCode').value=g.code||'';
      $('mpPixStatusText').textContent='Aguardando pagamento…';
      $('overlay').classList.add('on'); $('mpModal').classList.add('open');
      startPixPolling(g.id);
    }catch(_){}
  }
  function conferirGuardado(g){
    fetch('/api/check-payment?id='+encodeURIComponent(g.id),{cache:'no-store'})
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(d){
        var st=d&&d.status;
        if(st==='approved'){
          // pagou enquanto a página recarregava: o PEDIDO CONFIRMADO de sempre
          try{
            $('mpModalSub').textContent=g.un+' ite'+(g.un===1?'m':'ns')+' · '+rs(g.total);
            $('mpStep1').style.display='none'; $('mpStep2').style.display='none'; $('mpStep3').style.display='block';
            $('overlay').classList.add('on'); $('mpModal').classList.add('open');
          }catch(_){}
          showPixConfirmed();
        } else if(st==='pending'||st==='in_process'||!st){ mostrarFaixa(g); }   // sem resposta: mostra e confere no VER
        else esquecer();                                                         // recusado, cancelado, vencido
      })
      .catch(function(){ mostrarFaixa(g); });
  }
  function ligarFaixa(){
    var ver=$('pixVoltaVer'), des=$('pixVoltaDescarta');
    if(ver) ver.addEventListener('click',function(){ var g=lerGuardado(); if(g) abrirPix(g); else esconderFaixa(); });
    if(des) des.addEventListener('click',function(){ esquecer(); esconderFaixa(); });
    var g=lerGuardado(); if(g) conferirGuardado(g);
  }
  if(document.readyState!=='loading') ligarFaixa(); else document.addEventListener('DOMContentLoaded',ligarFaixa);
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── ENTREGA NA HORA (10/10/2026) ──────────────────────────────────────
   Com a chave ligada no painel, o create-payment devolve o link do pedido (/pedido/<token>)
   com o WAV, o MP3 e o contrato do beat. Por fora do checkout: guardo o link quando a resposta
   chega e, no PEDIDO CONFIRMADO, entra o botão BAIXAR SEUS ARQUIVOS e o texto certo. Sem link
   (chave desligada, carrinho sem beat), a tela fica igual. O link fica guardado 2 horas, pra
   quem paga o PIX no app do banco e volta com a página recarregada. */
(function(){
  var CHAVE='caramujo_pedido_v1', VALE=2*3600e3, link=null, tudo=false, nBeats=1, tipo=null;
  // cupom da lista usado (24/10/2026): compra confirmada com cupom LISTA- marca o cadastro deste aparelho
  // como "sem cupom" e a caixa da lista na página da tape some até a próxima beat tape
  var cupomLista=null;
  var $=function(i){ return document.getElementById(i); };
  var f=window.fetch;
  if(typeof f!=='function'||typeof window.showPixConfirmed!=='function') return;
  window.fetch=function(u){
    var p=f.apply(this,arguments);
    try{
      if(String(u&&u.url||u).indexOf('/api/create-payment')>-1){
        link=null; tudo=false; tipo=null; tirar();
        try{ var corpo=JSON.parse((arguments[1]&&arguments[1].body)||'{}'); nBeats=(corpo.items||[]).filter(function(i){ return i&&i.type==='Beat'; }).length||1; var cc=corpo.couponCode; cupomLista=(cc&&/^LISTA-/i.test(cc))?String(cc).toUpperCase():null; }catch(_){ nBeats=1; }
        try{ localStorage.removeItem(CHAVE); }catch(_){}
        p.then(function(r){
          return r.clone().json().then(function(d){
            if(d&&d.success&&typeof d.pedido==='string'&&/^\/pedido\/[A-Za-z0-9_-]{20,40}$/.test(d.pedido)){
              link=d.pedido; tudo=!!d.pedidoTudo; tipo=d.pedidoTipo||null;
              try{ localStorage.setItem(CHAVE,JSON.stringify({ id:String(d.paymentId||''), link:link, tudo:tudo, n:nBeats, tipo:tipo, at:Date.now() })); }catch(_){}
            }
          });
        }).catch(function(){});
      }
    }catch(_){}
    return p;
  };
  function guardado(){
    try{ var g=JSON.parse(localStorage.getItem(CHAVE)||'null'); if(g&&g.link&&g.at&&Date.now()-g.at<VALE) return g; }catch(_){}
    return null;
  }
  function tirar(){
    ['mpPedidoBtn','mpPedidoNota'].forEach(function(i){ var a=$(i); if(a&&a.parentNode) a.parentNode.removeChild(a); });
    var box=$('mpPixConfirmed'), p=box&&box.querySelector('p');
    if(p&&p.__antes){ p.innerHTML=p.__antes; p.__antes=null; }
    var c=$('mpContractDownload'); if(c&&c.__escondido){ c.__escondido=false; c.style.display=c.__antes||''; }
  }
  function mostrar(tenta){
    var l=link, t=tudo, n=nBeats, tp=tipo;
    if(!l){ var g=guardado(); if(g){ l=g.link; t=!!g.tudo; n=g.n||1; tp=g.tipo||null; } }
    // a resposta do pagamento pode chegar um instante depois da tela: espera um pouco
    if(!l){ if((tenta||0)<15) setTimeout(function(){ mostrar((tenta||0)+1); },120); return; }
    var box=$('mpPixConfirmed'); if(!box) return;
    var p=box.querySelector('p');
    if(p){
      if(!p.__antes) p.__antes=p.innerHTML;
      p.textContent=t?(n>1?'Os beats já são seus. Na página do pedido estão os WAV, os MP3 e o contrato no seu nome.':'O beat já é seu. Na página do pedido estão o WAV, o MP3 e o contrato no seu nome.')
        :tp==='servico'?'O próximo passo é seu: na página do pedido você manda o que o @rideblan33 precisa pra começar (as vozes, a faixa ou a referência).'
        :'Os beats já estão na página do pedido, com o WAV, o MP3 e o contrato. Lá também você manda o que o @rideblan33 precisa pros serviços.';
    }
    // o contrato mora na página do pedido: o botão daqui some (11/10/2026)
    var c=$('mpContractDownload');
    if(c&&!c.__escondido){ c.__antes=c.style.display; c.__escondido=true; c.style.display='none'; }
    var a=$('mpPedidoBtn');
    if(!a){
      a=document.createElement('a'); a.id='mpPedidoBtn'; a.className='mp-btn-primary';
      a.target='_blank'; a.rel='noopener';
      a.style.cssText='display:block;box-sizing:border-box;text-align:center;text-decoration:none;';
      a.textContent=tp==='servico'?'ABRIR MEU PEDIDO →':'↓ BAIXAR SEUS ARQUIVOS';
      box.insertBefore(a,c);
      var n=document.createElement('p'); n.id='mpPedidoNota'; n.className='mp-ok-nota';
      n.textContent='O mesmo link foi pro seu e-mail.';
      box.insertBefore(n,c);
    }
    a.href=l;
  }
  var orig=window.showPixConfirmed;
  window.showPixConfirmed=function(){
    var r=orig.apply(this,arguments);
    try{ mostrar(0); }catch(_){}
    try{ if(cupomLista){ var g=JSON.parse(localStorage.getItem('caramujo_lista_v1')||'null'); if(g&&g.email){ g.status='sem-cupom'; g.usou=cupomLista; localStorage.setItem('caramujo_lista_v1',JSON.stringify(g)); } } }catch(_){}
    return r;
  };
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── CHECKOUT QUE LEMBRA (03/10/2026) ──────────────────────────────────
   O openCheckout limpa os campos a cada abertura: quem fechava pra pegar mais um beat
   digitava tudo de novo. Agora e-mail, nome artístico e nome completo ficam guardados
   neste navegador (vêm prontos na próxima compra também). O CPF fica só enquanto a
   página está aberta, nunca guardado. O aceite dos termos segue desmarcado toda vez. */
(function(){
  var CHAVE='caramujo_comprador_v1', GUARDA=['mpEmail','mpArtist','mpName'];
  var cpfDaVez='';
  var orig=window.openCheckout;
  if(typeof orig!=='function') return;
  function ler(){ try{ return JSON.parse(localStorage.getItem(CHAVE)||'null')||{}; }catch(_){ return {}; } }
  function guardar(){
    try{
      var o={};
      GUARDA.forEach(function(id){ var e=document.getElementById(id); if(e&&e.value.trim()) o[id]=e.value.trim().slice(0,120); });
      localStorage.setItem(CHAVE,JSON.stringify(o));
    }catch(_){}
    var c=document.getElementById('mpCpf'); if(c) cpfDaVez=c.value;
  }
  window.openCheckout=function(){
    var r=orig.apply(this,arguments);
    try{
      var o=ler();
      GUARDA.forEach(function(id){ var e=document.getElementById(id); if(e&&!e.value&&o[id]) e.value=o[id]; });
      var c=document.getElementById('mpCpf'); if(c&&!c.value&&cpfDaVez) c.value=cpfDaVez;
    }catch(_){}
    return r;
  };
  GUARDA.concat(['mpCpf']).forEach(function(id){
    var e=document.getElementById(id);
    if(e){ e.addEventListener('change',guardar); e.addEventListener('blur',guardar); }
  });
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── VOLTAR DO CELULAR FECHA A FOLHA (03/10/2026) ──────────────────────
   Carrinho, escolha do pacote, checkout, mídia ampliada, menu e a folha de compartilhar:
   o voltar do Android (e o gesto de voltar do iPhone) fecha o que está aberto em vez de
   sair do site. Fechou pelo X: a entrada extra do histórico sai junto. Com o PIX na tela,
   o voltar não fecha (pararia a conferência do pagamento): avisa como sair.
   Só observo e chamo as funções de fechar de sempre; nenhuma função do checkout mudou. */
(function(){
  if(!window.history||!history.pushState||!window.MutationObserver) return;
  var $=function(i){ return document.getElementById(i); };
  var tem=function(id,c){ var e=$(id); return !!(e&&e.classList.contains(c)); };
  var folhas=[
    // ficha do beat (rodada AH, 10/11/2026)
    { aberta:function(){ return !!(window.fichaAberta&&window.fichaAberta()); }, fechar:function(){ if(window.fecharFicha) window.fecharFicha(); } },
    // meia tela do carrinho (02/11/2026, ideia 9)
    { aberta:function(){ var v=document.querySelector('.cs-veu'); return !!(v&&!v.hidden); },
      fechar:function(){ try{ window.CaramujoStory.fechar(); }catch(_){} } },
    { aberta:function(){ return tem('mpModal','open'); }, fechar:function(){ closeCheckout(); },
      segura:function(){ var p=$('mpPixPending'); return !!(p&&p.style.display==='block'); } },
    { aberta:function(){ return tem('cartPanel','open'); }, fechar:function(){ closeAll(); } },
    { aberta:function(){ var l=document.querySelector('.nav-links'); return !!(l&&l.classList.contains('open')); },
      fechar:function(){ toggleMenu(); } },
    // menus da barra dos beats (16/10/2026): no celular são folhas que sobem de baixo
    { aberta:function(){ return !!document.querySelector('#nbar .mn:not([hidden])'); },
      fechar:function(){ if(window.fecharMenusBarra) window.fecharMenusBarra(); } }
  ];
  var MARCA={folha:1}, empilhado=false, proprio=false, urlTopo=null, y=null, lenTopo=0, linkEm=0;
  // voltar no histórico devolveria a rolagem de quando a folha abriu: com a folha aberta o
  // navegador não mexe na rolagem (manual) e a página fica onde a pessoa está
  function manual(on){ try{ history.scrollRestoration=on?'manual':'auto'; }catch(_){} }
  window.addEventListener('scroll',function(){ if(empilhado) y=window.pageYOffset; },{passive:true});
  function fica(){ if(y===null) return; var alvo=y; y=null; try{ window.scrollTo({top:alvo,behavior:'instant'}); }catch(_){ window.scrollTo(0,alvo); } }
  // fechou a folha tocando num link (Ver pacotes, item do menu): a navegação é do link
  document.addEventListener('click',function(e){ var a=e.target&&e.target.closest&&e.target.closest('a[href]'); if(a) linkEm=Date.now(); },true);
  // outro código troca o endereço (#beat=) com replaceState: a marca da folha não pode sumir
  var trocaOrig=history.replaceState.bind(history);
  history.replaceState=function(st,t,u){
    if(empilhado&&(st===null||st===undefined)) st=MARCA;
    var r=trocaOrig(st,t,u); if(empilhado) urlTopo=location.href; return r;
  };
  function topo(){ for(var i=0;i<folhas.length;i++){ try{ if(folhas[i].aberta()) return folhas[i]; }catch(_){} } return null; }
  function confere(){
    var f=topo();
    if(f&&!empilhado){ empilhado=true; y=window.pageYOffset; manual(true); history.pushState(MARCA,'',location.href); urlTopo=location.href; lenTopo=history.length; return; }
    if(!f&&empilhado){
      empilhado=false;
      var antes=location.href;
      // fechou pelo X: tira a entrada extra, se ninguém navegou (link #pacotes etc.) no meio tempo
      setTimeout(function(){
        if(!empilhado && location.href===antes && Date.now()-linkEm>400 && history.state && history.state.folha){ proprio=true; y=window.pageYOffset; window.__folhaVolta=Date.now(); history.back(); }
        else if(!empilhado){ y=null; manual(false); }
      },0);
    }
  }
  window.addEventListener('popstate',function(){
    // a entrada de baixo pode ter o #beat= de antes: fica o endereço de agora
    var volta=function(){ if(urlTopo&&urlTopo!==location.href) trocaOrig(null,'',urlTopo); urlTopo=null; };
    if(proprio){ proprio=false; window.__folhaVolta=Date.now(); volta(); fica(); manual(false); return; }
    if(!empilhado) return;
    // link pra uma parte da página (#pacotes, #add= vindo da tape) também dispara popstate,
    // mas cria uma entrada nova: isso é ir pra frente, não voltar. A folha segue como está.
    if(history.length>lenTopo){ empilhado=false; urlTopo=null; y=null; manual(false); return; }
    empilhado=false;
    window.__folhaVolta=Date.now();
    var f=topo(); if(!f){ volta(); fica(); manual(false); return; }
    if(f.segura&&f.segura()){
      var guarda=y;
      empilhado=true; history.pushState(MARCA,'',urlTopo||location.href); lenTopo=history.length; fica(); y=guarda;
      try{ showToast('Seu PIX segue aberto aqui. Pra sair, toque no X.',4000); }catch(_){}
      return;
    }
    volta(); fica(); manual(false);
    try{ f.fechar(); }catch(_){}
  });
  new MutationObserver(confere).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class','hidden']});
  // Esc fecha o checkout (28/12/2026). Na etapa do pagamento e com o PIX na tela não fecha: um Esc sem
  // querer derrubaria um pagamento em andamento. Aí avisa como sair, igual ao voltar do celular.
  document.addEventListener('keydown',function(e){
    if(e.key!=='Escape'||e.isComposing||!tem('mpModal','open')) return;
    var p2=$('mpStep2'), pix=$('mpPixPending');
    if((p2&&p2.style.display!=='none')||($('mpStep3').style.display!=='none'&&pix&&pix.style.display==='block')){
      try{ showToast('O pagamento segue aberto aqui. Pra sair, toque no X.',4000); }catch(_){}
      return;
    }
    closeCheckout();
  });
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ─────────────────────────────────────────────────────────────── */
try{
/* ── FIQUE POR DENTRO (11/10/2026) ───────────────────────────────────
   Cadastro na lista: o servidor (/api/lista) cria o cupom de 15% só dessa pessoa e manda pro
   e-mail. Depois do cadastro, este navegador lembra e a caixa vira o recado de "pronto". */
(function(){
  var CHAVE='caramujo_lista_v1';
  var box=document.getElementById('listaBox'), form=document.getElementById('listaForm');
  if(!box||!form) return;
  var nota=document.getElementById('listaNota'), btn=document.getElementById('listaBtn'), inp=document.getElementById('listaEmail');
  function pronto(email,status,enviado){
    box.classList.add('ok');
    form.hidden=true;
    var t=box.querySelector('.lista-t'), p=box.querySelector('.lista-p');
    if(status==='sem-cupom'){ t.textContent='Você já está na lista'; p.textContent='O cupom desse e-mail já foi usado ou venceu, mas os lançamentos e promoções seguem chegando por lá.'; }
    else if(enviado===false){ t.textContent='Você entrou na lista'; p.textContent='Só que o e-mail com o cupom não saiu agora. Toca em reenviar daqui a pouco.'; }
    else { t.textContent='Pronto. O cupom chegou no seu e-mail.'; p.textContent='Não achou? Olha no spam e na aba Promoções, e marca a Caramujo como contato, que os próximos e-mails caem na caixa certa.'; }
    nota.textContent='';
    if(email){
      nota.appendChild(document.createTextNode('Cadastrado: '+email));
      if(status!=='sem-cupom'){
        var re=document.createElement('button'); re.type='button'; re.className='lista-re'; re.textContent='Reenviar o cupom';
        re.addEventListener('click',function(){ enviar(email,re); });
        nota.appendChild(document.createTextNode(' · ')); nota.appendChild(re);
      }
    }
  }
  function enviar(email,quem){
    nota.classList.remove('erro');
    var b=quem||btn, rot=b.textContent; b.disabled=true; b.textContent='Enviando…';
    var de='vitrine'; try{ de=sessionStorage.getItem('cr_origem')||'vitrine'; }catch(_){}
    fetch('/api/lista',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:email,de:/^[a-z][a-z0-9-]{0,24}$/.test(de)?de:'vitrine'})})
      .then(function(r){ return r.json().then(function(j){ return {ok:r.ok,j:j}; }); })
      .then(function(x){
        b.disabled=false; b.textContent=rot;
        if(!x.ok||!x.j||!x.j.ok){ nota.textContent=(x.j&&x.j.erro)||'Não deu pra cadastrar agora. Tenta de novo em instantes.'; nota.classList.add('erro'); return; }
        try{ localStorage.setItem(CHAVE,JSON.stringify({email:email,status:x.j.status,enviado:x.j.enviado,at:Date.now()})); }catch(_){}
        pronto(email,x.j.status,x.j.enviado);
        if(quem&&x.j.enviado==='recente'){ box.querySelector('.lista-p').textContent='O cupom acabou de ser enviado. Dá uma olhada no spam e na aba Promoções antes de pedir de novo.'; }
      })
      .catch(function(){ b.disabled=false; b.textContent=rot; nota.textContent='Sem conexão agora. Tenta de novo em instantes.'; nota.classList.add('erro'); });
  }
  try{ var g=JSON.parse(localStorage.getItem(CHAVE)||'null'); if(g&&g.email) pronto(g.email,g.status,g.enviado); }catch(_){}
  form.addEventListener('submit',function(e){
    e.preventDefault();
    var email=(inp.value||'').trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)){ nota.textContent='Esse e-mail não parece certo. Confere e tenta de novo.'; nota.classList.add('erro'); inp.focus(); return; }
    enviar(email,null);
  });
})();
}catch(e){ setTimeout(function(){ throw e; }); }

try{
/* ── BARRA DOS BEATS (16/10/2026, opção A do Bruno) ─────────────────────
   Busca, ✦, Gênero, Ordem e a chave Só à venda (desligada ao abrir: vendidos aparecem).
   Os botões de gênero são os mesmos .ft de antes (links /beats/<gênero> com filtLink),
   agora dentro do menu; a Ordem chama o sortBeats de sempre (o <select> segue escondido).
   No celular (≤860px) o menu é uma folha que sobe de baixo, com fundo escuro; no
   computador desce do botão. Fecha ao escolher, no X, no Esc, tocando fora e no voltar. */
(function(){
  var $=function(i){ return document.getElementById(i); };
  var MENUS={ genero:['genBtn','genMenu'], ordem:['ordBtn','ordMenu'], leve:['lmBtn','lmMenu'], filtros:['filtBtn','filtMenu'] };
  function folha(){ try{ return window.matchMedia('(max-width:860px)').matches; }catch(_){ return false; } }
  function fechar(){
    Object.keys(MENUS).forEach(function(k){ var b=$(MENUS[k][0]), m=$(MENUS[k][1]); if(m) m.hidden=true; if(b) b.setAttribute('aria-expanded','false'); });
    var f=$('mnFundo'); if(f) f.hidden=true;
    document.body.classList.remove('mn-aberto');
  }
  window.fecharMenusBarra=fechar;
  window.menuBarra=function(nome){
    var par=MENUS[nome]; if(!par) return;
    var m=$(par[1]), estava=m&&!m.hidden;
    fechar();
    if(!m||estava) return;
    if(nome==='filtros') pintarFiltros();
    m.hidden=false; $(par[0]).setAttribute('aria-expanded','true');
    if(folha()){ var f=$('mnFundo'); if(f) f.hidden=false; document.body.classList.add('mn-aberto'); }
    var foco=m.querySelector('.ft.on,.mn-o.on'); if(foco){ try{ foco.focus({preventScroll:true}); }catch(_){} }
  };
  window.ordemBarra=function(v){
    var s=$('beatSort'); if(s) s.value=v;
    sortBeats(v);
    fechar();
  };
  // o que a barra mostra: gênero e ordem escolhidos, a chave, quantos beats e a página
  window.pintarBarra=function(total,paginas){
    var gv=$('genVal'), gb=$('genBtn');
    if(gv) gv.textContent = curFilt==='todos' ? 'Todos' : ((typeof GENRE_LABELS==='object'&&GENRE_LABELS[curFilt])||curFilt);
    if(gb) gb.classList.toggle('ativo',curFilt!=='todos');
    // 25/10/2026 (de-para final, item 2): sem escolha, o celular mostra "Gênero"/"Ordem" no botão (CSS .padrao)
    if(gb) gb.classList.toggle('padrao',curFilt==='todos');
    var ob=$('ordBtn'); if(ob) ob.classList.toggle('padrao',!sortMode||sortMode==='padrao');
    var ov=$('ordVal'); if(ov) ov.textContent = ({aleatorio:'Aleatória',novos:'Mais novos',bpm:'BPM'})[sortMode] || 'Padrão';
    document.querySelectorAll('#ordMenu .mn-o').forEach(function(o){ o.classList.toggle('on',o.getAttribute('data-ordem')===sortMode); });
    var fa=$('filtAvail'); if(fa) fa.setAttribute('aria-checked',showAvailOnly?'true':'false');
    var t=$('nbTotal'); if(t) t.textContent = total + (total===1?' beat':' beats');
    var p=$('nbPag'); if(p) p.textContent = paginas>1 ? 'página '+curPage+' de '+paginas : '';
    ultimoTotal=total; pintarFiltros();
  };
  /* Filtros (02/11/2026, ideia 10): a folha do celular repete gênero, ordem e Só à venda chamando as
     funções de sempre (filtLink/filt, sortBeats, toggleAvail) e mostra quantos filtros estão ligados */
  var ultimoTotal=null, ORDENS=[['padrao','Padrão'],['novos','Mais novos'],['bpm','BPM'],['aleatorio','Aleatória']];
  function generos(){ return [].slice.call(document.querySelectorAll('#genMenu .ft')); }
  function pintarFiltros(){
    var gen=$('filtGen'), ord=$('filtOrd'); if(!gen||!ord) return;
    if(!gen.children.length){
      generos().forEach(function(o,i){ var b=document.createElement('button'); b.type='button'; b.className='ft'; b.textContent=o.textContent; b.setAttribute('data-i',i);
        b.addEventListener('click',function(e){ var orig=generos()[i]; if(!orig) return; var m=(orig.getAttribute('onclick')||'').match(/'([a-z]+)'/); if(m) filt(m[1],orig); });
        gen.appendChild(b); });
      ORDENS.forEach(function(o){ var b=document.createElement('button'); b.type='button'; b.className='ft'; b.textContent=o[1]; b.setAttribute('data-ordem',o[0]);
        b.addEventListener('click',function(){ var sl=$('beatSort'); if(sl) sl.value=o[0]; sortBeats(o[0]); });
        ord.appendChild(b); });
      var tg=$('filtAvail2'); if(tg) tg.addEventListener('click',function(){ var fa=$('filtAvail'); if(fa) toggleAvail(fa); });
    }
    var gs=generos();
    [].forEach.call(gen.children,function(b,i){ b.classList.toggle('on',!!gs[i]&&gs[i].classList.contains('on')); });
    var modo=(typeof sortMode!=='undefined'&&sortMode)||'padrao';
    [].forEach.call(ord.children,function(b){ b.classList.toggle('on',b.getAttribute('data-ordem')===modo); });
    var so=typeof showAvailOnly!=='undefined'&&showAvailOnly;
    var tg2=$('filtAvail2'); if(tg2) tg2.setAttribute('aria-checked',so?'true':'false');
    var n=(curFilt!=='todos'?1:0)+(modo!=='padrao'?1:0)+(so?1:0), fn=$('filtN');
    if(fn){ fn.textContent=n; fn.hidden=!n; }
    var fb=$('filtBtn'); if(fb){ fb.classList.toggle('ativo',n>0); fb.setAttribute('aria-label',n?'Filtros, '+n+(n===1?' ligado':' ligados'):'Filtros'); }
    var v=$('filtVer'); if(v&&ultimoTotal!==null) v.textContent = ultimoTotal ? 'Ver '+ultimoTotal+(ultimoTotal===1?' beat':' beats') : 'Nenhum beat com esses filtros';
  }
  window.limparFiltrosBarra=function(){
    var t=generos()[0]; if(t&&curFilt!=='todos') filt('todos',t);
    if(typeof sortMode!=='undefined'&&sortMode&&sortMode!=='padrao'){ var sl=$('beatSort'); if(sl) sl.value='padrao'; sortBeats('padrao'); }
    if(typeof showAvailOnly!=='undefined'&&showAvailOnly){ var fa=$('filtAvail'); if(fa) toggleAvail(fa); }
    pintarFiltros();
  };
  // o campo da busca: com pouco espaço (celular, do lado do Filtros) o texto encurta pra caber
  var busca=$('beatSearchTop'), LONGO=busca&&busca.getAttribute('placeholder');
  function textoBusca(){ if(!busca||!LONGO) return; busca.setAttribute('placeholder','Nome, gênero, BPM, tom'===LONGO&&busca.clientWidth&&busca.clientWidth<200?'Buscar beat':LONGO); }
  textoBusca(); window.addEventListener('resize',textoBusca);
  var gm=$('genMenu');
  if(gm) gm.addEventListener('click',function(e){
    var ft=e.target.closest&&e.target.closest('.ft');
    // com Ctrl/Cmd o link abre a página do gênero em outra aba: o menu fica
    if(ft&&!(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)) setTimeout(fechar,0);
  });
  document.addEventListener('click',function(e){
    if(!document.querySelector('#nbar .mn:not([hidden])')) return;
    if(e.target.closest&&e.target.closest('.nb-dd')) return;   // inclui o Leve mais (.lm-dd)
    fechar();
  });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape') fechar(); });
  window.addEventListener('resize',function(){ if(document.querySelector('#nbar .mn:not([hidden])')&&!folha()){ var f=$('mnFundo'); if(f) f.hidden=true; document.body.classList.remove('mn-aberto'); } });
  // a 1ª lista saiu antes deste bloco existir: desenha de novo pra barra ganhar os números
  if(typeof renderCards==='function'&&$('beatCards')&&$('beatCards').children.length){ try{ renderCards(); }catch(_){} }
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* Quem já gravou (rodada Q, 18/10/2026): setas, degradê e o empurrãozinho que mostra que desliza */
try{(function(){
  var tr=document.getElementById('qgvTr'), ant=document.getElementById('qgvAnt'), prox=document.getElementById('qgvProx');
  if(!tr||!ant||!prox) return;
  var w=tr.parentNode;
  var antC=document.getElementById('qgvAntCel'), proxC=document.getElementById('qgvProxCel');
  function marca(){ var sobra=tr.scrollWidth-tr.clientWidth; ant.parentNode.hidden=!(sobra>4); ant.disabled=tr.scrollLeft<4; prox.disabled=tr.scrollLeft>=sobra-4; w.classList.toggle('fim',tr.scrollLeft>=sobra-4);
    // setas do celular (rodada S): a da esquerda só depois de andar, a da direita some no fim
    if(antC) antC.hidden=!(sobra>4)||tr.scrollLeft<4; if(proxC) proxC.hidden=!(sobra>4)||tr.scrollLeft>=sobra-4; }
  [[antC,-1],[proxC,1]].forEach(function(p){ if(p[0]) p[0].addEventListener('click',function(){ tr.scrollBy({left:p[1]*tr.clientWidth*0.8,behavior:'smooth'}); }); });
  tr.addEventListener('scroll',marca,{passive:true}); window.addEventListener('resize',marca);
  ant.addEventListener('click',function(){ tr.scrollBy({left:-tr.clientWidth*0.8,behavior:'smooth'}); });
  prox.addEventListener('click',function(){ tr.scrollBy({left:tr.clientWidth*0.8,behavior:'smooth'}); });
  marca();
  var calmo=false; try{ calmo=matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
  if(calmo||!('IntersectionObserver' in window)) return;
  var mexeu=false; ['pointerdown','wheel','touchstart','keydown'].forEach(function(t){ tr.addEventListener(t,function(){ mexeu=true; },{passive:true,once:true}); });
    var io=new IntersectionObserver(function(es){
    if(!es[0].isIntersecting) return; io.disconnect();
    if(tr.scrollLeft>4||tr.scrollWidth-tr.clientWidth<40) return;
    setTimeout(function(){ if(mexeu) return; var sn=tr.style.scrollSnapType; tr.style.scrollSnapType='none'; tr.scrollTo({left:72,behavior:'smooth'}); setTimeout(function(){ if(!mexeu) tr.scrollTo({left:0,behavior:'smooth'}); setTimeout(function(){ tr.style.scrollSnapType=sn; },700); },650); },350);
  },{threshold:0.6});
  io.observe(tr);
})();}catch(_){}

/* SALVOS (rodada Y, 27/10/2026, pedido do Bruno): ♡ em cada beat, "♡ Salvos N" na linha da contagem que
   filtra o catálogo, folha "Guardar seus salvos" (e-mail pelo /api/salvos ou link) e os links que chegam
   de fora: #salvos=135.122 (a lista que veio do e-mail ou do link copiado) e #volta=135.124&s=mix-master
   (o aviso do PIX que ficou pra trás remonta o carrinho). Sem conta: a lista mora no aparelho
   (caramujo_salvos_v1, sem prazo). O carrinho e o pagamento não mudam: tudo por fora, pelo toggleBeat/addSvc. */
try{(function(){
  var CH='caramujo_salvos_v1', MAX=60;
  var COR='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.3s-7.6-4.5-7.6-10.2A4.3 4.3 0 0112 7.5a4.3 4.3 0 017.6 2.6c0 5.7-7.6 10.2-7.6 10.2z"/></svg>';
  var CHEIO=COR.replace('fill="none"','fill="currentColor"');
  var MAIL='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/></svg>';
  var LINK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/></svg>';
  var $=function(id){return document.getElementById(id);};
  var ids=[];
  try{var o=JSON.parse(localStorage.getItem(CH)||'null');if(o&&Array.isArray(o.ids))ids=o.ids.map(Number).filter(function(n){return n>0;});}catch(_){}
  function grava(){try{localStorage.setItem(CH,JSON.stringify({ids:ids.slice(0,MAX),em:Date.now()}));}catch(_){}}
  function beat(id){return BEATS.find(function(b){return b.id===Number(id);});}
  function tem(id){return ids.indexOf(Number(id))>-1;}
  function validos(){return ids.filter(function(i){return !!beat(i);});}
  window.__svTem=tem; window.__svModo=false;
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};

  // 17/11/2026 (ganho rápido do redesenho, prancha O): o "♡ N" abre a fileira de gêneros, como mais uma pílula.
  // Sem fileira (página sem o bloco AH) fica na linha "136 beats · página 1 de 14", como antes.
  function pilula(){
    var fila=$('gFila'), c=fila||document.querySelector('#nbar .nb-conta'); if(!c) return;
    var p=$('svPill');
    if(!p){ p=document.createElement('button'); p.id='svPill'; p.type='button';
      p.addEventListener('click',function(){ window.__svModo?fecharModo():abrirModo(false); }); }
    p.className=fila?'gf sl-gf'+(window.__svModo?' on':''):'sl-pill';
    if(fila){ if(fila.firstChild!==p) fila.insertBefore(p,fila.firstChild); } else if(p.parentNode!==c) c.appendChild(p);
    var n=validos().length;
    p.innerHTML=fila?CHEIO+'<small>'+n+'</small>':(window.__svModo?CHEIO:COR)+'Salvos<b>'+n+'</b>';
    p.setAttribute('aria-pressed',window.__svModo?'true':'false');
    p.setAttribute('aria-label',window.__svModo?'Mostrar todos os beats':'Ver seus '+n+' beats salvos');
    p.hidden=!n&&!window.__svModo;
  }
  function coracao(it){
    var id=Number(it.getAttribute('data-bid')), b=beat(id); if(!b) return;
    var c=it.querySelector('.sl-cor');
    if(!c){ c=document.createElement('button'); c.type='button'; c.className='sl-cor';
      c.setAttribute('onclick','event.stopPropagation();svToque('+id+')');
      var cr=it.querySelector('.corrida'); it.insertBefore(c,cr||null); }
    var on=tem(id);
    c.classList.toggle('on',on); c.innerHTML=on?CHEIO:COR;
    c.setAttribute('aria-pressed',on?'true':'false');
    c.setAttribute('aria-label',on?'Tirar '+b.name+' dos salvos':'Salvar '+b.name);
  }
  function pintar(){
    document.querySelectorAll('#beatCards .item[data-bid]').forEach(coracao);
    pilula();
    var lista=$('beatCards'); if(!lista) return;
    var cab=$('svCab'), gu=$('svGuarda');
    if(window.__svModo){
      if(!cab){ cab=document.createElement('div'); cab.id='svCab'; cab.className='sl-cab';
        cab.innerHTML='<span>'+CHEIO+'Seus salvos</span><button type="button">Ver todos os beats</button>';
        cab.querySelector('button').addEventListener('click',function(){fecharModo();}); }
      lista.parentNode.insertBefore(cab,lista);
      if(!gu){ gu=document.createElement('div'); gu.id='svGuarda'; gu.className='sl-guarda'; }
      var n=validos().length;
      gu.innerHTML='Seus <b>'+n+(n===1?' salvo</b> fica':' salvos</b> ficam')+' neste aparelho. Pra não perder se trocar de navegador ou de celular:<br><button type="button">Guardar no e-mail ou copiar o link ›</button>';
      gu.querySelector('button').addEventListener('click',function(e){abrirFolha(e.currentTarget);});
      lista.parentNode.insertBefore(gu,lista.nextSibling);
    } else { if(cab) cab.remove(); if(gu) gu.remove(); }
  }
  var _rc=window.renderCards;
  window.renderCards=function(){ _rc.apply(this,arguments); try{pintar();}catch(e){setTimeout(function(){throw e;});} };

  function limpaFiltros(){
    curFilt='todos'; beatQuery=''; curPage=1;
    var st=$('beatSearchTop'); if(st) st.value='';
    document.querySelectorAll('.ft:not(#filtAvail)').forEach(function(x){var oc=x.getAttribute('onclick')||'';x.classList.toggle('on',oc.indexOf("'todos'")>-1);});
  }
  function rolar(){ var s=$('beats'); if(s) s.scrollIntoView({behavior:'smooth',block:'start'}); }
  function abrirModo(rolando){
    if(!validos().length){ showToast('Você ainda não salvou nenhum beat. Toque no ♡ pra salvar.'); return; }
    limpaFiltros(); window.__svModo=true; renderCards(); if(rolando) rolar();
  }
  function fecharModo(){ window.__svModo=false; curPage=1; renderCards(); }
  window.svAbrir=abrirModo;
  // qualquer outro filtro (gênero, busca, sorteio) sai dos salvos
  ['filt','filtLink','feelingLucky'].forEach(function(f){
    var o=window[f]; if(typeof o!=='function') return;
    window[f]=function(){ window.__svModo=false; return o.apply(this,arguments); };
  });
  var _sb=window.searchBeats;
  if(typeof _sb==='function') window.searchBeats=function(q){ if(String(q||'').trim()) window.__svModo=false; return _sb.apply(this,arguments); };

  // aviso com "Ver salvos" (o showToast não tem botão)
  var tT=null;
  function aviso(html,comBotao){
    var t=$('svToast');
    if(!t){ t=document.createElement('div'); t.id='svToast'; t.className='sl-toast'; t.setAttribute('role','status'); document.body.appendChild(t); }
    t.innerHTML=CHEIO+'<span>'+html+'</span>'+(comBotao?'<button type="button">Ver salvos</button>':'');
    var bt=t.querySelector('button'); if(bt) bt.addEventListener('click',function(){ t.classList.remove('on'); abrirModo(true); });
    var barra=$('npBar'); t.style.bottom=(barra&&barra.classList.contains('on'))?(barra.offsetHeight+12)+'px':'';
    t.classList.add('on'); clearTimeout(tT); tT=setTimeout(function(){t.classList.remove('on');},4200);
  }
  window.svToque=function(id){
    id=Number(id); var b=beat(id); if(!b) return;
    if(tem(id)){ ids=ids.filter(function(x){return x!==id;}); grava();
      if(window.__svModo){ if(!validos().length){ window.__svModo=false; } renderCards(); } else pintar();
      return; }
    ids.unshift(id); ids=ids.slice(0,MAX); grava(); pintar();
    aviso('<b>'+esc(b.name)+'</b> salvo.',!window.__svModo);
  };

  // folha "Guardar seus salvos"
  var fo=null, veu=null, volta=null;
  function linkLista(){ return location.origin+'/#salvos='+validos().join('.'); }
  function abrirFolha(de){
    volta=de||null;
    if(!fo){
      veu=document.createElement('div'); veu.className='sl-veu'; veu.hidden=true; veu.addEventListener('click',fecharFolha);
      fo=document.createElement('div'); fo.className='aj-folha sl-folha'; fo.id='svFolha'; fo.setAttribute('role','dialog'); fo.setAttribute('aria-modal','true'); fo.setAttribute('aria-labelledby','svT'); fo.hidden=true;
      fo.innerHTML='<button class="aj-x sl-x" type="button" aria-label="Fechar">×</button><h2 id="svT">Guardar seus salvos</h2>'+
        '<p>Transforme seus beats salvos em uma playlist que abre em qualquer celular.</p>'+
        '<form class="sl-form" novalidate><label for="svEmail">Seu e-mail</label><input id="svEmail" type="email" placeholder="seu@email.com" autocomplete="email" inputmode="email" enterkeyhint="send" maxlength="120">'+
        '<button class="sl-bt" type="submit">'+MAIL+'<span>Mandar pro meu e-mail</span></button></form><p class="sl-msg" role="status" hidden></p>'+
        '<div class="sl-ou">ou</div><button class="sl-bt sl-cont" type="button">'+LINK+'<span>Copiar link da lista</span></button><span class="sl-link"></span>';
      document.body.appendChild(veu); document.body.appendChild(fo);
      fo.querySelector('.sl-x').addEventListener('click',fecharFolha);
      fo.querySelector('.sl-form').addEventListener('submit',mandar);
      fo.querySelector('.sl-cont').addEventListener('click',copiar);
      document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&fo&&!fo.hidden) fecharFolha(); });
    }
    var i=$('svEmail');
    if(i&&!i.value){ try{var g=JSON.parse(localStorage.getItem('caramujo_lista_v1')||'null'); if(g&&g.email) i.value=g.email;}catch(_){} }
    fo.querySelector('.sl-form').hidden=false; var m=fo.querySelector('.sl-msg'); m.hidden=true; m.className='sl-msg';
    fo.querySelector('.sl-cont span').textContent='Copiar link da lista';
    fo.querySelector('.sl-link').textContent=linkLista().replace(/^https?:\/\//,'');
    veu.hidden=false; fo.hidden=false; fo.querySelector('.sl-x').focus();
  }
  function fecharFolha(){ if(!fo) return; fo.hidden=true; veu.hidden=true; if(volta){ try{volta.focus();}catch(_){} volta=null; } }
  window.svFolha=abrirFolha;
  function diz(t,erro){ var m=fo.querySelector('.sl-msg'); m.textContent=t; m.className='sl-msg'+(erro?' erro':''); m.hidden=false; }
  function mandar(e){
    e.preventDefault();
    var i=$('svEmail'), b=fo.querySelector('.sl-form .sl-bt'), em=String(i.value||'').trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)){ diz('Esse e-mail não parece certo. Confere e tenta de novo.',1); i.focus(); return; }
    b.disabled=true;
    fetch('/api/salvos',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:em,ids:validos()})})
      .then(function(r){return r.json().catch(function(){return{};}).then(function(j){return{r:r,j:j};});})
      .then(function(x){ b.disabled=false;
        if(x.r.ok){ fo.querySelector('.sl-form').hidden=true; diz('Pronto. A lista foi pra '+em+'. Olha o spam também.'); }
        else diz((x.j&&x.j.erro)||'Não deu pra mandar agora. Tenta de novo em instantes.',1); })
      .catch(function(){ b.disabled=false; diz('Sem conexão agora. Tenta de novo em instantes.',1); });
  }
  function copiar(){
    var l=linkLista(), s=fo.querySelector('.sl-cont span');
    var ok=function(){ s.textContent='Link copiado ✓'; };
    var mao=function(){ try{ var r=document.createRange(); r.selectNodeContents(fo.querySelector('.sl-link')); var sel=getSelection(); sel.removeAllRanges(); sel.addRange(r); }catch(_){} s.textContent='Segura o link pra copiar'; };
    try{ if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(l).then(ok,mao); else mao(); }catch(_){ mao(); }
  }

  // links de fora: #salvos=1.2.3 (a lista), #salvos (abre) e #volta=1.2&s=mix-master (o carrinho do aviso do PIX)
  function slug(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');}
  function limpaHash(){ try{ if(history.replaceState) history.replaceState(null,'',location.pathname+location.search); }catch(_){} }
  function doLink(){
    var h=location.hash||'', m;
    if((m=h.match(/^#salvos(?:=([0-9.]*))?$/))){
      var novos=String(m[1]||'').split('.').map(Number).filter(function(n){return n>0&&!!beat(n);});
      var antes=validos().length;
      novos.slice().reverse().forEach(function(n){ if(!tem(n)) ids.unshift(n); }); ids=ids.slice(0,MAX); grava();
      limpaHash();
      if(!validos().length){ showToast('Esses beats não estão mais no catálogo.'); return; }
      abrirModo(true);
      var veio=validos().length-antes;
      if(novos.length) aviso(veio>0?(veio===1?'1 beat entrou nos seus salvos.':veio+' beats entraram nos seus salvos.'):'Sua lista de salvos tá aqui.',false);
      return;
    }
    if((m=h.match(/^#volta=([0-9.]*)(?:&s=([a-z0-9.-]*))?$/))){
      limpaHash();
      String(m[1]||'').split('.').map(Number).forEach(function(n){
        var b=beat(n); if(!b||b.sold) return;
        if(!cart.some(function(c){return c.beatId===b.id&&!c.stems;})) toggleBeat(b.id,false);
      });
      var precos={}; document.querySelectorAll('[onclick*="addSvc("]').forEach(function(el){ var x=/addSvc\('([^']+)',\s*(\d+(?:\.\d+)?)\)/.exec(el.getAttribute('onclick')||''); if(x) precos[slug(x[1])]=[x[1],Number(x[2])]; });
      String(m[2]||'').split('.').filter(Boolean).forEach(function(k){ var p=precos[k]; if(p&&!cart.some(function(c){return c.type==='Servico'&&c.name===p[0];})) addSvc(p[0],p[1]); });
      if(cart.length) openCart();
    }
  }
  window.addEventListener('hashchange',function(){ if(/^#(salvos|volta)/.test(location.hash)) doLink(); });
  pintar();
  if(/^#(salvos|volta)/.test(location.hash)){ if(document.readyState!=='loading') setTimeout(doLink,0); else document.addEventListener('DOMContentLoaded',doLink); }
})();}catch(e){ setTimeout(function(){ throw e; }); }

/* ── RODADA AH (10 e 11/11/2026, varredura de celular: docs/varredura-ux-mobile-2026-11-10.md) ──
   Tudo aqui é plugin por fora: nada reescreve carrinho nem pagamento.
   1. window.Catalogo: a máquina de estado da lista (gênero, ordem, só à venda, busca, página) com
      UMA leitura (estado) e UMA porta de entrada (ir). Antes eram 5 variáveis soltas mexidas em 9 lugares.
   2. Gêneros com a contagem de beats à venda, do maior pro menor; gênero zerado some.
   3. Fileira de gêneros que desliza (#gFila) e etiqueta do filtro ligado (#gTag).
   4. Busca: exemplos ao focar (#bEx), Cancelar no celular e saída na busca vazia.
   5. Voltar abre onde a pessoa estava (sessionStorage cr_lugar).
   9. Ficha do beat por cima da lista (#fbFicha), no celular e no computador.
   10a. Item do carrinho com capa, ▶ e a ficha.
   Mapa das máquinas de estado do site: docs/maquinas-de-estado.md. */
try{(function(){
  var $=function(i){ return document.getElementById(i); };
  var nbar=$('nbar'), inp=$('beatSearchTop'), cards=$('beatCards');
  if(!nbar||!cards||typeof BEATS==='undefined') return;
  var cel=function(){ try{ return window.matchMedia('(max-width:860px)').matches; }catch(_){ return false; } };
  var esc=function(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]; }); };
  var beat=function(id){ for(var i=0;i<BEATS.length;i++){ if(String(BEATS[i].id)===String(id)) return BEATS[i]; } return null; };
  var rot=function(g){ return (typeof GENRE_LABELS==='object'&&GENRE_LABELS[g])||g; };
  var gens=function(){ return [].slice.call(document.querySelectorAll('#genMenu .ft')); };
  var gDe=function(el){ var m=(el.getAttribute('onclick')||'').match(/filt(?:Link)?\((?:event,)?'([a-z0-9]+)'/); return m?m[1]:''; };
  var gEl=function(g){ var l=gens(); for(var i=0;i<l.length;i++){ if(gDe(l[i])===g) return l[i]; } return null; };

  /* ── 1. A máquina de estado da lista ── */
  var ORDENS={padrao:1,novos:1,bpm:1,aleatorio:1}; Object.keys(COLUNAS).forEach(function(k){ ORDENS[k]=1; });
  var Catalogo=window.Catalogo={
    // foto do estado: é o que os testes, o "voltar no lugar" e qualquer plugin leem
    estado:function(){
      return { genero:curFilt, ordem:sortMode||'padrao', soVenda:!!showAvailOnly, busca:(inp&&inp.value)||'',
               pagina:curPage, salvos:!!window.__svModo };
    },
    // única porta de entrada: aceita só o que mudou e passa pelas funções de sempre (filt, sortBeats,
    // toggleAvail, searchBeats), na ordem em que uma não desfaz a outra. Valor inválido é ignorado.
    ir:function(p){
      p=p||{};
      if(typeof p.soVenda==='boolean'&&p.soVenda!==!!showAvailOnly){ var fa=$('filtAvail'); if(fa) toggleAvail(fa); }
      if(p.ordem&&ORDENS[p.ordem]&&p.ordem!==(sortMode||'padrao')){ var sl=$('beatSort'); if(sl) sl.value=p.ordem; sortBeats(p.ordem); }
      if(p.genero&&p.genero!==curFilt){ var el=gEl(p.genero); if(el) filt(p.genero,el); }
      if(typeof p.busca==='string'&&inp&&p.busca!==inp.value){ inp.value=p.busca; window.searchBeats(p.busca); }
      if(p.pagina>0&&(p.pagina|0)!==curPage){ curPage=p.pagina|0; renderCards(); }
      return Catalogo.estado();
    },
    // beats à venda por gênero (a mesma conta da lista: sem áudio não aparece)
    contagem:function(){
      var c={todos:0}, V=window.__VIT||{}, ok=!!window.__VIT_OK;
      BEATS.forEach(function(b){ if(b.sold) return; if(ok&&!(V[String(b.id)]||{}).mp3) return; c[b.genre]=(c[b.genre]||0)+1; c.todos++; });
      return c;
    }
  };

  /* ── 2. Contagem, ordem e gênero zerado ── */
  var ordenado=false;
  function ordenarGeneros(c){
    var cx=document.querySelector('#genMenu .ftabs'); if(!cx) return;
    var l=gens(), todos=gEl('todos');
    l.sort(function(a,b){ return (c[gDe(b)]||0)-(c[gDe(a)]||0); });
    if(todos) cx.appendChild(todos);
    l.forEach(function(e){ if(e!==todos) cx.appendChild(e); });
    // a folha do celular copia os gêneros pela posição: refaz na ordem nova
    var fg=$('filtGen');
    if(fg){
      fg.innerHTML='';
      gens().forEach(function(o){
        var b=document.createElement('button'); b.type='button'; b.className='ft'; b.setAttribute('data-g',gDe(o)); b.textContent=o.textContent;
        b.addEventListener('click',function(){ filt(gDe(o),o); });
        fg.appendChild(b);
      });
    }
    ordenado=true;
  }
  function pintarGeneros(){
    var c=Catalogo.contagem();
    if(!ordenado) ordenarGeneros(c);
    var num=function(el,g){
      var n=c[g]||0;
      el.setAttribute('data-n',n);   // o número entra pelo CSS (:after): o texto do botão segue só o nome
      el.hidden=(g!=='todos'&&!n&&g!==curFilt);
      el.classList.toggle('on',g===curFilt);
    };
    gens().forEach(function(o){ num(o,gDe(o)); });
    [].forEach.call(document.querySelectorAll('#filtGen .ft'),function(b){ num(b,b.getAttribute('data-g')); });
    // rodapé: gênero sem beat à venda sai até entrar beat de novo
    [].forEach.call(document.querySelectorAll('footer a[href^="/beats/"]'),function(a){
      var o=null, l=gens(); for(var i=0;i<l.length;i++){ if(l[i].getAttribute('href')===a.getAttribute('href')) o=l[i]; }
      if(o) a.hidden=!(c[gDe(o)]>0);
    });
    return c;
  }

  /* ── 3. Fileira de gêneros e etiqueta do filtro ── */
  var fila=document.createElement('div'); fila.className='gfila'; fila.id='gFila'; fila.setAttribute('role','group'); fila.setAttribute('aria-label','Filtrar por gênero');
  var meta=nbar.querySelector('.nb-meta'); nbar.insertBefore(fila,meta);
  var tag=document.createElement('button'); tag.type='button'; tag.className='g-tag'; tag.id='gTag'; tag.hidden=true;
  var conta=nbar.querySelector('.nb-conta'), pg=$('nbPag'); if(conta) conta.insertBefore(tag,pg||null);
  var venda=document.createElement('span'); venda.className='nb-venda'; venda.id='nbVenda'; venda.hidden=true; if(conta) conta.insertBefore(venda,tag);
  var X='<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function pintarFila(c){
    var h='';
    gens().forEach(function(o){
      var g=gDe(o), n=c[g]||0; if(g!=='todos'&&!n&&g!==curFilt) return;
      var on=g===curFilt&&!window.__svModo;   // nos salvos, só o ♡ fica aceso
      h+='<a class="gf'+(on?' on':'')+'" href="'+esc(o.getAttribute('href')||'#beats')+'" data-g="'+g+'"'+(on?' aria-current="true"':'')+'>'+esc(g==='todos'?'Todos':rot(g))+'<small>'+n+'</small></a>';
    });
    if(fila.__h!==h){ var sv=$('svPill'); fila.innerHTML=h; fila.__h=h; if(sv&&sv.classList.contains('sl-gf')) fila.insertBefore(sv,fila.firstChild); var on=fila.querySelector('.on'); if(on&&fila.scrollWidth>fila.clientWidth) fila.scrollLeft=Math.max(0,on.offsetLeft-fila.clientWidth/2+on.offsetWidth/2); }
    // rodada AI (11/11/2026): a contagem diz quantos dos beats da lista ainda estão à venda ("37 beats · 35 à venda")
    var e=Catalogo.estado(), nv=c[curFilt]||0, tot=parseInt((($('nbTotal')||{}).textContent||''),10)||0;
    venda.hidden=!!(e.busca||e.salvos||e.soVenda||!nv||nv>=tot);
    if(!venda.hidden) venda.textContent='· '+nv+' à venda';
    var lig=curFilt!=='todos';
    tag.hidden=!lig;
    if(lig){ tag.innerHTML=esc(rot(curFilt))+X; tag.setAttribute('aria-label','Tirar o filtro '+rot(curFilt)); }
  }
  var usou=function(r){ try{ if(window.__uso) window.__uso(r); }catch(_){} };
  function escolher(g){ usou('fileira'); Catalogo.ir({ genero:(g===curFilt&&g!=='todos')?'todos':g }); }
  fila.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('.gf'); if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey) return;
    e.preventDefault(); escolher(a.getAttribute('data-g'));
  });
  tag.addEventListener('click',function(){ Catalogo.ir({ genero:'todos' }); });

  /* ── 4. Busca: exemplos, Cancelar e a saída da busca vazia ── */
  var EX=['140bpm','130-140','Dm','trap 140','boom bap'];
  var bex=document.createElement('div'); bex.className='b-ex'; bex.id='bEx'; bex.hidden=true;
  bex.innerHTML='<b>Dá pra buscar assim</b><div>'+EX.map(function(q){ return '<button type="button" data-q="'+q+'">'+q+'</button>'; }).join('')+'</div>';
  nbar.insertBefore(bex,fila);
  var canc=document.createElement('button'); canc.type='button'; canc.className='nb-canc'; canc.id='bCanc'; canc.textContent='Cancelar';
  var lb=inp&&inp.closest('.nb-busca'); if(lb&&lb.parentNode) lb.parentNode.insertBefore(canc,lb.nextSibling);
  var PH=inp?inp.getAttribute('placeholder'):'';
  function abrirBusca(){ nbar.classList.add('busca-on'); bex.hidden=!!inp.value.trim(); if(cel()){ PH=inp.getAttribute('placeholder'); inp.setAttribute('placeholder','Nome, BPM ou tom'); } }
  function fecharBusca(){ if(!nbar.classList.contains('busca-on')) return; nbar.classList.remove('busca-on'); bex.hidden=true; if(PH) inp.setAttribute('placeholder',PH); }
  if(inp){
    inp.addEventListener('focus',abrirBusca);
    inp.addEventListener('input',function(){ if(nbar.classList.contains('busca-on')) bex.hidden=!!inp.value.trim(); });
    inp.addEventListener('blur',function(){ setTimeout(function(){ if(document.activeElement!==inp) fecharBusca(); },160); });
    inp.addEventListener('keydown',function(e){ if(e.key==='Escape'){ Catalogo.ir({ busca:'' }); inp.blur(); } });
    bex.addEventListener('mousedown',function(e){ e.preventDefault(); });   // o toque no exemplo não tira o foco do campo
    bex.addEventListener('click',function(e){
      var b=e.target.closest&&e.target.closest('button[data-q]'); if(!b) return;
      Catalogo.ir({ busca:b.getAttribute('data-q') }); fecharBusca(); inp.blur();
    });
    canc.addEventListener('mousedown',function(e){ e.preventDefault(); });
    canc.addEventListener('click',function(){ Catalogo.ir({ busca:'' }); fecharBusca(); inp.blur(); });
  }
  function saidaDaBuscaVazia(c){
    var v=cards.querySelector('.busca-vazia'); if(!v||cards.querySelector('.bv-acoes')) return;
    var d=document.createElement('div'); d.className='bv-acoes';
    var top=gens().map(gDe).filter(function(g){ return g!=='todos'&&c[g]>0; }).slice(0,5);
    d.innerHTML='<button type="button" class="bv-limpar">Limpar busca</button>'+
      (top.length?'<span>Ou vai por gênero</span><div>'+top.map(function(g){ return '<button type="button" class="gf" data-g="'+g+'">'+esc(rot(g))+'<small>'+c[g]+'</small></button>'; }).join('')+'</div>':'');
    cards.appendChild(d);   // depois dos beats mais perto, se tiver
  }
  cards.addEventListener('click',function(e){
    var t=e.target.closest&&e.target.closest('.bv-acoes button'); if(!t) return;
    e.stopPropagation();
    if(t.classList.contains('bv-limpar')) Catalogo.ir({ busca:'' }); else Catalogo.ir({ genero:t.getAttribute('data-g') });
  });

  /* ── 5. Voltar abre onde a pessoa estava ── */
  var LUGAR='cr_lugar', aberto=0, pronto=false;
  function guardar(){
    if(!pronto) return;
    try{ var e=Catalogo.estado(); if(e.salvos) return;
      if(e.ordem==='aleatorio') e.ordem='padrao';
      e.y=Math.round(window.pageYOffset||0); e.b=aberto; e.t=Date.now();
      sessionStorage.setItem(LUGAR,JSON.stringify(e)); }catch(_){}
  }
  document.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('#beatCards a[href^="/beat/"]'); if(!a) return;
    var l=a.closest('.item'); aberto=l?Number(l.dataset.bid)||0:0; guardar();
  },true);
  window.addEventListener('pagehide',guardar);
  function veioDeVolta(){
    try{ var n=performance.getEntriesByType('navigation')[0]; if(n&&n.type==='back_forward') return true; }catch(_){}
    try{ var r=document.referrer?new URL(document.referrer):null; return !!(r&&r.origin===location.origin&&/^\/beats?\//.test(r.pathname)); }catch(_){ return false; }
  }
  // o beat que a pessoa abriu fica marcado por 2 s; a lista pode ser redesenhada nesse meio (o áudio chegando), então a marca é repintada
  var marcado=0, marcaAte=0;
  function pintarMarca(){ if(!marcado) return; var l=cards.querySelector('.item[data-bid="'+marcado+'"]'); if(l) l.classList.toggle('voltou',Date.now()<marcaAte); if(Date.now()>=marcaAte) marcado=0; }
  function marcar(id){ if(!id) return; marcado=id; marcaAte=Date.now()+2200; pintarMarca(); setTimeout(pintarMarca,2250); }
  // voltou pela memória do navegador (a página nem recarrega): só a marca
  window.addEventListener('pageshow',function(ev){ if(ev.persisted&&aberto) marcar(aberto); });
  function retomar(){
    var e=null; try{ e=JSON.parse(sessionStorage.getItem(LUGAR)||'null'); }catch(_){}
    if(!e||!(Date.now()-(e.t||0)<30*60e3)||location.hash||/[?&](cupom|de)=/.test(location.search)||!veioDeVolta()) return;
    Catalogo.ir({ soVenda:!!e.soVenda, ordem:e.ordem, genero:e.genero, bpm:e.bpm||'', tom:e.tom||'' }); Catalogo.ir({ busca:e.busca||'' }); Catalogo.ir({ pagina:e.pagina });
    var poe=function(){ try{ window.scrollTo({top:e.y||0,behavior:'instant'}); }catch(_){ window.scrollTo(0,e.y||0); } };
    var marca=function(){ marcar(e.b); };
    try{ history.scrollRestoration='manual'; }catch(_){}
    requestAnimationFrame(function(){ poe(); marca(); });
    // a lista é redesenhada quando o áudio chega do servidor: a página guardada vale de novo
    var vez=0, t=setInterval(function(){ if(++vez>12||window.__VIT_OK){ clearInterval(t); if(curPage!==(e.pagina|0)&&e.pagina>0){ Catalogo.ir({ pagina:e.pagina }); poe(); marca(); } } },250);
  }

  /* ── 9. Ficha do beat por cima da lista ── */
  var NOTA={C:'Dó','C#':'Dó sustenido',Db:'Ré bemol',D:'Ré','D#':'Ré sustenido',Eb:'Mi bemol',E:'Mi',F:'Fá','F#':'Fá sustenido',Gb:'Sol bemol',G:'Sol','G#':'Sol sustenido',Ab:'Lá bemol',A:'Lá','A#':'Lá sustenido',Bb:'Si bemol',B:'Si'};
  function tomPt(k){
    var m=String(k||'').trim().match(/^([A-G](?:#|b)?)\s*(maj|major|min|minor|m)?$/i); if(!m) return '';
    var n=NOTA[m[1].charAt(0).toUpperCase()+(m[1].charAt(1)||'')]; if(!n) return '';
    return n+(m[2]&&/^m(in(or)?)?$/i.test(m[2])&&m[2]!=='M'?' menor':' maior');
  }
  var mmss=function(s){ s=Math.round(s||0); return s?Math.floor(s/60)+':'+('0'+(s%60)).slice(-2):''; };
  var fb=null, fveu=null, fbId=0, fbVolta=null;
  var I_PLAY='<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
  var I_PAUSE='<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';
  var I_COR='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.3s-7.6-4.5-7.6-10.2A4.3 4.3 0 0112 7.5a4.3 4.3 0 017.6 2.6c0 5.7-7.6 10.2-7.6 10.2z"/></svg>';
  var I_ENV='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="12" r="2.2"/><circle cx="17.5" cy="6" r="2.2"/><circle cx="17.5" cy="18" r="2.2"/><path d="M8 11l7.5-4M8 13l7.5 4"/></svg>';
  function tocandoAgora(id){ var bar=$('npBar'), som=window.__npSom&&window.__npSom(); return !!(bar&&String(bar.dataset.bid)===String(id)&&som&&!som.paused); }
  function noCarr(id){ try{ return cart.some(function(c){ return c.beatId===Number(id)&&c.stems===false; }); }catch(_){ return false; } }
  function pintarFicha(){
    if(!fb||fb.hidden) return;
    var b=beat(fbId); if(!b){ fecharFicha(); return; }
    var f=(window.__VIT||{})[String(b.id)]||{}, pag=paginaDoBeat(b.name), no=noCarr(b.id), sv=!!(window.__svTem&&window.__svTem(b.id));
    var chips=[b.bpm?b.bpm+' BPM':'', b.key?(tomPt(b.key)?b.key+' // '+tomPt(b.key):b.key):'', mmss(f.dur)].filter(Boolean);
    var p=(typeof precoDoProximo==='function')?precoDoProximo():PRICE_BEAT;
    var preco=p<PRICE_BEAT?'<s>R$'+PRICE_BEAT+'</s> R$'+p:'R$'+PRICE_BEAT;
    fb.innerHTML=
      '<button type="button" class="fb-x" aria-label="Fechar a ficha">'+X+'</button>'+
      '<div class="fb-top">'+(f.capa?'<img class="fb-capa" src="'+esc(f.capa)+'" alt="">':'<div class="fb-capa vazia"><img src="assets/brand/selo-creme.svg" alt="" width="34" height="34"></div>')+
        '<div class="fb-quem"><small>'+esc(rot(b.genre))+'</small><h3 id="fbNome">'+esc(b.name)+'</h3><span>prod. @rideblan33</span></div></div>'+
      '<ul class="fb-chips">'+chips.map(function(c){ return '<li>'+esc(c)+'</li>'; }).join('')+'</ul>'+
      '<div class="fb-acoes">'+
        (f.mp3?'<button type="button" class="fb-bt fb-tocar" aria-label="'+(tocandoAgora(b.id)?'Pausar ':'Tocar ')+esc(b.name)+'">'+(tocandoAgora(b.id)?I_PAUSE:I_PLAY)+'</button>':'')+
        (b.sold?'<span class="fb-dono">Esse beat já tem dono</span>'
               :'<button type="button" class="fb-add'+(no?' on':'')+'">'+(no?'No carrinho · ver carrinho':'Adicionar · '+preco)+'</button>'+
                '<button type="button" class="fb-bt fb-sv'+(sv?' on':'')+'" aria-pressed="'+(sv?'true':'false')+'" aria-label="'+(sv?'Tirar dos salvos':'Salvar '+esc(b.name))+'">'+(sv?I_COR.replace('fill="none"','fill="currentColor"'):I_COR)+'</button>')+
        (f.mp3?'<button type="button" class="fb-bt fb-env" aria-label="Compartilhar '+esc(b.name)+'">'+I_ENV+'</button>':'')+
      '</div>'+
      (b.sold?'':'<p class="fb-lic">Licença exclusiva · MP3 + WAV na hora</p>')+
      // 14/11/2026 (17c): o cartão da beat tape de onde o beat saiu, com quantos dela seguem à venda
      (f.tpu?(function(){
        var n=0, V=window.__VIT||{}; for(var k in V){ if(V[k].tpu===f.tpu){ var o=beat(k); if(o&&!o.sold&&V[k].mp3) n++; } }
        return '<a class="fb-tape" href="'+esc(f.tpu)+'" data-de="ficha">'+(f.capa?'<img src="'+esc(f.capa)+'" alt="" width="52" height="52">':'')+
          '<span class="fb-tq"><small>Da beat tape</small><b>'+esc(f.tpn)+'</b><i>'+(n?n+(n===1?' beat à venda':' beats à venda'):'Ouvir a tape')+'</i></span><em>Ouvir ›</em></a>';
      })():'')+
      '<div class="fb-links"><a href="'+pag+'#parecidos" data-de="ficha"><span>'+(b.sold?'Podem te interessar':'Beats parecidos')+'</span><i>'+esc(rot(b.genre))+' ›</i></a>'+
        '<a href="'+pag+'" data-de="ficha"><span>Abrir a página do beat</span><i>licença e detalhes ›</i></a></div>';
  }
  function abrirFicha(id){
    if(!beat(id)) return;
    if(!fb){
      fveu=document.createElement('div'); fveu.className='fb-veu'; fveu.hidden=true;
      fb=document.createElement('aside'); fb.className='fb'; fb.id='fbFicha'; fb.hidden=true;
      fb.setAttribute('role','dialog'); fb.setAttribute('aria-modal','true'); fb.setAttribute('aria-labelledby','fbNome');
      document.body.appendChild(fveu); document.body.appendChild(fb);
      fveu.addEventListener('click',fecharFicha);
      fb.addEventListener('click',function(e){
        var t=e.target.closest&&e.target.closest('button'); if(!t) return;
        var id=fbId;
        if(t.classList.contains('fb-x')) return fecharFicha();
        if(t.classList.contains('fb-tocar')){ window.tocarBeat(id); return; }
        if(t.classList.contains('fb-sv')){ if(window.svToque) window.svToque(id); pintarFicha(); return; }
        if(t.classList.contains('fb-env')){ fecharFicha(); if(String(($('npBar')||{dataset:{}}).dataset.bid)!==String(id)) window.tocarBeat(id); if(window.npCompartilhar) window.npCompartilhar(); return; }
        if(t.classList.contains('fb-add')){ var ja=noCarr(id); if(ja||cel()) fecharFicha(); botaoBeat(Number(id)); pintarFicha(); }
      });
      document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&fb&&!fb.hidden) fecharFicha(); });
      var som=window.__npSom&&window.__npSom(); if(som){ som.addEventListener('play',pintarFicha); som.addEventListener('pause',pintarFicha); }
    }
    usou('ficha');
    fbId=id; fbVolta=document.activeElement;
    fveu.hidden=false; fb.hidden=false; pintarFicha();
    var x=fb.querySelector('.fb-x'); if(x){ try{ x.focus({preventScroll:true}); }catch(_){} }
  }
  function fecharFicha(){ if(!fb||fb.hidden) return; fb.hidden=true; fveu.hidden=true; if(fbVolta){ try{ fbVolta.focus({preventScroll:true}); }catch(_){} fbVolta=null; } }
  window.abrirFicha=abrirFicha; window.fecharFicha=fecharFicha; window.fichaAberta=function(){ return !!(fb&&!fb.hidden); };
  var mod=function(e){ return e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button>0; };
  // o nome do beat na barra do player: no celular com a barra fechada o toque só abre a barra (como antes)
  var lk=$('npLink');
  if(lk) lk.addEventListener('click',function(e){
    var bar=$('npBar'); if(e.defaultPrevented||mod(e)||!bar||!bar.dataset.bid) return;
    if(cel()&&!bar.classList.contains('aberta')) return;
    e.preventDefault(); abrirFicha(bar.dataset.bid);
  });
  // o nome do beat na linha (computador; no celular o toque na linha toca)
  cards.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('a.nome'); if(!a||mod(e)) return;
    var l=a.closest('.item'); if(!l) return;
    e.preventDefault(); abrirFicha(l.dataset.bid);
  });

  /* ── 10a. Item do carrinho com capa, ▶ e a ficha ── */
  function vestirCarrinho(){
    var pb=$('cpBody'); if(!pb) return;
    var ls=pb.querySelectorAll('.ci');
    for(var i=0;i<ls.length&&i<cart.length;i++){
      var c=cart[i], l=ls[i]; if(c.type!=='Beat'||!c.beatId||l.querySelector('.ci-pl')) continue;
      var b=beat(c.beatId), f=(window.__VIT||{})[String(c.beatId)]||{};
      var d=document.createElement('div'); d.className='ci-som';
      d.innerHTML=(f.mp3?'<button type="button" class="ci-pl" data-bid="'+c.beatId+'" aria-label="'+(tocandoAgora(c.beatId)?'Pausar ':'Ouvir ')+esc(c.name)+'">'+(tocandoAgora(c.beatId)?I_PAUSE:I_PLAY)+'</button>':'')+
        (f.capa?'<img class="ci-capa" src="'+esc(f.capa)+'" alt="">':'<span class="ci-capa vazia"></span>');
      l.insertBefore(d,l.firstChild);
      var t=l.querySelector('.ci-t');
      if(t&&b&&!c.stems){
        t.textContent='Beat · '+rot(b.genre)+(b.bpm?' · '+b.bpm+' BPM':'')+(b.key?' · ':'');
        // o tom fica como se escreve (28/12/2026): em maiúscula o Am virava AM, que se lê como maior
        if(b.key){ var tm=document.createElement('span'); tm.className='ci-tom'; tm.textContent=b.key; t.appendChild(tm); }
      }
    }
  }
  var cpb=$('cpBody');
  if(cpb) cpb.addEventListener('click',function(e){ var t=e.target.closest&&e.target.closest('.ci-pl'); if(t) window.tocarBeat(t.getAttribute('data-bid')); });
  function repintarSomDoCarrinho(){
    [].forEach.call(document.querySelectorAll('#cpBody .ci-pl'),function(t){ var on=tocandoAgora(t.getAttribute('data-bid')); t.innerHTML=on?I_PAUSE:I_PLAY; t.classList.toggle('on',on); });
  }
  var som0=window.__npSom&&window.__npSom(); if(som0){ som0.addEventListener('play',repintarSomDoCarrinho); som0.addEventListener('pause',repintarSomDoCarrinho); }

  /* ── rodada AJ (11/11/2026): cabeçalho das colunas (computador). Clique ordena, 2º clique inverte, 3º volta pro Padrão ── */
  var COLS=[['nome','Beat'],['genero','Gênero'],['bpm','BPM'],['tom','Tom'],['dur','Duração']];
  var cab=document.createElement('div'); cab.className='lista-cab'; cab.id='listaCab'; cab.setAttribute('role','group'); cab.setAttribute('aria-label','Ordenar a lista');
  cab.innerHTML='<span class="lc-vago"></span>'+COLS.map(function(c){ return '<button type="button" class="lc lc-'+c[0]+'" data-col="'+c[0]+'">'+c[1]+'<i aria-hidden="true"></i></button>'; }).join('')+'<span class="lc-fim"></span>';
  cards.parentNode.insertBefore(cab,cards);
  // 11/11/2026 (pedido do Bruno: os links ao lado da contagem ficaram escondidos): seletor de ordem à vista na barra,
  // no lugar onde ficava o menu Ordem. Clicar de novo em Aleatória embaralha outra vez. Com ordem de coluna, nenhum fica aceso.
  var seg=document.createElement('div'); seg.className='nb-seg'; seg.id='nbSeg'; seg.setAttribute('role','group'); seg.setAttribute('aria-label','Ordem da lista');
  seg.innerHTML='<small>Ordem</small><button type="button" id="nbPadrao" data-o="padrao">Padrão</button><button type="button" id="nbNovos" data-o="novos">Mais novos</button><button type="button" id="nbAleat" data-o="aleatorio">Aleatória</button>';
  var fav=$('filtAvail'); if(fav&&fav.parentNode) fav.parentNode.insertBefore(seg,fav);
  seg.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('button[data-o]'); if(!b) return;
    var o=b.getAttribute('data-o'), sl=$('beatSort'); if(sl) sl.value=o;
    sortBeats(o);
  });
  cab.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('.lc'); if(!b) return;
    var c=b.getAttribute('data-col'), sobe=(c==='bpm')?'bpm':c, desce=c+'-d';
    Catalogo.ir({ ordem: sortMode===sobe?desce : sortMode===desce?'padrao' : sobe });
  });
  function pintarCab(){
    [].forEach.call(cab.querySelectorAll('.lc'),function(b){
      var c=b.getAttribute('data-col'), sobe=(c==='bpm')?'bpm':c, on=sortMode===sobe?'sobe':sortMode===c+'-d'?'desce':'';
      b.classList.toggle('on',!!on); b.querySelector('i').textContent=on==='sobe'?'▲':on==='desce'?'▼':'';
      b.setAttribute('aria-pressed',on?'true':'false'); b.setAttribute('aria-label',b.firstChild.textContent+(on==='sobe'?': ordem crescente':on==='desce'?': ordem decrescente':': ordenar'));
    });
    [].forEach.call(seg.querySelectorAll('button'),function(b){ var on=(sortMode||'padrao')===b.getAttribute('data-o'); b.classList.toggle('on',on); b.setAttribute('aria-pressed',on?'true':'false'); });
  }
  // a tela cruzou 860px (girou o tablet, redimensionou a janela): a página muda de 10 pra 20 beats
  try{ var mq=window.matchMedia('(min-width:861px)'), troca=function(){ curPage=1; renderCards(); }; if(mq.addEventListener) mq.addEventListener('change',troca); else if(mq.addListener) mq.addListener(troca); }catch(_){}

  /* ── Site.estado(): a foto de todas as máquinas de estado da vitrine, só de leitura ──
     Carrinho, checkout e player seguem com o código de sempre: aqui só se LÊ o estado deles, num lugar só,
     pra teste, plugin e agente não precisarem adivinhar por classe e style.display. docs/maquinas-de-estado.md */
  var mostra=function(id){ var e=$(id); return !!(e&&e.style.display&&e.style.display!=='none'); };
  var tem=function(id,c){ var e=$(id); return !!(e&&e.classList.contains(c)); };
  var svAntes=window.svToque; if(typeof svAntes==='function') window.svToque=function(){ usou('salvar'); return svAntes.apply(this,arguments); };
  window.Site={ estado:function(){
    var bar=$('npBar'), som=window.__npSom&&window.__npSom(), mn=document.querySelector('#nbar .mn:not([hidden])');
    var aj=$('ajudaFolha'), st=document.querySelector('.cs-veu'), nl=document.querySelector('.nav-links');
    var folha=window.fichaAberta()?'ficha':(st&&!st.hidden)?'story':tem('mpModal','open')?'checkout':
      tem('cartPanel','open')?'carrinho':(nl&&nl.classList.contains('open'))?'menu':mn?mn.id:(aj&&!aj.hidden)?'ajuda':null;
    var nb=0; try{ nb=cart.filter(function(c){ return c.type==='Beat'&&!c.stems; }).length; }catch(_){}
    return {
      catalogo:Catalogo.estado(),
      player:{ beat:(bar&&bar.dataset.bid)?Number(bar.dataset.bid):null, tocando:!!(som&&!som.paused&&som.src), barra:!tem('npBar','on')?'escondida':tem('npBar','aberta')?'aberta':'fechada' },
      carrinho:{ itens:(typeof cart!=='undefined')?cart.length:0, beats:nb, proximo:(typeof precoDoProximo==='function')?precoDoProximo():PRICE_BEAT },
      checkout:!tem('mpModal','open')?'fechado':mostra('mpPixConfirmed')?'confirmado':mostra('mpPixPending')?'pix-pendente':mostra('mpStep3')?'resultado':mostra('mpStep2')?'pagamento':'dados',
      folha:folha
    };
  } };

  /* ── amarração: cada redesenho da lista ou do carrinho repinta o que é desta rodada ──
     11/11/2026: e avisa o resto da página por evento. Bloco novo NÃO embrulha mais renderCards nem updateCart
     (já são 2 e 5 camadas, e a ordem delas importa): escuta document 'cr:lista' e 'cr:carrinho' e lê Site.estado(). */
  function avisar(nome){ try{ document.dispatchEvent(new CustomEvent(nome)); }catch(_){} }
  var rc=window.renderCards;
  window.renderCards=function(){
    var r=rc.apply(this,arguments);
    try{ var c=pintarGeneros(); pintarFila(c); saidaDaBuscaVazia(c); pintarMarca(); pintarCab(); guardar(); if(pronto&&inp&&inp.value.trim().length>1) usou('busca'); }catch(e){ setTimeout(function(){ throw e; }); }
    avisar('cr:lista');
    return r;
  };
  var uc=window.updateCart;
  window.updateCart=function(){
    var r=uc.apply(this,arguments);
    try{ vestirCarrinho(); pintarFicha(); }catch(e){ setTimeout(function(){ throw e; }); }
    avisar('cr:carrinho');
    return r;
  };
  window.renderCards();
  try{ vestirCarrinho(); }catch(_){}
  try{ retomar(); }catch(_){}
  pronto=true;
})();}catch(e){ setTimeout(function(){ throw e; }); }

try{
/* ── FAIXA DE RETORNO (17/11/2026, ganho rápido do redesenho, prancha O) ─────────────────
   Pra quem já veio neste aparelho: em cima da fileira de gêneros, até 2 cartões. "N novos desde a sua última
   visita" (põe em Mais novos e marca os novos na lista) e "BEAT foi vendido · você tinha salvo" (leva pros
   parecidos). Nada sai do aparelho: caramujo_visita_v1 guarda os beats à venda da última visita (localStorage);
   cr_retorno guarda a conta desta sessão (sessionStorage), pra recarregar a página não apagar a faixa.
   Só aparece com a lista no estado de entrada (todos os gêneros, sem busca, sem salvos, página 1, Padrão).
   Plugin por fora: escuta cr:lista e lê Catalogo.estado(). */
(function(){
  var $=function(i){return document.getElementById(i);};
  var CH='caramujo_visita_v1', SS='cr_retorno', INTERVALO=30*60e3;
  var ler=function(st,k){ try{ return JSON.parse(st.getItem(k)||'null'); }catch(_){ return null; } };
  var gravar=function(st,k,v){ try{ st.setItem(k,JSON.stringify(v)); }catch(_){} };
  var esc=function(t){return String(t==null?'':t).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
  var usou=function(r){ try{ if(window.__uso) window.__uso(r); }catch(_){} };
  var ses=null, el=null;
  function aVenda(){ var V=window.__VIT||{}; return BEATS.filter(function(b){ var f=V[String(b.id)]; return !b.sold&&f&&f.mp3; }).map(function(b){ return b.id; }); }
  function salvos(){ var l=ler(localStorage,'caramujo_salvos_v1'); return Array.isArray(l)?l.map(Number):(l&&Array.isArray(l.ids)?l.ids.map(Number):[]); }
  function contar(){
    ses=ler(sessionStorage,SS); if(ses) return;
    var agora=Date.now(), venda=aVenda(), vend=BEATS.filter(function(b){ return b.sold; }).map(function(b){ return b.id; });
    var antes=ler(localStorage,CH); ses={ novos:[], vendido:null, fechado:false, usouNovos:false };
    if(antes&&Array.isArray(antes.ids)&&agora-(antes.em||0)>INTERVALO){
      var tinha={}; antes.ids.forEach(function(i){ tinha[i]=1; });
      ses.novos=venda.filter(function(i){ return !tinha[i]; });
      var jaVend={}; (antes.vend||[]).forEach(function(i){ jaVend[i]=1; });
      var sv=salvos().filter(function(i){ return vend.indexOf(i)>-1&&!jaVend[i]; });
      if(sv.length){ var b=BEATS.find(function(x){ return x.id===sv[0]; }); if(b) ses.vendido={ id:b.id, nome:b.name }; }
    }
    if(ses.novos.length>40) ses.novos=[];   // conta torta (catálogo trocado de uma vez): melhor não dizer nada
    gravar(sessionStorage,SS,ses);
    gravar(localStorage,CH,{ em:agora, ids:venda, vend:vend });
  }
  function entrada(){ var e=Catalogo.estado(); return e.genero==='todos'&&!e.busca&&!e.salvos&&e.pagina===1&&(e.ordem||'padrao')==='padrao'; }
  function pintar(){
    if(!ses) return;
    var fila=$('gFila'); if(!fila) return;
    if(!el){ el=document.createElement('div'); el.className='rt-faixa'; el.id='rtFaixa'; el.setAttribute('role','region'); el.setAttribute('aria-label','Desde a sua última visita'); fila.parentNode.insertBefore(el,fila);
      el.addEventListener('click',function(e){
        var a=e.target.closest&&e.target.closest('[data-rt]'); if(!a) return;
        var k=a.getAttribute('data-rt');
        if(k==='x'){ ses.fechado=true; gravar(sessionStorage,SS,ses); pintar(); return; }
        if(k==='novos'){ e.preventDefault(); usou('retorno'); ses.usouNovos=true; gravar(sessionStorage,SS,ses); Catalogo.ir({ ordem:'novos' }); var b=$('beats'); if(b) b.scrollIntoView({behavior:'smooth',block:'start'}); return; }
        if(k==='vendido'){ usou('retorno'); ses.vendido=null; gravar(sessionStorage,SS,ses); }
      }); }
    var h='', n=ses.novos.length;
    if(n&&!ses.usouNovos) h+='<button type="button" class="rt-c" data-rt="novos"><b>'+(n===1?'1 beat novo':n+' beats novos')+'</b><small>desde a última visita ›</small></button>';
    if(ses.vendido) h+='<a class="rt-c" data-rt="vendido" href="'+esc(paginaDoBeat(ses.vendido.nome))+'#parecidos" data-de="retorno" aria-label="'+esc(ses.vendido.nome)+', um dos seus salvos, foi vendido. Ver beats parecidos"><b>'+esc(ses.vendido.nome)+' foi vendido</b><small>ver parecidos ›</small></a>';
    var mostra=!!h&&!ses.fechado&&entrada();
    if(mostra&&el.__h!==h){ el.innerHTML=h+'<button type="button" class="rt-x" data-rt="x" aria-label="Fechar">✕</button>'; el.__h=h; }
    el.hidden=!mostra;
    // os novos ficam marcados na lista durante a sessão
    if(n){ var m={}; ses.novos.forEach(function(i){ m[i]=1; });
      document.querySelectorAll('#beatCards .item[data-bid]').forEach(function(it){ it.classList.toggle('rt-novo',!!m[it.getAttribute('data-bid')]); }); }
  }
  document.addEventListener('cr:lista',function(){
    try{ if(!ses){ var V=window.__VIT; if(!V||!Object.keys(V).length||!BEATS.length) return; contar(); } pintar(); }catch(e){ setTimeout(function(){ throw e; }); }
  });
  window.__retorno=function(){ return ses; };
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ── GANHOS 20/11/2026 (canvas f319e807, fileira g: antes e depois aprovados pelo Bruno) ──────────
   3: BPM em faixas e tom por toque na folha Filtros do celular (que vira tela cheia), com quantos beats sobram em
      cada botão. Entra no Catalogo como bpm ('ate100'|'100'|'130'|'150'|'170') e tom ('menor'|'maior'|'Dm'…).
   5: o som continua em outra página (window.__contAgora; a barra mora no script do topo).
   6: os atalhos do teclado aparecem na Ajuda, só no computador (no celular não existe teclado físico). */
try{
(function(){
  var C=window.Catalogo; if(!C) return;
  var $=function(i){ return document.getElementById(i); };
  var esc=function(x){ return String(x==null?'':x).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
  var X='<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var FX=[['ate100','Até 100',0,99],['100','100 a 129',100,129],['130','130 a 149',130,149],['150','150 a 169',150,169],['170','170+',170,999]];
  var F={bpm:'',tom:''};
  function faixa(k){ for(var i=0;i<FX.length;i++){ if(FX[i][0]===k) return FX[i]; } return null; }
  function menor(k){ return /m$/.test(String(k||'')); }   // 'Bm' é menor; 'Abmaj' é maior
  function casaBpm(b,k){ var f=faixa(k); if(!f) return true; var n=Number(b.bpm)||0; return n>=f[2]&&n<=f[3]; }
  function casaTom(b,t){ if(!t) return true; var k=String(b.key||''); if(!k) return false; return t==='menor'?menor(k):t==='maior'?!menor(k):k===t; }
  window.__filtroExtra=function(b){ return casaBpm(b,F.bpm)&&casaTom(b,F.tom); };
  // a base do renderCards sem a faixa e o tom: é dela que saem os números dos botões
  function base(){
    var V=window.__VIT||{}, ok=!!window.__VIT_OK;
    return BEATS.filter(function(b){
      if(curFilt!=='todos'&&b.genre!==curFilt) return false;
      if(ok&&!(V[String(b.id)]||{}).mp3) return false;
      if(showAvailOnly&&b.sold) return false;
      if(beatQuery&&!casaBusca(b)) return false;
      if(window.__svModo&&window.__svTem&&!window.__svTem(b.id)) return false;
      return true;
    });
  }
  function rotTom(t){ return t==='menor'?'Tom menor':t==='maior'?'Tom maior':t; }
  function bt(at,v,t,n,on){ return '<button type="button" class="ft'+(on?' on':'')+'" '+at+'="'+esc(v)+'" aria-pressed="'+(on?'true':'false')+'">'+esc(t)+'<small>'+n+'</small></button>'; }
  function pintar(){
    var l=base(), bx=$('filtBpm'), tx=$('filtTom');
    if(bx){ var lt=l.filter(function(b){ return casaTom(b,F.tom); });
      bx.innerHTML=FX.map(function(f){ var n=lt.filter(function(b){ return casaBpm(b,f[0]); }).length; return (n||F.bpm===f[0])?bt('data-bpm',f[0],f[1],n,F.bpm===f[0]):''; }).join(''); }
    if(tx){ var lb=l.filter(function(b){ return casaBpm(b,F.bpm); }), c={}, men=0, mai=0;
      lb.forEach(function(b){ if(!b.key) return; c[b.key]=(c[b.key]||0)+1; if(menor(b.key)) men++; else mai++; });
      var ks=Object.keys(c).sort(function(a,b){ return c[b]-c[a]||(a<b?-1:1); }).slice(0,8);
      if(F.tom&&F.tom!=='menor'&&F.tom!=='maior'&&ks.indexOf(F.tom)<0) ks.unshift(F.tom);
      tx.innerHTML=((men||F.tom==='menor')?bt('data-tom','menor','Menor',men,F.tom==='menor'):'')+((mai||F.tom==='maior')?bt('data-tom','maior','Maior',mai,F.tom==='maior'):'')+
        ks.map(function(k){ return bt('data-tom',k,k,c[k]||0,F.tom===k); }).join(''); }
    // etiquetas na linha da contagem, como a do gênero ("130 a 149 BPM ✕")
    var conta=document.querySelector('#nbar .nb-conta'), pg=$('nbPag');
    [['bpm',F.bpm?faixa(F.bpm)[1]+' BPM':''],['tom',F.tom?rotTom(F.tom):'']].forEach(function(x){
      var el=$('gTag-'+x[0]);
      if(!el&&conta){ el=document.createElement('button'); el.type='button'; el.className='g-tag'; el.id='gTag-'+x[0];
        el.addEventListener('click',function(){ var p={}; p[x[0]]=''; C.ir(p); }); conta.insertBefore(el,pg||null); }
      if(!el) return; el.hidden=!x[1]; if(x[1]){ el.innerHTML=esc(x[1])+X; el.setAttribute('aria-label','Tirar o filtro '+x[1]); }
    });
    // o número do botão Filtros conta a faixa e o tom também
    var n=(curFilt!=='todos'?1:0)+(sortMode&&sortMode!=='padrao'?1:0)+(showAvailOnly?1:0)+(F.bpm?1:0)+(F.tom?1:0), fn=$('filtN'), fb=$('filtBtn');
    if(fn){ fn.textContent=n; fn.hidden=!n; }
    if(fb){ fb.classList.toggle('ativo',n>0); fb.setAttribute('aria-label',n?'Filtros, '+n+(n===1?' ligado':' ligados'):'Filtros'); }
  }
  var est0=C.estado, ir0=C.ir;
  C.estado=function(){ var e=est0.apply(C,arguments); e.bpm=F.bpm; e.tom=F.tom; return e; };
  C.ir=function(p){
    p=p||{}; var mudou=false;
    if(typeof p.bpm==='string'&&p.bpm!==F.bpm&&(p.bpm===''||faixa(p.bpm))){ F.bpm=p.bpm; mudou=true; }
    if(typeof p.tom==='string'&&p.tom!==F.tom&&p.tom.length<9){ F.tom=p.tom; mudou=true; }
    if(mudou) curPage=1;
    ir0.apply(C,arguments);
    if(mudou){ renderCards(); try{ if((F.bpm||F.tom)&&window.__uso) window.__uso('filtro'); }catch(_){} }
    return C.estado();
  };
  var pb=window.pintarBarra; if(typeof pb==='function') window.pintarBarra=function(){ var r=pb.apply(this,arguments); try{ pintar(); }catch(_){} return r; };
  var mb=window.menuBarra; if(typeof mb==='function') window.menuBarra=function(nome){ var r=mb.apply(this,arguments); if(nome==='filtros') try{ pintar(); }catch(_){} return r; };
  var lf=window.limparFiltrosBarra; if(typeof lf==='function') window.limparFiltrosBarra=function(){ F.bpm=''; F.tom=''; curPage=1; var r=lf.apply(this,arguments); renderCards(); return r; };
  // 4: "Ver mais 10" no fim da lista do celular (o renderCards chama pintarVerMais a cada redesenho)
  var vm=null;
  window.pintarVerMais=function(total,mostrando){
    var pg=$('pagination'); if(!pg) return;
    if(!vm){ vm=document.createElement('div'); vm.className='ver-mais'; vm.id='verMais';
      vm.innerHTML='<button type="button" class="vm-bt"></button><span class="vm-conta"></span>';
      vm.querySelector('button').addEventListener('click',function(){ curPage++; renderCards(); try{ if(window.__uso) window.__uso('vermais'); }catch(_){} });
      pg.appendChild(vm); }
    var falta=Math.max(0,total-mostrando), cel=!(window.matchMedia&&matchMedia('(min-width:861px)').matches);
    vm.hidden=!cel||!total;
    var bt=vm.querySelector('button'); bt.hidden=!falta; bt.textContent='Ver mais '+Math.min(10,falta);
    vm.querySelector('.vm-conta').textContent=falta?(mostrando+' de '+total+(total===1?' beat':' beats')):(total>10?'Fim da lista · '+total+' beats':'');
    var np=$('nbPag'); if(np&&cel) np.textContent='';
  };
  var fm=$('filtMenu');
  if(fm) fm.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-bpm],[data-tom]'); if(!b) return;
    e.stopPropagation();   // o botão é redesenhado: sem isso o clique parece "fora" e a folha fecha
    if(b.hasAttribute('data-bpm')){ var v=b.getAttribute('data-bpm'); C.ir({ bpm:F.bpm===v?'':v }); }
    else { var t=b.getAttribute('data-tom'); C.ir({ tom:F.tom===t?'':t }); }
  });
  pintar();
})();

(function(){
  function atalhos(){
    var f=document.getElementById('ajudaFolha'); if(!f||f.querySelector('.aj-tec')) return;
    try{ if(!window.matchMedia('(hover:hover) and (pointer:fine)').matches) return; }catch(_){ return; }
    var L=[['Espaço','Tocar ou pausar'],['← →','Beat anterior ou próximo'],['Shift + ← →','Voltar ou avançar 5 segundos'],['↑ ↓','Volume'],['S','Salvar o beat que está tocando'],['A','Pôr no carrinho o que está tocando'],['/','Buscar']];
    var d=document.createElement('details'); d.className='aj-tec';
    d.innerHTML='<summary>Atalhos do teclado</summary><ul>'+L.map(function(x){ return '<li><kbd>'+x[0]+'</kbd><span>'+x[1]+'</span></li>'; }).join('')+'</ul>';
    f.insertBefore(d,f.querySelector('.aj-dm'));
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',atalhos); else atalhos();
})();
// 5: o som continua ao sair da home. Ao sair, o script do topo (_lib/topo.js) guarda o beat e o ponto em
// sessionStorage cr_som; a página nova mostra a barra "parou em 0:42 · toque pra continuar" (1 toque, exigência do iPhone)
(function(){
  window.__contAgora=function(){
    var c=window.__npCurrent||{}, id=c.bid; if(id==null) return null;
    var b=BEATS.find(function(x){ return String(x.id)===String(id); }), f=(window.__VIT||{})[String(id)]||{};
    if(!b||!f.mp3) return null;
    var s=window.__npSom&&window.__npSom();
    return { id:b.id, n:b.name, u:paginaDoBeat(b.name), mp3:f.mp3, capa:f.capa||'', d:(s&&s.duration)||f.dur||0 };
  };
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/* ── GANHOS 20/11/2026, 2ª leva (canvas f319e807, h2 aprovado pelo Bruno) ──────────────────────
   2: "Suas buscas" no foco da busca. As 3 últimas buscas que acharam algo, guardadas só neste aparelho
      (localStorage cr_buscas_v1), com quantos beats cada uma acha hoje, ✕ pra tirar uma e "Limpar". Fica dentro
      do #bEx, então aparece e some junto com os exemplos (campo vazio e em foco). */
try{
(function(){
  var C=window.Catalogo, inp=document.getElementById('beatSearchTop'), bex=document.getElementById('bEx');
  if(!C||!inp||!bex) return;
  var K='cr_buscas_v1', MAX=3;
  var RL='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
  var esc=function(x){ return String(x==null?'':x).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
  var usou=function(r){ try{ if(window.__uso) window.__uso(r); }catch(_){} };
  function ler(){ try{ var l=JSON.parse(localStorage.getItem(K)||'[]'); return Array.isArray(l)?l.filter(function(x){ return typeof x==='string'&&x.trim(); }).slice(0,MAX):[]; }catch(_){ return []; } }
  function gravar(l){ try{ if(l.length) localStorage.setItem(K,JSON.stringify(l)); else localStorage.removeItem(K); }catch(_){} }
  // quantos beats a busca acha agora, com o mesmo filtro da lista (gênero, só à venda, BPM e tom)
  function conta(q){
    var nq=normalizeStr(String(q).trim()); if(!nq) return 0;
    var antes=beatQuery; beatQuery=nq;
    try{
      var src=curFilt==='todos'?BEATS.slice():BEATS.filter(function(b){ return b.genre===curFilt; });
      if(window.__VIT_OK) src=src.filter(function(b){ return (window.__VIT[String(b.id)]||{}).mp3; });
      if(showAvailOnly) src=src.filter(function(b){ return !b.sold; });
      src=src.filter(casaBusca);
      if(typeof window.__filtroExtra==='function') src=src.filter(window.__filtroExtra);
      return src.length;
    }finally{ beatQuery=antes; }
  }
  function guardar(q){
    q=String(q||'').trim().replace(/\s+/g,' '); if(q.length<2||q.length>40||!conta(q)) return;
    var n=normalizeStr(q), l=ler().filter(function(x){ return normalizeStr(x)!==n; });
    l.unshift(q); gravar(l.slice(0,MAX));
  }
  var box=document.createElement('div'); box.className='b-rec'; box.id='bRec'; box.hidden=true;
  bex.insertBefore(box,bex.firstChild);
  function pintar(){
    var l=ler();
    if(!l.length){ box.hidden=true; box.innerHTML=''; return; }
    box.innerHTML='<div class="b-rec-cab"><b>Suas buscas</b><button type="button" class="b-rec-limpar" data-rl="1">Limpar</button></div>'+
      l.map(function(q){ var n=conta(q);
        return '<div class="b-rec-l"><button type="button" class="b-rec-q" data-rq="'+esc(q)+'">'+RL+'<span>'+esc(q)+'</span><small>'+(n===1?'1 beat':n?n+' beats':'nada hoje')+'</small></button>'+
          '<button type="button" class="b-rec-x" data-rx="'+esc(q)+'" aria-label="Tirar '+esc(q)+' das suas buscas">✕</button></div>'; }).join('');
    box.hidden=false;
  }
  inp.addEventListener('focus',pintar);
  inp.addEventListener('keydown',function(e){ if(e.key==='Enter') guardar(inp.value); });
  inp.addEventListener('change',function(){ guardar(inp.value); });
  bex.addEventListener('click',function(e){
    var t=e.target.closest&&e.target.closest('button'); if(!t||!box.contains(t)){ var ex=t&&t.getAttribute('data-q'); if(ex) guardar(ex); return; }
    e.stopPropagation();
    if(t.hasAttribute('data-rl')){ gravar([]); pintar(); inp.focus(); return; }
    if(t.hasAttribute('data-rx')){ var x=normalizeStr(t.getAttribute('data-rx')); gravar(ler().filter(function(q){ return normalizeStr(q)!==x; })); pintar(); inp.focus(); return; }
    if(t.hasAttribute('data-rq')){ var q=t.getAttribute('data-rq'); usou('recentes'); guardar(q); C.ir({ busca:q }); inp.blur(); }
  },true);
  window.__buscasRecentes=ler;
})();
}catch(e){ setTimeout(function(){ throw e; }); }

/*AJUDA-INICIO*/
(function(){if(window.__topo)return;window.__topo=1;var $=function(s){return document.querySelector(s)};
try{var c=JSON.parse(localStorage.getItem('caramujo_carrinho_v1')||'null');if(c&&c.itens&&c.itens.length&&Date.now()-(c.em||0)<7*864e5){var n=c.itens.reduce(function(s,x){return s+(x.qty||1)},0),b=$('.js-n');if(b){b.textContent=n;b.hidden=false}}}catch(_){}
var mb=$('.js-menu'),mc=$('#menuCel');function menu(on){if(!mb||!mc)return;mc.classList.toggle('on',on);mb.setAttribute('aria-expanded',on?'true':'false')}
if(mb&&mc)mb.addEventListener('click',function(){menu(!mc.classList.contains('on'))});
var ms=$('.mc-sub>a');if(ms)ms.addEventListener('click',function(e){e.preventDefault();var li=ms.parentNode,on=!li.classList.contains('abre');li.classList.toggle('abre',on);ms.setAttribute('aria-expanded',on?'true':'false')});
var fo=null,veu=null,ab=null;function aj(on,de){fo=fo||$('#ajudaFolha');veu=veu||$('.aj-veu');if(!fo||!veu)return;fo.hidden=!on;veu.hidden=!on;[].forEach.call(document.querySelectorAll('.js-ajuda'),function(b){b.setAttribute('aria-expanded',on?'true':'false')});if(on){menu(false);ab=de||null;var x=fo.querySelector('.aj-x');if(x)x.focus()}else if(ab){ab.focus();ab=null}}
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('.js-ajuda,.js-aj-fecha');if(!t)return;e.preventDefault();if(t.classList.contains('js-ajuda')){var f=$('#ajudaFolha');aj(!!(f&&f.hidden),t)}else aj(false)});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&fo&&!fo.hidden)aj(false)});
document.addEventListener('submit',function(e){var f=e.target;if(!f||!f.classList||!f.classList.contains('js-aj-rec'))return;e.preventDefault();var i=f.querySelector('input'),b=f.querySelector('button'),m=f.parentNode.querySelector('.aj-msg'),em=String(i.value||'').trim().toLowerCase();function diz(t,erro){m.textContent=t;m.classList.toggle('erro',!!erro);m.hidden=false}
if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)){diz('Esse e-mail não parece certo. Confere e tenta de novo.',1);i.focus();return}
b.disabled=true;fetch('/api/recuperar',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:em})}).then(function(r){return r.json().catch(function(){return{}}).then(function(j){return{r:r,j:j}})}).then(function(x){b.disabled=false;if(x.r.ok){f.hidden=true;m.textContent='';m.appendChild(document.createTextNode('Pronto. Se tiver compra com '));var bb=document.createElement('b');bb.textContent=em;m.appendChild(bb);m.appendChild(document.createTextNode(', os links chegam em até 1 minuto. Olha o spam também.'));m.classList.remove('erro');m.hidden=false}else diz((x.j&&x.j.erro)||'Não deu pra mandar agora. Tenta de novo ou chama no Direct.',1)}).catch(function(){b.disabled=false;diz('Sem conexão agora. Tenta de novo em instantes.',1)})});
})();
(function(){if(window.__cont)return;window.__cont=1;var K='cr_som',vit=typeof window.__npSom==='function',st=null,au=null,bar=null,mexeu=0;
function ler(){try{var o=JSON.parse(sessionStorage.getItem(K)||'null');return o&&o.mp3&&Date.now()-(o.em||0)<18e5?o:null}catch(_){return null}}
function grava(o){try{if(o)sessionStorage.setItem(K,JSON.stringify(o));else sessionStorage.removeItem(K)}catch(_){}}
function mm(x){x=Math.max(0,Math.round(x||0));return Math.floor(x/60)+':'+String(x%60).padStart(2,'0')}
function esc(x){return String(x==null?'':x).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
addEventListener('pagehide',function(){var s=vit?window.__npSom():au;
if(s&&!s.paused&&s.src){var o=vit?(window.__contAgora&&window.__contAgora()):st;if(o){o.t=s.currentTime;o.em=Date.now();grava(o)}return}
if(mexeu)grava(null)});
st=ler();if(!st)return;
var pad=null;function fecha(){if(bar){bar.remove();bar=null;if(pad!==null){document.body.style.paddingBottom=pad;pad=null}}}
function some(){mexeu=1;if(au)au.pause();fecha();grava(null)}
var P=HTMLMediaElement.prototype.play,outros=[];
HTMLMediaElement.prototype.play=function(){if(this!==au){if(au&&!au.paused)au.pause();if(bar&&!(vit&&this===window.__npSom()))some();else if(bar)fecha();if(outros.indexOf(this)<0)outros.push(this)}return P.apply(this,arguments)};
var I={p:'<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',a:'<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>'};
function linha(){if(!bar)return;var sm=bar.querySelector('small'),pp=bar.querySelector('.cb-pp'),pr=bar.querySelector('i');
if(au&&!au.paused){sm.textContent=mm(au.currentTime)+(au.duration?' / '+mm(au.duration):'');pp.innerHTML=I.a;pp.setAttribute('aria-label','Pausar '+st.n)}
else{sm.textContent=(au&&au.currentTime?'pausado em '+mm(au.currentTime):'parou em '+mm(st.t))+' · toque pra continuar';pp.innerHTML=I.p;pp.setAttribute('aria-label','Continuar '+st.n)}
var d=(au&&au.duration)||st.d||0,t=au?au.currentTime:st.t;pr.style.width=d?Math.min(100,t/d*100)+'%':'0'}
function uso(){try{if(window.__uso)return window.__uso('continuar');if(sessionStorage.getItem('cr_f_uso-continuar'))return;var se=sessionStorage.getItem('cr_sessao');if(!se)return;sessionStorage.setItem('cr_f_uso-continuar','1');
var tx=JSON.stringify({s:se,e:'uso-continuar',a:matchMedia('(max-width:760px)').matches?'celular':'computador',o:sessionStorage.getItem('cr_origem')||'direto'});if(!(navigator.sendBeacon&&navigator.sendBeacon('/api/funil',tx)))fetch('/api/funil',{method:'POST',body:tx,keepalive:true}).catch(function(){})}catch(_){}}
function toca(){mexeu=1;if(!au||au.paused)uso();
if(vit){var s=window.__npSom(),t=st.t||0;fecha();grava(null);window.tocarBeat(st.id);var vai=function(){try{if(t)s.currentTime=t}catch(_){}};if(s.readyState>=1)vai();else s.addEventListener('loadedmetadata',vai,{once:true});return}
if(!au){au=new Audio(st.mp3);au.preload='auto';au.addEventListener('loadedmetadata',function(){if(st.t&&au.currentTime<1)try{au.currentTime=st.t}catch(_){}},{once:true});
['play','pause','timeupdate'].forEach(function(e){au.addEventListener(e,linha)});au.addEventListener('ended',function(){grava(null);fecha()})}
if(au.paused){outros.forEach(function(o){try{o.pause()}catch(_){}});P.call(au).catch(function(){})}else au.pause()}
function mostra(){if(bar||document.getElementById('contBar'))return;bar=document.createElement('div');bar.id='contBar';bar.setAttribute('role','region');bar.setAttribute('aria-label','Continuar ouvindo');
bar.style.cssText='position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom,0px));margin:0 auto;max-width:560px;z-index:70;display:flex;align-items:center;gap:10px;padding:8px 8px 8px 10px;background:#1e1a15;border:1px solid #332c22;color:#E8E0CF;font-family:Helvetica Neue,Helvetica,Arial,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5);overflow:hidden';
bar.innerHTML='<i style="position:absolute;left:0;top:0;height:2px;background:#c3a074;width:0"></i>'+(st.capa?'<img src="'+esc(st.capa)+'" alt="" width="44" height="44" style="flex:none;width:44px;height:44px;object-fit:cover;border:1px solid #332c22">':'')+
'<a href="'+esc(st.u||'/')+'" style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;color:#f2ecdf;text-decoration:none"><b style="font:600 18px/1.1 Cormorant Garamond,Georgia,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(st.n)+'</b><small style="font:400 11px IBM Plex Mono,monospace;color:#c3a074;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></small></a>'+
'<button type="button" class="cb-pp" style="flex:none;width:44px;height:44px;border-radius:50%;border:0;background:#E8E0CF;color:#14110d;display:flex;align-items:center;justify-content:center;cursor:pointer"></button>'+
'<button type="button" class="cb-x" aria-label="Fechar" style="flex:none;width:36px;height:44px;border:0;background:none;color:#b89e72;font-size:18px;cursor:pointer">×</button>';
pad=document.body.style.paddingBottom;document.body.style.paddingBottom='84px';bar.querySelector('.cb-pp').addEventListener('click',toca);bar.querySelector('.cb-x').addEventListener('click',some);document.body.appendChild(bar);linha()}
if(vit){var n=0,espera=function(){var V=window.__VIT||{};if(window.__VIT_OK&&V[String(st.id)]&&V[String(st.id)].mp3){if(window.__npSom().paused)mostra()}else if(++n<30)setTimeout(espera,300)};espera()}
else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mostra);else mostra();
})();
/*AJUDA-FIM*/
