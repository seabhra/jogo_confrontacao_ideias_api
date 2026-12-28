import os
import tempfile

import gradio as gr
import spaces
import soundfile as sf

from voxcpm import VoxCPM


# ==========================================
# DUELO DA REALIDADE - MOTOR DE VOZ VOXCPM2
# ==========================================

MODEL_ID = "openbmb/VoxCPM2"

print("Iniciando carregamento do VoxCPM2...")

# O modelo deve ser carregado no nível principal
# para compatibilidade com Hugging Face ZeroGPU.
model = VoxCPM.from_pretrained(
    MODEL_ID,
    load_denoiser=False,
    optimize=False,
    device="cuda"
)

print("VoxCPM2 carregado com sucesso!")


@spaces.GPU(duration=120)
def gerar_voz(texto):

    texto = (texto or "").strip()

    if not texto:
        raise gr.Error("Digite um texto para gerar a voz.")

    if len(texto) > 1200:
        raise gr.Error("Limite de 1200 caracteres por geração.")

    try:
        audio = model.generate(
        text=texto,
        cfg_value=2.0,
        inference_timesteps=10
)

        arquivo = tempfile.NamedTemporaryFile(
            suffix=".wav",
            delete=False
        )

        caminho = arquivo.name
        arquivo.close()

        sf.write(
            caminho,
            audio,
            model.tts_model.sample_rate
        )

        return caminho

    except Exception as erro:
        print(f"Erro na geração de voz: {erro}")
        raise gr.Error(f"Não foi possível gerar o áudio: {erro}")


# ==========================================
# INTERFACE E API GRADIO
# ==========================================

with gr.Blocks(title="Duelo da Realidade - VoxCPM2") as demo:

    gr.Markdown(
        """
        # Duelo da Realidade
        ### Motor de voz artificial - VoxCPM2
        Geração experimental de voz em português.
        """
    )

    texto = gr.Textbox(
        label="Texto para narração",
        placeholder="Digite o texto que será falado...",
        lines=5,
        max_lines=10
    )

    botao = gr.Button(
        "Gerar voz",
        variant="primary"
    )

    audio = gr.Audio(
        label="Áudio gerado",
        type="filepath"
    )

    botao.click(
        fn=gerar_voz,
        inputs=texto,
        outputs=audio,
        api_name="gerar_voz"
    )

demo.queue(max_size=8)

demo.launch()
