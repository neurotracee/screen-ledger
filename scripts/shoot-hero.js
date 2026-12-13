// 把 docs/hero.html 渲染成 README 主视觉图（1600×900），窗口始终不显示。
// 用法：npx electron scripts/shoot-hero.js [输出文件名]
const { app, BrowserWindow, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const outName = process.argv.find((a) => a.endsWith('.png') && !a.includes('electron.exe')) || 'hero-zh.png';
const outPath = path.join(__dirname, '..', 'docs', 'img', outName);

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    show: false,
    paintWhenInitiallyHidden: true,
    backgroundColor: '#0b0d14',
    webPreferences: { offscreen: true },
  });
  // 高分屏上窗口按设备像素算尺寸，必须把缩放折算回去，否则 1600px 版面会被裁掉一截
  const scale = screen.getPrimaryDisplay().scaleFactor || 1;
  win.webContents.setZoomFactor(1 / scale);
  await win.loadFile(path.join(__dirname, '..', 'docs', 'hero.html'));
  await new Promise((r) => setTimeout(r, 1200));
  const raw = await win.webContents.capturePage({ x: 0, y: 0, width: 1600, height: 900 });
  const image = raw.getSize().width === 1600 ? raw : raw.resize({ width: 1600, height: 900, quality: 'best' });
  fs.writeFileSync(outPath, image.toPNG());
  console.log('saved', outPath);
  app.quit();
});


