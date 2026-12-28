/* Duelo da Realidade — Integração VoxCPM + SadTalker.
   Guardrails: imagem do usuário (com consentimento) ou avatar fictício; animação via SadTalker;
   voz via VoxCPM; manchetes com fonte/hora; nada de voz imitando terceiros. */
"use strict";
const $ = s => document.querySelector(s);

const palco = $('#palco'), ctx = palco.getContext('2d');
const statusEl = $('#statusDebate');
const COR = { convicta: '#ff3b5c', verificadora: '#22e08a' };

const estado = {
  rodando: false, turno: 0, quem: null, legenda: '', abertura: 0,
  marcando: false, 
  // Novo estado para controle da IA
  processandoIA: false, 
  gravacao: null // { blob, marcas, roteiro, buffer, url }
};

// ---------- Avatares (Mantido igual) ----------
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
  verificadora: { nome: 'Pessoa Verificadora' } // Usará a imagem padrão ou upload se implementado para o lado 2
};

// Efeito "fantoche": fallback caso o vídeo da IA falhe ou não exista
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
    // Prioridade: Vídeo da IA > Animação Canvas
    let avRender = avatares.convicta; // Default visual
    
    // Se houver vídeo carregado e for o falante atual
    if (video && ativo && !video.el.paused) {
       // O vídeo já contém a animação labial correta
       recortar(video.el, video.quadro);
       avRender = { img: video.quadro, boca: avatares.convicta.boca }; 
    } else {
       // Fallback para canvas
       avRender = avatares[chave] || avatares.convicta;
    }

    desenharAvatar(avRender, x, 50 + (ativo && !video ? piscar : 0), 420, 
                   ativo && !video ? estado.abertura : 0, 
                   ativo, COR[chave], chave === 'verificadora');
    
    ctx.fillStyle = COR[chave]; ctx.font = 'bold 26px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(avatares[chave].nome, x + 210, 510);
  }
  
  ctx.fillStyle = '#98a2c9'; ctx.font = '18px system-ui'; ctx.textAlign = 'right';
  ctx.fillText('ENCENAÇÃO · VOZ E VÍDEO SINTÉTICOS (IA)', 1260, 28);
  
  if (estado.legenda) {
    ctx.fillStyle = '#000000b0'; ctx.fillRect(40, 535, 1200, 165);
    ctx.textAlign = 'center';
    if (estado.quem === 'convicta') {
      ctx.fillStyle = '#ffd23a'; ctx.font = 'bold 18px system-ui'; ctx.fillText('PERSONAGEM — FALA GERADA POR IA', 640, 560);
    }
    ctx.fillStyle = '#eef1ff'; ctx.font = '28px system-ui';
    const linhas = quebrarLinhas(estado.legenda, 1140);
    const paginas = Math.ceil(linhas.length / 3);
    const pag = Math.min(paginas - 1, Math.floor((t - estado.inicioFala) / 5500));
    linhas.slice(pag * 3, pag * 3 + 3).forEach((l, i) => ctx.fillText(l, 640, 598 + i * 38));
  }
  requestAnimationFrame(quadro);
}

// ---------- Vídeo com lábios naturais (SadTalker) ----------
let video = null; // { el, quadro, parado }

function recortar(el, destino) {
  const lado = Math.min(el.videoWidth, el.videoHeight);
  destino.getContext('2d').drawImage(el, (el.videoWidth - lado) / 2, (el.videoHeight - lado) / 2, lado, lado, 0, 0, 600, 600);
}

function removerVideo() {
  if (!video) return;
  video.el.pause(); URL.revokeObjectURL(video.el.src); video = null;
}

// Função auxiliar para carregar blob de vídeo na tag HTML
async function carregarVideoBlob(blob) {
  const el = document.createElement('video');
  el.playsInline = true; el.preload = 'auto'; el.muted = false; // Precisa tocar som
  el.src = URL.createObjectURL(blob);
  await new Promise((ok, erro) => { el.onloadeddata = ok; el.onerror = erro; });
  
  const tela = () => { const c = document.createElement('canvas'); c.width = c.height = 600; return c; };
  const parado = tela(); recortar(el, parado);
  
  removerVideo();
  video = { el, quadro: tela(), parado };
  return video;
}

// --- INTEGRAÇÃO SADTALKER ---
async function gerarVideoSadTalker(imagemBase64, audioBlob) {
  statusEl.textContent = "🎬 Gerando vídeo com SadTalker...";
  
  // Converter Blob para Base64 para envio (ou FormData dependendo da API)
  const reader = new FileReader();
  const audioBase64 = await new Promise(resolve => {
    reader.onloadend = () => resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(audioBlob);
  });

  try {
    // 1. Solicitar geração
    const respInit = await fetch("/api/ia/video", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imagem: imagemBase64, audioUrl: audioBase64 }) // Ajuste conforme sua API espera o áudio
    });
    
    if (!respInit.ok) throw new Error("Falha ao iniciar SadTalker");
    const { id } = await respInit.json();
    
    // 2. Polling até completar
    let tentativas = 0;
    while (tentativas < 40) { // ~2 minutos de timeout
      await new Promise(r => setTimeout(r, 3000));
      const respCheck = await fetch(`/api/ia/video?id=${id}`);
      if (!respCheck.ok) continue;
      
      const resultado = await respCheck.json();
      if (resultado.status === "completed" && resultado.videoUrl) {
        // Baixar o vídeo gerado para um Blob local para evitar CORS ou latência de streaming
        const videoResp = await fetch(resultado.videoUrl);
        const videoBlob = await videoResp.blob();
        return await carregarVideoBlob(videoBlob);
      }
      if (resultado.status === "failed") throw new Error("Falha no processamento do vídeo");
      tentativas++;
      statusEl.textContent = `⏳ Processando vídeo... (${tentativas})`;
    }
    throw new Error("Tempo limite excedido para geração do vídeo");
  } catch (e) {
    console.error(e);
    statusEl.textContent = "⚠️ Erro no vídeo. Usando fallback.";
    return null;
  }
}

// ---------- Áudio (VoxCPM) ----------
let audioCtx;
function contextoAudio() {
  audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

// --- INTEGRAÇÃO VOXCPM ---
async function gerarAudioVoxCPM(texto) {
  statusEl.textContent = "🔊 Gerando voz com VoxCPM...";
  try {
    const resposta = await fetch("/api/ia/voz", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texto, idioma: "pt-BR" })
    });
    
    if (!resposta.ok) throw new Error("Erro na API de voz");
    const dados = await resposta.json();
    
    // Assumindo que a API retorna { audioUrl: "..." } ou o blob direto
    if (dados.audioUrl) {
      const audioResp = await fetch(dados.audioUrl);
      return await audioResp.blob();
    }
    throw new Error("Formato de resposta de voz inesperado");
  } catch (e) {
    console.warn("VoxCPM falhou, usando fallback TTS navegador", e);
    // Fallback simples: não implementado aqui para manter foco na IA, 
    // mas poderia chamar speechSynthesis e gravar o output se necessário.
    return null;
  }
}

let pararFalaAtual = () => {};

// Toca o áudio único e troca de falante nos instantes marcados.
// Adaptação para funcionar com o vídeo da IA sincronizado
function tocarGravacaoIA({ buffer, marcas, videoEl }, falas) {
  return new Promise((resolve, reject) => {
    const ac = contextoAudio();
    const src = ac.createBufferSource();
    src.buffer = buffer;
    
    // Conectar áudio ao destino (caixas de som)
    src.connect(ac.destination);
    
    // Se tiver vídeo gerado pela IA, sincronizar playback
    if (videoEl) {
      videoEl.currentTime = 0;
      videoEl.play().catch(e => console.warn("Autoplay bloqueado ou erro vídeo", e));
    }

    let id, atual = -1, inicio;
    
    const medir = () => {
      const t = ac.currentTime - inicio;
      
      // Lógica de troca de fala baseada nas marcas de tempo
      let i = 0;
      while (i + 1 < marcas.length && t >= marcas[i + 1]) i++;
      
      if (i !== atual) {
        atual = i; 
        if (falas[i]) {
            mostrarFala(falas[i]);
            statusEl.textContent = `${avatares[falas[i].quem].nome} está falando (IA)...`;
        }
      }
      
      // Animação de boca fallback (se o vídeo falhar ou estiver desligado)
      if (!videoEl || videoEl.paused) {
         // Simulação simples de amplitude baseada no tempo (apenas visual)
         estado.abertura = Math.abs(Math.sin(t * 10)) * 0.8;
      }
      
      id = requestAnimationFrame(medir);
    };
    
    src.onended = () => { 
      cancelAnimationFrame(id); 
      estado.abertura = 0; 
      if(videoEl) videoEl.pause();
      resolve(); 
    };
    
    pararFalaAtual = () => { 
        src.stop(); 
        if(videoEl) videoEl.pause();
    };
    
    src.start(); 
    inicio = ac.currentTime; 
    medir();
  });
}

function mostrarFala(fala) {
  estado.quem = fala.quem; estado.legenda = fala.texto; estado.inicioFala = performance.now();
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
  // Texto padrão para demo se input estiver vazio
  const rawText = $('#inpRoteiro').value || "convicta: As urnas foram fraudadas.\nverificadora: Os dados mostram o contrário.";
  
  for (const linha of rawText.split('\n')) {
    const m = linha.trim().match(/^(?:pessoa\s+)?(convicta|verificadora)\s*(?::\s*(.*))?$/i);
    if (m) { fechar(); quem = m[1].toLowerCase(); if (m[2]) partes.push(m[2]); }
    else if (linha.trim()) partes.push(linha.trim());
  }
  fechar();
  return falas;
}

// ---------- Reprodução automática (Pipeline IA) ----------
const espera = ms => new Promise(r => setTimeout(r, ms));

async function iniciarDuelo() {
  if (estado.processandoIA) return;
  estado.processandoIA = true;
  
  const meu = ++estado.turno;
  const vivo = () => meu === estado.turno;
  
  estado.rodando = true;
  $('#btnPlay').disabled = true; $('#btnStop').disabled = false;
  contextoAudio();
  
  try {
    const roteiro = lerRoteiro();
    if (!roteiro.length) throw new Error('Roteiro vazio.');
    
    // Preparar arrays para armazenar os blobs gerados
    const audiosGerados = [];
    const marcasTempo = [0];
    let tempoAcumulado = 0;
    
    // 1. GERAR ÁUDIO PARA TODAS AS FALAS (VoxCPM)
    statusEl.textContent = "🚀 Iniciando geração de áudios...";
    for (let i = 0; i < roteiro.length; i++) {
      if (!vivo()) return;
      const fala = roteiro[i];
      statusEl.textContent = `Gerando voz ${i+1}/${roteiro.length}...`;
      
      const blob = await gerarAudioVoxCPM(fala.texto);
      if (!blob) throw new Error("Falha ao gerar áudio IA");
      
      // Decodificar para saber duração e montar buffer final
      const ac = contextoAudio();
      const arrayBuf = await blob.arrayBuffer();
      const decoded = await ac.decodeAudioData(arrayBuf);
      
      audiosGerados.push(decoded);
      tempoAcumulado += decoded.duration;
      marcasTempo.push(tempoAcumulado);
    }
    
    // 2. CONCATENAR ÁUDIOS EM UM ÚNICO BUFFER
    const sampleRate = audiosGerados[0].sampleRate;
    const totalLength = audiosGerados.reduce((acc, buf) => acc + buf.length, 0);
    const bufferFinal = contextoAudio().createBuffer(1, totalLength, sampleRate);
    
    let offset = 0;
    for (const buf of audiosGerados) {
      bufferFinal.copyToChannel(buf.getChannelData(0), 0, offset);
      offset += buf.length;
    }
    
    // Salvar no estado para uso
    const dadosGravacao = {
        buffer: bufferFinal,
        marcas: marcasTempo.slice(0, -1), // Remove o último timestamp extra
        roteiro: JSON.stringify(roteiro)
    };
    
    // 3. GERAR VÍDEO (SadTalker)
    // Pega a imagem atual do avatar (Canvas convertido para DataURL)
    const canvasAvatar = avatares.convicta.img; 
    const imagemBase64 = canvasAvatar.toDataURL('image/png');
    
    // Converte o buffer final de volta para Blob WAV para enviar ao SadTalker
    // (Função auxiliar simplificada para WAV)
    const wavBlob = await bufferParaWav(bufferFinal);
    
    statusEl.textContent = "🎬 Enviando para SadTalker...";
    const videoObj = await gerarVideoSadTalker(imagemBase64, wavBlob);
    
    if (!vivo()) return;
    
    // 4. TOCAR TUDO JUNTO
    if (videoObj) {
        await tocarGravacaoIA({ ...dadosGravacao, videoEl: videoObj.el }, roteiro);
    } else {
        // Fallback sem vídeo
        await tocarGravacaoIA(dadosGravacao, roteiro);
    }
    
  } catch (e) {
    console.error(e);
    statusEl.textContent = "Erro: " + e.message;
  } finally {
    estado.processandoIA = false;
    if (vivo()) pararDuelo('Duelo encerrado.');
  }
}

// Helper para converter AudioBuffer para Blob WAV (necessário para API)
async function bufferParaWav(buffer) {
    const taxa = buffer.sampleRate;
    const x = buffer.getChannelData(0);
    const v = new DataView(new ArrayBuffer(44 + x.length * 2));
    const txt = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    txt(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); txt(8, 'WAVEfmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, taxa, true); v.setUint32(28, taxa * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    txt(36, 'data'); v.setUint32(40, x.length * 2, true);
    x.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
    return new Blob([v], { type: 'audio/wav' });
}

function pararDuelo(msg = 'Parado.') {
  estado.turno++; estado.rodando = false; estado.quem = null; estado.legenda = '';
  pararFalaAtual(); pararFalaAtual = () => {};
  estado.abertura = 0;
  $('#btnPlay').disabled = false; $('#btnStop').disabled = true;
  statusEl.textContent = msg;
}

// ---------- Interface e Inicialização ----------
// Removida lógica de microfone/gravação local complexa, substituída pelo fluxo automático acima.

$('#btnPlay').addEventListener('click', iniciarDuelo);
$('#btnStop').addEventListener('click', () => pararDuelo());

// Upload de imagem personalizada (mantido)
$('#inpImagem').addEventListener('change', async e => {
  const arq = e.target.files[0];
  if (!arq) return;
  try {
    const bmp = await createImageBitmap(arq);
    const c = document.createElement('canvas'); c.width = c.height = 600;
    const lado = Math.min(bmp.width, bmp.height);
    c.getContext('2d').drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, 600, 600);
    Object.assign(avatares.convicta, { img: c, boca: { x: 300, y: 400, w: Number($('#rngBoca').value) } });
    statusEl.textContent = 'Avatar personalizado carregado.';
  } catch (err) {
    statusEl.textContent = err.message || 'Erro na imagem.';
  }
});

$('#rngBoca').addEventListener('input', e => { avatares.convicta.boca.w = Number(e.target.value); });

// Inicialização
atualizarPainel = () => { /* Placeholder para função removida */ };
requestAnimationFrame(quadro);

// Funções dummy para evitar erros de elementos HTML que podem não existir nesta versão simplificada
function atualizarPainel() {} 
