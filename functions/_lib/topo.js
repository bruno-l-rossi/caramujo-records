// O topo das páginas do servidor igual ao da vitrine (logo, seções, menu de gêneros no mouse,
// anel do @rideblan33, carrinho e o ☰ do celular com o acordeão do BEATS). Saiu do
// beatpagina.js em 11/10/2026 pra página do pedido usar o mesmo. CSS em três partes porque a
// página do beat encaixa cada uma num lugar do CSS dela (a saída ficou igual byte a byte).
import { GENEROS, menuGeneros } from './generos.js';
import { deAttr } from './origem.js';

const CARRINHO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M3 4h2l2.4 11.5h11.2L21 7H6"/></svg>';

// Rodada Q (18/10/2026, proposta A do Bruno): o MESMO topo em todas as páginas (vitrine, beat, gênero,
// pedido, perfil, Quem já gravou, beat tape, 404) com o "?" de Ajuda: a folha tem 3 respostas curtas e o
// "Fale conosco" (Direct do Instagram). TOPO_PAGINA_CSS traz as cores e letras do topo presas nele mesmo,
// pra páginas com outra paleta (perfil, artistas, tape) usarem sem mexer no resto. TOPO_JS faz o menu, o
// número do carrinho e a Ajuda (uma vez só por página).
export const DIRECT = 'https://ig.me/m/rideblan33';
const ICO_AJUDA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M9.4 9.3a2.7 2.7 0 015.2 1c0 1.8-2.6 2.2-2.6 3.8"/><path d="M12 17.2h.01"/></svg>';
// rodada Y (27/10/2026): "Comprou um beat e perdeu o link?" manda os links pro e-mail da compra (/api/recuperar)
const ICO_MAIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/></svg>';
const ICO_IG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none"/></svg>';
// a folha da Ajuda (respostas com o que o site já promete; o resto vai pro Direct)
export const AJUDA_HTML = `<div class="aj-veu js-aj-fecha" hidden></div><div class="aj-folha" id="ajudaFolha" role="dialog" aria-modal="true" aria-labelledby="ajT" hidden><button class="aj-x js-aj-fecha" type="button" aria-label="Fechar">×</button><h2 id="ajT">Ajuda</h2>
<details open><summary>Como funciona a licença?</summary><p>Exclusiva: o beat é vendido uma vez só e sai da loja. Contrato no seu nome, com uso comercial liberado.</p></details>
<details><summary>Quando eu recebo o beat?</summary><p>MP3 + WAV com entrega instantânea, pelo link do pedido.</p></details>
<details><summary>Tem desconto no PIX?</summary><p>Tem: no PIX o total sai 5% mais barato.</p></details>
<details class="aj-rec"><summary>Comprou um beat e perdeu o link?</summary><p>Digita o e-mail que você usou na compra. Os links de todos os pedidos chegam nesse mesmo e-mail.</p><form class="aj-form js-aj-rec" novalidate><input type="email" name="email" placeholder="seu@email.com" autocomplete="email" inputmode="email" enterkeyhint="send" aria-label="E-mail da compra" maxlength="120" required><button type="submit">${ICO_MAIL}<span>Mandar os links</span></button></form><p class="aj-msg" role="status" hidden></p></details>
<a class="aj-dm" href="${DIRECT}" target="_blank" rel="noopener" data-rede="ajuda-direct">${ICO_IG}<span>Fale conosco</span><small>Direct · @rideblan33</small></a>
<a class="aj-pdf" href="/termos-de-licenca.pdf" target="_blank" rel="noopener">Termos da licença (PDF) ›</a></div>`;
export const AJUDA_CSS = `/* Ajuda (rodada Q) */
.aj-bt,.topo .aj-bt{width:auto;gap:8px;padding:0 12px;height:36px;border:1px solid var(--wire);border-radius:999px;margin-right:6px;cursor:pointer;background:none}
.aj-bt svg{width:18px;height:18px}
.aj-bt span{font:700 .66rem var(--sans);letter-spacing:.18em;text-transform:uppercase}
.aj-bt:hover,.topo .aj-bt:hover{border-color:var(--fire)}
.aj-veu{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.55)}
.aj-folha{position:fixed;z-index:61;top:54px;right:2.4rem;width:400px;max-height:calc(100vh - 70px);overflow-y:auto;background:#1b1712;border:1px solid var(--wire);border-top:0;padding:20px 20px 22px;box-shadow:0 20px 40px rgba(0,0,0,.6);color:var(--bone);font-family:var(--sans);text-align:left}
.aj-veu[hidden],.aj-folha[hidden]{display:none}
.aj-folha h2{margin:0 40px 6px 0;font:500 1.7rem/1.1 var(--serif);color:var(--cream);letter-spacing:0;text-transform:none}
.aj-x{position:absolute;top:12px;right:10px;width:40px;height:40px;border:0;background:none;color:var(--read);font-size:1.6rem;line-height:1;cursor:pointer}
.aj-folha details{border-top:1px solid var(--wire);padding:12px 0}
.aj-folha summary{display:flex;justify-content:space-between;gap:12px;cursor:pointer;list-style:none;font-size:.84rem;font-weight:600;color:var(--cream)}
.aj-folha summary::-webkit-details-marker{display:none}
.aj-folha summary::after{content:'+';color:var(--fire);font-weight:400}
.aj-folha details[open] summary::after{content:'–'}
.aj-folha details p{margin:8px 0 0;font-size:.8rem;line-height:1.6;color:var(--read)}
.aj-dm{display:flex;align-items:center;gap:12px;min-height:52px;padding:0 16px;margin-top:14px;background:var(--cream);color:#14110d;font:700 .74rem var(--sans);letter-spacing:.16em;text-transform:uppercase;text-decoration:none}
.aj-dm svg{width:18px;height:18px;flex:none}
.aj-dm small{margin-left:auto;font:400 .68rem var(--mono);letter-spacing:0;text-transform:none;color:#5a4a36}
.aj-dm:hover{background:#fff}
.aj-pdf{display:inline-block;margin-top:14px;font-size:.76rem;color:var(--read);border-bottom:1px solid var(--wire);padding-bottom:2px;text-decoration:none}
.menu-cel .mc-aj{color:var(--fire)}
.aj-form{margin:10px 0 0}
.aj-form input{display:block;box-sizing:border-box;width:100%;height:46px;margin:0;padding:0 12px;background:#14110d;border:1px solid var(--clay);border-radius:0;color:var(--cream);font:400 16px var(--mono);outline:none;-webkit-appearance:none;appearance:none}
.aj-form input:focus{border-color:var(--fire);box-shadow:0 0 0 1px var(--fire)}
.aj-form button{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:46px;margin-top:8px;border:0;background:var(--cream);color:#14110d;font:700 .72rem var(--sans);letter-spacing:.18em;text-transform:uppercase;cursor:pointer}
.aj-form button svg{width:17px;height:17px;flex:none}
.aj-form button:disabled{opacity:.6;cursor:wait}
.aj-folha .aj-msg{margin:10px 0 0;padding:10px 12px;border-left:2px solid var(--fire);background:rgba(185,143,94,.08);color:var(--bone)}
.aj-folha .aj-msg.erro{border-left-color:#8C3B2E}
.aj-folha .aj-msg[hidden]{display:none}
`;
export const TOPO_CSS = `/* topo igual ao da vitrine */
.topo{position:sticky;top:0;z-index:50;height:54px;display:flex;align-items:center;justify-content:space-between;padding:0 2.4rem;background:rgba(5,4,3,.97);border-bottom:1px solid var(--wire)}
.topo ul{display:flex;list-style:none}
.topo ul a{display:block;font-size:.76rem;font-weight:700;letter-spacing:.22em;text-transform:uppercase;padding:0 1rem;line-height:54px;color:var(--read)}
.topo ul a:hover,.topo ul a.ativo{color:var(--fire)}
.topo .dir{display:flex;align-items:center;gap:14px}
.topo li.tem-sub{position:relative}
.sub-gen{display:none;position:absolute;top:100%;left:0;min-width:340px;background:rgba(5,4,3,.98);border:1px solid var(--wire);border-top:0;padding:14px 20px 16px;z-index:51}
@media(hover:hover) and (pointer:fine){.tem-sub:hover>.sub-gen,.tem-sub:focus-within>.sub-gen{display:block}}
.topo .sub-gen a{line-height:1.2;padding:7px 0;font:500 1.05rem var(--serif);letter-spacing:0;text-transform:none;color:var(--read)}
.topo .sub-gen a:hover,.topo .sub-gen a[aria-current]{color:var(--fire)}
.topo .sub-gen a.sg-todos{font:700 .66rem var(--sans);letter-spacing:.2em;text-transform:uppercase;color:var(--bone);padding:4px 0 12px;margin-bottom:8px;border-bottom:1px solid var(--wire)}
.topo .sub-gen a.sg-todos:hover{color:var(--fire)}
.sg-lista{display:grid;grid-template-columns:1fr 1fr;column-gap:28px}
.anel{width:32px;height:32px;border-radius:50%;padding:2px;background:conic-gradient(from 200deg,var(--fire),var(--amber,#c3a074),var(--clay),var(--fire));transition:transform .15s}
.anel img{width:100%;height:100%;border-radius:50%;border:2px solid #050403;object-fit:cover}
.anel:hover,.anel:focus-visible{transform:scale(1.06)}
.ico-btn{position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;color:var(--bone)}
.ico-btn svg{width:22px;height:22px}
.ico-btn:hover{color:var(--fire)}
.ico-btn b{position:absolute;top:5px;right:0;font:400 .66rem/1.3 var(--mono);color:var(--black);background:var(--bone);padding:0 .28rem;min-width:16px;text-align:center}
.ico-btn b[hidden]{display:none}
.ico-btn b.pulou{animation:crPulou .5s ease}
@keyframes crPulou{40%{transform:scale(1.45)}}
.burger{display:none}
.burger i{display:block;width:22px;height:1.6px;background:var(--bone);margin:5px 0}
.menu-cel{display:none}
${AJUDA_CSS}`;
export const TOPO_CSS_899 = `@media(max-width:899px){.topo .logo img{width:122px;height:22px}}
`;
export const TOPO_CSS_CEL = `  .topo{padding:0 .7rem 0 1rem}.topo ul{display:none}.burger{display:flex}
  .menu-cel{position:fixed;top:54px;left:0;right:0;z-index:49;background:rgba(5,4,3,.98);border-bottom:1px solid var(--wire);list-style:none;padding:0}
  .menu-cel.on{display:block}
  .menu-cel a{display:block;padding:14px 1rem;font-size:.8rem;font-weight:700;letter-spacing:.2em;text-transform:uppercase}
  /* 25/10/2026: o ☰ igual ao da vitrine: linha entre os itens, ~50 px cada, ✕ pra fechar */
  .menu-cel>li{border-bottom:1px solid var(--wire)}.menu-cel>li:last-child{border-bottom:0}
  .menu-cel>li>a{padding:17px 20px}
  .burger span i{transition:transform .2s,opacity .2s}
  .burger[aria-expanded="true"] span i:nth-child(1){transform:translateY(6.6px) rotate(45deg)}
  .burger[aria-expanded="true"] span i:nth-child(2){opacity:0}
  .burger[aria-expanded="true"] span i:nth-child(3){transform:translateY(-6.6px) rotate(-45deg)}
  .menu-cel a.ativo{color:var(--fire)}
  /* acordeão do BEATS (04/10/2026): "Todos os beats" em destaque + gêneros com quantos à venda */
  .menu-cel{max-height:calc(100vh - 54px);max-height:calc(100dvh - 54px);overflow-y:auto;overscroll-behavior:contain}
  .mc-sub>a{position:relative}
  .mc-sub>a::after{content:'';position:absolute;right:1.2rem;top:50%;width:8px;height:8px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:translateY(-70%) rotate(45deg)}
  .mc-sub.abre>a::after{transform:translateY(-25%) rotate(-135deg)}
  .mc-gen{display:none;padding:2px 1rem 16px;border-bottom:1px solid var(--wire);background:rgba(20,17,13,.6)}
  .mc-sub.abre>.mc-gen{display:block}
  .menu-cel .mc-todos{display:flex;align-items:center;gap:10px;margin:6px 0 10px;padding:15px 16px;border:1px solid var(--clay);background:rgba(185,143,94,.1);color:var(--fire);font-size:.76rem}
  .mc-todos span{flex:1}
  .mc-todos i{font:400 .68rem var(--mono);letter-spacing:.02em;text-transform:none;font-style:normal;color:var(--bone)}
  .mc-todos::after{content:'›';font:500 1.5rem/1 var(--serif);color:var(--fire)}
  .mc-lista{display:grid;grid-template-columns:1fr 1fr;column-gap:24px}
  .menu-cel .mc-lista a{padding:9px 0;font:500 1.12rem/1.2 var(--serif);letter-spacing:0;text-transform:none;color:var(--read)}
  .menu-cel .mc-lista a[aria-current]{color:var(--cream);text-decoration:underline;text-decoration-color:var(--fire);text-decoration-thickness:1px;text-underline-offset:4px}
  .mc-lista a i{font:400 .68rem var(--mono);font-style:normal;color:var(--fosco,#948365);margin-left:7px}
  .topo .dir{gap:2px}
  .aj-bt,.topo .aj-bt{border:0;padding:0;width:44px;height:44px;margin:0;justify-content:center}.aj-bt span{display:none}.aj-bt svg{width:22px;height:22px}
  .aj-folha{left:0;right:0;width:auto;border-left:0;border-right:0}
`;
// pra páginas com outra paleta: as cores, letras e o básico do topo presos nele mesmo
const VARS = '--black:#14110d;--clay:#A87B4A;--amber:#c3a074;--bone:#E8E0CF;--cream:#f2ecdf;--fire:#b98f5e;--dim:#6f6757;--wire:#332c22;--read:#b89e72;--serif:\'Cormorant Garamond\',Georgia,serif;--sans:\'Helvetica Neue\',Helvetica,Arial,sans-serif;--mono:\'IBM Plex Mono\',ui-monospace,monospace';
export const TOPO_PAGINA_CSS = `@font-face{font-family:'Cormorant Garamond';font-weight:500;font-display:swap;src:url(/assets/fonts/cormorant-garamond-latin-500-normal.woff2) format('woff2')}
.topo,.menu-cel,.aj-folha,.aj-veu{${VARS};box-sizing:border-box;font-family:var(--sans);-webkit-font-smoothing:antialiased}
.topo *,.menu-cel *,.aj-folha *{box-sizing:border-box}
.topo a,.menu-cel a{color:var(--bone);text-decoration:none}.topo ul,.menu-cel{margin:0;padding:0}
.topo button{font:inherit;color:var(--bone);background:none;border:0;cursor:pointer}.topo img{display:block}
.topo ul a{color:var(--read)}.topo ul a.ativo,.topo ul a:hover{color:var(--fire)}
.menu-cel .mc-aj{color:var(--fire)}
${TOPO_CSS}${TOPO_CSS_899}@media(max-width:860px){
${TOPO_CSS_CEL}}`;
export const TOPO_JS = `<script>(function(){if(window.__topo)return;window.__topo=1;var $=function(s){return document.querySelector(s)};
try{var c=JSON.parse(localStorage.getItem('caramujo_carrinho_v1')||'null');if(c&&c.itens&&c.itens.length&&Date.now()-(c.em||0)<7*864e5){var n=c.itens.reduce(function(s,x){return s+(x.qty||1)},0),b=$('.js-n');if(b){b.textContent=n;b.hidden=false}}}catch(_){}
var mb=$('.js-menu'),mc=$('#menuCel');function menu(on){if(!mb||!mc)return;mc.classList.toggle('on',on);mb.setAttribute('aria-expanded',on?'true':'false')}
if(mb&&mc)mb.addEventListener('click',function(){menu(!mc.classList.contains('on'))});
var ms=$('.mc-sub>a');if(ms)ms.addEventListener('click',function(e){e.preventDefault();var li=ms.parentNode,on=!li.classList.contains('abre');li.classList.toggle('abre',on);ms.setAttribute('aria-expanded',on?'true':'false')});
var fo=null,veu=null,ab=null;function aj(on,de){fo=fo||$('#ajudaFolha');veu=veu||$('.aj-veu');if(!fo||!veu)return;fo.hidden=!on;veu.hidden=!on;[].forEach.call(document.querySelectorAll('.js-ajuda'),function(b){b.setAttribute('aria-expanded',on?'true':'false')});if(on){menu(false);ab=de||null;var x=fo.querySelector('.aj-x');if(x)x.focus()}else if(ab){ab.focus();ab=null}}
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('.js-ajuda,.js-aj-fecha');if(!t)return;e.preventDefault();if(t.classList.contains('js-ajuda')){var f=$('#ajudaFolha');aj(!!(f&&f.hidden),t)}else aj(false)});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&fo&&!fo.hidden)aj(false)});
document.addEventListener('submit',function(e){var f=e.target;if(!f||!f.classList||!f.classList.contains('js-aj-rec'))return;e.preventDefault();var i=f.querySelector('input'),b=f.querySelector('button'),m=f.parentNode.querySelector('.aj-msg'),em=String(i.value||'').trim().toLowerCase();function diz(t,erro){m.textContent=t;m.classList.toggle('erro',!!erro);m.hidden=false}
if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(em)){diz('Esse e-mail não parece certo. Confere e tenta de novo.',1);i.focus();return}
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
})();</script>`;

export function topo(de, genAtual = '', cont = null, { ativo = 'beats' } = {}) {
  // 25/10/2026 (de-para final, item 6): Beats, Serviços e Estúdio (o perfil). Sobre nós e Contato saíram;
  // o @rideblan33 do ☰ também (Estúdio vai pro mesmo lugar). No perfil e no Quem já gravou, Estúdio acende.
  const links = [['/#beats', 'Beats', true], ['/#services', 'Serviços'], ['/rideblan33', 'Estúdio', false, true]];
  const lis = links.map(([h, t, a, est]) => `<li><a href="${h}"${a ? ' class="ativo"' : est && ativo === 'estudio' ? ' class="ativo" aria-current="page"' : ''}${est ? deAttr(de) : ''}>${t}</a></li>`).join('');
  const semAtivo = (x) => (ativo === 'beats' ? x : x.replace(/ class="ativo"(?! aria-current)/g, ''));
  // celular (04/10/2026, opção A do Bruno): BEATS abre um acordeão com "Todos os beats" em
  // destaque e os gêneros em duas colunas, com quantos estão à venda
  const n = (x) => (x ? `<i>${x}</i>` : '');
  const acordeao = `<li class="mc-sub"><a href="/#beats" class="ativo" aria-expanded="false" aria-controls="mcGen">Beats</a><div class="mc-gen" id="mcGen"><a class="mc-todos" href="/#beats"${deAttr(de)}><span>Todos os beats</span>${cont && cont.total ? `<i>${cont.total} à venda</i>` : ''}</a><div class="mc-lista">${GENEROS.map(([sl, nm]) => `<a href="/beats/${sl}"${sl === genAtual ? ' aria-current="page"' : ''}>${nm}${n(cont && cont.por.get(sl))}</a>`).join('')}</div></div></li>`;
  const lisCel = lis.replace('<li><a href="/#beats" class="ativo">Beats</a></li>', acordeao);
  // no computador, o mouse em BEATS abre "Todos os beats" e os gêneros (04/10/2026)
  const lisTopo = lis.replace('<li><a href="/#beats" class="ativo">Beats</a></li>', `<li class="tem-sub"><a href="/#beats" class="ativo" aria-haspopup="true">Beats</a>${menuGeneros('/#beats', genAtual)}</li>`);
  return `<header class="topo">
<a class="logo" href="/"${deAttr(de)} aria-label="Caramujo Records, página inicial"><img src="/assets/brand/caramujo-h.webp" srcset="/assets/brand/caramujo-h-244.webp 244w, /assets/brand/caramujo-h-366.webp 366w, /assets/brand/caramujo-h.webp 504w" sizes="(max-width:899px) 122px, 148px" alt="Caramujo Records" width="148" height="27"></a>
<nav aria-label="Seções do site"><ul>${semAtivo(lisTopo)}</ul></nav>
<div class="dir">
<button class="ico-btn aj-bt js-ajuda" type="button" aria-haspopup="dialog" aria-controls="ajudaFolha" aria-expanded="false" aria-label="Ajuda">${ICO_AJUDA}<span>Ajuda</span></button>
<a class="anel" href="/rideblan33"${deAttr(de)} aria-label="Portfólio do @rideblan33"><img src="/assets/perfil/rideblan33-camisa.webp" alt="" width="128" height="128"></a>
<a class="ico-btn js-carrinho" href="/#carrinho"${deAttr(de)} aria-label="Abrir o carrinho">${CARRINHO}<b class="js-n" hidden>0</b></a>
<button class="ico-btn burger js-menu" type="button" aria-label="Abrir o menu" aria-expanded="false" aria-controls="menuCel"><span><i></i><i></i><i></i></span></button>
</div>
</header>
<ul class="menu-cel" id="menuCel">${semAtivo(lisCel)}<li><a href="#ajuda" class="mc-aj js-ajuda" aria-controls="ajudaFolha">Ajuda</a></li></ul>
${AJUDA_HTML}`;
}
