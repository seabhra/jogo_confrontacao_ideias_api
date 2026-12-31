
# ==========================================
# DUELO DA REALIDADE - ARQUIVO DE VOZ.PY
# ==========================================
import os
import tempfile

import spaces
import soundfile as sf

from voxcpm import VoxCPM


# ==========================================
# DUELO DA REALIDADE - MOTOR VOXCPM2
# ==========================================

MODEL_ID = "openbmb/VoxCPM2"

print("Carregando VoxCPM2...")

model = VoxCPM.from_pretrained(
    MODEL_ID,
    load_denoiser=False,
    optimize=False,
    device="cuda"
)

print("VoxCPM2 carregado!")


# ==========================================
# GERAÇÃO DE VOZ
# ==========================================

@spaces.GPU(duration=120)
def gerar_voz(texto):

    texto = (texto or "").strip()

    if not texto:
        raise ValueError("O texto não pode estar vazio.")

    if len(texto) > 1200:
        raise ValueError("Limite de 1200 caracteres.")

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

    try:
        sf.write(
            caminho,
            audio,
            model.tts_model.sample_rate
        )

        return caminho

    except Exception:
        if os.path.exists(caminho):
            os.remove(caminho)
        raise
