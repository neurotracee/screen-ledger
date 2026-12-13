/*
 * 开发自检：直接在 Electron 里跑一次检查更新，不经过界面。
 * 用法： node_modules\electron\dist\electron.exe scripts\test-update.js [--lang=en] [--source=github]
 */
const { app } = require('electron');
const path = require('node:path');
const updater = require('../update');

const arg = (name, def) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=')[1] : def;
};

app.whenReady().then(async () => {
  const pkg = require(path.join(__dirname, '..', 'package.json'));
  updater.setVersionForUA(pkg.version);
  const lang = arg('lang', 'zh');
  const source = arg('source', 'auto');
  const started = Date.now();
  const res = await updater.checkUpdate({ current: pkg.version, lang, source });
  console.log(`耗时 ${Date.now() - started} ms`);
  console.log(JSON.stringify(res, null, 2));
  app.quit();
});
