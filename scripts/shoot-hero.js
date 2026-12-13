// 把 docs/hero.html 渲染成 README 主视觉图（2000×1000），窗口始终不显示。
// 用法：npx electron scripts/shoot-hero.js [输出文件名]
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const W = 2000;
const H = 1000;
const langArg = (process.argv.find((a) => a.startsWith('--lang=')) || '').split('=')[1] || '';
const outName = process.argv.find((a) => a.endsWith('.png') && !a.includes('electron.exe')) || (langArg === 'en' ? 'hero-en.png' : 'hero-zh.png');
const outPath = path.join(__dirname, '..', 'docs', 'img', outName);

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const win = new BrowserWindow({
    width: W,
    height: H,
    show: false,
    paintWhenInitiallyHidden: true,
    backgroundColor: '#eef1fd',
    webPreferences: { offscreen: true },
  });
  await win.loadFile(path.join(__dirname, '..', 'docs', 'hero.html'), {
    query: langArg ? { lang: langArg } : {},
  });
  await new Promise((r) => setTimeout(r, 300));

  // 窗口会被屏幕工作区夹小，改用页面缩放把 CSS 视口补回 2000×1000
  await new Promise((r) => setTimeout(r, 700));

  const raw = await win.webContents.capturePage({ x: 0, y: 0, width: 1440, height: 720 });
  const image = raw.resize({ width: W, height: H, quality: 'best' });
  fs.writeFileSync(outPath, image.toPNG());
  console.log('saved', outPath, 'from', raw.getSize().width + 'x' + raw.getSize().height);
  app.quit();
});




