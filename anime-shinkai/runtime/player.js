// 미리보기 플레이어 UI — 재생/일시정지, 시간 이동, 장면별 재생, 속도, 반복.
// 화면 상태는 director 의 renderAt(t) 가 만든다. 이 UI 는 시간만 바꾼다.
export function createPlayer(api, state, root) {
  const bar = document.createElement('div');
  bar.className = 'd3-bar';
  bar.innerHTML = `
    <div class="d3-row">
      <button class="d3-btn d3-play" title="재생/일시정지 (Space)">▶</button>
      <button class="d3-btn d3-step" data-step="-1" title="한 프레임 뒤로 (←)">⏮</button>
      <button class="d3-btn d3-step" data-step="1" title="한 프레임 앞으로 (→)">⏭</button>
      <div class="d3-time"><b>0.00</b> / ${api.duration.toFixed(2)}초</div>
      <div class="d3-track">
        <div class="d3-segs"></div>
        <input class="d3-range" type="range" min="0" max="${api.duration}" step="${1 / api.fps}" value="0" aria-label="시간">
      </div>
      <select class="d3-speed" title="재생 속도"><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1" selected>1×</option></select>
      <label class="d3-loop" title="반복 재생"><input type="checkbox" checked> 반복</label>
      <button class="d3-btn d3-sound" title="소리 켜기/끄기 (M) — scripts/sound.js 가 만든 out/sound/mix.wav" hidden>🔇</button>
    </div>
    <div class="d3-scenes"></div>`;
  root.appendChild(bar);
  const $ = (s) => bar.querySelector(s);
  const playBtn = $('.d3-play'), range = $('.d3-range'), time = $('.d3-time b');
  const segs = $('.d3-segs'), chips = $('.d3-scenes');

  api.scenes.forEach((s, i) => {
    const seg = document.createElement('div');
    seg.className = 'd3-seg';
    seg.style.left = (s.start / api.duration) * 100 + '%';
    seg.style.width = ((s.end - s.start) / api.duration) * 100 + '%';
    seg.title = `${i + 1}. ${s.label} (${s.start.toFixed(1)}–${s.end.toFixed(1)}초)`;
    segs.appendChild(seg);
    const chip = document.createElement('button');
    chip.className = 'd3-chip';
    chip.dataset.id = s.id;
    chip.innerHTML = `<span>${i + 1}</span>${escapeHtml(s.label)} <em>${s.start.toFixed(1)}–${s.end.toFixed(1)}s</em>`;
    chip.title = '이 장면만 재생';
    chip.onclick = () => api.playScene(s.id);
    chips.appendChild(chip);
  });

  playBtn.onclick = () => (state.playing ? api.pause() : api.play());
  bar.querySelectorAll('.d3-step').forEach((b) => (b.onclick = () => api.seek(state.time + Number(b.dataset.step) / api.fps)));
  range.oninput = () => api.seek(Number(range.value));
  $('.d3-speed').onchange = (e) => api.setSpeed(Number(e.target.value));
  $('.d3-loop input').onchange = (e) => api.setLoop(e.target.checked);

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
    if (e.code === 'Space') { e.preventDefault(); state.playing ? api.pause() : api.play(); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); api.seek(state.time + (e.shiftKey ? 0.5 : 1 / api.fps)); }
    else if (e.code === 'ArrowLeft') { e.preventDefault(); api.seek(state.time - (e.shiftKey ? 0.5 : 1 / api.fps)); }
    else if (e.code === 'Home') { e.preventDefault(); api.seek(0); }
    else if (e.code === 'KeyM') { e.preventDefault(); sound.toggle(); }
    else if (/^Digit[1-9]$/.test(e.code)) { const s = api.scenes[Number(e.code.slice(5)) - 1]; if (s) api.playScene(s.id); }
  });

  // 소리: out/sound/mix.wav(scripts/sound.js 결과)를 화면 시간 t 에 맞춰 재생한다. 화면이 기준이고 소리가 따라간다.
  const sound = createSound(api, state, $('.d3-sound'));

  api.on((st) => {
    sound.sync(st);
    playBtn.textContent = st.playing ? '❚❚' : '▶';
    time.textContent = st.time.toFixed(2);
    if (document.activeElement !== range) range.value = String(st.time);
    const cur = api.scenes.find((s) => st.time >= s.start && st.time < s.end) || api.scenes[api.scenes.length - 1];
    chips.querySelectorAll('.d3-chip').forEach((c) => c.classList.toggle('on', c.dataset.id === cur.id));
  });
  return bar;
}
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function createSound(api, state, btn) {
  const audio = new Audio();
  audio.preload = 'auto';
  let ready = false, muted = false, blocked = false;
  const label = () => { btn.textContent = !muted && !blocked ? '🔊' : '🔇'; btn.title = blocked ? '눌러서 소리 켜기 (브라우저가 자동 재생을 막음)' : '소리 켜기/끄기 (M)'; };
  fetch('./out/sound/mix.wav', { method: 'HEAD' }).then((r) => {
    if (!r.ok) return;
    audio.src = './out/sound/mix.wav?v=' + (r.headers.get('content-length') || '') ;
    ready = true; btn.hidden = false; label(); sync(state);
  }).catch(() => {});
  function sync(st) {
    if (!ready) return;
    audio.playbackRate = st.speed;
    const want = st.playing && !muted;
    if (!want) { if (!audio.paused) audio.pause(); return; }
    // 탐색·반복·장면 재생으로 화면 시간이 뛰면 소리도 그 자리로(0.12초 넘게 어긋나면 맞춤)
    if (Math.abs(audio.currentTime - st.time) > 0.12) audio.currentTime = Math.min(st.time, Math.max(0, (audio.duration || 1e9) - 0.01));
    if (audio.paused) audio.play().then(() => { blocked = false; label(); }).catch(() => { blocked = true; label(); });
  }
  const resume = () => { if (blocked) { blocked = false; sync(state); } };
  window.addEventListener('pointerdown', resume);
  window.addEventListener('keydown', resume);
  btn.onclick = (e) => { e.stopPropagation(); if (blocked) { blocked = false; muted = false; } else muted = !muted; label(); sync(state); };
  return { sync, toggle() { muted = !muted; label(); sync(state); } };
}
