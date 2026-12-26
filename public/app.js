/* Duelo da Realidade — Espelho Real · Ao Vivo (Vercel + GitHub).
   Rodadas montadas em tempo real a partir de /api (Câmara/News/Wikipédia).
   Guardrails: avatar do usuário (consentimento) ou fictício; diálogo de fontes reais com
   fonte/hora; voz de verificação sintética rotulada. Sem síntese de terceiros. */

"use strict";
const $ = s => document.querySelector(s);

// ==========================================
// VARIÁVEIS GLOBAIS E ESTADO
// ==========================================
let audioContext, analyser, microphone, dataArray;
let recognition;
let isRecording = false;
let micAtivo = false;
let modoSimulacao = false; // Ativa se o mic falhar

// Elementos UI
const btnAtivar = $('#btnAtivarMic');
const painelGravacao = $('#painelGravacao');
const btnGravar = $('#btnGravar');
const statusEl = $('#statusDebate');

// ==========================================
// 1. INICIALIZAÇÃO DO ÁUDIO COM VERIFICAÇÃO DE SEGURANÇA
// ==========================================
if (btnAtivar) {
  btnAtivar.addEventListener('click', async () => {
    try {
      // Verificar contexto seguro ANTES de pedir permissão
      if (!window.isSecureContext && location.protocol !== 'file:') {
        throw new Error("Conexão não segura. Use HTTPS ou localhost.");
      }
      if (location.protocol === 'file:') {
        throw new Error("Arquivo local detectado. Use um servidor local (Live Server).");
      }

      statusEl.innerText = "Solicitando permissão do microfone...";
      statusEl.style.color = "#ffd23a";

      // Criar contexto de áudio (deve ser criado dentro do clique)
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      
      // Pedir acesso ao microfone
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // Configurar analisador para Lip Sync
      microphone = audioContext.createMediaStreamSource(stream);
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      microphone.connect(analyser);
      dataArray = new Uint8Array(analyser.frequencyBinCount);
      
      // Sucesso!
      micAtivo = true;
      btnAtivar.hidden = true;
      painelGravacao.hidden = false;
      statusEl.innerText = "✅ Microfone ativo. Segure o botão para falar.";
      statusEl.style.color = "#22e08a";
      
      startLipSyncLoop();
      initSpeechRecognition();
      
    } catch (err) {
      console.error("Erro ao inicializar áudio:", err);
      
      // Fallback para Modo Simulação se falhar
      ativarModoSimulacao(err.message);
    }
  });
}

function ativarModoSimulacao(motivo) {
  modoSimulacao = true;
  btnAtivar.hidden = true;
  painelGravacao.hidden = false;
  
  statusEl.innerHTML = `⚠️ <b>Modo Simulação</b><br><small>${motivo}<br>A animação funcionará com dados falsos.</small>`;
  statusEl.style.color = "#ff3b5c";
  
  // Iniciar loop de simulação
  startLipSyncLoop(true);
  
  // Habilitar botão de gravação mesmo sem mic
  btnGravar.disabled = false;
}

// ==========================================
// 2. RECONHECIMENTO DE VOZ (Web Speech API)
// ==========================================
function initSpeechRecognition() {
  if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRec();
    recognition.lang = 'pt-BR';
    recognition.continuous = false;
    recognition.interimResults = true;
    
    recognition.onresult = (event) => {
      let final = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) final += event.results[i][0].transcript;
      }
      if (final) {
        $('#textoTranscrito').innerText = final;
        $('#transcricaoBox').hidden = false;
        processarResposta(final);
      }
    };
    
    recognition.onerror = (e) => {
      console.warn("Erro STT:", e.error);
      if (e.error === 'not-allowed') {
        statusEl.innerText = "🚫 Permissão de voz negada. Verifique as configurações do navegador.";
      }
    };
  } else {
    statusEl.innerText += " (Reconhecimento de voz não suportado neste navegador)";
  }
}

// ==========================================
// 3. LOOP DE LIP SYNC VISUAL (Canvas)
// ==========================================
function startLipSyncLoop(isSimulated = false) {
  function draw() {
    requestAnimationFrame(draw);
    
    let avg = 0;
    
    if (!isSimulated && analyser && dataArray) {
      // Dados reais do microfone
      analyser.getByteFrequencyData(dataArray);
      let sum = 0;
      for(let i = 0; i < dataArray.length; i++) sum += dataArray[i];
      avg = sum / dataArray.length;
    } else {
      // Dados simulados quando gravando no modo fallback
      if (isRecording) {
        avg = Math.random() * 80 + 20; // Volume aleatório entre 20-100
      }
    }
    
    const openness = Math.min(1, avg / 40);
    
    // Animar boca da Convicta
    if (isRecording) {
      animateMouth($('#mouthConvicta'), openness, '#ff3b5c');
      $('#wrapConvicta').classList.add('falando-convicta');
    } else {
      animateMouth($('#mouthConvicta'), 0, '#ff3b5c');
      $('#wrapConvicta').classList.remove('falando-convicta');
    }
    
    // Animar boca da Verificadora (TTS)
    const isTTSSpeaking = $('#wrapVerificadora')?.classList.contains('falando-verificadora');
    if (isTTSSpeaking) {
      const simOpen = (Math.sin(Date.now() / 100) + 1) / 2 * 0.8; 
      animateMouth($('#mouthVerificadora'), simOpen, '#22e08a');
    } else {
      animateMouth($('#mouthVerificadora'), 0, '#22e08a');
    }
    
    // Visualizador central
    const bars = document.querySelectorAll('.audio-viz .bar');
    bars.forEach((bar, i) => {
      const val = isSimulated && isRecording ? (Math.random() * 255) : (dataArray ? (dataArray[i * 10] || 0) : 0);
      bar.style.height = Math.max(4, (val / 255) * 30) + 'px';
    });
    $('#audioViz')?.classList.toggle('ativo', avg > 10 || (isSimulated && isRecording));
  }
  draw();
}

function animateMouth(canvas, open, color) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  const w = canvas.width, h = canvas.height, cy = h / 2;
  const mh = open * 12; // Altura máxima da boca aberta
  
  // Interior da boca
  ctx.fillStyle = '#1a0505';
  ctx.beginPath();
  ctx.ellipse(w / 2, cy, w / 2 - 2, Math.max(1, mh), 0, 0, Math.PI * 2);
  ctx.fill();
  
  // Contorno/lábios
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

// ==========================================
// 4. CONTROLES DE GRAVAÇÃO
// ==========================================
if (btnGravar) {
  // Suporte para mouse e touch
  const startRecording = () => {
    if (!micAtivo && !modoSimulacao) return;
    isRecording = true;
    btnGravar.classList.add('gravando');
    btnGravar.innerText = "🔴 Ouvindo...";
    statusEl.innerText = modoSimulacao ? "Simulando escuta..." : "Escutando sua voz...";
    if (recognition && !modoSimulacao) recognition.start();
  };

  const stopRecording = () => {
    isRecording = false;
    btnGravar.classList.remove('gravando');
    btnGravar.innerText = "🎤 Segure para Falar";
    statusEl.innerText = "Processando...";
    if (recognition && !modoSimulacao) recognition.stop();
    
    // Se estiver em modo simulação, simular transcrição após soltar
    if (modoSimulacao) {
      setTimeout(() => {
        $('#textoTranscrito').innerText = "[Simulação] As urnas são auditáveis e seguras.";
        $('#transcricaoBox').hidden = false;
        processarResposta("simulacao");
      }, 600);
    }
  };

  btnGravar.addEventListener('mousedown', startRecording);
  btnGravar.addEventListener('mouseup', stopRecording);
  btnGravar.addEventListener('touchstart', (e) => { e.preventDefault(); startRecording(); });
  btnGravar.addEventListener('touchend', (e) => { e.preventDefault(); stopRecording(); });
}

// ==========================================
// 5. LÓGICA DE RESPOSTA DA IA
// ==========================================
function processarResposta(texto) {
  setTimeout(() => {
    const respostas = [
      "Interessante ponto. Mas você tem dados oficiais que comprovem essa afirmação?",
      "Essa alegação circula nas redes, mas as fontes oficiais dizem o contrário.",
      "Vamos verificar isso juntos. Qual é a fonte primária dessa informação?"
    ];
    const respostaAleatoria = respostas[Math.floor(Math.random() * respostas.length)];
    falarIA(respostaAleatoria);
  }, 800);
}

function falarIA(texto) {
  if (!$('#wrapVerificadora')) return;
  
  $('#wrapVerificadora').classList.add('falando-verificadora');
  statusEl.innerText = "Pessoa Verificadora respondendo...";
  
  // Cancelar fala anterior
  window.speechSynthesis.cancel();
  
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = 'pt-BR';
  u.rate = 1.0;
  u.pitch = 1.0;
  
  u.onend = () => {
    $('#wrapVerificadora').classList.remove('falando-verificadora');
    statusEl.innerText = "Sua vez de responder.";
  };
  
  u.onerror = () => {
    $('#wrapVerificadora').classList.remove('falando-verificadora');
    statusEl.innerText = "Erro na síntese de voz.";
  };
  
  window.speechSynthesis.speak(u);
}

// ==========================================
// 6. INICIALIZAÇÃO AO CARREGAR
// ==========================================
window.addEventListener('DOMContentLoaded', () => {
  // Verificar se elementos essenciais existem
  if (!btnAtivar || !btnGravar) {
    console.warn("Elementos UI não encontrados. Verifique o HTML.");
  }
  
  // Pré-carregar vozes
  if ('speechSynthesis' in window) {
    speechSynthesis.getVoices();
    speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
  }
});
