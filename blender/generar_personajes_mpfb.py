"""
Genera los personajes realistas del simulador con MPFB (MakeHuman para Blender) y los exporta a GLB.

Requisitos (una sola vez):
  - Extensión MPFB 2 instalada en Blender (extensions.blender.org/add-ons/mpfb).
  - Paquetes CC0 "MakeHuman system assets" y "Faceunits 01" cargados en MPFB
    (Ajustes de MPFB > Asset packs > Load pack from zip, o el operador mpfb.load_pack).

Uso (desde la carpeta del proyecto):
    blender --background --python blender/generar_personajes_mpfb.py -- --out modelos
    blender --background --python blender/generar_personajes_mpfb.py -- --out modelos --solo h1

Qué hace con cada variante de VARIANTES:
  1. Crea el humano (género, edad, mezcla de ancestría, peso) con piel, ojos, cejas, pestañas, dientes, lengua,
     pelo y ropa.
  2. Agrega el rig "Game engine" y cambia el nombre de los huesos a los del simulador (scene.js).
  3. Carga las unidades faciales eyeBlinkLeft/eyeBlinkRight (se cierran los ojos) y jawOpen (se abre la boca y se
     ven los dientes antes de vomitar) y las pasa a cejas, pestañas, dientes, lengua y pelo.
  4. Fija las formas del cuerpo, aplica las máscaras de la ropa y borra la geometría auxiliar.
  5. Mezcla dos pieles de MakeHuman (mismo mapa UV) para lograr tonos intermedios de piel.
  6. Guarda en el color de vértice las zonas de cianosis (labios, uñas y dedos) para el shader de scene.js.
  7. Reduce las texturas, conserva el relieve (mapa normal) de la ropa, oscurece los pliegues con su mapa de oclusión
     y exporta GLB con texturas WebP.
  8. Mete la caña de los zapatos y la media dentro del mahón, para que no lo atraviesen.

Todo lo que usa (MPFB, pieles, ropa, pelo) produce personajes CC0.
"""
import bpy, bmesh, sys, os, argparse, re
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
try:
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService
    from bl_ext.user_default.mpfb.services.faceservice import FaceService
    from bl_ext.user_default.mpfb.services.exportservice import ExportService
    from bl_ext.user_default.mpfb.services.locationservice import LocationService
except ImportError as e:
    raise SystemExit("Falta la extensión MPFB 2 en este Blender (extensions.blender.org/add-ons/mpfb), instalada en el "
                     f"repositorio 'user_default'. Detalle: {e}")

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="modelos")
ap.add_argument("--solo", default="", help="id de una sola variante")
ap.add_argument("--calidad", default="80",
                help="calidad WebP de las texturas al exportar (0-100). Varias separadas por coma exportan un GLB por "
                     "calidad, con el sufijo _q<calidad>, para compararlas")
ap.add_argument("--tex-piel", type=int, default=0, help="lado de la textura de piel en px (0 = el de TEX)")
ap.add_argument("--tex-ropa", type=int, default=0, help="lado máximo de la textura de la ropa en px (0 = el de TEX)")
args = ap.parse_args(argv)

# Diversidad de Puerto Rico: mezclas de ancestría africana, europea y taína/asiática y tonos de piel de claro a oscuro.
# "piel" mezcla dos texturas de MakeHuman: t = 0 es la piel clara, t = 1 la oscura. La luz de la escena aclara
# bastante las caras, así que los tonos medios van por encima de 0.5.
# El simulador escoge al azar entre las variantes del género que pide cada caso; ningún caso queda atado a un tono de piel.
VARIANTES = [
    {"id": "h1", "genero": 1.0, "edad": 0.5, "peso": 0.5, "musculo": 0.5,
     "raza": {"african": 0.30, "caucasian": 0.60, "asian": 0.10},
     "piel": ("young_caucasian_male", "young_african_male", 0.5),     "cejas": "eyebrow001", "pestanas": "eyelashes01", "pelo": "short02", "ropa": ["male_casualsuit03", "shoes01"]},
    {"id": "h2", "genero": 1.0, "edad": 0.68, "peso": 0.62, "musculo": 0.45,
     "raza": {"african": 0.60, "caucasian": 0.40, "asian": 0.0},
     "piel": ("middleage_caucasian_male", "middleage_african_male", 0.8),     "cejas": "eyebrow002", "pestanas": "eyelashes01", "pelo": "short04", "ropa": ["male_casualsuit01", "shoes02"]},
    {"id": "h3", "genero": 1.0, "edad": 0.45, "peso": 0.45, "musculo": 0.55,
     "raza": {"african": 0.15, "caucasian": 0.75, "asian": 0.10},
     "piel": ("young_caucasian_male", "young_african_male", 0.2),     "cejas": "eyebrow003", "pestanas": "eyelashes02", "pelo": "short01", "ropa": ["male_casualsuit05", "shoes01"]},
    {"id": "m1", "genero": 0.0, "edad": 0.45, "peso": 0.5, "musculo": 0.45,
     "raza": {"african": 0.40, "caucasian": 0.50, "asian": 0.10},
     "piel": ("young_caucasian_female", "young_african_female", 0.55),     "cejas": "eyebrow010", "pestanas": "eyelashes03", "pelo": "ponytail01", "ropa": ["female_casualsuit01", "shoes03"]},
    {"id": "m2", "genero": 0.0, "edad": 0.5, "peso": 0.55, "musculo": 0.45,
     "raza": {"african": 0.65, "caucasian": 0.35, "asian": 0.0},
     "piel": ("young_caucasian_female", "young_african_female", 0.85),     "cejas": "eyebrow011", "pestanas": "eyelashes03", "pelo": "afro01", "ropa": ["female_casualsuit01", "shoes03"]},
    # Adolescentes (caso 2). En MPFB, edad 0.1875 = 11 años y 0.5 = 25 años: 0.30 ≈ 16 años.
    # Pelo sin flequillo sobre los ojos (bob01/bob02 los tapan y no se verían las pupilas; bob02 además es rubio platino).
    {"id": "a1", "genero": 0.0, "edad": 0.30, "peso": 0.42, "musculo": 0.4,
     "raza": {"african": 0.35, "caucasian": 0.55, "asian": 0.10},
     "piel": ("young_caucasian_female", "young_african_female", 0.45),     "cejas": "eyebrow010", "pestanas": "eyelashes03", "pelo": "long01", "ropa": ["female_casualsuit01", "shoes03"]},
    {"id": "a2", "genero": 0.0, "edad": 0.30, "peso": 0.48, "musculo": 0.4,
     "raza": {"african": 0.70, "caucasian": 0.30, "asian": 0.0},
     "piel": ("young_caucasian_female", "young_african_female", 0.9),     "cejas": "eyebrow011", "pestanas": "eyelashes03", "pelo": "afro01", "ropa": ["female_casualsuit01", "shoes03"]},
    # Adultos mayores (caso 4). 0.5 = 25 años y 1.0 = 90 años: 0.86 ≈ 72 años. "canas" aclara pelo y cejas hacia gris.
    {"id": "v1", "genero": 1.0, "edad": 0.86, "peso": 0.55, "musculo": 0.35,
     "raza": {"african": 0.25, "caucasian": 0.65, "asian": 0.10},
     "piel": ("old_caucasian_male", "old_african_male", 0.4),     "cejas": "eyebrow002", "pestanas": "eyelashes01", "pelo": "short02", "canas": 0.85, "ropa": ["male_casualsuit01", "shoes02"]},
    {"id": "v2", "genero": 1.0, "edad": 0.86, "peso": 0.6, "musculo": 0.35,
     "raza": {"african": 0.65, "caucasian": 0.35, "asian": 0.0},
     "piel": ("old_caucasian_male", "old_african_male", 0.85),     "cejas": "eyebrow001", "pestanas": "eyelashes01", "pelo": "short04", "canas": 0.75, "ropa": ["male_casualsuit05", "shoes01"]},
    # Caso 3 (callejón): el texto dice que tiene heridas abiertas en las piernas. Los mismos cuerpos de h1 y h2, con
    # los mahones cortados sobre la rodilla ("corto": metros sobre el centro de la rodilla) para que se vean las
    # úlceras que dibuja scene.js. MPFB no trae pantalón corto de hombre: se corta el largo (cortar_pantalon).
    {"id": "c1", "genero": 1.0, "edad": 0.5, "peso": 0.5, "musculo": 0.5,
     "raza": {"african": 0.30, "caucasian": 0.60, "asian": 0.10},
     "piel": ("young_caucasian_male", "young_african_male", 0.5),     "cejas": "eyebrow001", "pestanas": "eyelashes01", "pelo": "short02", "ropa": ["male_casualsuit03", "shoes01"], "corto": 0.08},
    {"id": "c2", "genero": 1.0, "edad": 0.68, "peso": 0.62, "musculo": 0.45,
     "raza": {"african": 0.60, "caucasian": 0.40, "asian": 0.0},
     "piel": ("middleage_caucasian_male", "middleage_african_male", 0.8),     "cejas": "eyebrow002", "pestanas": "eyelashes01", "pelo": "short04", "ropa": ["male_casualsuit01", "shoes02"], "corto": 0.08},
]
# Ropa: male_casualsuit02/04/06 y female_casualsuit01/02 traen el logo de MakeHuman en la camisa, y en el simulador
# del DSPR no debe aparecer la marca de otra organización. Los hombres usan prendas sin logo; a las camisetas de
# mujer se les borra el logo en la textura (LOGOS: centro u, v desde arriba y radio, en fracción de la textura).
# female_casualsuit02 trae pantalón muy corto y female_sportsuit01 un top corto; se usan mahones y camiseta.
LOGOS = {"female_casualsuit01": (0.8125, 0.225, 0.10), "female_casualsuit02": (0.80, 0.225, 0.10)}

# Huesos del rig "Game engine" que usa POSES de scene.js. Los demás (dedos, clavículas, spine_01/02) conservan su nombre.
HUESOS = {"pelvis": "spine", "spine_03": "chest", "neck_01": "neck", "head": "head"}
for lado, s in (("l", "L"), ("r", "R")):
    HUESOS.update({f"upperarm_{lado}": "sh" + s, f"lowerarm_{lado}": "el" + s, f"thigh_{lado}": "hip" + s,
                   f"calf_{lado}": "knee" + s, f"foot_{lado}": "ankle" + s})

# Tamaño máximo de textura por tipo de malla (px). La piel lleva más detalle porque la cámara de cara se acerca.
# Piel en 2048 (el tamaño original de MakeHuman): la ropa tapa casi todo el cuerpo y solo se usa el 28 % de la
# textura (cara, cuello y manos), así que en 1024 la cara se veía lisa, sin poros. En capturas iguales, 2048 con
# WebP 80 se ve tan nítida como 1024 con WebP 90 y pesa la mitad de más (+64 KB por persona). La ropa en 2048 no se
# distingue en la vista general (+170 KB), así que queda en 1024.
# Los ojos usan la textura café por defecto de MPFB (brown_eye.png): scene.js agranda o achica su pupila con un
# shader que depende de la posición de los ojos en esa textura, así que no se cambia por otra.
TEX = {"Piel": 2048, "Ropa": 1024, "Pelo": 1024, "Zapatos": 512, "Ojos": 512, "Cejas": 256, "Pestanas": 256,
       "Dientes": 256, "Lengua": 256}
# Dientes y lengua de MakeHuman (CC0): se ven cuando la boca se abre antes de vomitar (scene.js, clave jawOpen).
DIENTES, LENGUA = "teeth_base", "tongue01"
# Claves de forma que se conservan: los párpados y la apertura de la mandíbula (ARKit, Faceunits 01). MPFB las
# pasa también a cejas, pestañas, dientes y lengua.
CLAVES = ("Basis", "eyeBlinkLeft", "eyeBlinkRight", "jawOpen")
if args.tex_piel:
    TEX["Piel"] = args.tex_piel
if args.tex_ropa:
    TEX["Ropa"] = args.tex_ropa
DATA = LocationService.get_user_data()
# Relieve de la ropa (diciembre de 2026): los pliegues y las costuras que trae MakeHuman. Sin él la tela se veía lisa, como
# plástico. Cuánto se marca y tamaño de su textura por prenda. Solo la oclusión de male_casualsuit01 sirve: las demás
# traen los puños y el cuello en negro.
RELIEVE = {"male_casualsuit01": (1.5, 1024), "male_casualsuit03": (1.3, 1024), "male_casualsuit05": (1.5, 1024),
           "female_casualsuit01": (1.3, 1024), "shoes01": (1.0, 512)}
OCLUSION = {"male_casualsuit01": 0.85}
# Prendas cuya textura tiene el fondo mucho más claro que la tela: de lado o de lejos, el fondo se colaba por las costuras
# como una raya blanca. Se les extiende el color de la orilla (extender_tela). En las demás el fondo se parece a la tela.
FONDO_CLARO = {"female_casualsuit01"}


def textura_de_piel(nombre):
    mhmat = os.path.join(DATA, "skins", nombre, nombre + ".mhmat")
    with open(mhmat, encoding="utf-8") as f:
        m = re.search(r"^diffuseTexture\s+(\S+)", f.read(), re.M)
    return os.path.join(os.path.dirname(mhmat), os.path.basename(m.group(1)))


def pixeles(img):
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a


def mezclar_piel(clara, oscura, t, lado):
    a = bpy.data.images.load(textura_de_piel(clara)); a.scale(lado, lado)
    b = bpy.data.images.load(textura_de_piel(oscura)); b.scale(lado, lado)
    out = bpy.data.images.new("piel", lado, lado, alpha=True)
    out.pixels.foreach_set((1 - t) * pixeles(a) + t * pixeles(b))
    out.pack()
    return out


def quitar_logo(img, u, v_arriba, r):
    """Pinta encima del logo con el color de la tela que lo rodea.

    En un cuadro alrededor del logo, los píxeles que se alejan del color mediano de la tela (el naranja y el gris
    del logo) se reemplazan por el promedio de los demás."""
    w, h = img.size
    a = pixeles(img).reshape(h, w, 4)
    cx, cy, rr = int(u * w), int((1 - v_arriba) * h), int(r * 1.3 * w)
    box = a[cy - rr:cy + rr, cx - rr:cx + rr, :3]
    tela = np.median(box.reshape(-1, 3), axis=0)
    logo = np.linalg.norm(box - tela, axis=2) > 0.12
    # Se agranda la máscara dos píxeles para no dejar bordes del logo.
    for _ in range(2):
        logo = logo | np.roll(logo, 1, 0) | np.roll(logo, -1, 0) | np.roll(logo, 1, 1) | np.roll(logo, -1, 1)
    box[logo] = box[~logo].mean(axis=0)
    a[cy - rr:cy + rr, cx - rr:cx + rr, :3] = box
    img.pixels.foreach_set(a.ravel())
    img.pack()


def extender_tela(img, malla):
    """Pinta todo lo que queda fuera de las piezas de la textura con el color de la orilla más cercana.

    Al achicar la textura, el navegador mezcla los texeles vecinos: junto a una costura entraba el gris claro del fondo."""
    w, h = img.size
    uv = np.empty(len(malla.loops) * 2, dtype=np.float32); malla.uv_layers.active.data.foreach_get("uv", uv)
    malla.calc_loop_triangles()
    tri = np.empty(len(malla.loop_triangles) * 3, dtype=np.int32); malla.loop_triangles.foreach_get("loops", tri)
    dentro = np.zeros((h, w), dtype=bool)
    for (x0, y0), (x1, y1), (x2, y2) in uv.reshape(-1, 2)[tri].reshape(-1, 3, 2) * (w, h) - 0.5:
        d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(d) < 1e-9:
            continue
        # Un texel de más por lado: ese borde ya trae el color de la tela.
        ax, bx = max(0, int(min(x0, x1, x2)) - 1), min(w - 1, int(max(x0, x1, x2)) + 2)
        ay, by = max(0, int(min(y0, y1, y2)) - 1), min(h - 1, int(max(y0, y1, y2)) + 2)
        X, Y = np.meshgrid(np.arange(ax, bx + 1), np.arange(ay, by + 1))
        a = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / d
        b = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / d
        dentro[ay:by + 1, ax:bx + 1] |= (a >= 0) & (b >= 0) & (a + b <= 1)
    A = pixeles(img).reshape(h, w, 4)
    m = dentro.astype(np.float32)[..., None]; C = A[..., :3] * m
    while (m < 0.5).any():
        sc, sm = np.zeros_like(C), np.zeros_like(m)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                sc += np.roll(C, (dy, dx), (0, 1)); sm += np.roll(m, (dy, dx), (0, 1))
        nuevo = (m < 0.5) & (sm > 0.5)
        C = np.where(nuevo, sc / np.maximum(sm, 1e-6), C); m = np.where(nuevo, 1.0, m).astype(np.float32)
    A[..., :3] = C
    img.pixels.foreach_set(A.astype(np.float32).ravel())
    img.pack()


def canas(img, c):
    """Lleva el color del pelo hacia un gris claro (c = 0 sin canas, 1 todo gris). Conserva la transparencia."""
    a = pixeles(img).reshape(-1, 4)
    lum = a[:, :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    gris = (0.5 + 0.45 * lum)[:, None]
    a[:, :3] = a[:, :3] * (1 - c) + gris * c
    img.pixels.foreach_set(a.ravel())
    img.pack()


def oscurecer(img, oclusion, k):
    """Multiplica el color por la oclusión, solo en los pliegues finos. Las dos usan las mismas UV.

    La oclusión de MakeHuman también oscurece zonas grandes (el lado de la manga que mira al cuerpo con los brazos
    abiertos): al levantar el brazo se veía una franja gris. Se divide entre su promedio alrededor, así solo quedan los
    pliegues; las sombras grandes las calcula el navegador."""
    oclusion.scale(*img.size)
    w, h = img.size
    a, o = pixeles(img).reshape(h, w, 4), pixeles(oclusion).reshape(h, w, 4)[..., :3].mean(axis=2)
    fondo = np.median(np.concatenate([o[0], o[-1], o[:, -1]]))  # fuera de la ropa la imagen es de un solo valor
    m = (np.abs(o - fondo) > 0.01).astype(np.float32)

    def promedio(x, r):
        for eje in (0, 1):
            c = np.cumsum(np.pad(x, [(r + 1, r) if e == eje else (0, 0) for e in (0, 1)]), axis=eje, dtype=np.float64)
            n = c.shape[eje]
            x = (np.take(c, range(2 * r + 1, n), axis=eje) - np.take(c, range(n - 2 * r - 1), axis=eje)) / (2 * r + 1)
        return x
    r = w // 48
    alrededor = promedio(promedio(o * m, r), r) / np.maximum(promedio(promedio(m, r), r), 1e-3)
    pliegue = np.where(m > 0, np.minimum(1.0, o / np.maximum(alrededor, 1e-3)), 1.0)
    a[..., :3] *= (1 - k * (1 - pliegue))[..., None]
    img.pixels.foreach_set(a.astype(np.float32).ravel())
    img.pack()


def meter_zapatos(rig, v):
    """La caña de los zapatos (y la media) que queda debajo del mahón se recoge hacia el centro de la pierna.

    Los botines de shoes03 y las medias de shoes02 son más anchos que el ruedo: salían a través de la tela como manchas
    negras o blancas. Desde el centro de cada pierna se busca la tela en la dirección de cada vértice y se deja a no más
    de 0.82 de esa distancia."""
    zap = [o for o in rig.children if o.type == 'MESH' and o.name.split(".", 1)[-1].startswith("shoes")]
    ropa = next(o for o in rig.children if o.type == 'MESH' and o.name.split(".", 1)[-1] == v["ropa"][0])
    if not zap:
        return
    mw = ropa.matrix_world
    bm = bmesh.new(); bm.from_mesh(ropa.data); bm.transform(mw)
    arbol = BVHTree.FromBMesh(bm); bm.free()
    puntos = [mw @ p.co for p in ropa.data.vertices]
    movidos = 0
    for o in zap:
        m, inv = o.matrix_world, o.matrix_world.inverted()
        for lado in (1, -1):
            pierna = [p for p in puntos if p.x * lado > 0 and p.z < 0.3]
            ruedo = min(p.z for p in pierna)
            for p in o.data.vertices:
                w = m @ p.co
                if w.x * lado <= 0 or w.z < ruedo - 0.004:
                    continue
                cerca = [q for q in pierna if abs(q.z - max(w.z, ruedo + 0.01)) < 0.025]
                c = sum(cerca, Vector()) / len(cerca); c.z = w.z
                d = w - c
                if d.length < 1e-4:
                    continue
                golpe = arbol.ray_cast(Vector((c.x, c.y, max(w.z, ruedo + 0.003))), d.normalized(), 0.2)
                if golpe[3] is None:
                    continue
                tope = golpe[3] * (0.82 if w.z > ruedo + 0.012 else 0.92)
                if d.length > tope:
                    p.co = inv @ (c + d.normalized() * tope); movidos += 1
        o.data.update()
    print(f"ZAPATOS {v['id']}: {movidos} vértices recogidos dentro del mahón")


def altura_corte(rig, v):
    """Altura (z del mundo, persona de pie en reposo) del ruedo del pantalón corto: v["corto"] sobre la rodilla."""
    rodilla = sum((rig.matrix_world @ rig.data.bones[f"calf_{s}"].head_local).z for s in "lr") / 2
    return rodilla + v["corto"]


def restaurar_piernas(body, rig, v):
    """Devuelve la piel de las piernas que la máscara del pantalón largo borraría.

    MPFB borra el cuerpo que queda debajo de la ropa (grupo "Delete" y modificador MASK) para que no la atraviese.
    Con el pantalón cortado, la piel entre los zapatos y un poco más arriba del ruedo tiene que quedarse: se saca de
    los grupos de las máscaras. Los pies siguen borrados dentro de los zapatos, y el muslo debajo del pantalón corto
    también, salvo 6 cm sobre el ruedo para que no se vea hueco al mirar por la pierna del pantalón.

    Abajo se recupera también una vuelta de la malla que queda 4 cm dentro de la media: las vueltas de la canilla
    están a unos 5 cm, y si la piel empezara justo sobre la media quedaría un hueco entre las dos (pasaba con
    shoes02, cuya máscara sube más que la de shoes01)."""
    zc = altura_corte(rig, v)
    zap = [o for o in rig.children if o.type == 'MESH' and o.name.split(".", 1)[-1].startswith("shoes")]
    tope_zapato = max((o.matrix_world @ p.co).z for o in zap for p in o.data.vertices) if zap else -1.0
    lo, hi = tope_zapato - 0.04, zc + 0.06
    mw = body.matrix_world
    idx = [p.index for p in body.data.vertices if lo < (mw @ p.co).z < hi]
    # Solo las máscaras que borran (invertidas, grupos "Delete.<prenda>"). La máscara "body" hace lo contrario:
    # deja solo los vértices de su grupo y quita la geometría auxiliar; sacar las piernas de ella las borraría.
    grupos = {m.vertex_group for m in body.modifiers if m.type == 'MASK' and m.vertex_group and m.invert_vertex_group}
    for g in grupos:
        if g in body.vertex_groups:
            body.vertex_groups[g].remove(idx)
    print(f"PIERNAS {v['id']}: ruedo a {zc:.3f} m, piel recuperada entre {lo:.3f} y {hi:.3f} m ({len(idx)} vértices, grupos {sorted(grupos)})")


def cortar_pantalon(rig, v):
    """Corta el pantalón largo (v["ropa"][0]) a la altura del ruedo y le hace un doblez hacia afuera.

    El corte deja una orilla sin grosor; el doblez (bajar 2 mm, salir 5 mm y subir 3 cm por fuera de la pierna)
    le da el grosor de la tela doblada, como un mahón cortado y enrollado. Los pesos de los huesos y las UV de los
    vértices nuevos salen de la orilla del corte; las UV del doblez siguen la tela de más arriba, así el mahón no
    se estira."""
    nombre = v["ropa"][0]
    ropa = next(o for o in rig.children if o.type == 'MESH' and o.name.split(".", 1)[-1] == nombre)
    zc = altura_corte(rig, v)
    mw = ropa.matrix_world
    inv = mw.inverted()
    bm = bmesh.new(); bm.from_mesh(ropa.data)
    plano = inv @ Vector((0, 0, zc))
    normal = (inv.to_3x3() @ Vector((0, 0, 1))).normalized()
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5,
                           plane_co=plano, plane_no=normal, clear_inner=True)
    uv = bm.loops.layers.uv.active
    orilla = [e for e in bm.edges if e.is_boundary and all(abs((mw @ p.co).z - zc) < 1e-4 for p in e.verts)]
    if not orilla:
        raise SystemExit(f"{v['id']}: el corte a {zc:.3f} m no encontró la pierna del pantalón {nombre}.")

    def uv_de(p):
        return next(l[uv].uv.copy() for l in p.link_loops)

    # UV hacia arriba en cada vértice de la orilla: diferencia de UV por metro con el vecino de más arriba.
    sube = {}
    for e in orilla:
        for p in e.verts:
            if p in sube:
                continue
            arriba = max((x.other_vert(p) for x in p.link_edges), key=lambda q: (mw @ q.co).z)
            dz = max(1e-4, (mw @ arriba.co).z - (mw @ p.co).z)
            sube[p] = ((uv_de(arriba) - uv_de(p)) / dz, uv_de(p))
    # Cada pierna por separado (x del mundo a cada lado), con el centro de su ruedo.
    for lado in (1, -1):
        aristas = [e for e in orilla if lado * sum((mw @ p.co).x for p in e.verts) > 0]
        if not aristas:
            continue
        ps = {p for e in aristas for p in e.verts}
        centro = sum((mw @ p.co for p in ps), Vector()) / len(ps)
        afuera = {p: Vector((((mw @ p.co) - centro).x, ((mw @ p.co) - centro).y, 0)).normalized() for p in ps}
        origen = {p: p for p in ps}
        frontera = aristas
        for paso, (sal, alto) in enumerate(((0.005, -0.002), (0.006, 0.03))):
            r = bmesh.ops.extrude_edge_only(bm, edges=frontera)
            nuevos = [g for g in r["geom"] if isinstance(g, bmesh.types.BMVert)]
            for q in nuevos:
                # El vértice nuevo viene de uno de la orilla: el más cercano antes de moverlo.
                src = min(ps, key=lambda p: (p.co - q.co).length) if paso == 0 else origen[min(origen_prev, key=lambda p: (p.co - q.co).length)]
                origen[q] = src
                base = mw @ src.co
                q.co = inv @ (Vector((base.x, base.y, zc)) + afuera[src] * sal + Vector((0, 0, alto)))
                grad, uv0 = sube[src]
                for l in q.link_loops:
                    l[uv].uv = uv0 + grad * abs(alto)
            origen_prev = nuevos
            frontera = [g for g in r["geom"] if isinstance(g, bmesh.types.BMEdge) and all(p in nuevos for p in g.verts)]
    bm.to_mesh(ropa.data); bm.free()
    ropa.data.update()
    print(f"PANTALON {v['id']}: {nombre} cortado a {zc:.3f} m con doblez de 3 cm")


def crear(v):
    info = HumanService._create_default_human_info_dict()
    info["name"] = "persona_" + v["id"]
    info["phenotype"].update({"gender": v["genero"], "age": v["edad"], "weight": v["peso"], "muscle": v["musculo"], "race": v["raza"]})
    info["rig"] = "game_engine"
    info["eyes"] = "low-poly/low-poly.mhclo"
    info["eyebrows"] = f"{v['cejas']}/{v['cejas']}.mhclo"
    info["eyelashes"] = f"{v['pestanas']}/{v['pestanas']}.mhclo"
    info["teeth"] = f"{DIENTES}/{DIENTES}.mhclo"
    info["tongue"] = f"{LENGUA}/{LENGUA}.mhclo"
    info["hair"] = f"{v['pelo']}/{v['pelo']}.mhclo"
    info["clothes"] = [f"{c}/{c}.mhclo" for c in v["ropa"]]
    info["skin_mhmat"] = f"skins/{v['piel'][0]}/{v['piel'][0]}.mhmat"
    info["skin_material_type"] = "MAKESKIN"
    info["eyes_material_type"] = "MAKESKIN"
    settings = HumanService.get_default_deserialization_settings()
    settings["subdiv_levels"] = 0
    body = HumanService.deserialize_from_dict(info, settings)
    rig = body.parent

    # Formas del cuerpo fijas; solo quedan los párpados y la mandíbula como claves de forma (CLAVES).
    TargetService.bake_targets(body)
    FaceService.load_targets(body, load_microsoft_visemes=False, load_meta_visemes=False, load_arkit_faceunits=True)
    for kb in list(body.data.shape_keys.key_blocks):
        if kb.name not in CLAVES:
            body.shape_key_remove(kb)
    FaceService.interpolate_targets(body)
    if v.get("corto"):
        restaurar_piernas(body, rig, v)
    ExportService.bake_modifiers_remove_helpers(body, bake_masks=True, bake_subdiv=False, remove_helpers=True, also_proxy=True)
    for m in list(body.modifiers):
        if m.type in ("MASK", "SUBSURF"):
            body.modifiers.remove(m)
    if v.get("corto"):
        cortar_pantalon(rig, v)
    else:
        meter_zapatos(rig, v)

    # Zonas de cianosis en el color de vértice: rojo = labios, verde = uñas, azul = dedos (falanges 2 y 3).
    # Labios y uñas llevan una orilla suave de dos anillos; los dedos usan el peso de sus huesos, que ya es gradual.
    n = len(body.data.vertices)
    ed = np.empty(len(body.data.edges) * 2, dtype=np.int32); body.data.edges.foreach_get("vertices", ed); ed = ed.reshape(-1, 2)

    def pesos(nombres):
        idx = {body.vertex_groups[g].index for g in nombres if g in body.vertex_groups}
        w = np.zeros(n, dtype=np.float32)
        for vert in body.data.vertices:
            for ge in vert.groups:
                if ge.group in idx:
                    w[vert.index] = max(w[vert.index], ge.weight)
        return w

    def orilla(w, anillos=2):
        for _ in range(anillos):
            nb = np.zeros(n, dtype=np.float32)
            np.maximum.at(nb, ed[:, 0], w[ed[:, 1]]); np.maximum.at(nb, ed[:, 1], w[ed[:, 0]])
            w = np.maximum(w, nb * 0.5)
        return w

    dedos = [g.name for g in body.vertex_groups if re.fullmatch(r"(index|middle|ring|pinky|thumb)_0[23]_[lr]", g.name)]
    attr = body.data.color_attributes.new("cianosis", 'FLOAT_COLOR', 'POINT')
    col = np.zeros((n, 4), dtype=np.float32)
    col[:, 0] = orilla(pesos(["lips"])); col[:, 1] = orilla(pesos(["fingernails", "toenails"])); col[:, 2] = pesos(dedos); col[:, 3] = 1
    attr.data.foreach_set("color", col.ravel())
    body.data.color_attributes.active_color = attr

    # Nombres de huesos del simulador (Blender cambia también los grupos de vértices).
    for viejo, nuevo in HUESOS.items():
        rig.data.bones[viejo].name = nuevo
    rig.name = "Esqueleto"

    # Materiales con nombres estables para scene.js y texturas más livianas.
    for o in rig.children:
        if o.type != 'MESH':
            continue
        nombre = o.name.split(".", 1)[-1]
        if o == body:
            tipo = "Piel"
        elif nombre in v["ropa"]:
            tipo = "Zapatos" if nombre.startswith("shoes") else "Ropa"
        elif nombre == v["pelo"]:
            tipo = "Pelo"
        elif nombre == v["cejas"]:
            tipo = "Cejas"
        elif nombre == v["pestanas"]:
            tipo = "Pestanas"
        elif nombre == DIENTES:
            tipo = "Dientes"
        elif nombre == LENGUA:
            tipo = "Lengua"
        else:
            tipo = "Ojos"
        o.name = tipo if tipo != "Ropa" else "Ropa_" + nombre
        for mat in o.data.materials:
            mat.name = o.name
            nodes = mat.node_tree.nodes
            es = lambda nd, que: nd.type == 'TEX_IMAGE' and nd.image and re.search(que, nd.image.name, re.I)
            for nd in list(nodes):
                if es(nd, "_ao") and nombre in OCLUSION:
                    color = next(x for x in nodes if es(x, "diffuse"))
                    oscurecer(color.image, nd.image, OCLUSION[nombre])
                if es(nd, "_ao") or (nombre not in RELIEVE and (nd.type == 'NORMAL_MAP' or es(nd, "normal"))):
                    nodes.remove(nd)
                elif nd.type == 'NORMAL_MAP':
                    nd.inputs["Strength"].default_value = RELIEVE[nombre][0]
            if nombre in RELIEVE and not any(nd.type == 'NORMAL_MAP' and nd.outputs[0].links for nd in nodes):
                raise SystemExit(f"{v['id']}: {nombre} no trajo su mapa de relieve.")
            for nd in nodes:
                if es(nd, "normal"):
                    lado = RELIEVE[nombre][1]
                    if max(nd.image.size) > lado:
                        nd.image.scale(lado, lado)
                    if nombre == "male_casualsuit01":  # el nombre de MakeHuman en la esquina (fuera de la ropa)
                        a = pixeles(nd.image).reshape(lado, lado, 4)
                        a[int(lado * 0.94):, :int(lado * 0.2), :3] = (0.5, 0.5, 1.0)
                        nd.image.pixels.foreach_set(a.ravel())
                    nd.image.pack()
                elif nd.type == 'TEX_IMAGE' and nd.image:
                    if tipo == "Piel":
                        nd.image = mezclar_piel(*v["piel"], TEX["Piel"])
                    else:
                        if max(nd.image.size) > TEX[tipo]:
                            nd.image.scale(TEX[tipo], TEX[tipo])
                            nd.image.pack()
                        if nombre in LOGOS and "diffuse" in nd.image.name:
                            quitar_logo(nd.image, *LOGOS[nombre])
                        if nombre in FONDO_CLARO and "diffuse" in nd.image.name:
                            extender_tela(nd.image, o.data)
                        if v.get("canas") and tipo in ("Pelo", "Cejas") and not re.search(r"normal|_ao|bump", nd.image.name, re.I):
                            canas(nd.image, v["canas"])
    return rig


def exportar(rig, ruta, calidad):
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    for o in rig.children:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=ruta, export_format='GLB', use_selection=True, export_apply=False,
        export_skins=True, export_morph=True, export_morph_normal=False, export_try_sparse_sk=True,
        export_animations=False, export_yup=True, export_tangents=False,
        export_vertex_color='ACTIVE', export_image_format='WEBP', export_image_quality=calidad)


_ids = [v["id"] for v in VARIANTES]
_desconocidos = [s for s in args.solo.split(",") if s and s not in _ids]
if _desconocidos:
    raise SystemExit(f"--solo: no hay ninguna variante llamada {', '.join(_desconocidos)}. Usa una o varias de: {', '.join(_ids)}.")
os.makedirs(args.out, exist_ok=True)
calidades = [int(c) for c in args.calidad.split(",")]
for v in VARIANTES:
    if args.solo and v["id"] not in args.solo.split(","):
        continue
    bpy.ops.wm.read_homefile(use_empty=True)
    rig = crear(v)
    for cal in calidades:
        sufijo = f"_q{cal}" if len(calidades) > 1 else ""
        ruta = os.path.abspath(os.path.join(args.out, f"persona_{v['id']}{sufijo}.glb"))
        exportar(rig, ruta, cal)
        print("GLB exportado:", ruta, round(os.path.getsize(ruta) / 1024), "KB")
