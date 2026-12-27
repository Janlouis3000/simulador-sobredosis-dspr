"""
Genera las manos del rescatista para la RCP: las dos manos de una persona MPFB (malla y huesos CC0), con guante de
nitrilo y la manga del antebrazo, en la posición de las compresiones: el talón de la mano de abajo en el esternón,
la otra encima con los dedos entrelazados, los dedos de abajo levantados del pecho y las muñecas en extensión, con
los antebrazos hacia arriba y hacia el rescatista.

Se posan los dedos y la muñeca de cada mano, se recortan la mano y el antebrazo, y cada una se lleva a su lugar con
un movimiento rígido. Se exporta como malla estática a modelos/mano_rcp.glb; scene.js la pone sobre el pecho en vez
de las manos de esferas y cápsulas (rescuerHands), que quedan de respaldo.

Uso (con una persona SIN comprimir, tal como sale de generar_personajes_mpfb.py, antes de `npm run comprimir`):
    blender --background --python blender/generar_mano_rcp.py -- --glb persona_c1.glb --out modelos/mano_rcp.glb
    ... --prev carpeta    guarda vistas de revisión en PNG, con un plano donde va el pecho

Sistema de la malla exportada (el de rescuerHands en scene.js, en coordenadas de three.js): el origen es el talón
de la mano de abajo, en el plano del pecho (z = 0); x a lo ancho del cuerpo de la persona, con los dedos hacia -x y
el rescatista arrodillado del lado +x; y hacia la cabeza; z hacia afuera del pecho.
"""
import bpy, bmesh, sys, os, math, argparse
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--glb", required=True)
ap.add_argument("--out", default="modelos/mano_rcp.glb")
ap.add_argument("--prev", default="")
args = ap.parse_args(argv)

if not os.path.isfile(args.glb):
    raise SystemExit(f"No existe {args.glb} (--glb): hace falta una persona de generar_personajes_mpfb.py.")
with open(args.glb, "rb") as _f:
    if b"EXT_meshopt_compression" in _f.read(1 << 16):  # el JSON del GLB va al principio del archivo
        raise SystemExit(f"{args.glb} ya está comprimido con meshopt (npm run comprimir) y Blender no lo lee. "
                         "Usa la persona tal como sale de generar_personajes_mpfb.py, antes de comprimirla.")

# Posición de cada mano, en coordenadas de three.js (las de la malla exportada).
#  dedos: hacia dónde apuntan los dedos. antebrazo: de la muñeca hacia el codo. Los brazos van rectos y los hombros quedan
#  sobre las manos (rcp.paso.manos en es-PR.json): el brazo se inclina solo unos 12° hacia el rescatista y se abre otro
#  tanto hacia su hombro (el izquierdo hacia -y, el derecho hacia +y, porque el rescatista mira hacia -x). Con 25°, como
#  estaba, los hombros quedaban unos 27 cm detrás de las manos. La extensión de la muñeca que resulta es de unos 80°.
#  flex: flexión de los dedos (rad) en la base (desde el plano de la palma), la falange media y la punta. Los de
#  abajo se levantan del pecho; los de arriba se doblan entre los de abajo, sin llegar al pecho.
#  pulgar: lo mismo para sus tres huesos (negativo lo aleja de la palma: el de abajo se levanta del pecho).
#  ABRE: separación de cada dedo, para que los de arriba quepan entre los de abajo.
GIRO_ARRIBA = math.radians(10)  # la mano de arriba, algo girada sobre la de abajo
MANOS = {
    'l': dict(papel="abajo", dedos=Vector((-1, 0, 0)), antebrazo=Vector((0.22, -0.2, 0.955)),
              flex=(-0.14, 0.06, 0.04), pulgar=(-0.55, -0.15, 0.0)),
    'r': dict(papel="arriba", dedos=Vector((-math.cos(GIRO_ARRIBA), math.sin(GIRO_ARRIBA), 0)), antebrazo=Vector((0.2, 0.22, 0.955)),
              flex=(0.65, 0.5, 0.25), pulgar=(-0.15, 0.15, 0.1)),
}
ABRE = {'index': 0.1, 'middle': 0.02, 'ring': -0.06, 'pinky': -0.13}
PALMA = Vector((0, 0, -1))  # las dos palmas miran al pecho
GUANTE, MANGA = (0.16, 0.42, 0.72), (0.035, 0.05, 0.14)  # nitrilo azul y azul marino, como generar_mano.py
# La manga va de 3 a 48 cm sobre la muñeca, hasta la mitad del brazo: en la vista de las compresiones sale del cuadro. Con 22 cm
# los brazos terminaban en el aire y no se veía lo principal: que van rectos.
PUNO, LARGO_MANGA = 0.03, 0.48
RADIO_MANGA = (0.04, 0.055)  # radio medio de la manga ceñida, en la muñeca y en el brazo (m)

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


def girar(n, eje, ang):
    """Gira el hueso (y sus hijos) alrededor de un eje del mundo que pasa por su cabeza."""
    b = pb[n]
    h = MW @ b.head
    M = Matrix.Translation(h) @ Matrix.Rotation(ang, 4, eje) @ Matrix.Translation(-h) @ (MW @ b.matrix)
    b.matrix = MW.inverted() @ M
    upd()


upd()
for s in MANOS:
    for n in (f'hand_{s}', f'el{s.upper()}', f'index_01_{s}', f'thumb_01_{s}'):
        if n not in pb:
            raise SystemExit(f"La persona no tiene el hueso {n}: hace falta el rig 'Game engine' de generar_personajes_mpfb.py.")
piel = max((o for o in sc.objects if o.type == 'MESH' and 'index_03_r' in o.vertex_groups),
           key=lambda o: sum(1 for v in o.data.vertices for g in v.groups if o.vertex_groups[g.group].name == 'index_03_r' and g.weight > 0.3))
MP = piel.matrix_world.copy()


def ejes_mano(s):
    """Ejes de la mano en reposo: D de la muñeca hacia los nudillos (el plano de la palma, que es el que se apoya;
    los dedos de MakeHuman ya vienen algo doblados), K del meñique al índice y Np hacia afuera de la palma. La
    izquierda es el espejo de la derecha, así que Np = K x D en la derecha y D x K en la izquierda."""
    K = (cabeza(f'index_01_{s}') - cabeza(f'pinky_01_{s}')).normalized()
    D = (cabeza(f'middle_01_{s}') - cabeza(f'hand_{s}')).normalized()
    K = (K - D * K.dot(D)).normalized()
    Np = (K.cross(D) if s == 'r' else D.cross(K)).normalized()
    return D, K, Np


# 1. Pose de cada mano: el codo, estirado (MakeHuman lo deja doblado); dedos y pulgar en la mano en reposo; después la muñeca,
# que gira la mano con los dedos.
marco = {}
for s, c in MANOS.items():
    S = s.upper()
    va, brazo = (cabeza(f'hand_{s}') - cabeza(f'el{S}')).normalized(), (cabeza(f'el{S}') - cabeza(f'sh{S}')).normalized()
    print(f"CODO {s}: estaba doblado {math.degrees(va.angle(brazo)):.1f}°")
    girar(f'el{S}', va.cross(brazo).normalized(), va.angle(brazo))
    D, K, Np = ejes_mano(s)
    pulgar_palma = (cabeza(f'thumb_02_{s}') - cabeza(f'hand_{s}')).dot(Np)
    flexion = D.cross(Np)   # girar +ang alrededor de este eje dobla el dedo hacia la palma
    separa = D.cross(K)     # girar +ang alrededor de este eje lleva el dedo hacia el lado del índice
    for dedo, ab in ABRE.items():
        girar(f'{dedo}_01_{s}', separa, ab)
    for dedo in ABRE:
        # La flexión de la base se mide desde el plano de la palma: se resta la que el dedo ya trae en reposo.
        v = cabeza(f'{dedo}_02_{s}') - cabeza(f'{dedo}_01_{s}')
        reposo = math.atan2(v.dot(Np), v.dot(D))
        for i, a in enumerate(c["flex"]):
            girar(f'{dedo}_0{i + 1}_{s}', flexion, a - reposo if i == 0 else a)
        if dedo == 'middle':
            print(f"DEDOS {s}: el del corazón viene doblado {math.degrees(reposo):.1f}° desde la palma")
    for i, a in enumerate(c["pulgar"]):
        t = (cabeza(f'thumb_03_{s}') - cabeza(f'thumb_02_{s}')).normalized()
        girar(f'thumb_0{i + 1}_{s}', t.cross(Np).normalized(), a)
    # Muñeca: la dirección del antebrazo que se quiere, escrita en los ejes de la mano, se lleva sobre el antebrazo
    # real girando la mano (el antebrazo no se mueve). Así la mano queda con la extensión y la desviación justas.
    Dt, Nt = c["dedos"].normalized(), PALMA
    Bt = Dt.cross(Nt)
    Ft = c["antebrazo"].normalized()
    B = D.cross(Np)
    Fw = (D * Ft.dot(Dt) + Np * Ft.dot(Nt) + B * Ft.dot(Bt)).normalized()
    A = (cabeza(f'el{s.upper()}') - cabeza(f'hand_{s}')).normalized()
    eje = Fw.cross(A)
    ang = Fw.angle(A)
    Q = Matrix.Identity(3)
    if eje.length > 1e-6:
        Q = Matrix.Rotation(ang, 3, eje.normalized())
        girar(f'hand_{s}', eje.normalized(), ang)
    marco[s] = dict(D=Q @ D, Np=Q @ Np, Dt=Dt, Nt=Nt)
    ext = math.degrees((-D).angle(Fw))
    print(f"MANO {s} ({c['papel']}): pulgar del lado de la palma {pulgar_palma:.3f}, giro de la muñeca {math.degrees(ang):.1f}°, "
          f"ángulo muñeca-antebrazo desde recto {ext:.1f}°")

# 2. Malla de la piel con la pose aplicada.
dg = bpy.context.evaluated_depsgraph_get()
me_pose = bpy.data.meshes.new_from_object(piel.evaluated_get(dg))
nombres = {g.index: g.name for g in piel.vertex_groups}
DEDOS = ('index_', 'middle_', 'ring_', 'pinky_', 'thumb_')


def pesos(s):
    mano, brazo, palma = [], [], []
    for v in piel.data.vertices:
        gs = [(nombres[g.group], g.weight) for g in v.groups]
        palma.append(sum(w for n, w in gs if n == f'hand_{s}'))
        mano.append(palma[-1] + sum(w for n, w in gs if n.endswith(f'_{s}') and n.startswith(DEDOS)))
        brazo.append(sum(w for n, w in gs if n == f'el{s.upper()}'))
    return mano, brazo, palma


def a_blender(p3):
    """three (x, y, z) -> Blender (x, -z, y)."""
    return Vector((p3.x, -p3.z, p3.y))


def colocar(s, T):
    """Devuelve una función que lleva un punto del mundo (pose) a three.js, con la mano en su lugar y su talón en T."""
    m = marco[s]
    D, Np = m["D"], m["Np"]; B = D.cross(Np)
    Dt, Nt = m["Dt"], m["Nt"]; Bt = Dt.cross(Nt)
    talon = m["talon"]

    def f(p):
        d = p - talon
        return Dt * d.dot(D) + Nt * d.dot(Np) + Bt * d.dot(B) + T
    return f


verts_pose = [MP @ v.co for v in me_pose.vertices]
info = {}
for s in MANOS:
    mano, brazo, palma = pesos(s)
    m = marco[s]
    muneca = cabeza(f'hand_{s}')
    D, Np = m["D"], m["Np"]; B = D.cross(Np)
    # Talón de la mano: lo más hacia la palma entre 1 y 4 cm de la muñeca, cerca de la línea del centro.
    cand = [p for p, w in zip(verts_pose, palma) if w > 0.5 and 0.01 < (p - muneca).dot(D) < 0.04 and abs((p - muneca).dot(B)) < 0.02]
    cand.sort(key=lambda p: (p - muneca).dot(Np), reverse=True)
    m["talon"] = sum(cand[:6], Vector()) / len(cand[:6])
    info[s] = (mano, brazo, palma)

# Mano de abajo: el punto más hondo de la palma (sin los dedos, que van levantados) toca el plano del pecho.
f0 = colocar('l', Vector())
z_palma = [f0(p).z for p, w in zip(verts_pose, info['l'][2]) if w > 0.6]
T_abajo = Vector((0, 0, -min(z_palma)))
f_abajo = colocar('l', T_abajo)
# Mano de arriba: el talón sobre el dorso de la mano de abajo (ADELANTE hacia los dedos) y la palma apoyada en ese
# dorso, sin atravesarlo. Solo cuenta el dorso de la palma de abajo: sus dedos levantados y su muñeca quedan entre
# los dedos y debajo de la muñeca de arriba, como en una RCP de verdad.
ADELANTE = 0.01
def dorso(s, p):
    """Distancia desde la muñeca hacia los dedos: la palma, sin la muñeca, va de 2.5 a 9 cm."""
    return 0.025 < (p - cabeza(f'hand_{s}')).dot(marco[s]["D"]) < 0.09


abajo = [f_abajo(p) for p, pw in zip(verts_pose, info['l'][2]) if pw >= 0.5 and dorso('l', p)]
f1 = colocar('r', Vector((-ADELANTE, 0, 0)))
alto = -1.0
for p, w in zip(verts_pose, info['r'][2]):
    if w <= 0.6 or not dorso('r', p):
        continue
    q = f1(p)
    debajo = [a.z for a in abajo if (a.x - q.x) ** 2 + (a.y - q.y) ** 2 < 0.008 ** 2]
    if debajo and max(debajo) - q.z > alto:
        alto = max(debajo) - q.z
        donde = (q, max(debajo))
T_arriba = Vector((-ADELANTE, 0, alto + 0.0015))
f_arriba = colocar('r', T_arriba)
for s_, f_ in (('l', f_abajo), ('r', f_arriba)):
    m_, b_, p_ = info[s_]
    pts = [(f_(p), max(((nombres[g.group], g.weight) for g in v.groups), key=lambda x: x[1])[0]) for p, v, mw, bw in zip(verts_pose, piel.data.vertices, m_, b_) if mw + bw >= 0.5]
    lo = min(pts, key=lambda x: x[0].z)
    print("MAS BAJO", s_, [round(c * 100, 1) for c in lo[0]], lo[1])
print("CHOQUE en", [round(c * 100, 1) for c in donde[0]], "dorso de abajo a", round(donde[1] * 100, 1))
print("TALON arriba a", round(T_arriba.z * 100, 1), "cm del pecho")

# 3. Cada mano: el guante es la piel de la mano y la muñeca; la manga es la de la camisa de la persona (su malla,
# con sus pliegues), del puño al codo. La piel del antebrazo no sirve: MPFB la borra debajo de la manga.
ropas = [o for o in sc.objects if o.type == 'MESH' and o is not piel and any(m and m.name.startswith("Ropa") for m in o.data.materials)]


def malla_de(me, quedan, f, nombre):
    """Copia de una malla (pose) con solo los vértices de `quedan`, llevada a su lugar en three.js -> Blender."""
    bm = bmesh.new(); bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not quedan[v.index]], context='VERTS')
    for v in bm.verts:
        v.co = a_blender(f(MP @ v.co))
    return bm


objetos = []
for s, f in (('l', f_abajo), ('r', f_arriba)):
    mano, brazo, palma = info[s]
    muneca = a_blender(f(cabeza(f'hand_{s}')))
    codo = a_blender(f(cabeza(f'el{s.upper()}')))
    dir_brazo = (codo - muneca).normalized()
    # Manga: la parte de la camisa que sigue al antebrazo y al brazo, entre el puño (PUNO sobre la muñeca) y LARGO_MANGA,
    # con cortes rectos. La camisa de MPFB es holgada y, con la muñeca doblada, se tragaba las manos: se ciñe al brazo
    # (radio medio RADIO_MANGA) sin perder sus pliegues, y arriba se tapa.
    bm_m = bmesh.new()
    for o in ropas:
        nom = {g.index: g.name for g in o.vertex_groups}
        w = [sum(g.weight for g in v.groups if nom[g.group] in (f'el{s.upper()}', f'sh{s.upper()}')) for v in o.data.vertices]
        if sum(1 for x in w if x >= 0.5) < 30:
            continue
        me_o = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        MO = o.matrix_world.copy()
        bm = bmesh.new(); bm.from_mesh(me_o)
        bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if w[v.index] < 0.3], context='VERTS')
        for v in bm.verts:
            v.co = a_blender(f(MO @ v.co))
        for plano, normal in ((muneca + dir_brazo * PUNO, -dir_brazo), (muneca + dir_brazo * LARGO_MANGA, dir_brazo)):
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5,
                                   plane_co=plano, plane_no=normal, clear_outer=True)
        me_tmp = bpy.data.meshes.new("tmp"); bm.to_mesh(me_tmp); bm.free()
        bm_m.from_mesh(me_tmp)
        bpy.data.meshes.remove(me_tmp)
    if not bm_m.verts:
        raise SystemExit("La persona no tiene camisa de manga larga: hace falta para la manga del rescatista.")
    # Cuánto se ciñe en cada tramo de 5 cm: el radio que se quiere entre el que trae. Entre tramos cambia poco a poco.
    TRAMO = 0.05
    tramos = [[] for _ in range(int(LARGO_MANGA / TRAMO) + 1)]
    for v in bm_m.verts:
        d = v.co - muneca
        t = d.dot(dir_brazo)
        tramos[min(len(tramos) - 1, max(0, int(t / TRAMO)))].append((d - dir_brazo * t).length)
    radios = [sum(r) / len(r) if r else None for r in tramos]
    quiere = [RADIO_MANGA[0] + (RADIO_MANGA[1] - RADIO_MANGA[0]) * (i + 0.5) / len(tramos) for i in range(len(tramos))]
    cine = [min(1.0, q / r) if r else 1.0 for q, r in zip(quiere, radios)]
    for v in bm_m.verts:
        d = v.co - muneca
        t = d.dot(dir_brazo)
        x = min(len(cine) - 1.001, max(0.0, t / TRAMO - 0.5))
        k = cine[int(x)] + (cine[int(x) + 1] - cine[int(x)]) * (x - int(x))
        v.co = muneca + dir_brazo * t + (d - dir_brazo * t) * k
    arriba = [e for e in bm_m.edges if e.is_boundary and all((v.co - muneca).dot(dir_brazo) > LARGO_MANGA - 0.01 for v in e.verts)]
    if arriba:
        centro = bm_m.verts.new(muneca + dir_brazo * (LARGO_MANGA + 0.004))
        for e in arriba:
            try:
                bm_m.faces.new((e.verts[0], e.verts[1], centro))
            except ValueError:
                pass
        bmesh.ops.recalc_face_normals(bm_m, faces=bm_m.faces[:])
    for fc in bm_m.faces:
        fc.material_index = 1
    print(f"MANGA {s}: radio en cm, de la muñeca al brazo", [round(r * 100, 1) if r else None for r in radios], "->", [round(r * k * 100, 1) if r else None for r, k in zip(radios, cine)])
    # Guante: mano y muñeca, recortado 2 cm dentro del puño para que no salga piel suelta por la manga.
    bm_g = malla_de(me_pose, [mano[i] + brazo[i] >= 0.5 for i in range(len(mano))], f, "guante")
    # Un GLB repite los vértices en las costuras de la textura. Sin unirlos, cada lado tenía sus propias normales y en la muñeca y en
    # la palma se veía una arista quebrada, como una cuña gris.
    bmesh.ops.remove_doubles(bm_g, verts=bm_g.verts[:], dist=1e-5)
    corte = muneca + dir_brazo * (PUNO + 0.02)
    bmesh.ops.bisect_plane(bm_g, geom=bm_g.verts[:] + bm_g.edges[:] + bm_g.faces[:], dist=1e-5,
                           plane_co=corte, plane_no=dir_brazo, clear_outer=True)
    for fc in bm_g.faces:
        fc.material_index = 0
    me = bpy.data.meshes.new(f"Mano_rcp_{MANOS[s]['papel']}")
    bm_g.to_mesh(me); bm_g.free()
    bm = bmesh.new(); bm.from_mesh(me)
    me_m = bpy.data.meshes.new("tmp_manga"); bm_m.to_mesh(me_m); bm_m.free()
    bm.from_mesh(me_m); bpy.data.meshes.remove(me_m)
    bmesh.ops.recalc_face_normals(bm, faces=[fc for fc in bm.faces if fc.material_index == 0])
    bm.to_mesh(me); bm.free()
    for a in [a.name for a in me.attributes if a.name == "custom_normal"]:
        me.attributes.remove(me.attributes[a])
    for pol in me.polygons:
        pol.use_smooth = True
    ob = bpy.data.objects.new(f"Mano_rcp_{MANOS[s]['papel']}", me)
    ob["indices"] = [p.material_index for p in me.polygons]  # se reponen al poner los materiales
    objetos.append(ob)
    print(f"MALLA {s}: {len(me.vertices)} vértices, {len(me.polygons)} caras, "
          f"{sum(1 for p in me.polygons if p.material_index == 1)} de manga, "
          f"codo a {round((codo - muneca).length * 100)} cm")

for o in list(sc.objects):
    bpy.data.objects.remove(o, do_unlink=True)


def material(nombre, color, rough):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*color, 1)
    return m


guante, manga = material("Guante", GUANTE, 0.5), material("Manga", MANGA, 0.85)
for ob in objetos:
    sc.collection.objects.link(ob)
    ob.data.materials.clear(); ob.data.materials.append(guante); ob.data.materials.append(manga)
    ob.data.polygons.foreach_set("material_index", list(ob["indices"]))
    ob.data.update()
bpy.ops.object.select_all(action='DESELECT')
for ob in objetos:
    ob.select_set(True)
bpy.context.view_layer.objects.active = objetos[0]
bpy.ops.object.join()
manos = bpy.context.active_object
manos.name = "Manos_rcp"
print("MATERIALES", [m.name for m in manos.data.materials], "caras de manga", sum(1 for p in manos.data.polygons if p.material_index == 1))
zs = [manos.data.vertices[i].co.y for p in manos.data.polygons if p.material_index == 0 for i in p.vertices]  # Blender -y = three z
print("MANOS", len(manos.data.vertices), "vértices", len(manos.data.polygons), "caras; el guante llega a",
      round(-max(zs) * 1000, 1), "mm del pecho por abajo")

if args.prev:
    os.makedirs(args.prev, exist_ok=True)
    # Plano del pecho (solo para las vistas de revisión; no se exporta).
    bpy.ops.mesh.primitive_cube_add(size=1)
    pecho = bpy.context.active_object
    pecho.scale = (0.4, 0.01, 0.4); pecho.location = (0, 0.005, 0)
    pecho.data.materials.append(material("ref_pecho", (0.75, 0.72, 0.68), 0.6))
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.render.resolution_x, sc.render.resolution_y = 560, 460
    sc.render.image_settings.file_format = 'PNG'
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 50
    centro = a_blender(Vector((0.0, 0.0, 0.06)))
    for nombre, desde in (("escena", (0.55, -0.45, 0.5)), ("rescatista", (0.6, 0.0, 0.3)), ("lado_cabeza", (0.05, 0.6, 0.15)), ("enfrente", (-0.6, 0.05, 0.25)),
                          ("arriba", (0.02, 0.0, 0.7)), ("pies", (0.15, -0.6, 0.12))):
        cam.location = a_blender(Vector(desde))
        fw = (centro - cam.location).normalized(); arriba = a_blender(Vector((0, 0, 1)))
        if abs(fw.dot(arriba)) > 0.95:
            arriba = a_blender(Vector((0, 1, 0)))
        der = fw.cross(arriba).normalized(); up = der.cross(fw)
        cam.matrix_world = Matrix.Translation(cam.location) @ Matrix((der, up, -fw)).transposed().to_4x4()
        sc.render.filepath = os.path.join(os.path.abspath(args.prev), f"rcp_{nombre}.png")
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(pecho, do_unlink=True)

bpy.ops.object.select_all(action='DESELECT')
manos.select_set(True); bpy.context.view_layer.objects.active = manos
ruta = os.path.abspath(args.out)
bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_selection=True, export_apply=True,
                          export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False)
print("GLB exportado:", ruta, round(os.path.getsize(ruta) / 1024), "KB")
