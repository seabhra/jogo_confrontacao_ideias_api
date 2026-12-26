/* Duelo da Realidade — Diálogo com Voz do Usuário Segmentada */
"use strict";
const $ = s => document.querySelector(s);

// ==========================================
// ESTADO E CONFIGURAÇÕES
// ==========================================
const estado = {
  rodando: false, turno: 0, quem: null, legenda: '', abertura: 0,
  marcando: false, gravando: false,
  audioOriginal: null, // AudioBuffer completo da gravação do usuário
  segmentos: [],       // [{ inicio, duracao, texto, quem }]
  fonteAtual: null     // SourceNode atual sendo tocado
};

const COR = { convicta: '#ff3b5c', verificadora: '#22e08a' };
const palco = $('#palco'), ctx = palco.getContext('2d');
const statusEl = $('#statusDebate');

// Avatar fictício base
function avatarFicticio(pele, cabelo, roupa) {
  const c = document.createElement('canvas'); c.width = c.height = 600;
  const g = c.getContext('2d');
  const oval = (x, y, rx, ry, cor) => { g.fillStyle = cor; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  g.fillStyle = '#1b2344'; g.fillRect(0, 0, 600, 600);
  oval(300, 640, 250, 180, roupa);
  oval(300, 255, 185, 205, cabelo);
  oval(300, 300, 155, 190, pele);
  oval(300, 150, 160, 75, cabelo);
  [235, 365].forEach(x => { oval(x, 270, 28, 17, '#fff'); oval(x, 272, 11, 12, '#1a1020'); });
  g.strokeStyle = cabelo; g.lineWidth = 11; g.lineCap = 'round';
  [235, 365].forEach(x => { g.beginPath(); g.moveTo(x - 32, 235); g.lineTo(x + 32, 232); g.stroke(); });
  g.strokeStyle = '#00000040'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(302, 290); g.lineTo(288, 342); g.lineTo(312, 345); g.stroke();
  g.strokeStyle = '#8d3b45'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(252, 400); g.lineTo(348, 400); g.stroke();
  return { img: c, boca: { x: 300, y: 402, w: 100 } };
}

const avatarPadrao = avatarFicticio('#d9a27d', '#2a1a14', '#7a2336');
const avatares = {
  convicta: { ...avatarPadrao, boca: { ...avatarPadrao.boca }, nome: 'Pessoa Convicta' },
  verificadora: { ...avatarPadrao, boca: { ...avatarPadrao.boca }, nome: 'Pessoa Verificadora' }
};

// ==========================================
// RENDERIZAÇÃO E LIP SYNC
// ==========================================
function desenharAvatar(av, x, y, tam, aberto, ativo, cor, espelhar) {
  const { img, boca } = av;
  const e = tam / 600;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath(); ctx.roundRect(0, 0, tam, tam, 28); ctx.clip();
  if (espelhar) { ctx.translate(tam, 0); ctx.scale(-1, 1); }
  ctx.scale(e, e);
  ctx.drawImage(img, 0, 0, 600, 600);
  
  if (aberto > 0.04) {
    const d = aberto * boca.w * 0.32, meia = boca.w / 2;
    ctx.fillStyle = '#22080b';
    ctx.beginPath(); ctx.ellipse(boca.x, boca.y + d / 2, meia, d / 2 + 2, 0, 0, Math.PI * 2); ctx.fill();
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
  ctx.lineWidth = ativo ? 10 : 2;
  ctx.strokeStyle = ativo ? cor : '#2b3558';
  ctx.beginPath(); ctx.roundRect(x, y, tam, tam, 28); ctx.stroke();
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

function quadro(t) {
  ctx.fillStyle = '#0b1024'; ctx.fillRect(0, 0, 1280, 720);
  const piscar = estado.rodando ? Math.sin(t / 400) * 3 : 0;
  
  for (const [chave, x] of [['convicta', 100], ['verificadora', 760]]) {
    const ativo = estado.quem === chave;
    desenharAvatar(avatares.convicta, x, 50 + (ativo ? piscar : 0), 420, ativo ? estado.abertura : 0, ativo, COR[chave], chave === 'verificadora');
    ctx.fillStyle = COR[chave]; ctx.font = 'bold 26px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(avatares[chave].nome, x + 210, 510);
  }
  
  ctx.fillStyle = '#98a2c9'; ctx.font = '18px system-ui'; ctx.textAlign = 'right';
  ctx.fillText('ENCENAÇÃO · VOZ DO USUÁRIO SEGMENTADA', 1260, 28);
  
  if (estado.legenda) {
    ctx.fillStyle = '#000000b0'; ctx.fillRect(40, 535, 1200, 165);
    ctx.textAlign = 'center';
    if (estado.quem === 'convicta') {
      ctx.fillStyle = '#ffd23a'; ctx.font = 'bold 18px system-ui'; 
      ctx.fillText('PERSONAGEM — FALA NÃO VERIFICADA', 640, 560);
    }
    ctx.fillStyle = '#eef1ff'; ctx.font = '28px system-ui';
    quebrarLinhas(estado.legenda, 1140).slice(0, 3).forEach((l, i) => ctx.fillText(l, 640, 598 + i * 38));
  }
  requestAnimationFrame(quadro);
}

// ==========================================
// PROCESSAMENTO DE ÁUDIO E DETECÇÃO DE PAUSAS
// ==========================================
let audioCtx;
function contextoAudio() {
  audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

// Analisa o buffer completo e cria segmentos baseados nas pausas
function segmentarPorPausas(buffer, falas) {
  const canal = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const janela = 0.05; // 50ms
  const passo = Math.floor(sampleRate * janela);
  const volumes = [];
  
  // Calcular volume RMS em janelas
  for (let i = 0; i < canal.length; i += passo) {
    let soma = 0;
    const fim = Math.min(canal.length, i + passo);
    for (let j = i; j < fim; j++) soma += canal[j] * canal[j];
    volumes.push(Math.sqrt(soma / (fim - i)));
  }
  
  // Encontrar limiar dinâmico (95º percentil dos volumes altos)
  const ordenados = [...volumes].sort((a, b) => a - b);
  const alto = ordenados[Math.floor(ordenados.length * 0.95)] || 0.01;
  const limiar = Math.max(0.005, alto * 0.15);
  
  // Detectar pausas significativas (> 0.6s de silêncio)
  const pausas = [];
  let silencioFrames = 0, falou = false;
  const framesSilencioMinimo = Math.ceil(0.6 / janela);
  
  volumes.forEach((v, i) => {
    if (v < limiar) { silencioFrames++; return; }
    if (falou && silencioFrames >= framesSilencioMinimo) {
      pausas.push(i * janela);
    }
    falou = true; silencioFrames = 0;
  });
  
  // Criar segmentos alinhados ao roteiro
  const segmentos = [];
  const pontosCorte = [0, ...pausas.sort((a,b) => a-b), buffer.duration];
  
  for (let i = 0; i < falas.length && i < pontosCorte.length - 1; i++) {
    const inicio = pontosCorte[i];
    // Se houver mais cortes que falas, agrupa o restante na última fala
    const fim = (i < pontosCorte.length - 2) ? pontosCorte[i + 1] : buffer.duration;
    
    if (fim - inicio > 0.2) { // Ignora segmentos muito curtos (< 200ms)
      segmentos.push({
        inicio,
        duracao: fim - inicio,
        texto: falas[i].texto,
        quem: falas[i].quem
      });
    }
  }
  
  return segmentos;
}

// Toca UM segmento específico da gravação original
function tocarSegmento(segmento, callbackFim) {
  if (!estado.audioOriginal || !segmento) {
    callbackFim?.();
    return;
  }
  
  const ac = contextoAudio();
  const source = ac.createBufferSource();
  const analyser = ac.createAnalyser();
  analyser.fftSize = 512;
  
  source.buffer = estado.audioOriginal;
  source.connect(analyser);
  analyser.connect(ac.destination);
  
  // Parâmetros CRUCIAIS: offset e duration extraem apenas o trecho desejado
  source.start(0, segmento.inicio, segmento.duracao);
  estado.fonteAtual = source;
  
  // Lip sync baseado no volume DO TRECHO atual
  const dados = new Uint8Array(analyser.frequencyBinCount);
  let animId;
  const medir = () => {
    analyser.getByteTimeDomainData(dados);
    let soma = 0;
    for (const v of dados) soma += ((v - 128) / 128) ** 2;
    const alvo = Math.min(1, Math.sqrt(soma / dados.length) * 5);
    estado.abertura += (alvo - estado.abertura) * 0.4;
    animId = requestAnimationFrame(medir);
  };
  medir();
  
  source.onended = () => {
    cancelAnimationFrame(animId);
    estado.abertura = 0;
    estado.fonteAtual = null;
    callbackFim?.();
  };
}

// ==========================================
// ROTEIRO E FLUXO DO DUELO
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

async function iniciarDuelo() {
  const falas = lerRoteiro();
  if (!falas.length) { statusEl.textContent = 'Roteiro vazio.'; return; }
  
  // Processar segmentos APENAS se ainda não foram processados ou se o roteiro mudou
  if (!estado.segmentos.length || estado.segmentos.length !== falas.length) {
    if (!estado.audioOriginal) {
      statusEl.textContent = '⚠️ Nenhuma gravação encontrada. Grave o diálogo primeiro.';
      return;
    }
    statusEl.textContent = 'Processando segmentos de voz...';
    estado.segmentos = segmentarPorPausas(estado.audioOriginal, falas);
    
    if (estado.segmentos.length < falas.length) {
      statusEl.textContent = `⚠️ Detectadas apenas ${estado.segmentos.length} de ${falas.length} falas. Faça pausas mais longas entre as falas ao gravar.`;
      // Continua mesmo assim, usando o que tem
    }
  }
  
  estado.rodando = true;
  $('#btnPlay').disabled = true; $('#btnStop').disabled = false;
  contextoAudio();
  
  // Executar sequência de diálogos
  for (let i = 0; i < estado.segmentos.length && estado.rodando; i++) {
    const seg = estado.segmentos[i];
    estado.quem = seg.quem;
    estado.legenda = seg.texto;
    statusEl.textContent = `${avatares[seg.quem].nome} falando...`;
    
    await new Promise(resolve => {
      tocarSegmento(seg, resolve);
    });
    
    // Pequena pausa natural entre falas (300ms)
    if (estado.rodando && i < estado.segmentos.length - 1) {
      await new Promise(r => setTimeout(r, 300));
    }
  }
  
  pararDuelo('Duelo encerrado.');
}

function pararDuelo(msg = 'Parado.') {
  estado.rodando = false;
  estado.quem = null; estado.legenda = ''; estado.abertura = 0;
  if (estado.fonteAtual) { try { estado.fonteAtual.stop(); } catch(e){} estado.fonteAtual = null; }
  $('#btnPlay').disabled = false; $('#btnStop').disabled = true;
  statusEl.textContent = msg;
}

// ==========================================
// GRAVAÇÃO E INTERFACE
// ==========================================
async function gravar() {
  if (estado.gravando) return;
  const falas = lerRoteiro();
  if (!falas.length) { statusEl.textContent = 'Roteiro vazio.'; return; }
  
  pararDuelo('Preparando microfone...');
  estado.gravando = true;
  $('#btnGravar').disabled = true; $('#btnPlay').disabled = true;
  $('#btnGravar').classList.add('gravando');
  $('#btnGravar').textContent = '🔴 Gravando... Toque para avançar fala';
  
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream);
    const pedacos = [];
    let indiceFala = 0;
    
    mostrarFalaAtual(falas, indiceFala);
    
    rec.ondataavailable = e => { if (e.data.size > 0) pedacos.push(e.data); };
    
    rec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      try {
        const blob = new Blob(pedacos, { type: rec.mimeType });
        const arrayBuf = await blob.arrayBuffer();
        estado.audioOriginal = await contextoAudio().decodeAudioData(arrayBuf);
        
        // Pré-processar segmentos imediatamente
        estado.segmentos = segmentarPorPausas(estado.audioOriginal, falas);
        
        statusEl.textContent = `✅ Gravação processada: ${estado.segmentos.length} segmentos detectados.`;
        $('#contagem').textContent = `${estado.segmentos.length}/${falas.length} falas segmentadas`;
        $('#baixar').hidden = false;
      } catch (e) {
        statusEl.textContent = 'Erro ao processar áudio: ' + e.message;
      }
      
      estado.gravando = false;
      $('#btnGravar').disabled = false; $('#btnGravar').classList.remove('gravando');
      $('#btnGravar').textContent = '🎤 Regravar diálogo';
      $('#btnPlay').disabled = false;
    };
    
    // Avançar fala ao clicar no botão durante gravação
    $('#btnGravar').onclick = () => {
      indiceFala++;
      if (indiceFala >= falas.length) {
        rec.stop();
      } else {
        mostrarFalaAtual(falas, indiceFala);
      }
    };
    
    rec.start();
  } catch (e) {
    estado.gravando = false;
    $('#btnGravar').disabled = false; $('#btnGravar').classList.remove('gravando');
    $('#btnPlay').disabled = false;
    statusEl.textContent = e.name === 'NotAllowedError' 
      ? '🚫 Microfone negado. Permita no navegador.' 
      : e.message;
  }
}

function mostrarFalaAtual(falas, indice) {
  const fala = falas[indice];
  estado.quem = fala.quem;
  estado.legenda = fala.texto;
  $('#btnGravar').textContent = indice + 1 < falas.length 
    ? `Próxima fala ▶ (${indice + 1}/${falas.length})` 
    : '■ Terminar gravação';
  statusEl.textContent = `🔴 Leia como ${avatares[fala.quem].nome}`;
}

// Download do WAV completo para uso em IA externa
async function baixarWav() {
  if (!estado.audioOriginal) return;
  const taxa = 24000;
  const off = new OfflineAudioContext(1, Math.ceil(estado.audioOriginal.duration * taxa), taxa);
  const src = off.createBufferSource(); src.buffer = estado.audioOriginal; src.connect(off.destination); src.start();
  const x = (await off.startRendering()).getChannelData(0);
  const v = new DataView(new ArrayBuffer(44 + x.length * 2));
  const txt = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); txt(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true); v.setUint32(28, taxa * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  txt(36, 'data'); v.setUint32(40, x.length * 2, true);
  x.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([v], { type: 'audio/wav' })); 
  a.download = 'duelo_completo.wav'; a.click();
}

// ==========================================
// INICIALIZAÇÃO
// ==========================================
$('#btnPlay').addEventListener('click', iniciarDuelo);
$('#btnStop').addEventListener('click', () => pararDuelo());
$('#btnGravar').addEventListener('click', gravar);
$('#baixar').addEventListener('click', baixarWav);
$('#chkConsent').addEventListener('change', e => {
  $('#inpImagem').disabled = !e.target.checked;
  if (!e.target.checked) Object.assign(avatares.convicta, { img: avatarPadrao.img, boca: { ...avatarPadrao.boca } });
});
$('#inpImagem').addEventListener('change', async e => {
  const arq = e.target.files[0]; if (!arq) return;
  try {
    const bmp = await createImageBitmap(arq);
    const c = document.createElement('canvas'); c.width = c.height = 600;
    const lado = Math.min(bmp.width, bmp.height);
    c.getContext('2d').drawImage(bmp, (bmp.width-lado)/2, (bmp.height-lado)/2, lado, lado, 0, 0, 600, 600);
    Object.assign(avatares.convicta, { img: c, boca: { x:300, y:400, w:Number($('#rngBoca').value) }});
    estado.marcando = true; palco.classList.add('marcando');
    statusEl.textContent = 'Toque na boca da imagem no palco esquerdo.';
  } catch(err) { statusEl.textContent = err.message; }
});
palco.addEventListener('pointerdown', e => {
  if (!estado.marcando) return;
  const r = palco.getBoundingClientRect();
  const x = (e.clientX-r.left)*1280/r.width, y = (e.clientY-r.top)*720/r.height;
  if (x<100||x>520||y<50||y>470) return;
  Object.assign(avatares.convicta.boca, { x:(x-100)*600/420, y:(y-50)*600/420 });
  estado.marcando = false; palco.classList.remove('marcando');
  statusEl.textContent = 'Boca marcada.';
});
$('#rngBoca').addEventListener('input', e => { avatares.convicta.boca.w = Number(e.target.value); });
$('#btnAvatarPadrao').addEventListener('click', () => {
  Object.assign(avatares.convicta, { img: avatarPadrao.img, boca: { ...avatarPadrao.boca }});
  estado.marcando = false; palco.classList.remove('marcando'); $('#inpImagem').value='';
});

requestAnimationFrame(quadro);
