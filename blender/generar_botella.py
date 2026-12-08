"""
Genera la botella de cerveza del callejón (modelos/objetos/botella_cerveza.glb), hecha con geometría en este script
(sin descargas). Es una botella ámbar de cuello largo de 12 onzas (355 ml), con tapa dorada y etiquetas doradas con
franja roja, como las cervezas claras que se venden en Puerto Rico. La persona a cargo pidió una botella que se
relacione con Puerto Rico. La etiqueta es genérica ("CERVEZA · Light · Puerto Rico"): no copia la marca, el logotipo
ni el diseño de ninguna cerveza, igual que el dispositivo de naloxona no copia la marca del fabricante.

Uso:
    node scripts/blender.js blender/generar_botella.py                  (o npm run botella)
    ... --out modelos/objetos/botella_cerveza.glb   --prev carpeta   (vistas de revisión en PNG)

Después: npm run escenarios -- --solo xilazina (la botella está en la escena al hornear y deja su sombra en el piso),
npm run miniaturas y npm run comprimir.

Sistema de la malla (Blender, como los demás objetos de modelos/objetos): la botella está de pie, con el eje en z y
el origen en el centro de la base. Mide 23.5 cm de alto y 6.1 cm de diámetro. Una sola malla, "Botella", con tres
materiales: Vidrio (ámbar), Etiqueta (textura) y Tapa (metal dorado).
"""
import bpy, bmesh, sys, os, math, argparse

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="modelos/objetos/botella_cerveza.glb")
ap.add_argument("--prev", default="")
args = ap.parse_args(argv)

LADOS = 40
# Perfil del vidrio (radio, altura) en metros, de la base a la boca: botella de cuello largo de 12 onzas.
PERFIL = [(0.0, 0.0), (0.0275, 0.0), (0.0298, 0.0015), (0.0305, 0.005), (0.0305, 0.125), (0.0296, 0.133),
          (0.0270, 0.142), (0.0230, 0.152), (0.0185, 0.163), (0.0150, 0.176), (0.0132, 0.190), (0.0125, 0.205),
          (0.0122, 0.220), (0.0138, 0.2215), (0.0138, 0.2275)]
TAPA = (0.0146, 0.2265, 0.2350)          # radio, altura de abajo y de arriba de la tapa corona
ETIQUETA = (0.032, 0.117)                # etiqueta del cuerpo: de dónde a dónde (z)
CUELLO = (0.176, 0.205)                  # etiqueta del cuello
SEPARA = 0.0004                          # la etiqueta queda apenas por fuera del vidrio

bpy.ops.wm.read_factory_settings(use_empty=True)
escena = bpy.context.scene


def radio_en(z):
    """Radio del vidrio a la altura z (interpolando el perfil)."""
    for (r0, z0), (r1, z1) in zip(PERFIL, PERFIL[1:]):
        if z0 <= z <= z1 and z1 > z0:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return PERFIL[-1][0]


# ---------- Textura de las etiquetas ----------
# Se dibuja con una cámara ortográfica sobre planos y textos de colores planos (emisión, vista "Standard") y se
# renderiza a una imagen. Cada etiqueta lleva el diseño dos veces, una por lado, así se ve de frente desde
# cualquier lado en que quede acostada la botella.
def hex_lineal(h):
    """Color sRGB en hexadecimal a lineal (la emisión y la vista 'Standard' trabajan en lineal)."""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


ORO, ORO_OSC, ORO_CLARO = hex_lineal("#dba92c"), hex_lineal("#8f6512"), hex_lineal("#f3d77a")
ROJO, BLANCO, NEGRO, CAFE = hex_lineal("#c41a24"), (1, 1, 1), (0.0, 0.0, 0.0), hex_lineal("#4a2c08")


def fuente(nombre):
    ruta = os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts", nombre)
    return bpy.data.fonts.load(ruta) if os.path.isfile(ruta) else None  # sin la fuente, la de Blender


F_NEGRA, F_BOLD, F_SCRIPT = fuente("ariblk.ttf"), fuente("arialbd.ttf"), fuente("segoescb.ttf")


def mat_plano(color):
    m = bpy.data.materials.new("plano")
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs["Color"].default_value = (*color, 1)
    out = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(em.outputs[0], out.inputs[0])
    return m


def rect(cx, cy, w, h, color, z=0.0):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(cx, cy, z))
    o = bpy.context.active_object; o.scale = (w, h, 1); o.data.materials.append(mat_plano(color))
    return o


def texto(t, cx, cy, tam, color, f=None, z=0.01, borde=0.0, ancho_max=0.0):
    cu = bpy.data.curves.new("t", "FONT"); cu.body = t; cu.size = tam
    cu.align_x, cu.align_y = "CENTER", "CENTER"
    if f: cu.font = f
    cu.offset = borde
    o = bpy.data.objects.new("t", cu); escena.collection.objects.link(o)
    o.location = (cx, cy, z); o.data.materials.append(mat_plano(color))
    if ancho_max:  # que quepa a lo ancho
        bpy.context.view_layer.update()
        w = o.dimensions.x
        if w > ancho_max: o.scale = (ancho_max / w,) * 3
    return o


def panel_cuerpo(cx):
    """Un lado de la etiqueta del cuerpo: 0.5 de ancho × 0.44 de alto, centrado en (cx, 0)."""
    rect(cx, 0, 0.5, 0.44, ORO)
    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=0.17, fill_type="NGON", location=(cx, 0.01, 0.002))
    c = bpy.context.active_object; c.scale = (1.25, 1, 1); c.data.materials.append(mat_plano(ORO_CLARO))
    for y in (0.205, -0.205):
        rect(cx, y, 0.5, 0.012, ORO_OSC, 0.003)
    texto("PUERTO RICO", cx, 0.155, 0.04, CAFE, F_BOLD)
    texto("CERVEZA", cx, 0.05, 0.105, BLANCO, F_NEGRA, z=0.01, borde=0.006, ancho_max=0.45)
    texto("CERVEZA", cx, 0.05, 0.105, NEGRO, F_NEGRA, z=0.02, ancho_max=0.43)
    rect(cx, -0.055, 0.5, 0.075, ROJO, 0.005)
    texto("Light", cx, -0.06, 0.085, BLANCO, F_SCRIPT, z=0.02)
    texto("12 oz · 355 ml", cx, -0.155, 0.032, CAFE, F_BOLD)


def panel_cuello(cx):
    """Un lado de la etiqueta del cuello: 0.5 × 0.16."""
    rect(cx, 0, 0.5, 0.16, ORO)
    rect(cx, -0.035, 0.5, 0.04, ROJO, 0.003)
    texto("CERVEZA", cx, 0.03, 0.05, NEGRO, F_NEGRA, ancho_max=0.3)
    texto("Light", cx, -0.038, 0.034, BLANCO, F_SCRIPT, z=0.02)


def dibujar(nombre, alto, panel, px):
    """Renderiza dos paneles lado a lado (1.0 × alto) a una imagen de px de ancho y la devuelve."""
    for ob in list(escena.objects): bpy.data.objects.remove(ob)
    panel(-0.25); panel(0.25)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); escena.collection.objects.link(cam)
    cam.data.type = "ORTHO"; cam.data.ortho_scale = 1.0; cam.location = (0, 0, 1); escena.camera = cam
    r = escena.render
    r.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE"
    r.resolution_x, r.resolution_y = px, round(px * alto)
    r.film_transparent = False
    escena.view_settings.view_transform = "Standard"
    ruta = os.path.join(bpy.app.tempdir, nombre + ".png")
    r.filepath = ruta; r.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)
    for ob in list(escena.objects): bpy.data.objects.remove(ob)
    img = bpy.data.images.load(ruta); img.pack(); img.name = nombre
    return img


IMG_CUERPO = dibujar("etiqueta_cuerpo", 0.44, panel_cuerpo, 1024)
IMG_CUELLO = dibujar("etiqueta_cuello", 0.16, panel_cuello, 512)
for m in list(bpy.data.materials): bpy.data.materials.remove(m)
for c in list(bpy.data.curves): bpy.data.curves.remove(c)
for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)


# ---------- Materiales ----------
def principled(nombre, color, rugosidad, metal=0.0, img=None):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rugosidad
    p.inputs["Metallic"].default_value = metal
    if img:
        t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = img
        m.node_tree.links.new(t.outputs["Color"], p.inputs["Base Color"])
    return m


M_VIDRIO = principled("Vidrio", hex_lineal("#5c3108"), 0.08)
M_ETIQUETA = principled("Etiqueta", (1, 1, 1), 0.45)
M_ETIQUETA_CUELLO = principled("Etiqueta_cuello", (1, 1, 1), 0.45)
M_TAPA = principled("Tapa", (0.78, 0.58, 0.22), 0.32, 1.0)
for m, img in ((M_ETIQUETA, IMG_CUERPO), (M_ETIQUETA_CUELLO, IMG_CUELLO)):
    nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img
    nt.links.new(t.outputs["Color"], p.inputs["Base Color"])

me = bpy.data.meshes.new("Botella")
ob = bpy.data.objects.new("Botella", me); escena.collection.objects.link(ob)
for m in (M_VIDRIO, M_ETIQUETA, M_ETIQUETA_CUELLO, M_TAPA): me.materials.append(m)
bm = bmesh.new()
uv = bm.loops.layers.uv.new("UVMap")


def torno(perfil, mat, uvs=None, lados=LADOS, cerrar_abajo=False, cerrar_arriba=False, ondas=None):
    """Gira un perfil (radio, z) alrededor del eje z. uvs: una v por punto del perfil (u da la vuelta).
    ondas: (cantidad, hondura) para los dientes de la tapa corona."""
    anillos = []
    for k, (r, z) in enumerate(perfil):
        anillo = []
        for i in range(lados):
            a = 2 * math.pi * i / lados
            rr = r * (1 - ondas[1] * (0.5 + 0.5 * math.cos(a * ondas[0]))) if ondas and k < len(perfil) - 1 else r
            anillo.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
        anillos.append(anillo)
    for k in range(len(perfil) - 1):
        for i in range(lados):
            j = (i + 1) % lados
            f = bm.faces.new((anillos[k][i], anillos[k][j], anillos[k + 1][j], anillos[k + 1][i]))
            f.material_index = mat; f.smooth = True
            if uvs:
                u0, u1 = i / lados, (i + 1) / lados
                for lp, (u, v) in zip(f.loops, ((u0, uvs[k]), (u1, uvs[k]), (u1, uvs[k + 1]), (u0, uvs[k + 1]))):
                    lp[uv].uv = (u, v)
    for cierra, anillo, z in ((cerrar_abajo, anillos[0], perfil[0][1]), (cerrar_arriba, anillos[-1], perfil[-1][1])):
        if cierra and perfil[0 if anillo is anillos[0] else -1][0] > 0:
            c = bm.verts.new((0, 0, z))
            for i in range(lados):
                j = (i + 1) % lados
                f = bm.faces.new((anillo[j], anillo[i], c) if anillo is anillos[0] else (anillo[i], anillo[j], c))
                f.material_index = mat; f.smooth = anillo is not anillos[0]


# Vidrio: el primer punto del perfil (radio 0) cierra la base.
torno(PERFIL[1:], 0, cerrar_abajo=True)
# Etiqueta del cuerpo (cilindro) y del cuello (sigue el cono del cuello, en 6 tramos).
z0, z1 = ETIQUETA
torno([(radio_en(z0) + SEPARA, z0), (radio_en(z1) + SEPARA, z1)], 1, uvs=[0, 1])
zs = [CUELLO[0] + (CUELLO[1] - CUELLO[0]) * i / 6 for i in range(7)]
torno([(radio_en(z) + SEPARA, z) for z in zs], 2, uvs=[i / 6 for i in range(7)])
# Tapa corona: falda con 21 dientes y la parte de arriba plana, con un borde redondeado.
r, za, zb = TAPA
torno([(r, za), (r, zb - 0.0012), (r - 0.0008, zb - 0.0002), (r - 0.002, zb)], 3, lados=84,
      cerrar_arriba=True, ondas=(21, 0.06))

bm.normal_update()
bm.to_mesh(me); bm.free()
ntri = sum(len(p.vertices) - 2 for p in me.polygons)

# Revisión
if args.prev:
    os.makedirs(args.prev, exist_ok=True)
    mundo = bpy.data.worlds.new("Mundo"); escena.world = mundo
    mundo.use_nodes = True
    mundo.node_tree.nodes["Background"].inputs["Color"].default_value = (0.8, 0.82, 0.86, 1)
    escena.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in escena.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    sol = bpy.data.objects.new("Sol", bpy.data.lights.new("Sol", "SUN"))
    escena.collection.objects.link(sol); sol.rotation_euler = (math.radians(50), 0, math.radians(30)); sol.data.energy = 3
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam")); escena.collection.objects.link(cam); escena.camera = cam
    cam.data.lens = 60
    escena.render.resolution_x, escena.render.resolution_y = 600, 800
    from mathutils import Vector
    for nombre, pos in (("frente", (0.0, -0.55, 0.16)), ("lado", (0.45, 0.3, 0.2))):
        cam.location = Vector(pos)
        cam.rotation_euler = (Vector((0, 0, 0.115)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        escena.render.filepath = os.path.join(os.path.abspath(args.prev), f"botella_{nombre}.png")
        bpy.ops.render.render(write_still=True)
        print("Vista:", escena.render.filepath)
    bpy.data.objects.remove(sol); bpy.data.objects.remove(cam)

os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(args.out), export_format="GLB", export_yup=True,
                          export_apply=True, export_materials="EXPORT", export_texcoords=True, export_normals=True,
                          export_image_format="WEBP")
print(f"Botella: {args.out} ({ntri} triángulos)")
