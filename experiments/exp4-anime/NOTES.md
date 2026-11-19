# 실험 4 — 외부 에셋 없이 만드는 애니메이션풍 노을

## 판단

단순 도형에 Blender 효과를 더하면 어두운 3D 카툰을 **평평한 색면의 노을 일러스트** 쪽으로 옮길 수 있었다. 그러나 이번 결과는 일본 TV·극장 애니메이션의 정교한 배경화 수준에 도달하지 못했다. 구름은 둥근 덩어리, 마을은 반복된 상자, 논은 넓은 색판이라는 사실이 그대로 보인다. 효과만으로 그림에 없는 세부를 만들지는 못했다.

가장 큰 차이는 선이나 필터보다 **재질별 명암색 선정과 배경의 색 설계**였다. 이 판단은 이번 한 장면을 직접 본 주관적 평가이며, 다른 장면에 대한 보장은 아니다.

## 비교 조건과 결과물

- 5초, 30fps, 150프레임, A/B2 각각 1920×1080. 소리와 모션블러 없음.
- A: `A_threejs_toon.mp4`. 설치본 런타임의 `meta.style: 'toon'` 그대로. 런타임은 수정하지 않았다.
- B1: `B1_blender_toon_t0_5.png`, `B1_blender_toon_t2_0.png`, `B1_blender_toon_t4_5.png`. 기존 Blender toon 프리셋, draft 16샘플, 노출 보정 0EV, 형태 다듬기 끔.
- B2: `B2_blender_anime.mp4`, `B2_anime_t0_5.png`, `B2_anime_t2_0.png`, `B2_anime_t3_0.png`, `B2_anime_t4_5.png`.
- `compare_AB.mp4`: A 왼쪽 / B2 오른쪽. 각 화면을 960×540으로 맞추고 위에 라벨을 붙인 1920×584 비교 영상.
- `stills_compare.png`: 같은 네 시각의 A 위 / B2 아래.
- `B2_breakdown_t2_0.png`: 셀 음영 → 선 → 배경 → 전체 후처리의 누적 비교. 원본 패널은 모두 1080p, 합성 시 각 960px 폭으로 축소했다.
- `B2_kuwahara_compare_t2_0.png`: 필터 끔/켬 비교. `stills_A_B1_B2.png`: A/B1/B2 3단계 비교.
- `B2_anime.blend`: 룩 적용본. 재생성할 때는 원본 복원 `.blend`와 `anime_look.py`를 사용한다.

전철은 3량이며 창문 띠·문·차륜·지붕 장치·팬터그래프·전조등을 코드로 만들었다. 입장과 퇴장은 약 1초와 4.5초에 맞췄다. 카메라는 5초 동안 1.2m 옆으로 이동하며, 컷은 없다. 모든 등록 물체와 조명은 고유 id를 사용한다. 난수는 `ctx.rng()`로 형상을 만들 때만 쓰고 이동은 `x = -44 + 18.6t`, 경보등은 `floor(2.5t) % 2`의 함수다.

## 재사용한 이전 경로

읽기 전용 설치본: `C:/Users/hyunseung/.claude/skills/ai-3d-motion-director`.

1. `new-project.js project --title "해 질 녘 전철" --duration 5 --force`로 기존 빈 템플릿을 다시 생성했다.
2. `check.js project --times 0.5,2,3,4.5`와 `render-preview.js project --no-sound`를 실행했다.
3. `blender-upgrade.js project --quality draft --frames 15,60,135 --exposure 0 --no-form --no-sound --no-composite`를 실행했다.
4. 산출된 `project/export/scene.glb`, `channels.json`, `manifest.json` 및 `project/blender/scene_upgrade_draft.blend`를 그대로 출발점으로 썼다. GLB 노드 476개의 채널 누락은 0개였다.
5. `anime_look.py`로 셰이더·선 두께·컴포지터만 바꿨다. B1→B2에서 물체·조명·카메라의 위치, 회전, 크기, 키프레임을 편집하지 않았다.

`local_bootstrap.cjs`는 이 PC 설치 경로로 수정했다. Node 임시 파일을 이 실험의 `.tmp/`로 보내고 ffmpeg 호출에 `-nostdin`을 붙인다. 스킬의 파일은 수정하지 않았다. 외부 모델·텍스처·에셋 보관함, 다운로드, 패키지 설치, git, Cycles를 사용하지 않았다. 무음 템플릿 `sound.json`은 그대로 두었다. 미리보기 서버는 스크립트 종료 시 닫힌다.

## 실측

| 항목 | 실측 | 조건 |
|---|---|---|
| A 영상 생성 전체 | 22.713초 | 1080p 150프레임 캡처 및 MP4 인코딩 포함 |
| 내보내기 + Blender 복원 + B1 3장 | 13.776초 | GLB/채널 내보내기, Blender 실행·저장, 3장 렌더 포함 |
| 위 구간에서 렌더를 뺀 이전·복원 비용 | 9.196초 | 같은 실행 벽시계 실측에서 렌더 실측 4.580초를 뺀 값. 순수 내보내기만 따로 측정하지 않음 |
| B1 기준 3장 렌더 | 4.58초 / 평균 1.527초 | 1080p EEVEE draft 16샘플 |
| B2 기준 4장 렌더 | 9.740초 | 첫 장 5.866초, 이후 평균 1.291초. 1080p 48샘플 |
| B2 150프레임 렌더 호출 합계 | 199.397초 | PNG 저장 포함, 평균 1.329초/프레임 |
| B2 연속 렌더, 첫 장 이후 | 평균 1.295초/프레임 | 같은 Blender 프로세스 안의 149장 |
| B2 시퀀스 전체 벽시계 | 206.330초 (약 3.44분) | Blender 실행·룩 구성·그레인 갱신 포함. MP4 인코딩 시간 제외 |

GPU는 Three.js 실행 로그에서 AMD Radeon RX 6750 XT로 확인했다. Blender는 EEVEE만 사용했다. 장면은 26,051삼각형으로 비교적 가벼워, 이 실측을 복잡한 장면에 그대로 적용할 수 없다. MP4 인코딩만의 시간은 별도로 재지 않았다.

측정 JSON과 로그: `timings_a.json`, `timings_transfer.json`, `measure_full_on.json`, `frames_anime/measure_full_on.json`, `timings_sequence.json`, `render_stills.log`, `render_sequence.log`. 프레임별 시간은 Blender의 `render(write_still=True)` 호출부터 PNG 저장 종료까지다. 영상 렌더 벽시계 시간에는 Blender 실행·룩 구성·프레임별 그레인 갱신을 포함하며, MP4 인코딩은 별도다.

첫 시험 프레임 6.14초를 150배 하면 약 15.35분이라 40분 제한 안에 들어왔다. 최종 기준 프레임 재측정에서도 첫 장 5.87초, 이후 평균 1.29초여서 1080p를 유지했다. 720p·540p 및 구간 단축은 하지 않았다. 작업 중 여러 번 재실행한 시간을 첫 제작 시간으로 합산하지 않았다.

## 구현

### 셀 음영

EEVEE의 흰 Diffuse → Shader to RGB → RGB to BW → **CONSTANT ColorRamp 2단** → Emission. 단순한 회색 배율 대신 재질별로 보라·남색 그림자와 노을색 밝은 면을 골랐다. 차체는 보랏빛 회색/따뜻한 아이보리, 가선주는 남색/분홍 회색, 둑은 남보라/황토색이다. 원래 발광 채널은 별도 Emission으로 더해 창문·해·경보등의 발광과 타이밍을 유지한다. 경보등 기본색도 원래 애니메이션 값 노드를 사용한다.

겹치는 구름 구체의 법선을 그대로 2단화하면 각 덩어리마다 경계가 끊겨 톱니처럼 보였다. 공통 월드 높이로 밝은 윗면/그림자 아랫면을 나누는 것으로 바꿨다. 이를 통해 조각난 명암은 줄었지만 너무 반듯한 경계라는 한계가 남았다. 먼 산은 방향별 명암 없이 고른 색면으로 처리했다.

### 선

**Solidify로 뒤집은 껍질 + Backfacing을 이용한 투명/잉크 재질**을 사용했다. 이 버전에서 기존 복원 경로가 이미 렌더되는 것을 확인했고, 물체별 두께와 제외 처리가 작고 간단해서 선택했다. 잉크색은 `#30334c`다.

- 가까운 건널목: 0.023m.
- 전철: 0.014m.
- 그 밖의 중간 물체: 0.011m.
- 산·주택·구름·하늘·논에는 외곽선 없음. 전선과 풀잎은 원래 얇은 도형 자체가 선이다.
- 창문 틀·문·차체 띠 등 주요 내부선은 분리된 부품의 가장자리로 읽힌다. 임의의 모든 면 접합선을 추출하는 방식은 아니다.

Grease Pencil Line Art와 Freestyle은 시도하지 않았다. 이 PC에서 안 된다고 결론 내릴 근거는 없다. 껍질 선은 화면의 픽셀 폭을 직접 제어하지 못하고, 매우 작은 부품에서는 틈이나 겹침이 생길 수 있다.

### 배경

하늘은 이미지 없이 위치의 높이 → 연속 ColorRamp → Emission으로 그렸다. 구름 가장자리는 Layer Weight와 태양 방향의 법선 내적을 섞은 밝은 띠다. 먼 산·집은 하늘색과 섞고 미세한 Noise를 2.5% Soft Light로 더했다. 실제 공기 산란 시뮬레이션은 아니다.

논의 반사는 월드 깊이에 따른 남보라→분홍→살구 그라데이션과 코드로 만든 수평 반짝임이다. 실제 하늘·구름·전철이 비친 물리적 반사는 아니다. 이 단순화는 실행 시간보다 그림처럼 고른 색면을 택한 결정이며, 반사 내용이 중요한 장면에는 별도 구현이 필요하다.

Kuwahara는 Anisotropic, Size 3. **사용자 VALUE AOV `FarMask`**를 하늘·산·구름·집 재질에서만 1로 출력하고, 원본과 필터 결과를 그 마스크로 섞는다. 전철·가선주·전선·경보기는 필터 적용 대상에서 제외했다. 필터 자체가 원본 전체를 읽으므로 배경과 전경 경계 근처에는 수 px의 번짐 가능성이 남는다.

### 컴포지터

Blender 5.2에서 실제 생성·렌더한 구성:

`Render Layers → FarMask로 배경 Kuwahara 혼합 → Glare(Fog Glow) → Blur와 원본 7.5% 혼합 → 해만 마스킹한 Glare(Sun Beams) 약하게 가산 → Color Balance → 타원 마스크를 흐린 비네트 → 결정적 그레인 → NodeGroupOutput`

- 글로우: Threshold 1.15, Strength 0.32, Size 0.60. 해·창문·경보등 발광에 걸린다.
- 디퓨전: 7×7 Blur, 혼합 7.5%.
- 빛줄기: 태양 투영 위치를 매 프레임 갱신. 해만 선택하고 `Glare`의 `Sun Beams` 출력 12% 가산. 화면에서 매우 약하다.
- 색 보정: 밝은 쪽은 붉은 Gain을 조금 올리고, 어두운 쪽은 푸른 Lift를 조금 올렸다.
- 비네트: 넓은 타원을 250px로 흐리고 8.5% Multiply.
- 그레인: Blender 번들 numpy의 `default_rng(frame)`으로 생성한 내부 이미지, 1.4% Overlay. 외부 텍스처는 없다.
- 모션블러·레이트레이싱·Fast GI는 끄고 EEVEE 48샘플을 사용했다. B2의 색 변환은 Standard, 노출 0EV다.

**A와 B2의 밝기 차이에는 렌더러와 색 변환 차이도 포함된다.** A는 현재 Three.js toon의 톤매핑, B1은 설치본의 ACES 계열, B2는 Standard를 쓴다. 자동 노출 보정으로 두 화면의 평균 밝기를 강제로 일치시키지는 않았다. 따라서 A→B2 밝기 상승 전체를 새 효과의 성과로 해석하면 안 된다. `stills_A_B1_B2.png`에서 이미 B1만으로도 A보다 밝아짐을 확인할 수 있다.

## 효과별 인상

아래 평가는 직접 연 이미지에 대한 주관적 평가다. 분해 그림은 **누적 비교**라 각 후처리의 독립적 기여를 완전히 분리하지 못한다. 개별 후처리의 평가는 화면에서 보이는 국소 변화에 근거한 추정이다. Kuwahara만 별도 켬/끔 그림으로 비교했다.

| 효과 | 영향 | 그림에서 본 근거와 한계 |
|---|---|---|
| 수동 색 선정 + 2단 셀 음영 | 큼 | A/B1/B2 비교에서 구름·전철이 어두운 구체/상자 명암에서 따뜻한 면과 보라 그림자로 바뀐다. 밝기 차이의 일부는 색 변환 때문이다. |
| 배경 처리 전체 | 큼 | 분해 (나)→(다)에서 물의 그라데이션, 산의 색층, 하늘 톤이 바뀌어 화면의 노을 인상을 크게 바꾼다. |
| 하늘 그라데이션·대기 원근 | 보통 | 먼 집과 산의 대비가 줄고 여러 거리의 색층이 보인다. 평평해지는 부작용도 있다. |
| 가까운 선·선 두께 구분 | 작음 | 분해 (가)→(나)에서 전철·건널목 경계가 조금 또렷해진다. 축소한 패널에서는 차이가 작다. 원래 형상이 이미 선명한 편이다. |
| 구름 림 | 작음 | 해 방향의 가장자리 일부에만 밝은 띠가 생긴다. 구름의 큰 윗면 색 차이에 묻힌다. |
| Kuwahara | 작음 | 전용 비교의 축소 화면에서 거의 같은 그림이다. 원본에 붓질로 정리할 세부가 부족하다. 이 필터만으로 배경화가 되지 않았다. |
| 글로우 | 보통(국소) | 분해 (다)→(라)의 해 가장자리·창문·경보등이 약간 번진다. 전체 인상 지배력은 작다. |
| 디퓨전·색 보정 | 작음 | 분해 (다)→(라)에서 화면이 조금 부드럽고 따뜻해진다. 둘의 기여를 독립 측정하지 않았다. |
| 빛줄기·비네트 | 작음 | 강하게 보이지 않는다. 영화적인 광선 연출이 성공했다고 말하기 어렵다. |
| 필름 그레인 | 작음 | 원본 PNG에서 미세한 입자만 보인다. MP4 압축·축소 뒤에는 구분이 더 어렵다. |

## 실패·버전 차이·한계

- 구체를 겹친 구름의 단순한 윤곽, 반복되는 집, 균일한 잔디판, 넓고 비어 있는 물판이 남았다. 손으로 그린 구름의 복잡한 가장자리와 붓 자국은 만들지 못했다.
- 전경 풀은 화면 아래에 일부만 보이고, 풍성한 식생이나 붓으로 그린 풀밭 수준이 아니다. 전철은 읽히지만 실차 고증이나 세부 묘사는 하지 않았다.
- 셀 음영이 입체를 줄이는 데는 효과가 있으나, 장면 전체가 파스텔 벡터 일러스트처럼 보이는 한계도 있다. 외곽선이나 글로우를 더 세게 하는 것만으로 해결된다고 확인하지 못했다.
- 첫 구름 명암 시도는 구체의 교차부마다 경계가 갈라졌다. 공통 높이 방식으로 고쳤지만 수평 경계가 인공적이다. 첫 경보등 재질은 꺼진 쪽도 밝아 원래 색 채널을 다시 연결했다.
- `CompositorNodeComposite`, `CompositorNodeMixRGB`, `CompositorNodeTexture`, `CompositorNodeSunBeams`는 실제 API 조회에서 정의되지 않았다. NodeGroupOutput + scene.compositing_node_group, ShaderNodeMix, 내부 생성 이미지, Glare의 Sun Beams 모드로 대체했다.
- Object Index를 켜도 이번 EEVEE Render Layers에 `IndexOB` 출력이 없었다. 사용자 AOV로 대체했다. `view_layer.aovs.new()`도 없어 실제 지원되는 `.add()`를 사용했다.
- `Material.use_nodes`는 작동하지만 Blender 6.0에서 제거 예정이라는 경고를 낸다. 이번 실행의 오류는 아니다.
- Grease Pencil·Freestyle은 미시험이다. 30분을 넘겨 막힌 효과는 없으며, Cycles로 우회하지 않았다.
- B2 `.blend`를 Blender UI에서 바로 애니메이션 렌더하면 스크립트 루프의 그레인·광선 중심 갱신이 재실행되지 않는다. 최종 영상의 결정적 그레인과 태양 중심 갱신은 반드시 `anime_look.py --sequence` 경로로 생성한다.

## 확인 범위

- 최종 `check.js`: 에러 0, 경고 0. 같은 t=2.65초 재렌더 평균 차이 0.00000. 26,051삼각형, 표시 드로우콜 197.
- 최종 B2 기준 프레임 4장과 효과 분해·Kuwahara 비교·A/B/B1 비교를 직접 열었다. 룩 검토는 초기 1장 → 수정 4장 → 최종 보정 4장의 3회 안에서 끝냈다.
- 룩 적용 전후 물체·조명·카메라 478개의 월드 변환을 6개 시각에서 비교한 최대 오차는 0이다.
- 별도 검증은 150프레임 전체의 카메라를 Three.js 채널과 비교했다. 행렬 원소 최대 오차는 약 1.19e-7, 전철 위치 오차는 0이다. 두 경보등이 4.0/0.04 세기를 번갈아 갖는 것도 검사했다. 자세한 값은 `transfer_validation.json`.
- 세 MP4 모두 ffmpeg로 끝까지 디코딩해 150프레임·30fps·5초·오디오 없음과 해상도를 검증했다. `output_validation.json`에 결과가 있다. ffprobe는 이 PC에 없어 설치하지 않고 ffmpeg로 대체했다.
- 별도 생성한 B2 기준 PNG 4장과 연속 렌더의 같은 프레임을 RGB 픽셀로 비교했다. 네 장 모두 평균·최대 차이가 0이다. 파일 해시는 PNG 메타데이터 때문에 다르지만 이미지 픽셀은 같다. `pixel_validation.json` 참고.
- 최종 비교 MP4의 2초 프레임도 추출해 라벨·좌우 배치를 직접 확인했다. 동영상 플레이어에서 정상 속도로 재생하며 보는 검수는 하지 않았다. 운영체제 전체 프로세스 목록 조회는 권한 부족으로 확인하지 못했으며, 사용한 Node 스크립트의 서버/브라우저 종료는 정상 완료됐다.
- 전 프레임의 모든 개별 정점·픽셀을 수작업으로 검사하지 않았다. 다른 PC, 다른 Blender 버전, Grease Pencil/Freestyle, 다른 장면의 재사용성은 확인하지 않았다.

## 스킬에 넣는다면 필요한 변경 — 이번에는 반영하지 않음

1. 현재의 통통한 toon과 별도로 배경 장면용 룩을 분리한다. `style: toon` 전체를 일괄 교체하면 기존 카툰 연출을 망칠 수 있다.
2. 재질별 명암 팔레트와 foreground/midground/background 분류를 manifest로 전달한다. 선의 거리별 두께와 제외 대상도 명시한다.
3. Blender 5.x 컴포지터는 존재하는 노드·메뉴 소켓·AOV API를 확인한 뒤 조립하고, 누락 기능은 명확히 보고한다.
4. 그레인과 태양 위치는 프레임에 따라 갱신되는 렌더 경로에 넣고, 기준 프레임/영상이 같은 함수를 쓰게 한다.
5. Kuwahara를 기본 품질 향상으로 간주하지 않는다. 먼저 실제 붓으로 정리할 세부가 있는지 비교하고, 없는 장면에서는 생략하는 편이 낫다.
6. **추정:** 더 일본 애니메이션 배경에 가까워지려면 후처리보다 구름·나무·풀·집의 절차적 실루엣, 색 분포와 비반복적 세부 설계가 더 필요하다. 이번 실험은 그 추가 형상 작업의 효과를 검증하지 않았다.

## 다시 실행하기

모든 명령의 작업 경로는 이 실험 폴더다. 설치·다운로드는 필요 없다. Python은 Blender에 내장된 것을 쓴다.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
$env:PYTHONDONTWRITEBYTECODE = '1'
$env:TEMP = Join-Path (Get-Location) '.tmp'
$env:TMP = $env:TEMP
& $blender -b project/blender/scene_upgrade_draft.blend --python-exit-code 1 -P anime_look.py -- --frames 15,60,90,135 --save
& $blender -b project/blender/scene_upgrade_draft.blend --python-exit-code 1 -P anime_look.py -- --sequence --out frames_anime
node compare_outputs.cjs video
node compare_outputs.cjs stills
```

효과 스위치는 `anime_look.py`의 `OPTIONS`와 `--disable cell,lines,background,kuwahara,glow,diffusion,flare,grade,vignette,grain`이다. `--disable cell`은 새 팔레트를 끄고 복원본의 기존 toon 음영을 유지한다. 분해 패널은 같은 복원본에 `--stage cell`, `--stage lines`, `--stage background`와 `--frames 60`으로 만든다. Kuwahara 끔 패널은 `--disable kuwahara --frames 60`이다.
