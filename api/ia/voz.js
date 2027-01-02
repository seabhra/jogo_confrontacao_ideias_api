
// ==========================================
// DUELO DA REALIDADE - VOXCPM2
// Vercel -> Hugging Face Gradio
// Entrada: texto + referência de voz em Base64
// Saída: arquivo WAV
// ==========================================

const VOXCPM_URL = process.env.VOXCPM_API_URL;
const HF_TOKEN = process.env.HF_TOKEN;
const API_NAME = "gerar_voz";

function localizarArquivo(obj) {
  if (!obj) return null;

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const encontrado = localizarArquivo(item);
      if (encontrado) return encontrado;
    }
    return null;
  }

  if (typeof obj === "object") {
    if (obj.url || obj.path) return obj;

    for (const valor of Object.values(obj)) {
      const encontrado = localizarArquivo(valor);
      if (encontrado) return encontrado;
    }
  }

  return null;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ erro: "Use POST." });
  }

  if (!VOXCPM_URL) {
    return res.status(500).json({
      erro: "Configure VOXCPM_API_URL na Vercel."
    });
  }

  const { texto, referencia_base64, mime } = req.body || {};

  if (
    typeof texto !== "string" ||
    !texto.trim() ||
    texto.length > 1200
  ) {
    return res.status(400).json({
      erro: "Texto inválido. Limite: 1200 caracteres."
    });
  }

  if (
    typeof referencia_base64 !== "string" ||
    !referencia_base64.trim()
  ) {
    return res.status(400).json({
      erro: "Grave sua voz antes de gerar o áudio."
    });
  }

  const baseURL = VOXCPM_URL.replace(/\/+$/, "");
  const headers = HF_TOKEN
    ? { Authorization: `Bearer ${HF_TOKEN}` }
    : {};

  try {
    // 1. Converte a referência Base64 em arquivo
    const referencia = Buffer.from(
      referencia_base64,
      "base64"
    );

    if (!referencia.length) {
      throw new Error("A gravação de referência está vazia.");
    }

    if (referencia.length > 4 * 1024 * 1024) {
      throw new Error("A gravação excede o limite de 4 MB.");
    }

    const extensao = String(mime || "").includes("mp4")
      ? "m4a"
      : String(mime || "").includes("wav")
        ? "wav"
        : "webm";

    const arquivo = new Blob([referencia], {
      type: mime || "audio/webm"
    });

    // 2. Envia a gravação para o armazenamento temporário Gradio
    const formulario = new FormData();

    formulario.append(
      "files",
      arquivo,
      `referencia.${extensao}`
    );

    const upload = await fetch(
      `${baseURL}/gradio_api/upload`,
      {
        method: "POST",
        headers,
        body: formulario
      }
    );

    if (!upload.ok) {
      throw new Error(
        `Falha no envio da gravação: HTTP ${upload.status}`
      );
    }

    const arquivos = await upload.json();
    const caminho = Array.isArray(arquivos)
      ? arquivos[0]
      : null;

    if (!caminho || typeof caminho !== "string") {
      throw new Error("Gradio não retornou o arquivo enviado.");
    }

    // 3. Envia texto e referência ao VoxCPM2
    const envio = await fetch(
      `${baseURL}/gradio_api/call/${API_NAME}`,
      {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          data: [
            texto.trim(),
            {
              path: caminho,
              meta: { _type: "gradio.FileData" }
            }
          ]
        })
      }
    );

    if (!envio.ok) {
      throw new Error(
        `Falha ao solicitar geração: HTTP ${envio.status}`
      );
    }

    const tarefa = await envio.json();

    if (!tarefa.event_id) {
      throw new Error("Gradio não retornou o identificador da tarefa.");
    }

    // 4. Aguarda o resultado
    const resultado = await fetch(
      `${baseURL}/gradio_api/call/${API_NAME}/${tarefa.event_id}`,
      {
        headers: {
          ...headers,
          Accept: "text/event-stream"
        }
      }
    );

    if (!resultado.ok || !resultado.body) {
      throw new Error(
        `Falha ao consultar resultado: HTTP ${resultado.status}`
      );
    }

    const leitor = resultado.body.getReader();
    const decodificador = new TextDecoder();

    let buffer = "";
    let dadosFinais = null;

    while (true) {
      const { value, done } = await leitor.read();
      if (done) break;

      buffer += decodificador.decode(value, {
        stream: true
      });

      const eventos = buffer.split("\n\n");
      buffer = eventos.pop() || "";

      for (const evento of eventos) {
        const linha = evento
          .split("\n")
          .find(item => item.startsWith("data:"));

        if (!linha) continue;

        const conteudo = linha.slice(5).trim();

        if (conteudo === "[DONE]") continue;

        let dados;

        try {
          dados = JSON.parse(conteudo);
        } catch {
          continue;
        }

        if (dados?.error) {
          throw new Error(dados.error);
        }

        if (Array.isArray(dados)) {
          dadosFinais = dados;
        }
      }
    }

    // 5. Localiza o WAV retornado
    const arquivoGerado = localizarArquivo(dadosFinais);

    const caminhoAudio =
      arquivoGerado?.url ||
      arquivoGerado?.path;

    if (!caminhoAudio) {
      throw new Error("Gradio não retornou o áudio gerado.");
    }

    const urlAudio = new URL(caminhoAudio, baseURL);

    if (urlAudio.origin !== new URL(baseURL).origin) {
      throw new Error("Endereço de áudio externo não autorizado.");
    }

    // 6. Baixa e devolve o WAV ao navegador
    const respostaAudio = await fetch(urlAudio, {
      headers
    });

    if (!respostaAudio.ok) {
      throw new Error("Não foi possível baixar o WAV.");
    }

    const bufferAudio = Buffer.from(
      await respostaAudio.arrayBuffer()
    );

    if (!bufferAudio.length) {
      throw new Error("O WAV retornado está vazio.");
    }

    res.setHeader("Content-Type", "audio/wav");
    res.setHeader("Content-Length", bufferAudio.length);
    res.setHeader("Cache-Control", "no-store");

    return res.status(200).send(bufferAudio);

  } catch (erro) {
    console.error("Erro VoxCPM2:", erro);

   const mensagem = erro.message || 'Erro desconhecido.';
    const cotaEsgotada =
      /quota|exceeded|zerogpu/i.test(mensagem);

    return res.status(cotaEsgotada ? 429 : 502).json({
      erro: cotaEsgotada
        ? 'Cota do Hugging Face temporariamente esgotada.'
        : 'Falha na geração da voz.',
      detalhe: mensagem
    });
    }
  }

 
