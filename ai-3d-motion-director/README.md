# AI 3D 영상감독 (AI 3D Motion Director)

원하는 장면을 말하면 카메라와 동작을 설계하고 실제 3D로 제작합니다. 기본 결과는 브라우저에서 더블클릭으로 재생하는 [독립 HTML 한 파일](references/html-output.md)입니다. 필요할 때 빠른 MP4 또는 Blender EEVEE 고품질 MP4를 선택할 수 있습니다.

```
소재 입력 → (필요할 때만) 질문 → 영상 제작(Three.js) → 미리보기 → 말로 수정 → 연출 확정
   → 단일 HTML(기본) / 빠른 MP4 / Blender 고품질 MP4
```

사용자는 카메라 기법, 애니메이션, Blender, 렌더링 용어를 몰라도 됩니다.

## 이렇게 말하면 됩니다
- "화산이 폭발하는 과정을 영상으로 만들어 줘." → 어디에 쓸지 한 번만 묻고 제작
- "초등학교 수업 도입용 화산 폭발 영상" → 질문 없이 바로 제작
- "스마트폰이 분해되면서 내부 부품이 나타나는 광고 영상" → 바로 제작
- 미리보기 후: "카메라가 조금 더 천천히 다가갔으면", "폭발을 더 웅장하게", "조명이 너무 어두워"
- “실제로 찍은 것처럼 보여 줘” → 실사(`photoreal`)와 단일 HTML을 선택합니다.
- “편집할 수 있게 MP4로 줘” → 빠른 MP4(`out/threejs-preview.mp4`)로 만듭니다.
- “Blender 고품질 MP4로 뽑아 줘” → EEVEE 렌더링과 비교 보고서를 만듭니다.
- [갤러리](gallery/styles.html)에서 실사·세미리얼·일본 애니메이션풍·3D 카툰·미니어처·아이소메트릭을 비교합니다. 실사와 일본 애니메이션풍은 별도 풍경 예시입니다.

## 장면별 제작과 검증

런타임 1.8의 [장면 설계와 제작](references/scene-design.md)에서 형상·운동 원리를 조합하고 `meta.beats`에 핵심 시각과 관찰할 대상을 정합니다. `scripts/check.js`는 해당 시각의 구도와 가림을 검사하고 `scripts/compare.js`는 Blender 이전 후 위치와 측정 누락을 보고합니다.

실사 모드는 [대상별 촬영 사진](references/photo-references.md)을 Google 이미지에서 찾아 직접 보고, 실제 장소는 스트리트 뷰로 확인합니다. 검색이 제한되면 허용된 자료와 확인하지 못한 범위를 기록합니다. `photo-references.json`에 관찰과 반영 결과를 적고, [실사 검수](references/verification.md#실사-원본-검수)에서 사진과 근접 장면·컷 전후·초점 변화를 대조합니다. 자동 검사는 기록 누락을 알립니다. 최종 판정은 `out/check/photoreal.md`의 원본과 실제 재생을 보고 합니다.

여섯 스타일 모두 [스타일별 완성도 검수](references/quality-review.md)를 적용합니다. 수정하기 전 화면을 보존하고 같은 시각의 전후를 슬라이더로 비교합니다. 실제로 본 원본과 움직임을 근거로 다섯 항목을 채점합니다. 기본 목표 90점에서는 스타일 고유 인상이 20점 중 18점 이상이어야 합니다. 입력한 필수 표현이나 핵심 장면이 실패하면 합계가 높아도 미통과입니다. 부분 검사나 근거 누락은 점수를 보류합니다.

개발 중에는 스킬 폴더에서 `npm --prefix scripts test`로 확인합니다. 실행 전 scripts 폴더에서 `npm ci`로 의존성을 준비합니다. 기존 영상은 이전 런타임을 유지하며 새 기능이 필요할 때만 프로젝트별 변경을 보존하고 런타임을 갱신합니다.

> HTML은 Three.js가 브라우저에서 그립니다. 빠른 MP4는 같은 장면을 녹화합니다. Blender는 조명과 재질을 옮겨 프레임마다 계산하므로 시간이 더 들고 전용 셰이더는 다르게 보일 수 있습니다.

## 검증 데모 — `examples/phone-teardown` (5초)
| | 결과 |
|---|---|
| Three.js 실행 HTML | `examples/phone-teardown/index.html` (`node scripts/serve.js examples/phone-teardown --open`) |
| Three.js 미리보기 영상 | `out/threejs-preview.mp4` |
| Blender 프로젝트 | `blender/scene_upgrade_semi.blend`, `scene_restore_draft.blend` |
| Blender 고품질 영상 | `out/blender-upgrade_semi.mp4`(EEVEE) |
| 원본 대 결과 비교 | `out/compare/sheet_*.png`, `out/transfer-report.md` |

![최종 비교](examples/phone-teardown/out/compare/sheet_final.png)

## 설치
HTML 제작에는 Node.js 20+와 Chrome 또는 Edge가 필요합니다. MP4와 소리 믹스는 ffmpeg를, Blender 출력은 Blender 4.2+를 추가로 사용합니다. 자세한 내용 `references/setup.md`.
```bash
node scripts/install.js            # Claude Code: ~/.claude/skills/ai-3d-motion-director
node scripts/install.js --all      # Claude Code + Codex + Antigravity
```

## 스크립트
```bash
node scripts/assets.js list                                      # 에셋 목록(add·build·verify 지원)
node scripts/new-project.js <폴더> --title "제목" --duration 20 --style photoreal  # 실사 예시
node scripts/serve.js <프로젝트> --open                            # 브라우저 미리보기(장면 칩·시간 이동)
node scripts/check.js <프로젝트>                                   # 자동 검사 + Contact Sheet
node scripts/revision-compare.js <프로젝트> --save v01             # 수정 전 검사 보관
node scripts/revision-compare.js <프로젝트> --against v01          # 재검사 후 out/check/compare.html
node scripts/playback-check.js <프로젝트>                          # 완성 HTML 오프라인 전체 재생
node scripts/quality-review.js <프로젝트> --prepare --target 90    # 전달본 생성 후 평가 양식 만들기
node scripts/quality-review.js <프로젝트>                           # 실제 관찰 기록을 입력한 뒤 판정
node scripts/render-preview.js <프로젝트>                          # Three.js 초안 영상 MP4
node scripts/blender-upgrade.js <프로젝트> --quality semi|draft     # 내보내기 → Blender(EEVEE) 업그레이드 → 합성 MP4
node scripts/compare.js <프로젝트>                                 # 원본 대 Blender 비교 보고서
node scripts/pipeline.js <프로젝트>                                # 검사 후 out/scene.html
node scripts/pipeline.js <프로젝트> --output mp4                   # 빠른 MP4
node scripts/pipeline.js <프로젝트> --output blender               # EEVEE와 비교 보고서
node scripts/export-html.js <프로젝트>                             # 이미 검사한 프로젝트를 다시 묶기
```

## 구조
`SKILL.md`(진입점) · `references/`(대화·연출·계약·품질·검증·수정·Blender 이전) · `runtime/`(Three.js 장면 런타임·플레이어·kit) · `blender/`(복원·업그레이드·렌더) · `scripts/` · `templates/` · `library/`(검증된 3D 연출) · `examples/`.
기존 [bangmotion-visual-director](https://github.com/kimmokdong/bangmotion-visual-director)와의 관계·재사용 내역은 `references/architecture.md`, 출처는 `NOTICE.md`.
