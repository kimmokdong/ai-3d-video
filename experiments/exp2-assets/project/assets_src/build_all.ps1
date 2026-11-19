$ErrorActionPreference = 'Stop'
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
$project = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $project
try {
    # 각 항목은 독립된 한 줄 명령으로도 재생성할 수 있다.
    & $blender -b --factory-startup --python-exit-code 1 -P assets_src/make_tree.py -- --out assets/gen/tree_a.glb --seed 1 --preview assets/gen/preview_tree_a.png
    if ($LASTEXITCODE -ne 0) { throw 'tree_a 생성 실패' }
    & $blender -b --factory-startup --python-exit-code 1 -P assets_src/make_tree.py -- --out assets/gen/tree_b.glb --seed 2 --preview assets/gen/preview_tree_b.png
    if ($LASTEXITCODE -ne 0) { throw 'tree_b 생성 실패' }
    & $blender -b --factory-startup --python-exit-code 1 -P assets_src/make_tree.py -- --out assets/gen/tree_c.glb --seed 3 --preview assets/gen/preview_tree_c.png
    if ($LASTEXITCODE -ne 0) { throw 'tree_c 생성 실패' }
    & $blender -b --factory-startup --python-exit-code 1 -P assets_src/make_ktx.py -- --out assets/gen/ktx_head.glb --seed 1 --preview assets/gen/preview_ktx_head.png
    if ($LASTEXITCODE -ne 0) { throw 'ktx_head 생성 실패' }
    & $blender -b --factory-startup --python-exit-code 1 -P assets_src/make_ktx.py -- --out assets/gen/ktx_mid.glb --seed 1 --preview assets/gen/preview_ktx_mid.png
    if ($LASTEXITCODE -ne 0) { throw 'ktx_mid 생성 실패' }
    & $blender -b --factory-startup --python-exit-code 1 -P assets_src/make_viaduct.py -- --out assets/gen/viaduct_span.glb --seed 1 --preview assets/gen/preview_viaduct_span.png
    if ($LASTEXITCODE -ne 0) { throw 'viaduct_span 생성 실패' }
    & $blender -b --factory-startup --python-exit-code 1 -P assets_src/make_viaduct.py -- --out assets/gen/viaduct_pier.glb --seed 1 --preview assets/gen/preview_viaduct_pier.png
    if ($LASTEXITCODE -ne 0) { throw 'viaduct_pier 생성 실패' }
    & $blender -b --factory-startup --python-exit-code 1 -P assets_src/make_person.py -- --out assets/gen/boatman.glb --seed 1 --preview assets/gen/preview_boatman.png
    if ($LASTEXITCODE -ne 0) { throw 'boatman 생성 실패' }
} finally {
    Pop-Location
}
