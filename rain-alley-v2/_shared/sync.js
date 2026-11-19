'use strict';
// 세 형태 맞추기: (가) 내용 뼈대 content.js 를 각 프로젝트로 복사하고, sound.json 을 (가) 내용 소리 + (나) 형태별 스타일 소리로 만든다.
//   node rain-alley-v2/_shared/sync.js
const fs = require('node:fs');
const path = require('node:path');
const HERE = __dirname, ROOT = path.resolve(HERE, '..');
const STYLES = ['semi', 'anime', 'toon'];
const MUSIC = { file: '../_shared/sound/music_neon.wav', title: '비 오는 밤 신스 패드', artist: 'Agent Audio(Stable Audio 3 Medium) 생성', source: 'AI 생성(이 프로젝트용)', license: 'AI 생성 — 이 프로젝트 안에서만' };
const STYLE_SOUND = {
  semi: { music: { ...MUSIC, gain: -12, fadeIn: 1.5, fadeOut: 1.6 }, cues: [
    { t: 7.0, type: 'movement', sound: 'sfx:whoosh/fs-169867-swoosh.ogg', gain: -26, dur: 1.2, desc: '골목을 나서며 오른쪽으로 고개를 돌림(아주 약하게)' },
  ] },
  anime: { music: { ...MUSIC, gain: -10, fadeIn: 1.2, fadeOut: 1.6 }, cues: [
    { t: 6.3, type: 'build_up', sound: 'sfx:riser/fs-464250-echo-chromatic-riser-wav.ogg', gain: -22, dur: 1.4, desc: '번화가가 열리기 직전 반짝임' },
    { t: 7.7, type: 'reveal', sound: 'sfx:ding/fs-571513-soft-notifications-bell-ding-d.ogg', gain: -20, desc: '불빛이 한꺼번에 보이는 순간' },
  ] },
  toon: { music: { ...MUSIC, gain: -10, fadeIn: 0.6, fadeOut: 1.2 }, cues: [
    { t: 1.2, type: 'appear', sound: 'sfx:pop/fs-258269-mouth-pop.ogg', gain: -12, desc: '말풍선 "지직…"' },
    { t: 5.3, type: 'appear', sound: 'sfx:pop/fs-258269-mouth-pop.ogg', gain: -12, desc: '말풍선 "촤악~"' },
    { t: 6.6, type: 'scene_cut', sound: 'sfx:kit/whoosh.ogg', gain: -14, desc: '골목 밖으로 휙' },
    { t: 7.4, type: 'reveal', sound: 'sfx:kit/pop.ogg', gain: -12, desc: '번화가 짠' },
  ] },
};
const src = fs.readFileSync(path.join(HERE, 'content.js'), 'utf8');
const head = 'export const CONTENT = ';
const a = src.indexOf(head);
const m = /\r?\n\};\r?\n/.exec(src.slice(a));
const CONTENT = new Function(`return (${src.slice(a + head.length, a + m.index + m[0].indexOf('}') + 1)});`)();
for (const s of STYLES) {
  const dir = path.join(ROOT, s);
  fs.copyFileSync(path.join(HERE, 'content.js'), path.join(dir, 'content.js'));
  const st = STYLE_SOUND[s];
  const sound = {
    $comment: '자동 생성(_shared/sync.js): 내용 소리(layer content) = content.js CONTENT.sound, 스타일 소리(layer style) = sync.js STYLE_SOUND',
    mode: 'music-sfx', duration: CONTENT.duration, target: { lufs: -16, truePeak: -4 },
    music: { ...st.music, start: 0, offset: 0, layer: 'style' },
    ambience: CONTENT.sound.ambience.map((x) => ({ ...x, layer: 'content' })),
    cues: [...CONTENT.sound.cues, ...st.cues.map((c) => ({ ...c, layer: 'style' }))].sort((x, y) => x.t - y.t),
    voice: [],
  };
  fs.writeFileSync(path.join(dir, 'sound.json'), JSON.stringify(sound, null, 1));
  console.log(`[sync] ${s}: content.js 복사, sound.json (큐 ${sound.cues.length}개)`);
}
