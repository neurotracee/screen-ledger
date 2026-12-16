/*
 * 原地自动更新：
 * 1. 从白名单域名下载新版便携 zip 到临时目录（不覆盖正在运行的程序）；
 * 2. 解压到临时目录，核对 exe 与 package.json 版本号；
 * 3. 退出程序，由临时目录里的 PowerShell 助手等进程结束后，
 *    用 robocopy /E 把新文件覆盖进当前安装目录（不删除旧目录里的其他文件、不碰 data）；
 * 4. 重新启动同一路径的 exe。
 *
 * 因为安装目录与 exe 路径完全不变，桌面上已有的快捷方式仍指向同一个 exe，
 * 重启后就是新版本；用户数据在 %APPDATA%\screen-ledger\data，不在安装目录里，
 * 覆盖程序文件不会动到它。
 */
const { net } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn, execFile } = require('node:child_process');

const IDLE_TIMEOUT = 45000;
const TOTAL_TIMEOUT = 30 * 60 * 1000;

function safeName(s) {
  return String(s || '').replace(/[^0-9A-Za-z._-]/g, '_').slice(0, 40) || 'update';
}

/** 下载单个 URL 到 dest，回调 onProgress(0~100 或 -1)。返回 Promise<字节数>。 */
function downloadOne(url, dest, onProgress) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let idleTimer = null;
    let totalTimer = null;
    const finish = (fn, arg) => {
      if (settled) return;
      settled = true;
      clearTimeout(idleTimer);
      clearTimeout(totalTimer);
      fn(arg);
    };
    const file = fs.createWriteStream(dest);
    let bytes = 0;
    let expected = 0;
    const req = net.request({ url, method: 'GET', redirect: 'follow' });
    req.setHeader('User-Agent', 'screen-ledger-updater');

    const armIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        try {
          req.abort();
        } catch {
          /* ignore */
        }
        try {
          file.destroy();
        } catch {
          /* ignore */
        }
        finish(reject, new Error('timeout'));
      }, IDLE_TIMEOUT);
    };
    totalTimer = setTimeout(() => {
      try {
        req.abort();
      } catch {
        /* ignore */
      }
      try {
        file.destroy();
      } catch {
        /* ignore */
      }
      finish(reject, new Error('timeout'));
    }, TOTAL_TIMEOUT);
    armIdle();

    req.on('response', (res) => {
      const code = res.statusCode || 0;
      if (code < 200 || code >= 300) {
        res.resume();
        file.end();
        try {
          fs.unlinkSync(dest);
        } catch {
          /* ignore */
        }
        finish(reject, new Error(`HTTP ${code}`));
        return;
      }
      expected = Number(res.headers['content-length'] || 0) || 0;
      res.on('data', (chunk) => {
        armIdle();
        const buf = Buffer.from(chunk);
        bytes += buf.length;
        file.write(buf);
        if (expected > 0 && onProgress) onProgress(Math.min(99, Math.round((bytes / expected) * 100)));
      });
      res.on('end', () => {
        file.end(() => {
          if (bytes < 1024) {
            finish(reject, new Error('empty file'));
            return;
          }
          if (onProgress) onProgress(100);
          finish(resolve, bytes);
        });
      });
      res.on('error', (e) => {
        try {
          file.destroy();
        } catch {
          /* ignore */
        }
        finish(reject, e);
      });
    });
    req.on('error', (e) => {
      try {
        file.destroy();
      } catch {
        /* ignore */
      }
      finish(reject, e);
    });
    req.end();
  });
}

async function downloadAny(urls, dest, onProgress) {
  const errors = [];
  for (const u of urls || []) {
    try {
      const n = await downloadOne(u, dest, onProgress);
      return { ok: true, bytes: n, url: u };
    } catch (e) {
      errors.push(`${String(u).slice(0, 60)}: ${String(e && e.message ? e.message : e).slice(0, 60)}`);
      try {
        fs.unlinkSync(dest);
      } catch {
        /* ignore */
      }
    }
  }
  return { ok: false, detail: errors.join(' | ') };
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout: opts.timeout || 300000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ ok: !err, code: err && typeof err.code === 'number' ? err.code : 0, stdout: String(stdout || ''), stderr: String(stderr || ''), error: err ? String(err.message || err) : '' });
    });
  });
}

/** 解压 zip 到 stagingDir。优先用系统自带 tar.exe，失败再退回 PowerShell Expand-Archive。 */
async function extractZip(zip, stagingDir) {
  fs.mkdirSync(stagingDir, { recursive: true });
  const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  if (fs.existsSync(tar)) {
    const r = await run(tar, ['-xf', zip, '-C', stagingDir], { timeout: 300000 });
    if (r.ok) return { ok: true };
  }
  const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const r = await run(ps, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${stagingDir.replace(/'/g, "''")}' -Force`], { timeout: 600000 });
  return r.ok ? { ok: true } : { ok: false, detail: r.stderr || r.error };
}

function findPortableRoot(staging) {
  const direct = path.join(staging, '屏幕时间账本');
  if (fs.existsSync(path.join(direct, 'ScreenLedger.exe'))) return direct;
  for (const name of fs.readdirSync(staging)) {
    const d = path.join(staging, name);
    if (fs.statSync(d).isDirectory() && fs.existsSync(path.join(d, 'ScreenLedger.exe'))) return d;
  }
  if (fs.existsSync(path.join(staging, 'ScreenLedger.exe'))) return staging;
  return null;
}

function stagedVersion(newDir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(newDir, 'resources', 'app', 'package.json'), 'utf8'));
    return String(pkg.version || '');
  } catch {
    return '';
  }
}

const APPLY_SCRIPT = String.raw`param(
  [int]$WaitPid,
  [string]$NewDir,
  [string]$TargetDir,
  [string]$Exe,
  [string]$Payload,
  [string]$Log
)
$ErrorActionPreference = 'Continue'
function Log([string]$m) {
  try { Add-Content -LiteralPath $Log -Value ("{0} {1}" -f (Get-Date -Format 'HH:mm:ss'), $m) -Encoding UTF8 } catch {}
}
try {
  Log "wait for pid $WaitPid"
  $deadline = (Get-Date).AddSeconds(90)
  while ((Get-Date) -lt $deadline) {
    $p = Get-Process -Id $WaitPid -ErrorAction SilentlyContinue
    if (-not $p) { break }
    Start-Sleep -Milliseconds 300
  }
  Start-Sleep -Milliseconds 700

  # 只覆盖新包里有的文件：不删旧目录里的其他文件，也不碰 data 目录与 debug.log
  $ok = $false
  for ($i = 1; $i -le 6; $i++) {
    robocopy $NewDir $TargetDir /E /R:3 /W:1 /NFL /NDL /NJH /NJS /NP /XD data /XF debug.log | Out-Null
    $code = $LASTEXITCODE
    Log "robocopy try $i exit $code"
    if ($code -lt 8) { $ok = $true; break }
    Start-Sleep -Milliseconds 900
  }
  if ($ok) { Log 'apply ok' } else { Log 'apply failed, relaunching old build' }
} catch {
  Log ('error ' + $_.Exception.Message)
} finally {
  try {
    if (Test-Path -LiteralPath $Exe) {
      Start-Process -FilePath $Exe -WorkingDirectory $TargetDir
      Log 'relaunched'
    }
  } catch {
    Log ('relaunch error ' + $_.Exception.Message)
  }
  try {
    if ($Payload -and (Test-Path -LiteralPath $Payload)) { Remove-Item -LiteralPath $Payload -Recurse -Force -ErrorAction SilentlyContinue }
  } catch {}
}
`;

/**
 * 准备并启动替换助手。调用后主进程应尽快 app.quit()，让助手能覆盖 exe。
 */
function launchApply({ newDir, targetDir, exePath, payloadDir }) {
  const scriptPath = path.join(os.tmpdir(), `screen-ledger-apply-${process.pid}.ps1`);
  const logPath = path.join(os.tmpdir(), 'screen-ledger-update.log');
  fs.writeFileSync(scriptPath, APPLY_SCRIPT, 'utf8');
  const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const args = [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-WindowStyle',
    'Hidden',
    '-File',
    scriptPath,
    '-WaitPid',
    String(process.pid),
    '-NewDir',
    newDir,
    '-TargetDir',
    targetDir,
    '-Exe',
    exePath,
    '-Payload',
    payloadDir,
    '-Log',
    logPath,
  ];
  const child = spawn(ps, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  return { scriptPath, logPath };
}

/**
 * 完整流程：下载 → 解压 → 校验 → 启动助手。不在这里退出应用。
 * @param {{urls:string[], version:string, allowed:(u:string)=>boolean, onProgress?:(p:object)=>void}} opts
 */
async function prepareInstall(opts) {
  const { urls = [], version = '', allowed, onProgress } = opts;
  const safeUrls = urls.filter((u) => (allowed ? allowed(u) : /^https:\/\//.test(u)));
  if (!safeUrls.length) return { ok: false, error: 'no-url' };
  if (process.platform !== 'win32') return { ok: false, error: 'not-windows' };

  const targetDir = path.dirname(process.execPath);
  const exePath = process.execPath;
  // 开发模式下 exe 是 node_modules 里的 electron.exe，不能拿便携包覆盖它
  if (!appIsPackagedPath(targetDir)) return { ok: false, error: 'dev-mode' };

  const payloadDir = path.join(os.tmpdir(), `screen-ledger-update-${safeName(version)}-${Date.now()}`);
  const zip = path.join(payloadDir, 'package.zip');
  const staging = path.join(payloadDir, 'staging');
  fs.mkdirSync(payloadDir, { recursive: true });

  if (onProgress) onProgress({ phase: 'download', pct: 0 });
  const dl = await downloadAny(safeUrls, zip, (pct) => {
    if (onProgress) onProgress({ phase: 'download', pct });
  });
  if (!dl.ok) {
    try {
      fs.rmSync(payloadDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
    return { ok: false, error: 'download', detail: dl.detail };
  }

  if (onProgress) onProgress({ phase: 'extract' });
  const ex = await extractZip(zip, staging);
  if (!ex.ok) {
    try {
      fs.rmSync(payloadDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
    return { ok: false, error: 'extract', detail: ex.detail };
  }

  const newDir = findPortableRoot(staging);
  if (!newDir) {
    try {
      fs.rmSync(payloadDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
    return { ok: false, error: 'bad-package' };
  }
  const gotVer = stagedVersion(newDir);
  if (version && gotVer && gotVer !== version) {
    try {
      fs.rmSync(payloadDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
    return { ok: false, error: 'version-mismatch', detail: `${gotVer} != ${version}` };
  }

  if (onProgress) onProgress({ phase: 'apply' });
  const launched = launchApply({ newDir, targetDir, exePath, payloadDir });
  return { ok: true, targetDir, version: gotVer || version, log: launched.logPath };
}

function appIsPackagedPath(dir) {
  const low = String(dir).toLowerCase();
  return !low.includes(`${path.sep}node_modules${path.sep}electron`);
}

module.exports = { prepareInstall, downloadAny, extractZip, findPortableRoot };