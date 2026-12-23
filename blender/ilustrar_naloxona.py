"""
Imágenes de "Cómo usar la naloxona" (los pasos del folleto de la División), dibujadas con Cycles a partir de personas
MPFB (CC0): la mano tiene huesos, piel y uñas de verdad y sostiene el dispositivo en el agarre del protocolo.

Uso (con personas SIN comprimir, tal como salen de generar_personajes_mpfb.py; la mano sale de generar_mano.py --piel):
    npm run ilustraciones -- --persona persona_h1.glb --mano mano.glb --mano-presiona mano_p.glb
    ... --solo dedos,introducir   solo esas imágenes
    ... --muestras 16 --ancho 480 prueba rápida

Guarda src/assets/naloxona_<paso>.webp (4:3). El dispositivo es genérico: sin marca ni logotipo.
"""
import bpy, bmesh, sys, os, math, argparse
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--persona", required=True)
ap.add_argument("--mano", required=True)
ap.add_argument("--mano-presiona", required=True)
ap.add_argument("--out", default="src/assets")
ap.add_argument("--solo", default="")
ap.add_argument("--ancho", type=int, default=960)
ap.add_argument("--muestras", type=int, default=96)
ap.add_argument("--hilos", type=int, default=0)
args = ap.parse_args(argv)
PASOS = ("boca_arriba", "via_aerea", "empaque", "dedos", "introducir", "presionar")
solo = [s for s in args.solo.split(",") if s] or PASOS
if malos := set(solo) - set(PASOS):
    raise SystemExit(f"--solo no conoce {', '.join(sorted(malos))}. Pasos: {', '.join(PASOS)}")
for r in (args.persona, args.mano, args.mano_presiona):
    if not os.path.isfile(r):
        raise SystemExit(f"No existe {r}")

X = Vector((1, 0, 0))
L = -X  # el lado desde el que se ve a la persona: así quedan hacia la cámara el pulgar y el índice de la mano derecha
FONDO = (0.80, 0.85, 0.92)


def material(nombre, color, rough=0.4, **mas):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough
    for k, v in mas.items():
        b.inputs[k.replace("_", " ")].default_value = v
    return m


def objeto(nombre, datos, mat, padre=None):
    o = bpy.data.objects.new(nombre, datos); bpy.context.scene.collection.objects.link(o)
    if mat:
        o.data.materials.append(mat)
    o.parent = padre
    return o


def suave(o, bisel=0.0, nivel=0):
    for p in getattr(o.data, "polygons", []):
        p.use_smooth = True
    if bisel:
        b = o.modifiers.new("Bisel", 'BEVEL'); b.width = bisel; b.segments = 4; b.limit_method = 'ANGLE'
    if nivel:
        s = o.modifiers.new("Sub", 'SUBSURF'); s.levels = s.render_levels = nivel
    return o


def dispositivo(embolo=0.075):
    """La forma de cuerpoNaloxona (scene.js): punta de la boquilla en el origen hacia -y, ancho en x y grosor en z."""
    raiz = bpy.data.objects.new("Dispositivo", None); bpy.context.scene.collection.objects.link(raiz)
    blanco = material("Blanco", (0.86, 0.87, 0.87), 0.32, Coat_Weight=0.25)
    rosa = material("Rosa", (0.54, 0.012, 0.09), 0.35, Coat_Weight=0.25)
    # Silueta (x, distancia desde la punta) con esquinas redondas: hombros arriba y dos patas abajo.
    c = bpy.data.curves.new("Cuerpo", 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'
    c.extrude = 0.0048; c.bevel_depth = 0.0022; c.bevel_resolution = 5; c.resolution_u = 16
    P = [(-0.0045, 0.030, 0), (-0.013, 0.0312, 0.004), (-0.0195, 0.039, 0.006), (-0.0198, 0.063, 0.001), (-0.0132, 0.063, 0.001),
         (-0.0130, 0.055, 0.002), (-0.0065, 0.052, 0.003)]
    P += [(-x, y, r) for x, y, r in reversed(P)]
    s = c.splines.new('BEZIER'); s.bezier_points.add(len(P) - 1); s.use_cyclic_u = True
    for b, (px, py, _) in zip(s.bezier_points, P):
        b.co = (px, py, 0); b.handle_left_type = b.handle_right_type = 'AUTO'
    for i in (0, 3, 4, len(P) - 5, len(P) - 4, len(P) - 1):  # lados rectos: patas y base de la boquilla
        s.bezier_points[i].handle_left_type = s.bezier_points[i].handle_right_type = 'VECTOR'
    objeto("Cuerpo", c, blanco, raiz)

    def torno(nombre, perfil, mat):
        """Pieza redonda alrededor de y: perfil [(radio, y)]."""
        n, v, f = 40, [], []
        for r, yy in perfil:
            v += [(r * math.cos(2 * math.pi * k / n), yy, r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        for i in range(len(perfil) - 1):
            f += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
        f += [tuple(range(n)), tuple(reversed(range((len(perfil) - 1) * n, len(perfil) * n)))]
        me = bpy.data.meshes.new(nombre); me.from_pydata(v, [], f)
        o = suave(objeto(nombre, me, mat, raiz))
        o.modifiers.new("Borde", 'EDGE_SPLIT').split_angle = math.radians(50)
        return o

    torno("Boquilla", [(0.0012, 0.0004), (0.0013, 0), (0.0036, 0.0006), (0.0045, 0.0022), (0.0048, 0.005), (0.0053, 0.027), (0.0075, 0.031)], blanco)
    torno("Embolo", [(0.0052, 0.045), (0.0052, embolo - 0.0022), (0.0074, embolo - 0.0018), (0.0076, embolo - 0.0006), (0.0068, embolo)], rosa)
    bpy.ops.mesh.primitive_cube_add(size=1)
    f = bpy.context.active_object; f.name = "Franja"; f.scale = (0.030, 0.0055, 0.0147); f.location = (0, 0.0445, 0); f.parent = raiz
    f.data.materials.append(rosa); suave(f, 0.0006)
    return raiz


def cargar(ruta):
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(ruta))
    nuevos = [o for o in bpy.data.objects if o not in antes]
    for o in [o for o in nuevos if o.name.startswith("Icosphere")]:
        nuevos.remove(o); bpy.data.objects.remove(o, do_unlink=True)
    for o in nuevos:
        if o.type == 'MESH':  # el GLB separa los vértices en las costuras de las UV y la malla suavizada se abría por ahí
            b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-5)
            # y triangula: sin volver a cuadriláteros, el brillo sale dentado.
            bmesh.ops.join_triangles(b, faces=b.faces, cmp_uvs=True, angle_face_threshold=0.9, angle_shape_threshold=1.2)
            b.to_mesh(o.data); b.free()
            if (n := o.data.attributes.get("custom_normal")):
                o.data.attributes.remove(n)
    return nuevos


def sin_mascara(m):
    """El color de vértice de las personas es la máscara de cianosis, no un color: Blender lo multiplica y hay que quitarlo."""
    nt = m.node_tree; b = nt.nodes["Principled BSDF"].inputs["Base Color"]
    tex = [n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.colorspace_settings.name == 'sRGB']
    if tex:
        for l in list(b.links):
            nt.links.remove(l)
        nt.links.new(tex[0].outputs["Color"], b)


def carne(m, rough=0.46):
    """Piel: algo de luz que la atraviesa y poros."""
    sin_mascara(m)
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Subsurface Weight"].default_value = 0.22; b.inputs["Subsurface Radius"].default_value = (1.0, 0.35, 0.18)
    b.inputs["Subsurface Scale"].default_value = 0.004; b.inputs["Roughness"].default_value = rough
    for l in list(b.inputs["Roughness"].links):
        nt.links.remove(l)
    tc, r, bump = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeTexNoise"), nt.nodes.new("ShaderNodeBump")
    r.inputs["Scale"].default_value = 900; r.inputs["Detail"].default_value = 3
    bump.inputs["Strength"].default_value = 0.10; bump.inputs["Distance"].default_value = 0.0004
    nt.links.new(tc.outputs["Object"], r.inputs["Vector"]); nt.links.new(r.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])


def manga(malla, eje):
    """Manga azul marino que empieza en la muñeca y tapa el corte del antebrazo."""
    b = bmesh.new(); b.from_mesh(malla.data); b.transform(malla.matrix_world)
    borde = {v.co.copy().freeze() for e in b.edges if e.is_boundary for v in e.verts}
    lejos = max(borde, key=lambda p: p.length)
    aro = [p for p in borde if (p - lejos).length < 0.09]
    c = sum(aro, Vector()) / len(aro)
    cerca = [v.co for v in b.verts if 0.02 < (v.co - c).length < 0.05]
    d = (c - sum(cerca, Vector()) / len(cerca)).normalized()
    radio = max(((p - c) - d * (p - c).dot(d)).length for p in [*aro, *cerca] if abs((p - c).dot(d)) < 0.02) + 0.003
    b.free()
    u = d.orthogonal().normalized(); w = d.cross(u); n = 48; v, f = [], []
    anillos = [(-0.026, 1.0), (-0.022, 1.03), (0.0, 1.04), (0.012, 1.08), (0.03, 1.10), (0.07, 1.16), (0.13, 1.25), (0.30, 1.45)]
    for i, (s, k) in enumerate(anillos):
        for j in range(n):
            a = 2 * math.pi * j / n; r = radio * k * (1 + 0.018 * i * math.sin(3 * a + i) / 4)
            v.append(c + d * s + (u * math.cos(a) + w * math.sin(a)) * r)
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(anillos) - 1) for j in range(n)]
    me = bpy.data.meshes.new("Manga"); me.from_pydata(v, [], f)
    o = suave(objeto("Manga", me, material("Tela", (0.018, 0.035, 0.11), 0.85), eje), nivel=1)
    o.modifiers.new("Grosor", 'SOLIDIFY').thickness = 0.0022


def mano(ruta, embolo):
    """Mano con el dispositivo, colgados de un mismo vacío (punta de la boquilla en el origen, hacia -y)."""
    eje = bpy.data.objects.new("Mano", None); bpy.context.scene.collection.objects.link(eje)
    for o in cargar(ruta):
        if o.parent is None:
            o.parent = eje
        if o.type == 'MESH':
            manga(o, eje)
            suave(o, nivel=2)
            for m in o.data.materials:
                carne(m)
    dispositivo(embolo).parent = eje
    return eje


def persona():
    """Persona acostada boca arriba, con los ojos cerrados. Devuelve el esqueleto y las mallas."""
    nuevos = cargar(args.persona)
    arm = next(o for o in nuevos if o.type == 'ARMATURE')
    mallas = [o for o in nuevos if o.type == 'MESH']
    for o in mallas:
        if o.data.shape_keys:
            for k in o.data.shape_keys.key_blocks:
                if k.name.startswith("eyeBlink"):
                    k.value = 1.0
        suave(o, nivel=0 if o.name.startswith(("Dientes", "Lengua")) else 1)
        if o.name.startswith("Piel"):
            for m in o.data.materials:
                carne(m, 0.5)
    arm.rotation_mode = 'XYZ'; arm.rotation_euler = (-math.pi / 2, 0, 0)
    bpy.context.view_layer.update()
    return arm, mallas


def girar(arm, n, eje, grados):
    b = arm.pose.bones[n]; MW = arm.matrix_world; h = MW @ b.head
    M = Matrix.Translation(h) @ Matrix.Rotation(math.radians(grados), 4, eje) @ Matrix.Translation(-h) @ (MW @ b.matrix)
    b.matrix = MW.inverted() @ M
    bpy.context.view_layer.update()


def puntos(o):
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh()
    r = [o.matrix_world @ v.co for v in me.vertices]; e.to_mesh_clear()
    return r


def acostar(arm, mallas, abierta):
    """Brazos a los lados y cabeza apoyada: neutra, o inclinada hacia atrás con la barbilla arriba (vías aéreas abiertas)."""
    for l, s in (("L", 1), ("R", -1)):
        MW = arm.matrix_world
        d = (MW @ arm.pose.bones["el" + l].head - MW @ arm.pose.bones["sh" + l].head).normalized()
        meta = Vector((s * 0.16, -0.98, -0.05)).normalized()
        girar(arm, "sh" + l, d.cross(meta).normalized(), math.degrees(d.angle(meta)))
        d = (MW @ arm.pose.bones["hand_" + l.lower()].head - MW @ arm.pose.bones["el" + l].head).normalized()
        meta = Vector((s * 0.10, -0.99, 0.03)).normalized()
        girar(arm, "el" + l, d.cross(meta).normalized(), math.degrees(d.angle(meta)))
    piel = next(o for o in mallas if o.name.startswith("Piel")); pelo = next(o for o in mallas if o.name.startswith("Pelo"))
    ropa = next(o for o in mallas if o.name.startswith("Ropa"))
    espalda = min(p.z for p in puntos(ropa) if 1.1 < p.y < 1.4)
    # El cuello se dobla hasta que la nuca llega al piso; la cabeza compensa para quedar con la inclinación pedida
    # (giro negativo alrededor de x: hacia atrás, con la barbilla arriba).
    inclina = -30 if abierta else -3
    base = {n: arm.pose.bones[n].matrix_basis.copy() for n in ("neck", "head")}
    lo, hi = 0.0, 48.0
    for _ in range(9):
        a = (lo + hi) / 2
        for n, m in base.items():
            arm.pose.bones[n].matrix_basis = m
        bpy.context.view_layer.update()
        girar(arm, "neck", X, -a); girar(arm, "head", X, inclina + a)
        nuca = min(p.z for p in puntos(pelo))
        lo, hi = (a, hi) if nuca > espalda else (lo, a)
    print("APOYO espalda", round(espalda, 3), "nuca", round(nuca, 3), "cuello", round(a, 1))
    return piel, min(espalda, nuca) + 0.004


def nariz(piel, arm):
    """Fosa nasal del lado de la cámara y los ejes de la cabeza: arriba (coronilla) y frente (hacia donde mira)."""
    b = arm.matrix_world @ arm.pose.bones["head"].matrix; r = b.to_3x3() @ (arm.matrix_world @ arm.data.bones["head"].matrix_local).to_3x3().inverted()
    arriba, frente = (r @ Vector((0, 1, 0))).normalized(), (r @ Vector((0, 0, 1))).normalized()
    cab = arm.matrix_world @ arm.pose.bones["head"].head
    cara = [p for p in puntos(piel) if abs(p.x) < 0.012 and 0.0 < (p - cab).dot(arriba) < 0.13]
    punta = max(cara, key=lambda p: p.dot(frente))
    return punta - arriba * 0.006 - frente * 0.013 + L * 0.0075, arriba, frente


def escena():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = args.muestras; sc.cycles.use_denoising = True
    sc.cycles.use_adaptive_sampling = True; sc.cycles.max_bounces = 6
    if args.hilos:
        sc.render.threads_mode = 'FIXED'; sc.render.threads = args.hilos
    sc.render.resolution_x, sc.render.resolution_y = args.ancho, args.ancho * 3 // 4
    # Fondo transparente con la sombra del piso: el color del fondo lo pone la página.
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.quality = 88
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new("Mundo"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (*FONDO, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.75
    sc.collection.objects.link(cam := bpy.data.objects.new("Camara", bpy.data.cameras.new("Camara"))); sc.camera = cam
    cam.data.clip_start = 0.01
    return sc, cam


def luz(pos, hacia, tam, w, color=(1, 1, 1)):
    l = bpy.data.lights.new("Luz", 'AREA'); l.size = tam; l.energy = w; l.color = color
    o = bpy.data.objects.new("Luz", l); bpy.context.scene.collection.objects.link(o)
    o.location = pos; o.rotation_euler = (Vector(hacia) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()


def camara(cam, pos, hacia, lente, giro=0.0):
    cam.location = pos; cam.data.lens = lente
    cam.rotation_euler = ((Vector(hacia) - Vector(pos)).to_track_quat('-Z', 'Y').to_matrix() @ Matrix.Rotation(math.radians(giro), 3, 'Z')).to_euler()


def piso(z, tam=12):
    bpy.ops.mesh.primitive_plane_add(size=tam, location=(0, 0, z))
    o = bpy.context.active_object; o.data.materials.append(material("Piso", FONDO, 0.7)); o.is_shadow_catcher = True


def colocar(eje, punta, hacia, arriba_mano):
    """Pone la mano con la boquilla apuntando a `hacia` y la palma (el +z de la malla) hacia `arriba_mano`."""
    y = -hacia.normalized(); z = (arriba_mano - y * arriba_mano.dot(y)).normalized(); x = y.cross(z)
    M = Matrix((x, y, z)).transposed().to_4x4(); M.translation = punta
    eje.matrix_world = M


for paso in solo:
    bpy.ops.wm.read_homefile(use_empty=True)
    sc, cam = escena()
    if paso == "dedos":
        m = mano(args.mano, 0.075)
        # Boquilla hacia arriba, vista del lado de las puntas de los dedos, como en el folleto.
        colocar(m, Vector((0, 0, 0.09)), Vector((0, 0, 1)), Vector((-0.35, 1, 0)))
        camara(cam, (0.17, -0.60, 0.13), (0.006, 0, 0.018), 92)
        luz((-0.5, -0.7, 0.9), (0, 0, 0), 0.5, 9); luz((0.8, -0.3, 0.3), (0, 0, 0), 0.6, 3.5); luz((0.2, 0.7, 0.7), (0, 0, 0), 0.5, 6)
        piso(-0.6)
    elif paso == "empaque":
        d = dispositivo(); d.location = (0.045, -0.052, 0.0085); d.rotation_euler = (0, 0, math.radians(-28))
        papel = material("Aluminio", (0.62, 0.66, 0.72), 0.28, Metallic=0.75)
        plastico = material("Bandeja", (0.93, 0.95, 0.97), 0.25, Coat_Weight=0.5)
        # Bandeja del empaque, con el hueco del dispositivo.
        bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.045, 0.0, 0.007)); b = bpy.context.active_object; b.scale = (0.068, 0.104, 0.014)
        bpy.ops.object.transform_apply(scale=True); b.data.materials.append(plastico); suave(b, 0.004)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.045, 0.0, 0.014)); h = bpy.context.active_object; h.scale = (0.052, 0.086, 0.020)
        bpy.ops.object.transform_apply(scale=True); suave(h, 0.006); h.hide_render = True
        q = b.modifiers.new("Hueco", 'BOOLEAN'); q.object = h; q.operation = 'DIFFERENCE'
        # Tapa de papel a medio despegar: se enrolla hacia atrás desde el borde de arriba.
        n, v, f = 28, [], []
        for i in range(n + 1):
            u = i / n; s = 0.112 * u
            if s < 0.03:
                yy, zz = -0.054 + 0.106 - s * 0.2, 0.0145 + s * 0.15
            a = math.pi * 0.95 * u
            yy, zz = 0.052 - 0.0 + 0.030 * math.sin(a), 0.0145 + 0.030 * (1 - math.cos(a))
            v += [(-0.079, yy, zz), (-0.011, yy, zz)]
        f = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)]
        me = bpy.data.meshes.new("Tapa"); me.from_pydata(v, [], f); t = suave(objeto("Tapa", me, papel))
        t.modifiers.new("Grosor", 'SOLIDIFY').thickness = 0.0004
        camara(cam, (0.05, -0.42, 0.40), (-0.004, 0.012, 0.022), 80)
        luz((-0.4, -0.3, 0.7), (0, 0, 0), 0.4, 6); luz((0.6, 0.3, 0.5), (0, 0, 0), 0.5, 4)
        piso(0)
    else:
        arm, mallas = persona()
        piel, suelo = acostar(arm, mallas, paso != "boca_arriba")
        piso(suelo)
        if paso == "boca_arriba":
            camara(cam, (-2.5, 0.35, 1.75), (0.0, 0.88, -0.03), 56)
            luz((-1.5, 0.2, 2.2), (0, 0.9, 0), 1.4, 90); luz((1.2, 2.2, 1.6), (0, 1.2, 0), 1.2, 50)
        else:
            nar, arriba, frente = nariz(piel, arm)
            cab = nar - frente * 0.06
            if paso != "via_aerea":
                hacia = (arriba * 0.80 - frente * 0.60).normalized()
                m = mano(args.mano if paso == "introducir" else args.mano_presiona, 0.075 if paso == "introducir" else 0.068)
                colocar(m, nar + hacia * 0.017, hacia, frente * 0.9 - L * 0.55 + arriba * 0.3)
                camara(cam, tuple(nar + L * 0.60 - arriba * 0.16 + frente * 0.14), tuple(nar - arriba * 0.020 + frente * 0.022), 78)
            else:
                camara(cam, tuple(cab + L * 0.95 + Vector((0, -0.10, 0.18))), tuple(cab + Vector((0, -0.065, -0.035))), 70)
            luz(tuple(cab + Vector((-0.7, -0.5, 0.8))), tuple(cab), 0.5, 13); luz(tuple(cab + Vector((0.5, 0.5, 0.7))), tuple(cab), 0.5, 11)
            luz(tuple(cab + Vector((-0.9, 0.5, 0.2))), tuple(cab), 0.7, 5)
    sc.render.filepath = os.path.join(os.path.abspath(args.out), f"naloxona_{paso}.webp")
    bpy.ops.render.render(write_still=True)
    print("IMAGEN", paso, round(os.path.getsize(sc.render.filepath) / 1024), "KB")
