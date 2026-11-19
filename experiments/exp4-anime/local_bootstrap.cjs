// ?ㅼ튂蹂몄쓣 怨좎튂吏 ?딄퀬 ?꾩떆 ?뚯씪怨?ffmpeg ?듭뀡?????ㅽ뿕???쒖젙?쒕떎.
const path = require('node:path');
const fs = require('node:fs');
const tmp = path.join(__dirname, '.tmp');
fs.mkdirSync(tmp, { recursive: true });
process.env.TEMP = process.env.TMP = process.env.TMPDIR = tmp;
process.env.PYTHONDONTWRITEBYTECODE = '1';
process.env.BLENDER_PATH = 'C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe';
const lib = require('C:/Users/hyunseung/.claude/skills/ai-3d-motion-director/scripts/lib.js');
const run = lib.runFFmpeg;
lib.runFFmpeg = args => run(['-nostdin', ...args]);

