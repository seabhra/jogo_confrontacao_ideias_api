/* Duelo da Realidade — diálogo automático com avatares animados.
   Guardrails: imagem do usuário (com consentimento) ou avatar fictício; animação estilizada
   com selo "sintética"; manchetes com fonte/hora; nada de voz imitando terceiros. */
"use strict";
const $ = s => document.querySelector(s);

const palco = $('#palco'), ctx = palco.getContext('2d');
const statusEl = $('#statusDebate');
const COR = { convicta: '#ff3b5c', verificadora: '#22e08a' };

const estado = {
  rodando: false, turno: 0, quem: null, legenda: '', abertura: 0, // abertura da boca: 0..1
  marcando: false, gravando: false,
  gravacao: null // { blob, marcas, roteiro, buffer, url } — um único áudio para o duelo
};

// ---------- Avatares ----------
// boca = posição e largura em coordenadas da imagem quadrada (600x600)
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
  verificadora: { nome: 'Pessoa Verificadora' }
};

// Efeito "fantoche": o queixo desce e revela o interior da boca.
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
    // lábio inferior + queixo, recortados em curva e deslocados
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
  const piscar = estado.rodando ? Math.sin(t / 400) * 3 : 0; // leve balanço de quem fala
  for (const [chave, x] of [['convicta', 100], ['verificadora', 760]]) {
    const ativo = estado.quem === chave;
    // com vídeo pronto, os lábios vêm dele: quem fala mostra o vídeo, o outro fica parado
    const av = video ? { img: ativo && !video.el.paused ? video.quadro : video.parado, boca: avatares.convicta.boca } : avatares.convicta;
    if (video && ativo && !video.el.paused) recortar(video.el, video.quadro);
    desenharAvatar(av, x, 50 + (ativo ? piscar : 0), 420, ativo && !video ? estado.abertura : 0, ativo, COR[chave], chave === 'verificadora');
    ctx.fillStyle = COR[chave]; ctx.font = 'bold 26px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(avatares[chave].nome, x + 210, 510);
  }
  ctx.fillStyle = '#98a2c9'; ctx.font = '18px system-ui'; ctx.textAlign = 'right';
  ctx.fillText('ENCENAÇÃO · ANIMAÇÃO SINTÉTICA', 1260, 28);
  if (estado.legenda) {
    ctx.fillStyle = '#000000b0'; ctx.fillRect(40, 535, 1200, 165);
    ctx.textAlign = 'center';
    if (estado.quem === 'convicta') {
      ctx.fillStyle = '#ffd23a'; ctx.font = 'bold 18px system-ui'; ctx.fillText('PERSONAGEM — FALA NÃO VERIFICADA', 640, 560);
    }
    ctx.fillStyle = '#eef1ff'; ctx.font = '28px system-ui';
    // mostra as falas longas em páginas de 3 linhas
    const linhas = quebrarLinhas(estado.legenda, 1140);
    const paginas = Math.ceil(linhas.length / 3);
    const pag = Math.min(paginas - 1, Math.floor((t - estado.inicioFala) / 5500));
    linhas.slice(pag * 3, pag * 3 + 3).forEach((l, i) => ctx.fillText(l, 640, 598 + i * 38));
  }
  requestAnimationFrame(quadro);
}

// ---------- Vídeo com lábios naturais (gerado fora, a partir do seu áudio) ----------
let video = null; // { el, quadro, parado }
let videoGuardado = null; // salvo de antes; só volta depois da autorização

function recortar(el, destino) {
  const lado = Math.min(el.videoWidth, el.videoHeight);
  destino.getContext('2d').drawImage(el, (el.videoWidth - lado) / 2, (el.videoHeight - lado) / 2, lado, lado, 0, 0, 600, 600);
}

function removerVideo() {
  if (!video) return;
  video.el.pause(); URL.revokeObjectURL(video.el.src); video = null;
  $('#inpVideo').value = '';
}

async function usarVideo(blob) {
  const el = document.createElement('video');
  el.playsInline = true; el.preload = 'auto'; el.src = URL.createObjectURL(blob);
  await new Promise((ok, erro) => { el.onloadeddata = ok; el.onerror = () => erro(new Error('Não consegui abrir esse vídeo. Use MP4 ou WebM.')); });
  const tela = () => { const c = document.createElement('canvas'); c.width = c.height = 600; return c; };
  const parado = tela(); recortar(el, parado);
  removerVideo();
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

// WAV mono 24 kHz: formato aceito pelos serviços de sincronia labial.
async function paraWav(buffer) {
  const taxa = 24000, off = new OfflineAudioContext(1, Math.ceil(buffer.duration * taxa), taxa);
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

// ---------- Fala ----------
let audioCtx;
function contextoAudio() {
  audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

let pararFalaAtual = () => {};

// Toca o áudio único e troca de falante nos instantes marcados durante a gravação.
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
      an.getByteTimeDomainData(dados);
      let soma = 0;
      for (const v of dados) soma += ((v - 128) / 128) ** 2;
      const alvo = Math.min(1, Math.sqrt(soma / dados.length) * 6);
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

// Sem gravação: só a legenda, em silêncio. Não há voz sintética.
function mostrarSemVoz(texto) {
  return new Promise(resolve => {
    const t = setTimeout(resolve, 60 * texto.length + 900);
    pararFalaAtual = () => { clearTimeout(t); resolve(); };
  });
}

// ---------- Roteiro ----------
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

// ---------- Reprodução automática ----------
const espera = ms => new Promise(r => setTimeout(r, ms));

async function iniciarDuelo() {
  if (estado.gravando) return;
  desligarMicrofone();
  const meu = ++estado.turno;
  const vivo = () => meu === estado.turno;
  estado.rodando = true;
  $('#btnPlay').disabled = true; $('#btnStop').disabled = false;
  contextoAudio();
  do {
    const roteiro = lerRoteiro();
    if (!roteiro.length) return pararDuelo('Roteiro vazio. Comece com “Pessoa Convicta”.');
    const g = gravacaoValida(roteiro);
    if (g) {
      try { await (video ? tocarVideo(g, roteiro) : tocarGravacao(g, roteiro)); }
      catch (e) { console.error(e); return pararDuelo('O navegador não deixou tocar o vídeo. Aperte “Iniciar duelo” de novo.'); }
      if (!vivo()) return;
      await espera(500);
      if (!vivo()) return;
    }
    // falas que ficaram sem gravação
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

// ---------- Gravação (um botão para os dois falantes) ----------
let avancar = null, encerrar = null;
const btnGravar = $('#btnGravar');
const assinatura = falas => JSON.stringify(falas);

function gravacaoValida(falas) {
  const g = estado.gravacao;
  return g && g.roteiro === assinatura(falas) ? g : null;
}

function banco(modo, fn) {
  return new Promise((ok, erro) => {
    const abrir = indexedDB.open('duelo', 1);
    abrir.onupgradeneeded = () => abrir.result.createObjectStore('audios');
    abrir.onerror = () => erro(abrir.error);
    abrir.onsuccess = () => {
      const db = abrir.result, tx = db.transaction('audios', modo), r = fn(tx.objectStore('audios'));
      tx.oncomplete = () => { db.close(); ok(r.result); };
      tx.onerror = () => { db.close(); erro(tx.error); };
    };
  });
}

async function usarGravacao(dados) {
  const buffer = await contextoAudio().decodeAudioData(await dados.blob.arrayBuffer());
  if (estado.gravacao) URL.revokeObjectURL(estado.gravacao.url);
  // Gravou sem tocar em "Próxima fala": troca de falante a cada pausa.
  const automatico = !dados.porFala && dados.marcas.length < 2;
  const marcas = automatico ? marcasPorPausas(buffer, JSON.parse(dados.roteiro).length) : dados.marcas;
  estado.gravacao = { ...dados, marcas, automatico, buffer, url: URL.createObjectURL(dados.blob) };
}

// Início de cada fala = fim de um silêncio de pelo menos 0,6 s.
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
  // se houver pausas demais, ficam as mais longas
  const escolhidas = pausas.sort((a, b) => b.duracao - a.duracao).slice(0, maximo - 1);
  return [0, ...escolhidas.map(p => p.inicio).sort((a, b) => a - b)];
}

function atualizarPainel() {
  const falas = lerRoteiro(), g = gravacaoValida(falas), feitas = g ? g.marcas.length : 0;
  const prox = falas[feitas];
  $('#quemFala').textContent = prox ? `FALA ${feitas + 1} DE ${falas.length} · ${avatares[prox.quem].nome}` : 'DIÁLOGO COMPLETO';
  $('#fraseTreino').textContent = prox ? `"${prox.texto}"` : 'Aperte “Iniciar duelo”.';
  if (!btnGravar.classList.contains('gravando')) btnGravar.textContent = prox ? '🎤 Segure para Falar' : '✅ Tudo gravado';
  btnGravar.disabled = !prox;
  $('#btnRefazer').hidden = !feitas;
  $('#contagem').textContent = feitas
    ? `${feitas} de ${falas.length} falas gravadas com a sua voz`
    : estado.gravacao && !g ? 'O roteiro mudou: grave de novo.' : 'Nenhuma gravação ainda.';
  $('#baixar').hidden = !g;
}

function microfoneBloqueadoPeloSite() {
  const politica = document.permissionsPolicy || document.featurePolicy;
  return politica ? !politica.allowsFeature('microphone') : false;
}

// Segure o botão, leia a fala e solte: cada toque grava uma fala, na ordem do roteiro.
const PAUSA = 0.35; // silêncio entre falas, em segundos
let microfone = null, gravadorAtual = null, medidor = null;

function desligarMicrofone() {
  microfone?.getTracks().forEach(t => t.stop());
  medidor?.fonte.disconnect();
  microfone = medidor = null;
}

async function ligarMicrofone() {
  if (microfoneBloqueadoPeloSite()) throw new Error('🚫 O próprio site bloqueia o microfone (Permissions-Policy ou iframe). Ajuste o vercel.json.');
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Gravação indisponível. Use HTTPS ou localhost num navegador atual.');
  microfone = await navigator.mediaDevices.getUserMedia({ audio: true });
  const ac = contextoAudio(), fonte = ac.createMediaStreamSource(microfone), an = ac.createAnalyser();
  an.fftSize = 256; fonte.connect(an);
  medidor = { fonte, an };
}

function animarBarras() {
  const barras = document.querySelectorAll('.audio-viz .bar'), viz = $('#audioViz');
  const gravandoAgora = btnGravar.classList.contains('gravando') && medidor;
  viz.classList.toggle('ativo', !!gravandoAgora);
  const dados = new Uint8Array(128);
  if (gravandoAgora) medidor.an.getByteFrequencyData(dados);
  barras.forEach((b, i) => { b.style.height = Math.max(4, dados[i * 8 + 2] / 255 * 30) + 'px'; });
  if (gravandoAgora) requestAnimationFrame(animarBarras);
}

let semTranscricao = false; // o serviço de transcrição do navegador pode estar fora de alcance
function transcrever() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR || semTranscricao) return null;
  const sr = new SR(); sr.lang = 'pt-BR'; sr.continuous = true; sr.interimResults = true;
  sr.onresult = e => {
    $('#textoTranscrito').textContent = Array.from(e.results, r => r[0].transcript).join(' ');
    $('#transcricaoBox').hidden = false;
  };
  sr.onerror = e => {
    // é só um extra na tela: a gravação e a calibração não dependem dela
    if (['network', 'service-not-allowed', 'not-allowed'].includes(e.error)) semTranscricao = true;
  };
  try { sr.start(); } catch (e) { console.warn(e); }
  return sr;
}

async function salvarGravacao(buffer, marcas, falas) {
  removerVideo();
  if (estado.gravacao) URL.revokeObjectURL(estado.gravacao.url);
  estado.gravacao = null;
  await banco('readwrite', st => st.delete('video')).catch(console.warn);
  if (!buffer) return banco('readwrite', st => st.delete('gravacao')).catch(console.warn);
  const dados = { blob: await paraWav(buffer), marcas, roteiro: assinatura(falas), porFala: true };
  await usarGravacao(dados);
  await banco('readwrite', st => st.put(dados, 'gravacao')).catch(console.warn);
}

async function acrescentarFala(trecho, falas) {
  const g = gravacaoValida(falas), ac = contextoAudio(), taxa = ac.sampleRate;
  const antes = g ? g.buffer.length + Math.round(PAUSA * taxa) : 0;
  const tudo = ac.createBuffer(1, antes + trecho.length, taxa);
  if (g) tudo.copyToChannel(g.buffer.getChannelData(0), 0);
  tudo.copyToChannel(trecho.getChannelData(0), 0, antes);
  await salvarGravacao(tudo, [...(g ? g.marcas : []), antes / taxa], falas);
}

async function refazerAnterior() {
  if (estado.gravando) return;
  const falas = lerRoteiro(), g = gravacaoValida(falas);
  if (!g) return;
  estado.gravando = true; pararDuelo('');
  const marcas = g.marcas.slice(0, -1);
  let resto = null;
  if (marcas.length) {
    const ac = contextoAudio(), fim = Math.round((g.marcas.at(-1) - PAUSA) * g.buffer.sampleRate);
    resto = ac.createBuffer(1, Math.max(1, fim), g.buffer.sampleRate);
    resto.copyToChannel(g.buffer.getChannelData(0).subarray(0, resto.length), 0);
  }
  await salvarGravacao(resto, marcas, falas);
  estado.gravando = false;
  atualizarPainel();
  statusEl.textContent = 'Grave essa fala de novo.';
}

let segurando = false;
async function comecarFala() {
  if (segurando || estado.gravando || btnGravar.disabled) return;
  segurando = true;
  pararDuelo('');
  try {
    if (!microfone) {
      await ligarMicrofone();
      segurando = false; // o pedido de permissão interrompe o toque
      statusEl.textContent = 'Microfone liberado. Segure o botão e leia a fala.';
      return;
    }
    const falas = lerRoteiro(), rec = new MediaRecorder(microfone), pedacos = [], inicio = performance.now();
    const sr = transcrever();
    rec.ondataavailable = e => pedacos.push(e.data);
    rec.onstop = async () => {
      sr?.stop();
      let msg = 'Fala gravada. Siga para a próxima.';
      try {
        if (performance.now() - inicio < 400) msg = 'Muito curto. Segure o botão enquanto fala.';
        else {
          const blob = new Blob(pedacos, { type: rec.mimeType });
          await acrescentarFala(await contextoAudio().decodeAudioData(await blob.arrayBuffer()), falas);
        }
      } catch (e) {
        console.error(e); msg = 'Não consegui ler o áudio. Grave essa fala de novo.';
      }
      estado.gravando = false; $('#btnPlay').disabled = false;
      atualizarPainel();
      statusEl.textContent = msg;
    };
    rec.start();
    gravadorAtual = rec; estado.gravando = true;
    $('#btnPlay').disabled = true; $('#inpRoteiro').disabled = true;
    btnGravar.classList.add('gravando'); btnGravar.textContent = '🔴 Ouvindo... solte ao terminar';
    statusEl.textContent = 'Escutando sua voz...';
    animarBarras();
  } catch (e) {
    segurando = false;
    statusEl.textContent = e.name === 'NotAllowedError'
      ? '🚫 Microfone negado. Clique no cadeado ao lado do endereço, permita o microfone e recarregue.'
      : e.message;
  }
}

function terminarFala() {
  if (!segurando || !gravadorAtual) return;
  segurando = false;
  gravadorAtual.stop(); gravadorAtual = null;
  btnGravar.classList.remove('gravando'); btnGravar.textContent = 'Processando...';
  $('#inpRoteiro').disabled = false;
}

// ---------- Imagem ----------
$('#chkConsent').addEventListener('change', e => {
  $('#inpImagem').disabled = $('#inpVideo').disabled = !e.target.checked;
  if (!e.target.checked) { usarAvatarPadrao(); removerVideo(); }
  else if (videoGuardado) { usarVideo(videoGuardado).catch(console.warn); videoGuardado = null; }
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
  } catch (err) {
    statusEl.textContent = err.message || 'Não consegui abrir essa imagem.';
  }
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

function usarAvatarPadrao() {
  Object.assign(avatares.convicta, { img: avatarPadrao.img, boca: { ...avatarPadrao.boca } });
  estado.marcando = false; palco.classList.remove('marcando');
  $('#inpImagem').value = ''; $('#rngBoca').value = 100;
}

// ---------- Início ----------
$('#btnPlay').addEventListener('click', iniciarDuelo);
$('#baixar').addEventListener('click', async e => {
  e.preventDefault();
  const g = gravacaoValida(lerRoteiro());
  if (!g) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await paraWav(g.buffer)); a.download = 'duelo.wav'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
});
$('#inpVideo').addEventListener('change', async e => {
  const arq = e.target.files[0];
  if (!arq) return;
  const g = gravacaoValida(lerRoteiro());
  if (!g) { e.target.value = ''; statusEl.textContent = 'Grave o diálogo antes de enviar o vídeo.'; return; }
  pararDuelo('Abrindo o vídeo…');
  try {
    await usarVideo(arq);
    const difere = Math.abs(video.el.duration - g.buffer.duration) > 2;
    statusEl.textContent = difere ? '⚠️ A duração do vídeo não bate com a sua gravação. Gere o vídeo com o áudio baixado aqui.' : '✅ Vídeo pronto. Aperte “Iniciar duelo”.';
    try { await banco('readwrite', st => st.put(arq, 'video')); } catch (err) { console.warn(err); }
  } catch (err) { statusEl.textContent = err.message; }
});
$('#btnStop').addEventListener('click', () => pararDuelo());
$('#btnAvatarPadrao').addEventListener('click', usarAvatarPadrao);
btnGravar.addEventListener('pointerdown', e => { if (e.button === 0) { btnGravar.setPointerCapture(e.pointerId); comecarFala(); } });
['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(n => btnGravar.addEventListener(n, terminarFala));
btnGravar.addEventListener('contextmenu', e => e.preventDefault());
btnGravar.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); comecarFala(); } });
btnGravar.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); terminarFala(); } });
$('#btnRefazer').addEventListener('click', refazerAnterior);
$('#inpRoteiro').addEventListener('change', atualizarPainel);
atualizarPainel();
banco('readonly', st => st.get('gravacao'))
  .then(async d => {
    if (!d) return;
    await usarGravacao(d); atualizarPainel();
    const v = await banco('readonly', st => st.get('video'));
    if (v && $('#chkConsent').checked) await usarVideo(v);
    else if (v) videoGuardado = v;
  })
  .catch(e => console.warn(e));
requestAnimationFrame(quadro);
