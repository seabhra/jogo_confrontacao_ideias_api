"use strict";
const $ = s => document.querySelector(s);

// Variáveis Globais
let audioContext, analyser, microphone, dataArray;
let recognition;
let isRecording = false;
let micAtivo = false;

// Elementos UI
const btnGravar = $('#btnGravar');
const statusEl = $('#statusDebate');

// 1. INICIALIZAÇÃO DO ÁUDIO (Com verificação de segurança)
async function iniciarAudio() {
  try {
    if (!window.isSecureContext && location.protocol !== 'file:') {
      throw new Error("Conexão não segura. Use HTTPS ou localhost.");
    }
    if (location.protocol === 'file:') {
      throw new Error("Arquivo local detectado. Use um servidor local.");
    }

    statusEl.innerText = "Solicitando permissão do microfone...";
    statusEl.style.color = "#ffd23a";

    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    
    microphone = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    microphone.connect(analyser);
    dataArray = new Uint8Array(analyser.frequencyBinCount);
    
    micAtivo = true;
    statusEl.innerText = "✅ Microfone ativo. Segure o botão para falar.";
    statusEl.style.color = "#22e08a";
    
    startLipSyncLoop();
    initSpeechRecognition();
    
  } catch (err) {
    console.error(err);
    statusEl.innerText = `⚠️ ${err.message}`;
    statusEl.style.color = "#ff3b5c";
  }
}

// Iniciar áudio no primeiro clique na página (política de navegadores)
document.body.addEventListener('click', () => {
  if (!micAtivo) iniciarAudio();
}, { once: true });

// 2. RECONHECIMENTO DE VOZ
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
      }
    };
    
    recognition.onerror = (e) => console.warn("Erro STT:", e.error);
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
    const openness = Math.min(1, avg / 40);
    
    // Animar boca da Convicta (se gravando)
    if (isRecording) {
      animateMouth($('#mouthConvicta'), openness, '#ff3b5c');
      $('#wrapConvicta').classList.add('falando-convicta');
    } else {
      animateMouth($('#mouthConvicta'), 0, '#ff3b5c');
      $('#wrapConvicta').classList.remove('falando-convicta');
    }
    
    // Animar boca da Verificadora (simulação quando TTS ativo)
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
      const val = dataArray[i * 10] || 0;
      bar.style.height = Math.max(4, (val / 255) * 30) + 'px';
    });
    $('#audioViz')?.classList.toggle('ativo', avg > 10);
  }
  draw();
}

function animateMouth(canvas, open, color) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  const w = canvas.width, h = canvas.height, cy = h / 2;
  const mh = open * 12; 
  
  ctx.fillStyle = '#1a0505';
  ctx.beginPath();
  ctx.ellipse(w / 2, cy, w / 2 - 2, Math.max(1, mh), 0, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

// 4. CONTROLES DE GRAVAÇÃO
btnGravar.addEventListener('mousedown', () => {
  if (!micAtivo) iniciarAudio();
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
  
  // Simular resposta da IA após falar
  setTimeout(() => {
    falarIA("Interessante ponto. Mas você tem dados oficiais que comprovem isso?");
  }, 800);
});

// Suporte para touch (mobile)
btnGravar.addEventListener('touchstart', (e) => { e.preventDefault(); btnGravar.dispatchEvent(new Event('mousedown')); });
btnGravar.addEventListener('touchend', (e) => { e.preventDefault(); btnGravar.dispatchEvent(new Event('mouseup')); });

// 5. RESPOSTA DA IA (TTS)
function falarIA(texto) {
  if (!$('#wrapVerificadora')) return;
  
  $('#wrapVerificadora').classList.add('falando-verificadora');
  statusEl.innerText = "Pessoa Verificadora respondendo...";
  
  window.speechSynthesis.cancel();
  
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = 'pt-BR';
  u.rate = 1.0;
  
  u.onend = () => {
    $('#wrapVerificadora').classList.remove('falando-verificadora');
    statusEl.innerText = "Sua vez de responder.";
  };
  
  window.speechSynthesis.speak(u);
}
