"""사진 콘크리트·박스 UV·모따기를 적용한 슬래브 궤도와 교각."""
import math
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import setup, material, photo_material, mesh, block, box_uv, apply, finish


def extruded_profile(name, profile, length, mat, bevel=0.035):
    # 단면 x,z를 길이 방향 Blender Y로 압출한다.
    n = len(profile)
    verts = [(x, y, z) for y in [-length / 2, length / 2] for x, z in profile]
    faces = [tuple(reversed(range(n))), tuple(range(n, n * 2))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    obj = mesh(name, verts, faces, mat, smooth=False)
    b = obj.modifiers.new("콘크리트 모따기", "BEVEL")
    b.width, b.segments = bevel, 3
    apply(obj, b)
    box_uv(obj, 2)
    return obj


def main():
    args, rng = setup("고가 슬래브 궤도 구간 또는 교각")
    concrete = photo_material("2m 타일 콘크리트", "Concrete049")
    steel = material("레일 압연강", (0.29, 0.32, 0.34), 0.33, 0.9)
    if "span" in args.out.parent.name:
        length = 12
        # 빈 박스가 아닌, 양쪽 웹과 하부 플랜지를 가진 거더 단면이다.
        profile = [(-2.0, 0.68), (-2.0, 0.88), (2.0, 0.88), (2.0, 0.68),
                   (1.24, 0.58), (1.03, 0.12), (0.83, 0), (-0.83, 0), (-1.03, 0.12), (-1.24, 0.58)]
        extruded_profile("하부 거더와 캔틸레버 상판", profile, length, concrete)
        block("콘크리트 슬래브 궤도", (0, 0, 0.94), (2.72, length - 0.07, 0.12), concrete, 0.025, True)
        for side in [-1, 1]:
            block("측면 난간벽", (side * 1.91, 0, 1.08), (0.18, length, 0.4), concrete, 0.025, True)
            block("난간벽 상부 두겁", (side * 1.91, 0, 1.275), (0.24, length, 0.045), concrete, 0.015, True)
            # 표준 궤간 1.435m, 자갈 없는 콘크리트 받침과 레일 I 단면.
            x = side * 0.7175
            rail = [(x - 0.075, 1.04), (x + 0.075, 1.04), (x + 0.075, 1.07), (x + 0.022, 1.085),
                    (x + 0.022, 1.195), (x + 0.037, 1.215), (x + 0.037, 1.28),
                    (x - 0.037, 1.28), (x - 0.037, 1.215), (x - 0.022, 1.195), (x - 0.022, 1.085), (x - 0.075, 1.07)]
            extruded_profile("레일 머리 웹 밑판", rail, length, steel, 0.006)
            for j in range(20):
                y = -length / 2 + 0.3 + j * 0.6
                block("슬래브 레일 받침", (x, y, 1.02), (0.45, 0.25, 0.055), concrete, 0.015, True)
                for s in [-1, 1]:
                    block("레일 체결구", (x + s * 0.12, y, 1.075), (0.07, 0.12, 0.04), steel, 0.01)
        for y in [-length / 2 + 0.025, length / 2 - 0.025]:
            block("구간 끝 신축이음", (0, y, 0.89), (3.6, 0.035, 0.015), steel, 0)
    else:
        assert "pier" in args.out.parent.name, "출력 폴더 id에 span 또는 pier가 있어야 합니다."
        block("교각 기초 받침", (0, 0, 0.12), (1.8, 1.6, 0.24), concrete, 0.07, True)
        # 팔각형으로 모서리를 정리한 가늘어지는 기둥, 상부는 넓은 해머헤드.
        vertices = []
        for z, w, d in [(0.18, 0.62, 0.55), (0.45, 0.56, 0.48), (3.12, 0.43, 0.43), (3.38, 0.55, 0.47)]:
            for x, y in [(-w + 0.1, -d), (w - 0.1, -d), (w, -d + 0.1), (w, d - 0.1),
                         (w - 0.1, d), (-w + 0.1, d), (-w, d - 0.1), (-w, -d + 0.1)]:
                vertices.append((x, y, z))
        faces = [tuple(reversed(range(8))), tuple(24 + k for k in range(8))]
        faces += [(j * 8 + k, j * 8 + (k + 1) % 8, (j + 1) * 8 + (k + 1) % 8, (j + 1) * 8 + k) for j in range(3) for k in range(8)]
        shaft = mesh("테이퍼 팔각 교각", vertices, faces, concrete, smooth=False)
        box_uv(shaft)
        head = [(-1.3, 4.0), (1.3, 4.0), (1.3, 3.72), (0.6, 3.28), (-0.6, 3.28), (-1.3, 3.72)]
        extruded_profile("벌어진 교각 머리", head, 1.35, concrete, 0.06)
        for x in [-0.65, 0.65]:
            block("거더 받침좌", (x, 0, 4.055), (0.55, 0.8, 0.11), concrete, 0.025, True)
    finish(args, ["Concrete049 (CC0)"])


if __name__ == "__main__":
    main()
