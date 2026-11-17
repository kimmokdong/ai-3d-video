# 소리 — 설명 방식 · 효과음 · 배경음악 · 믹스 · 검증

AI 는 소리를 들을 수 없다. 그래서 소리는 **느낌으로 판단하지 않고 잰다**: 큐 시각, 통합 음량(LUFS), 실제 피크, 모노 합산. 그리고 사람이 헤드폰으로 확인할 5개 시각을 넘긴다. "소리가 좋다"고 말하지 않는다.
작업 방식은 `~/.claude/skills/sound-effects`(Vox [@Voxyz_ai](https://x.com/Voxyz_ai/status/2109358372873183564) 의 sound-pass 방식)를 이 스킬에 맞게 옮긴 것이다. 효과음 파일은 `sound/`(전부 CC0)에 번들되어 있다 — 출처 `sound/README.md`, `sound/LICENSES.md`.

## 1. 묻는 것과 기본값
- **소리 일반은 묻지 않는다.** 목적별 기본값으로 넣고 미리보기에서 고치게 한다.
- **설명·수업 영상일 때만** "설명 방식"을 묻는다(다른 질문과 한 번에 묶어 최대 2개 — `director-dialogue.md` §4):
  > 설명은 어떻게 할까요? 1. 음악·효과음만(화면 글자로 설명) — **AI 추천** 2. 내레이션 3. 대화·이야기 4. 소리 없음
- `sound.json` 의 `mode`: `music-sfx` | `narration` | `dialogue` | `none`.

| 목적 | 기본 설명 방식 | 음악 | 효과음 |
|---|---|---|---|
| 개념·원리·과정 설명, 수업 | 음악·효과음만(질문했으면 답대로) | 잔잔한 배경(효과음보다 8~12dB 아래) | 장면 전환 휙(약하게), 등장 뿅, 강조 1~2번 |
| 제품 홍보 | 음악·효과음만 | 박자감 있는 곡, 큰 동작을 박자에 | 분해·공개 순간 임팩트 1번 |
| 공간 소개·감상 | 음악·환경음 | 분위기 곡 | 환경음(물·바람) 위주, 효과음 최소 |
| 스토리텔링 | 대화·이야기 | 장면 정서에 맞게 | 행동 소리(발걸음·문) |
| 사용자가 "조용히", "소리 빼고" | 소리 없음 | — | — |

**TTS 는 이 스킬 범위 밖이다.** 내레이션·대화를 고르면: 대본을 `sound.json` 의 `voice[]`(`t`, `text`, `speaker`, `file`)에 쓰고, 녹음 파일이 있으면 `file` 로 연결한다. 파일이 없으면 화면 글자로 전달되고 보고서에 "TTS 미연결"이 남는다.
연결 자리(나중에 사용자의 drama-studio TTS 를 붙일 곳): 환경변수 `AI3D_TTS_CMD` — 예: `AI3D_TTS_CMD="python C:/drama-studio/tts.py --text {text} --speaker {speaker} --out {out}"`. `scripts/sound.js synthesizeVoice()` 가 줄마다 실행해 `out/sound/voice_<n>.wav` 를 만든다. 음성이 있으면 음악은 사이드체인으로 자동으로 눌린다(덕킹).

## 2. 2층 설계와 소리
- **(가) 내용 뼈대**의 소리 = 내용에서 나오는 소리: 탈것·물건이 내는 소리, 환경음(강·숲), 정리 순간의 신호음. 스타일이 바뀌어도 그대로.
- **(나) 스타일 연출**의 소리 = 스타일 장치에 붙는 소리와 음악 선택: 카메라 휙(세미리얼은 약하게), 통통 등장 뿅·말풍선(애니메이션풍), 초점 딸깍(미니어처), 블록 조립·이름표 똑(아이소메트릭).
- `sound.json` 큐마다 `layer: "content" | "style"` 를 적어 둔다. 스타일을 바꾸면 `style` 큐만 다시 만든다.
- 연출 설계서 §2 장면표의 **효과음·음악 열**이 (가)의 소리, §3 의 소리 열이 (나)의 소리다.

## 3. `sound.json` (프로젝트 폴더)
```json
{
  "mode": "music-sfx", "duration": 10, "target": { "lufs": -16, "truePeak": -4 },
  "music": { "file": "sound/music.mp3", "offset": 0, "start": 0, "gain": -14, "fadeIn": 0.6, "fadeOut": 1.5,
             "title": "Carefree", "artist": "Kevin MacLeod", "source": "https://incompetech.com/...", "license": "CC BY 4.0", "credit": "\"Carefree\" Kevin MacLeod (incompetech.com) ..." },
  "ambience": [ { "file": "sound/river.wav", "start": 0, "end": 10, "gain": -4, "fade": 0.8, "source": "...", "license": "..." } ],
  "cues": [
    { "t": 2.0, "type": "movement", "sound": "sfx:kit/whoosh.ogg", "gain": -18, "desc": "카메라 이동", "layer": "style" },
    { "t": 2.05, "type": "oar", "sound": "sound/oar.wav", "gain": -3, "dur": 2.6, "desc": "노 젓는 소리", "layer": "content", "source": "...", "license": "..." }
  ],
  "voice": [ { "t": 0.5, "text": "옛날에는 ...", "speaker": "narrator", "file": null } ]
}
```
- `sfx:<경로>` = 스킬 번들(`sound/sfx/manifest.json` 기준 경로). 그 외 경로는 프로젝트 폴더 기준.
- `sound` 를 비우면 `type` 으로 기본 키트를 고른다(`movement`·`scene_cut`→whoosh, `appear`·`success`→pop, `click`, `build_up`→riser(다음 강조에서 **끝나게** `t` 를 앞당김), `reveal`→impact, `hover_or_small_ui`→tick, `bed`→ambience).
- `movement`·`scene_cut` 은 자동으로 2프레임 먼저 시작한다(`lead` 로 바꿀 수 있음). `dur` 를 주면 그 길이로 자르고 끝을 페이드.
- 번들 소리가 아닌 파일은 `source`·`license`(필요하면 `title`·`creator`·`credit`)를 반드시 적는다. 없으면 보고서에 **라이선스 미확인**으로 남고, 공개하지 말라고 알려야 한다.
- 우선순위: 음성 > 효과음 > 음악. 음악은 효과음보다 8~12dB 아래(소스 음량을 먼저 비슷하게 맞춘 뒤 `gain` 으로).

## 4. 소리 소재 구하기 (순서)
1. **번들 효과음**(`sound/sfx`, CC0) — UI·전환·등장·강조류. 자연·탈것·동물 같은 **소재 소리는 번들에 없다.**
2. **무료 CC0/CC BY 소리·음악 검색** — Freesound(CC0 필터: `https://freesound.org/search/?q=<단어>&f=license:"Creative Commons 0"`, 내려받기에 계정 필요 → 사용자에게 부탁), Kenney(CC0), incompetech(Kevin MacLeod, CC BY 4.0 — 크레딧 필수, 계정 없이 받음). Mixkit·Pixabay 는 영상 사용은 되지만 재배포 금지 → **프로젝트 폴더에만** 받고 스킬에는 절대 넣지 않는다.
   받기 전에 그 소리·곡의 페이지에서 **오늘의 라이선스**를 확인하고, `sound.json` 항목에 출처·라이선스를 적는다.
3. **Agent Audio 생성**(`mcp__agent-audio__generate_audio`, 로컬 Stable Audio) — 1·2 로 맞는 소리가 없을 때만, 쓸 수 있을 때만. 결과는 프로젝트 폴더에(번들 안 함), `license` 에 "AI 생성 — 이 프로젝트 안에서만"이라고 적는다. 음악도 같은 순서(검색 먼저, 생성은 마지막).
4. 받은·만든 소리는 소스 음량을 먼저 맞춘다(예: 효과음 −20 LUFS, 환경음 −30, 음악 −18 — `ffmpeg -af loudnorm=I=-20:TP=-3`). 그래야 `gain` 숫자가 의미를 가진다.

## 5. 실행
```
node <스킬>/scripts/sound.js <프로젝트>        # out/sound/mix.wav, SOUND.md, CREDITS.txt, report.json, waveform.png
```
- 미리보기 플레이어는 `out/sound/mix.wav` 가 있으면 🔊 단추가 생기고 **화면 시간 t 에 맞춰** 재생한다(탐색·장면 재생·속도·반복 추종, M 키 = 소리 켜기/끄기). 브라우저가 자동 재생을 막으면 화면을 한 번 누르면 된다. `sound.json` 을 고치면 `sound.js` 를 다시 돌리고 새로고침.
- `render-preview.js`·`blender-upgrade.js` 는 `sound.json` 이 있으면 믹스를 MP4 에 넣고(`--no-sound` 로 끔) **내보낸 MP4 에서** 음량을 다시 재서 `out/sound/final-<영상>.json` 에 남긴다.
- 음량: 목표 **−16 LUFS ±1, 실제 피크 −4 dBFS 이하**(sound-effects 기준, 휴대폰·AAC 압축 뒤에도 깨지지 않게). 피크 때문에 선형 정규화로 모자라면 이득 + 4배 오버샘플 리미터를 측정하며 최대 4번 맞춘다. 모노 합산도 함께 잰다.

## 6. 검증(보고 전에)
- [ ] `waveform.png` — 주황 세로선(큐 시각) 위치에 소리가 실제로 있는가, 끝이 잘리지 않았는가
- [ ] 큐 시각이 화면 사건과 맞는가: 큐 앞뒤 프레임을 MP4 에서 뽑아 확인(`ffmpeg -ss <t-0.1> -i out.mp4 -frames:v 1 a.png`, `-ss <t+0.1>`)
- [ ] 최종 MP4 음량이 목표 안인가(`final-*.json` 의 `issues` 가 비었는가), 모노도 크게 다르지 않은가
- [ ] 라이선스: `SOUND.md` 표에 **미확인**이 없는가. CC BY 곡은 `CREDITS.txt` 의 표기를 영상 설명에 넣으라고 알린다(한 번만)
- [ ] 사용자에게: 헤드폰으로 확인할 5개 시각(`SOUND.md` 끝), 음량 수치, 출처 요약. "소리가 좋다"고 하지 않는다
