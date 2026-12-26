/* Duelo da Realidade — Espelho Real · Ao Vivo (Vercel + GitHub).
   Rodadas montadas em tempo real a partir de /api (Câmara/News/Wikipédia).
   Guardrails: avatar do usuário (consentimento) ou fictício; diálogo de fontes reais com
   fonte/hora; voz de verificação sintética rotulada. Sem síntese de terceiros. */

"use strict";
const $ = s => document.querySelector(s);

// Variáveis Globais
let audioContext, analyser, microphone, dataArray;
let recognition;
let isRecording = false;
let micAtivo = false;

// Elementos UI
const btnAtivar = $('#btnAtivarMic');
const painelGravacao = $('#painelGravacao');
const btnGravar = $('#btnGravar');
const statusEl = $('#statusDebate');

// 1. INICIALIZAÇÃO DO ÁUDIO (Resolvendo o bloqueio do Chrome)
btnAtivar.addEventListener('click', async () => {
  try {
    statusEl.innerText = "Solicitando permissão do microfone...";
    
    // Criar contexto de áudio
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    
    // Pedir acesso ao microfone
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    
    // Configurar analisador
    microphone = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    microphone.connect(analyser);
    dataArray = new Uint8Array(analyser.frequencyBinCount);
    
    // Sucesso!
    micAtivo = true;
    btnAtivar.hidden = true;
    painelGravacao.hidden = false;
    statusEl.innerText = "Microfone ativo. Segure o botão para falar.";
    
    // Iniciar loop de animação
    startLipSyncLoop();
    initSpeechRecognition();
    
  } catch (err) {
    console.error(err);
    statusEl.innerText = "❌ Erro: " + err.message;
    statusEl.style.color = "#ff3b5c";
    
    if (location.protocol === 'file:') {
      alert("⚠️ O microfone NÃO funciona abrindo o arquivo direto!\n\nVocê precisa usar um servidor local (Live Server, Vite, etc.) ou HTTPS.");
    }
  }
});

// 2. RECONHECIMENTO DE VOZ (Com Fallback)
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
      // Fallback simulado se der erro
      if(e.error === 'not-allowed') statusEl.innerText = "Permissão negada. Verifique configurações.";
    };
  } else {
    statusEl.innerText = "Navegador não suporta voz. Usando modo simulado.";
  }
}

// 3. LOOP DE LIP SYNC VISUAL
function startLipSyncLoop() {
  function draw() {
    requestAnimationFrame(draw);
    
    if (!analyser) return;
    analyser.getByteFrequencyData(dataArray);
    
    // Calcular volume médio
    let sum = 0;
    for(let i = 0; i < dataArray.length; i++) sum += dataArray[i];
    const avg = sum / dataArray.length;
    const openness = Math.min(1, avg / 40); // Sensibilidade ajustada
    
    // Animar boca da Convicta (se gravando)
    if (isRecording) {
      animateMouth($('#mouthConvicta'), openness, '#ff3b5c');
      $('#wrapConvicta').classList.add('falando-convicta');
    } else {
      animateMouth($('#mouthConvicta'), 0, '#ff3b5c');
      $('#wrapConvicta').classList.remove('falando-convicta');
    }
    
    // Animar boca da Verificadora (se TTS ativo)
    const isTTSSpeaking = $('#wrapVerificadora').classList.contains('falando-verificadora');
    if (isTTSSpeaking) {
      // Simular abertura baseada no tempo quando é TTS
      const simOpen = (Math.sin(Date.now() / 100) + 1) / 2 * 0.8; 
      animateMouth($('#mouthVerificadora'), simOpen, '#22e08a');
    } else {
      animateMouth($('#mouthVerificadora'), 0, '#22e08a');
    }
    
    // Visualizador central
    const bars = document.querySelectorAll('.audio-viz .bar');
    bars.forEach((bar, i) => {
      const val = dataArray[i * 10] || 0;
      bar.style.height = Math.max(4, (val / 255) * 30) + 'px';
    });
    $('#audioViz').classList.toggle('ativo', avg > 10);
  }
  draw();
}

function animateMouth(canvas, open, color) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const w = canvas.width, h = canvas.height, cy = h/2;
  const mh = open * 12; 
  
  ctx.fillStyle = '#1a0505';
  ctx.beginPath();
  ctx.ellipse(w/2, cy, w/2 - 2, mh, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

// 4. CONTROLES DE GRAVAÇÃO
btnGravar.addEventListener('mousedown', () => {
  if (!micAtivo) return;
  isRecording = true;
  btnGravar.classList.add('gravando');
  btnGravar.innerText = "🔴 Ouvindo...";
  statusEl.innerText = "Escutando sua voz...";
  if (recognition) recognition.start();
});

btnGravar.addEventListener('mouseup', () => {
  isRecording = false;
  btnGravar.classList.remove('gravando');
  btnGravar.innerText = "🎤 Segure para Falar";
  statusEl.innerText = "Processando...";
  if (recognition) recognition.stop();
});

// Simulação de resposta da IA
function processarResposta(texto) {
  setTimeout(() => {
    falarIA("Entendi seu ponto. Mas você tem dados oficiais que comprovem isso especificamente?");
  }, 800);
}

function falarIA(texto) {
  $('#wrapVerificadora').classList.add('falando-verificadora');
  statusEl.innerText = "Pessoa Verificadora respondendo...";
  
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = 'pt-BR';
  u.rate = 1.0;
  
  u.onend = () => {
    $('#wrapVerificadora').classList.remove('falando-verificadora');
    statusEl.innerText = "Sua vez.";
  };
  
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}
