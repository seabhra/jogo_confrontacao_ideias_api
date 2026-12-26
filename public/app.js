/* Duelo da Realidade — diálogo automático com avatares animados.
   Guardrails: imagem do usuário (com consentimento) ou avatar fictício; animação estilizada
   com selo "sintética"; manchetes com fonte/hora; nada de voz imitando terceiros. */
"use strict";
const $ = s => document.querySelector(s);

const palco = $('#palco'), ctx = palco.getContext('2d');
const statusEl = $('#statusDebate');
const FRASE_PADRAO = 'As urnas não elegeram bolsonaristas!';
const COR = { convicta: '#ff3b5c', verificadora: '#22e08a' };

const estado = {
  rodando: false, turno: 0, quem: null, legenda: '', abertura: 0, // abertura da boca: 0..1
  marcando: false, gravando: false,
  audios: { abertura: null, replica: null } // { buffer, texto, url }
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
  verificadora: { ...avatarFicticio('#a86f4f', '#10101a', '#13654a'), nome: 'Pessoa Verificadora' }
};

// Efeito "fantoche": o queixo desce e revela o interior da boca.
function desenharAvatar(av, x, y, tam, aberto, ativo, cor) {
  const { img, boca } = av;
  const e = tam / 600;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath(); ctx.roundRect(0, 0, tam, tam, 28); ctx.clip();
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
    desenharAvatar(avatares[chave], x, 50 + (ativo ? piscar : 0), 420, ativo ? estado.abertura : 0, ativo, COR[chave]);
    ctx.fillStyle = COR[chave]; ctx.font = 'bold 26px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(avatares[chave].nome, x + 210, 510);
  }
  ctx.fillStyle = '#98a2c9'; ctx.font = '18px system-ui'; ctx.textAlign = 'right';
  ctx.fillText('ANIMAÇÃO SINTÉTICA', 1260, 28);
  if (estado.legenda) {
    ctx.fillStyle = '#000000b0'; ctx.fillRect(40, 535, 1200, 165);
    ctx.textAlign = 'center';
    if (estado.quem === 'convicta') {
      ctx.fillStyle = '#ffd23a'; ctx.font = 'bold 18px system-ui'; ctx.fillText('ALEGAÇÃO EM TESTE — NÃO É FATO VERIFICADO', 640, 560);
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

// ---------- Fala ----------
let audioCtx;
function contextoAudio() {
  audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

let pararFalaAtual = () => {};

function tocarGravacao(buffer) {
  return new Promise(resolve => {
    const ac = contextoAudio();
    const src = ac.createBufferSource(), an = ac.createAnalyser();
    an.fftSize = 512; src.buffer = buffer;
    src.connect(an); an.connect(ac.destination);
    const dados = new Uint8Array(an.fftSize);
    let id;
    const medir = () => {
      an.getByteTimeDomainData(dados);
      let soma = 0;
      for (const v of dados) soma += ((v - 128) / 128) ** 2;
      const alvo = Math.min(1, Math.sqrt(soma / dados.length) * 6);
      estado.abertura += (alvo - estado.abertura) * 0.5;
      id = requestAnimationFrame(medir);
    };
    src.onended = () => { cancelAnimationFrame(id); estado.abertura = 0; resolve(); };
    pararFalaAtual = () => src.stop();
    medir(); src.start();
  });
}

// A voz sintética não expõe o áudio, então a boca segue um ritmo silábico simulado.
function falarSintetico(texto, chave) {
  return new Promise(resolve => {
    let fim = false, id, vigia;
    const u = 'speechSynthesis' in window ? new SpeechSynthesisUtterance(texto) : null;
    const animar = t => {
      estado.abertura = Math.abs(Math.sin(t / 85)) * (0.45 + 0.55 * Math.abs(Math.sin(t / 310)));
      id = requestAnimationFrame(animar);
    };
    const terminar = () => {
      if (fim) return;
      fim = true; cancelAnimationFrame(id); clearTimeout(vigia); estado.abertura = 0; resolve();
    };
    pararFalaAtual = () => { if (u) speechSynthesis.cancel(); terminar(); };
    id = requestAnimationFrame(animar);
    if (!u) { vigia = setTimeout(terminar, 60 * texto.length + 600); return; } // só legenda
    u.lang = 'pt-BR';
    u.pitch = chave === 'convicta' ? 0.8 : 1.15;
    const voz = speechSynthesis.getVoices().find(v => /pt[-_]BR/i.test(v.lang));
    if (voz) u.voice = voz;
    u.onend = terminar;
    // sem voz disponível, mantém a legenda pelo tempo de leitura
    u.onerror = () => { if (!fim) { clearTimeout(vigia); vigia = setTimeout(terminar, 60 * texto.length + 600); } };
    window._fala = u; // evita que o navegador descarte o objeto antes do onend
    vigia = setTimeout(terminar, 110 * texto.length + 4000); // se o onend não vier
    speechSynthesis.speak(u);
  });
}

// ---------- Roteiro ----------
const primeiro = (o, ...chaves) => chaves.map(k => o?.[k]).find(Boolean);

// Aceita os formatos mais comuns de /api/news; ajuste aqui se o seu for diferente.
function normalizarNoticias(j) {
  const lista = Array.isArray(j) ? j : primeiro(j, 'itens', 'items', 'articles', 'noticias', 'resultados') || [];
  return lista.map(n => {
    const fonte = primeiro(n, 'fonte', 'source', 'veiculo');
    const data = new Date(primeiro(n, 'data', 'hora', 'publishedAt', 'pubDate', 'date'));
    return {
      titulo: primeiro(n, 'titulo', 'title'),
      fonte: typeof fonte === 'string' ? fonte : fonte?.name,
      url: primeiro(n, 'url', 'link'),
      quando: isNaN(data) ? null : data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    };
  }).filter(n => n.titulo && n.fonte && n.quando);
}

function mostrarFontes(lista) {
  const ul = $('#listaFontes'); ul.replaceChildren();
  for (const n of lista) {
    const li = document.createElement('li');
    const seguro = /^https?:\/\//i.test(n.url || '');
    const el = document.createElement(seguro ? 'a' : 'span');
    if (seguro) { el.href = n.url; el.target = '_blank'; el.rel = 'noopener noreferrer'; }
    el.textContent = `${n.fonte} · ${n.quando} — ${n.titulo}`;
    li.append(el); ul.append(li);
  }
}

async function montarRoteiro(frase) {
  let noticias = [];
  try {
    if (typeof LIVE !== 'undefined') noticias = normalizarNoticias(await LIVE.news(frase.slice(0, 120), 8)).slice(0, 3);
  } catch (e) { console.warn('API de notícias indisponível:', e.message); }

  const verif = [];
  const fontes = [...noticias];
  if (frase === FRASE_PADRAO) {
    verif.push('Vamos aos dados. O PL, partido de Bolsonaro, elegeu 99 deputados federais em 2022, a maior bancada da Câmara. A frase não se sustenta.');
    verif.push('Em 2026, segundo a CNN Brasil, na apuração de 5 de outubro, o PL elegeu 121 deputados.');
    fontes.push(
      { fonte: 'Agência Brasil', quando: '03/10/2022', titulo: 'PL elege 99 deputados federais', url: 'https://agenciabrasil.ebc.com.br/radioagencia-nacional/politica/audio/2022-10/pl-elege-99-deputados-federais-e-se-torna-maior-bancada-da-camara' },
      { fonte: 'CNN Brasil', quando: '05/10/2026', titulo: 'Bancadas dos partidos na Câmara', url: 'https://www.cnnbrasil.com.br/eleicoes/bancada-partidos-camara/' });
  }
  if (noticias.length) {
    verif.push('Manchetes relacionadas que encontrei agora:');
    noticias.forEach(n => verif.push(`${n.fonte}, em ${n.quando}: ${n.titulo}.`));
    verif.push('Manchete não é prova. Abra a fonte e confira.');
  } else if (!verif.length) {
    verif.push('Não encontrei fontes para essa alegação agora. Sem fonte, não posso confirmar nem desmentir.');
  }
  mostrarFontes(fontes);

  const { abertura, replica } = estado.audios;
  return [
    { quem: 'convicta', texto: abertura?.texto || frase, audio: abertura?.buffer },
    ...verif.map(texto => ({ quem: 'verificadora', texto })),
    { quem: 'convicta', texto: replica?.texto || (replica ? '(sua réplica gravada)' : 'Eu ainda tenho dúvidas. Onde posso conferir isso?'), audio: replica?.buffer },
    { quem: 'verificadora', texto: 'Confira na fonte primária: Tribunal Superior Eleitoral e Câmara dos Deputados. Compare a data e o contexto antes de compartilhar.' }
  ];
}

// ---------- Reprodução automática ----------
const espera = ms => new Promise(r => setTimeout(r, ms));

async function iniciarDuelo() {
  const meu = ++estado.turno;
  const vivo = () => meu === estado.turno;
  estado.rodando = true;
  $('#btnPlay').disabled = true; $('#btnStop').disabled = false;
  contextoAudio();
  do {
    statusEl.textContent = 'Buscando fontes…';
    const roteiro = await montarRoteiro($('#inpFrase').value.trim() || FRASE_PADRAO);
    if (!vivo()) return;
    for (const fala of roteiro) {
      estado.quem = fala.quem; estado.legenda = fala.texto; estado.inicioFala = performance.now();
      statusEl.textContent = `${avatares[fala.quem].nome} está falando…`;
      await (fala.audio ? tocarGravacao(fala.audio) : falarSintetico(fala.texto, fala.quem));
      if (!vivo()) return;
      await espera(500);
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

// ---------- Gravação ----------
let pararGravacao = null;

async function gravar(box) {
  const btn = box.querySelector('.gravar');
  if (pararGravacao) { pararGravacao(); return; }
  if (estado.gravando) return;
  estado.gravando = true;
  pararDuelo('Preparando o microfone…');
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Gravação indisponível. Use HTTPS ou localhost num navegador atual.');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream), pedacos = [];
    let texto = '', sr = null;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      sr = new SR(); sr.lang = 'pt-BR'; sr.continuous = true;
      sr.onresult = e => { texto = Array.from(e.results, r => r[0].transcript).join(' ').trim(); };
      sr.onerror = e => console.warn('Legenda automática:', e.error);
      try { sr.start(); } catch (e) { console.warn(e); }
    }
    rec.ondataavailable = e => pedacos.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      await espera(600); // tempo para a última transcrição chegar
      try {
        const blob = new Blob(pedacos, { type: rec.mimeType });
        const buffer = await contextoAudio().decodeAudioData(await blob.arrayBuffer());
        const antigo = estado.audios[box.dataset.slot];
        if (antigo) URL.revokeObjectURL(antigo.url);
        const url = URL.createObjectURL(blob);
        estado.audios[box.dataset.slot] = { buffer, texto, url };
        const player = box.querySelector('audio'), link = box.querySelector('.baixar');
        player.src = url; player.hidden = false;
        link.href = url; link.download = `${box.dataset.slot}.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`; link.hidden = false;
        statusEl.textContent = '✅ Gravação pronta. Ela entra no duelo.';
      } catch (e) {
        console.error(e); statusEl.textContent = 'Não consegui ler o áudio gravado. Tente de novo.';
      }
      btn.textContent = '🎤 Regravar'; btn.classList.remove('gravando');
      estado.gravando = false; $('#btnPlay').disabled = false;
    };
    rec.start();
    $('#btnPlay').disabled = true;
    btn.textContent = '■ Terminar'; btn.classList.add('gravando');
    statusEl.textContent = '🔴 Gravando…';
    pararGravacao = () => { pararGravacao = null; sr?.stop(); rec.stop(); };
  } catch (e) {
    estado.gravando = false;
    statusEl.textContent = e.name === 'NotAllowedError' ? '🚫 Permissão do microfone negada.' : e.message;
  }
}

// ---------- Imagem ----------
$('#chkConsent').addEventListener('change', e => {
  $('#inpImagem').disabled = !e.target.checked;
  if (!e.target.checked) usarAvatarPadrao();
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
$('#btnStop').addEventListener('click', () => pararDuelo());
$('#btnAvatarPadrao').addEventListener('click', usarAvatarPadrao);
document.querySelectorAll('.gravador').forEach(box => box.querySelector('.gravar').addEventListener('click', () => gravar(box)));
window.speechSynthesis?.getVoices();
window.addEventListener('pagehide', () => window.speechSynthesis?.cancel());
requestAnimationFrame(quadro);
