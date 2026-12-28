
"""
Duelo da Realidade
Motor de vídeo - SadTalker

Recebe uma imagem e um áudio locais e produz
um vídeo MP4 com o personagem falando.

O SadTalker precisa estar instalado separadamente.
"""

import os
import sys
import uuid
import subprocess

from pathlib import Path


# ==========================================
# CONFIGURAÇÕES
# ==========================================

SADTALKER_DIR = Path(
    os.getenv("SADTALKER_DIR", "./SadTalker")
).resolve()

CHECKPOINT_DIR = Path(
    os.getenv(
        "SADTALKER_CHECKPOINT_DIR",
        str(SADTALKER_DIR / "checkpoints")
    )
).resolve()

OUTPUT_DIR = Path(
    os.getenv("SADTALKER_OUTPUT_DIR", "./videos")
).resolve()

TIMEOUT = int(os.getenv("SADTALKER_TIMEOUT", "900"))


# ==========================================
# VALIDAÇÃO
# ==========================================

def validar_arquivo(caminho, extensoes, descricao):

    arquivo = Path(caminho).resolve()

    if not arquivo.is_file():
        raise FileNotFoundError(
            f"{descricao} não encontrado: {arquivo}"
        )

    if arquivo.suffix.lower() not in extensoes:
        raise ValueError(
            f"Formato inválido para {descricao}: {arquivo.suffix}"
        )

    return arquivo


# ==========================================
# GERAÇÃO DO VÍDEO
# ==========================================

def gerar_video_sadtalker(
    imagem_path,
    audio_path,
    pose_style=0,
    preprocess="crop",
    size=256,
    batch_size=2
):

    imagem = validar_arquivo(
        imagem_path,
        {".png", ".jpg", ".jpeg"},
        "Imagem"
    )

    audio = validar_arquivo(
        audio_path,
        {".wav", ".mp3", ".m4a", ".flac"},
        "Áudio"
    )

    inference = SADTALKER_DIR / "inference.py"

    if not inference.is_file():
        raise FileNotFoundError(
            "SadTalker não encontrado. "
            f"Esperado: {inference}"
        )

    if not CHECKPOINT_DIR.is_dir():
        raise FileNotFoundError(
            f"Diretório de modelos não encontrado: {CHECKPOINT_DIR}"
        )

    if not 0 <= int(pose_style) <= 45:
        raise ValueError("pose_style deve estar entre 0 e 45.")

    if preprocess not in {
        "crop", "extcrop", "resize", "full", "extfull"
    }:
        raise ValueError("Preprocessamento inválido.")

    if int(size) not in {256, 512}:
        raise ValueError("O tamanho deve ser 256 ou 512.")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    job_id = uuid.uuid4().hex

    nome_video = f"duelo_{job_id}.mp4"

    destino = OUTPUT_DIR / nome_video

    # ======================================
    # COMANDO OFICIAL DO SADTALKER
    # ======================================

    comando = [
        sys.executable,
        str(inference),

        "--source_image", str(imagem),
        "--driven_audio", str(audio),

        "--checkpoint_dir", str(CHECKPOINT_DIR),
        "--result_dir", str(OUTPUT_DIR),
        "--result_name", nome_video,

        "--pose_style", str(int(pose_style)),
        "--preprocess", preprocess,

        "--size", str(int(size)),
        "--batch_size", str(int(batch_size))
    ]

    # ======================================
    # EXECUÇÃO
    # ======================================

    try:

        resultado = subprocess.run(
            comando,
            cwd=str(SADTALKER_DIR),
            capture_output=True,
            text=True,
            timeout=TIMEOUT,
            check=False
        )

        if resultado.returncode != 0:

            raise RuntimeError(
                "Falha na geração do vídeo:\n"
                + resultado.stderr[-5000:]
            )

        if not destino.is_file():

            raise RuntimeError(
                "O SadTalker terminou, mas não produziu "
                "o arquivo MP4 esperado."
            )

        return {
            "id": job_id,
            "status": "completed",
            "video_path": str(destino),
            "filename": nome_video
        }

    except subprocess.TimeoutExpired:

        raise TimeoutError(
            "O processamento do vídeo ultrapassou "
            f"{TIMEOUT} segundos."
        )


# ==========================================
# TESTE DIRETO
# ==========================================

if __name__ == "__main__":

    print("Motor de vídeo do Duelo da Realidade")
    print("SadTalker:", SADTALKER_DIR)
    print("Modelos:", CHECKPOINT_DIR)
    print("Saída:", OUTPUT_DIR)

    print(
        "Para gerar um vídeo, importe "
        "gerar_video_sadtalker() e informe "
        "os caminhos da imagem e do áudio."
    )
