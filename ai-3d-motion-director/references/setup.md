# 설치·준비물·문제 해결

| 준비물 | 용도 | 없을 때 |
|---|---|---|
| Node.js 20+ | 모든 스크립트 | 필수. https://nodejs.org |
| Chrome 또는 Edge | 미리보기 캡처·검증·내보내기(헤드리스 WebGL) | 필수 |
| ffmpeg | MP4·합성 | Windows: `winget install Gyan.FFmpeg` / macOS: `brew install ffmpeg`. 없어도 HTML 제작 가능 |
| Blender 4.2+ (5.x 권장) | 그래픽 업그레이드 | Windows: `winget install BlenderFoundation.Blender`. 기본 설치 위치를 자동으로 찾고, 다른 곳이면 환경변수 `BLENDER_PATH` |
| GPU | Blender EEVEE 렌더(그래픽 카드로 그린다) | 내장 그래픽이면 느리다 — 초안 영상(`render-preview.js`)을 그대로 쓰거나 `--scale 50` |

설치: `node scripts/install.js` (Claude Code `~/.claude/skills/ai-3d-motion-director`, `--codex`, `--all`). 설치 폴더의 `scripts/` 에서 `npm install`(playwright-core와 es-module-lexer) 까지 한다.

## 문제 해결
| 증상 | 원인·해결 |
|---|---|
| `Chrome/Edge 의 WebGL 실행에 실패` | 브라우저 미설치 또는 GPU 차단. Chrome 설치 후 재시도(스크립트가 d3d11 → gl → SwiftShader 순으로 시도) |
| 미리보기가 검은 화면 + 빨간 오류 글 | scene.js 오류. 오류 줄을 고친다. `check.js` 가 콘솔 오류를 보여 준다 |
| `결정성 실패` | update(t) 에 누적 상태·Math.random·시계. `scene-contract.md §4` |
| `Blender 를 찾지 못했습니다` | 설치 또는 `BLENDER_PATH` 지정 |
| Blender 오브젝트 누락(compare 보고서) | id 규칙 위반·중복 이름. `ctx.add` id 확인 |
| Blender 렌더가 매우 느림 | 장면이 크다(오브젝트 수만 개면 1080p 프레임당 5초 이상). `--frames ref` 로 먼저 확인, `--scale 50`, 또는 초안 영상을 그대로 사용 |
| 업그레이드 후 화면이 하얗게 | 반사·노출 과다. `--frames ref` 로 확인하며 `--exposure` 수동 지정, 해당 재질 프리셋 약하게 |
| MP4 프레임 수 불일치 | 렌더 중단. `blender/<태그>/frames` 개수 확인 후 다시 실행 |
