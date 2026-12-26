"""
Genera la mano de quien ayuda para las acciones en las que toca a la persona: verificar el pulso, abrir las vías
aéreas, sostener la mascarilla de las respiraciones de rescate y ponerla de lado. Es una mano derecha con el mismo guante de nitrilo azul y la misma manga azul marino que la
mano de la naloxona y las de la RCP (malla y huesos de una persona MPFB, CC0), pero conserva sus huesos.

Por qué con huesos: las otras manos siempre hacen lo mismo en el mismo lugar y van posadas de fábrica. Estas se apoyan
en nueve cuerpos distintos: src/manos.js mide cada uno, dobla los dedos hasta que tocan y orienta la muñeca. La mano
izquierda es la misma, en espejo.

Uso (con una persona SIN comprimir, tal como sale de generar_personajes_mpfb.py, antes de `npm run comprimir`):
    node scripts/blender.js blender/generar_mano_ayuda.py --glb persona_c1.glb --out modelos/mano_ayuda.glb
    ... --prev carpeta    guarda vistas de revisión en PNG, en reposo y con los dedos y la muñeca doblados

Sistema de la malla exportada (coordenadas de three.js): la muñeca en el origen, x hacia el lado del pulgar, y hacia los
nudillos y z hacia afuera de la palma.

Huesos: `mano` (raíz, en la muñeca), `antebrazo` (también en la muñeca, y hacia el codo) y tres por dedo (thumb_01…
pinky_03). Cada hueso lleva su y a lo largo de la falange y su z hacia el lado de la palma: girar +x dobla el dedo hacia
la palma, y con giro cero queda recto respecto al hueso anterior. Así los ángulos de manos.js son los de la anatomía.
"""
import bpy, bmesh, sys, os, math, argparse
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--glb", required=True)
ap.add_argument("--out", default="modelos/mano_ayuda.glb")
ap.add_argument("--prev", default="")
args = ap.parse_args(argv)

if not os.path.isfile(args.glb):
    raise SystemExit(f"No existe {args.glb} (--glb): hace falta una persona de generar_personajes_mpfb.py.")
with open(args.glb, "rb") as _f:
    if b"EXT_meshopt_compression" in _f.read(1 << 16):  # el JSON del GLB va al principio del archivo
        raise SystemExit(f"{args.glb} ya está comprimido con meshopt (npm run comprimir) y Blender no lo lee. "
                         "Usa la persona tal como sale de generar_personajes_mpfb.py, antes de comprimirla.")

GUANTE, MANGA = (0.16, 0.42, 0.72), (0.035, 0.05, 0.14)  # nitrilo azul y azul marino, como generar_mano_rcp.py
PUNO, LARGO_MANGA = 0.03, 0.22  # se toma la manga de 3 a 22 cm sobre la muñeca: más arriba la persona tiene el codo doblado
HASTA = 0.29                    # y se estira hasta aquí: con 22 cm, su final se veía al abrir las vías aéreas
RADIO_MANGA = 0.04              # radio medio de la manga ceñida al antebrazo (m)
DEDOS = ('thumb', 'index', 'middle', 'ring', 'pinky')

bpy.ops.wm.read_homefile(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.glb))
sc = bpy.context.scene
arm = next(o for o in sc.objects if o.type == 'ARMATURE')
pb, MW = arm.pose.bones, arm.matrix_world
bpy.context.view_layer.update()
for n in ('hand_r', 'elR', *(f'{d}_0{i}_r' for d in DEDOS for i in (1, 2, 3))):
    if n not in pb:
        raise SystemExit(f"La persona no tiene el hueso {n}: hace falta el rig 'Game engine' de generar_personajes_mpfb.py.")


def cabeza(n):
    return MW @ pb[n].head


piel = max((o for o in sc.objects if o.type == 'MESH' and 'index_03_r' in o.vertex_groups),
           key=lambda o: sum(1 for v in o.data.vertices for g in v.groups if o.vertex_groups[g.group].name == 'index_03_r' and g.weight > 0.3))
MP = piel.matrix_world.copy()

# Ejes de la mano derecha en reposo: K del meñique al índice, D de la muñeca a los nudillos y Np hacia afuera de la palma.
MUNECA = cabeza('hand_r')
K = (cabeza('index_01_r') - cabeza('pinky_01_r')).normalized()
D = (cabeza('middle_01_r') - MUNECA).normalized()
K = (K - D * K.dot(D)).normalized()
Np = K.cross(D).normalized()


def dirh(v):
    """Una dirección del mundo de Blender, en los ejes de la mano (x pulgar, y dedos, z palma)."""
    return Vector((v.dot(K), v.dot(D), v.dot(Np)))


def enh(p):
    return dirh(p - MUNECA)


def a_blender(p):
    """three (x, y, z) -> Blender (x, -z, y)."""
    return Vector((p.x, -p.z, p.y))


# ---------- Huesos: posición y orientación de cada uno en los ejes de la mano ----------
nombres = {g.index: g.name for g in piel.vertex_groups}
verts = [enh(MP @ v.co) for v in piel.data.vertices]
peso = [{nombres[g.group]: g.weight for g in v.groups} for v in piel.data.vertices]
juntas = {f'{d}_0{i}': enh(cabeza(f'{d}_0{i}_r')) for d in DEDOS for i in (1, 2, 3)}
# La punta de cada dedo: hasta dónde llega la piel de la última falange.
for d in DEDOS:
    a, b = juntas[f'{d}_02'], juntas[f'{d}_03']
    u = (b - a).normalized()
    lejos = sorted((p for p, w in zip(verts, peso) if w.get(f'{d}_03_r', 0) > 0.6), key=lambda p: (p - b).dot(u))[-8:]
    juntas[f'{d}_04'] = sum(lejos, Vector()) / len(lejos)

# La yema del pulgar no mira hacia donde mira la palma: se saca de su uña (máscara verde del color de vértice, la misma de
# la cianosis). Hacia ese lado se dobla.
col = piel.data.color_attributes[0]
verde = {}
for lp in piel.data.loops:
    if peso[lp.vertex_index].get('thumb_03_r', 0) > 0.6:
        verde[lp.vertex_index] = col.data[lp.index].color[1] if col.domain == 'CORNER' else col.data[lp.vertex_index].color[1]
unas = [verts[i] for i, g in verde.items() if g > 0.5]
if not unas:
    raise SystemExit("La persona no trae la máscara de las uñas en el color de vértice: hace falta para orientar el pulgar.")
eje_p = (juntas['thumb_04'] - juntas['thumb_03']).normalized()
una = sum(unas, Vector()) / len(unas) - juntas['thumb_03']
YEMA = -(una - eje_p * una.dot(eje_p)).normalized()
print("PULGAR: su yema mira a", [round(c, 2) for c in YEMA], "(x pulgar, y dedos, z palma)")

codo = dirh(cabeza('elR') - MUNECA).normalized()
huesos = {'mano': (None, Vector(), Vector((0, 1, 0)), Vector((0, 0, 1))),
          'antebrazo': ('mano', Vector(), codo, Vector((0, 0, 1)))}
for d in DEDOS:
    for i in (1, 2, 3):
        y = (juntas[f'{d}_0{i + 1}'] - juntas[f'{d}_0{i}']).normalized()
        huesos[f'{d}_0{i}'] = ('mano' if i == 1 else f'{d}_0{i - 1}', juntas[f'{d}_0{i}'], y, YEMA if d == 'thumb' else Vector((0, 0, 1)))
print("MANO: de la muñeca al nudillo del corazón", round(juntas['middle_01'].length * 100, 1), "cm; a la punta",
      round(juntas['middle_04'].length * 100, 1), "cm; el codo a", round((cabeza('elR') - MUNECA).length * 100, 1),
      "cm; en reposo la muñeca se aparta", round(math.degrees(codo.angle(Vector((0, -1, 0)))), 1), "° de recta")

# ---------- Guante: la piel de la mano y la muñeca, hasta 2 cm dentro del puño ----------
def de_la_mano(w):
    return w.get('hand_r', 0) + sum(x for n, x in w.items() if n.endswith('_r') and n.startswith(DEDOS))


malla = bpy.data.meshes.new("Mano_ayuda")
ob = bpy.data.objects.new("Mano_ayuda", malla)
for n in huesos:
    ob.vertex_groups.new(name=n)
grupo = {n: ob.vertex_groups[n].index for n in huesos}
destino = {'hand_r': 'mano', 'elR': 'antebrazo', **{f'{d}_0{i}_r': f'{d}_0{i}' for d in DEDOS for i in (1, 2, 3)}}

bm = bmesh.new()
capa = bm.verts.layers.deform.verify()
copia = {}
for v, p, w in zip(piel.data.vertices, verts, peso):
    if de_la_mano(w) + w.get('elR', 0) < 0.5:
        continue
    n = bm.verts.new(a_blender(p))
    suma = sum(w.get(k, 0) for k in destino)
    for k, h in destino.items():
        if w.get(k, 0) > 0.001:
            n[capa][grupo[h]] = w[k] / suma
    copia[v.index] = n
for pol in piel.data.polygons:
    vs = [copia.get(i) for i in pol.vertices]
    if all(vs) and len(set(vs)) == len(vs):
        try:
            bm.faces.new(vs).material_index = 0
        except ValueError:
            pass
# El guante no lleva textura: se cosen las costuras de las UV para que la sombra no se corte ahí.
bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=2e-5)
brazo = a_blender(codo)
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5,
                       plane_co=brazo * (PUNO + 0.02), plane_no=brazo, clear_outer=True)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
caras_guante = len(bm.faces)

# ---------- Manga: la de la camisa de la persona, ceñida al antebrazo y tapada arriba (como generar_mano_rcp.py) ----------
bm_m = bmesh.new()
for o in sc.objects:
    if o.type != 'MESH' or o is piel or not any(m and m.name.startswith("Ropa") for m in o.data.materials):
        continue
    nom = {g.index: g.name for g in o.vertex_groups}
    w = [sum(g.weight for g in v.groups if nom[g.group] == 'elR') for v in o.data.vertices]
    if sum(1 for x in w if x >= 0.5) < 30:
        continue
    tmp = bmesh.new(); tmp.from_mesh(o.data); tmp.verts.ensure_lookup_table()
    bmesh.ops.delete(tmp, geom=[v for v in tmp.verts if w[v.index] < 0.3], context='VERTS')
    MO = o.matrix_world
    for v in tmp.verts:
        v.co = a_blender(enh(MO @ v.co))
    for a, normal in ((PUNO, -brazo), (LARGO_MANGA, brazo)):
        bmesh.ops.bisect_plane(tmp, geom=tmp.verts[:] + tmp.edges[:] + tmp.faces[:], dist=1e-5, plane_co=brazo * a, plane_no=normal, clear_outer=True)
    me = bpy.data.meshes.new("tmp"); tmp.to_mesh(me); tmp.free()
    bm_m.from_mesh(me); bpy.data.meshes.remove(me)
if not bm_m.verts:
    raise SystemExit("La persona no tiene camisa de manga larga: hace falta para la manga de quien ayuda.")
bmesh.ops.remove_doubles(bm_m, verts=bm_m.verts[:], dist=2e-5)
radial = lambda v: v.co - brazo * v.co.dot(brazo)
radio = sum(radial(v).length for v in bm_m.verts) / len(bm_m.verts)
for v in bm_m.verts:
    a, r = v.co.dot(brazo), radial(v) * min(1.0, RADIO_MANGA / radio)
    v.co = brazo * (a + (HASTA - LARGO_MANGA) * max(0.0, (a - PUNO - 0.05) / (LARGO_MANGA - PUNO - 0.05))) + r  # el puño queda igual
arriba = [e for e in bm_m.edges if e.is_boundary and all(v.co.dot(brazo) > HASTA - 0.01 for v in e.verts)]
if arriba:
    centro = bm_m.verts.new(brazo * (HASTA + 0.004))
    for e in arriba:
        try:
            bm_m.faces.new((e.verts[0], e.verts[1], centro))
        except ValueError:
            pass
bmesh.ops.recalc_face_normals(bm_m, faces=bm_m.faces[:])
print(f"MANGA: radio medio {radio * 100:.1f} cm -> {min(radio, RADIO_MANGA) * 100:.1f} cm")
nuevos = {v: bm.verts.new(v.co) for v in bm_m.verts}
for n in nuevos.values():
    n[capa][grupo['antebrazo']] = 1.0
for f in bm_m.faces:
    bm.faces.new([nuevos[v] for v in f.verts]).material_index = 1
bm_m.free()
bm.to_mesh(malla); bm.free()
for pol in malla.polygons:
    pol.use_smooth = True

for o in list(sc.objects):
    bpy.data.objects.remove(o, do_unlink=True)


def material(nombre, color, rough):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*color, 1)
    return m


malla.materials.append(material("Guante", GUANTE, 0.5))
malla.materials.append(material("Manga", MANGA, 0.85))

# ---------- Esqueleto nuevo, con cada hueso alineado a su falange ----------
datos = bpy.data.armatures.new("Mano")
esq = bpy.data.objects.new("Mano", datos)
sc.collection.objects.link(esq); sc.collection.objects.link(ob)
bpy.context.view_layer.objects.active = esq
bpy.ops.object.mode_set(mode='EDIT')
for n, (padre, donde, y, z) in huesos.items():
    b = datos.edit_bones.new(n)
    b.head = a_blender(donde); b.tail = b.head + a_blender(y) * 0.02
    b.align_roll(a_blender(z))
    if padre:
        b.parent = datos.edit_bones[padre]
bpy.ops.object.mode_set(mode='OBJECT')
ob.parent = esq
mod = ob.modifiers.new("Mano", 'ARMATURE'); mod.object = esq
print(f"MALLA: {len(malla.vertices)} vértices, {caras_guante} caras de guante y {len(malla.polygons) - caras_guante} de manga")

# ---------- Vistas de revisión ----------
if args.prev:
    os.makedirs(args.prev, exist_ok=True)
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.render.resolution_x, sc.render.resolution_y = 460, 460
    sc.render.image_settings.file_format = 'PNG'
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 60
    centro = a_blender(Vector((0, 0.04, 0.0)))
    # Ángulos (grados) de prueba: base, media y punta de los cuatro dedos; muñeca (positivo = extensión, hacia el dorso).
    for pose, (dedos, muneca) in {'reposo': (None, 0), 'recta': ((0, 0, 0), 0), 'gancho': ((35, 45, 25), 0), 'puno': ((80, 95, 50), 0),
                                  'extension': ((5, 10, 5), 60), 'flexion': ((20, 25, 15), -55)}.items():
        for b in esq.pose.bones:
            b.rotation_mode = 'QUATERNION'; b.matrix_basis = Matrix.Identity(4)
        if dedos:
            for d in DEDOS[1:]:
                for i, a in enumerate(dedos):
                    b = esq.pose.bones[f'{d}_0{i + 1}']
                    rel = b.parent.bone.matrix_local.inverted() @ b.bone.matrix_local
                    q = Matrix.Rotation(math.radians(a), 4, 'X')
                    b.matrix_basis = Matrix.Translation(rel.to_translation()).inverted() @ Matrix.Identity(4)
                    b.matrix_basis = (rel.to_3x3().inverted() @ q.to_3x3()).to_4x4()
        b = esq.pose.bones['antebrazo']
        rel = (b.parent.bone.matrix_local.inverted() @ b.bone.matrix_local).to_3x3()
        b.matrix_basis = (rel.inverted() @ Matrix.Rotation(math.radians(muneca), 3, 'X') @ rel).to_4x4() if muneca else Matrix.Identity(4)
        bpy.context.view_layer.update()
        for vista, desde in {'palma': (0.05, 0.05, 0.6), 'dorso': (0.05, 0.05, -0.6), 'pulgar': (0.6, 0.05, 0.05)}.items():
            cam.location = a_blender(Vector(desde))
            fw = (centro - cam.location).normalized(); up0 = a_blender(Vector((0, 1, 0)))
            der = fw.cross(up0).normalized(); up = der.cross(fw)
            cam.matrix_world = Matrix.Translation(cam.location) @ Matrix((der, up, -fw)).transposed().to_4x4()
            sc.render.filepath = os.path.join(os.path.abspath(args.prev), f"ayuda_{pose}_{vista}.png")
            bpy.ops.render.render(write_still=True)
    for b in esq.pose.bones:
        b.matrix_basis = Matrix.Identity(4)
    bpy.data.objects.remove(cam, do_unlink=True)

bpy.ops.object.select_all(action='DESELECT')
ob.select_set(True); esq.select_set(True); bpy.context.view_layer.objects.active = esq
ruta = os.path.abspath(args.out)
bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_selection=True, export_apply=False, export_skins=True,
                          export_morph=False, export_animations=False, export_texcoords=False, export_cameras=False, export_lights=False)
print("GLB exportado:", ruta, round(os.path.getsize(ruta) / 1024), "KB")
