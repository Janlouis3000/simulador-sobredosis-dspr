"""
Imágenes de "Cómo usar la naloxona" (los pasos del folleto de la División), dibujadas con Cycles. La persona es la de
la película (cine.py): piel con poros y luz que la atraviesa, cabellos de verdad y tela con su trama, todo MPFB (CC0).

Uso:
    npm run ilustraciones -- --trabajo carpeta --armar      arma la persona (MPFB) y guarda carpeta/persona.blend
    npm run ilustraciones -- --trabajo carpeta --ayuda persona_m1.glb --mano mano.glb --mano-presiona mano_p.glb
    ... --solo dedos,introducir   solo esas imágenes (se pueden correr varias a la vez)
    ... --muestras 24 --ancho 480 prueba rápida

--ayuda es una persona SIN comprimir (generar_personajes_mpfb.py): su mano toca el hombro en triada_conciencia. Las otras
dos manos salen de generar_mano.py --piel con esa misma persona (la segunda, con --embolo 0.068).
Guarda src/assets/naloxona_<paso>.webp (4:3). El dispositivo es genérico: sin marca ni logotipo.
"""
import bpy, bmesh, sys, os, math, argparse, re
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

AQUI = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--trabajo", required=True, help="carpeta de trabajo, con persona.blend")
ap.add_argument("--armar", action="store_true")
ap.add_argument("--persona", default="h2")
ap.add_argument("--ayuda", default="")
ap.add_argument("--mano", default="")
ap.add_argument("--mano-presiona", default="")
ap.add_argument("--out", default="src/assets")
ap.add_argument("--solo", default="")
ap.add_argument("--ancho", type=int, default=960)
ap.add_argument("--muestras", type=int, default=160)
ap.add_argument("--hilos", type=int, default=0)
args = ap.parse_args(argv)
PASOS = ("triada_pupilas", "triada_respiracion", "triada_conciencia", "cianosis", "boca_arriba", "via_aerea", "empaque", "dedos", "introducir", "presionar")
solo = [s for s in args.solo.split(",") if s] or PASOS
if malos := set(solo) - set(PASOS):
    raise SystemExit(f"--solo no conoce {', '.join(sorted(malos))}. Pasos: {', '.join(PASOS)}")
BLEND = os.path.join(os.path.abspath(args.trabajo), "persona.blend")
if not args.armar:
    falta = [r for r in [BLEND] if not os.path.isfile(r)]
    falta += [n for n, r, usan in (("--ayuda", args.ayuda, {"triada_conciencia"}), ("--mano", args.mano, {"dedos", "introducir"}),
                                   ("--mano-presiona", args.mano_presiona, {"presionar"})) if usan & set(solo) and not os.path.isfile(r)]
    if falta:
        raise SystemExit("Falta " + ", ".join(falta) + ". persona.blend se arma con --armar.")

X = Vector((1, 0, 0))
L = -X  # el lado desde el que se ve a la persona: así quedan hacia la cámara el pulgar y el índice de la mano derecha
FONDO = (0.80, 0.85, 0.92)


def cine():
    """Las funciones de cine.py, sin correr su parte final."""
    with open(os.path.join(AQUI, "cine.py"), encoding="utf-8") as f:
        src = f.read()
    viejo, sys.argv = sys.argv, ["blender", "--", "--dir", args.trabajo, "--persona", args.persona]
    ns = {"__name__": "cine_ilustraciones", "__file__": os.path.join(AQUI, "cine.py")}
    try:
        exec(compile(src[:src.index("\nif args.armar:\n")], "cine.py", "exec"), ns)
    finally:
        sys.argv = viejo
    return ns


C = cine()


def reposo(o):
    """La posición sin pose, en metros, para que los poros y la trama no se muevan con el cuerpo."""
    p = C["puntos_mundo"](o).astype(np.float32)
    o.data.attributes.new("reposo", 'FLOAT_VECTOR', 'POINT').data.foreach_set("vector", p.ravel())


def armar():
    bpy.ops.wm.read_homefile(use_empty=True)
    rig, v, mallas, ropa_dir = C["persona"](None)
    cortar_medias(mallas["Zapatos"], next(o for n, o in mallas.items() if n.startswith("Ropa")))
    for n, o in mallas.items():
        reposo(o)
        if n == "Piel":
            C["piel"](o)
        elif n.startswith("Ropa"):
            C["tela"](o, ropa_dir[v["ropa"][0]], v["ropa"][0])
        elif n == "Zapatos":
            C["tela"](o, ropa_dir[v["ropa"][1]], v["ropa"][1], zapato=True)
    C["ojos"](mallas["Ojos"])
    # El pelo se siembra en reposo; al posar, seguir_cabeza() le pasa la matriz de la cabeza.
    I = np.eye(4).T.ravel().tolist()
    C["TOMAS"].clear(); C["TOMAS"]["foto"] = dict(t=(0, 0))
    C["pelo"](mallas, {"reposo": {"head": I}, "cuadros": [{"huesos": {"head": I}}]}, v)
    bpy.data.node_groups["Pelo_con_la_cabeza"].animation_data_clear()
    arreglar_pelo(mallas)
    b = bpy.data.materials["Piel_cine"].node_tree.nodes["Principled BSDF"]  # menos brillo que en la película: aquí la luz es de día
    for nd in b.id_data.nodes:  # labios menos brillosos: el reflejo tapaba el color morado
        if nd.type == 'MATH' and nd.operation == 'MULTIPLY' and abs(nd.inputs[1].default_value - 0.14) < 1e-4:
            nd.inputs[1].default_value = -0.12
    b.inputs["Coat Weight"].default_value = 0.03; b.inputs["Specular IOR Level"].default_value = 0.36
    for n, o in mallas.items():
        suave(o)
        niveles = {"Piel": 2, "Zapatos": 1, "Dientes": 1, "Lengua": 1}.get(n, 2 if n.startswith("Ropa") else 0)
        if niveles:
            s = o.modifiers.new("Suave", 'SUBSURF'); s.levels = 0; s.render_levels = niveles
    rig.name = "Persona"
    for im in bpy.data.images:
        if not im.packed_file and im.has_data:
            im.pack()
    os.makedirs(os.path.dirname(BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
    print("PERSONA", round(os.path.getsize(BLEND) / 1e6), "MB")


def arreglar_pelo(mallas):
    """Para fotos de cerca: sin barba, cejas de vello más fino y sin los cabellos del cuello, que se separan al
    doblarlo, ni patilla sobre la mejilla."""
    bpy.data.objects.remove(bpy.data.objects["Barba"], do_unlink=True)
    ce = bpy.data.objects["Cejas_vello"].data
    for a in ce.attributes["radius"].data:
        a.value *= 0.5
    ojos = C["puntos_mundo"](mallas["Ojos"]).mean(0)
    ca = bpy.data.objects["Cabello"].data
    raiz = [ca.curves[i].points[0].position for i in range(len(ca.curves))]
    fuera = [i for i, p in enumerate(raiz) if (p.z < ojos[2] - 0.045 and p.y > ojos[1] + 0.075) or (p.z < ojos[2] - 0.015 and p.y < ojos[1] + 0.09)]
    ca.remove_curves(indices=fuera)
    print("CABELLOS quitados:", len(fuera))


def cortar_medias(o, ropa):
    """Las medias (el recuadro claro de la textura de los zapatos) atravesaban el pantalón: se quita lo que él tapa."""
    b = bmesh.new(); b.from_mesh(o.data); uv = b.loops.layers.uv.active
    MO = o.matrix_world; ruedo = min((ropa.matrix_world @ v.co).z for v in ropa.data.vertices)
    media = {l.vert for c in b.faces for l in c.loops if l[uv].uv.x > 0.76 and l[uv].uv.y < 0.16}
    fuera = [v for v in media if (MO @ v.co).z > ruedo + 0.06]
    print("MEDIAS", len(media), "vértices, quitados", len(fuera), "ruedo", round(ruedo, 3))
    bmesh.ops.delete(b, geom=fuera, context='VERTS'); b.to_mesh(o.data); b.free()


def seguir_cabeza(arm):
    b = arm.matrix_world @ arm.pose.bones["head"].matrix @ arm.data.bones["head"].matrix_local.inverted()
    gm = next(n for n in bpy.data.node_groups["Pelo_con_la_cabeza"].nodes if n.bl_idname == "FunctionNodeCombineMatrix")
    for k in range(16):
        gm.inputs[k].default_value = b[k % 4][k // 4]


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


def manga(malla, eje):
    """Manga que empieza en la muñeca y tapa el corte del antebrazo."""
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
    anillos = [(-0.060, 0.96), (-0.056, 0.99), (-0.03, 1.02), (0.0, 1.04), (0.012, 1.08), (0.03, 1.10), (0.07, 1.16), (0.13, 1.25), (0.30, 1.45)]
    for i, (s, k) in enumerate(anillos):
        for j in range(n):
            a = 2 * math.pi * j / n; r = radio * k * (1 + 0.018 * i * math.sin(3 * a + i) / 4)
            v.append(c + d * s + (u * math.cos(a) + w * math.sin(a)) * r)
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(anillos) - 1) for j in range(n)]
    me = bpy.data.meshes.new("Manga"); me.from_pydata(v, [], f)
    o = suave(objeto("Manga", me, tela_manga(), eje), nivel=1)
    o.modifiers.new("Grosor", 'SOLIDIFY').thickness = 0.0022


def tela_manga():
    """Tejido dorado (el de la marca), para distinguir a quien ayuda de la persona, que va de azul: hilos y pliegues."""
    m = material("Tela", (0.40, 0.235, 0.045), 0.88, Sheen_Weight=0.35, Sheen_Roughness=0.4)
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]; tc = nt.nodes.new("ShaderNodeTexCoord")
    ar = nt.nodes.new("ShaderNodeTexNoise"); ar.inputs["Scale"].default_value = 26; ar.inputs["Detail"].default_value = 4; ar.inputs["Distortion"].default_value = 1.4
    nt.links.new(tc.outputs["Object"], ar.inputs["Vector"])
    b1 = nt.nodes.new("ShaderNodeBump"); b1.inputs["Strength"].default_value = 0.8; b1.inputs["Distance"].default_value = 0.004
    nt.links.new(ar.outputs[0], b1.inputs["Height"])
    hilo = nt.nodes.new("ShaderNodeTexWave"); hilo.inputs["Scale"].default_value = 420; hilo.inputs["Distortion"].default_value = 1.0
    nt.links.new(tc.outputs["Object"], hilo.inputs["Vector"])
    b2 = nt.nodes.new("ShaderNodeBump"); b2.inputs["Strength"].default_value = 0.35; b2.inputs["Distance"].default_value = 0.0003
    nt.links.new(hilo.outputs[0], b2.inputs["Height"]); nt.links.new(b1.outputs[0], b2.inputs["Normal"]); nt.links.new(b2.outputs[0], b.inputs["Normal"])
    return m


def mano(ruta, embolo):
    """Mano con el dispositivo, colgados de un mismo vacío (punta de la boquilla en el origen, hacia -y)."""
    eje = bpy.data.objects.new("Mano", None); bpy.context.scene.collection.objects.link(eje)
    for o in cargar(ruta):
        if o.parent is None:
            o.parent = eje
        if o.type == 'MESH':
            manga(o, eje)
            reposo(o); C["piel"](o)
            suave(o); o.modifiers.new("Suave", 'SUBSURF').render_levels = 3
    dispositivo(embolo).parent = eje
    return eje


def persona(parpados=1.0, boca=0.0, cianosis=0.6):
    """La persona de persona.blend, acostada boca arriba. Devuelve el esqueleto y las mallas por nombre."""
    arm = bpy.data.objects["Persona"]
    mallas = {o.name.split(".")[0]: o for o in arm.children if o.type == 'MESH'}
    for o in mallas.values():
        for k in o.data.shape_keys.key_blocks if o.data.shape_keys else ():
            if k.name.startswith("eyeBlink"):
                k.value = parpados
            elif k.name == "jawOpen":
                k.value = boca
    nodos = bpy.data.materials["Piel_cine"].node_tree.nodes
    nodos["cianosis_valor"].outputs[0].default_value = cianosis
    for n in nodos:  # con luz de día, el morado de la película se veía como pintalabios: más oscuro y azulado
        for e in n.inputs if n.type == 'MIX' else ():
            if e.type == 'RGBA' and abs(e.default_value[0] - 0.115) < 1e-3 and abs(e.default_value[2] - 0.165) < 1e-3:
                e.default_value = (0.062, 0.060, 0.098, 1)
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


PECHO, HOMBROS = 22, 12  # grados: la espalda alta hacia atrás y los hombros hacia los pies


def acostar(arm, mallas, inclina, ladea=0.0):
    """Acostada sin fuerza: apoyan a la vez las nalgas, la espalda alta y la nuca, y los brazos quedan a los lados.
    `inclina`: grados de la cabeza (negativo = barbilla arriba, vías aéreas abiertas); `ladea`: grados que la cabeza cae
    hacia la cámara.
    De pie, la espalda alta de MakeHuman va encorvada. Si solo se dobla el cuello para llegar al piso, hace falta mucho giro
    (45°), la barbilla se mete en la camisa y el cuello baja desde los hombros: por eso primero se aplana la espalda."""
    Y, Z = Vector((0, 1, 0)), Vector((0, 0, 1))
    piel = mallas["Piel"]; ropa = next(o for n, o in mallas.items() if n.startswith("Ropa"))
    bajo = lambda pr, y0, y1: min(p.z for p in pr if y0 < p.y < y1)
    girar(arm, "chest", X, -PECHO)
    base = arm.pose.bones["spine_01"].matrix_basis.copy(); lo, hi = -5.0, 25.0
    for _ in range(8):  # la cintura se dobla hasta que la espalda alta y las nalgas quedan a la misma altura
        g = (lo + hi) / 2
        arm.pose.bones["spine_01"].matrix_basis = base; bpy.context.view_layer.update()
        girar(arm, "spine_01", X, g)
        pr = puntos(ropa); espalda = bajo(pr, 1.1, 1.45)
        lo, hi = (g, hi) if espalda < bajo(pr, 0.75, 1.05) else (lo, g)
    for l, s in (("L", 1), ("R", -1)):
        girar(arm, "clavicle_" + l.lower(), Z, -s * HOMBROS)
        MW = arm.matrix_world
        d = (MW @ arm.pose.bones["el" + l].head - MW @ arm.pose.bones["sh" + l].head).normalized()
        meta = Vector((s * 0.16, -0.98, -0.05)).normalized()
        girar(arm, "sh" + l, d.cross(meta).normalized(), math.degrees(d.angle(meta)))
        d = (MW @ arm.pose.bones["hand_" + l.lower()].head - MW @ arm.pose.bones["el" + l].head).normalized()
        meta = Vector((s * 0.10, -0.99, 0.03)).normalized()
        girar(arm, "el" + l, d.cross(meta).normalized(), math.degrees(d.angle(meta)))
    espalda = bajo(puntos(ropa), 1.1, 1.45)
    # El cuello se dobla hasta que la nuca llega al piso; la cabeza compensa para quedar con la inclinación pedida
    # (giro negativo alrededor de x: hacia atrás, con la barbilla arriba). Al ladearse, la mitad la gira el cuello.
    base = {n: arm.pose.bones[n].matrix_basis.copy() for n in ("neck", "head")}
    lo, hi = -10.0, 48.0
    for _ in range(9):
        a = (lo + hi) / 2
        for n, m in base.items():
            arm.pose.bones[n].matrix_basis = m
        bpy.context.view_layer.update()
        girar(arm, "neck", X, -a); girar(arm, "neck", Y, -ladea / 2)
        girar(arm, "head", X, inclina + PECHO - g + a); girar(arm, "head", Y, -ladea / 2)
        nuca = min(p.z for p in puntos(piel) if p.y > 1.52) - 0.004  # y el pelo aplastado
        lo, hi = (a, hi) if nuca > espalda + 0.008 else (lo, a)
    print("APOYO espalda", round(espalda, 3), "nalgas", round(bajo(puntos(ropa), 0.75, 1.05), 3), "nuca", round(nuca, 3), "cintura", round(g, 1), "cuello", round(a, 1))
    seguir_cabeza(arm)
    return piel, espalda + 0.013  # la carne y la ropa se aplanan contra el piso


def nariz(piel, arm):
    """Fosa nasal del lado de la cámara y los ejes de la cabeza: arriba (coronilla) y frente (hacia donde mira)."""
    b = arm.matrix_world @ arm.pose.bones["head"].matrix; r = b.to_3x3() @ (arm.matrix_world @ arm.data.bones["head"].matrix_local).to_3x3().inverted()
    arriba, frente = (r @ Vector((0, 1, 0))).normalized(), (r @ Vector((0, 0, 1))).normalized()
    cab = arm.matrix_world @ arm.pose.bones["head"].head
    lado = arriba.cross(frente)
    cara = [p for p in puntos(piel) if abs((p - cab).dot(lado)) < 0.012 and 0.0 < (p - cab).dot(arriba) < 0.13]
    punta = max(cara, key=lambda p: p.dot(frente))
    return punta - arriba * 0.006 - frente * 0.013 + L * 0.0075, arriba, frente


def escena():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = args.muestras; sc.cycles.use_denoising = True
    sc.cycles.use_adaptive_sampling = True; sc.cycles.max_bounces = 6
    if args.hilos:
        sc.render.threads_mode = 'FIXED'; sc.render.threads = args.hilos
    sc.render.resolution_x, sc.render.resolution_y = args.ancho, args.ancho * 3 // 4
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.cycles.adaptive_threshold = 0.015; sc.cycles.transparent_max_bounces = 16
    sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False; sc.cycles.sample_clamp_indirect = 6
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.color_mode = 'RGB'; sc.render.image_settings.quality = 86
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = 0.7
    w = bpy.data.worlds.new("Mundo"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (*FONDO, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.32
    sc.collection.objects.link(cam := bpy.data.objects.new("Camara", bpy.data.cameras.new("Camara"))); sc.camera = cam
    cam.data.clip_start = 0.01
    return sc, cam


def luz(pos, hacia, tam, w, color=(1, 1, 1)):
    l = bpy.data.lights.new("Luz", 'AREA'); l.size = tam; l.energy = w; l.color = color
    o = bpy.data.objects.new("Luz", l); bpy.context.scene.collection.objects.link(o)
    o.location = pos; o.rotation_euler = (Vector(hacia) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()


def camara(cam, pos, hacia, lente, giro=0.0, f=4.0, foco=None):
    """Como una cámara de fotos: enfoca `foco` (o adonde mira) y lo demás se desenfoca según el diafragma `f`."""
    d = cam.data.dof; d.use_dof = True; d.aperture_fstop = f; d.aperture_blades = 9
    d.focus_distance = (Vector(foco if foco is not None else hacia) - Vector(pos)).length
    cam.location = pos; cam.data.lens = lente
    cam.rotation_euler = ((Vector(hacia) - Vector(pos)).to_track_quat('-Z', 'Y').to_matrix() @ Matrix.Rotation(math.radians(giro), 3, 'Z')).to_euler()


def piso(z):
    """Piso de losetas claras, con juntas, manchas suaves y brillo desigual, y una pared lejos que queda desenfocada."""
    m = material("Loseta", (0.6, 0.6, 0.6), 0.35); nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    br = nt.nodes.new("ShaderNodeTexBrick"); br.offset = 0; br.squash = 1
    for k, v in dict(Scale=1.0, Mortar_Size=0.0022, Mortar_Smooth=0.4, Brick_Width=0.6, Row_Height=0.6).items():
        br.inputs[k.replace("_", " ")].default_value = v
    br.inputs["Color1"].default_value = (0.56, 0.55, 0.53, 1); br.inputs["Color2"].default_value = (0.52, 0.51, 0.49, 1); br.inputs["Mortar"].default_value = (0.24, 0.23, 0.22, 1)
    nt.links.new(tc.outputs["Object"], br.inputs["Vector"])
    n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 5; n.inputs["Detail"].default_value = 9; n.inputs["Roughness"].default_value = 0.65
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    gris = nt.nodes.new("ShaderNodeCombineColor")
    for i in range(3):
        nt.links.new(C["rango"](nt, n.outputs[0], 0.3, 0.7, 0.86, 1.08), gris.inputs[i])
    nt.links.new(C["mezcla"](nt, 1.0, br.outputs["Color"], gris.outputs[0], 'MULTIPLY'), b.inputs["Base Color"])
    nt.links.new(C["rango"](nt, n.outputs[0], 0.3, 0.7, 0.28, 0.5), b.inputs["Roughness"])
    bp = nt.nodes.new("ShaderNodeBump"); bp.invert = True; bp.inputs["Strength"].default_value = 0.6; bp.inputs["Distance"].default_value = 0.0015
    nt.links.new(br.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
    bpy.ops.mesh.primitive_plane_add(size=12, location=(0.17, 0.23, z)); bpy.context.active_object.data.materials.append(m)
    for pos, giro in (((3.2, 0, z + 2), (0, math.pi / 2, 0)), ((0, 4.2, z + 2), (math.pi / 2, 0, 0))):
        bpy.ops.mesh.primitive_plane_add(size=9, location=pos, rotation=giro); bpy.context.active_object.data.materials.append(material("Pared", (0.60, 0.64, 0.68), 0.8))


def fondo_estudio(color=(0.62, 0.68, 0.76)):
    """Fondo de estudio detrás de la mano: una pared lisa, lejos y desenfocada."""
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 1.6, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.active_object.data.materials.append(material("Fondo", color, 0.9))


def ojo(mallas, arriba, frente, pupila=0.00065):
    """Cambia el ojo derecho del modelo por uno de tamaño real: iris hundido con sus fibras, pupila puntiforme (1.3 mm de
    ancho), córnea que refracta y esclerótica con vasos. Devuelve su centro."""
    p = np.array([q for q in puntos(mallas["Ojos"]) if q.x < 0])
    A = np.c_[2 * p, np.ones(len(p))]; c = np.linalg.lstsq(A, (p ** 2).sum(1), rcond=None)[0]
    centro = Vector(c[:3]); R = math.sqrt(c[3] + centro.length_squared) * 0.965
    print("OJO radio", round(R * 1000, 2), "mm")
    mallas["Ojos"].hide_render = True
    r_iris = 0.0059; z_iris = math.sqrt(R * R - r_iris * r_iris)
    eje = bpy.data.objects.new("Ojo", None); bpy.context.scene.collection.objects.link(eje)
    x = arriba.cross(frente).normalized(); M = Matrix((x, frente.cross(x), frente)).transposed().to_4x4(); M.translation = centro; eje.matrix_world = M

    def esfera(nombre, perfil):  # perfil [(radio, z)] del centro del iris hacia atrás
        n = 96; v = [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z) for r, z in perfil for k in range(n)]
        f = [(i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n) for i in range(len(perfil) - 1) for k in range(n)]
        f.append(tuple(range(n)))
        me = bpy.data.meshes.new(nombre); me.from_pydata(v, [], f)
        return suave(objeto(nombre, me, None, eje))

    a0 = math.asin(r_iris / R)
    atras = [(R * math.sin(a), R * math.cos(a)) for a in np.linspace(a0, math.pi * 0.8, 60)]
    # Dentro: el iris es un disco hundido 0.6 mm, un poco levantado hacia la pupila.
    dentro = esfera("Ojo_dentro", [(r, z_iris - 0.0006 + 0.0003 * (1 - r / r_iris)) for r in np.linspace(0.00002, r_iris * 0.985, 40)] + atras)
    m, nt, b = C["nuevo"]("Ojo_dentro"); dentro.data.materials.append(m)
    nodo, mezcla, mate, rango = C["nodo"], C["mezcla"], C["mate"], C["rango"]
    tc = nt.nodes.new("ShaderNodeTexCoord"); se = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs["Object"], se.inputs[0])
    r = mate(nt, 'SQRT', mate(nt, 'ADD', mate(nt, 'MULTIPLY', se.outputs[0], se.outputs[0]), mate(nt, 'MULTIPLY', se.outputs[1], se.outputs[1])))
    ang = mate(nt, 'ARCTAN2', se.outputs[1], se.outputs[0])
    # Fibras: ruido muy estirado a lo largo del radio, sobre un círculo para que no se vea dónde cierra.
    ci = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(mate(nt, 'COSINE', ang), ci.inputs[0]); nt.links.new(mate(nt, 'SINE', ang), ci.inputs[1]); nt.links.new(mate(nt, 'MULTIPLY', r, 90.0), ci.inputs[2])
    fi = nodo(nt, "ShaderNodeTexNoise", Scale=26.0, Detail=6.0, Roughness=0.62, Distortion=0.35); nt.links.new(ci.outputs[0], fi.inputs["Vector"])
    fib = rango(nt, fi.outputs[0], 0.34, 0.66, 0, 1)
    iris = mezcla(nt, fib, (0.050, 0.019, 0.008, 1), (0.21, 0.085, 0.030, 1))
    iris = mezcla(nt, rango(nt, r, 0.0009, 0.0027, 0.55, 0.0), iris, (0.27, 0.115, 0.04, 1))  # collarete más claro
    iris = mezcla(nt, rango(nt, r, r_iris * 0.78, r_iris * 0.99, 0, 0.92), iris, (0.012, 0.008, 0.007, 1))  # anillo limbal
    borde = mate(nt, 'ADD', r, mate(nt, 'MULTIPLY', mate(nt, 'SUBTRACT', fi.outputs[0], 0.5), 0.00012))
    iris = mezcla(nt, rango(nt, borde, pupila, pupila + 0.00012, 1, 0), iris, (0.0015, 0.0012, 0.0012, 1))
    ve = nodo(nt, "ShaderNodeTexNoise", Scale=330.0, Detail=5.0, Distortion=2.2); nt.links.new(tc.outputs["Object"], ve.inputs["Vector"])
    vena = mate(nt, 'SUBTRACT', 1.0, rango(nt, mate(nt, 'ABSOLUTE', mate(nt, 'SUBTRACT', ve.outputs[0], 0.5)), 0.0, 0.03, 0, 1))
    blanco = mezcla(nt, mate(nt, 'MULTIPLY', vena, rango(nt, r, 0.0066, 0.0115, 0.0, 0.40)), (0.40, 0.355, 0.325, 1), (0.36, 0.11, 0.09, 1))
    blanco = mezcla(nt, rango(nt, r, 0.0070, 0.0125, 0, 0.6), blanco, (0.40, 0.22, 0.18, 1))
    # Sombra de los párpados y las pestañas: el blanco del ojo nunca se ve plano.
    somb = nt.nodes.new("ShaderNodeCombineColor"); ab = mate(nt, 'MINIMUM', rango(nt, se.outputs[1], 0.0005, 0.0062, 1.0, 0.42), rango(nt, mate(nt, 'ABSOLUTE', se.outputs[0]), 0.0085, 0.0135, 1.0, 0.55))
    for i in range(3):
        nt.links.new(ab, somb.inputs[i])
    blanco = mezcla(nt, 1.0, blanco, somb.outputs[0], 'MULTIPLY')
    nt.links.new(mezcla(nt, rango(nt, r, r_iris * 0.95, r_iris * 1.09, 0, 1), iris, blanco), b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.55; b.inputs["Subsurface Weight"].default_value = 0.12; b.inputs["Subsurface Scale"].default_value = 0.0015
    b.inputs["Specular IOR Level"].default_value = 0.2
    bp = nodo(nt, "ShaderNodeBump", Strength=0.5, Distance=0.00015); nt.links.new(fib, bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
    # Fuera: la córnea (más curva que el resto) y la película de lágrima.
    Rc = 0.0079; R1 = R + 0.00012; rl = 0.0063; zl = math.sqrt(R1 * R1 - rl * rl); h = zl - math.sqrt(Rc * Rc - rl * rl)
    cornea = [(q, h + math.sqrt(Rc * Rc - q * q)) for q in np.linspace(0.00002, rl, 40)]
    fuera = esfera("Ojo_fuera", cornea + [(R1 * math.sin(a), R1 * math.cos(a)) for a in np.linspace(math.asin(rl / R1) + 0.02, math.pi * 0.8, 60)])
    m = bpy.data.materials.new("Cornea"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); fuera.data.materials.append(m)
    s = nt.nodes.new("ShaderNodeOutputMaterial"); g = nt.nodes.new("ShaderNodeBsdfGlass"); g.inputs["IOR"].default_value = 1.376; g.inputs["Roughness"].default_value = 0.0
    tr = nt.nodes.new("ShaderNodeBsdfTransparent"); lp = nt.nodes.new("ShaderNodeLightPath"); mx = nt.nodes.new("ShaderNodeMixShader")
    # Los rayos de sombra pasan sin refractarse; si no, el iris quedaría a oscuras.
    nt.links.new(mate(nt, 'MAXIMUM', lp.outputs["Is Shadow Ray"], lp.outputs["Is Diffuse Ray"]), mx.inputs[0]); nt.links.new(g.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], s.inputs[0])
    return centro


def mano_en_hombro(mallas, donde, desde):
    """La mano derecha de quien ayuda, apoyada en el hombro: la palma toca la ropa y cada dedo se dobla hasta tocarla.
    `donde`: punto cercano al hombro; `desde`: de dónde viene el antebrazo."""
    ropa = next(o for n, o in mallas.items() if n.startswith("Ropa"))
    dg = bpy.context.evaluated_depsgraph_get(); arbol = BVHTree.FromObject(ropa, dg); MR = ropa.matrix_world; MRi = MR.inverted()
    def cerca(p):  # punto de la ropa más cercano y su normal, en el mundo
        q, n, _, _ = arbol.find_nearest(MRi @ p)
        return MR @ q, (MR.to_3x3() @ n).normalized()
    nuevos = cargar(args.ayuda)
    arm = next(o for o in nuevos if o.type == 'ARMATURE'); pb = arm.pose.bones
    piel = next(o for o in nuevos if o.type == 'MESH' and o.name.startswith("Piel"))
    for o in nuevos:
        if o not in (arm, piel):
            bpy.data.objects.remove(o, do_unlink=True)
    MW = arm.matrix_world.copy()
    w = lambda n: MW @ pb[n].head
    dedos = ("index", "middle", "ring", "pinky")
    # Ejes de la mano en reposo: hacia los dedos, a lo ancho y la normal del dorso.
    fd = (w("middle_01_r") - w("hand_r")).normalized(); an = (w("index_01_r") - w("pinky_01_r")); an = (an - fd * an.dot(fd)).normalized()
    dorso = fd.cross(an).normalized()
    pulgar = w("thumb_03_r") - w("hand_r")
    if dorso.dot(pulgar) > 0:  # el pulgar queda hacia la palma
        dorso = -dorso
    palma = (w("middle_01_r") + w("hand_r")) / 2
    p, n = cerca(Vector(donde))
    if n.z < 0:
        n = -n
    ade = (Vector(donde) - Vector(desde)); ade = (ade - n * ade.dot(n)).normalized()
    B = Matrix((fd, an, dorso)).transposed(); lado = 1 if B.determinant() > 0 else -1
    F = Matrix((ade, n.cross(ade) * lado, n)).transposed()
    G = (F @ B.inverted()).to_4x4()
    grosor = 0.016
    arm.matrix_world = Matrix.Translation(p + n * grosor) @ G @ Matrix.Translation(-palma) @ MW
    bpy.context.view_layer.update()
    ancho = (G.to_3x3() @ an).normalized()
    gr = {g.index: g.name for g in piel.vertex_groups}
    duenos = {}
    for v in piel.data.vertices:
        if v.groups:
            duenos.setdefault(gr[max(v.groups, key=lambda g: g.weight).group], []).append(v.index)
    def hueco(nombres):  # distancia de esa parte a la ropa (negativa si entra)
        e = piel.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.data; ME = e.matrix_world; h = 1.0
        for nm in nombres:
            for i in duenos.get(nm, ()):
                q = ME @ me.vertices[i].co; c, nn = cerca(q)
                if nn.dot(n) < -0.2:
                    nn = -nn
                h = min(h, (q - c).dot(nn))
        return h
    # Baja la palma hasta que toca.
    for _ in range(8):
        h = hueco(["hand_r"]); arm.matrix_world = Matrix.Translation(-n * (h + 0.001)) @ arm.matrix_world; bpy.context.view_layer.update()
        if abs(h + 0.001) < 0.0005:
            break
    # En reposo los dedos vienen muy abiertos: se juntan hacia el del medio.
    fw = lambda d: (arm.matrix_world @ pb[f"{d}_03_r"].tail - arm.matrix_world @ pb[f"{d}_01_r"].head)
    medio = fw("middle"); medio = medio - n * medio.dot(n)
    for d in ("index", "ring", "pinky"):
        q = fw(d); q = q - n * q.dot(n); eje = q.cross(medio)
        if eje.length > 1e-9:
            girar(arm, f"{d}_01_r", eje.normalized(), math.degrees(q.angle(medio)) * 0.7)
    for d in (*dedos, "thumb"):
        for j in (1, 2, 3):
            hu = f"{d}_0{j}_r"; resto = [f"{d}_0{k}_r" for k in range(j, 4)]
            largo = (arm.matrix_world.to_3x3() @ (pb[f"{d}_03_r"].tail - pb[hu].head)).normalized()
            eje = largo.cross(-n).normalized(); signo = 1  # girar así baja la punta hacia la ropa
            tope = {1: 45, 2: 40, 3: 25}[j] if d != "thumb" else 14
            a = 0
            while a < tope and hueco(resto) > 0.0008:
                girar(arm, hu, eje, signo * 3); a += 3
            while a > -30 and hueco(resto) < -0.0015:
                girar(arm, hu, eje, -signo * 3); a -= 3
    print("MANO palma", round(hueco(["hand_r"]) * 1000, 1), "mm; dedos", {d: round(hueco([f"{d}_03_r"]) * 1000, 1) for d in (*dedos, "thumb")})
    # Solo la mano y un poco del antebrazo, con su manga.
    reposo(piel)
    e = piel.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = bpy.data.meshes.new_from_object(e); me.transform(piel.matrix_world)
    muneca, codo = arm.matrix_world @ pb["hand_r"].head, arm.matrix_world @ pb["elR"].head; br = (codo - muneca).normalized()
    b = bmesh.new(); b.from_mesh(me)
    capa = b.verts.layers.deform.active; suyos = {i for i, nm in gr.items() if re.search(r"^(hand|index|middle|ring|pinky|thumb).*_r$|^elR$", nm)}
    bmesh.ops.delete(b, geom=[v for v in b.verts if sum(x for i, x in v[capa].items() if i in suyos) < 0.5], context='VERTS')
    bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=muneca + br * 0.055, plane_no=br, clear_outer=True)
    b.to_mesh(me); b.free()
    o = objeto("Mano_ayuda", me, None); me.materials.clear(); me.materials.append(piel.data.materials[0])
    bpy.data.objects.remove(piel, do_unlink=True); bpy.data.objects.remove(arm, do_unlink=True)
    C["piel"](o); manga(o, None); suave(o); o.modifiers.new("Suave", 'SUBSURF').render_levels = 3
    return p


def colocar(eje, punta, hacia, arriba_mano):
    """Pone la mano con la boquilla apuntando a `hacia` y la palma (el +z de la malla) hacia `arriba_mano`."""
    y = -hacia.normalized(); z = (arriba_mano - y * arriba_mano.dot(y)).normalized(); x = y.cross(z)
    M = Matrix((x, y, z)).transposed().to_4x4(); M.translation = punta
    eje.matrix_world = M


if args.armar:
    armar()
    raise SystemExit(0)

for paso in solo:
    if paso in ("dedos", "empaque"):
        bpy.ops.wm.read_homefile(use_empty=True)
    else:
        bpy.ops.wm.open_mainfile(filepath=BLEND)
    sc, cam = escena()
    if paso == "dedos":
        m = mano(args.mano, 0.075)
        # Boquilla hacia arriba, vista del lado de las puntas de los dedos, como en el folleto.
        colocar(m, Vector((0, 0, 0.09)), Vector((0, 0, 1)), Vector((-0.35, 1, 0)))
        camara(cam, (0.17, -0.60, 0.13), (-0.012, 0, 0.026), 108, f=8, foco=(0.0, -0.02, 0.05))
        luz((-0.6, -0.5, 0.7), (0, 0, 0), 0.6, 9, (1, 0.95, 0.88)); luz((0.9, -0.3, 0.2), (0, 0, 0), 0.8, 2.2, (0.82, 0.9, 1)); luz((0.3, 0.7, 0.6), (0, 0, 0), 0.4, 7)
        luz((-1.2, 0.6, 1.2), (0.4, 1.6, 0), 1.0, 22)
        fondo_estudio()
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
        camara(cam, (0.05, -0.42, 0.40), (-0.004, 0.012, 0.022), 80, f=5.6, foco=(0.03, -0.04, 0.01))
        luz((-0.6, 0.3, 0.6), (0, 0, 0), 0.45, 8, (1, 0.95, 0.88)); luz((0.7, -0.3, 0.5), (0, 0, 0), 0.7, 2.0, (0.82, 0.9, 1))
        piso(0)
    else:
        ojo_abierto = paso == "triada_pupilas"
        arm, mallas = persona(0.0 if ojo_abierto else 1.0, 0.16 if paso == "triada_respiracion" else 0.05, {"triada_respiracion": 0.62, "triada_pupilas": 0.25, "cianosis": 1.0}.get(paso, 0.45))
        piel, suelo = acostar(arm, mallas, {"via_aerea": -30, "introducir": -30, "presionar": -30}.get(paso, -10), {"triada_conciencia": 26, "cianosis": 16}.get(paso, 0))
        piso(suelo)
        nar, arriba, frente = nariz(piel, arm)
        cab = nar - frente * 0.06
        calido, frio = (1, 0.94, 0.86), (0.80, 0.89, 1)
        if paso == "boca_arriba":
            camara(cam, (-2.5, 0.35, 1.75), (0.0, 0.88, -0.03), 56, f=4)
            luz((1.6, 2.6, 2.2), (0, 0.9, 0), 1.3, 130, calido); luz((-2.2, -0.4, 2.2), (0, 0.9, 0), 2.0, 45, frio)
        else:
            if ojo_abierto:
                pi = bpy.data.materials["Piel_cine"].node_tree.nodes  # tan de cerca, los poros de la película parecen gotas
                next(n for n in pi if n.type == 'BUMP').inputs["Strength"].default_value = 0.28
                pi["Principled BSDF"].inputs["Coat Weight"].default_value = 0
                mira = (frente + L * 0.10 - arriba * 0.10).normalized()  # el ojo queda hacia la cámara
                c = ojo(mallas, arriba, mira)
                baja = arriba * 0.004  # menos ceja
                camara(cam, tuple(c + mira * 0.30 - baja), tuple(c - baja), 172, f=11, foco=tuple(c + mira * 0.0145))
                # La cámara mira hacia abajo: se orienta con la coronilla arriba.
                z = mira; x = arriba.cross(z).normalized()
                cam.rotation_euler = Matrix((x, z.cross(x), z)).transposed().to_euler()
                luz(tuple(c + frente * 0.50 + L * 0.30 + arriba * 0.13), tuple(c), 0.16, 3.0, (1, 0.97, 0.93)); luz(tuple(c + frente * 0.3 - L * 0.6 - arriba * 0.1), tuple(c), 0.5, 2.5, frio)
            elif paso == "triada_respiracion":
                # Desde el lado y un poco del pie: labios morados delante y el pecho, que apenas sube.
                camara(cam, tuple(cab + L * 0.80 + Vector((0, 0.10, 0.17))), tuple(cab + Vector((0, -0.055, -0.005))), 62, f=3.2, foco=tuple(nar - arriba * 0.03 + L * 0.02))
            elif paso == "triada_conciencia":
                hombro = arm.matrix_world @ arm.pose.bones["shR"].head
                donde = hombro + Vector((-0.050, -0.005, 0.07))
                mano_en_hombro(mallas, donde, donde + Vector((-0.30, -0.34, 0.24)))
                camara(cam, tuple(cab + Vector((-0.78, -0.10, 0.66))), tuple(cab + Vector((-0.03, -0.140, -0.02))), 54, f=4.5, foco=tuple(cab + L * 0.05))
            elif paso == "cianosis":  # de cerca: los labios morados y la piel azulada alrededor
                nt = bpy.data.materials["Piel_cine"].node_tree
                next(n for n in nt.nodes if n.type == 'MATH' and abs(n.inputs[1].default_value - 0.38) < 1e-4).inputs[1].default_value = 0.90
                next(e for n in nt.nodes if n.type == 'MIX' for e in n.inputs if e.type == 'RGBA' and abs(e.default_value[2] - 0.78) < 1e-3).default_value = (0.42, 0.53, 0.74, 1)
                next(n for n in nt.nodes if n.type == 'BUMP').inputs["Strength"].default_value = 0.35
                boca = nar - arriba * 0.030
                camara(cam, tuple(boca + frente * 0.40 + L * 0.36 - arriba * 0.10), tuple(boca + arriba * 0.016 - frente * 0.012), 104, f=5.6, foco=tuple(boca + frente * 0.012))
            elif paso == "via_aerea":
                camara(cam, tuple(cab + L * 0.95 + Vector((0, -0.10, 0.18))), tuple(cab + Vector((0, -0.065, -0.035))), 70, f=4)
            else:
                hacia = (arriba * 0.80 - frente * 0.60).normalized()
                m = mano(args.mano if paso == "introducir" else args.mano_presiona, 0.075 if paso == "introducir" else 0.068)
                colocar(m, nar + hacia * 0.017, hacia, frente * 0.9 - L * 0.55 + arriba * 0.3)
                camara(cam, tuple(nar + L * 0.60 - arriba * 0.16 + frente * 0.14), tuple(nar - arriba * 0.020 + frente * 0.022), 78, f=5.6, foco=tuple(nar + L * 0.02))
            if not ojo_abierto:  # ventana del otro lado de la persona, relleno frío desde la cámara
                luz(tuple(cab + Vector((0.9, 0.35, 0.95))), tuple(cab), 0.7, 24, calido); luz(tuple(cab + Vector((-0.9, -0.7, 0.9))), tuple(cab), 1.2, 9, (0.90, 0.95, 1))
    sc.render.filepath = os.path.join(os.path.abspath(args.out), f"naloxona_{paso}.webp")
    bpy.ops.render.render(write_still=True)
    print("IMAGEN", paso, round(os.path.getsize(sc.render.filepath) / 1024), "KB")
