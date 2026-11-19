"""갈라지는 가지·단풍잎 아틀라스·수관 깊이 정점 색을 갖춘 활엽수."""
import math
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy
import numpy as np
from mathutils import Vector
from common import setup, TEX, image_node, photo_material, material, mesh, tube, finish


def leaf_material(out_dir):
    color = bpy.data.images.load(str(TEX / "LeafSet010/LeafSet010_Color.png"), check_existing=True)
    opacity = bpy.data.images.load(str(TEX / "LeafSet010/LeafSet010_Opacity.png"), check_existing=True)
    opacity.colorspace_settings.name = "Non-Color"
    w, h = color.size
    rgba = np.array(color.pixels[:], dtype=np.float32).reshape(h, w, 4)
    mask = np.array(opacity.pixels[:], dtype=np.float32).reshape(h, w, 4)[:, :, 0]
    rgba[:, :, 3] = mask
    combined = bpy.data.images.new("단풍잎 RGBA", width=w, height=h, alpha=True)
    combined.pixels.foreach_set(rgba.ravel())
    combined.file_format = "PNG"
    combined.pack()
    # 네 장이 분리된 아틀라스: 축소 마스크의 4방향 연결 성분을 실제로 분석한다.
    step = 3
    binary = mask[::step, ::step] > 0.5
    seen = np.zeros(binary.shape, dtype=bool)
    rectangles = []
    for sy, sx in zip(*np.nonzero(binary)):
        if seen[sy, sx]:
            continue
        stack, pixels = [(int(sy), int(sx))], []
        seen[sy, sx] = True
        while stack:
            y, x = stack.pop()
            pixels.append((y, x))
            for dy, dx in [(0, 1), (0, -1), (1, 0), (-1, 0)]:
                ny, nx = y + dy, x + dx
                if 0 <= ny < binary.shape[0] and 0 <= nx < binary.shape[1] and binary[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        if len(pixels) < 200:
            continue
        ys, xs = zip(*pixels)
        rectangles.append((max(0, min(xs) * step - 4) / w, max(0, min(ys) * step - 4) / h,
                           min(w, max(xs) * step + 6) / w, min(h, max(ys) * step + 6) / h))
    rectangles.sort()
    assert len(rectangles) == 4, f"잎 영역 검출 결과를 확인하세요: {len(rectangles)}개"
    m = material("단풍잎_알파컷오프", (1, 1, 1), 0.82)
    m.surface_render_method = "DITHERED"
    m.use_backface_culling = False
    nodes, links = m.node_tree.nodes, m.node_tree.links
    p = nodes.get("Principled BSDF")
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = combined
    vertex = nodes.new("ShaderNodeVertexColor")
    vertex.layer_name = "CanopyShade"
    mult = nodes.new("ShaderNodeMix")
    mult.data_type = "RGBA"
    mult.blend_type = "MULTIPLY"
    mult.inputs[0].default_value = 1
    links.new(tex.outputs["Color"], mult.inputs[6])
    links.new(vertex.outputs["Color"], mult.inputs[7])
    links.new(mult.outputs[2], p.inputs["Base Color"])
    # Blender 5.2는 재질의 옛 blend_method 대신 이 노드로 MASK를 판별한다.
    cutoff = nodes.new("ShaderNodeMath")
    cutoff.operation = "GREATER_THAN"
    cutoff.inputs[1].default_value = 0.5
    links.new(tex.outputs["Alpha"], cutoff.inputs[0])
    links.new(cutoff.outputs[0], p.inputs["Alpha"])
    rough = image_node(m, TEX / "LeafSet010/LeafSet010_Roughness.jpg", True)
    links.new(rough.outputs["Color"], p.inputs["Roughness"])
    normal = image_node(m, TEX / "LeafSet010/LeafSet010_NormalGL.jpg", True)
    n = nodes.new("ShaderNodeNormalMap")
    n.inputs["Strength"].default_value = 0.5
    links.new(normal.outputs["Color"], n.inputs["Color"])
    links.new(n.outputs["Normal"], p.inputs["Normal"])
    return m, rectangles


def main():
    args, rng = setup("세 단계 가지와 사진 잎을 가진 활엽수")
    bark = photo_material("거친 나무껍질", "Bark016")
    leaf, rects = leaf_material(args.out.parent)
    height = rng.uniform(7.5, 8.7)
    bend = rng.uniform(-0.25, 0.25)
    trunk = []
    for j in range(18):
        t = j / 17
        trunk.append((bend * t + 0.13 * math.sin(t * 5), 0.1 * math.sin(t * 4), t * 7.1))
    radii = [0.31 * (1 - j / 18) ** 0.9 + 0.025 + 0.24 * math.exp(-j * 1.9) for j in range(18)]
    tube("뿌리에서 휘어 올라가는 줄기", trunk, radii, bark, 16)
    for i in range(7):
        a = math.tau * i / 7 + rng.uniform(-0.2, 0.2)
        length = rng.uniform(0.75, 1.1)
        points = [(0, 0, 0.27), (math.cos(a) * 0.4, math.sin(a) * 0.4, 0.12),
                  (math.cos(a) * length, math.sin(a) * length, 0.025)]
        tube("판근", points, [0.22, 0.12, 0.024], bark, 8)
    tips = []
    for i in range(11):
        angle = i * 2.39996 + rng.uniform(-0.25, 0.25)
        z = 2.7 + i * 0.31
        radial = Vector((math.cos(angle), math.sin(angle), 0))
        origin = Vector((bend * z / 7, 0, z))
        end = radial * rng.uniform(1.7, 2.6) + Vector((0, 0, z + rng.uniform(1.8, 2.5)))
        middle = origin.lerp(end, 0.5) + Vector((0, 0, -0.2))
        tube("일차 가지", [origin, origin.lerp(middle, 0.5), middle, middle.lerp(end, 0.6), end],
             [0.15 * (1 - i / 22), 0.12 * (1 - i / 22), 0.085, 0.046, 0.025], bark, 10)
        for j in range(3):
            a = angle + (j - 1) * 0.7 + rng.uniform(-0.3, 0.3)
            start = middle.lerp(end, 0.35 + j * 0.22)
            tip = start + Vector((math.cos(a) * rng.uniform(0.55, 1.0), math.sin(a) * rng.uniform(0.55, 1.0), rng.uniform(0.5, 1.0)))
            tube("이차 가지", [start, start.lerp(tip, 0.48) + Vector((0, 0, -0.08)), tip], [0.048, 0.03, 0.012], bark, 8)
            for k in range(3):
                a2 = a + (k - 1) * 0.9
                start2 = start.lerp(tip, 0.5 + k * 0.2)
                tip2 = start2 + Vector((math.cos(a2) * 0.45, math.sin(a2) * 0.45, rng.uniform(0.22, 0.6)))
                tube("삼차 잔가지", [start2, start2.lerp(tip2, 0.5), tip2], [0.018, 0.01, 0.003], bark, 6)
                tips.append(tip2)
    vertices, faces, uvs, colors = [], [], [], []
    crown_center = sum(tips, Vector()) / len(tips)
    for tip in tips:
        for _ in range(56):
            # 가지 끝마다 엇갈린 잎 뭉치를 만들고, 뭉치 사이의 빈 공간은 남긴다.
            p = tip + Vector((rng.gauss(0, 0.42), rng.gauss(0, 0.42), rng.gauss(0, 0.32)))
            normal = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.3, 1))).normalized()
            side = normal.cross(Vector((0, 0, 1)))
            if side.length < 0.05:
                side = Vector((1, 0, 0))
            side.normalize()
            long = normal.cross(side).normalized()
            angle = rng.uniform(0, math.tau)
            a = side * math.cos(angle) + long * math.sin(angle)
            b = normal.cross(a)
            length = rng.uniform(0.24, 0.41)
            width = length * rng.uniform(0.78, 1.05)
            u0, v0, u1, v1 = rng.choice(rects)
            idx = len(vertices)
            # 중앙이 접힌 두 사각면으로 잎의 광택 방향을 나눈다.
            for v, t in [(0, -0.5), (0.5, 0), (1, 0.5)]:
                for u, s in [(0, -0.5), (1, 0.5)]:
                    vertices.append(p + a * (s * width) + b * (t * length) + normal * (0.045 if v == 0.5 else 0))
                    uvs.append((u0 + (u1 - u0) * u, v0 + (v1 - v0) * v))
                    depth = max(0, 1 - (p - crown_center).length / 3.6)
                    below = max(0, min(1, (crown_center.z + 0.8 - p.z) / 2.2))
                    shade = max(0.32, 1 - 0.40 * depth - 0.25 * below) * rng.uniform(0.91, 1)
                    colors.append((shade * 0.86, shade, shade * 0.79))
            faces.extend([(idx, idx + 1, idx + 3, idx + 2), (idx + 2, idx + 3, idx + 5, idx + 4)])
    mesh("수관 잎 카드", vertices, faces, leaf, uvs, colors)
    bpy.context.view_layer.update()
    maximum = max((o.matrix_world @ Vector(c)).z for o in bpy.context.scene.objects for c in o.bound_box)
    factor = height / maximum
    for obj in bpy.context.scene.objects:
        obj.scale *= factor
        obj.location *= factor
    doc, stats = finish(args, ["Bark016 (CC0)", "LeafSet010 (CC0)"],
                        dict(leaf_cards=len(tips) * 56, atlas_rectangles=rects), 40000)
    foliage = next(m for m in doc["materials"] if "단풍잎" in m["name"])
    assert foliage.get("alphaMode") == "MASK", f"잎 알파 모드: {foliage.get('alphaMode')}"
    assert foliage.get("doubleSided") is True
    assert "baseColorTexture" in foliage["pbrMetallicRoughness"]
    assert any("COLOR_0" in p["attributes"] for m in doc["meshes"] for p in m["primitives"])


if __name__ == "__main__":
    main()
