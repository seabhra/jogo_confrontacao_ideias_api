
// ==========================================
// DUELO DA REALIDADE - VOXCPM2
// Geração de voz via Hugging Face Gradio
// ==========================================

const VOXCPM_URL = process.env.VOXCPM_API_URL;

const API_NAME = "gerar_voz";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      erro: "Use POST."
    });
  }

  if (!VOXCPM_URL) {
    return res.status(500).json({
      erro: "Configure VOXCPM_API_URL na Vercel."
    });
  }

  const texto = req.body?.texto;

  if (
    typeof texto !== "string" ||
    !texto.trim() ||
    texto.length > 1200
  ) {
    return res.status(400).json({
      erro: "O texto deve ter entre 1 e 1200 caracteres."
    });
  }

  const baseURL = VOXCPM_URL.replace(/\/+$/, "");

  try {
    // 1. Envia o texto para a fila Gradio
    const envio = await fetch(
      `${baseURL}/gradio_api/call/${API_NAME}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          data: [texto.trim()]
        })
      }
    );

    if (!envio.ok) {
      throw new Error(
        `Falha ao enviar texto ao Gradio: HTTP ${envio.status}`
      );
    }

    const tarefa = await envio.json();

    if (!tarefa.event_id) {
      throw new Error("O Gradio não retornou o identificador da tarefa.");
    }

    // 2. Aguarda o processamento da voz
    const resultado = await fetch(
      `${baseURL}/gradio_api/call/${API_NAME}/${tarefa.event_id}`,
      {
        headers: {
          "Accept": "text/event-stream"
        }
      }
    );

    if (!resultado.ok || !resultado.body) {
      throw new Error(
        `Falha ao consultar resultado: HTTP ${resultado.status}`
      );
    }

    // 3. Lê o resultado enviado pelo Gradio via SSE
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
          .find(l => l.startsWith("data:"));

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
          dadosFinais = dados[0];
        }
      }
    }

    // 4. Localiza o arquivo WAV produzido pelo Gradio
    const arquivoURL =
      dadosFinais?.url ||
      dadosFinais?.path;

    if (!arquivoURL) {
      throw new Error("O Gradio não retornou o arquivo de áudio.");
    }

    const urlAudio = new URL(arquivoURL, baseURL);

    if (urlAudio.origin !== new URL(baseURL).origin) {
      throw new Error("Endereço de áudio externo não autorizado.");
    }

    // 5. Baixa o WAV no servidor
    const audio = await fetch(urlAudio);

    if (!audio.ok) {
      throw new Error("Não foi possível baixar o áudio gerado.");
    }

    const bufferAudio = Buffer.from(
      await audio.arrayBuffer()
    );

    if (!bufferAudio.length) {
      throw new Error("O arquivo de áudio está vazio.");
    }

    // 6. Entrega o WAV ao navegador
    res.setHeader("Content-Type", "audio/wav");
    res.setHeader("Content-Length", bufferAudio.length);
    res.setHeader("Cache-Control", "no-store");

    return res.status(200).send(bufferAudio);

  } catch (erro) {
    console.error("Erro VoxCPM2:", erro);

    return res.status(502).json({
      erro: "Não foi possível gerar a voz pelo VoxCPM2.",
      detalhe: erro.message
    });
  }
}
