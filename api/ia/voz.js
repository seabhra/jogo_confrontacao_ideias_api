// Clona a voz do próprio usuário (VoxCPM) e gera as falas. A chave nunca vai para o navegador.
// Variáveis na Vercel: VOXCPM_API_URL
import { createHash, timingSafeEqual } from "node:crypto";

// URL base do seu serviço VoxCPM (ex: http://localhost:8000 ou https://seu-endpoint-voxcpm.com)
const VOXCPM_URL = process.env.VOXCPM_API_URL; 

const resumo = s => createHash("sha256").update(String(s)).digest();
const idValido = v => typeof v === "string" && /^[A-Za-z0-9]{10,40}$/.test(v);

export default async function handler(req, res) {
  const { DUELO_SENHA: senha } = process.env;
  
  if (req.method !== "POST") return res.status(405).json({ erro: "Use POST." });
  if (!VOXCPM_URL || !senha) return res.status(500).json({ erro: "Configure VOXCPM_API_URL e DUELO_SENHA na Vercel." });
  
  const b = req.body || {};
  
  // Verificação de segurança
  if (!timingSafeEqual(resumo(b.senha), resumo(senha))) return res.status(401).json({ erro: "Senha incorreta." });

  // Helper para chamar a API externa do VoxCPM
  const chamarVoxCPM = async (caminho, opcoes = {}) => {
    try {
      const r = await fetch(VOXCPM_URL + caminho, opcoes);
      if (!r.ok) {
        const textoErro = await r.text().catch(() => "Erro desconhecido");
        throw new Error(`VoxCPM respondeu HTTP ${r.status}: ${textoErro}`);
      }
      return r;
    } catch (e) {
      console.error("Erro ao comunicar com VoxCPM:", e);
      throw new Error("Falha na comunicação com o serviço de voz.");
    }
  };

  try {
    // 1. CLONAR / TREINAR VOZ
    // Recebe o áudio do usuário e envia para treinamento/registro no VoxCPM
    if (b.acao === "clonar") {
      if (typeof b.audio !== "string" || b.audio.length < 1000 || b.audio.length > 4_000_000)
        return res.status(400).json({ erro: "Amostra de voz ausente ou grande demais." });
      
      // Decodifica o base64 recebido do frontend
      const audioBuffer = Buffer.from(b.audio, "base64");
      
      // Prepara FormData para enviar ao backend Python/Node do VoxCPM
      const form = new FormData();
      // 'file' é o campo padrão esperado por muitas APIs de upload. Ajuste se necessário.
      form.append("file", new Blob([audioBuffer], { type: "audio/wav" }), "voz_usuario.wav");
      form.append("speaker_id", b.speakerId || "user_default"); // Identificador opcional

      const respostaVox = await chamarVoxCPM("/clone", { 
        method: "POST", 
        body: form 
      });
      
      const dados = await respostaVox.json();
      
      // Retorna o ID da voz gerada/clonada para o frontend salvar
      return res.status(200).json({ voz: dados.voice_id || dados.id });
    }

    // Validação básica do ID da voz antes de gerar
    if (!idValido(b.voz)) return res.status(400).json({ erro: "ID de voz inválido." });

    // 2. GERAR FALA (TTS)
    if (b.acao === "falar") {
      if (typeof b.texto !== "string" || !b.texto.trim() || b.texto.length > 600)
        return res.status(400).json({ erro: "Cada fala deve ter entre 1 e 600 caracteres." });
      
      // Chama o endpoint de inferência do VoxCPM
      const respostaAudio = await chamarVoxCPM("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          text: b.texto, 
          speaker_id: b.voz,
          language: "pt-BR" // Força português brasileiro se suportado
        })
      });

      // O VoxCPM geralmente retorna o áudio binário diretamente ou um JSON com URL/Base64.
      // Assumindo aqui que ele retorna o binário do áudio (ex: WAV ou MP3).
      const audioBuffer = await respostaAudio.arrayBuffer();
      
      // Define o tipo de conteúdo adequado (ajuste se o VoxCPM retornar WAV)
      res.setHeader("content-type", "audio/mpeg"); 
      return res.status(200).send(Buffer.from(audioBuffer));
    }

    // 3. APAGAR VOZ (Limpeza)
    if (b.acao === "apagar") {
      await chamarVoxCPM(`/delete/${b.voz}`, { method: "POST" }); // Ou DELETE, dependendo da sua API
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ erro: "Ação desconhecida. Use 'clonar', 'falar' ou 'apagar'." });

  } catch (e) {
    console.error(e);
    return res.status(502).json({ erro: e.message });
  }
}