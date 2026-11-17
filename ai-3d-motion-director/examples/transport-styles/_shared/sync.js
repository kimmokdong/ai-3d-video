'use strict';
// 네 스타일 데모 맞추기: (가) 내용 뼈대 content.js 를 각 프로젝트로 복사하고, sound.json 을 (가) 내용 소리 + (나) 스타일 소리로 만든다.
//   node examples/transport-styles/_shared/sync.js
// 스타일을 바꿀 때 (가)는 그대로 두고 (나)만 다시 만든다는 원칙을 데모에서도 지킨다: 내용 소리는 CONTENT.sound 한 곳에만 있다.
const fs = require('node:fs');
const path = require('node:path');

const HERE = __dirname;
const ROOT = path.resolve(HERE, '..');
const STYLES = ['semi', 'toon', 'miniature', 'iso'];

const MUSIC = {
  carefree: { file: '../_shared/sound/music_carefree_excerpt.mp3', title: 'Carefree', artist: 'Kevin MacLeod',
    source: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Carefree.mp3', license: 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
    credit: '"Carefree" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/' },
  wallpaper: { file: '../_shared/sound/music_wallpaper_excerpt.mp3', title: 'Wallpaper', artist: 'Kevin MacLeod',
    source: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Wallpaper.mp3', license: 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
    credit: '"Wallpaper" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License http://creativecommons.org/licenses/by/4.0/' },
};

// (나) 스타일 소리: 음악 선택·음량, 스타일 장치에 붙는 효과음
const STYLE_SOUND = {
  semi: { music: { ...MUSIC.wallpaper, gain: -15, fadeIn: 1.0, fadeOut: 1.8 }, cues: [
    { t: 2.0, type: 'movement', sound: 'sfx:whoosh/fs-169867-swoosh.ogg', gain: -22, dur: 1.2, desc: '카메라가 나룻배 쪽으로 천천히 이동' },
    { t: 5.0, type: 'movement', sound: 'sfx:whoosh/fs-169867-swoosh.ogg', gain: -20, dur: 1.2, desc: '카메라가 오른쪽(오늘날)으로 이동' },
    { t: 8.0, type: 'movement', sound: 'sfx:kit/whoosh.ogg', gain: -20, desc: '크레인 업 전경' },
  ] },
  toon: { music: { ...MUSIC.carefree, gain: -13, fadeIn: 0.3, fadeOut: 1.2 }, cues: [
    { t: 0.15, type: 'appear', sound: 'sfx:pop/fs-447910-plop.ogg', gain: -10, desc: '마을이 통통 세워짐 1' },
    { t: 0.5, type: 'appear', sound: 'sfx:kit/pop.ogg', gain: -10, desc: '마을이 통통 세워짐 2' },
    { t: 0.9, type: 'appear', sound: 'sfx:pop/fs-447910-plop.ogg', gain: -10, desc: '마을이 통통 세워짐 3' },
    { t: 1.3, type: 'appear', sound: 'sfx:kit/pop.ogg', gain: -10, desc: '마을이 통통 세워짐 4' },
    { t: 1.8, type: 'appear', sound: 'sfx:pop/fs-824189-pop-in-sfx.ogg', gain: -9, desc: '배·소달구지 등장' },
    { t: 2.35, type: 'appear', sound: 'sfx:pop/fs-258269-mouth-pop.ogg', gain: -9, desc: '말풍선 "영차"' },
    { t: 3.4, type: 'scene_cut', sound: 'sfx:kit/whoosh.ogg', gain: -11, desc: '휙 이동(소달구지로)' },
    { t: 3.65, type: 'appear', sound: 'sfx:pop/fs-258269-mouth-pop.ogg', gain: -9, desc: '말풍선 "음매"' },
    { t: 4.95, type: 'scene_cut', sound: 'sfx:kit/whoosh.ogg', gain: -11, desc: '휙 이동(다리로)' },
    { t: 5.35, type: 'appear', sound: 'sfx:pop/fs-258269-mouth-pop.ogg', gain: -9, desc: '말풍선 "부릉"' },
    { t: 6.4, type: 'scene_cut', sound: 'sfx:kit/whoosh.ogg', gain: -11, desc: '휙 이동(KTX로)' },
    { t: 6.55, type: 'appear', sound: 'sfx:pop/fs-258269-mouth-pop.ogg', gain: -9, desc: '말풍선 "슝"' },
  ] },
  miniature: { music: { ...MUSIC.carefree, gain: -15, fadeIn: 0.8, fadeOut: 1.5 }, cues: [
    { t: 2.0, type: 'hover_or_small_ui', sound: 'sfx:kit/tick.ogg', gain: -14, desc: '초점이 옛날 쪽으로(렌즈 딸깍)' },
    { t: 5.2, type: 'hover_or_small_ui', sound: 'sfx:kit/tick.ogg', gain: -14, desc: '초점이 오늘날 쪽으로(렌즈 딸깍)' },
  ] },
  iso: { music: { ...MUSIC.carefree, gain: -15, fadeIn: 0.5, fadeOut: 1.5 }, cues: [
    ...[0.1, 0.4, 0.7, 1.0, 1.3, 1.6].map((t, i) => ({ t, type: 'appear', sound: i % 2 ? 'sfx:kit/pop.ogg' : 'sfx:pop/fs-447910-plop.ogg', gain: -13, desc: `블록이 솟아 조립 ${i + 1}` })),
    { t: 2.0, type: 'movement', sound: 'sfx:kit/whoosh.ogg', gain: -18, desc: '왼쪽(옛날 구역)으로 이동' },
    { t: 2.5, type: 'hover_or_small_ui', sound: 'sfx:kit/tick.ogg', gain: -10, desc: '이름표 나룻배' },
    { t: 2.8, type: 'hover_or_small_ui', sound: 'sfx:kit/tick.ogg', gain: -10, desc: '이름표 소달구지' },
    { t: 4.95, type: 'movement', sound: 'sfx:kit/whoosh.ogg', gain: -18, desc: '오른쪽(오늘날 구역)으로 이동' },
    { t: 5.5, type: 'hover_or_small_ui', sound: 'sfx:kit/tick.ogg', gain: -10, desc: '이름표 자동차' },
    { t: 5.9, type: 'hover_or_small_ui', sound: 'sfx:kit/tick.ogg', gain: -10, desc: '이름표 KTX' },
  ] },
};

(async () => {
  // content.js 는 브라우저용 ES 모듈(three import 포함)이라 Node 에서 직접 못 읽는다 → CONTENT 객체 리터럴만 잘라 평가
  const src = fs.readFileSync(path.join(HERE, 'content.js'), 'utf8');
  const head = 'export const CONTENT = ';
  const a = src.indexOf(head);
  const m = /\r?\n\};\r?\n/.exec(src.slice(a));
  if (a < 0 || !m) throw new Error('content.js 에서 CONTENT 객체를 찾지 못했습니다.');
  const CONTENT = new Function(`return (${src.slice(a + head.length, a + m.index + m[0].indexOf('}') + 1)});`)();
  for (const s of STYLES) {
    const dir = path.join(ROOT, s);
    fs.copyFileSync(path.join(HERE, 'content.js'), path.join(dir, 'content.js'));
    const st = STYLE_SOUND[s];
    const sound = {
      $comment: '자동 생성(_shared/sync.js): 내용 소리(layer content)는 content.js CONTENT.sound, 스타일 소리(layer style)는 sync.js STYLE_SOUND',
      mode: 'music-sfx', duration: CONTENT.duration, target: { lufs: -16, truePeak: -4 },
      music: { ...st.music, start: 0, offset: 0, layer: 'style' },
      ambience: CONTENT.sound.ambience.map((a) => ({ ...a, layer: 'content' })),
      cues: [...CONTENT.sound.cues, ...st.cues.map((c) => ({ ...c, layer: 'style' }))].sort((x, y) => x.t - y.t),
      voice: [],
    };
    fs.writeFileSync(path.join(dir, 'sound.json'), JSON.stringify(sound, null, 1));
    console.log(`[sync] ${s}: content.js 복사, sound.json (큐 ${sound.cues.length}개)`);
  }
})();

