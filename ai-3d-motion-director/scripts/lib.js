'use strict';
// 공통 도구: 정적 서버, 헤드리스 브라우저(WebGL), 프레임 캡처, ffmpeg, Blender 찾기.
// launchBrowser/startServer 는 bangmotion-visual-director/scripts/lib.js (MIT, 같은 저자)를 바탕으로 줄여 옮겼다.
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

/** Node 24의 한글 경로 cpSync 충돌을 피하는 동기 디렉터리 복사. */
function copyDir(src, dest, { filter } = {}) {
  if (filter && !filter(src, dest)) return;
  const stat = fsSync.lstatSync(src);
  if (stat.isSymbolicLink()) throw new Error(`심볼릭 링크는 복사하지 않습니다: ${src}`);
  if (stat.isDirectory()) {
    fsSync.mkdirSync(dest, { recursive: true });
    for (const name of fsSync.readdirSync(src)) copyDir(path.join(src, name), path.join(dest, name), { filter });
  } else if (stat.isFile()) {
    fsSync.mkdirSync(path.dirname(dest), { recursive: true });
    fsSync.copyFileSync(src, dest);
  } else throw new Error(`일반 파일이나 폴더가 아닙니다: ${src}`);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.hdr': 'application/octet-stream', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8' };

async function launchBrowser({ quiet = false } = {}) {
  const { chromium } = require('playwright-core');
  const failures = [];
  const base = ['--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-sandbox'];
  const modes = [
    { name: 'd3d11', args: [...base, '--use-angle=d3d11'] },
    { name: 'gl', args: [...base, '--use-angle=gl'] },
    { name: 'swiftshader', args: [...base, '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  ];
  for (const channel of ['chrome', 'msedge']) {
    for (const mode of modes) {
      let browser;
      try {
        browser = await chromium.launch({ channel, headless: true, args: mode.args });
        const page = await browser.newPage();
        const gl = await page.evaluate(() => {
          const c = document.createElement('canvas');
          const g = c.getContext('webgl2');
          if (!g || g.isContextLost()) return null;
          const dbg = g.getExtension('WEBGL_debug_renderer_info');
          return dbg ? g.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.VERSION);
        });
        await page.close();
        if (!gl) throw new Error('WebGL2 컨텍스트 생성 실패');
        if (!quiet) console.log(`[브라우저] ${channel} / ${mode.name} / ${gl}`);
        return browser;
      } catch (error) {
        failures.push(`${channel}/${mode.name}: ${error.message.split('\n')[0]}`);
        if (browser) await browser.close().catch(() => {});
      }
    }
  }
  throw new Error(`Chrome/Edge 의 WebGL 실행에 실패했습니다.\n${failures.join('\n')}`);
}

function inside(root, target) {
  const r = path.relative(root, target);
  return r === '' || (!r.startsWith(`..${path.sep}`) && r !== '..' && !path.isAbsolute(r));
}

async function startServer(rootDir, { port = 0, host = '127.0.0.1' } = {}) {
  const root = await fs.realpath(path.resolve(rootDir));
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const pathname = decodeURIComponent(req.url.split('?')[0]).replaceAll('\\', '/');
      if (pathname.includes('\0') || pathname.split('/').includes('..')) { res.writeHead(403); return res.end(); }
      let file = path.resolve(root, `.${pathname}`);
      if (!inside(root, file)) { res.writeHead(403); return res.end(); }
      file = await fs.realpath(file);
      if (!inside(root, file)) { res.writeHead(403); return res.end(); }
      if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const content = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': content.length });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (error) {
      if (res.headersSent) return res.end();
      res.writeHead(['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code) ? 404 : 500); res.end();
    }
  });
  let candidate = port;
  for (;;) {
    try {
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(candidate, host, () => { server.off('error', reject); resolve(); }); });
      break;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || candidate === 0) throw error;
      candidate++;
    }
  }
  const p = server.address().port;
  return { url: `http://localhost:${p}`, port: p, close: () => new Promise((r) => { server.close(() => r()); server.closeAllConnections(); }) };
}

/** 프로젝트 폴더 경로 정리. index.html 이 있어야 한다. */
function projectPaths(dir) {
  const project = path.resolve(dir);
  if (!fsSync.existsSync(path.join(project, 'index.html'))) throw new Error(`프로젝트 폴더에 index.html 이 없습니다: ${project}`);
  return {
    project, index: path.join(project, 'index.html'),
    exportDir: path.join(project, 'export'), layersDir: path.join(project, 'export', 'layers'),
    blenderDir: path.join(project, 'blender'), outDir: path.join(project, 'out'),
  };
}

/** 프로젝트를 서버로 띄우고 clean 모드 페이지를 연다. */
async function openProject(dir, { width, height, scale = 1, layer = 'beauty', browser, quiet = false, beforeNavigate } = {}) {
  const paths = projectPaths(dir);
  const server = await startServer(paths.project);
  const ownBrowser = !browser;
  browser = browser || await launchBrowser({ quiet });
  const page = await browser.newPage({ viewport: { width: width || 1920, height: height || 1080 }, deviceScaleFactor: scale });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', (r) => errors.push(`요청 실패: ${r.url()}`));
  try {
    if (beforeNavigate) await beforeNavigate(page, server.url);
    await page.goto(`${server.url}/index.html?clean=1&paused=1&layer=${layer}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__directorReady === true, null, { timeout: 60000 });
  } catch (e) {
    // 준비 실패 시 브라우저·서버를 닫는다 — 안 닫으면 오류를 찍고도 프로세스가 끝나지 않아 검사가 끝없이 멈춘 것처럼 보인다(2026-11-19)
    await page.close().catch(() => {}); if (ownBrowser) await browser.close().catch(() => {}); await server.close().catch(() => {});
    throw new Error(`장면이 준비되지 않았습니다(__directorReady). 오류: ${errors.join(' | ') || e.message}`);
  }
  const meta = await page.evaluate(() => window.__director.meta);
  if (!width && (meta.width !== 1920 || meta.height !== 1080)) await page.setViewportSize({ width: meta.width, height: meta.height });
  await page.evaluate(() => document.fonts.ready);
  return { page, server, browser, meta, errors, paths,
    async close() { await page.close().catch(() => {}); if (ownBrowser) await browser.close().catch(() => {}); await server.close(); } };
}

async function captureAt(page, t, { omitBackground = false, scale = 'device' } = {}) {
  await page.evaluate(async (time) => {
    window.__director.seek(time);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, t);
  return page.screenshot({ type: 'png', omitBackground, scale, timeout: 60000 });
}

async function setLayer(page, layer) { await page.evaluate((l) => window.__director.setLayer(l), layer); }

function hasFFmpeg() { return spawnSync('ffmpeg', ['-version'], { stdio: 'ignore', windowsHide: true }).status === 0; }
function runFFmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { windowsHide: true });
    let err = '';
    child.stderr.on('data', (c) => { err = (err + c).slice(-12000); });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg 실패 (${code}): ${err}`))));
  });
}
function probe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=width,height,r_frame_rate,nb_read_frames:format=duration', '-of', 'json', file], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) return null;
  const j = JSON.parse(r.stdout);
  const s = j.streams[0] || {};
  const [a, b] = (s.r_frame_rate || '0/1').split('/').map(Number);
  return { width: s.width, height: s.height, fps: b ? a / b : 0, frames: Number(s.nb_read_frames), duration: Number(j.format?.duration) };
}

/** Blender 실행 파일 찾기: BLENDER_PATH → PATH → 기본 설치 폴더(최신 버전). */
function findBlender() {
  if (process.env.BLENDER_PATH && fsSync.existsSync(process.env.BLENDER_PATH)) return process.env.BLENDER_PATH;
  const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['blender'], { encoding: 'utf8', windowsHide: true });
  if (which.status === 0) { const p = which.stdout.split(/\r?\n/).find(Boolean); if (p) return p.trim(); }
  const candidates = [];
  if (process.platform === 'win32') {
    for (const base of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean)) {
      const dir = path.join(base, 'Blender Foundation');
      if (!fsSync.existsSync(dir)) continue;
      for (const v of fsSync.readdirSync(dir)) { const exe = path.join(dir, v, 'blender.exe'); if (fsSync.existsSync(exe)) candidates.push(exe); }
    }
    const steam = 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Blender\\blender.exe';
    if (fsSync.existsSync(steam)) candidates.push(steam);
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Blender.app/Contents/MacOS/Blender');
  } else candidates.push('/usr/bin/blender', '/snap/bin/blender');
  const found = candidates.filter((c) => fsSync.existsSync(c));
  found.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  return found[0] || null;
}

/** Blender 를 백그라운드로 실행. 진행률 줄(Fra:, [진행])은 콘솔에 그대로 흘린다. */
function runBlender(blender, script, args = [], { blend = null, onLine } = {}) {
  return new Promise((resolve, reject) => {
    const argv = ['-b', ...(blend ? [blend] : ['--factory-startup']), '--python-exit-code', '1', '-P', script, '--', ...args];
    const child = spawn(blender, argv, { windowsHide: true });
    let tail = '';
    const handle = (chunk) => {
      const text = chunk.toString('utf8');
      tail = (tail + text).slice(-20000);
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        if (onLine) onLine(line);
        else if (/^\[(진행|정보|경고|오류|완료)\]/.test(line) || /Error|Traceback/.test(line)) console.log('  ' + line);
      }
    };
    child.stdout.on('data', handle);
    child.stderr.on('data', handle);
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(tail) : reject(new Error(`Blender 실패 (${code})\n${tail.slice(-4000)}`))));
  });
}

function parseArgs(argv, { values = [], flags = [] } = {}) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const k = a.slice(2);
    if (flags.includes(k)) o[k] = true;
    else if (values.includes(k)) { if (argv[i + 1] === undefined) throw new Error(`${a} 값이 필요합니다.`); o[k] = argv[++i]; }
    else throw new Error(`알 수 없는 옵션: ${a}`);
  }
  return o;
}

async function writeJSON(file, data) { await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, JSON.stringify(data, null, 1)); }
async function readJSON(file) { return JSON.parse(await fs.readFile(file, 'utf8')); }

/** 이미지 여러 장을 라벨과 함께 격자로 붙인 PNG(브라우저 캔버스 사용). cells: [{ file|buffer, label }] */
async function contactSheet(browser, cells, { columns = 3, cellWidth = 640, title = '', out }) {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  const images = await Promise.all(cells.map(async (c) => (c.buffer || (c.file && fsSync.existsSync(c.file) ? await fs.readFile(c.file) : null))?.toString('base64') || null));
  const data = await page.evaluate(async ({ images, labels, columns, cellWidth, title }) => {
    const decoded = await Promise.all(images.map(async (b) => { if (!b) return null; const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); return i; }));
    const ref = decoded.find(Boolean);
    const cellH = ref ? Math.round(cellWidth * ref.naturalHeight / ref.naturalWidth) : Math.round(cellWidth * 9 / 16);
    const head = title ? 56 : 0, lab = 34, gap = 8;
    const rows = Math.ceil(images.length / columns);
    const c = document.createElement('canvas');
    c.width = columns * cellWidth + (columns + 1) * gap; c.height = head + rows * (cellH + lab + gap) + gap;
    const g = c.getContext('2d');
    g.fillStyle = '#0d1014'; g.fillRect(0, 0, c.width, c.height);
    g.font = '600 26px "Malgun Gothic", sans-serif'; g.fillStyle = '#fff';
    if (title) g.fillText(title, gap + 6, 38);
    decoded.forEach((img, i) => {
      const x = gap + (i % columns) * (cellWidth + gap), y = head + gap + Math.floor(i / columns) * (cellH + lab + gap);
      g.fillStyle = '#1b2029'; g.fillRect(x, y, cellWidth, cellH);
      if (img) g.drawImage(img, x, y, cellWidth, cellH);
      else { g.fillStyle = '#ff6b6b'; g.font = '600 22px "Malgun Gothic", sans-serif'; g.fillText('없음', x + 16, y + 36); }
      g.fillStyle = '#c9d2df'; g.font = '500 20px "Malgun Gothic", sans-serif'; g.fillText(labels[i] || '', x + 4, y + cellH + 24);
    });
    return c.toDataURL('image/png').split(',')[1];
  }, { images, labels: cells.map((c) => c.label), columns, cellWidth, title });
  await page.close();
  await fs.mkdir(path.dirname(out), { recursive: true });
  await fs.writeFile(out, Buffer.from(data, 'base64'));
  return out;
}

/** 두 PNG 의 픽셀 통계(평균 휘도, 표준편차)와 차이. */
async function imageStats(browser, buffers) {
  const page = await browser.newPage({ viewport: { width: 200, height: 200 } });
  const r = await page.evaluate(async (imgs) => {
    const out = [];
    for (const b of imgs) {
      if (!b) { out.push(null); continue; }
      const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode();
      const c = document.createElement('canvas'); c.width = 320; c.height = Math.round(320 * i.naturalHeight / i.naturalWidth);
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let s = 0, s2 = 0, n = d.length / 4;
      const lum = new Float32Array(n);
      for (let k = 0; k < n; k++) { const L = (d[k * 4] * 0.2126 + d[k * 4 + 1] * 0.7152 + d[k * 4 + 2] * 0.0722) / 255; lum[k] = L; s += L; s2 += L * L; }
      out.push({ mean: s / n, std: Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)), w: c.width, h: c.height, lum: Array.from(lum) });
    }
    return out;
  }, buffers.map((b) => (b ? b.toString('base64') : null)));
  await page.close();
  return r;
}

function main(fn) { fn().catch((e) => { console.error(`[오류] ${e.message}`); process.exitCode = 1; setTimeout(() => process.exit(1), 3000).unref(); }); } // 열린 핸들이 남아도 오류면 끝낸다

module.exports = { ROOT, copyDir, launchBrowser, startServer, inside, projectPaths, openProject, captureAt, setLayer, hasFFmpeg, runFFmpeg, probe,
  findBlender, runBlender, parseArgs, writeJSON, readJSON, contactSheet, imageStats, main };
