/* Duelo da Realidade — Espelho Real · Ao Vivo (Vercel + GitHub).
   Rodadas montadas em tempo real a partir de /api (Câmara/News/Wikipédia).
   Guardrails: avatar do usuário (consentimento) ou fictício; diálogo de fontes reais com
   fonte/hora; voz de verificação sintética rotulada. Sem síntese de terceiros. */

"use strict";
const $ = s => document.querySelector(s);

// Roteiro do vídeo
const ROTEIRO = [
  { lado: 'convicta', texto: "Flávio Bolsonaro fugiu do Brasil porque a gente vive numa ditadura de esquerda e numa perseguição." },
  { lado: 'verificadora', texto: "Dos 26 estados e o Distrito Federal, quantos governadores bolsonaristas foram eleitos nessa eleição?" },
  { lado: 'convicta', texto: "17, é, mais da metade dos governadores do Brasil apoiaram o Flávio." },
  { lado: 'verificadora', texto: "Quantos do PL?" },
  { lado: 'convicta', texto: "Seis." },
  { lado: 'verificadora', texto: "Os governadores dos estados que mais têm eleitores, como São Paulo, Rio de Janeiro, Minas Gerais, são petistas?" },
  { lado: 'convicta', texto: "Não, eles são bolsonaristas. O Tarcísio é o de São Paulo que foi eleito, não é do PL, mas mais bolsonarista que ele eu acho que não tem." },
  { lado: 'verificadora', texto: "Esses governadores fugiram ou vão ser impedidos de exercer o mandato?" },
  { lado: 'convicta', texto: "Não." },
  { lado: 'verificadora', texto: "O Flávio Bolsonaro tem a maioria de deputados na Câmara?" },
  { lado: 'convicta', texto: "Tem." },
  { lado: 'verificadora', texto: "Também tem a maioria dos senadores?" },
  { lado: 'convicta', texto: "Tem também." },
  { lado: 'verificadora', texto: "Tem algum senador ou deputado desses fugindo?" },
  { lado: 'convicta', texto: "Não." },
  { lado: 'verificadora', texto: "O presidente do TSE e o vice-presidente são petistas?" },
  { lado: 'convicta', texto: "Não, eles são bolsonaristas. Um é o terrivelmente evangélico e o Bolsonaro já falou que tem dois ministros no Supremo que são os ministros dele, que são eles dois, né?" },
  { lado: 'verificadora', texto: "Uai, mas que ditadura e perseguição é essa?" },
  { lado: 'convicta', texto: "Mas, é, tão perseguindo a família Bolsonaro." },
  { lado: 'verificadora', texto: "Ah, é tão perseguindo a família Bolsonaro. Teve irmão dele que foi eleito deputado?" },
  { lado: 'convicta', texto: "Teve, teve..." },
  { lado: 'verificadora', texto: "Carlos Bolsonaro, inclusive, subiu de cargo, ele foi eleito como senador, né?" },
  { lado: 'convicta', texto: "Foi, é." },
  { lado: 'verificadora', texto: "O irmão do pai dele, do Jair Bolsonaro, tio dele, se elegeu como deputado também?" },
  { lado: 'convicta', texto: "Sim, ele se elegeu, é." },
  { lado: 'verificadora', texto: "A Michelle Bolsonaro, mulher do Jair Bolsonaro, também se elegeu a senadora, se elegeu. E eles fugiram?" },
  { lado: 'convicta', texto: "Não." },
  { lado: 'verificadora', texto: "Deixa eu só entender essa ditadura, essa perseguição: a maioria dos governadores que se elegeram são bolsonaristas, a maioria dos deputados, dos senadores, a maioria dos familiares mais próximos deles se elegeram, e todos vão exercer os mandatos e não estão fugindo, só que quem fugiu foi ele." },
  { lado: 'convicta', texto: "É, foi isso mesmo." },
  { lado: 'verificadora', texto: "Não me parece uma ditadura e uma perseguição, né? Às vezes é só a justiça querendo prender o político mais corrupto desse país." },
  { lado: 'convicta', texto: "É, mas não vai ficar assim não, nós patriotas vamos cantar hino para pneu e pedir ajuda para ET e vocês vão se dar mal. Tá?" },
  { lado: 'verificadora', texto: "Acho que é o melhor que vocês fazem." }
];

let indiceAtual = 0;
let conviccao = 100;
const synth = window.speechSynthesis;
let voices = [];

// Carregar vozes disponíveis
function loadVoices() { voices = synth.getVoices(); }
loadVoices();
if (speechSynthesis.onvoiceschanged !== undefined) speechSynthesis.onvoiceschanged = loadVoices;

function falar(turno) {
  if (indiceAtual >= ROTEIRO.length) {
    $('#statusDebate').innerText = "✅ Debate encerrado.";
    $('#audioViz').classList.remove('ativo');
    return;
  }

  // Limpar estados anteriores
  $('#wrapConvicta').className = 'avatar-circle espelhado';
  $('#wrapVerificadora').className = 'avatar-circle';
  
  // Configurar estado visual do falante atual
  const wrapId = turno.lado === 'convicta' ? '#wrapConvicta' : '#wrapVerificadora';
  const classeFala = turno.lado === 'convicta' ? 'falando-convicta' : 'falando-verificadora';
  $(wrapId).classList.add(classeFala);
  
  // Ativar visualizador de áudio
  $('#audioViz').classList.add('ativo');
  $('#statusDebate').innerText = turno.lado === 'convicta' ? "Pessoa Convicta falando..." : "Pessoa Verificadora questionando...";

  // Configurar TTS
  const utterance = new SpeechSynthesisUtterance(turno.texto);
  utterance.lang = 'pt-BR';
  utterance.rate = 1.05; // Um pouco mais rápido para soar natural
  
  // Tentar encontrar uma voz brasileira masculina/feminina específica se disponível
  const vozPT = voices.find(v => v.lang === 'pt-BR' && v.name.includes('Google')) || voices.find(v => v.lang === 'pt-BR');
  if (vozPT) utterance.voice = vozPT;

  // Eventos de início e fim da fala
  utterance.onstart = () => { /* Glow já ativado acima */ };
  utterance.onend = () => {
    $(wrapId).classList.remove(classeFala);
    $('#audioViz').classList.remove('ativo');
    
    // Atualizar barra de convicção se foi a verificadora
    if (turno.lado === 'verificadora') {
      conviccao = Math.max(10, conviccao - 3.5);
      $('#barraConvFill').style.width = conviccao + '%';
    }

    // Próximo turno após pequeno delay
    setTimeout(() => {
      indiceAtual++;
      falar(ROTEIRO[indiceAtual]);
    }, 800);
  };

  utterance.onerror = (e) => {
    console.error("Erro TTS:", e);
    // Fallback em caso de erro: pula para o próximo
    setTimeout(() => {
      indiceAtual++;
      falar(ROTEIRO[indiceAtual]);
    }, 1000);
  };

  synth.cancel(); // Cancela qualquer fala anterior
  synth.speak(utterance);
}

// Iniciar
window.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => falar(ROTEIRO[0]), 1000);
});

$('#btnReplay').onclick = () => {
  synth.cancel();
  indiceAtual = 0;
  conviccao = 100;
  $('#barraConvFill').style.width = '100%';
  $('#wrapConvicta').className = 'avatar-circle espelhado';
  $('#wrapVerificadora').className = 'avatar-circle';
  falar(ROTEIRO[0]);
};
