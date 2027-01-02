
/* Duelo da Realidade — VoxCPM2 + SadTalker
   Uma única voz de referência para as duas personagens.
   Imagens: avatar fictício ou imagem autorizada pelo usuário.
   Download final: MP4 com áudio e vídeo.
*/
"use strict";

const $ = s => document.querySelector(s);

const palco = $('#palco');
const ctx = palco.getContext('2d');
const statusEl = $('#statusDebate');

const COR = {
  convicta: '#ff3b5c',
  verificadora: '#22e08a'
};

const estado = {
  rodando: false,
  turno: 0,
  quem: null,
  legenda: '',
  abertura: 0,
  inicioFala: 0,
  processandoIA: false,
  referenciaVoz: null,
  referenciaWav: null,
  referenciaBase64: null,
  gravacao: null
};

let video = null;
let audioCtx;
let mediaRecorder = null;
let streamMicrofone = null;
let partesGravacao = [];
let urlPreview = null;
let urlDownload = null;

let pararFalaAtual = () => {};

// ---------- AVATARES ----------

function avatarFicticio(pele, cabelo, roupa) {
  const c = document.createElement('canvas');
  c.width = c.height = 600;

  const g = c.getContext('2d');

  const oval = (x, y, rx, ry, cor) => {
    g.fillStyle = cor;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  };

  g.fillStyle = '#1b2344';
  g.fillRect(0, 0, 600, 600);

  oval(300, 640, 250, 180, roupa);
  oval(300, 255, 185, 205, cabelo);
  oval(300, 300, 155, 190, pele);
  oval(300, 150, 160, 75, cabelo);

  [235, 365].forEach(x => {
    oval(x, 270, 28, 17, '#fff');
    oval(x, 272, 11, 12, '#1a1020');
  });

  g.strokeStyle = cabelo;
  g.lineWidth = 11;
  g.lineCap = 'round';

  [235, 365].forEach(x => {
    g.beginPath();
    g.moveTo(x - 32, 235);
    g.lineTo(x + 32, 232);
    g.stroke();
  });

  g.strokeStyle = '#00000040';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(302, 290);
  g.lineTo(288, 342);
  g.lineTo(312, 345);
  g.stroke();

  g.strokeStyle = '#8d3b45';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(252, 400);
  g.lineTo(348, 400);
  g.stroke();

  return {
    img: c,
    boca: { x: 300, y: 402, w: 100 }
  };
}



const avatarConvicta = avatarFicticio(
  '#d9a27d',
  '#2a1a14',
  '#7a2336'
);

const avatarVerificadora = avatarFicticio(
  '#bd8565',
  '#211c35',
  '#176b57'
);

const avatares = {
  convicta: {
    ...avatarConvicta,
    boca: { ...avatarConvicta.boca },
    nome: 'PESSOA CONVICTA'
  },

  verificadora: {
    ...avatarVerificadora,
    boca: { ...avatarVerificadora.boca },
    nome: 'PESSOA VERIFICADORA'
  }
};



// ---------- DESENHO DOS AVATARES ----------

function desenharAvatar(av, x, y, tam, aberto, ativo, cor, espelhar) {
  const { img, boca } = av;
  const e = tam / 600;

  ctx.save();
  ctx.translate(x, y);

  ctx.beginPath();
  ctx.roundRect(0, 0, tam, tam, 28);
  ctx.clip();

  if (espelhar) {
    ctx.translate(tam, 0);
    ctx.scale(-1, 1);
  }

  ctx.scale(e, e);
  ctx.drawImage(img, 0, 0, 600, 600);

  if (aberto > 0.04) {
    const d = aberto * boca.w * 0.32;
    const meia = boca.w / 2;

    ctx.fillStyle = '#22080b';
    ctx.beginPath();
    ctx.ellipse(
      boca.x,
      boca.y + d / 2,
      meia,
      d / 2 + 2,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.save();
    ctx.translate(0, d);

    ctx.beginPath();
    ctx.moveTo(boca.x - meia, boca.y);
    ctx.quadraticCurveTo(
      boca.x,
      boca.y + d * 0.15,
      boca.x + meia,
      boca.y
    );

    ctx.bezierCurveTo(
      boca.x + meia * 1.1,
      boca.y + boca.w,
      boca.x - meia * 1.1,
      boca.y + boca.w,
      boca.x - meia,
      boca.y
    );

    ctx.clip();
    ctx.drawImage(img, 0, 0, 600, 600);
    ctx.restore();
  }

  ctx.restore();

  ctx.lineWidth = ativo ? 10 : 2;
  ctx.strokeStyle = ativo ? cor : '#2b3558';

  ctx.beginPath();
  ctx.roundRect(x, y, tam, tam, 28);
  ctx.stroke();
}

function quebrarLinhas(texto, largura) {
  const linhas = [''];

  for (const p of texto.split(/\s+/)) {
    const i = linhas.length - 1;
    const tentativa = (linhas[i] + ' ' + p).trim();

    if (ctx.measureText(tentativa).width <= largura || !linhas[i]) {
      linhas[i] = tentativa;
    } else {
      linhas.push(p);
    }
  }

  return linhas;
}


function quadro(t) {
  // FUNDO DO PALCO
  const fundo = ctx.createLinearGradient(0, 0, 1280, 720);
  fundo.addColorStop(0, '#101329');
  fundo.addColorStop(0.5, '#080d20');
  fundo.addColorStop(1, '#101329');

  ctx.fillStyle = fundo;
  ctx.fillRect(0, 0, 1280, 720);

  // DIVISÃO CENTRAL
  ctx.fillStyle = '#ffffff10';
  ctx.fillRect(636, 65, 2, 440);

  // IDENTIFICAÇÃO DAS DUAS ÁREAS
  const personagens = [
    {
      chave: 'convicta',
      x: 100,
      cor: COR.convicta,
      titulo: 'CONVICÇÃO'
    },
    {
      chave: 'verificadora',
      x: 760,
      cor: COR.verificadora,
      titulo: 'VERIFICAÇÃO'
    }
  ];

  const piscar = estado.rodando
    ? Math.sin(t / 400) * 3
    : 0;

  for (const p of personagens) {
    const ativo = estado.quem === p.chave;
    const av = avatares[p.chave];

    // IDENTIFICAÇÃO SUPERIOR
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px system-ui';
    ctx.fillStyle = p.cor;

    ctx.fillText(
      p.titulo,
      p.x + 210,
      35
    );

    // DESTAQUE DA PERSONAGEM ATIVA
    if (ativo) {
      ctx.save();
      ctx.shadowColor = p.cor;
      ctx.shadowBlur = 25;
      ctx.strokeStyle = p.cor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(p.x - 12, 43, 444, 444, 32);
      ctx.stroke();
      ctx.restore();
    }

    let avRender = av;

    if (video && ativo && !video.el.paused) {
      recortar(video.el, video.quadro);

      avRender = {
        img: video.quadro,
        boca: av.boca
      };
    }

    // AVATAR
    desenharAvatar(
      avRender,
      p.x,
      55 + (ativo && !video ? piscar : 0),
      420,
      ativo && !video ? estado.abertura : 0,
      ativo,
      p.cor,
      p.chave === 'verificadora'
    );

    // NOME
    ctx.fillStyle = p.cor;
    ctx.font = 'bold 24px system-ui';
    ctx.textAlign = 'center';

    ctx.fillText(
      av.nome,
      p.x + 210,
      515
    );

    // INDICADOR DE FALA
    if (ativo) {
      ctx.fillStyle = p.cor;
      ctx.font = 'bold 15px system-ui';

      ctx.fillText(
        '● FALANDO',
        p.x + 210,
        535
      );
    }
  }

  // AVISO DE ENCENAÇÃO
  ctx.fillStyle = '#98a2c9';
  ctx.font = '14px system-ui';
  ctx.textAlign = 'right';

  ctx.fillText(
    'ENCENAÇÃO · VOZ E VÍDEO SINTÉTICOS (IA)',
    1260,
    25
  );

  // LEGENDA
  if (estado.legenda) {
    ctx.fillStyle = '#050817';
    ctx.globalAlpha = 0.94;
    ctx.beginPath();
    ctx.roundRect(35, 555, 1210, 145, 16);
    ctx.fill();
    ctx.globalAlpha = 1;

    const corLegenda =
      estado.quem === 'convicta'
        ? COR.convicta
        : COR.verificadora;

    ctx.fillStyle = corLegenda;
    ctx.fillRect(55, 575, 5, 105);

    ctx.textAlign = 'center';
    ctx.font = 'bold 17px system-ui';

    ctx.fillText(
      estado.quem
        ? avatares[estado.quem].nome
        : 'DIÁLOGO',
      640,
      583
    );

    ctx.fillStyle = '#eef1ff';
    ctx.font = '24px system-ui';

    const linhas = quebrarLinhas(
      estado.legenda,
      1110
    );

    const paginas = Math.ceil(linhas.length / 3);

    const pag = Math.min(
      paginas - 1,
      Math.floor((t - estado.inicioFala) / 5500)
    );

    linhas
      .slice(pag * 3, pag * 3 + 3)
      .forEach((linha, i) => {
        ctx.fillText(
          linha,
          640,
          615 + i * 29
        );
      });
  }

  requestAnimationFrame(quadro);
}

// ---------- VÍDEO / SADTALKER ----------

function recortar(el, destino) {
  const lado = Math.min(el.videoWidth, el.videoHeight);

  destino.getContext('2d').drawImage(
    el,
    (el.videoWidth - lado) / 2,
    (el.videoHeight - lado) / 2,
    lado,
    lado,
    0,
    0,
    600,
    600
  );
}

function removerVideo() {
  if (!video) return;

  video.el.pause();

  if (video.el.src) {
    URL.revokeObjectURL(video.el.src);
  }

  video = null;
}

async function carregarVideoBlob(blob) {
  const el = document.createElement('video');

  el.playsInline = true;
  el.preload = 'auto';
  el.muted = false;
  el.src = URL.createObjectURL(blob);

  await new Promise((ok, erro) => {
    el.onloadeddata = ok;
    el.onerror = erro;
  });

  const tela = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 600;
    return c;
  };

  const parado = tela();
  recortar(el, parado);

  removerVideo();

  video = {
    el,
    quadro: tela(),
    parado,
    blob
  };

  return video;
}

async function gerarVideoSadTalker(imagemBase64, audioBlob) {
  statusEl.textContent = '🎬 Gerando vídeo com SadTalker...';

  const audioBase64 = await blobParaBase64(audioBlob);

  try {
    const respInit = await fetch('/api/ia/video', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        imagem: imagemBase64,
        audioUrl: audioBase64
      })
    });

    if (!respInit.ok) {
      throw new Error('Falha ao iniciar SadTalker.');
    }

    const { id } = await respInit.json();

    if (!id) {
      throw new Error('A API não retornou o identificador do vídeo.');
    }

    let tentativas = 0;

    while (tentativas < 40) {
      await espera(3000);

      const respCheck = await fetch(
        `/api/ia/video?id=${encodeURIComponent(id)}`
      );

      if (!respCheck.ok) {
        tentativas++;
        continue;
      }

      const resultado = await respCheck.json();

      if (
        resultado.status === 'completed' &&
        resultado.videoUrl
      ) {
        const videoResp = await fetch(resultado.videoUrl);

        if (!videoResp.ok) {
          throw new Error('Não foi possível baixar o vídeo.');
        }

        const videoBlob = await videoResp.blob();

        // Verifica a assinatura do formato MP4.
        const cabecalho = new Uint8Array(
          await videoBlob.slice(0, 12).arrayBuffer()
        );

        const assinaturaMP4 =
          cabecalho.length >= 8 &&
          String.fromCharCode(...cabecalho.slice(4, 8)) === 'ftyp';

        if (!assinaturaMP4) {
          throw new Error(
            'O arquivo retornado pelo SadTalker não foi reconhecido como MP4.'
          );
        }

        const mp4Blob = new Blob([videoBlob], {
          type: 'video/mp4'
        });

        return await carregarVideoBlob(mp4Blob);
      }

      if (resultado.status === 'failed') {
        throw new Error('Falha no processamento do vídeo.');
      }

      tentativas++;

      statusEl.textContent =
        `⏳ Processando vídeo... (${tentativas})`;
    }

    throw new Error('Tempo limite excedido para geração do vídeo.');

  } catch (e) {
    console.error(e);

    statusEl.textContent =
      '⚠️ Erro na geração do MP4: ' + e.message;

    return null;
  }
}

// ---------- ÁUDIO ----------

function contextoAudio() {
  audioCtx ||= new (
    window.AudioContext ||
    window.webkitAudioContext
  )();

  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  return audioCtx;
}

// ---------- CONVERSÃO PARA WAV ----------

async function bufferParaWav(buffer) {
  const taxa = buffer.sampleRate;
  const x = buffer.getChannelData(0);

  const v = new DataView(
    new ArrayBuffer(44 + x.length * 2)
  );

  const txt = (o, t) => {
    [...t].forEach((c, i) => {
      v.setUint8(o + i, c.charCodeAt(0));
    });
  };

  txt(0, 'RIFF');
  v.setUint32(4, 36 + x.length * 2, true);
  txt(8, 'WAVEfmt ');

  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true);
  v.setUint32(28, taxa * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);

  txt(36, 'data');
  v.setUint32(40, x.length * 2, true);

  x.forEach((s, i) => {
    const amostra = Math.max(-1, Math.min(1, s));

    v.setInt16(
      44 + i * 2,
      amostra < 0 ? amostra * 32768 : amostra * 32767,
      true
    );
  });

  return new Blob([v], {
    type: 'audio/wav'
  });
}

async function blobParaBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const resultado = reader.result;
      resolve(resultado.split(',')[1]);
    };

    reader.onerror = () => {
      reject(new Error('Erro ao converter áudio.'));
    };

    reader.readAsDataURL(blob);
  });
}

// ---------- GRAVAÇÃO DA VOZ DE REFERÊNCIA ----------

function liberarMicrofone() {
  if (streamMicrofone) {
    streamMicrofone.getTracks().forEach(track => {
      track.stop();
    });

    streamMicrofone = null;
  }
}

async function iniciarGravacaoVoz() {
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Microfone indisponível. Utilize HTTPS ou localhost.'
      );
    }

    streamMicrofone = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });

    const tipos = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus'
    ];

    const tipo = tipos.find(t =>
      MediaRecorder.isTypeSupported(t)
    );

    mediaRecorder = tipo
      ? new MediaRecorder(streamMicrofone, { mimeType: tipo })
      : new MediaRecorder(streamMicrofone);

    partesGravacao = [];

    mediaRecorder.ondataavailable = evento => {
      if (evento.data.size > 0) {
        partesGravacao.push(evento.data);
      }
    };

    mediaRecorder.onerror = evento => {
      liberarMicrofone();
      console.log('Diagnóstico da gravação:', {
  blocos: partesGravacao.length,
  tamanho: partesGravacao.reduce((total, parte) => total + parte.size, 0),
  mimeType: mediaRecorder?.mimeType
});

      $('#statusGravacao').textContent =
        'Erro durante a gravação do microfone.';

      console.error(evento.error);
    };

    mediaRecorder.onstop = finalizarGravacaoVoz;

    mediaRecorder.start();

    $('#btnGravar').textContent = '⏹ Parar gravação';

    $('#statusGravacao').textContent =
      '🔴 Gravando... Fale naturalmente e depois clique para parar.';

  } catch (erro) {
    liberarMicrofone();

    $('#statusGravacao').textContent =
      erro.message || 'Não foi possível acessar o microfone.';
  }
}

function pararGravacaoVoz() {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
  }
}

async function finalizarGravacaoVoz() {
  liberarMicrofone();

  $('#btnGravar').textContent = '🎤 Gravar novamente';

  try {
    const gravacao = new Blob(partesGravacao, {
      type: mediaRecorder.mimeType || 'audio/webm'
    });

    if (!gravacao.size) {
      throw new Error('A gravação ficou vazia.');
    }

    $('#statusGravacao').textContent =
      'Preparando sua voz para o VoxCPM2...';

    const ac = contextoAudio();

    const arrayBuffer = await gravacao.arrayBuffer();

    const audioDecodificado = await ac.decodeAudioData(
      arrayBuffer.slice(0)
    );

    if (audioDecodificado.duration < 2) {
      throw new Error(
        'Grave pelo menos 5 segundos de voz para obter uma boa referência.'
      );
    }

    estado.referenciaWav = await bufferParaWav(
      audioDecodificado
    );

    estado.referenciaVoz = gravacao;

    estado.referenciaBase64 = await blobParaBase64(
      estado.referenciaWav
    );

    if (urlPreview) {
      URL.revokeObjectURL(urlPreview);
    }

    urlPreview = URL.createObjectURL(gravacao);

    const preview = $('#previewVoz');
    preview.src = urlPreview;
    preview.hidden = false;

    $('#btnRefazer').hidden = false;

    $('#statusGravacao').textContent =
      '✓ Voz de referência preparada. Será usada nas duas personagens.';

  } catch (erro) {
    estado.referenciaVoz = null;
    estado.referenciaWav = null;
    estado.referenciaBase64 = null;

    $('#statusGravacao').textContent =
      '⚠️ ' + erro.message;

    console.error(erro);
  }
}

function refazerGravacao() {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
  }

  estado.referenciaVoz = null;
  estado.referenciaWav = null;
  estado.referenciaBase64 = null;

  $('#previewVoz').hidden = true;
  $('#previewVoz').removeAttribute('src');
  $('#btnRefazer').hidden = true;

  if (urlPreview) {
    URL.revokeObjectURL(urlPreview);
    urlPreview = null;
  }

  $('#statusGravacao').textContent =
    'Grave de 5 a 15 segundos falando naturalmente.';

  $('#btnGravar').textContent = '🎤 Gravar minha voz';
}

// ---------- VOXCPM2 ----------

async function gerarAudioVoxCPM(texto) {
  if (!estado.referenciaBase64) {
    throw new Error('Grave sua voz antes de iniciar o duelo.');
  }

  statusEl.textContent = '🔊 Gerando voz com VoxCPM2...';

  const resposta = await fetch('/api/ia/voz', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      texto,
      referencia_base64: estado.referenciaBase64,
      mime: 'audio/wav'
    })
  });

  if (!resposta.ok) {
    let detalhe = 'Erro na API de voz.';

    try {
      const dados = await resposta.json();
      detalhe = dados.detalhe || dados.erro || detalhe;
    } catch (_) {}

    throw new Error(detalhe);
  }

  const audioBlob = await resposta.blob();

  if (!audioBlob.size) {
    throw new Error('O VoxCPM2 retornou um áudio vazio.');
  }

  return audioBlob;
}

// ---------- REPRODUÇÃO ----------

function tocarGravacaoIA({ buffer, marcas, videoEl }, falas) {
  return new Promise((resolve, reject) => {
    const ac = contextoAudio();
    const src = ac.createBufferSource();

    src.buffer = buffer;
    src.connect(ac.destination);

    if (videoEl) {
      videoEl.currentTime = 0;

      videoEl.play().catch(e => {
        console.warn('Erro ao reproduzir vídeo:', e);
      });
    }

    let id;
    let atual = -1;
    let inicio;

    const medir = () => {
      const t = ac.currentTime - inicio;

      let i = 0;

      while (
        i + 1 < marcas.length &&
        t >= marcas[i + 1]
      ) {
        i++;
      }

      if (i !== atual) {
        atual = i;

        if (falas[i]) {
          mostrarFala(falas[i]);

          statusEl.textContent =
            `${avatares[falas[i].quem].nome} está falando...`;
        }
      }

      if (!videoEl || videoEl.paused) {
        estado.abertura = Math.abs(Math.sin(t * 10)) * 0.8;
      }

      id = requestAnimationFrame(medir);
    };

    src.onended = () => {
      cancelAnimationFrame(id);
      estado.abertura = 0;

      if (videoEl) {
        videoEl.pause();
      }

      resolve();
    };

    src.onerror = erro => {
      cancelAnimationFrame(id);
      reject(erro);
    };

    pararFalaAtual = () => {
      try {
        src.stop();
      } catch (_) {}

      if (videoEl) {
        videoEl.pause();
      }
    };

    src.start();

    inicio = ac.currentTime;
    medir();
  });
}

function mostrarFala(fala) {
  estado.quem = fala.quem;
  estado.legenda = fala.texto;
  estado.inicioFala = performance.now();
}

// ---------- ROTEIRO ----------

function lerRoteiro() {
  const falas = [];

  let quem = null;
  let partes = [];

  const fechar = () => {
    const texto = partes.join(' ').trim();
    partes = [];

    if (quem && texto) {
      falas.push({ quem, texto });
    }
  };

  const rawText =
    $('#inpRoteiro').value ||
    'convicta: As urnas foram fraudadas.\nverificadora: Os dados mostram o contrário.';

  for (const linha of rawText.split('\n')) {
    const m = linha.trim().match(
      /^(?:pessoa\s+)?(convicta|verificadora)\s*(?::\s*(.*))?$/i
    );

    if (m) {
      fechar();
      quem = m[1].toLowerCase();

      if (m[2]) {
        partes.push(m[2]);
      }
    } else if (linha.trim()) {
      partes.push(linha.trim());
    }
  }

  fechar();

  return falas;
}

// ---------- DOWNLOAD MP4 ----------

function disponibilizarDownloadVideo(blob) {
  const link = $('#baixar');

  if (!blob || !blob.size) {
    throw new Error('Arquivo MP4 vazio ou inválido.');
  }

  if (urlDownload) {
    URL.revokeObjectURL(urlDownload);
    urlDownload = null;
  }

  urlDownload = URL.createObjectURL(blob);

  link.href = urlDownload;
  link.download = 'duelo-da-realidade.mp4';
  link.textContent = '⬇ Baixar vídeo completo (MP4)';
  link.hidden = false;
}

// ---------- EXECUÇÃO DO DUELO ----------

const espera = ms => new Promise(r => setTimeout(r, ms));

async function iniciarDuelo() {
  if (estado.processandoIA) return;

  if (!estado.referenciaBase64) {
    statusEl.textContent =
      '⚠️ Primeiro grave sua voz de referência.';
    return;
  }

  estado.processandoIA = true;

  const meu = ++estado.turno;
  const vivo = () => meu === estado.turno;

  estado.rodando = true;

  $('#btnPlay').disabled = true;
  $('#btnStop').disabled = false;

  // Oculta o MP4 anterior enquanto o novo é produzido.
  $('#baixar').hidden = true;

  contextoAudio();

  try {
    const roteiro = lerRoteiro();

    if (!roteiro.length) {
      throw new Error('Roteiro vazio.');
    }

    const audiosGerados = [];
    const marcasTempo = [0];

    let tempoAcumulado = 0;

    // 1. GERAR TODAS AS FALAS COM A MESMA VOZ

    for (let i = 0; i < roteiro.length; i++) {
      if (!vivo()) return;

      const fala = roteiro[i];

      statusEl.textContent =
        `Gerando voz ${i + 1}/${roteiro.length}...`;

      const blob = await gerarAudioVoxCPM(fala.texto);

      if (!vivo()) return;

      const ac = contextoAudio();

      const arrayBuf = await blob.arrayBuffer();

      const decoded = await ac.decodeAudioData(arrayBuf);

      audiosGerados.push(decoded);

      tempoAcumulado += decoded.duration;
      marcasTempo.push(tempoAcumulado);
    }

    if (!vivo()) return;

    // 2. CONCATENAR OS ÁUDIOS

    const sampleRate = audiosGerados[0].sampleRate;

    const totalLength = audiosGerados.reduce(
      (acc, buf) => acc + buf.length,
      0
    );

    const bufferFinal = contextoAudio().createBuffer(
      1,
      totalLength,
      sampleRate
    );

    let offset = 0;

    for (const buf of audiosGerados) {
      const canal = buf.getChannelData(0);

      bufferFinal.copyToChannel(
        canal,
        0,
        offset
      );

      offset += buf.length;
    }

    const dadosGravacao = {
      buffer: bufferFinal,
      marcas: marcasTempo.slice(0, -1),
      roteiro: JSON.stringify(roteiro)
    };

    // 3. GERAR WAV INTERMEDIÁRIO PARA O SADTALKER

    const wavBlob = await bufferParaWav(bufferFinal);

    // O WAV é utilizado internamente.
    // O usuário receberá somente o MP4 final.
    $('#baixar').hidden = true;

    if (!vivo()) return;

    // 4. GERAR VÍDEO SADTALKER

    const canvasAvatar = avatares.convicta.img;
    const imagemBase64 = canvasAvatar.toDataURL('image/png');

    const videoObj = await gerarVideoSadTalker(
      imagemBase64,
      wavBlob
    );

    if (!vivo()) return;

    // 5. DISPONIBILIZAR O MP4 FINAL

    if (videoObj && videoObj.blob) {
      disponibilizarDownloadVideo(videoObj.blob);

      statusEl.textContent =
        '✓ Vídeo MP4 gerado. Pronto para baixar.';
    } else {
      throw new Error(
        'O vídeo não foi gerado. Não foi possível disponibilizar o MP4.'
      );
    }

    // 6. REPRODUZIR O DIÁLOGO

    await tocarGravacaoIA(
      {
        ...dadosGravacao,
        videoEl: videoObj.el
      },
      roteiro
    );

  } catch (e) {
    console.error(e);
    statusEl.textContent = 'Erro: ' + e.message;

  } finally {
    estado.processandoIA = false;

    if (vivo()) {
      pararDuelo('Duelo encerrado.');
    }
  }
}

// ---------- PARAR DUELO ----------

function pararDuelo(msg = 'Parado.') {
  estado.turno++;
  estado.rodando = false;
  estado.quem = null;
  estado.legenda = '';

  pararFalaAtual();
  pararFalaAtual = () => {};

  estado.abertura = 0;

  $('#btnPlay').disabled = false;
  $('#btnStop').disabled = true;

  statusEl.textContent = msg;
}

// ---------- IMAGEM E CONSENTIMENTO ----------

$('#chkConsent').addEventListener('change', e => {
  const autorizado = e.target.checked;

  $('#inpImagem').disabled = !autorizado;
  $('#inpVideo').disabled = !autorizado;
});

$('#inpImagem').addEventListener('change', async e => {
  const arq = e.target.files[0];

  if (!arq) return;

  try {
    const bmp = await createImageBitmap(arq);

    const c = document.createElement('canvas');
    c.width = c.height = 600;

    const lado = Math.min(bmp.width, bmp.height);

    c.getContext('2d').drawImage(
      bmp,
      (bmp.width - lado) / 2,
      (bmp.height - lado) / 2,
      lado,
      lado,
      0,
      0,
      600,
      600
    );

    const boca = {
      x: 300,
      y: 400,
      w: Number($('#rngBoca').value)
    };

    // A mesma imagem será usada nas duas personagens.
    Object.assign(avatares.convicta, {
      img: c,
      boca: { ...boca }
    });

    Object.assign(avatares.verificadora, {
      img: c,
      boca: { ...boca }
    });

    statusEl.textContent =
      'Imagem autorizada carregada para as duas personagens.';

  } catch (err) {
    statusEl.textContent =
      err.message || 'Erro na imagem.';
  }
});

$('#rngBoca').addEventListener('input', e => {
  const largura = Number(e.target.value);

  avatares.convicta.boca.w = largura;
  avatares.verificadora.boca.w = largura;
});


$('#btnAvatarPadrao').addEventListener('click', () => {
  avatares.convicta.img = avatarConvicta.img;
  avatares.verificadora.img = avatarVerificadora.img;

  avatares.convicta.boca = { ...avatarConvicta.boca };
  avatares.verificadora.boca = { ...avatarVerificadora.boca };

  $('#rngBoca').value = 100;
  $('#inpImagem').value = '';

  statusEl.textContent =
    'Avatares fictícios originais restaurados.';
});


// ---------- EVENTOS DA INTERFACE ----------

$('#btnGravar').addEventListener('click', () => {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    pararGravacaoVoz();
  } else {
    iniciarGravacaoVoz();
  }
});

$('#btnRefazer').addEventListener('click', refazerGravacao);

$('#btnPlay').addEventListener('click', iniciarDuelo);

$('#btnStop').addEventListener('click', () => {
  pararDuelo();
});

// ---------- INICIALIZAÇÃO ----------

requestAnimationFrame(quadro);
