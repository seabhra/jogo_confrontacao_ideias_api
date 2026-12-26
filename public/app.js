/* Duelo da Realidade — Espelho Real · Ao Vivo (Vercel + GitHub).
   Rodadas montadas em tempo real a partir de /api (Câmara/News/Wikipédia).
   Guardrails: avatar do usuário (consentimento) ou fictício; diálogo de fontes reais com
   fonte/hora; voz de verificação sintética rotulada. Sem síntese de terceiros. */

"use strict";
const $ = s => document.querySelector(s);

// Configuração de Áudio e Reconhecimento de Voz
let audioContext, analyser, microphone, dataArray;
let recognition;
let isRecording = false;
let conviccao = 100;

// Inicializar Web Speech API
if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.lang = 'pt-BR';
  recognition.continuous = false;
  recognition.interimResults = true; // Mostra resultados enquanto fala
  
  recognition.onresult = (event) => {
    let finalTranscript = '';
    for (let i = event.resultIndex; i < event.results.length; ++i) {
      if (event.results[i].isFinal) {
        finalTranscript += event.results[i][0].transcript;
      }
    }
    if (finalTranscript) {
      $('#textoTranscrito').innerText = finalTranscript;
      $('#transcricaoBox').hidden = false;
      verificarResposta(finalTranscript);
    }
  };

  recognition.onerror = (event) => console.error("Erro STT:", event.error);
} else {
  $('#btnGravar').disabled = true;
  $('#btnGravar').innerText = "Navegador não suporta voz";
}

// Inicializar Microfone e Analyser para Lip Sync
async function initAudio() {
  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    microphone = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    microphone.connect(analyser);
    dataArray = new Uint8Array(analyser.frequencyBinCount);
    startLipSyncLoop();
  } catch (err) {
    console.error("Erro ao acessar microfone:", err);
    alert("Permita o acesso ao microfone para usar o Lip Sync.");
  }
}

// Loop de Animação da Boca (Lip Sync Visual)
function startLipSyncLoop() {
  function drawMouth() {
    requestAnimationFrame(drawMouth);
    analyser.getByteFrequencyData(dataArray);
    
    // Calcular volume médio
    let sum = 0;
    for(let i = 0; i < dataArray.length; i++) sum += dataArray[i];
    const average = sum / dataArray.length;
    const openness = Math.min(1, average / 50); // Normalizar entre 0 e 1

    // Desenhar boca no Canvas da Convicta se estiver falando/gravando
    if (isRecording || $('#wrapConvicta').classList.contains('falando-convicta')) {
      animateCanvas($('#mouthConvicta'), openness, '#ff3b5c');
    } else {
      animateCanvas($('#mouthConvicta'), 0, '#ff3b5c'); // Boca fechada
    }

    // Desenhar boca na Verificadora se TTS estiver ativo
    if ($('#wrapVerificadora').classList.contains('falando-verificadora')) {
      animateCanvas($('#mouthVerificadora'), openness * 1.2, '#22e08a');
    } else {
      animateCanvas($('#mouthVerificadora'), 0, '#22e08a');
    }
    
    // Atualizar visualizador central
    const vizBars = document.querySelectorAll('.audio-viz .bar');
    vizBars.forEach((bar, i) => {
      const val = dataArray[i * 10] || 0;
      bar.style.height = Math.max(4, (val / 255) * 30) + 'px';
    });
    
    $('#audioViz').classList.toggle('ativo', average > 10);
  }
  drawMouth();
}

// Função para desenhar a boca no canvas
function animateCanvas(canvas, openness, color) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  const w = canvas.width;
  const h = canvas.height;
  const cy = h / 2;
  const mouthHeight = openness * 12; // Altura máxima da boca aberta
  
  ctx.fillStyle = '#1a0505'; // Interior da boca escuro
  ctx.beginPath();
  ctx.ellipse(w/2, cy, w/2 - 2, mouthHeight, 0, 0, Math.PI * 2);
  ctx.fill();
  
  // Dentes/Lábios sutis
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

// Lógica de Gravação
const btnGravar = $('#btnGravar');
btnGravar.addEventListener('mousedown', () => {
  if (!audioContext) initAudio();
  isRecording = true;
  btnGravar.classList.add('gravando');
  btnGravar.innerText = "🔴 Ouvindo...";
  $('#wrapConvicta').classList.add('falando-convicta');
  if (recognition) recognition.start();
});

btnGravar.addEventListener('mouseup', () => {
  isRecording = false;
  btnGravar.classList.remove('gravando');
  btnGravar.innerText = "🎤 Segure para Falar";
  $('#wrapConvicta').classList.remove('falando-convicta');
  if (recognition) recognition.stop();
});

// Simulação de resposta da IA após o usuário falar
function verificarResposta(texto) {
  $('#statusDebate').innerText = "Analisando sua resposta...";
  
  setTimeout(() => {
    // Resposta automática da Verificadora (TTS)
    const respostaIA = "Interessante ponto. Mas você tem dados oficiais que comprovem essa afirmação específica?";
    falarComoIA(respostaIA);
  }, 1000);
}

// TTS para a Verificadora
function falarComoIA(texto) {
  $('#wrapVerificadora').classList.add('falando-verificadora');
  $('#statusDebate').innerText = "Pessoa Verificadora respondendo...";
  
  const utterance = new SpeechSynthesisUtterance(texto);
  utterance.lang = 'pt-BR';
  utterance.rate = 1.0;
  
  utterance.onend = () => {
    $('#wrapVerificadora').classList.remove('falando-verificadora');
    $('#statusDebate').innerText = "Sua vez de responder.";
    conviccao = Math.max(10, conviccao - 5);
    $('#barraConvFill').style.width = conviccao + '%';
  };
  
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

$('#btnReplay').onclick = () => location.reload();

// Iniciar contexto de áudio no primeiro clique (política de navegadores)
document.body.addEventListener('click', () => {
  if (!audioContext) initAudio();
}, { once: true });
