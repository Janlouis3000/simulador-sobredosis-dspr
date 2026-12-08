"""
Genera el teléfono celular de la escena (modelos/telefono.glb): un teléfono genérico, sin marca ni logotipo, hecho
con geometría en este script (sin descargas). scene.js lo pone en el piso, junto al hombro de la persona, cuando se
llama al 9-1-1 (phone()), y dibuja la llamada en la pantalla con un lienzo. Mientras carga, o si no carga, queda el
teléfono de cajas de antes.

Uso:
    node scripts/blender.js blender/generar_telefono.py                  (o npm run telefono)
    ... --out modelos/telefono.glb   --prev carpeta   (vistas de revisión en PNG)

Después: npm run comprimir.

Sistema de la malla exportada (three.js): el teléfono está acostado boca arriba, con la pantalla hacia +y, lo largo
en z (la parte de arriba hacia -z) y el origen en el centro de la base, a la altura del piso. Mide 7.4 × 15.2 cm y
0.8 cm de grueso (un teléfono común de 6.1 a 6.7 pulgadas).

Mallas y materiales (scene.js los busca por nombre):
    Cuerpo   marco y espalda (Marco: metal gris; Espalda: gris oscuro mate)
    Vidrio   el frente negro alrededor de la pantalla
    Pantalla la parte que se enciende; UV de 0 a 1 sobre la pantalla (u a lo ancho, v de abajo hacia arriba)
    Camara   el módulo de la cámara y sus lentes
"""
import bpy, bmesh, sys, os, math, argparse

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="modelos/telefono.glb")
ap.add_argument("--prev", default="")
args = ap.parse_args(argv)

# Medidas en metros (Blender: x a lo ancho, y a lo largo con la parte de arriba hacia +y, z hacia la pantalla).
ANCHO, LARGO, GRUESO = 0.074, 0.152, 0.008
RADIO = 0.010          # esquinas
BISEL = 0.0014         # canto redondeado del marco
BORDE = 0.0028         # vidrio negro alrededor de la pantalla
CAMARA = (0.024, 0.026, 0.0012)  # módulo de la cámara: ancho, largo y cuánto sobresale de la espalda
ALTO_BASE = CAMARA[2]  # el teléfono se apoya en el módulo de la cámara, como uno de verdad (casi nada)

bpy.ops.wm.read_factory_settings(use_empty=True)
escena = bpy.context.scene


def material(nombre, color, rugosidad, metal=0.0):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1.0)
    p.inputs["Roughness"].default_value = rugosidad
    p.inputs["Metallic"].default_value = metal
    return m


M_MARCO = material("Marco", (0.32, 0.33, 0.35), 0.35, 0.9)
M_ESPALDA = material("Espalda", (0.045, 0.047, 0.052), 0.55)
M_VIDRIO = material("Vidrio", (0.008, 0.008, 0.010), 0.06)
M_PANTALLA = material("Pantalla", (0.01, 0.012, 0.016), 0.08)
M_LENTE = material("Lente", (0.004, 0.004, 0.006), 0.05)
M_ANILLO = material("Anillo", (0.45, 0.46, 0.48), 0.3, 1.0)


def contorno(ancho, largo, radio, cx=0.0, cy=0.0, seg=10):
    """Puntos de un rectángulo con esquinas redondeadas, en sentido antihorario."""
    pts = []
    esquinas = [(ancho / 2 - radio, largo / 2 - radio, 0), (-ancho / 2 + radio, largo / 2 - radio, 90),
                (-ancho / 2 + radio, -largo / 2 + radio, 180), (ancho / 2 - radio, -largo / 2 + radio, 270)]
    for x0, y0, a0 in esquinas:
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + x0 + radio * math.cos(a), cy + y0 + radio * math.sin(a)))
    return pts


def losa(nombre, pts, z0, z1, mat_arriba, mat_abajo, mat_lado):
    """Extruye un contorno de z0 a z1 con un material arriba, otro abajo y otro en los lados."""
    me = bpy.data.meshes.new(nombre)
    ob = bpy.data.objects.new(nombre, me)
    escena.collection.objects.link(ob)
    for m in (mat_arriba, mat_abajo, mat_lado):
        if m.name not in [x.name for x in me.materials]:
            me.materials.append(m)
    idx = {m.name: i for i, m in enumerate(me.materials)}
    bm = bmesh.new()
    abajo = [bm.verts.new((x, y, z0)) for x, y in pts]
    arriba = [bm.verts.new((x, y, z1)) for x, y in pts]
    f = bm.faces.new(arriba); f.material_index = idx[mat_arriba.name]
    f = bm.faces.new(list(reversed(abajo))); f.material_index = idx[mat_abajo.name]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((abajo[i], abajo[j], arriba[j], arriba[i])); f.material_index = idx[mat_lado.name]
    bm.normal_update()
    bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return ob


def suave(ob, angulo=35):
    """Sombreado suave en las curvas y aristas marcadas en los cantos."""
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    try:
        bpy.ops.object.shade_auto_smooth(angle=math.radians(angulo))
    except Exception:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angulo))
    ob.select_set(False)


def biselar(ob, ancho, segmentos=3):
    mod = ob.modifiers.new("Bisel", "BEVEL")
    mod.width = ancho
    mod.segments = segmentos
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(40)
    mod.harden_normals = False
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    ob.select_set(False)


z0 = ALTO_BASE
# Cuerpo: espalda abajo, marco a los lados y, arriba, el vidrio (se tapa con la pieza "Vidrio").
cuerpo = losa("Cuerpo", contorno(ANCHO, LARGO, RADIO), z0, z0 + GRUESO, M_VIDRIO, M_ESPALDA, M_MARCO)
biselar(cuerpo, BISEL)
suave(cuerpo)

# Pantalla: un poco sobre el vidrio, con su UV de 0 a 1.
zp = z0 + GRUESO + 0.00012
pts = contorno(ANCHO - 2 * BORDE, LARGO - 2 * BORDE, RADIO - BORDE * 0.8)
me = bpy.data.meshes.new("Pantalla")
pant = bpy.data.objects.new("Pantalla", me)
escena.collection.objects.link(pant)
me.materials.append(M_PANTALLA)
bm = bmesh.new()
cara = bm.faces.new([bm.verts.new((x, y, zp)) for x, y in pts])
uv = bm.loops.layers.uv.new("UVMap")
w, h = ANCHO - 2 * BORDE, LARGO - 2 * BORDE
for loop in cara.loops:
    x, y, _ = loop.vert.co
    loop[uv].uv = (x / w + 0.5, y / h + 0.5)
bmesh.ops.triangulate(bm, faces=[cara])
bm.to_mesh(me); bm.free()

# Módulo de la cámara en la espalda (arriba a la izquierda, mirando la espalda) y dos lentes.
cx, cy = ANCHO / 2 - 0.006 - CAMARA[0] / 2, LARGO / 2 - 0.006 - CAMARA[1] / 2
modulo = losa("Camara", contorno(CAMARA[0], CAMARA[1], 0.006, cx, cy), 0.0, z0 + 0.0002, M_ESPALDA, M_VIDRIO, M_ESPALDA)
biselar(modulo, 0.0005, 2)
suave(modulo)
for i, dy in enumerate((0.0055, -0.0055)):
    for nombre, r, zz, m in (("Anillo", 0.0042, 0.00025, M_ANILLO), ("Lente", 0.0031, 0.00005, M_LENTE)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r, depth=0.0006, location=(cx - 0.003, cy + dy, zz - 0.0003))
        o = bpy.context.active_object
        o.name = f"{nombre}{i}"
        o.data.materials.append(m)
        suave(o)
# Flash
bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.0012, depth=0.0006, location=(cx + 0.0065, cy, -0.0002))
bpy.context.active_object.data.materials.append(M_VIDRIO)

# Botones en el canto derecho (volumen) y en el izquierdo (encendido).
for nombre, x, y, largo in (("Volumen", ANCHO / 2, 0.030, 0.022), ("Encendido", -ANCHO / 2, 0.022, 0.014)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x + (0.0003 if x > 0 else -0.0003), y, z0 + GRUESO / 2))
    o = bpy.context.active_object
    o.name = nombre
    o.scale = (0.0012, largo, 0.0028)
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(M_MARCO)
    biselar(o, 0.0004, 2)

# Todo lo que no es pantalla se une a "Cuerpo" (una malla con varios materiales) y la cámara a "Camara".
def unir(destino, nombres):
    for ob in bpy.data.objects:
        ob.select_set(ob.name == destino.name or any(ob.name.startswith(n) for n in nombres))
    bpy.context.view_layer.objects.active = destino
    bpy.ops.object.join()

unir(modulo, ("Anillo", "Lente", "Cylinder"))
unir(cuerpo, ("Volumen", "Encendido"))
for ob in bpy.data.objects:
    ob.select_set(False)

# Revisión
if args.prev:
    os.makedirs(args.prev, exist_ok=True)
    mundo = bpy.data.worlds.new("Mundo"); escena.world = mundo
    mundo.use_nodes = True
    mundo.node_tree.nodes["Background"].inputs["Color"].default_value = (0.8, 0.82, 0.86, 1)
    mundo.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
    sol = bpy.data.objects.new("Sol", bpy.data.lights.new("Sol", "SUN"))
    escena.collection.objects.link(sol); sol.rotation_euler = (math.radians(40), math.radians(20), math.radians(30))
    sol.data.energy = 3
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    escena.collection.objects.link(cam); escena.camera = cam
    cam.data.lens = 60
    escena.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE"
    escena.render.resolution_x, escena.render.resolution_y = 800, 600
    from mathutils import Vector
    for nombre, pos in (("frente", (0.12, -0.20, 0.22)), ("espalda", (0.12, 0.20, -0.18))):
        cam.location = Vector(pos)
        d = Vector((0, 0, z0 + GRUESO / 2)) - cam.location
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        escena.render.filepath = os.path.join(os.path.abspath(args.prev), f"telefono_{nombre}.png")
        bpy.ops.render.render(write_still=True)
        print("Vista:", escena.render.filepath)
    bpy.data.objects.remove(sol); bpy.data.objects.remove(cam)

ntri = sum(len(p.vertices) - 2 for ob in bpy.data.objects if ob.type == "MESH" for p in ob.data.polygons)
os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(args.out), export_format="GLB", export_yup=True,
                          export_apply=True, export_materials="EXPORT", export_texcoords=True, export_normals=True)
print(f"Teléfono: {args.out} ({ntri} triángulos)")
