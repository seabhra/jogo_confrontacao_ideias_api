
# ==========================================
# DUELO DA REALIDADE - ARQUIVO APP.PY
# ==========================================

import gradio as gr

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "api", "ia"))

from voz import gerar_voz


# ==========================================
# DUELO DA REALIDADE - INTERFACE VOXCPM2
# ==========================================

def gerar_voz_interface(texto):

    try:
        return gerar_voz(texto)

    except Exception as erro:
        print(f"Erro na geração de voz: {erro}")
        raise gr.Error(
            f"Não foi possível gerar o áudio: {erro}"
        )


# ==========================================
# INTERFACE E API GRADIO
# ==========================================

with gr.Blocks(
    title="Duelo da Realidade - VoxCPM2"
) as demo:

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
        fn=gerar_voz_interface,
        inputs=texto,
        outputs=audio,
        api_name="gerar_voz"
    )


demo.queue(max_size=8)

demo.launch()
