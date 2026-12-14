// 离线手工打包：不联网下载 electron，直接用本地 node_modules/electron/dist，
// 再用 resedit 写入图标与版本信息。用途：网络证书被拦截、electron-packager 拉不到包时兜底。
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, 'ScreenLedger-win32-x64');
const SRC = path.join(ROOT, 'node_modules', 'electron', 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const VERSION = pkg.version;

function rmrf(p) {
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}

rmrf(OUT);
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(SRC, OUT, { recursive: true });

// electron.exe -> ScreenLedger.exe
const from = path.join(OUT, 'electron.exe');
const exe = path.join(OUT, 'ScreenLedger.exe');
fs.renameSync(from, exe);

// 写图标与版本信息
const ResEdit = require('resedit');
const data = fs.readFileSync(exe);
const pe = ResEdit.NtExecutable.from(data, { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(pe);
const icoFile = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(ROOT, 'assets', 'icon.ico')));
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
  res.entries, 1, 1033, icoFile.icons.map((i) => i.data)
);
const viList = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
if (viList.length) {
  const vi = viList[0];
  vi.setStringValues(
    { lang: 1033, codepage: 1200 },
    {
      ProductName: '屏幕时间账本',
      FileDescription: '屏幕时间账本',
      CompanyName: 'Screen Ledger',
      LegalCopyright: 'GPL-3.0',
      OriginalFilename: 'ScreenLedger.exe',
      InternalName: 'ScreenLedger',
    }
  );
  vi.setFileVersion(...VERSION.split('.').map(Number), 1033);
  vi.setProductVersion(...VERSION.split('.').map(Number), 1033);
  vi.outputToResourceEntries(res.entries);
}
res.outputResource(pe);
fs.writeFileSync(exe, Buffer.from(pe.generate()));
fs.rmSync(path.join(OUT, 'resources', 'default_app.asar'), { force: true });

// 复制应用源码到 resources/app，忽略规则与 electron-packager 保持一致
const IGNORE = /^(\.demo|dist|docs|\.git|icon-test|shot-|toast-|\.tmp-|\.github|\.signpath|packaging|scripts|node_modules|.*\.log$|README|llms|MODIFICATIONS|CODE_SIGNING_POLICY|assets[\\/]icon-1024\.png)/;
const APP = path.join(OUT, 'resources', 'app');
fs.mkdirSync(APP, { recursive: true });
for (const name of fs.readdirSync(ROOT)) {
  if (IGNORE.test(name)) continue;
  const s = path.join(ROOT, name);
  const t = path.join(APP, name);
  const st = fs.statSync(s);
  if (st.isDirectory()) {
    // 只带运行必需目录
    if (!['assets', 'renderer', 'sidecar'].includes(name)) continue;
    fs.cpSync(s, t, { recursive: true });
  } else {
    fs.copyFileSync(s, t);
  }
}

// 1024 源图只用于出图，不进包
fs.rmSync(path.join(APP, 'assets', 'icon-1024.png'), { force: true });

// 必需的生产依赖
const keep = ['electron-log'];
for (const dep of keep) {
  const s = path.join(ROOT, 'node_modules', dep);
  if (fs.existsSync(s)) fs.cpSync(s, path.join(APP, 'node_modules', dep), { recursive: true });
}

console.log('packed', OUT, fs.statSync(exe).size);