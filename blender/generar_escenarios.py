"""
Genera los cuatro escenarios del simulador en Blender, hornea su luz con Cycles y los exporta a GLB.

Uso (desde la carpeta del proyecto):
    blender --background --python blender/generar_escenarios.py -- --out modelos
    blender --background --python blender/generar_escenarios.py -- --out modelos --solo fentanilo --muestras 32

Qué hace con cada escenario:
  1. Arma el cuarto (piso, dos paredes) y los muebles simples con biseles, con materiales procedurales de Blender
     (losa, madera, concreto, ladrillo, repello, tela, alfombra). Los muebles y enseres de la Asset Store
     (House Interior y Appliances) se leen del proyecto de Unity (--unity) con mueble().
  2. Pone la luz de cada escenario (LUZ): el sol que entra por una ventana de verdad, con las mismas medidas que usa
     src/iluminacion.js en vivo, el cielo que entra por ella, un relleno del lado de la cámara y las lámparas del lugar.
  3. Hornea en dos texturas (piso y resto) la luz difusa (directa + rebotada) y el color, y las combina:
     color × luz. La luz se suaviza para quitar el ruido de Cycles; el color queda nítido.
  4. Cambia los materiales a negro con la textura horneada como emisión: en three.js eso muestra la luz
     horneada y deja que el navegador agregue los reflejos (la rugosidad se conserva por material).
  5. Los objetos que brillan o reflejan (espejo, grifos, bombillas, pantalla de la lámpara) no se
     hornean: se exportan con su material normal.

Coordenadas: las posiciones se escriben como en scene.js (x, y arriba, z hacia la cámara) y P() las pasa a
Blender (z arriba). La pared de fondo está en z = -1.75 y la izquierda en x = -1.45, como en ambiente.js.
"""
import bpy, bmesh, sys, os, math, argparse, re, shutil, tempfile
import numpy as np
from mathutils import Vector, Matrix

# La luz horneada se guarda dividida entre RANGO y el material la multiplica otra vez: lo que queda cerca de una lámpara
# puede pasar de 1 y el navegador lo revela sin cortarlo en blanco.
RANGO = 1.8

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="modelos")
ap.add_argument("--solo", default="")
ap.add_argument("--muestras", type=int, default=128)
# Tamaños de los atlas horneados. Se compararon en capturas iguales (misma cámara, persona y luz):
# - Todo en 4096 deja nítidas las juntas del piso y las franjas de la alfombra, pero duplica el GLB (+535 KB en el
#   baño) y cuadruplica la memoria de la tarjeta gráfica; paredes y muebles casi no cambian porque no se ven de cerca.
# - Piso en 3072 y alfombras en su propio atlas de 1024 se ven casi igual que 4096 junto a la persona por +84 KB.
# - Las muestras solo cambian el ruido, no la nitidez. Los cuartos instalados se hornearon con 128.
ap.add_argument("--tam", type=int, default=2048, help="lado en px del atlas horneado de paredes y muebles")
ap.add_argument("--tam-piso", type=int, default=3072, help="lado en px del atlas del piso (0 = el de --tam)")
ap.add_argument("--tam-cerca", type=int, default=1024,
                help="lado en px del atlas propio de los objetos junto a la persona (CERCA: las alfombras); 0 = van en el de --tam")
ap.add_argument("--calidad", default="",
                help="calidad WebP de todas las texturas al exportar (0-100). Vacío: la de CALIDAD para cada una. Varias "
                     "separadas por coma (p. ej. 85,90,95) exportan un GLB por calidad desde el mismo horneado, con el "
                     "sufijo _q<calidad>, para compararlas")
ap.add_argument("--texturas", default="", help="carpeta donde guardar las texturas horneadas en PNG para revisarlas")
ap.add_argument("--unity", default=os.path.join(os.path.expanduser("~"), "UnityProjects", "SimuladorDSPR-assets", "Assets"),
                help="carpeta Assets del proyecto de Unity con House Interior (nappin) y Appliances (Alstra Infinite)")
ap.add_argument("--objetos", default="", help="carpeta de modelos/objetos, si el script se corre desde otra carpeta")
ap.add_argument("--revisar", action="store_true",
                help="solo arma los escenarios, comprueba que estén sus archivos y mide lo que se lee de cada uno "
                     "(triángulos, vértices, materiales, texturas, peso); no hornea ni exporta (npm run fuentes)")
args = ap.parse_args(argv)

ESCENAS = ["fentanilo", "pastillas", "xilazina", "tardio"]
SOLO = [s for s in args.solo.split(",") if s]
if any(s not in ESCENAS for s in SOLO):
    raise SystemExit(f"--solo {args.solo}: no es un escenario. Usa uno o varios de: {', '.join(ESCENAS)} (separados por coma).")
# Área del piso visible (coordenadas de scene.js): de la pared izquierda a x = 3.4 y de la de fondo a z = 3.2.
X0, X1, Z0, Z1, ALTO = -1.45, 3.4, -1.75, 3.2, 2.6
# Giro que deja de frente a la cámara los enseres de Appliances (Alstra Infinite), y alto del gavetero de House
# Interior escalado a 1 m de largo (para poner cosas encima).
ROT_ALSTRA = 0.0
ALTO_GAVETERO = 0.75


def P(x, y, z):
    return (x, -z, y)


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)


# ---------- Materiales procedurales ----------
def nuevo_mat(nombre, rough=0.8):
    m = bpy.data.materials.new(nombre)
    if hasattr(m, "use_nodes") and not m.use_nodes:
        m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    m["rugosidad"] = rough
    return m, nt, b


def sock(node, ident, out=False):
    return next(s for s in (node.outputs if out else node.inputs) if s.identifier == ident)


def coords(nt, escala=1.0):
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (escala, escala, escala)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    return mp.outputs["Vector"]


def multiplicar(nt, a, b):
    mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'
    mx.inputs[0].default_value = 1.0
    nt.links.new(a, sock(mx, "A_Color")); nt.links.new(b, sock(mx, "B_Color"))
    return sock(mx, "Result_Color", out=True)


def relieve(nt, b, altura, fuerza=0.3, invertir=False):
    bp = nt.nodes.new("ShaderNodeBump"); bp.invert = invertir
    bp.inputs["Strength"].default_value = fuerza; bp.inputs["Distance"].default_value = 0.002
    nt.links.new(altura, bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])


def ruido(nt, vec, escala, detalle=6):
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = escala; n.inputs["Detail"].default_value = detalle
    nt.links.new(vec, n.inputs["Vector"])
    return n


def rampa(nt, fac, colores):
    r = nt.nodes.new("ShaderNodeValToRGB")
    els = r.color_ramp.elements
    for i, (pos, col) in enumerate(colores):
        e = els[i] if i < len(els) else els.new(pos)
        e.position = pos; e.color = srgb(col)
    nt.links.new(fac, r.inputs["Fac"])
    return r.outputs["Color"]


def ladrillo(nt, vec, c1, c2, mortero, ancho, alto, junta, desfase=0.5):
    t = nt.nodes.new("ShaderNodeTexBrick")
    t.offset = desfase; t.offset_frequency = 2
    t.inputs["Color1"].default_value = srgb(c1); t.inputs["Color2"].default_value = srgb(c2)
    t.inputs["Mortar"].default_value = srgb(mortero); t.inputs["Scale"].default_value = 1.0
    t.inputs["Mortar Size"].default_value = junta; t.inputs["Mortar Smooth"].default_value = 0.2
    t.inputs["Bias"].default_value = 0.0
    t.inputs["Brick Width"].default_value = ancho; t.inputs["Row Height"].default_value = alto
    nt.links.new(vec, t.inputs["Vector"])
    return t


def mat_color(nombre, color, rough=0.8, metal=0.0):
    m, nt, b = nuevo_mat(nombre, rough)
    b.inputs["Base Color"].default_value = srgb(color); b.inputs["Metallic"].default_value = metal
    return m


def mat_gastado(nombre, color, oxido="#5d4030", rough=0.6, metal=0.2):
    """Metal pintado que lleva años en la calle: tono disparejo, chorreras y un poco de óxido."""
    m, nt, b = nuevo_mat(nombre, rough)
    b.inputs["Metallic"].default_value = metal
    v = coords(nt)
    estirado = nt.nodes.new("ShaderNodeMapping"); estirado.inputs["Scale"].default_value = (9, 9, 1.2)
    nt.links.new(v, estirado.inputs["Vector"])
    n1, n2, n3 = ruido(nt, v, 3.0, 8), ruido(nt, estirado.outputs["Vector"], 1.0, 6), ruido(nt, v, 11.0, 10)
    base = nt.nodes.new("ShaderNodeRGB"); base.outputs[0].default_value = srgb(color)
    tono = multiplicar(nt, multiplicar(nt, base.outputs[0], rampa(nt, n1.outputs["Fac"], [(0.3, "#cfcfcf"), (0.7, "#ffffff")])),
                       rampa(nt, n2.outputs["Fac"], [(0.35, "#c6c2bc"), (0.55, "#ffffff")]))
    mezcla = nt.nodes.new("ShaderNodeMixRGB"); mezcla.inputs["Color2"].default_value = srgb(oxido)
    nt.links.new(rampa(nt, n3.outputs["Fac"], [(0.64, "#000000"), (0.70, "#c0c0c0")]), mezcla.inputs["Fac"])
    nt.links.new(tono, mezcla.inputs["Color1"]); nt.links.new(mezcla.outputs["Color"], b.inputs["Base Color"])
    return m


def mat_carton(nombre, color):
    m, nt, b = nuevo_mat(nombre, 0.95)
    v = coords(nt)
    canal = nt.nodes.new("ShaderNodeMapping"); canal.inputs["Scale"].default_value = (2, 2, 160)  # el corrugado se marca apenas
    nt.links.new(v, canal.inputs["Vector"])
    n1, n2 = ruido(nt, canal.outputs["Vector"], 1.0, 2), ruido(nt, v, 5.0, 8)
    base = nt.nodes.new("ShaderNodeRGB"); base.outputs[0].default_value = srgb(color)
    nt.links.new(multiplicar(nt, multiplicar(nt, base.outputs[0], rampa(nt, n1.outputs["Fac"], [(0.35, "#f2efea"), (0.6, "#ffffff")])),
                             rampa(nt, n2.outputs["Fac"], [(0.3, "#cdc6bb"), (0.62, "#ffffff")])), b.inputs["Base Color"])
    return m


def mat_losa(nombre, base, junta, lado=0.3, rough=0.2):
    m, nt, b = nuevo_mat(nombre, rough)
    v = coords(nt)
    t = ladrillo(nt, v, base, base, junta, lado, lado, 0.004, desfase=0.0)
    n = ruido(nt, v, 3.0)
    var = rampa(nt, n.outputs["Fac"], [(0.3, "#f2f2f2"), (0.7, "#ffffff")])
    nt.links.new(multiplicar(nt, t.outputs["Color"], var), b.inputs["Base Color"])
    relieve(nt, b, t.outputs["Fac"], 0.35, invertir=True)
    return m


def mat_madera(nombre, c1, c2, junta="#2a1c12", rough=0.45):
    m, nt, b = nuevo_mat(nombre, rough)
    v = coords(nt)
    t = ladrillo(nt, v, c1, c2, junta, 1.3, 0.16, 0.0025)
    # Veta: ruido estirado a lo largo de la tabla (eje x)
    mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.5, 40.0, 1.0)
    nt.links.new(v, mp.inputs["Vector"])
    n = ruido(nt, mp.outputs["Vector"], 2.0, 8)
    veta = rampa(nt, n.outputs["Fac"], [(0.35, "#c9b8a6"), (0.65, "#ffffff")])
    nt.links.new(multiplicar(nt, t.outputs["Color"], veta), b.inputs["Base Color"])
    relieve(nt, b, t.outputs["Fac"], 0.25, invertir=True)
    return m


def mat_concreto(nombre):
    m, nt, b = nuevo_mat(nombre, 0.9)
    v = coords(nt)
    # Losas de acera de 1.2 m con su junta, tono apenas distinto entre una y otra, manchas suaves de humedad y grano fino
    # de arena y piedra. Antes eran manchas grandes de dos grises: de cerca parecían un camuflaje borroso.
    t = ladrillo(nt, v, "#908f8b", "#9a9893", "#5b5b59", 1.2, 1.2, 0.006, desfase=0.0)
    n1 = ruido(nt, v, 1.1, 10); n1.inputs["Roughness"].default_value = 0.62
    n2 = ruido(nt, v, 95.0, 6); n3 = ruido(nt, v, 300.0, 2); n4 = ruido(nt, v, 6.0, 8)
    c1 = rampa(nt, n1.outputs["Fac"], [(0.30, "#c4c2bc"), (0.52, "#f0eeea"), (0.75, "#ffffff")])
    c2 = rampa(nt, n2.outputs["Fac"], [(0.32, "#a9a7a3"), (0.46, "#f2f1ee"), (0.68, "#ffffff")])
    c3 = rampa(nt, n3.outputs["Fac"], [(0.30, "#bdbbb7"), (0.42, "#ffffff")])
    c4 = rampa(nt, n4.outputs["Fac"], [(0.35, "#dddbd6"), (0.6, "#ffffff")])
    nt.links.new(multiplicar(nt, multiplicar(nt, t.outputs["Color"], multiplicar(nt, c1, c4)), multiplicar(nt, c2, c3)), b.inputs["Base Color"])
    relieve(nt, b, n2.outputs["Fac"], 0.2)
    return m


def mat_ladrillo(nombre):
    m, nt, b = nuevo_mat(nombre, 0.9)
    v = coords(nt)
    t = ladrillo(nt, v, "#8c3b2a", "#a4553a", "#bdb5a8", 0.22, 0.075, 0.011)
    n = ruido(nt, v, 25.0)
    var = rampa(nt, n.outputs["Fac"], [(0.3, "#d8d8d8"), (0.7, "#ffffff")])
    nt.links.new(multiplicar(nt, t.outputs["Color"], var), b.inputs["Base Color"])
    relieve(nt, b, t.outputs["Fac"], 0.5, invertir=True)
    return m


def mat_repello(nombre, color):
    m, nt, b = nuevo_mat(nombre, 0.85)
    m["lisa"] = True  # menos espacio en la textura horneada (preparar_uv)
    v = coords(nt)
    n = ruido(nt, v, 60.0, 4)
    var = rampa(nt, n.outputs["Fac"], [(0.35, "#ececec"), (0.65, "#ffffff")])
    base = nt.nodes.new("ShaderNodeRGB"); base.outputs[0].default_value = srgb(color)
    nt.links.new(multiplicar(nt, base.outputs[0], var), b.inputs["Base Color"])
    relieve(nt, b, n.outputs["Fac"], 0.08)
    return m


def mat_tela(nombre, color, rough=0.95):
    m, nt, b = nuevo_mat(nombre, rough)
    v = coords(nt)
    n = ruido(nt, v, 220.0, 2)
    var = rampa(nt, n.outputs["Fac"], [(0.3, "#d9d9d9"), (0.7, "#ffffff")])
    base = nt.nodes.new("ShaderNodeRGB"); base.outputs[0].default_value = srgb(color)
    nt.links.new(multiplicar(nt, base.outputs[0], var), b.inputs["Base Color"])
    if "Sheen Weight" in b.inputs:
        b.inputs["Sheen Weight"].default_value = 0.3
    return m


def mat_alfombra(nombre, colores, escala=6.0):
    m, nt, b = nuevo_mat(nombre, 1.0)
    v = coords(nt)
    w = nt.nodes.new("ShaderNodeTexWave"); w.wave_type = 'BANDS'; w.bands_direction = 'X'
    w.inputs["Scale"].default_value = escala; w.inputs["Distortion"].default_value = 0.0
    nt.links.new(v, w.inputs["Vector"])
    r = nt.nodes.new("ShaderNodeValToRGB"); r.color_ramp.interpolation = 'CONSTANT'
    els = r.color_ramp.elements
    for i, col in enumerate(colores):
        e = els[i] if i < len(els) else els.new(i / len(colores))
        e.position = i / len(colores); e.color = srgb(col)
    nt.links.new(w.outputs["Fac"], r.inputs["Fac"])
    n = ruido(nt, v, 300.0, 2)
    var = rampa(nt, n.outputs["Fac"], [(0.3, "#cfcfcf"), (0.7, "#ffffff")])
    nt.links.new(multiplicar(nt, r.outputs["Color"], var), b.inputs["Base Color"])
    relieve(nt, b, n.outputs["Fac"], 0.2)
    return m


def mat_emision(nombre, color, fuerza):
    m, nt, b = nuevo_mat(nombre, 0.5)
    b.inputs["Base Color"].default_value = srgb(color)
    b.inputs["Emission Color"].default_value = srgb(color); b.inputs["Emission Strength"].default_value = fuerza
    return m


# ---------- Geometría ----------
COL = None


def objeto(nombre, bm, mat, pos, rot=(0, 0, 0), bisel=0.0, dinamico=False):
    me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(nombre, me); COL.objects.link(o)
    o.location = P(*pos)
    o.rotation_euler = (rot[0], -rot[2], rot[1])  # rotaciones de scene.js (x, y arriba, z) a Blender
    for m in (mat if isinstance(mat, list) else [mat]):
        o.data.materials.append(m)
    if bisel > 0:
        md = o.modifiers.new("Bisel", 'BEVEL'); md.width = bisel; md.segments = 3; md.limit_method = 'ANGLE'
    o["dinamico"] = dinamico
    return o


def caja(nombre, w, h, d, pos, mat, rot=(0, 0, 0), bisel=0.008, dinamico=False):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    return objeto(nombre, bm, mat, pos, rot, bisel, dinamico)


def cilindro(nombre, r1, r2, h, pos, mat, rot=(0, 0, 0), seg=32, dinamico=False, tapas=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=tapas, segments=seg, radius1=r2, radius2=r1, depth=h)
    o = objeto(nombre, bm, mat, pos, rot, 0.0, dinamico)
    for p in o.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    return o


def torno(nombre, perfil, pos, mat, seg=36, dinamico=False):
    """Pieza torneada. perfil: [(radio, altura), …], subiendo por fuera y bajando por dentro (así las caras miran hacia afuera)."""
    bm = bmesh.new(); anillos = []
    for r, h in perfil:
        anillos.append([bm.verts.new((r * math.cos(k / seg * math.tau), r * math.sin(k / seg * math.tau), h)) for k in range(seg)] if r > 1e-6
                       else [bm.verts.new((0, 0, h))])
    for a, b in zip(anillos, anillos[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    o = objeto(nombre, bm, mat, pos, dinamico=dinamico)
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(50))
    return o


def vaso(nombre, pos, color):
    """Vaso plástico de fiesta: de color por fuera, blanco por dentro y con bebida."""
    torno(nombre, [(0, 0), (0.027, 0), (0.0285, 0.004), (0.0355, 0.098), (0.0375, 0.1), (0.0372, 0.1025), (0.0355, 0.1025)], pos, mat_color(nombre, color, 0.35))
    torno(nombre + "_dentro", [(0.0355, 0.1025), (0.0342, 0.098), (0.0305, 0.045)], pos, mat_color("Vaso_blanco", "#e9e6e0", 0.4))
    torno(nombre + "_bebida", [(0.0315, 0.06), (0, 0.06)], pos, mat_color("Bebida", "#5b2a18", 0.15))


def esfera(nombre, r, pos, mat, escala=(1, 1, 1), dinamico=False):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=r)
    bmesh.ops.scale(bm, vec=(escala[0], escala[2], escala[1]), verts=bm.verts)
    o = objeto(nombre, bm, mat, pos, (0, 0, 0), 0.0, dinamico)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def toro(nombre, R, r, pos, mat, escala=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=40, minor_segments=12)
    o = bpy.context.active_object; o.name = nombre
    for c in o.users_collection:
        c.objects.unlink(o)
    COL.objects.link(o)
    o.location = P(*pos); o.scale = (escala[0], escala[2], escala[1])
    o.data.materials.append(mat); o["dinamico"] = False
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def tina(nombre, w, h, d, pared, pos, mat):
    """Bañera hueca: fondo y cuatro paredes con biseles (pos es el centro de la caja completa)."""
    x, y, z = pos
    # El fondo cabe dentro de las cuatro paredes. Si llegara hasta afuera, sus lados quedarían encimados con la
    # cara exterior de las paredes y esa franja de abajo saldría con un tramado negro y blanco.
    caja(nombre + "_fondo", w - 2 * pared, 0.1, d - 2 * pared, (x, y - h / 2 + 0.05, z), mat, bisel=0.0)
    # Las paredes de los lados caben entre las de las puntas, sin encajarse (las caras encimadas salen negras).
    lado = d - 2 * pared
    for i, (ww, dd, dx, dz) in enumerate(((w, pared, 0, (d - pared) / 2), (w, pared, 0, -(d - pared) / 2),
                                          (pared, lado, (w - pared) / 2, 0), (pared, lado, -(w - pared) / 2, 0))):
        caja(f"{nombre}_pared{i}", ww, h, dd, (x + dx, y, z + dz), mat, bisel=0.012)


def plano(nombre, w, h, pos, mat, rot):
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    bmesh.ops.scale(bm, vec=(w, h, 1), verts=bm.verts)
    return objeto(nombre, bm, mat, pos, rot)


# ---------- Objetos de modelos/objetos (pastillas, jeringuilla, frasco, cigarrillos, botella) ----------
OBJETOS = args.objetos or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "modelos", "objetos")

# ---------- Revisión de los archivos de origen ----------
# Antes de hornear (varios minutos por escenario) se arma cada escenario sin hornear: así un archivo que falta se
# sabe en segundos, con la lista completa, y no a mitad del horneado. Mientras se revisa (REVISANDO), un archivo
# que falta se anota y se salta; fuera de la revisión, termina el script con un mensaje claro.
REVISANDO = False
FALTAN = []   # textos de los archivos que faltan
FUENTES = []  # una fila por modelo leído de un archivo: lo que se mide con --revisar


def _falta(texto):
    if REVISANDO:
        FALTAN.append(texto)
        return
    raise SystemExit("Falta un archivo para los escenarios: " + texto)


def _tris(objs, evaluado=False):
    """Triángulos de las mallas; con evaluado=True cuenta también los modificadores (biseles) sin aplicarlos."""
    dg = bpy.context.evaluated_depsgraph_get() if evaluado else None
    total = 0
    for o in objs:
        if o.type != 'MESH':
            continue
        me = o.evaluated_get(dg).data if dg else o.data
        total += sum(len(p.vertices) - 2 for p in me.polygons)
    return total


def _anotar(tipo, nombre, ruta, objs, tris_fuente=None):
    """Guarda las medidas de un modelo leído de un archivo (para la tabla de --revisar)."""
    mallas = [o for o in objs if o.type == 'MESH']
    mats = {s.material for o in mallas for s in o.material_slots if s.material}
    tex = {max(nd.image.size) for m in mats if m.node_tree for nd in m.node_tree.nodes
           if nd.type == 'TEX_IMAGE' and nd.image}
    tris = _tris(mallas)
    FUENTES.append(dict(escena=ESCENA_ACTUAL, tipo=tipo, nombre=nombre, tris_fuente=tris if tris_fuente is None else tris_fuente,
                        tris=tris, verts=sum(len(o.data.vertices) for o in mallas), mats=len(mats),
                        tex=sorted(tex, reverse=True), kb=round(os.path.getsize(ruta) / 1024)))


ESCENA_ACTUAL = ""


def cajetilla_generica(A):
    """Deja la cajetilla sin el nombre, el escudo ni el dibujo de ninguna marca (la textura que vino traía una de verdad)."""
    h, w = A.shape[:2]
    zona = lambda y0, y1, x0, x1: (slice(int(y0 * h), int(y1 * h)), slice(int(x0 * w), int(x1 * w)))
    papel = A[zona(0.80, 0.97, 0.03, 0.46)].copy()
    for z in (zona(0.19, 0.74, 0, 0.5), zona(0.385, 0.74, 0.75, 1.0)):
        a, b = A[z].shape[:2]
        A[z] = np.tile(papel, (a // papel.shape[0] + 1, b // papel.shape[1] + 1, 1))[:a, :b]
    rojo = (A[..., 0] > A[..., 1] * 1.7) & (A[..., 0] > A[..., 2] * 1.7)
    A[rojo, :3] = np.stack([A[rojo, 2] * 1.5, A[rojo, 1] * 2.6, A[rojo, 0] * 1.05], axis=1)
    for y, x0, x1, alto in ((0.40, 0.10, 0.40, 0.035), (0.47, 0.15, 0.35, 0.014), (0.505, 0.15, 0.35, 0.014)):
        A[zona(y, y + alto, x0, x1)][..., :3] *= 0.45
    return A


def objeto_glb(archivo, pos, rot=(0, 0, 0), escala=1.0, nitido=False, brillo=1.0, retoque=None):
    """Importa un objeto GLB y lo coloca. Queda dinámico: conserva su textura y no se hornea, pero está en la
    escena al hornear, así que su sombra queda en la mesa o el piso. Sus texturas son pequeñas y vienen con
    filtro 'más cercano' (se ven pixeladas); se cambian a lineal, salvo con nitido=True (cuadros de colores
    como los del cubo de Rubik, que se ven mejor con bordes duros). brillo: aclara la textura (varias vienen muy
    oscuras); retoque: función que la modifica (filas de arriba hacia abajo)."""
    ruta = os.path.join(OBJETOS, archivo + ".glb")
    if not os.path.isfile(ruta):
        return _falta(f"{archivo}.glb en {os.path.abspath(OBJETOS)} (objeto de modelos/objetos; con --objetos se usa otra carpeta)")
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=ruta)
    _anotar("objeto", archivo, ruta, set(bpy.data.objects) - antes)
    for o in set(bpy.data.objects) - antes:
        if o.type != 'MESH':
            continue
        o.rotation_mode = 'XYZ'  # el importador los deja en cuaternión y rotation_euler no tendría efecto
        o.location = P(*pos); o.rotation_euler = (rot[0], -rot[2], rot[1]); o.scale = (escala, escala, escala)
        o["dinamico"] = True
        for m in o.data.materials:
            for nd in m.node_tree.nodes:
                if nd.type == 'TEX_IMAGE':
                    nd.interpolation = 'Closest' if nitido else 'Linear'
                    if (brillo != 1.0 or retoque) and nd.image and not REVISANDO:
                        w, h = nd.image.size
                        A = np.empty(w * h * 4, np.float32); nd.image.pixels.foreach_get(A); A = A.reshape(h, w, 4)[::-1].copy()
                        A = retoque(A) if retoque else A
                        A[..., :3] = np.clip(A[..., :3] * brillo, 0, 1)
                        nueva = bpy.data.images.new(nd.image.name + "_" + archivo, w, h, alpha=False)
                        nueva.pixels.foreach_set(A[::-1].astype(np.float32).ravel()); nueva.pack()
                        nd.image = nueva


def pieza(archivo, pos, rot_y=0.0, escala=1.0):
    """Importa un objeto de modelos/objetos preparado con preparar_objetos.py (muebles, cuadros, plantas de Poly Haven)
    y lo hornea con el cuarto, como los muebles de Unity: su textura de color se lee de su UV ("textura") y la luz va
    a una UV nueva. Base (o espalda, si va en la pared) en pos; rot_y gira alrededor de la vertical como en scene.js.
    Con rot_y = 0 el frente mira a la cámara (+z de scene.js)."""
    ruta = os.path.join(OBJETOS, archivo + ".glb")
    if not os.path.isfile(ruta):
        return _falta(f"{archivo}.glb en {os.path.abspath(OBJETOS)} (se prepara con npm run objetos)")
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=ruta)
    nuevos = set(bpy.data.objects) - antes
    _anotar("pieza", archivo, ruta, nuevos)
    for o in [o for o in nuevos if o.type != 'MESH']:
        bpy.data.objects.remove(o)
    o = next(o for o in nuevos if o.name in bpy.data.objects and o.type == 'MESH')
    o.name = "Pieza_" + archivo
    o.rotation_mode = 'XYZ'
    o.location = P(*pos); o.rotation_euler = (0, 0, rot_y); o.scale = (escala, escala, escala)
    if o.data.uv_layers:
        o.data.uv_layers[0].name = "textura"
    for m in o.data.materials:
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if b:
            m["rugosidad"] = b.inputs["Roughness"].default_value
    o["dinamico"] = False; o["con_textura"] = True
    return o


# ---------- Muebles y enseres de la Asset Store (proyecto de Unity) ----------
# House Interior - Free (nappin) y Appliances - SnapNSet Starter (Alstra Infinite), bajados por la persona a cargo con
# su cuenta de la Asset Store. Se leen los FBX y los materiales de Unity (.mat) directamente de la carpeta Assets.
# Quedan horneados como el resto del cuarto: su textura de color se lee con su UV original y la luz se hornea en
# una UV nueva ("horno"), que es la única que se exporta.
_UNITY = {}


def _indice_unity():
    if not _UNITY:
        import glob, re
        pngs = {}
        for meta in glob.glob(os.path.join(args.unity, "**", "*.png.meta"), recursive=True):
            m = re.search(r"^guid: (\w+)", open(meta, encoding="utf-8").read(), re.M)
            if m:
                pngs[m.group(1)] = meta[:-5]
        _UNITY["png"] = pngs
        _UNITY["mat"] = {os.path.basename(p)[:-4]: p for p in glob.glob(os.path.join(args.unity, "**", "*.mat"), recursive=True)}
        _UNITY["fbx"] = {os.path.basename(p).lower(): p for p in glob.glob(os.path.join(args.unity, "**", "*.fbx"), recursive=True)}
    return _UNITY


def _mat_unity(nombre):
    """Material de Blender a partir del .mat de Unity: textura (_BaseMap o _MainTex) × color, suavidad y metal."""
    import re
    U = _indice_unity()
    cache = U.setdefault("hechos", {})
    if nombre in cache:
        return cache[nombre]
    texto = open(U["mat"][nombre], encoding="utf-8").read() if nombre in U["mat"] else ""
    num = lambda clave, d: float(x.group(1)) if (x := re.search(r"- " + clave + r": ([\d.]+)", texto)) else d
    col = re.search(r"- _(?:BaseColor|Color): \{r: ([\d.]+), g: ([\d.]+), b: ([\d.]+)", texto)
    m, nt, b = nuevo_mat("U_" + nombre, 1.0 - num("_Smoothness", num("_Glossiness", 0.3)))
    cache[nombre] = m
    b.inputs["Metallic"].default_value = num("_Metallic", 0.0)
    if "MetallicBlack" in nombre:
        b.inputs["Base Color"].default_value = srgb("#1e1f22"); b.inputs["Metallic"].default_value = 0.6
    if col:
        b.inputs["Base Color"].default_value = (float(col.group(1)), float(col.group(2)), float(col.group(3)), 1)
    for clave in ("_BaseMap", "_MainTex"):
        t = re.search(r"- " + clave + r":\s*\n\s*m_Texture: \{fileID: \d+, guid: (\w+)", texto)
        if t and t.group(1) in U["png"]:
            im = nt.nodes.new("ShaderNodeTexImage"); im.image = bpy.data.images.load(U["png"][t.group(1)], check_existing=True)
            uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = "textura"
            nt.links.new(uv.outputs["UV"], im.inputs["Vector"])
            tinte = nt.nodes.new("ShaderNodeRGB"); tinte.outputs[0].default_value = tuple(b.inputs["Base Color"].default_value)
            nt.links.new(multiplicar(nt, im.outputs["Color"], tinte.outputs[0]), b.inputs["Base Color"])
            break
    return m


def quitar_interiores(bm):
    """Borra las caras que no se ven desde ningún lado: el revés de la frazada, el colchón debajo de ella, lo que queda entre
    dos cojines. Al simplificar, esas capas de adentro atravesaban la de afuera y salían como rotos negros en la cama."""
    from mathutils.bvhtree import BVHTree
    arbol = BVHTree.FromBMesh(bm)
    c = [v.co for v in bm.verts]
    L = max(max(p[i] for p in c) - min(p[i] for p in c) for i in range(3))
    # Direcciones repartidas en la esfera (espiral de Fibonacci).
    dirs = [Vector((math.sqrt(1 - z * z) * math.cos(i * 2.39996), math.sqrt(1 - z * z) * math.sin(i * 2.39996), z))
            for i in range(26) for z in ((2 * i + 1) / 26 - 1,)]
    dentro = set()
    for f in bm.faces:
        n, p = f.normal, f.calc_center_median() + f.normal * (L * 4e-4)
        if not any(d.dot(n) > 0.05 and arbol.ray_cast(p, d, L * 0.35)[0] is None for d in dirs):
            dentro.add(f)
    # Las que tocan a una visible se quedan, para no abrir huecos en la orilla.
    fuera = [f for f in dentro if all(g in dentro for v in f.verts for g in v.link_faces)]
    print(f"  caras que no se ven: {len(fuera)} de {len(bm.faces)}")
    bmesh.ops.delete(bm, geom=fuera, context='FACES')


def mueble(fbx, pos, rot_y=0.0, medida=("largo", 1.0), max_tris=15000, dinamico=False, quitar=None, mats=None):
    """Importa un FBX del proyecto de Unity, lo escala a una medida real y lo pone en pos (base en el piso).

    medida: ("largo", m) para el lado horizontal más largo o ("alto", m). Los modelos de House Interior vienen a
    una escala de casi el doble de la real, cada uno distinta, así que se escalan por su medida.
    rot_y gira alrededor de la vertical como en scene.js. Con rot_y = pi/2, los muebles de House Interior quedan
    con el respaldo o la cabecera hacia la pared de fondo y el frente hacia la cámara.
    max_tris: los modelos muy densos se simplifican para que el GLB no crezca de más. quitar: partes del FBX que no se usan
    (por su nombre). mats: {parte del nombre del material de Unity: material}. Los del paquete son degradados de caricatura
    (la base del inodoro salía negra de un lado y blanca del otro) y se cambian por loza, tela, madera o plástico."""
    U = _indice_unity()
    ruta = U["fbx"].get(fbx.lower() + ".fbx") or U["fbx"].get("(msh)" + fbx.lower() + ".fbx")
    if not ruta:
        donde = args.unity if os.path.isdir(args.unity) else f"{args.unity}, que no existe"
        return _falta(f"{fbx}.fbx en {donde} (carpeta Assets del proyecto de Unity con House Interior y Appliances; "
                      "se cambia con --unity)")
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=ruta)
    nuevos = [o for o in set(bpy.data.objects) - antes]
    for o in [o for o in nuevos if quitar and quitar in o.name]:
        nuevos.remove(o); bpy.data.objects.remove(o)
    mallas = [o for o in nuevos if o.type == 'MESH']
    # Primero se sueltan de sus padres (que traen la escala del FBX) y después se borra lo que no es malla.
    bpy.ops.object.select_all(action='DESELECT')
    for o in mallas:
        o.select_set(True)
    bpy.context.view_layer.objects.active = mallas[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    for o in nuevos:
        if o.type != 'MESH':
            bpy.data.objects.remove(o)
    for o in mallas:
        if COL not in o.users_collection:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            COL.objects.link(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(mallas) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = "Mueble_" + fbx
    # UV de la textura con nombre fijo; las demás (la de lightmap de Unity) sobran.
    while len(o.data.uv_layers) > 1:
        o.data.uv_layers.remove(o.data.uv_layers[-1])
    if o.data.uv_layers:
        o.data.uv_layers[0].name = "textura"
    for s in o.material_slots:
        if s.material:
            de = re.sub(r"\.\d{3}$", "", s.material.name)
            s.material = next((m for k, m in (mats or {}).items() if k in de), None) or _mat_unity(de)
    tris = tris_fuente = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if tris > max_tris:
        # El FBX trae los vértices partidos en cada costura. Al simplificar así, cada pedazo se encogía por su lado: en la
        # cama y el sofá quedaban grietas y triángulos negros. Se sueldan antes, y las normales se calculan de nuevo.
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * 2e-5)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=max(o.dimensions) * 1e-5)
        quitar_interiores(bm)
        tris = sum(len(f.verts) - 2 for f in bm.faces)
        bm.to_mesh(o.data); bm.free()
        md = o.modifiers.new("Simplificar", 'DECIMATE'); md.ratio = min(1.0, max_tris / tris)
        bpy.ops.object.modifier_apply(modifier=md.name)
        if o.data.has_custom_normals:
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    _anotar("Unity", fbx, ruta, [o], tris_fuente=tris_fuente)
    # Escala por la medida pedida y base en el piso, centrado en x/y.
    vs = [Vector(v) for v in o.bound_box]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    d = mx - mn
    s = medida[1] / (d.z if medida[0] == "alto" else max(d.x, d.y))
    o.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
    o.data.transform(Matrix.Scale(s, 4))
    o.location = P(*pos); o.rotation_mode = 'XYZ'; o.rotation_euler = (0, 0, rot_y)
    o["dinamico"] = dinamico; o["con_textura"] = True
    print(f"Mueble {fbx}: {tris_fuente} triángulos -> {sum(len(p.vertices) - 2 for p in o.data.polygons)}, escala {s:.3f}, "
          f"{d.x * s:.2f} x {d.y * s:.2f} x {d.z * s:.2f} m")
    return o


# ---------- Cuarto ----------
def tela(o, cuadros, presion=0.0, choques=(), gravedad=1.0, rigidez=15.0, pliegue=0.6):
    """Simula o como tela durante `cuadros` cuadros y deja la malla en su forma final."""
    sc = bpy.context.scene
    for c in choques:
        c.modifiers.new("Choque", 'COLLISION'); c.collision.thickness_outer = 0.012; c.collision.cloth_friction = 12
    md = o.modifiers.new("Tela", 'CLOTH'); k = md.settings
    k.quality = 6; k.mass = 0.35; k.tension_stiffness = k.compression_stiffness = rigidez; k.shear_stiffness = 6; k.bending_stiffness = pliegue
    k.effector_weights.gravity = gravedad
    if presion:
        k.use_pressure = True; k.uniform_pressure_force = presion; k.shrink_min = -0.04
    md.collision_settings.use_collision = bool(choques); md.collision_settings.distance_min = 0.006
    md.point_cache.frame_start = 1; md.point_cache.frame_end = cuadros
    sc.frame_start, sc.frame_end = 1, cuadros
    for f in range(1, cuadros + 1):
        sc.frame_set(f)
    listo = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear(); o.data = listo
    for c in choques:
        c.modifiers.remove(c.modifiers["Choque"])
    sc.frame_set(1)


def uv_de_tela(bm, f):
    """Guarda en la UV «tela» la forma de la tela antes de doblarse: así la luz horneada no tiene costuras (preparar_uv)."""
    capa = bm.loops.layers.uv.new("tela")
    for i, c in enumerate(bm.faces):
        for l in c.loops:
            l[capa].uv = f(l.vert.co, i)


def almohada(nombre, ancho, largo, pos, rot, mat, presion=9.0):
    """Dos telas cosidas por la orilla e infladas: las arrugas de las esquinas salen solas."""
    nx, ny, bm = 26, 18, bmesh.new()
    lado = []
    for s in (1, -1):
        g = {}
        for j in range(ny + 1):
            for i in range(nx + 1):
                orilla = i in (0, nx) or j in (0, ny)
                if s < 0 and orilla:
                    g[i, j] = lado[0][i, j]; continue
                u, v = 2 * i / nx - 1, 2 * j / ny - 1
                # Orillas un poco curvas y esquinas redondas: al inflarse quedan rectas y sin puntas largas.
                g[i, j] = bm.verts.new((u * ancho / 2 * math.sqrt(1 - 0.24 * v * v), v * largo / 2 * math.sqrt(1 - 0.24 * u * u), 0 if orilla else s * 0.012))
        lado.append(g)
        for j in range(ny):
            for i in range(nx):
                c = [g[i, j], g[i + 1, j], g[i + 1, j + 1], g[i, j + 1]]
                bm.faces.new(c if s > 0 else c[::-1])
    uv_de_tela(bm, lambda p, i: (p.x + (0 if i < nx * ny else 1), p.y))
    o = objeto(nombre, bm, mat, pos, rot)
    if not REVISANDO:
        giro = o.matrix_basis.copy(); o.matrix_basis.identity()
        tela(o, 26, presion=presion, gravedad=0.0, rigidez=12.0, pliegue=0.25)
        o.matrix_basis = giro
        bm = bmesh.new(); bm.from_mesh(o.data)
        for _ in range(3):  # ablanda los dobleces filosos de la orilla
            bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.to_mesh(o.data); bm.free()
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def cama(cx, cz):
    """Cama sencilla con la cabecera contra la pared del fondo. La colcha cae sobre el colchón con la simulación de tela de
    Blender. Reemplaza la de House Interior: tenía 363 054 triángulos en capas sueltas y, al simplificarla, la frazada y las
    almohadas salían con rotos."""
    from mathutils import noise
    madera, blanco = mat_madera("Cama_madera", "#6f4f38", "#7d5a41"), mat_tela("Sabana", "#ddd7cb")
    zc = Z0 + 0.03  # cabecera
    caja("Cama_cabecera", 1.17, 0.62, 0.05, (cx, 0.76, zc), madera, bisel=0.012)
    caja("Cama_remate", 1.21, 0.05, 0.075, (cx, 1.09, zc + 0.005), madera, bisel=0.012)
    for x in (-0.56, 0.56):
        caja("Cama_poste", 0.07, 1.08, 0.07, (cx + x, 0.54, zc + 0.003), madera, bisel=0.01)
        caja("Cama_pata", 0.06, 0.14, 0.06, (cx + x * 0.96, 0.07, cz + 0.95), madera, bisel=0.006)
    base = caja("Cama_base", 1.12, 0.2, 1.92, (cx, 0.24, cz + 0.02), madera, bisel=0.01)
    colchon = caja("Cama_colchon", 1.06, 0.2, 1.86, (cx, 0.43, cz + 0.015), blanco, bisel=0.05)
    colchon.modifiers[-1].segments = 4
    # Colcha: una cuadrícula que cae a los dos lados y a los pies. Las dos esquinas de los pies son redondas (el cuadrado se
    # lleva a un cuarto de círculo): en punta, colgaban más que el resto y el doblez salía con dientes.
    nx, ny, ancho, largo, redonda = 74, 72, 1.72, 1.72, 0.4
    bm = bmesh.new(); g = {}
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = (i / nx - 0.5) * ancho, (j / ny) * largo
            a, b = (abs(x) - ancho / 2) / redonda + 1, (y - largo) / redonda + 1
            if a > 0 and b > 0:
                x = math.copysign(ancho / 2 + (a * math.sqrt(1 - b * b / 2) - 1) * redonda, x)
                y = largo + (b * math.sqrt(1 - a * a / 2) - 1) * redonda
            g[i, j] = bm.verts.new((x, y, 0.004 * noise.noise(Vector((x * 5, y * 5, 1.3)))))
    for j in range(ny):
        for i in range(nx):
            bm.faces.new([g[i, j], g[i + 1, j], g[i + 1, j + 1], g[i, j + 1]])
    # y de la malla va hacia los pies de la cama (z de scene.js), así que se voltea; empieza donde terminan las almohadas.
    bmesh.ops.scale(bm, vec=(1, -1, 1), verts=bm.verts); bmesh.ops.reverse_faces(bm, faces=bm.faces)
    uv_de_tela(bm, lambda p, i: (p.x, p.y))
    colcha = objeto("Cama_colcha", bm, mat_tela("Colcha", "#74806f"), (cx, 0.56, cz - 0.52), (0, 0, 0))
    if not REVISANDO:
        tela(colcha, 46, choques=(base, colchon), rigidez=18.0, pliegue=1.4)
        # Lo que queda debajo de la colcha no se ve: sin esto se llevaba la cuarta parte de la textura.
        bpy.context.view_layer.objects.active = colchon
        bpy.ops.object.modifier_apply(modifier=colchon.modifiers[0].name)
        bm = bmesh.new(); bm.from_mesh(colchon.data)
        corte = -(cz - 0.4) - colchon.location.y
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, corte, 0), plane_no=(0, -1, 0), clear_outer=True)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.7], context='FACES')
        bm.to_mesh(colchon.data); bm.free()
    # El doblez de la sábana sobre la colcha y la manta de los pies: la misma forma de la colcha, un poco por encima.
    for nombre, j0, j1, alto, mat in (("Cama_doblez", 0, 9, 0.014, blanco), ("Cama_manta", 40, 58, 0.013, mat_tela("Manta", "#8f4f3a"))):
        bm = bmesh.new(); bm.from_mesh(colcha.data); bm.verts.ensure_lookup_table(); bm.normal_update()
        copia = {v.index: v.co + v.normal * alto * (1.0 if j0 < v.index // (nx + 1) < j1 else 0.25) for v in bm.verts}
        for v in bm.verts:
            v.co = copia[v.index]
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not j0 <= v.index // (nx + 1) <= j1], context='VERTS')
        o = objeto(nombre, bm, mat, (cx, 0.56, cz - 0.52), (0, 0, 0))
        for p in o.data.polygons:
            p.use_smooth = True
    for p in colcha.data.polygons:
        p.use_smooth = True
    almohada("Cama_almohada1", 0.62, 0.42, (cx - 0.2, 0.615, cz - 0.72), (0.42, 0.05, 0.03), blanco)
    almohada("Cama_almohada2", 0.62, 0.42, (cx + 0.18, 0.625, cz - 0.68), (0.5, -0.08, -0.04), mat_tela("Almohada", "#cfc6b6"))


def usado(m, sucio=0.2, escala=2.4, tono=(0.40, 0.36, 0.30)):
    """Manchas suaves de uso sobre el color de un material: nada en una casa tiene el mismo tono de lado a lado."""
    nt = m.node_tree; c = nt.nodes["Principled BSDF"].inputs["Base Color"]
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    n = ruido(nt, geo.outputs["Position"], escala, 4); g = ruido(nt, geo.outputs["Position"], escala * 7, 6)
    f = nt.nodes.new("ShaderNodeMapRange")
    for i, v in enumerate((0.40, 0.68, 0.0, sucio)):
        f.inputs[i + 1].default_value = v
    s = nt.nodes.new("ShaderNodeMath"); s.operation = 'MULTIPLY_ADD'
    nt.links.new(g.outputs["Fac"], s.inputs[0]); s.inputs[1].default_value = 0.35
    r = nt.nodes.new("ShaderNodeMath"); r.operation = 'MULTIPLY'; r.inputs[1].default_value = 0.72
    nt.links.new(n.outputs["Fac"], r.inputs[0]); nt.links.new(r.outputs[0], s.inputs[2]); nt.links.new(s.outputs[0], f.inputs[0])
    mz = nt.nodes.new("ShaderNodeMix"); mz.data_type = 'RGBA'; mz.blend_type = 'MULTIPLY'
    nt.links.new(f.outputs[0], sock(mz, "Factor_Float"))
    a, b = sock(mz, "A_Color"), sock(mz, "B_Color")
    if c.links:
        nt.links.new(c.links[0].from_socket, a)
    else:
        a.default_value = tuple(c.default_value)
    b.default_value = (*tono, 1)
    nt.links.new(sock(mz, "Result_Color", out=True), c)
    return m


# Las paredes siguen 2 cm bajo el piso. Terminadas al ras, por la rendija de la unión se colaban puntos claros del cielo de
# afuera, y en el baño la luz que entraba por detrás del enchapado dejaba una línea clara en el borde del piso.
SOLAPA = 0.02


def cuarto(m_piso, m_pared, zocalo=None, desde=0.0):
    # Los planos se crean en el plano XY de Blender (el piso) y las paredes se giran hacia el cuarto.
    # desde: altura donde empieza la pared pintada (en el baño, debajo va el enchapado).
    desde = desde or -SOLAPA
    plano("Piso", X1 - X0, Z1 - Z0, ((X0 + X1) / 2, 0, (Z0 + Z1) / 2), m_piso, (0, 0, 0))
    alto = ALTO - desde
    f = plano("Pared_fondo", X1 - X0, alto, ((X0 + X1) / 2, desde + alto / 2, Z0), m_pared, (0, 0, 0))
    f.rotation_euler = (math.pi / 2, 0, 0)
    i = plano("Pared_izq", Z1 - Z0, alto, (X0, desde + alto / 2, (Z0 + Z1) / 2), m_pared, (0, 0, 0))
    i.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    if zocalo:
        caja("Zocalo_fondo", X1 - X0, 0.09, 0.02, ((X0 + X1) / 2, 0.045, Z0 + 0.01), zocalo, bisel=0.003)
        caja("Zocalo_izq", 0.02, 0.09, Z1 - Z0, (X0 + 0.01, 0.045, (Z0 + Z1) / 2), zocalo, bisel=0.003)


def abrir_ventana(m_pared, desde=0.0):
    """Abre en la pared el hueco de LUZ[escena]["ventana"] y le pone su marco, sus rejas o persianas y el cielo detrás.

    La pared de cuarto() se cambia por otra de una sola pieza con el hueco (en pedazos se veía la unión). Las rejas y las persianas se ven,
    pero no cortan el sol (visible_shadow): sus rayas caerían sobre la cara y taparían el color de los labios. El marco tampoco,
    para que la mancha de sol sea exactamente la del hueco, que es la que calcula el simulador en vivo. El cielo es un
    panel que brilla en vivo y que no participa en el horneado (la claridad que entra la da la luz "Cielo" de luces())."""
    V = LUZ[ESCENA_ACTUAL]["ventana"]
    desde = desde or -SOLAPA
    izq, (a0, a1, y0, y1) = V["pared"] == "x", V["hueco"]
    nombre = "Pared_izq" if izq else "Pared_fondo"
    bpy.data.objects.remove(bpy.data.objects[nombre])
    ini, fin, en = (Z0, Z1, X0) if izq else (X0, X1, Z0)
    # d: metros hacia adentro del cuarto (negativo = afuera); a: a lo largo de la pared.
    pos = (lambda a, y, d: (en + d, y, a)) if izq else (lambda a, y, d: (a, y, en + d))
    medida = (lambda ancho, alto, fondo: (fondo, alto, ancho)) if izq else (lambda ancho, alto, fondo: (ancho, alto, fondo))
    giro = (math.pi / 2, 0, math.pi / 2 if izq else 0)
    ca, cy, s = (ini + fin) / 2, (desde + ALTO) / 2, -1 if izq else 1  # en la pared izquierda, el eje de la malla va hacia -z
    bm = bmesh.new()
    v = [[bm.verts.new((s * (a - ca), y - cy, 0)) for a in (ini, a0, a1, fin)] for y in (desde, y0, y1, ALTO)]
    for j in range(3):
        for i in range(3):
            if (i, j) != (1, 1):
                c = [v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]]
                bm.faces.new(c if s > 0 else c[::-1])
    objeto(nombre, bm, m_pared, pos(ca, cy, 0), (0, 0, 0)).rotation_euler = giro
    g, am, ym, w, h = 0.14, (a0 + a1) / 2, (y0 + y1) / 2, a1 - a0, y1 - y0
    marco, sin_sombra = mat_color("Ventana_marco", "#e9ebe8", 0.35), []
    for n, m, p in (("abajo", medida(w + 0.06, 0.03, g), pos(am, y0 - 0.005, 0.02 - g / 2)), ("arriba", medida(w + 0.06, 0.03, g), pos(am, y1 + 0.015, -g / 2)),
                    ("lado0", medida(0.03, h, g), pos(a0 - 0.015, ym, -g / 2)), ("lado1", medida(0.03, h, g), pos(a1 + 0.015, ym, -g / 2))):
        sin_sombra.append(caja("Ventana_" + n, *m, p, marco, bisel=0.003))
    if V["tipo"] == "rejas":  # como en tantas casas de Puerto Rico
        reja = mat_color("Reja", "#2b2d2e", 0.5)
        n = round(w / 0.125)
        for i in range(n):
            sin_sombra.append(caja(f"Reja_{i}", *medida(0.014, h, 0.014), pos(a0 + (i + 0.5) * w / n, ym, -0.12), reja, bisel=0))
        for y in (y0 + 0.2, y1 - 0.2):
            sin_sombra.append(caja(f"Reja_h{y:.1f}", *medida(w, 0.03, 0.008), pos(am, y, -0.108), reja, bisel=0))
    else:  # persianas de aluminio, abiertas (las de tipo Miami)
        hoja, n = mat_color("Persiana", "#dfe2df", 0.4, 0.3), round(h / 0.095)
        for i in range(n):
            o = caja(f"Persiana_{i}", *medida(w - 0.01, 0.006, 0.1), pos(am, y0 + (i + 0.5) * h / n, -0.08), hoja, bisel=0)
            o.rotation_euler = (0, -0.5, 0) if izq else (0.5, 0, 0)
            sin_sombra.append(o)
        sin_sombra.append(caja("Persiana_eje", *medida(0.03, h, 0.03), pos(am, ym, -0.10), marco, bisel=0))
    cielo = plano("Cielo_ventana", w + 1.4, h + 1.4, pos(am, ym, -0.5), mat_emision("Cielo_ventana", V.get("cielo", "#dcebff"), 7.0), (0, 0, 0))
    cielo.rotation_euler = giro; cielo["dinamico"] = True
    for r in ("diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
        setattr(cielo, "visible_" + r, False)
    for o in sin_sombra:
        o.visible_shadow = False


def bolsita(pos, rot_y, ancho=0.05, largo=0.068):
    """Bolsita plástica vacía y arrugada, con su cierre azul (caso de fentanilo). Genérica, sin marca ni letras.

    Dos hojas unidas por los bordes, apenas infladas. Es dinámica: conserva su plástico transparente y brilla en vivo,
    pero está en la escena al hornear y deja su sombra. pos es el punto del piso donde descansa."""
    plastico = mat_color("Bolsita", "#eef4f7", 0.16)
    plastico.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.62
    nx, ny, bm = 12, 16, bmesh.new()
    def punto(i, j, cara):
        u, v = i / nx * 2 - 1, j / ny * 2 - 1
        borde = max(0.0, (1 - u ** 4) * (1 - v ** 4))
        # Arrugas: ondas cruzadas que se apagan en las orillas. Una esquina queda levantada del piso.
        arruga = 0.0011 * math.sin(5.1 * u + 3.3 * v + cara) + 0.0009 * math.sin(8.7 * v - 4.1 * u + 2 * cara)
        alza = 0.007 * max(0.0, (u + v) / 2) ** 2
        z = 0.0012 + alza + (0.0050 * borde + arruga * borde if cara else 0.0)
        return (u * ancho / 2 * (1 - 0.05 * v * v), v * largo / 2, z)
    hojas = [[[bm.verts.new(punto(i, j, cara)) for j in range(ny + 1)] for i in range(nx + 1)] for cara in (0, 1)]
    for cara, h in enumerate(hojas):
        for i in range(nx):
            for j in range(ny):
                q = (h[i][j], h[i + 1][j], h[i + 1][j + 1], h[i][j + 1])
                bm.faces.new(q if cara else q[::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.00005)
    o = objeto("Bolsita", bm, plastico, pos, (0, rot_y, 0), dinamico=True)
    for p in o.data.polygons:
        p.use_smooth = True
    # Cierre: una franja azul de lado a lado, cerca de la boca de la bolsita, sobre la hoja de arriba.
    cierre, bz = mat_color("Bolsita_cierre", "#2f6fd7", 0.35), bmesh.new()
    j0 = ny - 3
    filas = [[bz.verts.new((x, y + d, z + 0.0006)) for x, y, z in (punto(i, j0, 1) for i in range(nx + 1))] for d in (0.0, 0.0028)]
    for i in range(nx):
        bz.faces.new((filas[0][i], filas[0][i + 1], filas[1][i + 1], filas[1][i]))
    objeto("Bolsita_cierre", bz, cierre, pos, (0, rot_y, 0), dinamico=True)


def fentanilo():
    pared = usado(mat_repello("Pared", "#a9c3d2"), 0.1, 1.3)
    cuarto(usado(mat_losa("Piso_losa", "#a7acac", "#62696c", 0.3), 0.3), pared, desde=1.2)
    abrir_ventana(pared, desde=1.2)  # sobre la bañera
    enchape = usado(mat_losa("Enchape", "#ccd3d5", "#8a949a", 0.2, 0.15), 0.12, 2.0)
    alto, medio = 1.2 + SOLAPA, (1.2 - SOLAPA) / 2  # en el mismo plano de la pared pintada, que empieza donde termina
    e1 = plano("Enchape_fondo", X1 - X0, alto, ((X0 + X1) / 2, medio, Z0), enchape, (0, 0, 0)); e1.rotation_euler = (math.pi / 2, 0, 0)
    e2 = plano("Enchape_izq", Z1 - Z0, alto, (X0, medio, (Z0 + Z1) / 2), enchape, (0, 0, 0)); e2.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    blanco = mat_color("Porcelana", "#f4f6f6", 0.12)
    caja("Remate_fondo", X1 - X0, 0.03, 0.03, ((X0 + X1) / 2, 1.2, Z0 + 0.015), blanco, bisel=0.006)
    caja("Remate_izq", 0.03, 0.03, Z1 - Z0, (X0 + 0.015, 1.2, (Z0 + Z1) / 2), blanco, bisel=0.006)
    # Bañera con ducha, pegada a la pared de fondo y a la izquierda. Sin nada encima del borde: una toalla
    # amarilla que había ahí se leía como una tabla de madera.
    tina("Banera", 0.72, 0.55, 1.6, 0.06, (-1.06, 0.275, -0.94), blanco)
    metal = mat_color("Metal", "#c9ced3", 0.18, 1.0)
    cilindro("Grifo_tina", 0.012, 0.012, 0.16, (-1.06, 0.66, -1.66), metal, rot=(math.pi / 2, 0, 0), dinamico=True)
    # Ducha: tubo que sube por la pared de fondo, brazo y regadera.
    cilindro("Ducha_tubo", 0.011, 0.011, 1.15, (-1.06, 1.375, -1.735), metal, dinamico=True)
    cilindro("Ducha_brazo", 0.011, 0.011, 0.26, (-1.06, 1.95, -1.61), metal, rot=(math.pi / 2, 0, 0), dinamico=True)
    cilindro("Ducha_regadera", 0.075, 0.03, 0.045, (-1.06, 1.925, -1.48), metal, dinamico=True)
    # Inodoro (House Interior). La lavadora que había a su derecha se quitó a pedido de la persona a cargo.
    mueble("Toilet", (0.95, 0, -1.38), math.pi / 2, ("alto", 0.78), mats={"Grey": blanco, "Metallic": mat_color("Palanca", "#aeb4b9", 0.25)})
    # Rollo de papel de baño en el piso, entre el gabinete y el inodoro, y un destapador a la derecha del inodoro
    # (los aportó la persona a cargo). El rollo viene de 14 cm; se baja a 11 cm.
    objeto_glb("toilet_paper_roll_mp_1", (0.58, 0.0, -1.55), rot=(0, 0.3, 0), escala=0.76, brillo=1.75)
    objeto_glb("toilet_plunger_mp_1", (1.29, 0.0, -1.62), rot=(0, 0.6, 0))
    # Gabinete con lavamanos
    gab = mat_color("Gabinete", "#6f8796", 0.55)
    caja("Gabinete", 0.7, 0.8, 0.45, (0.05, 0.4, -1.52), gab, bisel=0.01)
    for x in (-0.12, 0.22):
        caja(f"Puerta_{x}", 0.3, 0.66, 0.012, (x, 0.42, -1.292), mat_color("Puerta", "#7d94a3", 0.5), bisel=0.004)
    caja("Tope", 0.74, 0.04, 0.49, (0.05, 0.82, -1.5), blanco, bisel=0.01)
    for x in (-0.005, 0.105):
        cilindro(f"Tirador_{x}", 0.006, 0.006, 0.13, (x, 0.62, -1.272), metal, dinamico=True)
    # Lavamanos de sobreponer con su desagüe, y un grifo alto que cae dentro. Antes el tope no tenía dónde lavarse las manos.
    lx, lz = 0.03, -1.47
    torno("Lavamanos", [(0, 0), (0.115, 0), (0.135, 0.01), (0.182, 0.095), (0.19, 0.112), (0.187, 0.118), (0.178, 0.116),
                        (0.165, 0.095), (0.115, 0.028), (0.02, 0.016), (0, 0.016)], (lx, 0.84, lz), blanco, seg=48)
    torno("Desague", [(0.02, 0), (0.017, 0.003), (0, 0.002)], (lx, 0.856, lz), metal, seg=24, dinamico=True)
    torno("Grifo_base", [(0.026, 0), (0.026, 0.006), (0.015, 0.012), (0.012, 0.03)], (lx, 0.84, -1.70), metal, seg=24, dinamico=True)
    cilindro("Grifo", 0.011, 0.011, 0.25, (lx, 0.965, -1.70), metal, dinamico=True)
    cilindro("Grifo_brazo", 0.0095, 0.0095, 0.15, (lx, 1.082, -1.628), metal, rot=(math.pi / 2, 0, 0), dinamico=True)
    cilindro("Grifo_boca", 0.010, 0.010, 0.03, (lx, 1.07, -1.56), metal, dinamico=True)
    cilindro("Grifo_llave", 0.005, 0.005, 0.06, (lx + 0.035, 0.93, -1.70), metal, rot=(0, 0, math.pi / 2), dinamico=True)
    mueble("SoapDispenser", (0.32, 0.84, -1.6), 0.4, ("alto", 0.17), max_tris=1500,
           mats={"Blue": mat_color("Jabon", "#4a8a8c", 0.2), "Grey": blanco})
    # Espejo sobre el lavamanos: empieza a 1.32 m del piso (por encima del remate del enchape, que está a 1.2 m)
    # y su centro queda a 1.72 m, a la altura de la cara de una persona de pie.
    caja("Espejo", 0.62, 0.8, 0.02, (0.05, 1.72, -1.735), mat_color("Espejo", "#d9e2e6", 0.04, 1.0), bisel=0.0, dinamico=True)
    caja("Marco", 0.66, 0.84, 0.015, (0.05, 1.72, -1.742), mat_color("Marco", "#8a6a4a", 0.6), bisel=0.004)
    # Barra de luz sobre el espejo, apagada: es de mañana y la claridad entra por la ventana.
    caja("Barra_base", 0.5, 0.05, 0.03, (0.05, 2.24, -1.735), metal, bisel=0.004, dinamico=True)
    caja("Barra_luz", 0.46, 0.05, 0.05, (0.05, 2.24, -1.70), mat_color("Barra_luz", "#e8e6df", 0.3), bisel=0.02)
    caja("Alfombra_bano", 0.55, 0.012, 0.8, (-0.48, 0.006, -0.55), mat_alfombra("Alfombra_bano", ["#2f6f7f", "#3f8796", "#e9eef0", "#3f8796"], 8), bisel=0.004)
    # "A su lado hay una jeringuilla y una bolsita vacía" (caso.fentanilo.intro): en el piso, junto a la mano derecha. La
    # bolsita ocupa el lugar del papel doblado que se había quitado; la pidió la persona a cargo (23 de diciembre de
    # 2026): se entiende que es de donde salió lo que usó.
    objeto_glb("syringe_mp_1", (0.58, 0.0, 0.18), rot=(0, 0.7, 0))
    bolsita((0.66, 0.0, -0.02), 0.5)


def pastillas():
    pared = usado(mat_repello("Pared", "#d8c9ae"), 0.1, 1.3)
    cuarto(usado(mat_madera("Piso_madera", "#8c6a4c", "#785a40"), 0.2), pared, mat_color("Zocalo", "#e4dccb", 0.5))
    abrir_ventana(pared)  # persianas, en la pared izquierda
    # Sofá y lámpara de pie de House Interior.
    # Los cojines del paquete (60 000 triángulos) salían con rotos al simplificarlos: se inflan aquí con la simulación de tela.
    mueble("Sofa", (-0.1, 0, -1.43), math.pi / 2, ("largo", 2.1), quitar="pillow", mats={"Beige": mat_tela("Sofa_tela", "#7e776d")})
    barro, crema, verde = mat_tela("Cojin_barro", "#7f4c3b"), mat_tela("Cojin_crema", "#c9bda8"), mat_tela("Cojin_verde", "#50696a")
    for i, x in enumerate((-0.71, -0.1, 0.51)):
        almohada(f"Cojin_{i}", 0.62, 0.44, (x, 0.735, -1.5 + 0.004 * i), (1.27, 0.02 * (i - 1), 0.0), crema, presion=8.0)
    almohada("Cojin_chico_0", 0.39, 0.39, (-0.79, 0.70, -1.365), (1.12, 0.22, 0.1), barro, presion=6.0)
    almohada("Cojin_chico_1", 0.39, 0.39, (0.60, 0.70, -1.365), (1.1, -0.2, -0.12), verde, presion=6.0)
    mueble("CornerLight", (-1.2, 0, -0.85), 0.0, ("alto", 1.6), mats={"Beige": mat_madera("Lampara_madera", "#5a3e2a", "#6a4a34")})
    caja("Alfombra", 1.7, 0.012, 1.2, (0.85, 0.006, -0.2), mat_alfombra("Alfombra", ["#7a3b2e", "#c9683f", "#efe0c4", "#2f6f7f", "#efe0c4"], 3), bisel=0.004)
    mesa = mat_madera("Mesa", "#5e4130", "#6b4a35")
    caja("Mesa_tope", 0.9, 0.04, 0.5, (0.95, 0.4, -0.2), mesa, bisel=0.008)
    for x, z in ((0.55, -0.4), (1.35, -0.4), (0.55, 0), (1.35, 0)):
        cilindro(f"Pata_{x}_{z}", 0.02, 0.02, 0.38, (x, 0.19, z), mat_color("Pata", "#3e2b1e", 0.6))
    vaso("Vaso_rojo", (0.8, 0.42, -0.25), "#a9322a")
    vaso("Vaso_azul", (1.05, 0.42, -0.1), "#2f5f9e")
    torno("Plato", [(0, 0), (0.04, 0), (0.046, 0.004), (0.083, 0.05), (0.086, 0.052), (0.081, 0.0515), (0.044, 0.010), (0, 0.009)],
          (1.2, 0.42, -0.3), mat_color("Plato", "#e4ded2", 0.3), seg=44)
    # "Una pastilla que le vendieron como Percocet" (content.js): pastillas sueltas en la mesa, y unos cigarrillos.
    objeto_glb("pills_3", (0.68, 0.42, -0.06), rot=(0, 0.5, 0))
    objeto_glb("cigs_packet_1", (1.2, 0.42, -0.06), rot=(0, -0.35, 0), escala=0.55, brillo=1.35, retoque=cajetilla_generica)
    # Un cubo de Rubik en la mesa: es la fiesta de una adolescente. Viene de 10 cm; el real mide 5.7 cm.
    objeto_glb("rubiks_cube_mx_1", (0.6, 0.42, -0.36), rot=(0, 0.35, 0), escala=0.57, nitido=True)
    caja("Bocina", 0.28, 0.6, 0.28, (1.3, 0.3, -0.95), mat_color("Bocina", "#26282d", 0.5), bisel=0.01)
    for nombre, y, r in (("Bocina_grave", 0.2, 0.098), ("Bocina_agudo", 0.44, 0.05)):
        o = torno(nombre, [(r, 0), (r, 0.008), (r * 0.9, 0.011), (r * 0.82, 0.004), (r * 0.36, -0.018), (r * 0.3, -0.008), (0, -0.002)],
                  (1.3, y, -0.812), mat_color("Bocina_cono", "#3a3d44", 0.7), seg=40)
        o.rotation_euler = (math.pi / 2, 0, 0)
    # Objetos que aportó la persona a cargo (Poly Haven, preparados con preparar_objetos.py). Reemplazan la planta de
    # esferas que había en la esquina. El sofá se quedó: los dos que se aportaron son de estilo antiguo y este es el
    # de una casa donde vive una adolescente.
    pieza("planta_suculenta", (1.3, 0.6, -0.95), rot_y=0.4)               # sobre la bocina
    pieza("sillon", (2.15, 0, -1.12), rot_y=-0.6)                         # de frente a la mesa
    pieza("canasta_mimbre", (-1.15, 0, -0.3), rot_y=0.3, escala=1.8)      # junto a la lámpara (viene de 21 cm)
    pieza("marco_clasico", (-0.1, 1.42, Z0 + 0.002))                     # sobre el sofá
    pieza("marco_dorado", (2.15, 1.5, Z0 + 0.002))                        # sobre el sillón
    for i in range(18):
        x, y = -1.3 + i * 0.16, 2.15 - math.sin(i / 17 * math.pi) * 0.18
        c = ["#ffd36b", "#ff9a6b", "#9fd8ff", "#ffe9a8"][i % 4]
        esfera(f"Bombilla_{i}", 0.022, (x, y, -1.7), mat_emision(f"Bombilla_{i}", c, 6), dinamico=True)
    # Las bombillas de la pared y la lámpara de pie, encendidas: dan el tono cálido del cuarto, lejos de la cara.
    for x in (-0.9, 0.1, 1.1):
        foco(f"Guirnalda_{x}", (x, 2.0, -1.5), 3.4, (1.0, 0.74, 0.44), 0.15)
    foco("Lampara_pie", (-1.2, 1.4, -0.85), 7, (1.0, 0.74, 0.46), 0.1)


def xilazina():
    cuarto(usado(mat_concreto("Piso_concreto"), 0.3, 1.6), usado(mat_ladrillo("Pared_ladrillo"), 0.25, 1.4))
    verde, tapa = mat_gastado("Contenedor", "#3d7257"), mat_gastado("Tapa", "#2b3230", rough=0.75, metal=0.0)
    # A la derecha de la cabeza: en la posición de rescate, el brazo que da la naloxona pasa por detrás de ella y, con el
    # contenedor en x = 0.75, lo atravesaba.
    cx = 1.17
    caja("Contenedor", 1.4, 0.85, 0.75, (cx, 0.5, -1.3), verde, rot=(0, -0.08, 0), bisel=0.02)
    def junto(dx, dz):  # posición sobre el contenedor, que está girado
        c, s = math.cos(-0.08), math.sin(-0.08)
        return cx + dx * c + dz * s, -1.3 - dx * s + dz * c
    # Costillas, reborde y bolsillos para el camión: antes era un bloque liso que se perdía en lo oscuro.
    for dx in (-0.62, -0.31, 0.0, 0.31, 0.62):
        x, z = junto(dx, 0.385)
        caja(f"Costilla_{dx}", 0.045, 0.72, 0.035, (x, 0.49, z), verde, rot=(0, -0.08, 0), bisel=0.008)
    for y in (0.13, 0.88):
        x, z = junto(0, 0.385)
        caja(f"Reborde_{y}", 1.4, 0.05, 0.045, (x, y, z), verde, rot=(0, -0.08, 0), bisel=0.01)
    x, z = junto(0.735, 0.12)
    caja("Bolsillo", 0.07, 0.13, 0.42, (x, 0.6, z), verde, rot=(0, -0.08, 0), bisel=0.01)
    for dx in (-0.355, 0.355):
        x, z = junto(dx, 0.02)
        caja(f"Contenedor_tapa_{dx}", 0.7, 0.04, 0.8, (x, 0.965, z), tapa, rot=(0.12, -0.08, 0), bisel=0.012)
        for e in (-0.18, 0.18):
            x, z = junto(dx + e, 0.02)
            caja(f"Tapa_nervio_{dx}_{e}", 0.05, 0.02, 0.7, (x, 0.992, z), tapa, rot=(0.12, -0.08, 0), bisel=0.006)
    for x in (-0.6, 0.6):
        for z in (-1.58, -1.02):
            cilindro(f"Rueda_{x}_{z}", 0.05, 0.05, 0.04, (cx + x, 0.05, z), mat_color("Rueda", "#1a1a1a", 0.7), rot=(0, 0, math.pi / 2))
    # Sin enseres en el callejón: la persona a cargo pidió quitar la secadora que había junto al contenedor.
    carton, cinta = mat_carton("Carton", "#b0946a"), mat_color("Cinta", "#cdb98e", 0.35)
    caja("Caja_1", 0.45, 0.35, 0.4, (-1.1, 0.175, -1.35), carton, rot=(0, 0.3, 0), bisel=0.01)
    caja("Caja_2", 0.35, 0.28, 0.32, (-1.12, 0.49, -1.36), mat_carton("Carton2", "#a3875e"), rot=(0, -0.2, 0), bisel=0.01)
    caja("Cinta_1", 0.05, 0.003, 0.33, (-1.12, 0.6305, -1.36), cinta, rot=(0, -0.2, 0), bisel=0)
    caja("Cinta_2", 0.05, 0.09, 0.003, (-1.12 - 0.1605 * math.sin(0.2), 0.588, -1.36 + 0.1605 * math.cos(0.2)), cinta, rot=(0, -0.2, 0), bisel=0)
    caja("Carton_piso", 0.55, 0.012, 0.42, (-0.9, 0.006, 0.9), carton, rot=(0, 0.3, 0), bisel=0.003)
    # Bolsa de basura y zafacón de metal (Poly Haven, preparados con preparar_objetos.py); la bolsa reemplaza la
    # esfera negra que había entre el tubo y el contenedor.
    pieza("bolsa_basura", (-0.17, 0, -1.44), rot_y=0.4)
    pieza("zafacon", (2.45, 0, -1.4), rot_y=0.3)
    cilindro("Tubo", 0.035, 0.035, ALTO, (-0.55, ALTO / 2, -1.7), mat_gastado("Tubo", "#8a9196", rough=0.5, metal=0.3))
    # Un farol encendido fuera de cuadro, a la derecha: borde cálido en la pared de ladrillo y el zafacón.
    foco("Farol", (2.9, 2.5, -0.9), 12, (1.0, 0.68, 0.36), 0.12)
    # Basura del callejón: una botella de cerveza acostada (generar_botella.py: ámbar, de 12 onzas, con etiqueta dorada
    # genérica, como las cervezas de Puerto Rico; lo pidió la persona a cargo). Va detrás de la cabeza, a medio metro y
    # con la etiqueta hacia la cámara, para que se vea en la vista general (junto al contenedor quedaba fuera de cuadro).
    objeto_glb("botella_cerveza", (-0.73, 0.031, -1.1), rot=(0, 1.1, math.pi / 2))


def tardio():
    pared = usado(mat_repello("Pared", "#bcc8d2"), 0.1, 1.3)
    cuarto(usado(mat_madera("Piso_madera", "#94714f", "#a27c58"), 0.2), pared, mat_color("Zocalo", "#d9dee3", 0.5))
    abrir_ventana(pared)  # en la pared de fondo, entre la mesa de noche y el gavetero
    madera = mat_madera("Mueble", "#7a5a40", "#87654a")
    # Gavetero de House Interior; cafetera de Appliances encima.
    cama(-0.865, -0.765)
    mueble("Dresser", (1.35, 0, -1.51), math.pi / 2, ("largo", 1.0))
    mueble("KA_CoffeeMaker_V1", (1.6, ALTO_GAVETERO, -1.55), ROT_ALSTRA, ("alto", 0.3))
    # Mesa de noche junto a la cama, con el frasco de pastillas, unas pastillas regadas y la lámpara.
    mx = 0.05
    caja("Mesa_noche", 0.42, 0.5, 0.4, (mx, 0.25, -1.5), madera, bisel=0.01)
    objeto_glb("pills_bottle_2", (mx - 0.13, 0.5, -1.41), escala=0.8)
    objeto_glb("pills_2_1", (mx + 0.11, 0.5, -1.37), rot=(0, 0.8, 0))
    cilindro("Lampara_base", 0.05, 0.07, 0.04, (mx, 0.52, -1.55), mat_color("Lampara", "#3a3d44", 0.4))
    cilindro("Lampara_tubo", 0.012, 0.012, 0.22, (mx, 0.65, -1.55), mat_color("Lampara", "#3a3d44", 0.4))
    cilindro("Pantalla", 0.08, 0.13, 0.16, (mx, 0.8, -1.55), mat_emision("Pantalla", "#f5e6c8", 3), tapas=False, dinamico=True)
    foco("Lampara", (mx, 0.8, -1.55), 6, (1.0, 0.74, 0.44), 0.07)
    caja("Alfombra", 1.5, 0.012, 1.0, (0.45, 0.006, 0.2), mat_alfombra("Alfombra", ["#5a4a6b", "#c9b38a", "#8a5a4a", "#e8dcc4"], 5), bisel=0.004)
    caja("Cuadro_marco", 0.7, 0.5, 0.02, (1.62, 1.55, -1.735), mat_color("Marco", "#6b5442", 0.6), bisel=0.004)
    caja("Cuadro", 0.62, 0.42, 0.004, (1.62, 1.55, -1.722), mat_color("Cuadro", "#8ab0c9", 0.9), bisel=0.0)
    # Objetos que aportó la persona a cargo (Poly Haven, preparados con preparar_objetos.py).
    pieza("reloj_pared", (mx, 1.8, Z0 + 0.002))                            # sobre la mesa de noche
    pieza("planta_suculenta", (1.08, ALTO_GAVETERO, -1.55), rot_y=-0.3)   # sobre el gavetero, junto a la cafetera
    pieza("gavetero_repisas", (X0 + 0.255, 0, 0.85), rot_y=math.pi / 2)   # contra la pared izquierda, al pie de la cama


# ---------- Luz y horneado ----------
# Objetos (por el comienzo de su nombre) que se hornean en su propio atlas (--tam-cerca) porque se ven de cerca.
CERCA = ("Alfombra",)
# Escenarios cuyo piso no tiene juntas ni tablas: en 3072 no se ve ninguna diferencia (el concreto del callejón
# pesaba 134 KB más), así que su piso se hornea con --tam.
PISO_SIN_JUNTAS = {"xilazina"}
# Calidad WebP de cada textura horneada. Con luz de ventana las paredes son degradados lisos y con 85 se les veían los
# cuadros de la compresión. El concreto del callejón y las demás texturas tienen grano: con 85 no se nota.
CALIDAD = {"resto": 95, "piso": 92, "cerca": 92, "otras": 85}


# Luz de cada escenario (24 de diciembre de 2026): la de la película (cine.py). Antes era una luz pareja desde arriba y todo se
# veía plano. Ahora en cada lugar entra el sol por una ventana de verdad y da en la cara y el pecho de la persona, que es donde
# hay que mirar; el resto queda en una sombra fresca donde todavía se distingue todo. En la sala es la tarde del cumpleaños; en
# el callejón, la mañana ("de camino al trabajo"); en el cuarto, la tarde ("no ha podido comunicarse con él desde la mañana").
#
# src/iluminacion.js tiene las mismas medidas (ventana, sol.hacia): el sol en vivo sobre la persona y la mancha de sol horneada
# en el piso tienen que coincidir. Si se cambia una, se cambia la otra.
#   ventana: pared ("x" izquierda, "z" fondo), hueco (a0, a1, y0, y1; a es z en la izquierda y x en el fondo) y tipo. En el
#            callejón es el espacio entre dos edificios, fuera de cuadro (en: x donde está; solo da sombra). El sol llega hasta los
#            pies: con las canillas en la sombra casi no se veían las úlceras.
#   sol: del centro de la ventana a "hacia". fuerza: irradiancia / pi, como en three. angulo: qué tan suave es el borde.
#   cielo: lo que entra por la ventana (vatios) o, al aire libre, la claridad de arriba (fuerza). relleno: del lado de la cámara.
LUZ = {
    "fentanilo": dict(techo=True, ventana=dict(pared="x", hueco=(-1.42, -0.42, 1.42, 2.22), tipo="rejas"),
                      sol=dict(hacia=(0.05, 0.1, -0.28), color=(1.0, 0.80, 0.57), fuerza=2.4, angulo=0.9),
                      cielo=dict(color=(0.62, 0.78, 1.0), vatios=22), relleno=dict(color=(1.0, 0.89, 0.78), vatios=11)),
    "pastillas": dict(techo=True, ventana=dict(pared="x", hueco=(0.05, 1.15, 1.0, 2.05), tipo="persianas", cielo="#ffe9cc"),
                      sol=dict(hacia=(0.05, 0.1, -0.3), color=(1.0, 0.76, 0.48), fuerza=2.4, angulo=0.9),
                      cielo=dict(color=(0.84, 0.89, 1.0), vatios=18), relleno=dict(color=(0.80, 0.86, 1.0), vatios=16)),
    "xilazina": dict(techo=False, ventana=dict(pared="x", en=3.4, hueco=(-1.68, 0.3, 2.26, 3.56), tipo="edificios"),
                     sol=dict(hacia=(0.1, 0.1, 0.09), color=(1.0, 0.82, 0.60), fuerza=2.4, angulo=0.9),
                     cielo=dict(color=(0.64, 0.78, 1.0), fuerza=0.42), relleno=dict(color=(0.86, 0.92, 1.0), vatios=8)),
    "tardio": dict(techo=True, ventana=dict(pared="z", hueco=(0.32, 1.02, 1.25, 2.2), tipo="rejas", cielo="#ffeeda"),
                   sol=dict(hacia=(0.02, 0.1, -0.25), color=(1.0, 0.76, 0.50), fuerza=2.4, angulo=0.9),
                   cielo=dict(color=(0.78, 0.86, 1.0), vatios=22), relleno=dict(color=(0.88, 0.92, 1.0), vatios=26)),
}
SOLO_HORNO = []  # objetos que solo están para la luz (techo, rejas de la ventana): se borran antes de exportar


def _mirar(o, desde, hacia):
    o.location = P(*desde)
    o.rotation_euler = (Vector(P(*hacia)) - Vector(P(*desde))).to_track_quat('-Z', 'Y').to_euler()


def foco(nombre, pos, vatios, color, radio):
    """Bombilla: luz de punto con radio, para las lámparas del lugar."""
    l = bpy.data.lights.new(nombre, 'POINT'); l.energy = vatios; l.color = color; l.shadow_soft_size = radio
    o = bpy.data.objects.new(nombre + "_luz", l); COL.objects.link(o); o.location = P(*pos)


def luces(nombre):
    E = LUZ[nombre]; V, S, C, F = E["ventana"], E["sol"], E["cielo"], E["relleno"]
    izq, (a0, a1, y0, y1) = V["pared"] == "x", V["hueco"]
    en, a, y = V.get("en", X0 if izq else Z0), (a0 + a1) / 2, (y0 + y1) / 2
    centro = (en, y, a) if izq else (a, y, en)
    l = bpy.data.lights.new("Sol", 'SUN'); l.energy = S["fuerza"] * math.pi; l.color = S["color"]; l.angle = math.radians(S["angulo"])
    o = bpy.data.objects.new("Sol", l); COL.objects.link(o); _mirar(o, centro, S["hacia"])
    # Relleno muy suave desde donde está la cámara, para que las sombras tengan detalle.
    r = bpy.data.lights.new("Relleno", 'AREA'); r.size = 1.6; r.energy = F["vatios"]; r.color = F["color"]
    ro = bpy.data.objects.new("Relleno", r); COL.objects.link(ro); _mirar(ro, (3.0, 1.9, 2.4), (0, 0.2, -0.2))
    w = bpy.data.worlds.new("Cielo")
    if hasattr(w, "use_nodes") and not w.use_nodes:
        w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (*C["color"], 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = C.get("fuerza", 0.0)
    bpy.context.scene.world = w
    negro = mat_color("Fuera_de_cuadro", "#101010", 1.0)
    if E["techo"]:
        # El cielo entra por la ventana, y el cuarto se cierra (techo y las dos paredes que la cámara no ve) para que la luz
        # rebote como en un cuarto de verdad.
        ci = bpy.data.lights.new("Cielo", 'AREA'); ci.shape = 'RECTANGLE'; ci.size = a1 - a0 - 0.02; ci.size_y = y1 - y0 - 0.02; ci.energy = C["vatios"]; ci.color = C["color"]
        co = bpy.data.objects.new("Cielo", ci); COL.objects.link(co)
        adentro = Vector((1, 0, 0) if izq else (0, 0, 1)); p = Vector(centro) + adentro * 0.05
        _mirar(co, tuple(p), tuple(p + adentro + Vector((0, -0.25, 0))))
        claro = mat_color("Pared_fuera", {"fentanilo": "#c3ccd0", "pastillas": "#d8c9ae", "tardio": "#bcc8d2"}[nombre], 0.9)
        t = caja("Techo", X1 - X0, 0.04, Z1 - Z0, ((X0 + X1) / 2, ALTO + 0.02, (Z0 + Z1) / 2), mat_color("Techo", "#dfe0dd", 0.9), bisel=0, dinamico=True)
        d = caja("Pared_der", 0.04, ALTO, Z1 - Z0, (X1 + 0.02, ALTO / 2, (Z0 + Z1) / 2), claro, bisel=0, dinamico=True)
        f = caja("Pared_frente", X1 - X0, ALTO, 0.04, ((X0 + X1) / 2, ALTO / 2, Z1 + 0.02), claro, bisel=0, dinamico=True)
        SOLO_HORNO.extend((t, d, f))
    else:
        # Dos edificios fuera de cuadro: solo cortan el sol, no tapan la claridad del cielo.
        for n, h, d, py, pz in (("bajo", y0 + 1, 12, (y0 - 1) / 2, a), ("alto", 4, 12, y1 + 2, a), ("lado0", y1 - y0, 6, y, a0 - 3), ("lado1", y1 - y0, 6, y, a1 + 3)):
            o = caja("Edificio_" + n, 0.02, h, d, (en, py, pz), negro, bisel=0, dinamico=True)
            for k in ("camera", "diffuse", "glossy", "transmission", "volume_scatter"):
                setattr(o, "visible_" + k, False)
            SOLO_HORNO.append(o)


def quitar_ocultas(o):
    """Borra las caras que nunca se ven (contra el piso o contra una pared) para no gastar textura en ellas."""
    if o.name.startswith(("Piso", "Pared", "Enchape")):
        return
    bm = bmesh.new(); bm.from_mesh(o.data)
    M = o.matrix_world; R = M.to_3x3().normalized()
    fondo, izq = -Z0, X0  # pared de fondo en y = 1.75 de Blender, izquierda en x = -1.45
    borrar = []
    for f in bm.faces:
        n = (R @ f.normal).normalized(); c = M @ f.calc_center_median()
        if (n.z < -0.95 and c.z < 0.03) or (n.y > 0.95 and c.y > fondo - 0.03) or (n.x < -0.95 and c.x < izq + 0.03):
            borrar.append(f)
    bmesh.ops.delete(bm, geom=borrar, context='FACES')
    bm.to_mesh(o.data); bm.free()


def preparar_uv(grupo):
    for o in grupo:
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers):
            o.select_set(True)
            bpy.ops.object.modifier_apply(modifier=md.name)
        o.select_set(False)
        quitar_ocultas(o)
        if o.get("con_textura") and o.data.uv_layers:
            # La textura de color sigue leyendo "textura"; la luz se hornea en una UV nueva, que queda activa.
            h = o.data.uv_layers.new(name="horno")
            o.data.uv_layers.active = h
            o.data.uv_layers["textura"].active_render = True
        elif o.data.uv_layers.get("tela"):
            h = o.data.uv_layers.new(name="horno")
            o.data.uv_layers.active = h; h.active_render = True
    bpy.ops.object.select_all(action='DESELECT')
    for o in grupo:
        o.select_set(True)
    bpy.context.view_layer.objects.active = grupo[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(76), island_margin=0.001, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in grupo:
        t = o.data.uv_layers.get("tela")
        if t:
            v = np.empty(len(t.uv) * 2, np.float32); t.uv.foreach_get("vector", v)
            o.data.uv_layers.active.uv.foreach_set("vector", v)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    # Las paredes lisas ocupaban casi la mitad del atlas y no tienen detalle: más pequeñas, los muebles quedan más nítidos.
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in grupo:
        if any(m.get("lisa") for m in o.data.materials):
            uv = o.data.uv_layers.active.uv
            v = np.empty(len(uv) * 2, np.float32); uv.foreach_get("vector", v); uv.foreach_set("vector", v * 0.6)
        else:
            # Lo pequeño (la canasta, el jabón, los vasos) necesita más detalle por metro y ocupa poco.
            k = max(o.scale) * (1.7 if max(o.dimensions) < 0.7 else 1.0)
            uv = o.data.uv_layers.active.uv
            v = np.empty(len(uv) * 2, np.float32); uv.foreach_get("vector", v); uv.foreach_set("vector", v * k)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin=0.0025)
    bpy.ops.object.mode_set(mode='OBJECT')


def extender(A, m, pasos=16):
    """Pinta alrededor de cada isla del atlas con el color de su borde, para que al achicar la textura no entre el fondo."""
    A = A * m
    for _ in range(pasos):
        sa, sm = np.zeros_like(A), np.zeros_like(m)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            sa += np.roll(A, (dy, dx), (0, 1)); sm += np.roll(m, (dy, dx), (0, 1))
        nuevo = (m < 0.5) & (sm > 0.5)
        A = np.where(nuevo, sa / np.maximum(sm, 1e-6), A); m = np.where(nuevo, 1.0, m).astype(np.float32)
    media = (A * m).sum(axis=(0, 1)) / max(1.0, m.sum())
    return np.where(m > 0.5, A, media).astype(np.float32)


def hornear(grupo, nombre, tam, muestras):
    preparar_uv(grupo)
    luz = bpy.data.images.new(f"luz_{nombre}", tam, tam, alpha=True, float_buffer=True)
    col = bpy.data.images.new(f"color_{nombre}", tam, tam, alpha=True, float_buffer=True)
    mats = {m for o in grupo for m in o.data.materials}
    nodos = {}
    for m in mats:
        n = m.node_tree.nodes.new("ShaderNodeTexImage"); nodos[m] = n
        m.node_tree.nodes.active = n
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.cycles.sample_clamp_indirect = 2.0  # sin puntos brillantes sueltos cerca de las lámparas
    sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'  # quita el ruido del horneado
    bpy.ops.object.select_all(action='DESELECT')
    for o in grupo:
        o.select_set(True)
    bpy.context.view_layer.objects.active = grupo[0]
    # Sin margen: Blender lo pinta al terminar cada objeto, encima de las islas de los que ya estaban horneados. De ahí
    # salían las rayas negras en el borde de la bañera y las manchas en la cama. Se extiende aquí, al final (extender).
    for img, filtro, s in ((luz, {'DIRECT', 'INDIRECT'}, muestras), (col, {'COLOR'}, 4)):
        for n in nodos.values():
            n.image = img
        sc.cycles.samples = s
        bpy.ops.object.bake(type='DIFFUSE', pass_filter=filtro, margin=0, use_clear=True)
    # Luz suavizada (quita el ruido de Cycles) × color nítido, a sRGB de 8 bits.
    L = np.empty(tam * tam * 4, dtype=np.float32); luz.pixels.foreach_get(L); L = L.reshape(tam, tam, 4)
    # m: texeles con isla. Cycles puede dejar algún texel sin número (NaN): el suavizado lo regaba y media textura salía negra.
    m = ((L[..., 3:] > 0.5) & np.isfinite(L).all(axis=2, keepdims=True)).astype(np.float32); L = np.nan_to_num(L[..., :3], posinf=0.0)
    print(f"  atlas {nombre}: {100 * m.mean():.0f} % ocupado")
    C = np.empty(tam * tam * 4, dtype=np.float32); col.pixels.foreach_get(C); C = np.nan_to_num(C.reshape(tam, tam, 4)[..., :3])
    # Suavizado que ignora los texeles sin luz (fondo vacío del atlas y caras ocultas), para que no oscurezcan
    # los bordes de las islas visibles: blur(L·m) / blur(m).
    def caja_blur(A, r):
        for ax in (0, 1):
            pad = [(r + 1, r) if a == ax else (0, 0) for a in range(2)] + [(0, 0)] * (A.ndim - 2)
            cs = np.cumsum(np.pad(A, pad, mode='edge'), axis=ax)
            A = (np.take(cs, range(2 * r + 1, cs.shape[ax]), axis=ax) - np.take(cs, range(0, cs.shape[ax] - 2 * r - 1), axis=ax)) / (2 * r + 1)
        return A
    # El piso es una sola isla: se puede suavizar más. En el resto, islas vecinas del atlas se mezclarían.
    r = max(2, tam // 700) if nombre.endswith("_piso") else 1
    num, den = L * m, m
    for _ in range(3):
        num, den = caja_blur(num, r), caja_blur(den, r)
    L = np.where(m > 0, num / np.maximum(den, 1e-4), L)
    lin = np.clip(extender(C * L, m) / RANGO, 0, 1)
    s = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)
    out = bpy.data.images.new(f"horno_{nombre}", tam, tam, alpha=False)
    out.pixels.foreach_set(np.dstack([s, np.ones((tam, tam, 1), np.float32)]).astype(np.float32).ravel())
    if args.texturas:
        out.filepath_raw = os.path.join(args.texturas, f"horno_{nombre}.png"); out.file_format = 'PNG'; out.save()
    if args.calidad:
        out.pack()  # la calidad la pone el exportador
    else:
        # Ya en WebP, con su propia calidad: el exportador copia tal cual las que vienen en ese formato.
        caso, parte = nombre.rsplit("_", 1)
        q = CALIDAD["otras"] if parte == "piso" and caso in PISO_SIN_JUNTAS else CALIDAD[parte]
        ruta = os.path.join(tempfile.mkdtemp(), f"horno_{nombre}.webp")
        out.file_format = 'WEBP'; out.save(filepath=ruta, quality=q)
        bpy.data.images.remove(out)
        out = bpy.data.images.load(ruta); out.name = f"horno_{nombre}"; out.pack()
        shutil.rmtree(os.path.dirname(ruta))
    # Materiales finales: negro con la luz horneada como emisión; se conserva la rugosidad.
    for o in grupo:
        for i, m in enumerate(o.data.materials):
            fm, nt, b = nuevo_mat(m.name + "_h", m.get("rugosidad", 0.8))
            b.inputs["Base Color"].default_value = (0, 0, 0, 1)
            t = nt.nodes.new("ShaderNodeTexImage"); t.image = out
            nt.links.new(t.outputs["Color"], b.inputs["Emission Color"])
            b.inputs["Emission Strength"].default_value = RANGO
            fm["horneado"] = True
            o.data.materials[i] = fm
        if o.get("con_textura") or o.data.uv_layers.get("tela"):
            # Ya horneado, solo queda la UV de la luz.
            for capa in [c for c in o.data.uv_layers if c.name != "horno"]:
                o.data.uv_layers.remove(capa)
    for img in (luz, col):
        bpy.data.images.remove(img)


def armar(nombre):
    """Escena vacía con las luces y el escenario `nombre`, sin hornear."""
    global COL, ESCENA_ACTUAL
    bpy.ops.wm.read_homefile(use_empty=True)
    _UNITY.pop("hechos", None)  # los materiales de Unity se borraron con la escena anterior
    COL = bpy.context.scene.collection
    ESCENA_ACTUAL = nombre
    SOLO_HORNO.clear()
    luces(nombre)
    globals()[nombre]()


def revisar(escenas):
    """Arma cada escenario sin hornear (unos segundos cada uno): comprueba que estén todos sus archivos e imprime lo
    que se lee de cada uno. Los triángulos son antes de hornear: al hornear se borran además las caras que no se
    ven (quitar_ocultas). Si falta algún archivo, termina con la lista completa."""
    global REVISANDO
    REVISANDO = True
    totales = []
    for n in escenas:
        armar(n)
        mallas = [o for o in COL.objects if o.type == 'MESH']
        est = [o for o in mallas if not o.get("dinamico")]
        mats = {s.material for o in mallas for s in o.material_slots if s.material}
        totales.append((n, len(mallas), _tris(est, evaluado=True), _tris([o for o in mallas if o not in est], evaluado=True), len(mats)))
    REVISANDO = False
    print("\nModelos leídos de archivos (triángulos del archivo -> los que entran al escenario):")
    print("escenario".ljust(10), "tipo".ljust(7), "archivo".ljust(24), "triáng.".rjust(16), "vért.".rjust(7),
          "mat.".rjust(5), "KB".rjust(6), "  texturas (px)")
    for f in FUENTES:
        tri = f"{f['tris_fuente']}" + (f" -> {f['tris']}" if f["tris"] != f["tris_fuente"] else "")
        print(f["escena"].ljust(10), f["tipo"].ljust(7), f["nombre"][:24].ljust(24), tri.rjust(16), str(f["verts"]).rjust(7),
              str(f["mats"]).rjust(5), str(f["kb"]).rjust(6), " ", f["tex"] or "-")
    print("\nPor escenario, antes de hornear (con biseles):")
    print("escenario".ljust(10), "mallas".rjust(7), "triáng. horneados".rjust(18), "triáng. dinámicos".rjust(18), "materiales".rjust(11))
    for n, m, te, td, nm in totales:
        print(n.ljust(10), str(m).rjust(7), str(te).rjust(18), str(td).rjust(18), str(nm).rjust(11))
    if FALTAN:
        raise SystemExit("\nFaltan archivos para los escenarios (no se horneó nada):\n  " + "\n  ".join(FALTAN))


def construir(nombre):
    armar(nombre)
    estaticos = [o for o in COL.objects if o.type == 'MESH' and not o.get("dinamico")]
    piso = [o for o in estaticos if o.name == "Piso"]
    # Las alfombras quedan junto a la cabeza o debajo de la persona: en la vista de la cara se ven de muy cerca.
    # En el atlas de paredes y muebles les tocaban unos 270 texeles por metro y sus franjas se veían en bloques;
    # en un atlas propio de 1024 px tienen de 700 a 1400 texeles por metro por poco peso.
    cerca = [o for o in estaticos if o.name.startswith(CERCA)] if args.tam_cerca else []
    resto = [o for o in estaticos if o.name != "Piso" and o not in cerca]
    tam_piso = args.tam if nombre in PISO_SIN_JUNTAS else (args.tam_piso or args.tam)
    hornear(piso, nombre + "_piso", tam_piso, args.muestras)
    if cerca:
        hornear(cerca, nombre + "_cerca", args.tam_cerca, args.muestras)
    hornear(resto, nombre + "_resto", args.tam, args.muestras)
    for o in SOLO_HORNO:
        bpy.data.objects.remove(o)
    SOLO_HORNO.clear()
    # Biseles de los dinámicos aplicados también
    for o in COL.objects:
        if o.type == 'MESH':
            o.select_set(True)
    calidades = [int(c) for c in args.calidad.split(",")] if args.calidad else [CALIDAD["otras"]]
    for cal in calidades:
        sufijo = f"_q{cal}" if len(calidades) > 1 else ""
        ruta = os.path.abspath(os.path.join(args.out, f"escenario_{nombre}{sufijo}.glb"))
        bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_selection=False, export_apply=True,
                                  export_lights=False, export_cameras=False, export_animations=False,
                                  export_image_format='WEBP', export_image_quality=cal)
        print("GLB exportado:", ruta, round(os.path.getsize(ruta) / 1024), "KB")


escenas = [n for n in ESCENAS if not SOLO or n in SOLO]
revisar(escenas)
if not args.revisar:
    os.makedirs(args.out, exist_ok=True)
    for n in escenas:
        construir(n)
