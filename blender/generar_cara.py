"""
Genera los controles de la cara: un solo archivo para las nueve personas, con las unidades faciales de MPFB (ARKit, inspiradas
en FACS; "Faceunits 01" de Mika Suominen, CC0) juntadas en los pocos movimientos que usa el simulador.

Todas las personas salen de la misma malla de MakeHuman, con el mismo mapa UV. Así que basta con guardar cuánto se mueve cada
punto de la cara y en qué lugar de la textura está: src/cara.js se lo pasa a la piel, las cejas y las pestañas de cada
persona al cargarla. Guardarlo en cada personaje pesaría nueve veces más y habría que generarlos otra vez.

Uso:
    blender --background --python blender/generar_cara.py -- --out modelos/cara.glb
Después, `npm run comprimir`.

Necesita la extensión MPFB y el paquete "Faceunits 01" cargado en MPFB (los mismos de generar_personajes_mpfb.py).
"""
import bpy, sys, os, argparse
import numpy as np
try:
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.faceservice import FaceService
except ImportError:
    raise SystemExit("Falta la extensión MPFB en este Blender (ver blender/generar_personajes_mpfb.py).")

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="modelos/cara.glb")
args = ap.parse_args(argv)

# Cada control junta unidades de ARKit con su peso. Los dos lados no pesan igual: una cara de verdad no es simétrica.
def dos(unidad, izq, der=None):
    return {f"{unidad}Left": izq, f"{unidad}Right": izq * 0.88 if der is None else der}
CONTROLES = {
    "cejasBajan": dos("browDown", 1.0),
    "cejasSuben": {"browInnerUp": 1.0},
    "cejaDuda": {"browOuterUpLeft": 1.0, "browDownRight": 0.45},
    "aprieta": {**dos("eyeSquint", 1.0), **dos("cheekSquint", 0.55)},
    "susto": {**dos("eyeWide", 1.0, 1.0), **dos("mouthStretch", 0.55)},
    "nariz": {**dos("noseSneer", 1.0), **dos("mouthUpperUp", 0.3)},
    "sonrie": {**dos("mouthSmile", 1.0), **dos("cheekSquint", 0.3), **dos("mouthDimple", 0.25)},
    "bocaBaja": {**dos("mouthFrown", 1.0), "mouthShrugLower": 0.4},
    "bocaAprieta": {**dos("mouthPress", 1.0), "mouthRollLower": 0.3, "mouthRollUpper": 0.2},
    "miraAbajo": dos("eyeLookDown", 1.0, 1.0),
}
MINIMO = 2e-5  # metros: lo que se mueve menos no se guarda

bpy.ops.wm.read_homefile(use_empty=True)
cuerpo = HumanService.create_human()
FaceService.load_targets(cuerpo, load_microsoft_visemes=False, load_meta_visemes=False, load_arkit_faceunits=True)
claves = cuerpo.data.shape_keys.key_blocks
n = len(cuerpo.data.vertices)


def puntos(kb):
    co = np.empty(n * 3, dtype=np.float32); kb.data.foreach_get("co", co)
    return co.reshape(-1, 3)


base = puntos(claves["Basis"])
faltan = sorted({u for c in CONTROLES.values() for u in c if u not in claves})
if faltan:
    raise SystemExit(f"Faltan unidades faciales en MPFB: {', '.join(faltan)}. Carga el paquete CC0 'Faceunits 01'.")
mueve = {nombre: sum((puntos(claves[u]) - base) * peso for u, peso in c.items()) for nombre, c in CONTROLES.items()}
# Solo la piel: las mallas de ayuda de MakeHuman (para la ropa, los dientes o las pestañas) quedan fuera.
grupo = cuerpo.vertex_groups["body"].index
piel = np.array([any(g.group == grupo for g in v.groups) for v in cuerpo.data.vertices])
usa = piel & (np.max([np.linalg.norm(m, axis=1) for m in mueve.values()], axis=0) > MINIMO)

# Un punto por cada lugar de la textura (en las costuras del mapa UV, un vértice tiene más de uno).
uv = cuerpo.data.uv_layers.active.data
lugares, caras = {}, []
for p in cuerpo.data.polygons:
    if not all(usa[v] for v in p.vertices):
        continue
    esquinas = []
    for li in p.loop_indices:
        v = cuerpo.data.loops[li].vertex_index
        k = (v, round(uv[li].uv.x, 6), round(uv[li].uv.y, 6))
        esquinas.append(lugares.setdefault(k, len(lugares)))
    caras.append(esquinas)
quien = np.array([k[0] for k in lugares]); mapa = [(k[1], k[2]) for k in lugares]

me = bpy.data.meshes.new("Cara")
me.from_pydata([tuple(x) for x in base[quien]], [], caras)
capa = me.uv_layers.new(name="UVMap")
for p in me.polygons:
    for li in p.loop_indices:
        capa.data[li].uv = mapa[me.loops[li].vertex_index]
ob = bpy.data.objects.new("Cara", me)
bpy.context.scene.collection.objects.link(ob)
ob.shape_key_add(name="Basis")
for nombre, m in mueve.items():
    kb = ob.shape_key_add(name=nombre)
    kb.data.foreach_set("co", (base[quien] + m[quien]).ravel())
    print(f"CONTROL {nombre}: mueve hasta {np.linalg.norm(m[quien], axis=1).max() * 1000:.1f} mm")
print(f"CARA: {len(lugares)} puntos, {len(caras)} caras, {len(CONTROLES)} controles")

bpy.ops.object.select_all(action='DESELECT')
ob.select_set(True); bpy.context.view_layer.objects.active = ob
os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(args.out), export_format='GLB', use_selection=True, export_morph=True,
                          export_morph_normal=False, export_normals=False, export_materials='NONE', export_animations=False)
print("GUARDADO", args.out, os.path.getsize(args.out), "bytes")
