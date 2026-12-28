// Clona a voz do próprio usuário (ElevenLabs) e gera as falas. A chave nunca vai para o navegador.
// Variáveis na Vercel: ELEVENLABS_API_KEY e DUELO_SENHA.
import { createHash, timingSafeEqual } from "node:crypto";

const API = "https://api.elevenlabs.io/v1";
const resumo = s => createHash("sha256").update(String(s)).digest();
const idValido = v => typeof v === "string" && /^[A-Za-z0-9]{10,40}$/.test(v);

export default async function handler(req, res) {
  const { ELEVENLABS_API_KEY: chave, DUELO_SENHA: senha } = process.env;
  if (req.method !== "POST") return res.status(405).json({ erro: "Use POST." });
  if (!chave || !senha) return res.status(500).json({ erro: "Configure ELEVENLABS_API_KEY e DUELO_SENHA na Vercel." });
  const b = req.body || {};
  if (!timingSafeEqual(resumo(b.senha), resumo(senha))) return res.status(401).json({ erro: "Senha incorreta." });

  const chamar = async (caminho, opcoes = {}) => {
    const r = await fetch(API + caminho, { ...opcoes, headers: { "xi-api-key": chave, ...opcoes.headers } });
    if (!r.ok) {
      const j = await r.json().catch(() => null);
      throw new Error(j?.detail?.message || "ElevenLabs respondeu HTTP " + r.status);
    }
    return r;
  };

  try {
    if (b.acao === "clonar") {
      if (typeof b.audio !== "string" || b.audio.length < 1000 || b.audio.length > 4_000_000)
        return res.status(400).json({ erro: "Amostra de voz ausente ou grande demais." });
      const tipo = b.tipo === "audio/mp4" ? "audio/mp4" : "audio/webm";
      const form = new FormData();
      form.append("name", "duelo-da-realidade");
      form.append("files", new Blob([Buffer.from(b.audio, "base64")], { type: tipo }), tipo === "audio/mp4" ? "voz.m4a" : "voz.webm");
      const j = await (await chamar("/voices/add", { method: "POST", body: form })).json();
      return res.status(200).json({ voz: j.voice_id });
    }
    if (!idValido(b.voz)) return res.status(400).json({ erro: "Voz inválida." });
    if (b.acao === "falar") {
      if (typeof b.texto !== "string" || !b.texto.trim() || b.texto.length > 600)
        return res.status(400).json({ erro: "Cada fala deve ter entre 1 e 600 caracteres." });
      const r = await chamar(`/text-to-speech/${b.voz}?output_format=mp3_44100_128`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: b.texto, model_id: "eleven_multilingual_v2" })
      });
      res.setHeader("content-type", "audio/mpeg");
      return res.status(200).send(Buffer.from(await r.arrayBuffer()));
    }
    if (b.acao === "apagar") {
      await chamar(`/voices/${b.voz}`, { method: "DELETE" });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ erro: "Ação desconhecida." });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ erro: e.message });
  }
}