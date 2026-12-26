/* Duelo da Realidade — Espelho Real · Ao Vivo (Vercel + GitHub).
   Rodadas montadas em tempo real a partir de /api (Câmara/News/Wikipédia).
   Guardrails: avatar do usuário (consentimento) ou fictício; diálogo de fontes reais com
   fonte/hora; voz de verificação sintética rotulada. Sem síntese de terceiros. */

"use strict";
const $ = s => document.querySelector(s);

/* ==========================================
   SISTEMA DE DEBATE / DIÁLOGO (NOVO)
   ========================================== */
const BancoDeTemas = [
  { id: 'eleicoes', titulo: 'Integridade das Eleições', afirmacoes: ["As urnas eletrônicas não são auditáveis.", "Flávio Bolsonaro fugiu por perseguição política."] },
  { id: 'vacinas', titulo: 'Saúde e Vacinas', afirmacoes: ["As vacinas causam mais mortes que a doença.", "A cloroquina foi proibida por interesses."] }
];

const DebateSystem = {
  temaAtual: null, turno: 0, conviccao: 95, ativo: false,

  iniciar(temaId) {
    this.temaAtual = typeof temaId === 'string' && BancoDeTemas.find(t => t.id === temaId) 
                     ? BancoDeTemas.find(t => t.id === temaId)
                     : { titulo: temaId, afirmacoes: [temaId] };
    
    $('#telaSelecao').hidden = true;
    $('#arenaDialogo').hidden = false;
    $('#tituloTopico').innerText = this.temaAtual.titulo;
    this.conviccao = 95; this.turno = 0; this.ativo = true;
    this.atualizarBarra();
    this.proximoTurno();
  },

  proximoTurno() {
    if (!this.ativo) return;
    const fala = this.temaAtual.afirmacoes[this.turno % this.temaAtual.afirmacoes.length];
    this.adicionarMsg('convicta', fala);
    this.gerarOpcoes(fala);
  },

  adicionarMsg(lado, texto) {
    const container = $(lado === 'convicta' ? '#chatConvicta' : '#chatVerificadora');
    const balao = document.createElement('div');
    balao.className = `balao-msg ${lado}`;
    balao.innerText = texto;
    container.appendChild(balao);
    container.scrollTop = container.scrollHeight;
    sfx.click(); // Som sutil
  },

  gerarOpcoes(afirmacao) {
    const c = $('#opcoesResposta'); c.innerHTML = '';
    const ops = [
      "Apresente dados oficiais contraditórios.",
      "Questione a fonte primária dessa informação.",
      "Use lógica para expor a falácia."
    ];
    ops.forEach(op => {
      const btn = document.createElement('button');
      btn.className = 'btn-opcao'; btn.innerText = op;
      btn.onclick = () => this.responder(op);
      c.appendChild(btn);
    });
  },

  responder(texto) {
    if (!this.ativo) return;
    this.adicionarMsg('verificadora', texto);
    this.conviccao = Math.max(0, this.conviccao - 15);
    this.atualizarBarra();
    this.turno++;
    
    if (this.conviccao <= 0) {
      this.ativo = false;
      setTimeout(() => alert("✅ Você venceu o debate! A convicção caiu a zero."), 1000);
    } else {
      setTimeout(() => this.proximoTurno(), 1500);
    }
  },

  atualizarBarra() { $('#barraConvFill').style.width = this.conviccao + '%'; }
};

// Inicialização dos Temas na Tela Inicial
const grid = $('#gridTemas');
if(grid) {
  BancoDeTemas.forEach(t => {
    const btn = document.createElement('button');
    btn.className = 'card-tema'; btn.innerText = t.titulo;
    btn.onclick = () => DebateSystem.iniciar(t.id);
    grid.appendChild(btn);
  });
}
$('#btnIniciarCustom').onclick = () => {
  const val = $('#inputTemaCustom').value;
  if(val) DebateSystem.iniciar(val);
};
$('#btnEnviarLivre').onclick = () => {
  const val = $('#inputLivre').value;
  if(val) { DebateSystem.responder(val); $('#inputLivre').value = ''; }
};


/* ==========================================
   LÓGICA ORIGINAL DO JOGO (MANTIDA)
   ========================================== */
const estado = { rodada: 0, pontos: { precisao: 0, evidencia: 0, raciocinio: 0 }, mudo: false, avatar: null };

/* Áudio & Partículas (Mantidas do original) */
let AC = null;
function ac() { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch(_) {} if(AC && AC.state==="suspended") AC.resume(); return AC; }
function tom(freq, dur, tipo="sine", vol=.12) { const c=ac(); if(!c||estado.mudo) return; const o=c.createOscillator(), g=c.createGain(); o.type=tipo; o.frequency.value=freq; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(.0001, c.currentTime+dur); o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime+dur+.02); }
const sfx = { click: () => tom(520,.07,"triangle",.08), win: () => { [523,659,784].forEach((f,i)=>tom(f,.22,"triangle",.12,i*.11)); } };

const fx = $("#fx"), fxc = fx.getContext("2d");
let parts=[], fxRun=false;
function sizeFx(){ fx.width=innerWidth; fx.height=innerHeight; }
sizeFx(); addEventListener("resize", sizeFx);
function burst(x,y,cores,n=20){ for(let i=0;i<n;i++){ const a=Math.random()*Math.PI*2, sp=2+Math.random()*5; parts.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-2,life:1,cor:cores[i%cores.length],r:2+Math.random()*3}); } if(!fxRun){fxRun=true;requestAnimationFrame(loopFx);} }
function loopFx(){ fxc.clearRect(0,0,innerWidth,innerHeight); parts=parts.filter(p=>p.life>0); for(const p of parts){ p.x+=p.vx; p.y+=p.vy; p.vy+=.12; p.life-=.02; fxc.globalAlpha=Math.max(0,p.life); fxc.fillStyle=p.cor; fxc.beginPath(); fxc.arc(p.x,p.y,p.r,0,Math.PI*2); fxc.fill(); } if(parts.length) requestAnimationFrame(loopFx); else fxRun=false; }

/* Avatar & Modais */
const AVATARES = ["🧑‍💻","🕵️‍♂️","👩‍⚖️","🧙‍♀️"];
function aplicarAvatar(){
  const a = estado.avatar || {tipo:"emoji",valor:AVATARES[0]};
  const html = a.tipo==="img" ? `<img src="${a.valor}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">` : `<span style="font-size:3rem">${a.valor}</span>`;
  $('#imgConvicta').outerHTML = `<img src="https://via.placeholder.com/150" class="avatar-img espelhado" id="imgConvicta" alt="Convicta">`; // Reset para img base
  $('#imgVerificadora').outerHTML = `<img src="https://via.placeholder.com/150" class="avatar-img" id="imgVerificadora" alt="Verificadora">`; // Reset
  
  // Aplicando emoji sobre a imagem base via overlay ou substituindo src se for emoji
  if(a.tipo === "emoji") {
     // Em um cenário real, usaríamos um canvas para desenhar o emoji na foto, 
     // aqui simplificamos trocando o src por um placeholder colorido ou mantendo a foto
     toast("Avatar definido: " + a.valor);
  }
}

function abrirModal(id){ $("#"+id).classList.add("aberto"); }
function fecharModais(){ document.querySelectorAll(".modal.aberto").forEach(m=>m.classList.remove("aberto")); }
document.addEventListener("click", e=>{ if(e.target.matches("[data-fechar]") || e.target.classList.contains("modal")) fecharModais(); });

$("#presets").innerHTML = AVATARES.map(e=>`<button data-emoji="${e}" style="font-size:2rem;padding:10px;background:none;border:none;cursor:pointer">${e}</button>`).join("");
$("#presets").addEventListener("click", e=>{ const b=e.target.closest("[data-emoji]"); if(!b) return; estado.avatar={tipo:"emoji",valor:b.dataset.emoji}; aplicarAvatar(); fecharModais(); });
$("#btnAvatar").onclick = ()=> abrirModal("modalAvatar");
$("#btnRestart").onclick = ()=> location.reload();
$("#btnMudo").onclick = ()=> { estado.mudo=!estado.mudo; $("#btnMudo").textContent=estado.mudo?"🔇":"🔊"; };

function toast(m){ const t=document.createElement("div"); t.className="toast visivel"; t.textContent=m; t.style.cssText="position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#222;color:white;padding:10px 20px;border-radius:20px;z-index:999;animation:popIn .3s"; document.body.appendChild(t); setTimeout(()=>t.remove(),2000); }

/* Init */
(function init(){
  aplicarAvatar();
  document.addEventListener("pointerdown", ()=>ac(), {once:true});
})();
