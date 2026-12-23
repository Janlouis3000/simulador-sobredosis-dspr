"""
Revelado de la película de cine.py: brillo del lente, destellos, color y video. Trabaja con los EXR (luz lineal, sin
recortar), así que se puede repetir sin volver a dibujar. Solo usa Blender y numpy: no hay que instalar nada.

Uso:
    node scripts/blender.js blender/cine_color.py --dir cine                       cuadros -> cine/png -> cine/pelicula.mp4
    node scripts/blender.js blender/cine_color.py --dir cine --foto fotos/x.exr    una foto fija (PNG al lado)

Orden, como en un laboratorio de cine:
  1. En luz lineal: resplandor (bloom) y halo rojizo de la película (halation), destello horizontal anamórfico y
     reflejos dentro del lente (flare) que nacen de lo que de verdad está muy brillante en el cuadro: la ventana.
  2. Aberración cromática y viñeta muy leves, de lente real.
  3. AgX: pasa la luz a pantalla sin quemar los brillos ni volver neón los colores (la misma curva que usa three.js).
  4. Color: sombras hacia azul verdoso, luces cálidas, contraste. La piel y los labios se quedan legibles.
  5. Grano de película, que además tapa el ruido fino del dibujo.
"""
import bpy, sys, os, argparse, glob
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--dir", required=True)
ap.add_argument("--foto", default="", help="uno o varios EXR separados por coma, relativos a --dir")
ap.add_argument("--exp", type=float, default=0.0, help="ajuste general de exposición, en pasos")
ap.add_argument("--solo-video", action="store_true")
ap.add_argument("--sin-video", action="store_true")
ap.add_argument("--salida", default="pelicula.mp4")
ap.add_argument("--fps", type=int, default=24)
args = ap.parse_args(argv)
DIR = os.path.abspath(args.dir)
ORDEN = ["cuarto", "cara", "dosis", "lado"]
# Exposición de cada toma (en pasos) para que todas se lean parejo.
# Los destellos solo salen en la toma donde se ve la ventana. En las demás serían manchas sin causa, y una mancha
# rojiza sobre la ropa se podría leer como sangre: por eso tampoco hay reflejos rojos.
DESTELLO = {"cuarto"}
EXPO = {"cuarto": 0.80, "cara": 0.25, "dosis": 0.30, "lado": 0.60}


def leer(ruta):
    im = bpy.data.images.load(ruta, check_existing=False)
    w, h = im.size
    a = np.empty(w * h * 4, dtype=np.float32); im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1, :, :3].copy()  # de arriba hacia abajo


def guardar(ruta, rgb):
    h, w = rgb.shape[:2]
    im = bpy.data.images.new("salida", w, h, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'sRGB'
    a = np.ones((h, w, 4), dtype=np.float32); a[..., :3] = np.clip(rgb, 0, 1)
    im.pixels.foreach_set(a[::-1].ravel())
    im.filepath_raw = ruta; im.file_format = 'PNG'; im.save()
    bpy.data.images.remove(im)


def mitad(a):
    h, w = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2
    a = a[:h, :w]
    return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4


def agrandar(a, h, w):
    y = np.clip((np.arange(h) + 0.5) * a.shape[0] / h - 0.5, 0, a.shape[0] - 1); x = np.clip((np.arange(w) + 0.5) * a.shape[1] / w - 0.5, 0, a.shape[1] - 1)
    y0, x0 = y.astype(int), x.astype(int); y1, x1 = np.minimum(y0 + 1, a.shape[0] - 1), np.minimum(x0 + 1, a.shape[1] - 1)
    fy, fx = (y - y0)[:, None, None].astype(np.float32), (x - x0)[None, :, None].astype(np.float32)
    f0 = a[y0]; f1 = a[y1]
    return (f0[:, x0] * (1 - fx) + f0[:, x1] * fx) * (1 - fy) + (f1[:, x0] * (1 - fx) + f1[:, x1] * fx) * fy


def suave(a, n=1):
    for _ in range(n):
        p = np.pad(a, ((2, 2), (0, 0), (0, 0)), mode='edge')
        a = (p[:-4] + 4 * p[1:-3] + 6 * p[2:-2] + 4 * p[3:-1] + p[4:]) / 16
        p = np.pad(a, ((0, 0), (2, 2), (0, 0)), mode='edge')
        a = (p[:, :-4] + 4 * p[:, 1:-3] + 6 * p[:, 2:-2] + 4 * p[:, 3:-1] + p[:, 4:]) / 16
    return a


def lente(a, destello=True):
    h, w = a.shape[:2]
    # Resplandor: suma de versiones cada vez más borrosas; el lente real reparte una fracción pequeña de la luz.
    niveles, x = [], a
    n = max(4, int(np.log2(w / 30)))
    for _ in range(n):
        x = suave(mitad(x)); niveles.append(x)
    bloom = niveles[-1]
    for k in range(n - 2, -1, -1):
        bloom = niveles[k] * 0.55 + agrandar(bloom, *niveles[k].shape[:2])
    bloom = agrandar(bloom, h, w) / (1 + 0.55 * (n - 1))
    # Halo de la película: el rojo rebota en la base alrededor de lo muy brillante.
    k = min(2, n - 1)
    lum = niveles[k].max(-1, keepdims=True)
    halo = agrandar(suave(np.maximum(lum - 3.0, 0), 3), h, w) * np.array([1.0, 0.26, 0.08], dtype=np.float32)
    out = a * 0.93 + bloom * 0.07 + halo * 0.035
    # Destellos: solo de lo que pasa de 3 veces el blanco (la ventana con el cielo).
    k = min(2, n - 1); fu = np.minimum(np.maximum(niveles[k] - 3.2, 0), 60.0)
    if destello and fu.max() > 0:
        fh, fw = fu.shape[:2]
        # Raya anamórfica: el brillo se corre a lo ancho, azulado.
        raya = fu.mean(-1, keepdims=True)
        for paso in (1, 2, 4, 8, 16, 32, 64):
            if paso * 2 >= fw:
                break
            p = np.pad(raya, ((0, 0), (paso, paso), (0, 0)))
            raya = 0.5 * raya + 0.25 * (p[:, 2 * paso:] + p[:, :-2 * paso])
        out += agrandar(raya, h, w) * np.array([0.35, 0.62, 1.0], dtype=np.float32) * 0.030
        # Reflejos entre los cristales: copias invertidas, de otro tamaño y color, del otro lado del centro.
        yy, xx = np.mgrid[0:fh, 0:fw]; cx, cy = (fw - 1) / 2, (fh - 1) / 2
        r2 = ((xx - cx) / cx) ** 2 + ((yy - cy) / cy) ** 2
        blando = suave(fu, 2)
        for esc, col, f in ((-1.7, (0.55, 0.75, 0.80), 0.0012), (-0.8, (0.8, 0.75, 0.5), 0.0030), (-3.2, (0.4, 0.55, 1.0), 0.0030), (2.6, (0.5, 0.6, 0.95), 0.0018)):
            sx = np.clip(((xx - cx) * esc + cx).round().astype(int), -1, fw); sy = np.clip(((yy - cy) * esc + cy).round().astype(int), -1, fh)
            ok = (sx >= 0) & (sx < fw) & (sy >= 0) & (sy < fh)
            g = np.where(ok[..., None], blando[np.clip(sy, 0, fh - 1), np.clip(sx, 0, fw - 1)], 0)
            g = suave(g, 4) * np.clip(1.4 - 0.7 * r2, 0, 1)[..., None]
            out += agrandar(g.astype(np.float32), h, w) * np.array(col, dtype=np.float32) * f * 6
    # Aberración cromática: el rojo y el azul no caen exactamente en el mismo punto hacia las orillas.
    ab = 0.0007
    for c, s in ((0, 1 + ab), (2, 1 - ab)):
        x = np.clip((np.arange(w) - w / 2) / s + w / 2, 0, w - 1.001); y = np.clip((np.arange(h) - h / 2) / s + h / 2, 0, h - 1.001)
        x0, y0 = x.astype(int), y.astype(int); fx, fy = (x - x0)[None].astype(np.float32), (y - y0)[:, None].astype(np.float32)
        q = out[..., c]; q0, q1 = q[y0], q[np.minimum(y0 + 1, h - 1)]
        x1 = np.minimum(x0 + 1, w - 1)
        out[..., c] = (q0[:, x0] * (1 - fx) + q0[:, x1] * fx) * (1 - fy) + (q1[:, x0] * (1 - fx) + q1[:, x1] * fx) * fy
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r2 = ((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (w / 2)) ** 2
    return out * (1 / (1 + 0.30 * r2) ** 2)[..., None]


# AgX (Troy Sobotka), en la aproximación de Benjamin Wrensch que también usan Filament y three.js.
REC2020 = np.array([[0.6274, 0.3293, 0.0433], [0.0691, 0.9195, 0.0113], [0.0164, 0.0880, 0.8956]], dtype=np.float32)
DE2020 = np.array([[1.6605, -0.5876, -0.0728], [-0.1246, 1.1329, -0.0083], [-0.0182, -0.1006, 1.1187]], dtype=np.float32)
DENTRO = np.array([[0.856627153315983, 0.0951212405381588, 0.0482516061458583], [0.137318972929847, 0.761241990602591, 0.101439036467562], [0.11189821299995, 0.0767994186031903, 0.811302368396859]], dtype=np.float32)
FUERA = np.array([[1.1271005818144368, -0.11060664309660323, -0.016493938717834573], [-0.1413297634984383, 1.157823702216272, -0.016493938717834257], [-0.14132976349843826, -0.11060664309660294, 1.2519364065950405]], dtype=np.float32)


def agx(a, potencia=1.18, sat=1.12):
    x = np.maximum(a @ REC2020.T, 0) @ DENTRO.T
    x = np.clip((np.log2(np.maximum(x, 1e-10)) + 12.47393) / (4.026069 + 12.47393), 0, 1)
    x2 = x * x; x4 = x2 * x2
    x = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232
    x = np.maximum(x, 0) ** potencia
    l = (x @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32))[..., None]
    x = l + (x - l) * sat
    x = np.maximum(x @ FUERA.T, 0) ** 2.2
    x = np.clip(x @ DE2020.T, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


def color(x):
    l = (x @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32))[..., None]
    som, luz = np.clip(1 - l * 2.2, 0, 1) ** 1.5, np.clip((l - 0.45) * 1.8, 0, 1)
    x = x + som * np.array([-0.012, 0.004, 0.018], dtype=np.float32) + luz * np.array([0.020, 0.006, -0.022], dtype=np.float32)
    x = np.clip(x, 0, 1)
    s = x * x * (3 - 2 * x)  # contraste en S, a un cuarto
    return x * 0.75 + s * 0.25


def grano(x, semilla):
    h, w = x.shape[:2]
    rng = np.random.default_rng(semilla)
    g = rng.normal(0, 1, (h, w, 1)).astype(np.float32); g = g * 0.65 + suave(g) * 1.0
    c = rng.normal(0, 1, (h, w, 3)).astype(np.float32); c = suave(c) * 0.7
    l = x.mean(-1, keepdims=True)
    return x + (g + c * 0.35) * 0.0105 * (0.35 + 1.3 * np.sqrt(np.clip(l * (1 - l), 0, 1)))


def revelar(ruta, salida, toma, semilla=1):
    a = np.nan_to_num(leer(ruta), nan=0, posinf=100)
    # La bruma va en su propia capa, a media resolución (cine.py, capa()).
    b = ruta.replace(".exr", "_bruma.exr") if args.foto else ruta.replace(os.sep + "exr" + os.sep, os.sep + "exr_bruma" + os.sep)
    if os.path.exists(b):
        a = a + agrandar(np.nan_to_num(leer(b), nan=0, posinf=100), *a.shape[:2])
    elif not args.foto:
        raise SystemExit("Falta la capa de bruma: " + b + ". Corre cine.py --render --capa bruma.")
    a = np.minimum(a, 200) * 2 ** (EXPO.get(toma, 0) + args.exp)
    guardar(salida, grano(color(agx(lente(a, toma in DESTELLO))), semilla))


def video(archivos):
    e = bpy.data.scenes.new("Montaje"); bpy.context.window.scene = e if bpy.context.window else e
    w, h = bpy.data.images.load(archivos[0]).size
    e.render.resolution_x, e.render.resolution_y, e.render.resolution_percentage = w - w % 2, h - h % 2, 100
    e.render.fps = args.fps; e.frame_start = 1; e.frame_end = len(archivos)
    e.view_settings.view_transform = 'Standard'; e.view_settings.look = 'None'
    se = e.sequence_editor_create()
    tiras = se.strips if hasattr(se, "strips") else se.sequences
    t = tiras.new_image("pelicula", archivos[0], 1, 1)
    for f in archivos[1:]:
        t.elements.append(os.path.basename(f))
    t.frame_final_duration = len(archivos)
    n = len(archivos)
    a, z = min(14, n // 3), min(22, n // 3)
    for f, v in ((1, 0.0), (a, 1.0), (n - z, 1.0), (n, 0.0)):
        t.blend_alpha = v; t.keyframe_insert("blend_alpha", frame=f)
    im = e.render.image_settings
    if hasattr(im, "media_type"):
        im.media_type = 'VIDEO'
    im.file_format = 'FFMPEG'
    ff = e.render.ffmpeg; ff.format = 'MPEG4'; ff.codec = 'H264'; ff.constant_rate_factor = 'HIGH'; ff.ffmpeg_preset = 'BEST'; ff.gopsize = 24; ff.audio_codec = 'NONE'
    e.render.filepath = os.path.join(DIR, args.salida); e.render.use_file_extension = False
    e.render.use_sequencer = True; e.render.use_compositing = False
    bpy.ops.render.render(animation=True, scene=e.name)
    print("VIDEO", e.render.filepath, round(os.path.getsize(e.render.filepath) / 1e6, 1), "MB", f"{w}x{h}", f"{len(archivos) / args.fps:.1f} s")


if args.foto:
    for f in args.foto.split(","):
        r = os.path.join(DIR, f); toma = os.path.basename(f).split("_")[0]
        revelar(r, r.replace(".exr", ".png"), toma); print("REVELADA", r.replace(".exr", ".png"))
else:
    os.makedirs(os.path.join(DIR, "png"), exist_ok=True)
    todos = []
    for toma in ORDEN:
        for f in sorted(x for x in glob.glob(os.path.join(DIR, "exr", toma, "*.exr")) if "_tmp" not in x):
            s = os.path.join(DIR, "png", f"{len(todos):05d}.png"); todos.append(s)
            if not args.solo_video and not (os.path.exists(s) and os.path.getmtime(s) > max(os.path.getmtime(f), os.path.getmtime(__file__))):
                revelar(f, s, toma, len(todos))
    if not todos:
        raise SystemExit("No hay cuadros en " + os.path.join(DIR, "exr") + ". Primero corre cine.py --render.")
    print("REVELADOS", len(todos))
    if not args.sin_video:
        video(todos)
