/* Duelo da Realidade — Estúdio de Voz & Lip Sync Avançado */
"use strict";
const $ = s => document.querySelector(s);

// ==========================================
// ESTADO GLOBAL
// ==========================================
const estado = {
  rodando: false, turno: 0, quem: null, legenda: '', abertura: 0,
  marcando: false, gravando: false,
  gravacao: null // { blob, marcas, roteiro, buffer, url }
};

const COR = { convicta: '#ff3b5c', verificadora: '#22e08a' };
const palco = $('#palco'), ctx = palco.getContext('2d');
const statusEl = $('#statusDebate');

// ==========================================
// AVATAR E ANIMAÇÃO DE BOCA
// ==========================================
function avatarFicticio(pele, cabelo, roupa) {
  const c = document.createElement('canvas'); c.width = c.height = 600;
  const g = c.getContext('2d');
  const oval = (x, y, rx, ry, cor) => { g.fillStyle = cor; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  
  g.fillStyle = '#1b2344'; g.fillRect(0, 0, 600, 600);
  oval(300, 640, 250, 180, roupa);
  oval(300, 255, 185, 205, cabelo);
  oval(300, 300, 155, 190, pele);
  oval(300, 150, 160, 75, cabelo);
  
  // Olhos
  [235, 365].forEach(x => { 
    oval(x, 270, 28, 17, '#fff'); 
    oval(x, 272, 11, 12, '#1a1020'); 
  });
  
  // Sobrancelhas
  g.strokeStyle = cabelo; g.lineWidth = 11; g.lineCap = 'round';
  [235, 365].forEach(x => { g.beginPath(); g.moveTo(x - 32, 235); g.lineTo(x + 32, 232); g.stroke(); });
  
  // Nariz
  g.strokeStyle = '#00000040'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(302, 290); g.lineTo(288, 342); g.lineTo(312, 345); g.stroke();
  
  // Boca base (será animada)
  g.strokeStyle = '#8d3b45'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(252, 400); g.lineTo(348, 400); g.stroke();
  
  return { img: c, boca: { x: 300, y: 402, w: 100 } };
}

const avatarPadrao = avatarFicticio('#d9a27d', '#2a1a14', '#7a2336');
const avatares = {
  convicta: { ...avatarPadrao, boca: { ...avatarPadrao.boca }, nome: 'Pessoa Convicta' },
  verificadora: { ...avatarPadrao, boca: { ...avatarPadrao.boca }, nome: 'Pessoa Verificadora' }
};

// Desenha o avatar com efeito de "fantoche" (queixo desce)
function desenharAvatar(av, x, y, tam, aberto, ativo, cor, espelhar) {
  const { img, boca } = av;
  const e = tam / 600;
  
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath(); ctx.roundRect(0, 0, tam, tam, 28); ctx.clip();
  
  if (espelhar) { ctx.translate(tam, 0); ctx.scale(-1, 1); }
  ctx.scale(e, e);
  ctx.drawImage(img, 0, 0, 600, 600);
  
  // Animação da boca aberta
  if (aberto > 0.04) {
    const d = aberto * boca.w * 0.32;
    const meia = boca.w / 2;
    
    // Interior escuro da boca
    ctx.fillStyle = '#22080b';
    ctx.beginPath(); ctx.ellipse(boca.x, boca.y + d / 2, meia, d / 2 + 2, 0, 0, Math.PI * 2); ctx.fill();
    
    // Recorte do queixo/lábio inferior para simular descida
    ctx.save();
    ctx.translate(0, d);
    ctx.beginPath();
    ctx.moveTo(boca.x - meia, boca.y);
    ctx.quadraticCurveTo(boca.x, boca.y + d * 0.15, boca.x + meia, boca.y);
    ctx.bezierCurveTo(boca.x + meia * 1.1, boca.y + boca.w, boca.x - meia * 1.1, boca.y + boca.w, boca.x - meia, boca.y);
    ctx.clip();
    ctx.drawImage(img, 0, 0, 600, 600);
    ctx.restore();
  }
  
  ctx.restore();
  
  // Borda ativa
  ctx.lineWidth = ativo ? 10 : 2;
  ctx.strokeStyle = ativo ? cor : '#2b3558';
  ctx.beginPath(); ctx.roundRect(x, y, tam, tam, 28); ctx.stroke();
}

// Loop de renderização principal
let video = null; // Para integração com IA externa
function quadro(t) {
  ctx.fillStyle = '#0b1024'; ctx.fillRect(0, 0, 1280, 720);
  
  const piscar = estado.rodando ? Math.sin(t / 400) * 3 : 0;
  
  for (const [chave, x] of [['convicta', 100], ['verificadora', 760]]) {
    const ativo = estado.quem === chave;
    
    // Se tiver vídeo de IA carregado, usa ele no lugar do canvas
    let av = avatares.convicta;
    if (video && ativo && !video.el.paused) {
      recortarVideo(video.el, video.quadro);
      av = { img: video.quadro, boca: avatares.convicta.boca };
    }
    
    desenharAvatar(
      av, x, 50 + (ativo ? piscar : 0), 420, 
      ativo && !video ? estado.abertura : 0, 
      ativo, COR[chave], chave === 'verificadora'
    );
    
    ctx.fillStyle = COR[chave]; ctx.font = 'bold 26px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(avatares[chave].nome, x + 210, 510);
  }
  
  // Selo de aviso
  ctx.fillStyle = '#98a2c9'; ctx.font = '18px system-ui'; ctx.textAlign = 'right';
  ctx.fillText('ENCENAÇÃO · ANIMAÇÃO SINTÉTICA', 1260, 28);
  
  // Legendas
  if (estado.legenda) {
    ctx.fillStyle = '#000000b0'; ctx.fillRect(40, 535, 1200, 165);
    ctx.textAlign = 'center';
    
    if (estado.quem === 'convicta') {
      ctx.fillStyle = '#ffd23a'; ctx.font = 'bold 18px system-ui'; 
      ctx.fillText('PERSONAGEM — FALA NÃO VERIFICADA', 640, 560);
    }
    
    ctx.fillStyle = '#eef1ff'; ctx.font = '28px system-ui';
    const linhas = quebrarLinhas(estado.legenda, 1140);
    
    if (estado.gravando) {
      ctx.font = '22px system-ui';
      linhas.slice(0, 5).forEach((l, i) => ctx.fillText(l, 640, 588 + i * 26));
    } else {
      const paginas = Math.ceil(linhas.length / 3);
      const pag = Math.min(paginas - 1, Math.floor((t - estado.inicioFala) / 5500));
      linhas.slice(pag * 3, pag * 3 + 3).forEach((l, i) => ctx.fillText(l, 640, 598 + i * 38));
    }
  }
  
  requestAnimationFrame(quadro);
}

function quebrarLinhas(texto, largura) {
  const linhas = [''];
  for (const p of texto.split(/\s+/)) {
    const i = linhas.length - 1, tentativa = (linhas[i] + ' ' + p).trim();
    if (ctx.measureText(tentativa).width <= largura || !linhas[i]) linhas[i] = tentativa;
    else linhas.push(p);
  }
  return linhas;
}

// ==========================================
// INTEGRAÇÃO COM VÍDEO DE IA EXTERNO
// ==========================================
function recortarVideo(el, destino) {
  const lado = Math.min(el.videoWidth, el.videoHeight);
  destino.getContext('2d').drawImage(
    el, (el.videoWidth - lado) / 2, (el.videoHeight - lado) / 2, lado, lado, 
    0, 0, 600, 600
  );
}

async function usarVideo(blob) {
  const el = document.createElement('video');
  el.playsInline = true; el.preload = 'auto'; el.src = URL.createObjectURL(blob);
  await new Promise((ok, erro) => { 
    el.onloadeddata = ok; 
    el.onerror = () => erro(new Error('Não consegui abrir esse vídeo. Use MP4 ou WebM.')); 
  });
  
  const tela = () => { const c = document.createElement('canvas'); c.width = c.height = 600; return c; };
  const parado = tela(); recortarVideo(el, parado);
  
  if (video) { video.el.pause(); URL.revokeObjectURL(video.el.src); }
  video = { el, quadro: tela(), parado };
}

function tocarVideo({ marcas }, falas) {
  return new Promise((resolve, reject) => {
    const el = video.el;
    let id, atual = -1;
    
    const acompanhar = () => {
      let i = 0;
      while (i + 1 < marcas.length && el.currentTime >= marcas[i + 1]) i++;
      if (i !== atual) {
        atual = i; mostrarFala(falas[i]);
        statusEl.textContent = `${avatares[falas[i].quem].nome} está falando…`;
      }
      id = requestAnimationFrame(acompanhar);
    };
    
    const terminar = () => { cancelAnimationFrame(id); el.onended = null; resolve(); };
    el.onended = terminar;
    pararFalaAtual = () => { el.pause(); terminar(); };
    
    el.currentTime = 0;
    el.play().then(acompanhar, reject);
  });
}

// ==========================================
// ÁUDIO E LIP SYNC BASEADO EM FREQUÊNCIA
// ==========================================
let audioCtx;
function contextoAudio() {
  audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

let pararFalaAtual = () => {};

// Converte buffer de áudio para WAV mono 24kHz (padrão para IAs de lip sync)
async function paraWav(buffer) {
  const taxa = 24000;
  const off = new OfflineAudioContext(1, Math.ceil(buffer.duration * taxa), taxa);
  const src = off.createBufferSource(); src.buffer = buffer; src.connect(off.destination); src.start();
  const x = (await off.startRendering()).getChannelData(0);
  
  const v = new DataView(new ArrayBuffer(44 + x.length * 2));
  const txt = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  
  txt(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); txt(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true); v.setUint32(28, taxa * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  txt(36, 'data'); v.setUint32(40, x.length * 2, true);
  x.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  
  return new Blob([v], { type: 'audio/wav' });
}

// Toca a gravação do usuário e anima a boca baseada no volume/frequência
function tocarGravacao({ buffer, marcas }, falas) {
  return new Promise(resolve => {
    const ac = contextoAudio();
    const src = ac.createBufferSource(), an = ac.createAnalyser();
    an.fftSize = 512; src.buffer = buffer;
    src.connect(an); an.connect(ac.destination);
    
    const dados = new Uint8Array(an.fftSize);
    let id, atual = -1, inicio;
    
    const medir = () => {
      const t = ac.currentTime - inicio;
      let i = 0;
      while (i + 1 < marcas.length && t >= marcas[i + 1]) i++;
      
      if (i !== atual) {
        atual = i; mostrarFala(falas[i]);
        statusEl.textContent = `${avatares[falas[i].quem].nome} está falando…`;
      }
      
      // Algoritmo de Lip Sync: analisa a forma de onda para abrir a boca
      an.getByteTimeDomainData(dados);
      let soma = 0;
      for (const v of dados) soma += ((v - 128) / 128) ** 2;
      const alvo = Math.min(1, Math.sqrt(soma / dados.length) * 6);
      
      // Suavização para evitar tremedeira
      estado.abertura += (alvo - estado.abertura) * 0.5;
      id = requestAnimationFrame(medir);
    };
    
    src.onended = () => { cancelAnimationFrame(id); estado.abertura = 0; resolve(); };
    pararFalaAtual = () => src.stop();
    src.start(); inicio = ac.currentTime; medir();
  });
}

function mostrarFala(fala) {
  estado.quem = fala.quem; estado.legenda = fala.texto; estado.inicioFala = performance.now();
}

function mostrarSemVoz(texto) {
  return new Promise(resolve => {
    const t = setTimeout(resolve, 60 * texto.length + 900);
    pararFalaAtual = () => { clearTimeout(t); resolve(); };
  });
}

// ==========================================
// ROTEIRO E GRAVAÇÃO INTELIGENTE
// ==========================================
function lerRoteiro() {
  const falas = [];
  let quem = null, partes = [];
  const fechar = () => {
    const texto = partes.join(' ').trim();
    partes = [];
    if (quem && texto) falas.push({ quem, texto });
  };
  
  for (const linha of $('#inpRoteiro').value.split('\n')) {
    const m = linha.trim().match(/^(?:pessoa\s+)?(convicta|verificadora)\s*(?::\s*(.*))?$/i);
    if (m) { fechar(); quem = m[1].toLowerCase(); if (m[2]) partes.push(m[2]); }
    else if (linha.trim()) partes.push(linha.trim());
  }
  fechar();
  return falas;
}

// Detecta pausas no áudio para separar falas automaticamente
function marcasPorPausas(buffer, maximo) {
  const x = buffer.getChannelData(0), passo = Math.round(buffer.sampleRate * 0.05), volumes = [];
  for (let i = 0; i < x.length; i += passo) {
    let soma = 0;
    const fim = Math.min(x.length, i + passo);
    for (let j = i; j < fim; j++) soma += x[j] * x[j];
    volumes.push(Math.sqrt(soma / (fim - i)));
  }
  
  const alto = [...volumes].sort((a, b) => a - b)[Math.floor(volumes.length * 0.95)] || 0;
  const limiar = Math.max(0.008, alto * 0.12);
  const pausas = [];
  let silencio = 0, falou = false;
  
  volumes.forEach((v, i) => {
    if (v < limiar) { silencio++; return; }
    if (falou && silencio >= 12) pausas.push({ inicio: Math.max(0, i * 0.05 - 0.1), duracao: silencio });
    falou = true; silencio = 0;
  });
  
  const escolhidas = pausas.sort((a, b) => b.duracao - a.duracao).slice(0, maximo - 1);
  return [0, ...escolhidas.map(p => p.inicio).sort((a, b) => a - b)];
}

async function gravar() {
  if (estado.gravando) return;
  const falas = lerRoteiro();
  if (!falas.length) { statusEl.textContent = 'Roteiro vazio.'; return; }
  
  pararDuelo('Preparando o microfone…');
  estado.gravando = true; 
  $('#btnGravar').disabled = true; $('#btnPlay').disabled = true;
  
  const liberar = () => {
    estado.gravando = false;
    estado.quem = null; estado.legenda = '';
    $('#btnGravar').disabled = false; $('#btnGravar').classList.remove('gravando');
    $('#btnPlay').disabled = false; $('#btnStop').disabled = true; $('#inpRoteiro').disabled = false;
    atualizarPainel();
  };
  
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) 
      throw new Error('Gravação indisponível. Use HTTPS ou localhost.');
    
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream), pedacos = [], marcas = [0];
    let inicio;
    
    const guiar = () => {
      const i = marcas.length - 1;
      mostrarFala(falas[i]);
      $('#btnGravar').textContent = i + 1 < falas.length 
        ? `Próxima fala ▶ (${i + 1}/${falas.length})` 
        : '■ Terminar gravação';
      statusEl.textContent = `🔴 Leia como ${avatares[falas[i].quem].nome}.`;
    };
    
    rec.ondataavailable = e => pedacos.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      let msg = '✅ Gravação pronta. Aperte “Iniciar duelo”.';
      
      try {
        const dados = { 
          blob: new Blob(pedacos, { type: rec.mimeType }), 
          marcas, roteiro: JSON.stringify(falas) 
        };
        
        const buffer = await contextoAudio().decodeAudioData(await dados.blob.arrayBuffer());
        const automatico = dados.marcas.length < 2;
        const marcasFinais = automatico ? marcasPorPausas(buffer, falas.length) : dados.marcas;
        
        if (estado.gravacao) URL.revokeObjectURL(estado.gravacao.url);
        estado.gravacao = { ...dados, marcas: marcasFinais, automatico, buffer, url: URL.createObjectURL(dados.blob) };
        
        // Remove vídeo antigo se houver
        if (video) { video.el.pause(); URL.revokeObjectURL(video.el.src); video = null; $('#inpVideo').value = ''; }
        
      } catch (e) {
        console.error(e); msg = 'Não consegui ler o áudio gravado. Tente de novo.';
      }
      liberar(); statusEl.textContent = msg;
    };
    
    rec.onstart = () => {
      inicio = performance.now();
      $('#btnGravar').disabled = false; $('#btnGravar').classList.add('gravando');
      $('#btnStop').disabled = false; $('#inpRoteiro').disabled = true;
      guiar();
    };
    
    // Clique no botão durante gravação avança para próxima fala
    $('#btnGravar').onclick = () => {
      if (marcas.length >= falas.length) rec.stop();
      else { marcas.push((performance.now() - inicio) / 1000); guiar(); }
    };
    
    rec.start();
  } catch (e) {
    liberar();
    statusEl.textContent = e.name === 'NotAllowedError'
      ? '🚫 Microfone negado. Permita no cadeado do navegador.'
      : e.message;
  }
}

// ==========================================
// REPRODUÇÃO DO DUELO
// ==========================================
const espera = ms => new Promise(r => setTimeout(r, ms));

async function iniciarDuelo() {
  const meu = ++estado.turno;
  const vivo = () => meu === estado.turno;
  
  estado.rodando = true;
  $('#btnPlay').disabled = true; $('#btnStop').disabled = false;
  contextoAudio();
  
  do {
    const roteiro = lerRoteiro();
    if (!roteiro.length) return pararDuelo('Roteiro vazio.');
    
    const g = estado.gravacao && estado.gravacao.roteiro === JSON.stringify(roteiro) ? estado.gravacao : null;
    
    if (g) {
      try { 
        await (video ? tocarVideo(g, roteiro) : tocarGravacao(g, roteiro)); 
      } catch (e) { 
        console.error(e); return pararDuelo('Erro na reprodução. Tente novamente.'); 
      }
      if (!vivo()) return;
      await espera(500);
      if (!vivo()) return;
    }
    
    // Falas sem gravação
    for (const fala of roteiro.slice(g ? g.marcas.length : 0)) {
      mostrarFala(fala);
      statusEl.textContent = 'Sem gravação: só legenda.';
      await mostrarSemVoz(fala.texto);
      if (!vivo()) return;
    }
  } while ($('#chkLoop').checked);
  
  pararDuelo('Duelo encerrado.');
}

function pararDuelo(msg = 'Parado.') {
  estado.turno++; estado.rodando = false; estado.quem = null; estado.legenda = '';
  pararFalaAtual(); pararFalaAtual = () => {};
  estado.abertura = 0;
  $('#btnPlay').disabled = false; $('#btnStop').disabled = true;
  statusEl.textContent = msg;
}

// ==========================================
// INTERFACE E UPLOADS
// ==========================================
function atualizarPainel() {
  const falas = lerRoteiro(), g = estado.gravacao;
  const valida = g && g.roteiro === JSON.stringify(falas);
  
  $('#btnGravar').textContent = valida ? '🎤 Regravar diálogo' : '🎤 Gravar diálogo';
  $('#contagem').textContent = valida
    ? `${g.marcas.length} de ${falas.length} falas gravadas${g.automatico ? ' (separadas por pausas)' : ''}`
    : estado.gravacao ? 'O roteiro mudou: grave de novo.' : 'Nenhuma gravação ainda.';
  $('#baixar').hidden = !valida;
}

$('#chkConsent').addEventListener('change', e => {
  $('#inpImagem').disabled = $('#inpVideo').disabled = !e.target.checked;
  if (!e.target.checked) { 
    Object.assign(avatares.convicta, { img: avatarPadrao.img, boca: { ...avatarPadrao.boca } }); 
    if (video) { video.el.pause(); URL.revokeObjectURL(video.el.src); video = null; $('#inpVideo').value = ''; }
  }
});

$('#inpImagem').addEventListener('change', async e => {
  const arq = e.target.files[0];
  if (!arq) return;
  try {
    if (arq.size > 15e6) throw new Error('Imagem grande demais (máx. 15 MB).');
    const bmp = await createImageBitmap(arq);
    const c = document.createElement('canvas'); c.width = c.height = 600;
    const lado = Math.min(bmp.width, bmp.height);
    c.getContext('2d').drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, 600, 600);
    Object.assign(avatares.convicta, { img: c, boca: { x: 300, y: 400, w: Number($('#rngBoca').value) } });
    estado.marcando = true; palco.classList.add('marcando');
    statusEl.textContent = 'Toque na boca da imagem (lado esquerdo do palco).';
  } catch (err) { statusEl.textContent = err.message || 'Erro na imagem.'; }
});

palco.addEventListener('pointerdown', e => {
  if (!estado.marcando) return;
  const r = palco.getBoundingClientRect();
  const x = (e.clientX - r.left) * 1280 / r.width, y = (e.clientY - r.top) * 720 / r.height;
  if (x < 100 || x > 520 || y < 50 || y > 470) return;
  Object.assign(avatares.convicta.boca, { x: (x - 100) * 600 / 420, y: (y - 50) * 600 / 420 });
  estado.marcando = false; palco.classList.remove('marcando');
  statusEl.textContent = 'Boca marcada. Ajuste a largura se quiser.';
  previaBoca();
});

let timerPrevia;
function previaBoca() {
  if (estado.rodando) return;
  estado.quem = 'convicta'; estado.abertura = 0.8;
  clearTimeout(timerPrevia);
  timerPrevia = setTimeout(() => { if (!estado.rodando) { estado.quem = null; estado.abertura = 0; } }, 700);
}

$('#rngBoca').addEventListener('input', e => { avatares.convicta.boca.w = Number(e.target.value); previaBoca(); });
$('#btnAvatarPadrao').addEventListener('click', () => {
  Object.assign(avatares.convicta, { img: avatarPadrao.img, boca: { ...avatarPadrao.boca } });
  estado.marcando = false; palco.classList.remove('marcando');
  $('#inpImagem').value = ''; $('#rngBoca').value = 100;
});

$('#inpVideo').addEventListener('change', async e => {
  const arq = e.target.files[0];
  if (!arq) return;
  const falas = lerRoteiro();
  const g = estado.gravacao && estado.gravacao.roteiro === JSON.stringify(falas) ? estado.gravacao : null;
  
  if (!g) { e.target.value = ''; statusEl.textContent = 'Grave o diálogo antes de enviar o vídeo.'; return; }
  
  pararDuelo('Abrindo o vídeo…');
  try {
    await usarVideo(arq);
    const difere = Math.abs(video.el.duration - g.buffer.duration) > 2;
    statusEl.textContent = difere 
      ? '⚠️ Duração do vídeo não bate com a gravação. Gere o vídeo com o áudio baixado aqui.' 
      : '✅ Vídeo pronto. Aperte “Iniciar duelo”.';
  } catch (err) { statusEl.textContent = err.message; }
});

$('#btnPlay').addEventListener('click', iniciarDuelo);
$('#btnStop').addEventListener('click', () => pararDuelo());
$('#btnGravar').addEventListener('click', gravar);
$('#inpRoteiro').addEventListener('change', atualizarPainel);
$('#baixar').addEventListener('click', async e => {
  e.preventDefault();
  const falas = lerRoteiro();
  const g = estado.gravacao && estado.gravacao.roteiro === JSON.stringify(falas) ? estado.gravacao : null;
  if (!g) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await paraWav(g.buffer)); a.download = 'duelo.wav'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
});

atualizarPainel();
requestAnimationFrame(quadro);
