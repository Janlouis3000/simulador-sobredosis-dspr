# Prepara los sonidos grabados del simulador (npm run sonidos): lee los originales de modelos/sonidos, les quita el retumbe
# grave, recorta, mezcla, empareja el volumen y los guarda en mono en src/assets/sonido_<nombre>.mp3.
#
# Usa Blender solo por su módulo de audio (aud), que trae el compresor de MP3; no abre ninguna escena. MP3 porque lo abren
# todos los navegadores, también Safari.
#
# Origen: grabaciones de personas y lugares reales, de dominio público (CC0 1.0), sin crédito obligatorio. La persona a cargo
# aprobó bajarlas el 27 y el 28 de diciembre de 2026. Pendiente: que el equipo clínico las escuche (docs/revision-clinica.md).
# - real_<número>: BigSoundBank.com (Joseph Sardin), https://bigsoundbank.com/licenses.html
#     0170 Man Snoring · 0653 Snoring of a woman · 0654 Woman cough · 1657 Man cough #2 · 2497, 2498 y 2499 Man vomiting #2, #3 y #4
#     2195 Man Breathing (los primeros 20 s) · 1095 Man sniffing · 0044 Short spray · 1032 Air extractor · 0079 Electric fan #2
#     1471 Air-conditioner y 0680 Paris by Night (los 8 s más parejos de cada una)
# - real_fs<número>: Freesound.org
#     344407 y 344415 Male Gasp 1 y 4 (jawbutch) · 452377 Gurgling (Zeemilo)
# Ninguna es de una persona con una sobredosis ni con un jadeo agónico de verdad: son voces de personas sanas. En el ronquido
# hacen falta los golpes graves y regulares del paladar ("The acoustics of snoring",
# https://www.researchgate.net/publication/26727786_The_acoustics_of_snoring); los efectos hechos antes con IA no los tenían.
import os

import aud
import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORIGEN, DESTINO = os.path.join(RAIZ, "modelos", "sonidos"), os.path.join(RAIZ, "src", "assets")
HZ, HZ48 = 32000, 48000  # del archivo final y del trabajo
KBPS = 64000

# Cada sonido es una o varias capas: (archivo, desde, hasta, entrada suave, salida suave, cuándo empieza, volumen, ritmo,
# y si hace falta, desde qué frecuencia). Los números al final del nombre son tomas distintas del mismo sonido; "_m" es la voz
# de mujer (caso 2).
RONCA, RONCA_M, GARGARA = "real_0170.mp3", "real_0653.mp3", "real_fs452377.mp3"
SONIDOS = {
    "ronquido_1": [(RONCA, 4.15, 5.80, 0.12, 0.12, 0, 1, 1)],
    "ronquido_2": [(RONCA, 8.42, 10.20, 0.12, 0.12, 0, 1, 1)],
    "ronquido_3": [(RONCA, 20.52, 22.18, 0.12, 0.12, 0, 1, 1)],
    "ronquido_m_1": [(RONCA_M, 3.55, 5.02, 0.12, 0.12, 0, 1, 1)],
    "ronquido_m_2": [(RONCA_M, 6.55, 8.18, 0.12, 0.12, 0, 1, 1)],
    # Gárgara: las burbujas de agua en la garganta sobre el ronquido. Se quita lo grave de las burbujas porque ahí va la voz de
    # quien hace gárgaras despierto, y aquí nadie está despierto.
    "gorgoteo_1": [(RONCA, 16.55, 18.15, 0.15, 0.2, 0, 0.7, 0.92), (GARGARA, 4.0, 5.3, 0.2, 0.3, 0.12, 1, 0.85, 450)],
    "gorgoteo_2": [(RONCA, 24.62, 26.22, 0.15, 0.2, 0, 0.7, 0.88), (GARGARA, 9.2, 10.5, 0.2, 0.3, 0.12, 1, 0.8, 450)],
    # Jadeo agónico: una bocanada brusca, más grave que un susto, y un ronquido cortado por debajo.
    "jadeo_1": [("real_fs344415.mp3", 0.07, 0.62, 0.01, 0.15, 0, 1, 0.8), (RONCA, 9.0, 9.6, 0.03, 0.3, 0.02, 0.5, 1)],
    "jadeo_2": [("real_fs344407.mp3", 0.11, 0.6, 0.01, 0.2, 0, 1, 0.8), (RONCA, 21.0, 21.6, 0.03, 0.3, 0.02, 0.5, 1)],
    "arcada_1": [("real_2498.mp3", 0.15, 0.95, 0.03, 0.12, 0, 1, 1)],
    "arcada_2": [("real_2497.mp3", 0.17, 0.85, 0.03, 0.12, 0, 1, 1)],
    "vomito": [("real_2499.mp3", 0.95, 2.1, 0.02, 0.15, 0, 1, 1), (GARGARA, 6.0, 7.1, 0.01, 0.7, 0, 0.7, 1, 450)],
    "tos": [("real_1657.mp3", 0.0, 1.35, 0.005, 0.3, 0, 1, 1)],
    "tos_m": [("real_0654.mp3", 0.55, 1.68, 0.01, 0.15, 0, 1, 1)],
    "sorbo": [("real_1095.mp3", 2.7, 3.72, 0.02, 0.05, 0, 1, 1)],
    "rocio": [("real_0044.mp3", 0.965, 1.3, 0.004, 0.15, 0, 1, 1)],
}
# El aire sigue el movimiento del pecho cuadro a cuadro (src/sonido.js), así que no sirve una respiración ya hecha: aquí se
# arma un soplo continuo con pedacitos del centro de cada inspiración o espiración real. (archivo, centro de cada una, medio ancho)
AIRES = {
    "aire_entra": ("real_2195.flac", [0.6, 4.5, 8.2, 12.0, 15.6, 19.4], 0.32),
    "aire_sale": ("real_2195.flac", [1.8, 5.7, 9.6, 13.3, 17.0], 0.35),
}
# Fondo de cada lugar: (archivo, desde).
FONDOS = {
    "fondo_fentanilo": ("real_1032.mp3", 4.0),
    "fondo_pastillas": ("real_1471.flac", 0.2),
    "fondo_xilazina": ("real_0680.flac", 0.2),
    "fondo_tardio": ("real_0079.mp3", 1.0),
}
AIRE_DURA, FONDO_DURA = 2.4, 6.0  # segundos de la vuelta; en src/sonido.js, VUELTA
SOBRA = 0.15  # al principio y al final: el MP3 agrega silencio en los bordes y la vuelta se hace por dentro
FUERZA = 10 ** (-23 / 20)  # volumen medio de la parte que suena, como lo oye una persona (ponderación A)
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


def oido(x, hz):
    """Ponderación A: cuánto pesa cada frecuencia para el oído. Sin esto, un sonido grave queda más bajito que los demás."""
    f2 = np.fft.rfftfreq(len(x), 1 / hz) ** 2
    a = 1.2589 * 12194 ** 2 * f2 ** 2 / ((f2 + 20.6 ** 2) * np.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2))
    return np.fft.irfft(np.fft.rfft(x) * a, len(x))


def aclarar(x, hz):
    """Sube hasta 6 dB lo que está por encima de unos 500 Hz: una bocina de teléfono casi no da los graves del ronquido ni del jadeo."""
    f = np.fft.rfftfreq(len(x), 1 / hz)
    return np.fft.irfft(np.fft.rfft(x) * (1 + 1 / (1 + (500 / np.maximum(f, 1e-3)) ** 3)), len(x))


def fuerza(x, hz):
    """Volumen medio de los tramos de 50 ms que suenan (los que están a menos de 20 dB del más fuerte)."""
    y, h = oido(x, hz), hz // 20
    p = np.array([np.mean(y[i:i + h] ** 2) for i in range(0, len(y) - h, h)])
    return np.sqrt(p[p > p.max() / 100].mean())


def capa(archivo, a, b, entra, sale, espera, volumen, ritmo, corte=70):
    x, hz = leer(os.path.join(ORIGEN, archivo))
    x = filtrar(x, hz, corte)[int(a * hz):int(b * hz)]
    if archivo == RONCA or "fs3444" in archivo:
        x = aclarar(x, hz)
    n = int(len(x) / hz / ritmo * HZ48)
    x = np.interp(np.arange(n) * ritmo / HZ48 * hz, np.arange(len(x)), x)
    e, s = int(entra * HZ48), int(sale * HZ48)
    x[:e] *= np.sin(np.linspace(0, np.pi / 2, e)) ** 2
    x[-s:] *= np.cos(np.linspace(0, np.pi / 2, s)) ** 2
    return np.concatenate([np.zeros(int(espera * HZ48)), x * volumen / fuerza(x, HZ48)])


def a48(x, hz):
    return np.interp(np.arange(int(len(x) / hz * HZ48)) / HZ48 * hz, np.arange(len(x)), x)


def vuelta(x):
    """Deja el sonido listo para repetirse sin que se note la costura."""
    n = int(SOBRA * HZ48)
    return np.concatenate([x[-n:], x, x[:n]])


def aire(nombre):
    archivo, centros, medio = AIRES[nombre]
    x, hz = leer(os.path.join(ORIGEN, archivo))
    x = a48(filtrar(x, hz, 150), hz)
    g, n, azar = int(0.2 * HZ48), int(AIRE_DURA * HZ48), np.random.default_rng(7)
    y, ventana = np.zeros(n), np.sin(np.pi * (np.arange(g) + 0.5) / g)
    for i in range(0, n, g // 2):
        c = int((azar.choice(centros) + azar.uniform(-medio, medio)) * HZ48)
        trozo = x[max(0, c - g // 2):][:g]
        y[(i + np.arange(g)) % n] += trozo / np.sqrt(np.mean(trozo ** 2)) * ventana
    return vuelta(y)


def fondo(nombre):
    archivo, a = FONDOS[nombre]
    x, hz = leer(os.path.join(ORIGEN, archivo))
    x = a48(filtrar(x, hz, 60), hz)
    n, c = int(FONDO_DURA * HZ48), int(1.0 * HZ48)
    x = x[int(a * HZ48):][:n + c]
    t = np.linspace(0, np.pi / 2, c)
    x[:c] = x[:c] * np.sin(t) + x[n:n + c] * np.cos(t)  # el final se funde con el principio
    return vuelta(x[:n])


def mezcla(nombre):
    capas = [capa(*c) for c in SONIDOS[nombre]]
    x = np.zeros(max(map(len, capas)))
    for c in capas:
        x[:len(c)] += c
    return x


def guardar(nombre, x, kbps=KBPS):
    hz = HZ48
    x = x * FUERZA / fuerza(x, hz)
    if np.abs(x).max() > TOPE:  # los picos se redondean en vez de bajar todo el sonido
        x = np.where(np.abs(x) > TOPE * 0.6, np.sign(x) * TOPE * (0.6 + 0.4 * np.tanh((np.abs(x) / TOPE - 0.6) / 0.4)), x)
    ruta = os.path.join(DESTINO, f"sonido_{nombre}.mp3")
    aud.Sound.buffer(x.astype(np.float32).reshape(-1, 1), hz).resample(HZ, aud.RESAMPLE_QUALITY_HIGH if hasattr(aud, "RESAMPLE_QUALITY_HIGH") else 3).write(
        ruta, rate=HZ, channels=1, format=aud.FORMAT_S16, container=aud.CONTAINER_MP3, codec=aud.CODEC_MP3, bitrate=kbps)
    y, hy = leer(ruta)
    e = np.abs(np.fft.rfft(y)) ** 2
    print(f"{nombre:13s} {len(y) / hy:.2f} s · pico {20 * np.log10(np.abs(y).max()):.1f} dB · volumen {20 * np.log10(fuerza(y, hy)):.1f} dB · "
          f"{100 * e[np.fft.rfftfreq(len(y), 1 / hy) > 400].sum() / e.sum():.0f} % sobre 400 Hz · {os.path.getsize(ruta) / 1024:.1f} KB")


for n in SONIDOS:
    guardar(n, mezcla(n))
for n in AIRES:
    guardar(n, aire(n))
for n in FONDOS:
    guardar(n, fondo(n), 48000)
