# Prepara los sonidos grabados del simulador (npm run sonidos): lee los originales de modelos/sonidos/*.flac, les quita el
# retumbe grave, recorta el silencio, empareja el volumen y los guarda en mono en src/assets/sonido_<nombre>.mp3.
#
# Usa Blender solo por su módulo de audio (aud), que trae el compresor de MP3; no abre ninguna escena. MP3 porque lo abren
# todos los navegadores, también Safari.
#
# Origen (27 de diciembre de 2026): efectos generados con IA en Higgsfield, modelo Mirelo SFX 2.0 (mirelo_text_to_sfx_2), a partir
# de una descripción en texto. No son grabaciones de ninguna persona. Pendiente: que el equipo clínico los escuche
# (docs/revision-clinica.md). Trabajos:
#   ronquido 3d0fc1ad-e04f-4724-843e-1fdd0190aad5 · jadeo 2c214c4e-d203-4822-8cd9-edd283d9680c
#   gorgoteo 5f1f2f0c-c805-48be-8b32-0343398fc574 · vomito d7e4da8e-fa92-4ede-803e-297edcac4b7f
#   arcada 34a33092-d3d3-408d-9cfb-2caf3401291b · tos 7bb03e3e-a55c-48c1-8c7c-b20223b74ba6
#
# `-- --importar carpeta` guarda en modelos/sonidos los WAV originales de esa carpeta (sin pérdida, FLAC).
import os
import sys

import aud
import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORIGEN, DESTINO = os.path.join(RAIZ, "modelos", "sonidos"), os.path.join(RAIZ, "src", "assets")
HZ = 32000
KBPS = 64000

# De qué segundo a qué segundo del original, y cuánto duran la entrada y la salida suaves.
CORTES = {
    "ronquido": (0.42, 2.38, 0.05, 0.25),
    "jadeo": (0.57, 1.2, 0.01, 0.2),
    "gorgoteo": (0.55, 3.38, 0.1, 0.25),
    "arcada": (0.6, 1.45, 0.02, 0.1),
    "vomito": (1.68, 2.75, 0.01, 0.3),
    "tos": (1.47, 1.8, 0.01, 0.12),
}
FUERZA = 10 ** (-19 / 20)  # volumen medio de la parte que suena
TOPE = 10 ** (-1.5 / 20)  # pico máximo


def leer(ruta):
    s = aud.Sound.file(ruta)
    x, hz = s.data().astype(np.float64), int(s.specs[0])
    return x.mean(axis=1), hz


def filtrar(x, hz, desde):
    """Quita lo que está por debajo de `desde` Hz (con una pendiente suave)."""
    n = len(x) + hz // 2
    f = np.fft.rfftfreq(n, 1 / hz)
    k = 1 / (1 + (desde / np.maximum(f, 1e-3)) ** 6)
    return np.fft.irfft(np.fft.rfft(x, n) * k, n)[: len(x)]


def preparar(nombre):
    a, b, entra, sale = CORTES[nombre]
    x, hz = leer(os.path.join(ORIGEN, nombre + ".flac"))
    x = filtrar(x, hz, 70)[int(a * hz):int(b * hz)]
    e, s = int(entra * hz), int(sale * hz)
    x[:e] *= np.sin(np.linspace(0, np.pi / 2, e)) ** 2
    x[-s:] *= np.cos(np.linspace(0, np.pi / 2, s)) ** 2
    # Volumen medio de los tramos de 50 ms que suenan (los que están a menos de 20 dB del más fuerte).
    h = hz // 20
    p = np.array([np.mean(x[i:i + h] ** 2) for i in range(0, len(x) - h, h)])
    g = FUERZA / np.sqrt(p[p > p.max() / 100].mean())
    x *= g
    pico = np.abs(x).max()
    if pico > TOPE:  # los picos se redondean en vez de bajar todo el sonido
        x = np.where(np.abs(x) > TOPE * 0.6, np.sign(x) * TOPE * (0.6 + 0.4 * np.tanh((np.abs(x) / TOPE - 0.6) / 0.4)), x)
    ruta = os.path.join(DESTINO, f"sonido_{nombre}.mp3")
    aud.Sound.buffer(x.astype(np.float32).reshape(-1, 1), hz).resample(HZ, aud.RESAMPLE_QUALITY_HIGH if hasattr(aud, "RESAMPLE_QUALITY_HIGH") else 3).write(
        ruta, rate=HZ, channels=1, format=aud.FORMAT_S16, container=aud.CONTAINER_MP3, codec=aud.CODEC_MP3, bitrate=KBPS)
    y, hy = leer(ruta)
    print(f"{nombre:9s} {len(x) / hz:.2f} s -> {len(y) / hy:.2f} s · {hy} Hz · pico {20 * np.log10(np.abs(y).max()):.1f} dB · {os.path.getsize(ruta) / 1024:.1f} KB")


args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if "--importar" in args:
    carpeta = args[args.index("--importar") + 1]
    os.makedirs(ORIGEN, exist_ok=True)
    for n in CORTES:
        x, hz = leer(os.path.join(carpeta, n + ".wav"))
        aud.Sound.buffer(x.astype(np.float32).reshape(-1, 1), hz).write(
            os.path.join(ORIGEN, n + ".flac"), rate=hz, channels=1, format=aud.FORMAT_S16, container=aud.CONTAINER_FLAC, codec=aud.CODEC_FLAC)
for n in CORTES:
    preparar(n)
