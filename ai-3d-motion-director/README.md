# AI 3D 영상감독 (AI 3D Motion Director)

만들고 싶은 영상의 **소재 한 줄**만 말하면, AI가 영상감독처럼 목적을 판단하고 연출을 설계해 3D 모션그래픽(세미리얼 기본 · 애니메이션풍 · 미니어처 모형 · 아이소메트릭)을 효과음·배경음악과 함께 만들고, 확정된 연출을 초안 영상(Three.js)으로 바로 쓰거나 Blender(EEVEE)로 옮겨 고품질 MP4로 완성하는 Claude Code 스킬입니다.

```
소재 입력 → (필요할 때만) 질문 → 영상 제작(Three.js) → 미리보기 → 말로 수정 → 연출 확정
   → 초안 영상 그대로 사용(Three.js)  또는  고품질 완성본(Blender EEVEE)
```

사용자는 카메라 기법, 애니메이션, Blender, 렌더링 용어를 몰라도 됩니다.

## 이렇게 말하면 됩니다
- "화산이 폭발하는 과정을 영상으로 만들어 줘." → 어디에 쓸지 한 번만 묻고 제작
- "초등학교 수업 도입용 화산 폭발 영상" → 질문 없이 바로 제작
- "스마트폰이 분해되면서 내부 부품이 나타나는 광고 영상" → 바로 제작
- 미리보기 후: "카메라가 조금 더 천천히 다가갔으면", "폭발을 더 웅장하게", "조명이 너무 어두워"
- 확정: "좋아, 이대로 영상으로" → 초안 영상(`out/threejs-preview.mp4`)을 그대로 사용
- 확정: "좋아, 고화질로 뽑아 줘" → Blender EEVEE 고품질 렌더(스타일별 형태 다듬기 포함) + 원본과 비교 보고서
- 스타일 4종(`references/styles.md`, 갤러리 `gallery/styles.html`)과 소리(`references/sound-guide.md`, 번들 CC0 효과음 `sound/`) — 데모 `examples/transport-styles/`

> Three.js = 초안, Blender EEVEE = 완성. Cycles 렌더는 이 스킬에서 쓰지 않습니다. 사진 같은 실물감은 렌더 엔진보다 에셋(모델·텍스처)에서 나옵니다.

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
준비물: Node.js 18+, Chrome 또는 Edge, ffmpeg, Blender 4.2+(5.x 권장). 자세한 내용 `references/setup.md`.
```bash
node scripts/install.js            # Claude Code: ~/.claude/skills/ai-3d-motion-director
node scripts/install.js --all      # Claude Code + Codex + Antigravity
```

## 스크립트
```bash
node scripts/assets.js list                                      # 에셋 목록(add·build·verify 지원)
node scripts/new-project.js <폴더> --title "제목" --duration 20   # 새 영상 프로젝트
node scripts/serve.js <프로젝트> --open                            # 브라우저 미리보기(장면 칩·시간 이동)
node scripts/check.js <프로젝트>                                   # 자동 검사 + Contact Sheet
node scripts/render-preview.js <프로젝트>                          # Three.js 초안 영상 MP4
node scripts/blender-upgrade.js <프로젝트> --quality semi|draft     # 내보내기 → Blender(EEVEE) 업그레이드 → 합성 MP4
node scripts/compare.js <프로젝트>                                 # 원본 대 Blender 비교 보고서
node scripts/pipeline.js <프로젝트> --quality semi                 # 위 과정을 한 번에
```

## 구조
`SKILL.md`(진입점) · `references/`(대화·연출·계약·품질·검증·수정·Blender 이전) · `runtime/`(Three.js 장면 런타임·플레이어·kit) · `blender/`(복원·업그레이드·렌더) · `scripts/` · `templates/` · `library/`(검증된 3D 연출) · `examples/`.
기존 [bangmotion-visual-director](https://github.com/kimmokdong/bangmotion-visual-director)와의 관계·재사용 내역은 `references/architecture.md`, 출처는 `NOTICE.md`.
