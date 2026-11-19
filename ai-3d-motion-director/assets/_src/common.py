"""Blender 5.2용 공통 제작·GLB 내보내기·중립 미리보기. 외부 패키지는 쓰지 않는다."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import random
import struct
import sys

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
TEX = ROOT / "_tex"


def setup(description):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--out", required=True)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--preview")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    args.out = Path(args.out).resolve()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1
    return args, random.Random(args.seed)


def material(name, color, roughness=0.6, metallic=0, coat=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Coat Weight"].default_value = coat
    m.diffuse_color = (*color, 1)
    return m


def image_node(m, path, noncolor=False):
    node = m.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = bpy.data.images.load(str(path), check_existing=True)
    if noncolor:
        node.image.colorspace_settings.name = "Non-Color"
    node.image.pack()
    return node


def photo_material(name, texture_set):
    m = material(name, (1, 1, 1), 0.9)
    if texture_set == "Concrete049":
        m["box_uv_tile"] = 2.0
    nodes, links = m.node_tree.nodes, m.node_tree.links
    p = nodes.get("Principled BSDF")
    for suffix, socket in [("Color", "Base Color"), ("Roughness", "Roughness")]:
        t = image_node(m, TEX / texture_set / f"{texture_set}_{suffix}.jpg", suffix != "Color")
        links.new(t.outputs["Color"], p.inputs[socket])
    normal = image_node(m, TEX / texture_set / f"{texture_set}_NormalGL.jpg", True)
    n = nodes.new("ShaderNodeNormalMap")
    n.inputs["Strength"].default_value = 0.65
    links.new(normal.outputs["Color"], n.inputs["Color"])
    links.new(n.outputs["Normal"], p.inputs["Normal"])
    # glTF의 공식 occlusion 입력 그룹을 써서 AO도 내장한다.
    ao = image_node(m, TEX / texture_set / f"{texture_set}_AmbientOcclusion.jpg", True)
    group = bpy.data.node_groups.get("glTF Material Output")
    if group is None:
        group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        group.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    output = nodes.new("ShaderNodeGroup")
    output.node_tree = group
    links.new(ao.outputs["Color"], output.inputs["Occlusion"])
    return m


def mesh(name, vertices, faces, mat, uv=None, colors=None, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    mats = mat if isinstance(mat, list) else [mat]
    for m in mats:
        data.materials.append(m)
    if uv:
        layer = data.uv_layers.new(name="UVMap")
        for loop in data.loops:
            layer.data[loop.index].uv = uv[loop.vertex_index]
    if colors:
        layer = data.color_attributes.new(name="CanopyShade", type="FLOAT_COLOR", domain="POINT")
        data.color_attributes.active_color = layer
        for i, c in enumerate(colors):
            layer.data[i].color = (*c, 1)
    for p in data.polygons:
        p.use_smooth = smooth
    return obj


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def apply(obj, modifier):
    activate(obj)
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def box_uv(obj, tile=2):
    data = obj.data
    layer = data.uv_layers.active or data.uv_layers.new(name="UVMap")
    for p in data.polygons:
        axis = max(range(3), key=lambda i: abs(p.normal[i]))
        axes = [(1, 2), (0, 2), (0, 1)][axis]
        for li in p.loop_indices:
            v = obj.matrix_world @ data.vertices[data.loops[li].vertex_index].co
            layer.data[li].uv = (v[axes[0]] / tile, v[axes[1]] / tile)


def block(name, loc, size, mat, bevel=0.03, uv=False):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("모서리 모따기", "BEVEL")
        mod.width, mod.segments = bevel, 3
        apply(obj, mod)
        mod = obj.modifiers.new("면 법선", "WEIGHTED_NORMAL")
        apply(obj, mod)
    if uv:
        box_uv(obj)
    else:
        # 무텍스처 금속에는 bevel 연산이 보간한 불필요한 기본 UV를 내보내지 않는다.
        for layer in list(obj.data.uv_layers):
            obj.data.uv_layers.remove(layer)
    return obj


def tube(name, points, radii, mat, sides=10, uv_scale=0.7):
    points = [Vector(p) for p in points]
    verts, faces, uvs = [], [], []
    length = 0
    for j, (p, radius) in enumerate(zip(points, radii)):
        if j:
            length += (p - points[j - 1]).length
        tangent = (points[min(j + 1, len(points) - 1)] - points[max(0, j - 1)]).normalized()
        a = tangent.cross(Vector((0, 1, 0)))
        if a.length < 0.05:
            a = tangent.cross(Vector((1, 0, 0)))
        a.normalize()
        b = tangent.cross(a).normalized()
        for k in range(sides + 1):
            angle = math.tau * k / sides
            verts.append(p + radius * (a * math.cos(angle) + b * math.sin(angle)))
            uvs.append((k / sides, length / uv_scale))
        if j:
            for k in range(sides):
                t = j * (sides + 1) + k
                faces.append((t - sides - 1, t - sides, t + 1, t))
    faces.extend([tuple(reversed(range(sides))), tuple((len(points) - 1) * (sides + 1) + k for k in range(sides))])
    return mesh(name, verts, faces, mat, uvs)


def ellipsoid(name, loc, scale, mat, segments=20, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def merge_by_material():
    objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for obj in objects:
        for mod in list(obj.modifiers):
            apply(obj, mod)
    groups = {}
    for obj in objects:
        key = tuple(m.name for m in obj.data.materials)
        groups.setdefault(key, []).append(obj)
    merged = []
    for group in groups.values():
        if len(group) == 1:
            merged.append(group[0])
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for obj in group:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = group[0]
        bpy.ops.object.join()
        obj = bpy.context.object
        bpy.context.scene.cursor.location = (0, 0, 0)
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
        merged.append(obj)
    return merged


def glb_stats(path):
    data = path.read_bytes()
    assert data[:4] == b"glTF", "GLB 헤더가 올바르지 않습니다."
    size, kind = struct.unpack_from("<II", data, 12)
    assert kind == 0x4E4F534A
    doc = json.loads(data[20:20 + size])
    triangles = sum(doc["accessors"][p["indices"]]["count"] // 3 for m in doc["meshes"] for p in m["primitives"])
    assert all("uri" not in i for i in doc.get("images", [])), "텍스처가 GLB에 내장되지 않았습니다."
    return doc, triangles


def measured_size(path, doc):
    """내보낸 GLB의 실제 정점과 노드 변환으로 +Y 기준 경계를 잰다."""
    data = path.read_bytes()
    json_size = struct.unpack_from("<I", data, 12)[0]
    binary = data[28 + json_size:]
    points = []

    def visit(index, parent):
        node = doc["nodes"][index]
        from mathutils import Matrix, Quaternion
        if "matrix" in node:
            matrix = Matrix(np.array(node["matrix"]).reshape(4, 4).T.tolist())
        else:
            x, y, z, w = node.get("rotation", [0, 0, 0, 1])
            matrix = Matrix.LocRotScale(Vector(node.get("translation", [0, 0, 0])),
                                       Quaternion((w, x, y, z)), Vector(node.get("scale", [1, 1, 1])))
        world = parent @ np.array(matrix)
        if "mesh" in node:
            for primitive in doc["meshes"][node["mesh"]]["primitives"]:
                accessor = doc["accessors"][primitive["attributes"]["POSITION"]]
                view = doc["bufferViews"][accessor["bufferView"]]
                assert accessor["componentType"] == 5126
                vertices = np.ndarray((accessor["count"], 3), dtype="<f4", buffer=binary,
                                      offset=view.get("byteOffset", 0) + accessor.get("byteOffset", 0),
                                      strides=(view.get("byteStride", 12), 4))
                points.append(vertices @ world[:3, :3].T + world[:3, 3])
        for child in node.get("children", []):
            visit(child, world)

    for index in doc["scenes"][doc.get("scene", 0)]["nodes"]:
        visit(index, np.eye(4))
    points = np.concatenate(points)
    low, high = points.min(axis=0), points.max(axis=0)
    assert abs(low[1]) < 1e-4 and abs(low[0] + high[0]) < 1e-4 and abs(low[2] + high[2]) < 1e-4, "원점이 바닥 중심이 아닙니다."
    return dict(zip(["x", "y", "z"], (high - low).tolist()))


def finish(args, textures=(), extra=None, triangle_limit=None):
    objects = merge_by_material()
    bpy.context.view_layer.update()
    corners = [obj.matrix_world @ v.co for obj in objects for v in obj.data.vertices]
    low = Vector(tuple(min(v[i] for v in corners) for i in range(3)))
    high = Vector(tuple(max(v[i] for v in corners) for i in range(3)))
    offset = Vector(((low.x + high.x) / 2, (low.y + high.y) / 2, low.z))
    for obj in objects:
        obj.location -= offset
    low -= offset
    high -= offset
    bpy.context.view_layer.update()
    for obj in objects:
        if any(m.get("box_uv_tile") for m in obj.data.materials):
            # 합치기 이후의 확정된 좌표에서 UV를 다시 계산해 병렬 bevel 보간 오차를 없앤다.
            box_uv(obj, 2)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    kwargs = dict(filepath=str(args.out), export_format="GLB", use_selection=True,
                  export_yup=True, export_apply=True, export_materials="EXPORT",
                  export_texcoords=True, export_normals=True, export_animations=False,
                  export_cameras=False, export_lights=False, export_image_format="JPEG",
                  export_jpeg_quality=85)
    bpy.ops.export_scene.gltf(**kwargs)
    doc, triangles = glb_stats(args.out)
    assert triangles > 0
    if triangle_limit:
        assert triangles <= triangle_limit, f"삼각형 예산 초과: {triangles}"
    assert args.out.stat().st_size <= 4_000_000, "모델이 4MB를 넘습니다."
    metadata = args.out.parent / "asset.json"
    stats = json.loads(metadata.read_text(encoding="utf-8"))
    stats.update(size=measured_size(args.out, doc), triangles=triangles,
                 materials=len(doc.get("materials", [])), fileBytes=args.out.stat().st_size,
                 alpha="mask" if any(m.get("alphaMode") == "MASK" for m in doc.get("materials", [])) else "none",
                 sha256=hashlib.sha256(args.out.read_bytes()).hexdigest())
    stats["source"].update(blender=bpy.app.version_string, args=f"--seed {args.seed}")
    metadata.write_text(json.dumps(stats, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("[측정] " + json.dumps({k: stats[k] for k in ["id", "size", "triangles", "fileBytes"]}, ensure_ascii=False), flush=True)
    if args.preview:
        preview(args.preview, low, high, stats["kind"] == "person")
        assert Path(args.preview).stat().st_size <= 200_000, "미리보기가 200KB를 넘습니다."
    return doc, stats


def preview(path, low, high, person=False):
    scene = bpy.context.scene
    # EEVEE는 동적 enum에 표시되지 않는 설치본도 있으므로 실제 엔진 이름을 직접 지정한다.
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = 480, 360
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.compression = 100
    scene.render.film_transparent = False
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (0.65, 0.72, 0.82, 1)
    scene.world.node_tree.nodes.get("Background").inputs["Strength"].default_value = 0.65
    floor = material("미리보기 회색 바닥", (0.27, 0.29, 0.31), 0.95)
    center, size = (high + low) * 0.5, high - low
    block("미리보기 바닥", (0, 0, -0.045), (max(size) * 200, max(size) * 200, 0.06), floor, 0)
    bpy.ops.object.light_add(type="SUN", location=(5, -8, 12))
    sun = bpy.context.object
    sun.data.energy, sun.data.angle = 2.2, math.radians(8)
    sun.rotation_euler = (math.radians(28), math.radians(-25), math.radians(-30))
    bpy.ops.object.camera_add()
    camera = bpy.context.object
    direction = Vector((1.3, -1.9, 1.05)).normalized()
    camera.location = center + direction * max(size) * 2.5
    camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    # 투영한 경계 상자의 너비·높이로 긴 열차도 잘리지 않는 범위를 계산한다.
    rotation = camera.rotation_euler.to_matrix().transposed()
    points = [rotation @ (Vector((x, y, z)) - center) for x in [low.x, high.x] for y in [low.y, high.y] for z in [low.z, high.z]]
    w = max(p.x for p in points) - min(p.x for p in points)
    h = max(p.y for p in points) - min(p.y for p in points)
    camera.data.ortho_scale = max(w, h * 480 / 360) * 1.15
    camera.data.clip_end = max(300, max(size) * 10)
    scene.camera = camera
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = str(Path(path).resolve())
    Path(path).resolve().parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.render.render(write_still=True)
