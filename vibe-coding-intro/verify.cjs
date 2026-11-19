// 실행: node verify.cjs — 실제 브라우저에서 사건·되감기·구도·성능을 검증한다.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const SKILL = 'C:/Users/user/.claude/skills/ai-3d-motion-director';
const { openProject, captureAt, contactSheet } = require(`${SKILL}/scripts/lib.js`);

(async () => {
  const sound = JSON.parse(await fs.readFile('sound.json', 'utf8'));
  const example = JSON.parse(await fs.readFile(`${SKILL}/examples/transport-styles/toon/sound.json`, 'utf8'));
  for (const key of ['title', 'artist', 'source', 'license', 'credit']) assert.equal(sound.music[key], example.music[key]);
  assert.equal(sound.duration, 30);
  assert.equal(sound.music.fadeOut, 1.5);
  const source = await fs.readFile('scene.js', 'utf8');
  assert(!/Math\.random|Date\.now|performance\.now|setInterval|\+=\s*dt/.test(source), '결정성을 깨는 코드');
  const h = await openProject('.');
  try {
    const result = await h.page.evaluate(async () => {
      const { CONTENT: C } = await import('./content.js');
      const d = window.__director, ctx = d.ctx, failures = [], tests = [];
      const check = (ok, label) => { if (!ok) failures.push(label); else tests.push(label); };
      check(d.duration === 30 && d.scenes.length === 5, '30초·5개 장면');
      check(d.scenes.every((s, i) => s.start === [0, 5, 12.5, 20, 26.5][i] && s.end === [5, 12.5, 20, 26.5, 30][i]), '장면 경계');
      const ids = d.ids();
      check(ids.length === new Set(ids).size && ids.every(id => /^[a-z][a-z0-9_]{0,47}$/.test(id)), '고유 id');
      const manifest = d.manifest();
      check(['laptop', 'slides_group', 'video_group', 'game_group'].every(id => manifest.objects.some(o => o.id === id && o.important)), '주인공 네 묶음 등록');
      check(manifest.lights.filter(l => l.castShadow).length === 1, '그림자 조명 하나');
      const state = (t) => {
        d.seek(t);
        return JSON.stringify(ids.map(id => {
          const o = ctx.get(id);
          return o ? [id, o.visible, o.position.toArray(), o.scale.toArray(), o.quaternion.toArray(), o.isPoints ? Array.from(o.geometry.attributes.position.array) : null] : null;
        }));
      };
      for (const t of [0, 2.5, 6.65, 10, 14.3, 15.6, 21.7, 23.2, 24.1, 25, 27.55, 29.5]) {
        const before = state(t); state(29 - t * 0.4);
        check(before === state(t), `${t}초 되감기 결정성`);
      }
      const flights = [
        ...C.appearances.slides.map((t, i) => [`slide_card_${i + 1}`, t]),
        ['video_screen', C.appearances.video[0]], ['clapper_board', C.appearances.video[1]],
        ['game_stage', C.appearances.game[0]], ['gamepad', C.appearances.game[1]],
      ];
      for (const [id, t] of flights) {
        d.seek(t - 0.001); const hidden = !ctx.get(id).visible;
        d.seek(t); const o = ctx.get(id), start = o.getWorldPosition(new ctx.THREE.Vector3());
        check(hidden && o.scale.length() === 0 && start.distanceTo(new ctx.THREE.Vector3(0, 1.65, 0.5)) < 1e-6, `${id} 화면 위치·축척 0에서 출발`);
        for (const offset of [0.1, 0.25, 0.4, 0.55, 0.7]) {
          d.seek(t + offset); const p = d.project(id);
          check(p && p.x0 >= 0 && p.x1 <= 1920 && p.y0 >= 0 && p.y1 <= 900, `${id} 비행 중 잘림 없음: ${offset}초`);
        }
        d.seek(29.5); check(ctx.get(id).visible, `${id} 마지막까지 유지`);
      }
      for (const [i, t] of C.events.stars.entries()) {
        d.seek(t - 0.01); const before = ctx.get(`collect_star_${i + 1}`).visible;
        d.seek(t);
        const character = ctx.get('game_character'), platform = ctx.get(`platform_grass_${i + 1}`);
        check(Math.abs(character.position.x - platform.position.x) < 1e-6 && Math.abs(character.position.y - (platform.position.y + 0.05)) < 1e-6, `別 ${i + 1} 획득 시 발판 착지`);
        const foot = character.getWorldPosition(new ctx.THREE.Vector3()).project(ctx.camera);
        const pad = d.project('gamepad');
        check((1 - foot.y) * 540 < pad.y0 - 8, `별 ${i + 1} 착지점이 게임패드 위로 보임`);
        d.seek(t + 0.3); check(before && !ctx.get(`collect_star_${i + 1}`).visible, `별 ${i + 1} 획득`);
      }
      for (const t of [27.31, 27.6, 28.29]) {
        d.seek(t);
        check(ctx.get('fx_final_sparkles').visible && ctx.finalSparkles.length === 3, `${t}초 마지막 별 세 개`);
      }
      d.seek(28.3); check(!ctx.get('fx_final_sparkles').visible, '마지막 별 퇴장');
      let maxTriangles = 0, maxCalls = 0;
      for (let i = 0; i <= 120; i++) {
        const t = i / 4; d.seek(t);
        const info = d.info(); maxTriangles = Math.max(maxTriangles, info.triangles); maxCalls = Math.max(maxCalls, info.calls);
        if (t >= 26.5) for (const id of ['laptop', 'slides_group', 'video_group', 'game_group']) {
          const p = d.project(id);
          check(p && !p.behind && p.x0 >= 1920 * 0.04 && p.x1 <= 1920 * 0.96 && p.y0 >= 1080 * 0.04 && p.y1 <= 1080 * 0.85, `${t}초 ${id} 전체 구도·자막 여백`);
        }
      }
      check(maxTriangles <= 300000 && maxCalls <= 300, '성능 예산');
      for (const t of [2.5, 5.85, 13.35, 20.85]) {
        d.seek(t);
        const visible = [...document.querySelectorAll('.d3-ov')].filter(e => e.style.display !== 'none' && +e.style.opacity > 0.95);
        const rectangles = visible.map(e => ({ text: e.textContent, r: e.getBoundingClientRect(), size: +getComputedStyle(e).fontSize.replace('px', '') }));
        check(rectangles.every(x => x.size >= 44 && x.r.left >= 57.6 && x.r.right <= 1862.4 && x.r.top >= 32.4 && x.r.bottom <= 1047.6), `${t}초 글자 크기·화면 여백`);
        for (let i = 0; i < rectangles.length; i++) for (let j = i + 1; j < rectangles.length; j++) {
          const a = rectangles[i].r, b = rectangles[j].r;
          check(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `${t}초 글자 겹침 없음: ${rectangles[i].text} / ${rectangles[j].text}`);
        }
      }
      d.seek(2.5);
      const title = [...document.querySelectorAll('.d3-ov')].find(e => e.textContent === C.title);
      check(title.getBoundingClientRect().width <= 1760 && title.getBoundingClientRect().height < 120, '제목 한 줄 표시');
      for (const text of [C.title, C.presenter, C.captions.find(c => c.role === 'final').text]) {
        const e = [...document.querySelectorAll('.d3-ov')].find(e => e.textContent === text), style = getComputedStyle(e);
        check(style.color === 'rgb(27, 22, 48)' && parseFloat(style.webkitTextStrokeWidth) === 0 && style.textShadow === 'none', `${text} 남색 채움·외곽선 없음`);
        if (text === C.presenter) check(style.fontSize === '52px' && +style.fontWeight >= 600 && +style.fontWeight <= 700, '강사명 크기·굵기');
      }
      d.seek(4.6);
      check([...document.querySelectorAll('.d3-ov')].filter(e => [C.title, C.presenter].includes(e.textContent)).every(e => e.style.display === 'none'), '제목·강사명 동시 퇴장');
      for (const t of [5, 12.5, 20, 26.5]) {
        d.seek(t - 0.0001); const p = ctx.camera.position.clone(), target = ctx.target.clone();
        d.seek(t + 0.0001);
        check(ctx.camera.position.distanceTo(p) < 0.01 && ctx.target.distanceTo(target) < 0.01, `${t}초 카메라 연속성`);
      }
      const camera = [2.5, 8.75, 16.25, 23.25, 29].map(t => { d.seek(t); return { t, position: ctx.camera.position.toArray(), target: ctx.target.toArray() }; });
      return { failures, passed: tests.length, maxTriangles, maxCalls, camera, content: C };
    });
    assert.deepEqual(h.errors, [], '브라우저 오류');
    const expected = [result.content.events.laptopLand, result.content.events.screenOn, ...result.content.events.typing, ...result.content.appearances.slides, ...result.content.events.slideTurns, ...result.content.appearances.video, result.content.events.clapper, ...result.content.appearances.game, ...result.content.events.stars, result.content.events.finale].sort((a, b) => a - b);
    assert.deepEqual(sound.cues.filter(c => c.layer === 'content').map(c => c.t).sort((a, b) => a - b), expected, '내용 효과음 시각');
    assert.deepEqual(result.failures, [], '장면 검증');
    const cells = [];
    for (const t of [2.5, 5.85, 6.65, 10.1, 13.35, 15.8, 20.85, 23.2, 24.1, 25, 26.5, 27.6, 29.5]) {
      const buffer = await captureAt(h.page, t);
      await fs.writeFile(path.join(h.paths.outDir, 'check', `t${t.toFixed(2).replace('.', '_')}.png`), buffer);
      cells.push({ buffer, label: `${t.toFixed(2)}초` });
    }
    await contactSheet(h.browser, cells, { columns: 4, cellWidth: 560, title: '사건 시각과 글자 배치 검증', out: path.join(h.paths.outDir, 'check', 'details.png') });
    delete result.content;
    await fs.writeFile('out/check/verification.json', JSON.stringify(result, null, 2) + '\n');
    console.log(`추가 검증 ${result.passed}개 통과 · 최대 삼각형 ${result.maxTriangles} · 드로우콜 ${result.maxCalls}`);
  } finally { await h.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
