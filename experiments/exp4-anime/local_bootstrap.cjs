// 설치본을 고치지 않고 임시 파일과 ffmpeg 옵션을 이 실험에 한정한다.
const path = require('node:path');
const fs = require('node:fs');
const tmp = path.join(__dirname, '.tmp');
fs.mkdirSync(tmp, { recursive: true });
process.env.TEMP = process.env.TMP = process.env.TMPDIR = tmp;
process.env.PYTHONDONTWRITEBYTECODE = '1';
process.env.BLENDER_PATH = 'C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe';
const lib = require('C:/Users/user/.claude/skills/ai-3d-motion-director/scripts/lib.js');
const run = lib.runFFmpeg;
lib.runFFmpeg = args => run(['-nostdin', ...args]);
