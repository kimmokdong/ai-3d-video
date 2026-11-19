"""백색 저고리·바지와 삿갓. 관절 부위를 복셀로 융합한 정적 뱃사공."""
import math
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy
from mathutils import Vector, Matrix
from common import setup, material, mesh, tube, ellipsoid, activate, apply, finish


def main():
    args, rng = setup("노 손잡이 쪽으로 두 손을 내민 삿갓 뱃사공")
    cloth = material("백색 무명 저고리와 바지", (0.76, 0.74, 0.67), 0.97)
    skin = material("얼굴과 손의 피부", (0.46, 0.28, 0.18), 0.72)
    shoes = material("짙은 천 신발과 허리끈", (0.09, 0.07, 0.052), 0.94)
    collar = material("겹친 옷깃", (0.88, 0.86, 0.78), 0.95)
    straw = material("삿갓 짚", (0.40, 0.26, 0.10), 0.92)
    light_straw = material("삿갓 방사형 짚결", (0.59, 0.42, 0.20), 0.92)
    # 분리된 원형 부품으로 남기지 않고 옷의 실루엣까지 한 표면으로 융합한다.
    ellipsoid("저고리 몸통", (0, 0.018, 1.08), (0.20, 0.13, 0.26), cloth)
    ellipsoid("어깨와 가슴", (0, 0.025, 1.22), (0.23, 0.13, 0.12), cloth)
    ellipsoid("바지 골반", (0, 0.015, 0.79), (0.19, 0.135, 0.14), cloth)
    tube("목", [(0, 0.025, 1.28), (-0.015, 0.04, 1.40)], [0.066, 0.065], cloth, 16)
    ellipsoid("얼굴 없는 머리", (-0.018, 0.035, 1.465), (0.087, 0.099, 0.113), cloth, 28, 20)
    for side in [-1, 1]:
        hip = Vector((side * 0.11, 0.015, 0.8))
        knee = Vector((side * 0.15, 0.04 if side == 1 else -0.04, 0.47))
        ankle = Vector((side * 0.17, 0.015 if side == 1 else -0.09, 0.095))
        tube("넉넉한 바지통", [hip, hip.lerp(knee, 0.4), knee, knee.lerp(ankle, 0.45), ankle],
             [0.112, 0.13, 0.103, 0.105, 0.055], cloth, 18)
        ellipsoid("버선과 천 신발", (ankle.x, ankle.y - 0.037, 0.049), (0.069, 0.128, 0.05), cloth)
    palms = [Vector((-0.415, 0.455, 1.02)), Vector((-0.25, 0.40, 0.97))]
    elbows = [Vector((-0.32, 0.22, 1.10)), Vector((0.08, 0.30, 1.05))]
    for side, elbow, palm in zip([-1, 1], elbows, palms):
        shoulder = Vector((side * 0.19, 0.025, 1.255))
        cuff = elbow.lerp(palm, 0.72)
        tube("소매에서 손목까지", [shoulder, shoulder.lerp(elbow, 0.5), elbow, cuff, palm],
             [0.10, 0.105, 0.087, 0.068, 0.037], cloth, 18)
        ellipsoid("노를 잡는 손", palm, (0.048, 0.048, 0.065), cloth)
        thumb = palm + Vector((-0.034, -0.012, -0.018))
        ellipsoid("엄지", thumb, (0.026, 0.034, 0.035), cloth, 12, 10)
    parts = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    body = bpy.context.object
    body.name = "관절이 이어진 몸과 의복"
    remesh = body.modifiers.new("관절과 의복의 복셀 융합", "REMESH")
    remesh.mode, remesh.voxel_size, remesh.use_smooth_shade = "VOXEL", 0.016, True
    apply(body, remesh)
    smooth = body.modifiers.new("융합 경계 다듬기", "SMOOTH")
    smooth.factor, smooth.iterations = 0.65, 5
    apply(body, smooth)
    # 소매·무릎에 얕은 불규칙 주름을 기하로 남겨 GLB에서도 유지한다.
    for v in body.data.vertices:
        world = body.matrix_world @ v.co
        if 0.15 < world.z < 1.31:
            fold = math.sin(world.z * 58 + world.y * 15) * math.sin(world.x * 25 + world.y * 30) * 0.0018
            v.co += v.normal * fold
    decimate = body.modifiers.new("실시간 표시 예산", "DECIMATE")
    decimate.ratio = 0.40
    apply(body, decimate)
    subdiv = body.modifiers.new("부드러운 의복 표면", "SUBSURF")
    subdiv.levels = 1
    apply(body, subdiv)
    body.data.materials.clear()
    for m in [cloth, skin, shoes]:
        body.data.materials.append(m)
    for p in body.data.polygons:
        p.use_smooth = True
        center = body.matrix_world @ p.center
        if center.z > 1.35 or (center.z > 1.29 and abs(center.x) < 0.065) or any((center - palm).length < 0.074 for palm in palms):
            p.material_index = 1
        elif center.z < 0.082:
            p.material_index = 2
        else:
            p.material_index = 0
    # 포개진 저고리 깃은 얇은 곡면으로, 얼굴에는 눈·코·입을 만들지 않는다.
    mesh("겹쳐 여민 저고리 옷깃",
         [(-0.07, 0.150, 1.32), (-0.12, 0.160, 1.24), (0.07, 0.154, 1.06), (0.10, 0.140, 1.08),
          (0.075, 0.150, 1.32), (0.12, 0.159, 1.25), (0.02, 0.163, 1.16), (-0.01, 0.165, 1.19)],
         [(3, 2, 1, 0), (7, 6, 5, 4)], collar)
    tube("저고리 고름", [(0.035, 0.160, 1.15), (0.08, 0.153, 1.08), (0.10, 0.145, 1.00)], [0.012] * 3, collar, 6)
    tube("허리 묶음", [(-0.15, 0.09, 0.89), (0, 0.143, 0.89), (0.15, 0.09, 0.89)], [0.009] * 3, shoes, 8)
    # 안쪽이 빈, 두께 있는 삿갓. 부드럽게 휜 단면과 96갈래의 짚 주름.
    vertices, faces = [], []
    rings, sectors = 8, 192
    for inside in [False, True]:
        for j in range(rings):
            t = j / (rings - 1)
            r = 0.012 + t * 0.277
            z = 1.65 - 0.125 * t ** 0.8 - (0.009 if inside else 0)
            for k in range(sectors):
                a = k * math.tau / sectors
                pleat = math.cos(a * 96) * 0.0025 * t
                vertices.append((-0.018 + r * math.cos(a), 0.035 + r * math.sin(a), z + pleat))
        offset = int(inside) * rings * sectors
        for j in range(rings - 1):
            for k in range(sectors):
                a = offset + j * sectors + k
                b = offset + j * sectors + (k + 1) % sectors
                face = (a, b, b + sectors, a + sectors)
                faces.append(face if inside else tuple(reversed(face)))
    for k in range(sectors):
        a = (rings - 1) * sectors + k
        b = (rings - 1) * sectors + (k + 1) % sectors
        faces.append((a, a + rings * sectors, b + rings * sectors, b))
    hat = mesh("방사형 주름 삿갓", vertices, faces, [straw, light_straw])
    for p in hat.data.polygons:
        p.material_index = int(p.index % sectors % 4 == 0)
    for j in range(4):
        r = 0.12 + j * 0.05
        z = 1.65 - 0.125 * ((r - 0.012) / 0.277) ** 0.8
        pts = [(-0.018 + r * math.cos(k * math.tau / 128), 0.035 + r * math.sin(k * math.tau / 128), z + 0.0015) for k in range(129)]
        tube("삿갓 둥근 엮음", pts, [0.0018] * len(pts), light_straw, 4)
    tube("삿갓 턱끈", [(-0.105, 0.04, 1.54), (-0.08, -0.075, 1.38), (0.055, -0.075, 1.38), (0.085, 0.04, 1.54)], [0.003] * 4, straw, 6)
    # 손을 내민 앞 방향을 GLB +Z로 맞춘다.
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.matrix_world = Matrix.Rotation(math.pi, 4, "Z") @ obj.matrix_world
    finish(args, extra=dict(hand_centers_blender=[list(p) for p in palms],
                           limitations="얼굴 없는 정적 마네킹, 움직이는 노에 대한 손목 IK 없음"))


if __name__ == "__main__":
    main()
