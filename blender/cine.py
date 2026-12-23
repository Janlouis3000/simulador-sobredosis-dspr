"""
Película corta del caso 1 en calidad de cine: el mismo cuarto, la misma persona y el mismo movimiento del simulador,
dibujados con Cycles (luz física). No entra en el sitio web: es material aparte (presentaciones, talleres, difusión).

Antes hay que grabar el movimiento y la utilería del simulador:
    node scripts/grabar.js cine/mov.json --caso fentanilo --persona h2 --guion blender/cine_guion.json --utileria cine/utileria

Uso (con Blender sin ventana; --dir es la carpeta con mov.json y utileria/):
    node scripts/blender.js blender/cine.py --dir cine --armar                 arma la escena y guarda cine/escena.blend
    node scripts/blender.js blender/cine.py --dir cine --foto cara:20          un cuadro de prueba (toma:cuadro)
    node scripts/blender.js blender/cine.py --dir cine --render [--tomas a,b]  todos los cuadros (EXR); se puede cortar
                                                                               y seguir: salta los que ya existen.
    Se corre dos veces, con --capa bruma y con --capa superficie; cine_color.py las suma.
El color, el brillo del lente y el video final los hace blender/cine_color.py.

Qué cambia respecto al simulador (solo la imagen; la persona, las posiciones, la respiración y la dosis son las mismas):
  - Piel de 2048 px con dispersión de la luz (subsurface), poros y brillo de la grasa; tela con su mapa de relieve.
  - Pelo hecho de cabellos (curvas) en vez de láminas.
  - Ventana sobre la bañera con sol y bruma: los rayos de luz son volumen de verdad, no un efecto pintado.
  - Lentes de cine: profundidad de campo y desenfoque de movimiento con obturador de 180 grados.
  - El cuerpo se aplana donde toca el piso.
"""
import bpy, bmesh, sys, os, math, argparse, json, struct, re
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

AQUI = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--dir", required=True, help="carpeta de trabajo, con mov.json y utileria/")
ap.add_argument("--persona", default="h2")
ap.add_argument("--armar", action="store_true")
ap.add_argument("--foto", default="", help="toma:cuadro, varias separadas por coma")
ap.add_argument("--render", action="store_true")
ap.add_argument("--tomas", default="")
ap.add_argument("--ancho", type=int, default=1920)
ap.add_argument("--muestras", type=int, default=20)
ap.add_argument("--ruido", type=float, default=0.05, help="cuánto ruido se acepta antes de dejar de muestrear (0.01 para fotos)")
ap.add_argument("--paso", type=int, default=1, help="dibuja uno de cada tantos cuadros (pruebas)")
ap.add_argument("--capa", default="todo", choices=("todo", "superficie", "bruma"), help="qué capa dibujar (ver capa())")
ap.add_argument("--hilos", type=int, default=0, help="hilos del procesador (0 = todos)")
args = ap.parse_args(argv)
DIR = os.path.abspath(args.dir)
BLEND = os.path.join(DIR, "escena.blend")
FPS = 24
PROPORCION = 2.39  # cine panorámico
SUFIJO = "_bruma" if args.capa == "bruma" else ""

# Tomas: de qué segundo a qué segundo del movimiento, y la cámara al principio y al final (posición, hacia dónde mira,
# lente en mm, diafragma). Posiciones en las coordenadas del simulador (x, y arriba, z hacia el frente).
TOMAS = {
    # El cuarto y la persona en el piso. Entra una respiración y después nada: la pausa larga.
    "cuarto": dict(t=(0.4, 3.7), a=((1.95, 0.80, 1.85), (-0.33, 0.66, -0.45), 21, 4.0), b=((1.62, 0.66, 1.50), (-0.32, 0.66, -0.45), 21, 4.0)),
    # La cara: labios morados, ojos entreabiertos, no se mueve.
    "cara": dict(t=(5.2, 7.6), a=((0.86, 0.44, -0.30), (0.0, 0.135, -0.66), 60, 2.8), b=((0.70, 0.47, -0.42), (0.0, 0.135, -0.68), 60, 2.8)),
    # La dosis: la boquilla entra en la fosa nasal y el pulgar presiona el émbolo.
    "dosis": dict(t=(14.3, 17.2), a=((0.92, 0.42, -0.44), (0.0, 0.24, -0.66), 55, 4.0), b=((0.80, 0.38, -0.54), (0.0, 0.22, -0.67), 55, 4.0)),
    # De lado, respirando otra vez.
    "lado": dict(t=(21.8, 25.0), a=((1.02, 0.27, -0.92), (0.06, 0.13, -0.60), 50, 3.2), b=((1.50, 0.46, -0.72), (0.05, 0.17, -0.42), 40, 3.2)),
}


def fuente(archivo, hasta, argumentos, cambios=()):
    """Las funciones de otro script de blender/, sin correr su parte final (de `hasta` en adelante)."""
    with open(os.path.join(AQUI, archivo), encoding="utf-8") as f:
        src = f.read()
    for a, b in cambios:
        if a not in src:
            raise SystemExit(f"{archivo} cambió: no está «{a[:60]}». Hay que actualizar cine.py.")
        src = src.replace(a, b)
    corte = src.index(hasta)
    viejo = sys.argv
    sys.argv = ["blender", "--"] + argumentos
    ns = {"__name__": "cine_" + archivo, "__file__": os.path.join(AQUI, archivo)}
    try:
        exec(compile(src[:corte], archivo, "exec"), ns)
    finally:
        sys.argv = viejo
    return ns


def a3(v):  # Blender -> three
    return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


def aB(v):  # three -> Blender
    return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)


def P(x, y, z):
    return Vector((x, -z, y))


def mat4(lista):  # matriz de three (por columnas) -> numpy
    return np.array(lista, dtype=np.float64).reshape(4, 4).T


# ---------- Nodos ----------
def nodo(nt, tipo, **props):
    n = nt.nodes.new(tipo)
    for k, v in props.items():
        if k.startswith("_"):
            setattr(n, k[1:], v)
        else:
            n.inputs[k.replace("__", " ")].default_value = v
    return n


def mezcla(nt, fac, a, b, modo='MIX'):
    m = nt.nodes.new("ShaderNodeMix"); m.data_type = 'RGBA'; m.blend_type = modo
    ent = {s.identifier: s for s in m.inputs}
    for s, val in ((m.inputs[0], fac), (ent["A_Color"], a), (ent["B_Color"], b)):
        if hasattr(val, "links"):
            nt.links.new(val, s)
        else:
            s.default_value = val
    return next(s for s in m.outputs if s.identifier == "Result_Color")


def mate(nt, op, a, b=0.0, tope=False):
    m = nt.nodes.new("ShaderNodeMath"); m.operation = op; m.use_clamp = tope
    for s, val in zip(m.inputs, (a, b)):
        if hasattr(val, "links"):
            nt.links.new(val, s)
        else:
            s.default_value = val
    return m.outputs[0]


def rango(nt, val, a, b, c, d):
    m = nt.nodes.new("ShaderNodeMapRange")
    nt.links.new(val, m.inputs[0])
    for i, x in enumerate((a, b, c, d)):
        m.inputs[i + 1].default_value = x
    return m.outputs[0]


# ---------- Cuarto ----------
def cuarto():
    E = fuente("generar_escenarios.py", "\nescenas = [n for n in ESCENAS", ["--solo", "fentanilo"])
    E["armar"]("fentanilo")
    col = bpy.context.scene.collection
    # Fuera la luz del simulador y la persona: aquí el cuarto es cerrado y el sol entra por una ventana.
    for o in list(col.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    X0, X1, Z0, Z1, ALTO = E["X0"], E["X1"], E["Z0"], E["Z1"], E["ALTO"]
    pared = bpy.data.objects["Pared_fondo"].data.materials[0]
    enchape = bpy.data.objects["Enchape_fondo"].data.materials[0]
    blanco = bpy.data.materials["Porcelana"]
    # Pared izquierda con el hueco de la ventana, sobre la bañera.
    wy0, wy1, wz0, wz1 = 1.42, 2.22, -1.42, -0.42
    bpy.data.objects.remove(bpy.data.objects["Pared_izq"])

    def pared_x(nombre, x, y0, y1, z0, z1, mat, hacia=1):
        o = E["plano"](nombre, z1 - z0, y1 - y0, (x, (y0 + y1) / 2, (z0 + z1) / 2), mat, (0, 0, 0))
        o.rotation_euler = (math.pi / 2, 0, hacia * math.pi / 2)
        return o
    pared_x("Pared_izq_abajo", X0, 1.2, wy0, Z0, Z1, pared)
    pared_x("Pared_izq_arriba", X0, wy1, ALTO, Z0, Z1, pared)
    pared_x("Pared_izq_fondo", X0, wy0, wy1, Z0, wz0, pared)
    pared_x("Pared_izq_frente", X0, wy0, wy1, wz1, Z1, pared)
    vinil = E["mat_color"]("Ventana_vinil", "#eef0ef", 0.35)
    g = 0.14  # grueso de la pared
    for n, w, h, d, p in (("abajo", g, 0.03, wz1 - wz0 + 0.06, (X0 - g / 2 + 0.02, wy0 - 0.005, (wz0 + wz1) / 2)),
                          ("arriba", g, 0.03, wz1 - wz0 + 0.06, (X0 - g / 2, wy1 + 0.015, (wz0 + wz1) / 2)),
                          ("izq", g, wy1 - wy0, 0.03, (X0 - g / 2, (wy0 + wy1) / 2, wz0 - 0.015)),
                          ("der", g, wy1 - wy0, 0.03, (X0 - g / 2, (wy0 + wy1) / 2, wz1 + 0.015))):
        E["caja"]("Ventana_" + n, w, h, d, p, vinil, bisel=0.003)
    # Rejas, como en tantas casas de Puerto Rico: cortan el sol en rayos.
    reja = E["mat_color"]("Reja", "#2b2d2e", 0.5)
    for i in range(8):
        E["caja"](f"Reja_{i}", 0.014, wy1 - wy0, 0.014, (X0 - 0.12, (wy0 + wy1) / 2, wz0 + (i + 0.5) * (wz1 - wz0) / 8), reja, bisel=0.001)
    for y in (wy0 + 0.2, wy1 - 0.2):
        E["caja"](f"Reja_h{y:.1f}", 0.008, 0.03, wz1 - wz0, (X0 - 0.108, y, (wz0 + wz1) / 2), reja, bisel=0.001)
    # Las otras dos paredes, el techo y el piso de enfrente, para que la luz rebote como en un cuarto de verdad.
    pared_x("Pared_der", X1, 0, ALTO, Z0, Z1, pared, -1)
    f = E["plano"]("Pared_frente", X1 - X0, ALTO, ((X0 + X1) / 2, ALTO / 2, Z1), pared, (0, 0, 0)); f.rotation_euler = (math.pi / 2, 0, math.pi)
    t = E["plano"]("Techo", X1 - X0, Z1 - Z0, ((X0 + X1) / 2, ALTO, (Z0 + Z1) / 2), E["mat_repello"]("Techo", "#eceeed"), (0, 0, 0)); t.rotation_euler = (math.pi, 0, 0)

    # --- Superficies con uso: manchas, desgaste y brillo irregular ---
    def con_uso(m, rug=(0.0, 0.0), sucio=0.0, escala=3.0, fino=0.0):
        nt = m.node_tree; b = nt.nodes.get("Principled BSDF")
        tc = nt.nodes.new("ShaderNodeNewGeometry")
        n1 = nodo(nt, "ShaderNodeTexNoise", Scale=escala, Detail=2.5, Roughness=0.5); nt.links.new(tc.outputs["Position"], n1.inputs["Vector"])
        n2 = nodo(nt, "ShaderNodeTexNoise", Scale=escala * 9, Detail=6.0, Roughness=0.7); nt.links.new(tc.outputs["Position"], n2.inputs["Vector"])
        man = mate(nt, 'MULTIPLY', n1.outputs[0], n2.outputs[0])
        nt.links.new(rango(nt, man, 0.14, 0.38, rug[0], rug[1]), b.inputs["Roughness"])
        if sucio:
            c = b.inputs["Base Color"]
            origen = c.links[0].from_socket if c.links else tuple(c.default_value)
            f = mate(nt, 'MULTIPLY', rango(nt, n1.outputs[0], 0.42, 0.62, 0.0, 1.0), sucio)
            nt.links.new(mezcla(nt, f, origen, (0.33, 0.29, 0.23, 1), 'MULTIPLY'), c)
        return nt, b
    # El blanco del simulador se quema con sol directo: una losa de verdad refleja menos.
    pm = bpy.data.objects["Piso"].data.materials[0].node_tree; pb = pm.nodes.get("Principled BSDF").inputs["Base Color"]
    if pb.links:
        pm.links.new(mezcla(pm, 1.0, pb.links[0].from_socket, (0.66, 0.65, 0.62, 1), 'MULTIPLY'), pb)
    con_uso(bpy.data.objects["Piso"].data.materials[0], (0.08, 0.36), 0.26, 2.4)
    con_uso(enchape, (0.05, 0.2), 0.14, 2.0)
    con_uso(blanco, (0.04, 0.16), 0.05, 5.0)
    con_uso(pared, (0.55, 0.85), 0.12, 1.3)
    for n in ("Gabinete", "Puerta"):
        for m in bpy.data.materials:
            if m.name.startswith(n):
                con_uso(m, (0.25, 0.5), 0.16, 6.0)
    # Alfombra con pelo corto de verdad: relieve por desplazamiento.
    al = bpy.data.objects["Alfombra_bano"]
    s = al.modifiers.new("sub", 'SUBSURF'); s.subdivision_type = 'SIMPLE'; s.levels = s.render_levels = 6
    al.modifiers.move(len(al.modifiers) - 1, 0)
    # Bordes redondeados en todo lo que no tiene bisel (nada en la vida real tiene un borde perfecto).
    # Mugre en las juntas, donde se acumula: oclusión.
    return E


# ---------- Persona ----------
def persona(E):
    H = fuente("generar_personajes_mpfb.py", "\n_ids = [v[", ["--solo", args.persona], [
        # Texturas a tamaño completo y con su mapa de relieve.
        ('"Ropa": 1024, "Pelo": 512, "Zapatos": 512, "Ojos": 512', '"Ropa": 4096, "Pelo": 2048, "Zapatos": 2048, "Ojos": 2048'),
        ("if nd.type == 'NORMAL_MAP' or (nd.type == 'TEX_IMAGE' and nd.image and re.search(r\"normal|_ao\", nd.image.name, re.I)):", "if False:"),
        ("""                    if tipo == "Piel":
                        nd.image = mezclar_piel""", """                    if re.search(r"normal|_ao|bump|spec", nd.image.name, re.I):
                        continue
                    if tipo == "Piel":
                        nd.image = mezclar_piel"""),
    ])
    v = next(x for x in H["VARIANTES"] if x["id"] == args.persona)
    rig = H["crear"](v)
    ropa_dir = {p: os.path.join(H["DATA"], "clothes", p) for p in v["ropa"]}
    mallas = {o.name.split(".")[0]: o for o in rig.children if o.type == 'MESH'}
    print("MALLAS", {k: len(o.data.vertices) for k, o in mallas.items()})
    return rig, v, mallas, ropa_dir


def imagen(ruta, datos=False):
    im = bpy.data.images.load(ruta, check_existing=True)
    if datos:
        im.colorspace_settings.name = 'Non-Color'
    return im


def nuevo(nombre):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes["Principled BSDF"]


def textura_de(o):
    for n in o.data.materials[0].node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image and not re.search(r"normal|_ao|bump|spec", n.image.name, re.I):
            return n.image


def piel(o):
    img = textura_de(o)
    m, nt, b = nuevo("Piel_cine")
    uv = nodo(nt, "ShaderNodeUVMap")
    tx = nodo(nt, "ShaderNodeTexImage", _image=img, _interpolation='Cubic'); nt.links.new(uv.outputs[0], tx.inputs[0])
    at = nodo(nt, "ShaderNodeAttribute", _attribute_name="cianosis")
    rgb = nodo(nt, "ShaderNodeSeparateColor"); nt.links.new(at.outputs["Color"], rgb.inputs[0])
    rep = nodo(nt, "ShaderNodeAttribute", _attribute_name="reposo")
    cy = nodo(nt, "ShaderNodeValue", _name="cianosis_valor", _label="cianosis")
    # Manchas suaves: la piel nunca es de un solo tono (más roja donde hay más sangre, más oscura en otras partes).
    n1 = nodo(nt, "ShaderNodeTexNoise", Scale=38.0, Detail=5.0); nt.links.new(rep.outputs["Vector"], n1.inputs["Vector"])
    base = mezcla(nt, mate(nt, 'MULTIPLY', rango(nt, n1.outputs[0], 0.42, 0.68, 0, 1), 0.22), tx.outputs[0], (0.80, 0.52, 0.45, 1), 'MULTIPLY')
    # Cianosis: labios y uñas hacia morado, y la piel algo más gris (los mismos tonos del simulador).
    gris = mezcla(nt, mate(nt, 'MULTIPLY', cy.outputs[0], 0.38), base, (0.60, 0.62, 0.78, 1), 'MULTIPLY')
    zona = mate(nt, 'MULTIPLY', mate(nt, 'MAXIMUM', rgb.outputs[0], rgb.outputs[1]), mate(nt, 'MULTIPLY', cy.outputs[0], 0.62))
    color = mezcla(nt, zona, gris, (0.115, 0.085, 0.165, 1))
    nt.links.new(color, b.inputs["Base Color"])
    b.inputs["Subsurface Weight"].default_value = 0.16
    b.inputs["Subsurface Radius"].default_value = (0.8, 0.34, 0.2)
    b.inputs["Subsurface Scale"].default_value = 0.004
    b.inputs["Specular IOR Level"].default_value = 0.45
    # Brillo: la grasa y el sudor hacen que la frente y la nariz brillen a parches; los labios, más.
    n2 = nodo(nt, "ShaderNodeTexNoise", Scale=90.0, Detail=6.0); nt.links.new(rep.outputs["Vector"], n2.inputs["Vector"])
    rug = rango(nt, n2.outputs[0], 0.35, 0.65, 0.40, 0.58)
    nt.links.new(mate(nt, 'SUBTRACT', rug, mate(nt, 'MULTIPLY', rgb.outputs[0], 0.14)), b.inputs["Roughness"])
    b.inputs["Coat Weight"].default_value = 0.10; b.inputs["Coat Roughness"].default_value = 0.32
    # Poros y arrugas finas, en metros sobre la piel en reposo (no se mueven al girar la cabeza).
    v1 = nodo(nt, "ShaderNodeTexVoronoi", Scale=1150.0, _feature='F1'); nt.links.new(rep.outputs["Vector"], v1.inputs["Vector"])
    n3 = nodo(nt, "ShaderNodeTexNoise", Scale=520.0, Detail=6.0, Roughness=0.65); nt.links.new(rep.outputs["Vector"], n3.inputs["Vector"])
    lum = nodo(nt, "ShaderNodeRGBToBW"); nt.links.new(tx.outputs[0], lum.inputs[0])
    alt = mate(nt, 'ADD', mate(nt, 'MULTIPLY', rango(nt, v1.outputs[0], 0.0, 0.45, 0.0, 1.0), 0.55), mate(nt, 'MULTIPLY', n3.outputs[0], 0.7))
    alt = mate(nt, 'ADD', alt, mate(nt, 'MULTIPLY', lum.outputs[0], 5.0))
    bp = nodo(nt, "ShaderNodeBump", Strength=0.55, Distance=0.00022); nt.links.new(alt, bp.inputs["Height"])
    nt.links.new(bp.outputs[0], b.inputs["Normal"])
    o.data.materials.clear(); o.data.materials.append(m)


def tela(o, carpeta, nombre, zapato=False):
    m, nt, b = nuevo(o.name + "_cine")
    uv = nodo(nt, "ShaderNodeUVMap")
    rep = nodo(nt, "ShaderNodeAttribute", _attribute_name="reposo")
    im = textura_de(o)
    tx = nodo(nt, "ShaderNodeTexImage", _image=im, _interpolation='Cubic'); nt.links.new(uv.outputs[0], tx.inputs[0])
    color = tx.outputs[0]
    ao = os.path.join(carpeta, nombre + "_ao.png")
    if os.path.exists(ao):
        ta = nodo(nt, "ShaderNodeTexImage", _image=imagen(ao, True)); nt.links.new(uv.outputs[0], ta.inputs[0])
        color = mezcla(nt, 0.6, color, ta.outputs[0], 'MULTIPLY')
    # Uso: la tela destiñe a parches.
    n = nodo(nt, "ShaderNodeTexNoise", Scale=9.0, Detail=7.0, Roughness=0.6); nt.links.new(rep.outputs["Vector"], n.inputs["Vector"])
    gris = nodo(nt, "ShaderNodeCombineColor")
    for i in range(3):
        nt.links.new(rango(nt, n.outputs[0], 0.3, 0.7, 0.80, 1.06), gris.inputs[i])
    nt.links.new(mezcla(nt, 1.0, color, gris.outputs[0], 'MULTIPLY'), b.inputs["Base Color"])
    normal = None
    nm = os.path.join(carpeta, nombre + "_normal.png")
    if os.path.exists(nm):
        tn = nodo(nt, "ShaderNodeTexImage", _image=imagen(nm, True), _interpolation='Cubic'); nt.links.new(uv.outputs[0], tn.inputs[0])
        k = nodo(nt, "ShaderNodeNormalMap", Strength=1.0); nt.links.new(tn.outputs[0], k.inputs["Color"]); normal = k.outputs[0]
    # Arrugas medianas y, en la ropa, la trama del hilo (unos 0.5 mm).
    ar = nodo(nt, "ShaderNodeTexNoise", Scale=24.0, Detail=5.0, Roughness=0.55, Distortion=1.3); nt.links.new(rep.outputs["Vector"], ar.inputs["Vector"])
    bp = nodo(nt, "ShaderNodeBump", Strength=0.35 if zapato else 0.7, Distance=0.003); nt.links.new(ar.outputs[0], bp.inputs["Height"])
    if normal:
        nt.links.new(normal, bp.inputs["Normal"])
    sal = bp.outputs[0]
    if zapato:
        b.inputs["Roughness"].default_value = 0.42; b.inputs["Coat Weight"].default_value = 0.15
    else:
        alt = None
        sep = nodo(nt, "ShaderNodeSeparateXYZ"); nt.links.new(rep.outputs["Vector"], sep.inputs[0])
        for eje in (0, 2):
            w = mate(nt, 'SINE', mate(nt, 'MULTIPLY', sep.outputs[eje], 2 * math.pi / 0.0008))
            alt = w if alt is None else mate(nt, 'MULTIPLY', alt, w)
        b2 = nodo(nt, "ShaderNodeBump", Strength=0.16, Distance=0.0002); nt.links.new(alt, b2.inputs["Height"]); nt.links.new(sal, b2.inputs["Normal"]); sal = b2.outputs[0]
        b.inputs["Roughness"].default_value = 0.86
        b.inputs["Sheen Weight"].default_value = 0.22; b.inputs["Sheen Roughness"].default_value = 0.45
        b.inputs["Specular IOR Level"].default_value = 0.25
    nt.links.new(sal, b.inputs["Normal"])
    o.data.materials.clear(); o.data.materials.append(m)


def ojos(o):
    b = o.data.materials[0].node_tree.nodes.get("Principled BSDF")
    if b:
        b.inputs["Roughness"].default_value = 0.12
        b.inputs["Coat Weight"].default_value = 1.0; b.inputs["Coat Roughness"].default_value = 0.02


def puntos_mundo(o, coords=None):
    n = len(o.data.vertices)
    if coords is None:
        c = np.empty(n * 3, dtype=np.float32); o.data.vertices.foreach_get("co", c); coords = c.reshape(-1, 3)
    M = np.array(o.matrix_world)
    return coords @ M[:3, :3].T + M[:3, 3]


def clave(o, nombre):
    if not o.data.shape_keys or nombre not in o.data.shape_keys.key_blocks:
        return None
    c = np.empty(len(o.data.vertices) * 3, dtype=np.float32)
    o.data.shape_keys.key_blocks[nombre].data.foreach_get("co", c)
    return c.reshape(-1, 3)


# ---------- Movimiento: el del simulador, vértice por vértice ----------
def pesos(o, huesos):
    """Matriz de pesos (vértices x huesos), normalizada, con los cuatro mayores como hace el navegador."""
    idx = {g.index: huesos.index(g.name) for g in o.vertex_groups if g.name in huesos}
    W = np.zeros((len(o.data.vertices), len(huesos)), dtype=np.float32)
    for v in o.data.vertices:
        gs = sorted(((ge.weight, idx[ge.group]) for ge in v.groups if ge.group in idx and ge.weight > 0), reverse=True)[:4]
        for w, h in gs:
            W[v.index, h] = w
    s = W.sum(1, keepdims=True)
    W[s[:, 0] == 0, huesos.index("spine")] = 1
    return W / np.maximum(W.sum(1, keepdims=True), 1e-6)


def aplanar(v, piso=0.0005):
    """El cuerpo no atraviesa el piso: lo que baja de más se aplana contra él, con una transición de unos 6 mm."""
    k = 0.006
    z = v[:, 2] - piso
    v[:, 2] = piso + np.where(z > k * 6, z, k * np.log1p(np.exp(np.clip(z / k, -50, 50))) * np.where(z > 0, 1, 1))
    return v


def escribir_pc2(ruta, cuadros):
    with open(ruta, "wb") as f:
        f.write(b"POINTCACHE2\0" + struct.pack("<iiffi", 1, len(cuadros[0]), 0.0, 1.0, len(cuadros)))
        for c in cuadros:
            f.write(c.astype("<f4").tobytes())


def animar(mallas, mov):
    huesos = [h for h in mov["reposo"] if h in mov["cuadros"][0]["huesos"]]
    inv = {h: np.linalg.inv(mat4(mov["reposo"][h])) for h in huesos}
    D = np.stack([np.stack([mat4(c["huesos"][h]) @ inv[h] for h in huesos]) for c in mov["cuadros"]]).astype(np.float32)
    # Solo los segundos que salen en alguna toma (con un margen para el desenfoque de movimiento).
    usados = np.zeros(len(D), bool)
    for t in TOMAS.values():
        usados[max(0, int(t["t"][0] * FPS) - 3):int(t["t"][1] * FPS) + 4] = True
    for nombre, o in mallas.items():
        base = a3(puntos_mundo(o)).astype(np.float32)
        W = pesos(o, huesos)
        usa = np.flatnonzero(W.max(0) > 0)
        W = W[:, usa]
        cl = {k: clave(o, k) for k in ("eyeBlinkLeft", "eyeBlinkRight", "jawOpen")}
        cl = {k: a3(puntos_mundo(o, c)).astype(np.float32) - base for k, c in cl.items() if c is not None}
        # Guarda la posición de reposo para las texturas (poros, trama): no se mueve con el cuerpo.
        at = o.data.attributes.new("reposo", 'FLOAT_VECTOR', 'POINT')
        at.data.foreach_set("vector", aB(base).astype(np.float32).ravel())
        cuadros, ultimo = [], None
        for i, c in enumerate(mov["cuadros"]):
            if not usados[i]:
                cuadros.append(ultimo if ultimo is not None else aB(base)); continue
            v = base
            if cl:
                v = v + (1 - c["parpados"][0]) * cl.get("eyeBlinkLeft", 0) + (1 - c["parpados"][1]) * cl.get("eyeBlinkRight", 0) + c["boca"] * cl.get("jawOpen", 0)
            M = np.tensordot(W, D[i][usa], axes=(1, 0))
            r = np.einsum("nij,nj->ni", M[:, :3, :3], v) + M[:, :3, 3]
            ultimo = aB(r)
            if nombre.startswith(("Ropa", "Piel", "Zapatos")):
                ultimo = aplanar(ultimo)
            cuadros.append(ultimo)
        ruta = os.path.join(DIR, "mallas", nombre + ".pc2"); os.makedirs(os.path.dirname(ruta), exist_ok=True)
        escribir_pc2(ruta, cuadros)
        mw = o.matrix_world.copy()
        if o.data.shape_keys:
            o.shape_key_clear()
        for m in list(o.modifiers):
            o.modifiers.remove(m)
        o.parent = None; o.matrix_world = Matrix.Identity(4)
        mc = o.modifiers.new("Movimiento", 'MESH_CACHE')
        mc.cache_format = 'PC2'; mc.filepath = ruta; mc.frame_start = 0; mc.interpolation = 'LINEAR'
        niveles = {"Piel": 2, "Zapatos": 1, "Ojos": 2, "Dientes": 1, "Lengua": 1}.get(nombre, 2 if nombre.startswith("Ropa") else 0)
        if niveles:
            s = o.modifiers.new("Suave", 'SUBSURF'); s.levels = 0; s.render_levels = niveles
        for pol in o.data.polygons:
            pol.use_smooth = True
        print("  movimiento", nombre, len(cuadros), "cuadros")
    return huesos, inv


def llave_rigida(o, matrices):
    """Anima un objeto con una matriz del mundo por cuadro."""
    o.rotation_mode = 'QUATERNION'
    antes = None
    for f, M in matrices:
        l, q, s = M.decompose()
        if antes is not None and antes.dot(q) < 0:
            q.negate()
        antes = q
        o.location, o.rotation_quaternion, o.scale = l, q, s
        for c in ("location", "rotation_quaternion", "scale"):
            o.keyframe_insert(c, frame=f)
    lineal(o)


def curvas_de(o):
    a = o.animation_data.action
    if hasattr(a, "fcurves"):
        return list(a.fcurves)
    return [c for capa in a.layers for tira in capa.strips for bolsa in tira.channelbags for c in bolsa.fcurves]


def lineal(o):
    for c in curvas_de(o):
        for k in c.keyframe_points:
            k.interpolation = 'LINEAR'


# ---------- Pelo ----------
def pelo(mallas, mov, v):
    """Cabellos (curvas) donde el modelo tiene láminas de pelo; también cejas y barba de un día. Van pegados a la cabeza."""
    rng = np.random.default_rng(7)
    cuerpo, lam = mallas["Piel"], mallas["Pelo"]
    pv = puntos_mundo(cuerpo)
    cuerpo.data.calc_loop_triangles()
    tri = np.array([t.vertices[:] for t in cuerpo.data.loop_triangles])
    lv = puntos_mundo(lam); lam.data.calc_loop_triangles()
    arbol = BVHTree.FromPolygons([Vector(p) for p in lv], [t.vertices[:] for t in lam.data.loop_triangles])
    ojos_c = puntos_mundo(mallas["Ojos"]).mean(0)
    cent = pv[tri].mean(1)
    en_cabeza = np.flatnonzero(cent[:, 2] > ojos_c[2] - 0.13)
    nor = np.cross(pv[tri[:, 1]] - pv[tri[:, 0]], pv[tri[:, 2]] - pv[tri[:, 0]]); area = np.linalg.norm(nor, axis=1) / 2
    nor = nor / np.maximum(2 * area[:, None], 1e-12)
    # Cuero cabelludo: triángulos con una lámina de pelo justo encima.
    dens = np.zeros(len(tri))
    for i in en_cabeza:
        p, n = Vector(cent[i]), Vector(nor[i])
        r = arbol.ray_cast(p - n * 0.004, n, 0.035)
        q = arbol.find_nearest(p, 0.012)
        if r[0] is not None or q[0] is not None:
            # Fuera de la cara: por delante, solo sobre la línea del pelo.
            frente = cent[i][1] < ojos_c[1] + 0.035 and cent[i][2] < ojos_c[2] + 0.055
            dens[i] = 0 if frente else 1
    # Orilla gradual, para que la línea del pelo no sea un corte.
    vd = np.zeros(len(pv)); vn = np.zeros(len(pv))
    np.add.at(vd, tri.ravel(), np.repeat(dens, 3)); np.add.at(vn, tri.ravel(), 1); vd /= np.maximum(vn, 1)
    for _ in range(2):
        t = vd[tri].mean(1); acc = np.zeros(len(pv)); np.add.at(acc, tri.ravel(), np.repeat(t, 3)); vd = 0.5 * vd + 0.5 * acc / np.maximum(vn, 1)

    def sembrar(cuantos, peso_tri, peso_v=None):
        pr = area * peso_tri; pr = pr / pr.sum()
        k = rng.choice(len(tri), cuantos, p=pr)
        a, b = rng.random(cuantos), rng.random(cuantos); m = a + b > 1; a[m], b[m] = 1 - a[m], 1 - b[m]
        w = np.stack([1 - a - b, a, b], 1)
        p = (pv[tri[k]] * w[:, :, None]).sum(1)
        d = (vd[tri[k]] * w).sum(1) if peso_v is None else (peso_v[tri[k]] * w).sum(1)
        q = rng.random(cuantos) < np.clip(d * 1.25, 0, 1) ** 1.3
        return p[q], nor[k][q], d[q]

    # Los cabellos siguen la misma matriz que la piel de la cabeza, completa. Con posición, giro y escala por separado se
    # perdía la parte inclinada que le llega del pecho al respirar, y el pelo se despegaba de la piel hasta 12 mm.
    M0 = np.linalg.inv(mat4(mov["reposo"]["head"]))
    gn = bpy.data.node_groups.new("Pelo_con_la_cabeza", 'GeometryNodeTree')
    gn.interface.new_socket("Geometría", in_out='INPUT', socket_type='NodeSocketGeometry'); gn.interface.new_socket("Geometría", in_out='OUTPUT', socket_type='NodeSocketGeometry')
    ge, gs = gn.nodes.new("NodeGroupInput"), gn.nodes.new("NodeGroupOutput")
    gp, gt, gm, gi = (gn.nodes.new(x) for x in ("GeometryNodeSetPosition", "FunctionNodeTransformPoint", "FunctionNodeCombineMatrix", "GeometryNodeInputPosition"))
    gn.links.new(ge.outputs[0], gp.inputs["Geometry"]); gn.links.new(gp.outputs[0], gs.inputs[0]); gn.links.new(gi.outputs[0], gt.inputs[0])
    gn.links.new(gm.outputs[0], gt.inputs[1]); gn.links.new(gt.outputs[0], gp.inputs["Position"])
    C = np.array(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)), dtype=float)  # three -> Blender
    for i, cu in enumerate(mov["cuadros"]):
        if any(t["t"][0] * FPS - 3 <= i <= t["t"][1] * FPS + 4 for t in TOMAS.values()):
            G = C @ mat4(cu["huesos"]["head"]) @ M0 @ C.T
            for k in range(16):  # las entradas del nodo van por columnas
                gm.inputs[k].default_value = G[k % 4, k // 4]; gm.inputs[k].keyframe_insert("default_value", frame=i)
    lineal(gn)

    def crear_curvas(nombre, p, n, largo, dirige, radio, mat, puntos=5, rizo=0.0, desorden=0.25):
        c = len(p)
        flujo = dirige(p, n)
        d0 = n * 0.75 + flujo * 0.6 + rng.normal(0, desorden, (c, 3)); d0 /= np.linalg.norm(d0, axis=1)[:, None]
        pts = np.zeros((c, puntos, 3)); pts[:, 0] = p - n * 0.0008
        d = d0
        fase = rng.random(c) * 2 * np.pi
        lat = np.cross(d0, flujo + 1e-6); lat /= np.maximum(np.linalg.norm(lat, axis=1)[:, None], 1e-9)
        lat2 = np.cross(d0, lat)
        for i in range(1, puntos):
            d = d + flujo * 0.32 - n * 0.10 + rng.normal(0, 0.05, (c, 3)); d /= np.linalg.norm(d, axis=1)[:, None]
            pts[:, i] = pts[:, i - 1] + d * (largo / (puntos - 1))[:, None]
        if rizo:
            for i in range(1, puntos):
                g = fase + i * 2.3
                pts[:, i] += (lat * np.cos(g)[:, None] + lat2 * np.sin(g)[:, None]) * rizo
        datos = bpy.data.hair_curves.new(nombre)
        datos.add_curves([puntos] * c)
        datos.attributes["position"].data.foreach_set("vector", pts.astype(np.float32).ravel())
        r = datos.attributes.get("radius") or datos.attributes.new("radius", 'FLOAT', 'POINT')
        perfil = np.linspace(1, 0.35, puntos)
        r.data.foreach_set("value", np.tile(perfil * radio, c).astype(np.float32))
        datos.materials.append(mat)
        o = bpy.data.objects.new(nombre, datos); bpy.context.scene.collection.objects.link(o)
        o.modifiers.new("Cabeza", 'NODES').node_group = gn
        print("  pelo", nombre, c, "cabellos")
        return o

    def mat_pelo(nombre, melanina, rojo, rug=0.32):
        m = bpy.data.materials.new(nombre); m.use_nodes = True; nt = m.node_tree
        for x in list(nt.nodes):
            nt.nodes.remove(x)
        s = nt.nodes.new("ShaderNodeOutputMaterial"); h = nt.nodes.new("ShaderNodeBsdfHairPrincipled"); h.parametrization = 'MELANIN'
        h.inputs["Melanin"].default_value = melanina; h.inputs["Melanin Redness"].default_value = rojo
        h.inputs["Roughness"].default_value = rug; h.inputs["Radial Roughness"].default_value = 0.5
        h.inputs["IOR"].default_value = 1.2  # con 1.55 el sol directo dejaba el pelo negro casi rubio
        for e in ("Random Color", "Random Roughness"):
            if e in h.inputs:
                h.inputs[e].default_value = 0.25
        nt.links.new(h.outputs[0], s.inputs[0])
        return m

    negro = mat_pelo("Pelo_cine", 1.0, 0.25)
    corona = Vector((ojos_c[0], ojos_c[1] + 0.10, ojos_c[2] + 0.10))

    def hacia_abajo(p, n):
        g = np.tile(np.array([0, 0.25, -1.0]), (len(p), 1)); g[:, 0] += np.sign(p[:, 0] - ojos_c[0]) * 0.15
        arriba = (p[:, 2] > ojos_c[2] + 0.07)[:, None]
        g = np.where(arriba, np.array([0.12, -0.9, -0.1]), g)  # arriba, peinado hacia el frente
        g = g - n * (g * n).sum(1)[:, None]
        return g / np.maximum(np.linalg.norm(g, axis=1)[:, None], 1e-6)
    p, n, d = sembrar(90000, dens + 0.25 * (vd[tri].mean(1) > 0.02))
    alto = np.clip((p[:, 2] - (ojos_c[2] - 0.05)) / 0.13, 0, 1)
    largo = (0.004 + 0.013 * alto ** 1.3) * (0.75 + 0.5 * rng.random(len(p))) * np.clip(d * 1.5, 0.35, 1)
    crear_curvas("Cabello", p, n, largo, hacia_abajo, 0.000045, negro, puntos=6, rizo=0.0007)

    # Barba de un día: bigote, mentón y mandíbula.
    zl = pv[np.array([cuerpo.data.color_attributes["cianosis"].data[i].color[0] > 0.9 for i in range(len(pv))])]
    boca = zl.mean(0)
    zona_v = np.zeros(len(pv))
    dx = (pv[:, 0] - boca[0]); dz = pv[:, 2] - boca[2]; dy = pv[:, 1] - boca[1]
    menton = np.exp(-((dx / 0.05) ** 2 + ((dz + 0.035) / 0.03) ** 2)) * (dy < 0.06)
    bigote = np.exp(-((dx / 0.028) ** 2 + ((dz - 0.016) / 0.008) ** 2)) * (dy < 0.03)
    mand = np.exp(-(((np.abs(dx) - 0.055) / 0.022) ** 2 + ((dz + 0.018) / 0.035) ** 2)) * (dy < 0.09) * 0.8
    zona_v = np.clip(menton + bigote + mand, 0, 1)
    labio = np.array([cuerpo.data.color_attributes["cianosis"].data[i].color[0] for i in range(len(pv))])
    zona_v *= (labio < 0.2)
    p, n, d = sembrar(26000, zona_v[tri].mean(1) + 1e-9, zona_v)
    crear_curvas("Barba", p, n, 0.0011 + 0.0013 * rng.random(len(p)), hacia_abajo, 0.00004, negro, puntos=3, desorden=0.4)

    # Cejas: vellos sobre la piel que tapaba la lámina de las cejas, inclinados hacia la sien.
    cv = puntos_mundo(mallas["Cejas"]); mallas["Cejas"].data.calc_loop_triangles()
    ac = BVHTree.FromPolygons([Vector(q) for q in cv], [t.vertices[:] for t in mallas["Cejas"].data.loop_triangles])
    ceja = np.zeros(len(tri))
    for i in en_cabeza:
        q = ac.find_nearest(Vector(cent[i]), 0.0045)
        ceja[i] = 1 if q[0] is not None else 0

    def hacia_sien(p, n):
        g = np.zeros((len(p), 3)); g[:, 0] = np.sign(p[:, 0] - ojos_c[0]); g[:, 1] = 0.35
        g[:, 2] = 0.55 - 14 * np.abs(p[:, 0] - ojos_c[0])  # hacia arriba junto a la nariz, hacia abajo en la cola
        g = g - n * (g * n).sum(1)[:, None]
        return g / np.maximum(np.linalg.norm(g, axis=1)[:, None], 1e-6)
    p, n, d = sembrar(2200, ceja, np.ones(len(pv)))
    crear_curvas("Cejas_vello", p, n, 0.0035 + 0.003 * rng.random(len(p)), hacia_sien, 0.00007, negro, puntos=5, desorden=0.12)
    for x in (lam, mallas["Cejas"]):
        x.hide_render = x.hide_viewport = True


# ---------- Utilería ----------
def traer(nombre):
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(DIR, "utileria", nombre + ".glb"))
    nuevos = [o for o in bpy.data.objects if o not in antes]
    return nuevos, [o for o in nuevos if o.parent is None]


def coser(bm):
    """Alisa la unión del guante con la manga: la manga doblaba hacia dentro y el pliegue se veía como una raya oscura."""
    # Caras de dentro (la manga da la vuelta): donde una arista tiene más de dos caras, sobra la que mira a otro lado.
    malas = [e for e in bm.edges if len(e.link_faces) > 2]
    borde = {v for e in bm.edges if len({f.material_index for f in e.link_faces}) > 1 for v in e.verts}
    zona = set(borde)
    for _ in range(3):
        zona |= {e.other_vert(v) for v in zona for e in v.link_edges}
    zona = [v for v in zona if not v.is_boundary]
    print("  unión:", len(borde), "vértices en la orilla,", len(zona), "alisados,", len(malas), "aristas con más de dos caras")
    for _ in range(25):
        bmesh.ops.smooth_vert(bm, verts=zona, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def utileria(mov):
    C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    # El kit en el piso y, en la toma de la dosis, un solo dispositivo (el otro está en la mano).
    for n in ("n1", "n2", "caja"):
        nuevos, _ = traer(n)
        for o in nuevos:
            if o.type == 'MESH':
                pulir(o)
                if n != "n1":  # en la toma de lado la caja quedaría de espaldas, delante de la cámara
                    esconder(o, desde=int(18 * FPS))
                if n == "n1":  # se abre para dar la dosis
                    esconder(o, desde=int(13 * FPS))
    nuevos, raices = traer("mano")
    # La nube del spray es una esfera transparente que solo se ve un instante en el simulador; aquí salía como un disco gris.
    for o in [o for o in nuevos if o.type == 'MESH' and o.data.materials and not o.data.materials[0].node_tree.nodes.get("Principled BSDF")]:
        nuevos.remove(o); bpy.data.objects.remove(o)
    mano = bpy.data.objects.new("Mano", None); bpy.context.scene.collection.objects.link(mano)
    # En el GLB la raíz trae la matriz que tenía la mano al exportar: se quita, y la mueve el movimiento grabado.
    embolo = None
    for r in raices:
        base = r.matrix_world.copy()
        r.matrix_world = Matrix.Identity(4)
        r.parent = mano
        _ = base
    ms, ult = [], None
    for i, c in enumerate(mov["cuadros"]):
        if c["mano"]:
            ult = C @ Matrix(mat4(c["mano"]).tolist()) @ C.inverted()
            ms.append((i, ult))
    if ms:
        llave_rigida(mano, ms)
        a, b = ms[0][0], ms[-1][0]
        # Guante y manga en una sola malla, para que no se abra una rendija entre los dos.
        bpy.context.view_layer.update()
        grandes = sorted((o for o in nuevos if o.type == 'MESH' and o.data.materials and o.data.materials[0].name.startswith(("Guante", "Manga"))), key=lambda o: -len(o.data.vertices))
        for o in grandes:  # vienen cuantizadas (números enteros grandes con una escala pequeña): se pasan a metros
            esc = Matrix.Diagonal((*o.scale, 1)); o.data.transform(esc); o.scale = (1, 1, 1)
        bpy.context.view_layer.update()
        piel_mano = grandes[0]
        if len(grandes) > 1:
            bpy.ops.object.select_all(action='DESELECT')
            for o in grandes:
                o.select_set(True)
            bpy.context.view_layer.objects.active = piel_mano; bpy.ops.object.join()
            nuevos = [o for o in nuevos if o not in grandes[1:]]
        for o in nuevos:
            if o.type == 'MESH':
                pulir(o, mano=True); esconder(o, hasta=a, desde=b)
                if o == piel_mano:  # el GLB parte la malla en las orillas de las UV: se vuelve a unir para suavizarla
                    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4); coser(bm); bm.to_mesh(o.data); bm.free()
                    if o.data.has_custom_normals:
                        o.data.attributes.remove(o.data.attributes["custom_normal"])
                    su = o.modifiers.new("Suave", 'SUBSURF'); su.levels = 0; su.render_levels = 2
    print("  mano: cuadros", ms[0][0] if ms else None, "a", ms[-1][0] if ms else None)
    return [o.name for o in nuevos]


def esconder(o, hasta=None, desde=None):
    """Oculto antes de `hasta` y después de `desde` (cuadros)."""
    o.hide_render = hasta is not None; o.keyframe_insert("hide_render", frame=-10)
    if hasta is not None:
        o.hide_render = False; o.keyframe_insert("hide_render", frame=hasta)
    if desde is not None:
        o.hide_render = True; o.keyframe_insert("hide_render", frame=desde)


def pulir(o, mano=False):
    for p in o.data.polygons:
        p.use_smooth = True
    for m in o.data.materials:
        if not m or m.get("pulido"):
            continue
        m["pulido"] = True
        b = m.node_tree.nodes.get("Principled BSDF")
        if not b:
            continue
        c = b.inputs["Base Color"].default_value
        nt = m.node_tree
        azul = mano and c[2] > c[0] * 1.3 and c[2] > 0.3 and not b.inputs["Base Color"].links
        if azul:  # guante de nitrilo: brillo satinado, arrugas finas y algo de luz que lo atraviesa
            b.inputs["Base Color"].default_value = (0.09, 0.26, 0.55, 1)
            b.inputs["Roughness"].default_value = 0.36
            b.inputs["Subsurface Weight"].default_value = 0.12; b.inputs["Subsurface Scale"].default_value = 0.003
            tc = nt.nodes.new("ShaderNodeTexCoord")
            n = nodo(nt, "ShaderNodeTexNoise", Scale=130.0, Detail=5.0, Distortion=1.6); nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
            bp = nodo(nt, "ShaderNodeBump", Strength=0.45, Distance=0.0009); nt.links.new(n.outputs[0], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
        elif mano and c[2] > c[0] * 1.5:  # manga
            b.inputs["Roughness"].default_value = 0.9; b.inputs["Sheen Weight"].default_value = 0.3
        elif b.inputs["Metallic"].default_value < 0.5:  # plástico
            b.inputs["Roughness"].default_value = 0.3
            b.inputs["Subsurface Weight"].default_value = 0.08; b.inputs["Subsurface Scale"].default_value = 0.004


# ---------- Luz ----------
def luces_cine():
    esc = bpy.context.scene; col = esc.collection
    # Sol de la mañana por la ventana sobre la bañera: da en el pecho y la cara, y viene hacia la cámara (contraluz).
    sol = bpy.data.lights.new("Sol", 'SUN'); sol.energy = 40.0; sol.color = (1.0, 0.79, 0.55); sol.angle = math.radians(0.9)
    so = bpy.data.objects.new("Sol", sol); col.objects.link(so)
    d = (P(0.05, 0.1, -0.28) - P(-1.45, 1.84, -0.92)).normalized()
    so.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    # Cielo que entra por la ventana, azulado.
    ci = bpy.data.lights.new("Cielo", 'AREA'); ci.shape = 'RECTANGLE'; ci.size = 0.98; ci.size_y = 0.78; ci.energy = 26; ci.color = (0.62, 0.78, 1.0)
    co = bpy.data.objects.new("Cielo", ci); col.objects.link(co); co.location = P(-1.40, 1.82, -0.92)
    co.rotation_euler = Vector((1, 0, -0.25)).to_track_quat('-Z', 'Y').to_euler()
    co.visible_camera = False
    # Relleno muy suave desde el pasillo (detrás de la cámara), para que las sombras tengan detalle.
    re_ = bpy.data.lights.new("Pasillo", 'AREA'); re_.size = 1.6; re_.energy = 20; re_.color = (1.0, 0.86, 0.72)
    ro = bpy.data.objects.new("Pasillo", re_); col.objects.link(ro); ro.location = P(3.0, 1.9, 2.4)
    ro.rotation_euler = (P(0, 0.2, -0.2) - ro.location).to_track_quat('-Z', 'Y').to_euler(); ro.visible_camera = False
    # Rebote para las dos tomas de la cara en sombra: un reflector blanco junto a la cámara, como en un rodaje.
    rb = bpy.data.lights.new("Rebote", 'AREA'); rb.size = 0.9; rb.color = (1.0, 0.90, 0.78)
    rbo = bpy.data.objects.new("Rebote", rb); col.objects.link(rbo); rbo.location = P(1.35, 0.75, -1.25)
    rbo.rotation_euler = (P(0.05, 0.12, -0.62) - rbo.location).to_track_quat('-Z', 'Y').to_euler(); rbo.visible_camera = False
    for f, e in ((0, 0.0), (5 * FPS, 1.6), (13 * FPS, 2.2), (20 * FPS, 8.0)):
        rb.energy = e; rb.keyframe_insert("energy", frame=f)
    for c in curvas_de(rb):
        for k in c.keyframe_points:
            k.interpolation = 'CONSTANT'
    w = esc.world; bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.75, 0.86, 1.0, 1); bg.inputs[1].default_value = 7.0
    # Bruma: vapor de baño, muy poca. Es lo que hace visibles los rayos.
    bpy.ops.mesh.primitive_cube_add(size=1, location=P(0.97, 1.3, 0.72)); v = bpy.context.object; v.name = "Bruma"; v.scale = (4.8, 4.9, 2.58)
    m = bpy.data.materials.new("Bruma"); m.use_nodes = True; nt = m.node_tree
    for x in list(nt.nodes):
        nt.nodes.remove(x)
    s = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeVolumeScatter")
    e.inputs["Density"].default_value = 0.11; e.inputs["Anisotropy"].default_value = 0.45; e.inputs["Color"].default_value = (0.96, 0.97, 1, 1)
    nt.links.new(e.outputs[0], s.inputs["Volume"]); v.data.materials.append(m)
    v.visible_shadow = True


def camaras():
    for n, T in TOMAS.items():
        cam = bpy.data.cameras.new("Cam_" + n); o = bpy.data.objects.new("Cam_" + n, cam); bpy.context.scene.collection.objects.link(o)
        cam.sensor_width = 36; cam.dof.use_dof = True; cam.dof.aperture_blades = 9; cam.dof.aperture_ratio = 1.35  # anamórfico
        cam.clip_start = 0.02
        f0, f1 = T["t"][0] * FPS, T["t"][1] * FPS
        n_ = int(f1 - f0)
        for i in range(-2, n_ + 3):
            u = min(1, max(0, i / n_)); s = u * u * (3 - 2 * u) * 0.35 + u * 0.65  # entra y sale suave
            pa, ta, la, fa = T["a"]; pb, tb, lb, fb = T["b"]
            p, t = P(*pa).lerp(P(*pb), s), P(*ta).lerp(P(*tb), s)
            # Cámara en mano muy leve: suma de ondas lentas, de 1 a 2 mm.
            x = (f0 + i) / FPS
            mano = Vector((math.sin(x * 2.1) + 0.5 * math.sin(x * 4.7), math.sin(x * 1.7 + 1) + 0.4 * math.sin(x * 5.3), math.sin(x * 2.6 + 2))) * 0.0011
            o.location = p + mano
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = (t + mano * 0.5 - o.location).to_track_quat('-Z', 'Y')
            cam.lens = la + (lb - la) * s; cam.dof.focus_distance = (t - p).length; cam.dof.aperture_fstop = fa + (fb - fa) * s
            fr = f0 + i
            o.keyframe_insert("location", frame=fr); o.keyframe_insert("rotation_quaternion", frame=fr)
            cam.dof.keyframe_insert("focus_distance", frame=fr)
        lineal(o)


def ajustes():
    e = bpy.context.scene; e.render.engine = 'CYCLES'; c = e.cycles
    c.device = 'CPU'; c.samples = args.muestras; c.use_adaptive_sampling = True; c.adaptive_threshold = args.ruido; c.adaptive_min_samples = 12
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE' if args.muestras > 100 else 'FAST'
    c.max_bounces = 7; c.diffuse_bounces = 3; c.glossy_bounces = 3; c.transmission_bounces = 4; c.transparent_max_bounces = 12; c.volume_bounces = 0
    c.sample_clamp_indirect = 6.0; c.sample_clamp_direct = 0; c.caustics_reflective = False; c.caustics_refractive = False; c.blur_glossy = 1.0
    c.use_light_tree = True
    e.render.use_persistent_data = True
    if args.hilos:
        e.render.threads_mode = 'FIXED'; e.render.threads = args.hilos
    e.render.fps = FPS; e.render.resolution_x = args.ancho; e.render.resolution_y = round(args.ancho / PROPORCION / 2) * 2; e.render.resolution_percentage = 100
    e.render.use_motion_blur = True; e.render.motion_blur_shutter = 0.5
    im = e.render.image_settings
    if hasattr(im, "media_type"):
        im.media_type = 'IMAGE'
    im.file_format = 'OPEN_EXR'; im.color_mode = 'RGB'; im.color_depth = '16'; im.exr_codec = 'DWAA'


def armar():
    with open(os.path.join(DIR, "mov.json"), encoding="utf-8") as f:
        mov = json.load(f)
    if mov["persona"] != args.persona or mov["fps"] != FPS:
        raise SystemExit(f"mov.json es de {mov['persona']} a {mov['fps']} cuadros; se pidió {args.persona} a {FPS}.")
    E = cuarto()
    rig, v, mallas, ropa_dir = persona(E)
    piel(mallas["Piel"])
    for n, o in mallas.items():
        if n.startswith("Ropa"):
            tela(o, ropa_dir[v["ropa"][0]], v["ropa"][0])
        elif n == "Zapatos":
            tela(o, ropa_dir[v["ropa"][1]], v["ropa"][1], zapato=True)
    ojos(mallas["Ojos"])
    pelo(mallas, mov, v)
    animar(mallas, mov)
    bpy.data.objects.remove(rig)
    # Cianosis: la del simulador en cada momento.
    val = bpy.data.materials["Piel_cine"].node_tree.nodes["cianosis_valor"].outputs[0]
    for f, c in ((0, 0.85), (17.5 * FPS, 0.85), (21 * FPS, 0.22)):
        val.default_value = c; val.keyframe_insert("default_value", frame=f)
    utileria(mov)
    luces_cine(); camaras(); ajustes()
    bpy.context.scene.frame_start = 0; bpy.context.scene.frame_end = len(mov["cuadros"])
    for im in bpy.data.images:  # los FBX de Unity nombran texturas que no trajeron: esas no se usan
        if im.source == 'FILE' and not im.packed_file and os.path.exists(bpy.path.abspath(im.filepath)):
            im.pack()
    bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
    print("ESCENA", BLEND, round(os.path.getsize(BLEND) / 1e6), "MB")


def capa(cual):
    """La película se dibuja en dos capas que cine_color.py suma. Juntas, la bruma llenaba el cuadro de ruido y el
    limpiador lo convertía en manchas que parecían pintura.
      superficie: la bruma solo absorbe luz. Cycles lo calcula exacto, sin ruido.
      bruma: solo la luz que la bruma devuelve (los rayos), con todo lo demás en negro para que la tape y le haga sombra.
        Es suave: basta la mitad de la resolución.
    """
    e = bpy.context.scene
    nt = bpy.data.materials["Bruma"].node_tree
    if cual == "superficie":
        s = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); v = next(n for n in nt.nodes if n.type == 'VOLUME_SCATTER')
        a = nt.nodes.new("ShaderNodeVolumeAbsorption"); a.inputs["Density"].default_value = v.inputs["Density"].default_value
        a.inputs["Color"].default_value = (0, 0, 0, 1); nt.links.new(a.outputs[0], s.inputs["Volume"])
        return
    e.render.resolution_percentage = 50
    e.cycles.samples = 48; e.cycles.denoising_prefilter = 'NONE'; e.cycles.max_bounces = 2
    e.world.cycles_visibility.camera = False
    for m in bpy.data.materials:
        if m.name == "Bruma" or not m.node_tree:
            continue
        t = m.node_tree
        for s in [n for n in t.nodes if n.type == 'OUTPUT_MATERIAL']:
            if not s.inputs["Surface"].is_linked:
                continue
            origen = s.inputs["Surface"].links[0].from_node
            # Lo que se recorta por transparencia (pestañas, cejas) no tapa la bruma: sin eso se verían sus láminas.
            d = t.nodes.new("ShaderNodeBsdfTransparent" if m.name in ("Cejas", "Pestanas") or origen.type == 'BSDF_TRANSPARENT' else "ShaderNodeBsdfDiffuse")
            d.inputs[0].default_value = (1, 1, 1, 1) if d.type == 'BSDF_TRANSPARENT' else (0, 0, 0, 1)
            t.links.new(d.outputs[0], s.inputs["Surface"])


def dibujar(toma, i, ruta):
    e = bpy.context.scene
    e.camera = bpy.data.objects["Cam_" + toma]
    e.frame_set(round(TOMAS[toma]["t"][0] * FPS) + i)
    e.render.filepath = ruta
    bpy.ops.render.render(write_still=True)


def sin_molestar():
    """El dibujo dura horas: prioridad baja, para poder seguir usando la computadora, y que no se duerma mientras tanto."""
    if os.name == 'nt':
        import ctypes
        k = ctypes.windll.kernel32
        k.GetCurrentProcess.restype = ctypes.c_void_p; k.SetPriorityClass.argtypes = (ctypes.c_void_p, ctypes.c_uint32)
        k.SetPriorityClass(k.GetCurrentProcess(), 0x4000)  # por debajo de lo normal
        k.SetThreadExecutionState(0x80000001)  # solo mientras este proceso siga abierto


if args.armar:
    armar()
if args.foto or args.render:
    import time
    if not args.armar:
        bpy.ops.wm.open_mainfile(filepath=BLEND)
    ajustes()
    if args.capa != "todo":
        capa(args.capa)
    if args.foto:
        for x in args.foto.split(","):
            toma, i = x.split(":"); t0 = time.time()
            dibujar(toma, int(i), os.path.join(DIR, "fotos", f"{toma}_{int(i):03d}{SUFIJO}.exr"))
            print(f"FOTO {toma} {i}: {time.time() - t0:.0f} s")
    if args.render:
        sin_molestar()
        lista = [(n, i) for n in (args.tomas.split(",") if args.tomas else TOMAS)
                 for i in range(0, round((TOMAS[n]["t"][1] - TOMAS[n]["t"][0]) * FPS), args.paso)]
        for k, (n, i) in enumerate(lista):
            ruta = os.path.join(DIR, "exr" + SUFIJO, n, f"{i:04d}.exr")
            if os.path.exists(ruta) and os.path.getsize(ruta) > 10000:
                continue
            t0 = time.time(); tmp = ruta.replace(".exr", "_tmp.exr")
            dibujar(n, i, tmp); os.replace(tmp, ruta)
            print(f"CUADRO {k + 1}/{len(lista)} {n} {i}: {time.time() - t0:.0f} s", flush=True)
