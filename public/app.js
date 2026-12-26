/* Duelo da Realidade — Espelho Real · Ao Vivo (Vercel + GitHub).
   Rodadas montadas em tempo real a partir de /api (Câmara/News/Wikipédia).
   Guardrails: avatar do usuário (consentimento) ou fictício; diálogo de fontes reais com
   fonte/hora; voz de verificação sintética rotulada. Sem síntese de terceiros. */

"use strict";
const $ = s => document.querySelector(s);

/* ==========================================
   CONFIGURAÇÃO E UPLOAD DE AVATAR
   ========================================== */
let avatarAtual = null; // Pode ser string (emoji) ou base64 (imagem)

// Presets rápidos
const PRESETS = ["🧑‍💻", "🕵️‍♂️", "👩‍⚖️", "🧙‍♀️", "🤖", "👽"];
const presetsContainer = $('#presetsRapidos');
PRESETS.forEach(p => {
  const btn = document.createElement('button');
  btn.className = 'preset-btn'; btn.innerText = p;
  btn.onclick = () => definirAvatar(p);
  presetsContainer.appendChild(btn);
});

// Lógica de Upload de Imagem
$('#inputAvatarFile').addEventListener('change', function(e) {
  const file = e.target.files[0];
  if (!file) return;
  
  // Validação simples de tamanho (2MB)
  if (file.size > 2 * 1024 * 1024) {
    toast("Imagem muito grande! Máx 2MB.");
    return;
  }

  const reader = new FileReader();
  reader.onload = function(event) {
    definirAvatar(event.target.result);
  };
  reader.readAsDataURL(file);
});

function definirAvatar(valor) {
  avatarAtual = valor;
  $('#previewAvatar').src = typeof valor === 'string' && valor.startsWith('data:') ? valor : `https://via.placeholder.com/150/161d38/eef1ff?text=${encodeURIComponent(valor)}`;
  
  // Habilitar botão de iniciar se tiver tema e avatar
  verificarProntoParaJogar();
  sfx.click();
}

/* ==========================================
   SISTEMA DE TEMAS E INÍCIO
   ========================================== */
const BancoDeTemas = [
  { id: 'eleicoes', titulo: 'Integridade das Eleições', afirmacoes: ["As urnas eletrônicas não são auditáveis.", "Flávio Bolsonaro fugiu por perseguição política."] },
  { id: 'vacinas', titulo: 'Saúde e Vacinas', afirmacoes: ["As vacinas causam mais mortes que a doença.", "A cloroquina foi proibida por interesses."] },
  { id: 'economia', titulo: 'Economia e Inflação', afirmacoes: ["O preço dos alimentos subiu 50% por culpa do governo atual.", "O desemprego nunca esteve tão baixo na história."] }
];

let temaSelecionado = null;

// Renderizar temas
const grid = $('#gridTemas');
BancoDeTemas.forEach(t => {
  const btn = document.createElement('button');
  btn.className = 'card-tema'; btn.innerText = t.titulo;
  btn.onclick = () => {
    document.querySelectorAll('.card-tema').forEach(b => b.classList.remove('selecionado'));
    btn.classList.add('selecionado');
    temaSelecionado = t;
    verificarProntoParaJogar();
    sfx.click();
  };
  grid.appendChild(btn);
});

// Input customizado
$('#inputTemaCustom').addEventListener('input', (e) => {
  document.querySelectorAll('.card-tema').forEach(b => b.classList.remove('selecionado'));
  if(e.target.value.trim()) {
    temaSelecionado = { titulo: e.target.value.trim(), afirmacoes: [e.target.value.trim()] };
    verificarProntoParaJogar();
  } else {
    temaSelecionado = null;
    verificarProntoParaJogar();
  }
});

function verificarProntoParaJogar() {
  const btn = $('#btnComecarJogo');
  if (temaSelecionado && avatarAtual) {
    btn.classList.add('ativo');
    btn.disabled = false;
  } else {
    btn.classList.remove('ativo');
    btn.disabled = true;
  }
}

// Iniciar Jogo
$('#btnComecarJogo').onclick = () => DebateSystem.iniciar(temaSelecionado);

/* ==========================================
   SISTEMA DE DEBATE / DIÁLOGO
   ========================================== */
const DebateSystem = {
  temaAtual: null, turno: 0, conviccao: 95, ativo: false,

  iniciar(tema) {
    this.temaAtual = tema;
    $('#telaSelecao').hidden = true;
    $('#arenaDialogo').hidden = false;
    $('.rodada-box .rotulo').innerText = "DEBATE EM ANDAMENTO";
    $('#tituloTopico').innerText = this.temaAtual.titulo;
    
    // Aplicar avatar nos dois lados
    const src = avatarAtual;
    const isImg = typeof src === 'string' && src.startsWith('data:');
    const htmlContent = isImg 
      ? `<img src="${src}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">` 
      : `<span style="font-size:3.5rem;line-height:100px;display:block">${src}</span>`;
      
    $('#imgConvicta').innerHTML = htmlContent;
    $('#imgVerificadora').innerHTML = htmlContent;

    this.conviccao = 95; this.turno = 0; this.ativo = true;
    this.atualizarBarra();
    this.proximoTurno();
    sfx.win(); // Som de início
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
    sfx.click();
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
      setTimeout(() => {
        alert("✅ Você venceu o debate! A convicção caiu a zero.");
        location.reload(); // Reinicia para novo duelo
      }, 1000);
    } else {
      setTimeout(() => this.proximoTurno(), 1500);
    }
  },

  atualizarBarra() { $('#barraConvFill').style.width = this.conviccao + '%'; }
};

$('#btnEnviarLivre').onclick = () => {
  const val = $('#inputLivre').value;
  if(val && DebateSystem.ativo) { DebateSystem.responder(val); $('#inputLivre').value = ''; }
};


/* ==========================================
   UTILITÁRIOS (Áudio, Partículas, Toast)
   ========================================== */
const estado = { mudo: false };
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

function toast(m){ const t=document.createElement("div"); t.className="toast visivel"; t.textContent=m; document.body.appendChild(t); setTimeout(()=>t.remove(),2000); }

$("#btnRestart").onclick = ()=> location.reload();
$("#btnMudo").onclick = ()=> { estado.mudo=!estado.mudo; $("#btnMudo").textContent=estado.mudo?"🔇":"🔊"; };

document.addEventListener("pointerdown", ()=>ac(), {once:true});
