"""실물 비례의 곡면 선두차·객차. 모델 앞은 Blender -Y, glTF +Z."""
import math
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy
from mathutils import Vector
from common import setup, material, mesh, block, tube, finish


def main():
    args, rng = setup("유선형 고속열차 선두차 또는 중간 객차")
    head = "head" in args.out.parent.name
    assert head or "mid" in args.out.parent.name, "출력 폴더 id에 head 또는 mid가 있어야 합니다."
    length = 25.5 if head else 24.0
    paint = material("백색 도장 금속", (0.84, 0.88, 0.91), 0.29, 0.45, 0.32)
    blue = material("청색 도장 띠", (0.015, 0.08, 0.25), 0.25, 0.4, 0.32)
    glass = material("짙은 유광 유리", (0.013, 0.032, 0.047), 0.12, 0.25, 0.4)
    lower = material("무광 하부와 고무", (0.042, 0.05, 0.06), 0.78, 0.15)
    steel = material("차륜과 지붕 장비 금속", (0.25, 0.29, 0.32), 0.36, 0.85)
    lamp = material("전조등 렌즈", (0.95, 0.89, 0.65), 0.16, 0.2)

    def section(y):
        if not head:
            return 1.45, 0.88, 3.73
        t = max(0, min(1, (y + length / 2) / 6.8))
        width = 0.055 + 1.395 * math.sin(t * math.pi / 2) ** 0.72
        top = 1.17 + 2.56 * (t * t * (3 - 2 * t))
        bottom = 0.88 - 0.17 * math.sin(math.pi * t)
        return width, bottom, top

    def profile(y, theta, offset=0):
        w, bottom, top = section(y)
        c, s = math.cos(theta), math.sin(theta)
        return ((w + offset) * math.copysign(abs(c) ** 0.52, c), y,
                (bottom + top) / 2 + ((top - bottom) / 2 + offset) * math.copysign(abs(s) ** 0.65, s))

    steps, sides = 104, 40
    ys = [-length / 2 + length * j / steps for j in range(steps + 1)]
    verts = [profile(y, math.tau * k / sides) for y in ys for k in range(sides)]
    faces = []
    for j in range(steps):
        for k in range(sides):
            a = j * sides + k
            b = j * sides + (k + 1) % sides
            faces.append((a, a + sides, b + sides, b))
    faces.extend([tuple(range(sides)), tuple(reversed([steps * sides + k for k in range(sides)]))])
    body = mesh("세분화된 유선형 차체", verts, faces, paint)
    # 차체 표면과 같은 함수를 써서 띠와 유리의 뜨는 모서리를 없앤다.
    def patch(name, ya, yb, ta, tb, mat, ny=10, nt=3):
        vertices = [profile(ya + (yb - ya) * j / ny, ta + (tb - ta) * k / nt, 0.008)
                    for j in range(ny + 1) for k in range(nt + 1)]
        polygons = []
        for j in range(ny):
            for k in range(nt):
                a = j * (nt + 1) + k
                polygons.append((a, a + nt + 1, a + nt + 2, a + 1))
        return mesh(name, vertices, polygons, mat)

    first_window = -length / 2 + (7.2 if head else 1.65)
    for side in [-1, 1]:
        # 측면 중심각은 오른쪽 0, 왼쪽 pi다.
        center = 0 if side == 1 else math.pi
        patch("차체 아래 청색 띠", -length / 2 + (0.9 if head else 0.2), length / 2 - 0.2,
              center - side * 0.39, center - side * 0.20, blue, 80, 2)
        y = first_window
        while y + 0.9 < length / 2 - 1.8:
            patch("검은 창문과 흰 창틀", y, y + 0.92, center + side * 0.07, center + side * 0.52, glass, 2, 5)
            y += 1.18
        # 출입문 둘레와 손잡이. 차체 곡면을 따라가는 가는 패널 이음선.
        door_positions = [length / 2 - 1.35] + ([] if head else [-length / 2 + 0.95])
        for d in door_positions:
            for edge in [d - 0.43, d + 0.43]:
                patch("출입문 세로 이음선", edge, edge + 0.018, center - side * 0.48, center + side * 0.64, lower, 1, 10)
            for angle in [-0.48, 0.64]:
                patch("출입문 가로 이음선", d - 0.43, d + 0.45, center + side * angle, center + side * (angle + 0.013), lower, 2, 1)
            patch("출입문 유리", d - 0.24, d + 0.24, center + side * 0.10, center + side * 0.51, glass, 2, 4)
            block("출입문 손잡이", (side * 1.468, d + 0.26, 1.95), (0.025, 0.12, 0.045), steel, 0.012)

    if head:
        # 넓고 곡면인 전면 유리, 중앙 프레임으로 두 장을 나눈다.
        for ta, tb in [(0.68, math.pi / 2 - 0.018), (math.pi / 2 + 0.018, math.pi - 0.68)]:
            patch("곡면 운전실 앞 유리", -length / 2 + 3.4, -length / 2 + 5.35, ta, tb, glass, 16, 10)
        for side in [-1, 1]:
            ell_y = -length / 2 + 1.2
            x, y, z = profile(ell_y, (0 if side == 1 else math.pi) - side * 0.06, 0.02)
            block("코 양쪽 전조등", (x, y, z), (0.18, 0.15, 0.13), lamp, 0.055)
        block("선두 연결기 덮개", (0, -length / 2 - 0.012, 0.98), (0.17, 0.025, 0.18), blue, 0.04)

    skirt_start = -length / 2 + (6.0 if head else 0.35)
    skirt_length = length / 2 - skirt_start - 0.35
    block("하부 공력 스커트", (0, skirt_start + skirt_length / 2, 0.88), (2.55, skirt_length, 0.61), lower, 0.16)
    for bogie_y in [-length / 2 + (7.3 if head else 3.1), length / 2 - 3.1]:
        block("대차 프레임", (0, bogie_y, 0.48), (2.2, 2.6, 0.42), lower, 0.08)
        for ax in [-0.88, 0.88]:
            tube("차축", [(-1.25, bogie_y + ax, 0.43), (1.25, bogie_y + ax, 0.43)], [0.12, 0.12], steel, 12)
            for side in [-1, 1]:
                bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.43, depth=0.15,
                                                   location=(side * 1.18, bogie_y + ax, 0.43), rotation=(0, math.pi / 2, 0))
                wheel = bpy.context.object
                wheel.name = "철제 차륜"
                wheel.data.materials.append(steel)
                for p in wheel.data.polygons:
                    p.use_smooth = len(p.vertices) == 4
                block("차축 상자", (side * 1.28, bogie_y + ax, 0.44), (0.17, 0.3, 0.24), lower, 0.04)
        for side in [-1, 1]:
            for by in [-0.5, 0.5]:
                tube("대차 현가장치", [(side, bogie_y + by, 0.52), (side, bogie_y + by, 0.86)], [0.14, 0.14], steel, 12)
    roof_y = length / 2 - 4.9
    for y in [0.5, 3.4]:
        block("지붕 공조장치", (0, roof_y - y, 3.78), (1.5, 2.0, 0.18), paint, 0.07)
        for j in range(9):
            block("공조 흡기 루버", (0, roof_y - y - 0.75 + j * 0.18, 3.88), (1.16, 0.035, 0.018), lower, 0.004)
    if head:
        py = length / 2 - 2.6
        block("팬터그래프 받침", (0, py, 3.83), (1.3, 1.2, 0.18), lower, 0.04)
        for side in [-1, 1]:
            pts = [(side * 0.36, py - 0.5, 3.92), (side * 0.36, py + 0.6, 4.25), (side * 0.36, py - 0.25, 4.55)]
            tube("접힌 팬터그래프 링크", pts, [0.035] * 3, steel, 8)
        block("팬터그래프 집전판", (0, py - 0.25, 4.56), (1.7, 0.16, 0.065), steel, 0.02)
    for y in [-length / 2 + (0.2 if not head else 6.9), length / 2 - 0.03]:
        if head and y < 0:
            continue
        block("객차 사이 연결 통로", (0, y, 2.0), (1.65, 0.22, 2.1), lower, 0.14)
    finish(args, extra=dict(kind="선두차" if head else "중간 객차", forward="glTF +Z"))


if __name__ == "__main__":
    main()
