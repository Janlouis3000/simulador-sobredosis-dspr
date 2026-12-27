"""
Genera la mano del rescatista que da la naloxona: una mano derecha con guante y la manga del antebrazo, en el
agarre del protocolo DSPR (pulgar en el émbolo; índice y dedo del corazón a cada lado de la boquilla).

Sale de una de las personas MPFB (malla y huesos CC0): se posan los dedos, se recorta la mano con el antebrazo y
se exporta como malla estática a modelos/mano_naloxona.glb. scene.js la pone sobre el dispositivo (cuerpoNaloxona).

Uso (con una persona SIN comprimir, tal como sale de generar_personajes_mpfb.py, antes de `npm run comprimir`):
    blender --background --python blender/generar_mano.py -- --glb persona_h1.glb --out modelos/mano_naloxona.glb
    ... --prev carpeta    guarda tres vistas de revisión en PNG, con un dispositivo de referencia

Sistema de la malla exportada (el de cuerpoNaloxona en scene.js): la punta de la boquilla en el origen apuntando
a +z, el ancho del dispositivo en x y su grosor en y. El antebrazo sale hacia +y.
"""
import bpy, bmesh, sys, os, math, argparse
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--glb", required=True)
ap.add_argument("--out", default="modelos/mano_naloxona.glb")
ap.add_argument("--prev", default="")
ap.add_argument("--piel", action="store_true", help="mano sin guante ni manga, con la piel de la persona (para ilustrar_naloxona.py)")
ap.add_argument("--presiona", type=float, default=0, help="metros que baja el émbolo: agrega la clave de forma 'presiona', con el pulgar siguiéndolo")
ap.add_argument("--embolo", type=float, default=0.075, help="de la punta de la boquilla a la base del émbolo, en metros (0.068 = presionado)")
args = ap.parse_args(argv)

# Medidas del dispositivo (m), las mismas de cuerpoNaloxona en scene.js: distancias desde la punta de la boquilla.
HOMBROS = 0.031      # donde apoyan el índice y el dedo del corazón
EN_FALANGE = 0.8     # a qué altura de la segunda falange apoyan los hombros (1 = la última articulación)
EMBOLO = args.embolo       # base del émbolo, donde empuja el pulgar
APOYO = 0.0142       # del centro del dispositivo al centro de cada dedo: la boquilla (1 cm) pasa entre los dos
GROSOR_DEDO = 0.0125 # del hueso a la piel, del lado de la palma

if not os.path.isfile(args.glb):
    raise SystemExit(f"No existe {args.glb} (--glb): hace falta una persona de generar_personajes_mpfb.py.")
with open(args.glb, "rb") as _f:
    if b"EXT_meshopt_compression" in _f.read(1 << 16):  # el JSON del GLB va al principio del archivo
        raise SystemExit(f"{args.glb} ya está comprimido con meshopt (npm run comprimir) y Blender no lo lee. "
                         "Usa la persona tal como sale de generar_personajes_mpfb.py, antes de comprimirla.")
bpy.ops.wm.read_homefile(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.glb))
sc = bpy.context.scene
arm = next(o for o in sc.objects if o.type == 'ARMATURE')
pb = arm.pose.bones
MW = arm.matrix_world


def upd():
    bpy.context.view_layer.update()


def cabeza(n):
    return MW @ pb[n].head


def cola(n):
    return MW @ pb[n].tail


upd()
piel = max((o for o in sc.objects if o.type == 'MESH' and 'index_03_r' in o.vertex_groups),
           key=lambda o: sum(1 for v in o.data.vertices for g in v.groups if o.vertex_groups[g.group].name == 'index_03_r' and g.weight > 0.3))
MP = piel.matrix_world.copy()
# Ejes de la mano derecha en reposo: K del meñique al índice, D de los nudillos hacia la punta de los dedos y
# Np = K x D hacia la palma (regla de la mano derecha para una mano derecha).
K = (cabeza('index_01_r') - cabeza('pinky_01_r')).normalized()
D = (cabeza('middle_03_r') - cabeza('middle_01_r')).normalized()
K = (K - D * K.dot(D)).normalized()
Np = K.cross(D).normalized()
print("EJES K", [round(v, 2) for v in K], "D", [round(v, 2) for v in D], "Np", [round(v, 2) for v in Np])

# Uña del pulgar (máscara verde del color de vértice, la misma de la cianosis): dice cuál es el dorso y, por el otro
# lado del dedo, dónde está la yema, que es la que empuja el émbolo. Se guardan en el sistema del último hueso.
col = piel.data.color_attributes[0]
gi = piel.vertex_groups['thumb_03_r'].index
del_pulgar = {v.index for v in piel.data.vertices if any(g.group == gi and g.weight > 0.6 for g in v.groups)}
verde = {}
for lp in piel.data.loops:
    if lp.vertex_index in del_pulgar:
        c = col.data[lp.index if col.domain == 'CORNER' else lp.vertex_index].color
        verde[lp.vertex_index] = max(verde.get(lp.vertex_index, 0.0), c[1])
una = [MP @ piel.data.vertices[i].co for i, g in verde.items() if g > 0.5]
una = sum(una, Vector()) / len(una)
h0 = cabeza('thumb_03_r')
todos = [MP @ piel.data.vertices[i].co for i in del_pulgar]
c0 = sum(todos, Vector()) / len(todos)
eje0 = (c0 - h0).normalized()
dorso = una - h0
dorso = (dorso - eje0 * dorso.dot(eje0)).normalized()
centro = h0 + eje0 * (una - h0).dot(eje0)
cerca = [p for p in todos if abs((p - centro).dot(eje0)) < 0.005]
yema0 = centro - dorso * max((centro - p).dot(dorso) for p in cerca)
# Las poses se prueban primero con números (cinemática directa sobre las posiciones en reposo) y al final se pasan a los
# huesos. Un gesto es una lista de giros (eje del mundo en reposo, ángulo) por articulación.
R3 = lambda eje, ang: Matrix.Rotation(ang, 3, eje)


def cadena(puntos, giros):
    """Posición de cada punto y giro acumulado del último hueso. puntos[i] es la cabeza del hueso i."""
    A, out = Matrix.Identity(3), [puntos[0].copy()]
    for i in range(1, len(puntos)):
        A = A @ giros[i - 1] if i - 1 < len(giros) else A
        out.append(out[-1] + A @ (puntos[i] - puntos[i - 1]))
    return out, A


# 1. Los dedos se doblan como al empuñar una jeringuilla: nudillo, articulación media y punta, dentro de lo que permite
# una mano. El anular y el meñique quedan sueltos, un poco más recogidos cada uno.
DEDOS = ('index', 'middle', 'ring', 'pinky')
hueso = {d: [cabeza(f'{d}_0{i}_r') for i in (1, 2, 3)] for d in DEDOS}
eje_dedo = {d: (hueso[d][2] - hueso[d][0]).normalized().cross(Np).normalized() for d in DEDOS}
# Dedo con los ejes en reposo: los tres giros son alrededor del mismo eje, así que se pueden componer.
lado = {'index': 1, 'middle': -1, 'ring': 0, 'pinky': 0}
L1 = (hueso['index'][1] - hueso['index'][0]).length
sep0 = (hueso['index'][1] - hueso['middle'][1]).length
abre = math.asin(max(-0.3, min(0.4, (2 * APOYO - sep0) / (2 * L1))))


def giros_dedo(d, angs):
    g = [R3(eje_dedo[d], math.radians(q)) for q in angs]
    g[0] = R3(Np, -lado[d] * abre) @ g[0]
    return g


def dispositivo(mcp, pip):
    """Sistema del dispositivo para esos ángulos del índice: los hombros del cuerpo apoyan en la cara de la palma de la
    segunda falange del índice y del dedo del corazón, con la boquilla entre los dos y cruzado respecto a los dedos."""
    pts = {}
    for d, mas in (('index', 0), ('middle', 2)):
        q, _ = cadena(hueso[d], giros_dedo(d, (mcp + mas, pip + mas)))
        pts[d] = (q[1].lerp(q[2], EN_FALANGE), (q[2] - q[1]).normalized())
    Pf = (pts['index'][0] + pts['middle'][0]) / 2
    a = (pts['index'][1] + pts['middle'][1]).normalized()
    x = pts['index'][0] - pts['middle'][0]
    x = (x - a * x.dot(a)).normalized()
    z = x.cross(a).normalized()
    if z.dot(D) < 0:
        z = -z
    return Pf, x, z.cross(x).normalized(), z


# 2. Pulgar: la base gira en todas direcciones; las otras dos articulaciones solo se doblan (positivo, hacia la yema).
T = [cabeza('thumb_01_r'), cabeza('thumb_02_r'), h0]
T1 = (T[1] - T[0]).normalized()
bisagra = -eje0.cross(dorso).normalized()
LIM = ((-1.35, 1.35), (-1.1, 1.1), (-1.3, 1.3), (-0.1, 0.8), (-0.25, 0.9))


def giros_pulgar(p):
    return [R3(Np, p[0]) @ R3(K, p[1]) @ R3(T1, p[2]), R3(bisagra, p[3]), R3(bisagra, p[4])]


def error(p, disp):
    Pf, x, y, z = disp
    q, A = cadena(T + [yema0], giros_pulgar(p))
    yema, empuja = q[3], -(A @ dorso)
    punta = Pf + z * (HOMBROS - GROSOR_DEDO)
    fuera = sum(max(0.0, lo - v, v - hi) for v, (lo, hi) in zip(p, LIM))
    # Que el pulgar no atraviese el cuerpo del dispositivo.
    choca = 0.0
    for u, v in ((q[1], q[2]), (q[2], q[3])):
        for k in (0.2, 0.5, 0.8):
            c = u.lerp(v, k) - punta
            choca = max(choca, min(0.030 - abs(c.dot(x)), 0.0155 - abs(c.dot(y)), c.dot(z) + EMBOLO - 0.002, -0.026 - c.dot(z)))
    return 3 * (yema - (punta - z * EMBOLO)).length + 0.04 * (1 - empuja.dot(z)) + 0.001 * sum(v * v for v in p) + 0.05 * fuera + 2 * max(0.0, choca)


def bajar(inicio, disp):
    """Busca desde una pose, probando giros cada vez más pequeños, la que menos error da."""
    q, e, paso = list(inicio), error(inicio, disp), 0.3
    while paso > 0.01:
        cambio = False
        for i in range(5):
            for s in (1, -1):
                t = list(q); t[i] += s * paso
                et = error(t, disp)
                if et < e - 1e-6:
                    q, e, cambio = t, et, True
        if not cambio:
            paso *= 0.5
    return e, q


INICIOS = ((0, 0, 0, 0.3, 0.3), (0.5, 0.5, 0.4, 0.3, 0.3), (-0.5, 0.5, 0.4, 0.3, 0.3), (0.5, -0.5, -0.4, 0.3, 0.3), (-0.5, -0.5, -0.4, 0.3, 0.3),
           (0, 0, 0.8, 0.2, 0.2), (0, 0, -0.8, 0.2, 0.2), (1.1, -0.2, -1.1, 0, 0), (1.1, 0.3, -0.9, 0.2, 0.1))


def buscar(disp):
    return min((bajar(i, disp) for i in INICIOS), key=lambda r: r[0])


# 3. Se prueban los ángulos cómodos del índice y se queda el que deja al pulgar mejor puesto.
pruebas = [(buscar(dispositivo(m, i)), m, i) for m in (-5, 8, 20, 32, 44) for i in (15, 28, 40, 52)]
(e, p), mcp, pip = min(pruebas, key=lambda t: t[0][0] + 0.00005 * abs(t[1] - 25) + 0.00005 * abs(t[2] - 35))
Pf, x, y, z = dispositivo(mcp, pip)
punta = Pf + z * (HOMBROS - GROSOR_DEDO)
q, A = cadena(T + [yema0], giros_pulgar(p))
print("INDICE", mcp, pip, "PULGAR grados", [round(math.degrees(g)) for g in p], "yema a", round((q[3] - (punta - z * EMBOLO)).length * 1000, 1),
      "mm del émbolo; empuja", round(-(A @ dorso).dot(z), 2), "error", round(e, 4))


# 4. De los números a los huesos.
def aplicar(nombres, giros):
    reposo = {n: (MW @ pb[n].matrix).copy() for n in nombres}
    pts, A, donde = [r.translation.copy() for r in reposo.values()], Matrix.Identity(3), None
    for i, n in enumerate(nombres):
        donde = pts[0].copy() if i == 0 else donde + A @ (pts[i] - pts[i - 1])
        A = A @ giros[i]
        M = Matrix.Translation(donde) @ (A @ reposo[n].to_3x3()).to_4x4()
        pb[n].matrix = MW.inverted() @ M
        upd()


FLEX = {'index': (mcp, pip, 14), 'middle': (mcp + 2, pip + 2, 14), 'ring': (mcp + 14, pip + 14, 24), 'pinky': (mcp + 18, pip + 18, 26)}
for d in DEDOS:
    aplicar([f'{d}_0{i}_r' for i in (1, 2, 3)], giros_dedo(d, FLEX[d]))
PULGAR = [f'thumb_0{i}_r' for i in (1, 2, 3)]
base_pulgar = [pb[n].matrix_basis.copy() for n in PULGAR]
aplicar(PULGAR, giros_pulgar(p))

# 5. Malla de la piel con la pose aplicada, recortada a la mano y el antebrazo.
dg = bpy.context.evaluated_depsgraph_get()
ev = piel.evaluated_get(dg)
me = bpy.data.meshes.new_from_object(ev)
presionada = None
if args.presiona:
    # El mismo agarre con el émbolo más abajo: solo se mueve el pulgar.
    EMBOLO -= args.presiona
    e2, p2 = bajar(p, (Pf, x, y, z))
    print("PRESIONA grados", [round(math.degrees(g)) for g in p2], "error", round(e2, 4))
    for n, m in zip(PULGAR, base_pulgar):
        pb[n].matrix_basis = m
    upd(); aplicar(PULGAR, giros_pulgar(p2))
    presionada = [v.co.copy() for v in bpy.data.meshes.new_from_object(piel.evaluated_get(bpy.context.evaluated_depsgraph_get())).vertices]
MANO = ('hand_r', 'index_', 'middle_', 'ring_', 'pinky_', 'thumb_')
nombres = {g.index: g.name for g in piel.vertex_groups}
peso_mano, peso_brazo = [], []
for v in piel.data.vertices:
    pm = sum(g.weight for g in v.groups if nombres[g.group].endswith('_r') and nombres[g.group].startswith(MANO))
    pa = sum(g.weight for g in v.groups if nombres[g.group] == 'elR')
    peso_mano.append(pm); peso_brazo.append(pa)

bm = bmesh.new(); bm.from_mesh(me)
bm.verts.ensure_lookup_table()
capa = bm.verts.layers.float.new("antebrazo")  # peso del hueso del antebrazo, para separar guante y manga
capa_p = bm.verts.layers.float_vector.new("presionada")
bm.verts.ensure_lookup_table()
for v in bm.verts:
    v[capa] = peso_brazo[v.index]
    v[capa_p] = presionada[v.index] if presionada else v.co
quitar = [v for v in bm.verts if peso_mano[v.index] + peso_brazo[v.index] < 0.5]
bmesh.ops.delete(bm, geom=quitar, context='VERTS')
# Un GLB repite los vértices en las costuras de la textura. Sin unirlos, cada lado tenía sus propias normales y se veía una arista.
bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
# Tapa del corte del codo, para que no se vea hueco (solo ese borde: los demás bordes abiertos son de la malla).
bordes = [e for e in bm.edges if e.is_boundary and all(v[capa] > 0.5 for v in e.verts)]
if bordes:
    bmesh.ops.holes_fill(bm, edges=bordes, sides=0)
# A coordenadas del dispositivo (three.js) y de ahí a Blender para exportar: three (x, y, z) = Blender (x, z, -y).
def a_final(p):
    d = p - punta
    tx, ty, tz = d.dot(x), d.dot(y), d.dot(z)
    return Vector((tx, -tz, ty))


for v in bm.verts:
    v.co = a_final(MP @ v.co); v[capa_p] = a_final(MP @ Vector(v[capa_p]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
# Guante y manga: se corta la malla con un plano 4.5 cm más arriba de la muñeca, para que el borde de la manga
# salga recto, y las caras de ese lado llevan el material de la manga.
muneca, codo = a_final(cabeza('hand_r')), a_final(cabeza('elR'))
brazo = (codo - muneca).normalized()
corte = muneca + brazo * 0.045
if args.piel:  # sin manga: la pone ilustrar_naloxona.py, y tapa el corte
    corte = muneca + brazo * 0.055
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=corte, plane_no=brazo, clear_outer=args.piel)
es_manga = [(f.calc_center_median() - corte).dot(brazo) > 0 for f in bm.faces]
bm.to_mesh(me); bm.free()
# Las normales que venían del GLB ya no sirven con la pose nueva: se recalculan.
if "custom_normal" in me.attributes:
    me.attributes.remove(me.attributes["custom_normal"])

for o in list(sc.objects):
    bpy.data.objects.remove(o, do_unlink=True)
mano = bpy.data.objects.new("Mano_naloxona", me); sc.collection.objects.link(mano)
if presionada:
    mano.shape_key_add(name="Basis")
    clave = mano.shape_key_add(name="presiona", from_mix=False)
    for i, a in enumerate(me.attributes["presionada"].data):
        clave.data[i].co = a.vector


def material(nombre, color, rough):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*color, 1)  # color en las vistas de revisión
    return m


guante = material("Guante", (0.16, 0.42, 0.72), 0.5)   # nitrilo azul
manga = material("Manga", (0.035, 0.05, 0.14), 0.85)    # azul marino
if not args.piel:
    me.materials.clear(); me.materials.append(guante); me.materials.append(manga)
for pol, manga_aqui in zip(me.polygons, es_manga):
    if not args.piel:
        pol.material_index = 1 if manga_aqui else 0
    pol.use_smooth = True
# Cuánto entra la mano en el dispositivo (cajas del cuerpo y del émbolo), en milímetros: 0 es lo que se busca.
dentro, sitio = 0.0, None
for v in me.vertices:
    vx, vy, vz = v.co.x, v.co.z, -v.co.y
    if -0.065 < vz < -HOMBROS:
        hondo = min(0.022 - abs(vx), 0.0075 - abs(vy), vz + 0.065, -HOMBROS - vz)
        if hondo > dentro:
            dentro, sitio = hondo, [round(q, 3) for q in (vx, vy, vz)]
print("ENTRA en el cuerpo", round(dentro * 1000, 1), "mm en", sitio)
zs = [p.center.z for p in me.polygons]
print("MALLA", len(me.vertices), "vertices", len(me.polygons), "caras", "largo", round(max(zs) - min(zs), 3), "manga", sum(es_manga))

if args.prev:
    os.makedirs(args.prev, exist_ok=True)
    # Dispositivo de referencia (solo para las vistas de revisión; no se exporta).
    def caja(n, w, h, d, pos, col):
        bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.active_object; o.name = n
        o.scale = (w, d, h); o.location = (pos[0], -pos[2], pos[1])
        o.data.materials.append(material(n, col, 0.4)); return o
    ref = [caja("ref_boquilla", 0.0104, 0.0104, 0.036, (0, 0, -0.018), (0.95, 0.95, 0.94)),
           caja("ref_cuerpo", 0.044, 0.015, 0.037, (0, 0, -0.0465), (0.95, 0.95, 0.94)),
           caja("ref_embolo", 0.0116, 0.0116, 0.026, (0, 0, -0.062), (0.76, 0.09, 0.36))]
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.render.resolution_x, sc.render.resolution_y = 560, 460
    sc.render.image_settings.file_format = 'PNG'
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 70
    centro = Vector((0, 0.04, 0.03))
    for nombre, desde in (("lado_x", (0.36, 0.04, 0.03)), ("lado_menos_x", (-0.36, 0.04, 0.03)), ("punta", (0.06, -0.36, 0.06)), ("atras", (0.06, 0.4, 0.08))):
        cam.location = Vector(desde)
        cam.rotation_euler = (centro - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(os.path.abspath(args.prev), f"mano_{nombre}.png")
        bpy.ops.render.render(write_still=True)
    for o in ref:
        bpy.data.objects.remove(o, do_unlink=True)

bpy.ops.object.select_all(action='DESELECT')
mano.select_set(True); bpy.context.view_layer.objects.active = mano
ruta = os.path.abspath(args.out)
bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_selection=True, export_apply=not presionada,
                          export_animations=False, export_skins=False, export_morph=bool(presionada), export_morph_normal=False, export_cameras=False, export_lights=False)
print("GLB exportado:", ruta, round(os.path.getsize(ruta) / 1024), "KB")
