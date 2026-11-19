// 실행: $env:NODE_OPTIONS='--require=./out/check/offline.cjs' 후 기존 검사 명령을 실행한다.
// 검사 도구만 메모리에서 연결해 서버·네트워크 없이 프로젝트 파일을 공급한다.
const fs = require('node:fs/promises');
const path = require('node:path');
const lib = require('C:/Users/user/.claude/skills/ai-3d-motion-director/scripts/lib.js');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };

lib.openProject = async (dir, { width, height, scale = 1, layer = 'beauty', browser, quiet = false } = {}) => {
  const paths = lib.projectPaths(dir), ownBrowser = !browser;
  browser = browser || await lib.launchBrowser({ quiet });
  const page = await browser.newPage({ viewport: { width: width || 1920, height: height || 1080 }, deviceScaleFactor: scale, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', r => errors.push(`요청 실패: ${r.url()}`));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://project.invalid') return route.abort();
    const file = path.resolve(paths.project, '.' + decodeURIComponent(url.pathname));
    if (!lib.inside(paths.project, file)) return route.fulfill({ status: 403, body: '' });
    try {
      const real = await fs.realpath(file);
      if (!lib.inside(paths.project, real)) return route.fulfill({ status: 403, body: '' });
      await route.fulfill({ contentType: MIME[path.extname(real)] || 'application/octet-stream', body: await fs.readFile(real) });
    } catch (error) {
      errors.push(`로컬 파일 읽기 실패: ${file}: ${error.message}`);
      await route.fulfill({ status: 404, body: '' });
    }
  });
  try {
    await page.goto(`https://project.invalid/index.html?clean=1&paused=1&layer=${layer}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__directorReady === true, null, { timeout: 60000 });
    const meta = await page.evaluate(() => window.__director.meta);
    await page.evaluate(() => document.fonts.ready);
    return { page, browser, meta, errors, paths, async close() {
      await page.close();
      if (ownBrowser) await browser.close();
    } };
  } catch (error) {
    await page.close();
    if (ownBrowser) await browser.close();
    throw new Error(`${error.message}\n${errors.join('\n')}`);
  }
};
