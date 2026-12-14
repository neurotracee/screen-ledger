/*
 * 检查更新（复刻 PDF 隐私打码工具 pdfmask_update.py 的判定逻辑，换成 Node/Electron 实现）
 *
 * 沿用同一套约定：
 * 1. 不放宽证书校验。只用 Electron net（走系统代理、严格验证证书）与 Node https
 *    （直连、同样严格验证）；失败就如实报错，绝不 CERT_NONE。
 * 2. 下载地址必须落在白名单域名内，即使接口被污染也不会把用户送到陌生站点。
 * 3. 全程只读公开的版本号，不上传任何本地内容；只有用户点「检查更新」或开着
 *    自动检查时才会发这一次请求。
 * 4. 版本号四段（主.次.修订.小版本），三段写法补 0 再比。
 * 5. 翻页取 releases：Gitee 的列表是旧→新排，只取一页会永远查不到最新版。
 * 6. 限流（403/429）不等于连不上：不重试，直接换通道，并如实说明。
 * 7. 首选通道给 3 轮、备用 2 轮，每轮先系统代理再直连，轮间暂停。
 * 8. 下载优先指回 Gitee（国内 GitHub 资产 CDN 基本下不动）。
 */
const { net } = require('electron');
const https = require('node:https');

const GITHUB_REPO = 'neurotracee/screen-ledger';
// 镜像到 Gitee 之后填上 'bio234/screen-ledger' 即自动启用第二通道；留空就只有 GitHub。
const GITEE_REPO = 'bio234/screen-ledger';

const GITHUB_API = `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=20`;
const GITEE_API = GITEE_REPO ? `https://gitee.com/api/v5/repos/${GITEE_REPO}/releases?per_page=20` : '';
const GITHUB_PAGE = `https://github.com/${GITHUB_REPO}/releases/latest`;
const GITEE_PAGE = GITEE_REPO ? `https://gitee.com/${GITEE_REPO}/releases/latest` : '';
const GITEE_DL = GITEE_REPO ? `https://gitee.com/${GITEE_REPO}/releases/download/%s/%s` : '';

const UPDATE_TIMEOUT = 10000;   // 单次请求上限（毫秒）。太短会把移动网络误判成断网
const CHANNEL_TRIES = 3;        // 首选通道最多试几轮
const CHANNEL_TRIES_FALLBACK = 2;
const RETRY_PAUSE = [500, 1200];
const CHANNEL_BUDGET = 24000;   // 单个通道累计最多花多久
const API_PER_PAGE = 20;
const API_MAX_PAGES = 5;

// 只接受这些域名下的下载地址（含子域）
const ALLOWED_HOSTS = [
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'codeload.github.com',
  'gitee.com',
  'giteeusercontent.com',
];

// 本平台认的安装包后缀。Electron 这边可能是安装版 exe，也可能是便携 zip
const PLATFORM_SUFFIXES = ['.exe', '.zip'];

const VER_SEG = 4;

/* ------------------------------------------------------------------ 基础工具 */

function allowedDownload(url) {
  try {
    const u = new URL(String(url || ''));
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_HOSTS.some((h) => host === h || host.endsWith('.' + h));
  } catch {
    return false;
  }
}

function verTuple(text) {
  const nums = String(text || '').match(/\d+/g);
  if (!nums) return null;
  const t = nums.slice(0, VER_SEG).map(Number);
  while (t.length < VER_SEG) t.push(0);
  return t;
}

function verText(t) {
  return (t || []).join('.');
}

function assetVer(name) {
  const m = String(name || '').match(/(\d+\.\d+(?:\.\d+){0,2})/);
  return m ? verTuple(m[1]) : null;
}

const STRONG_RE = /^[ \t]*(?:更新级别\s*[：:]\s*强烈建议|<!--\s*update\s*:\s*force\s*-->)/im;

/** 正文里的更新级别：只有「强烈建议」一档，而且永远只是建议，用户能关。 */
function updateStrong(body) {
  return STRONG_RE.test(String(body || ''));
}

/* ------------------------------------------------- 发布正文 → 弹窗里的小清单 */

const HEAD_RE = /^#{1,4}\s*(更新内容|更新亮点|主要变化|亮点|what'?s new|highlights|changes)\s*$/i;
const ANY_HEAD_RE = /^#{1,6}\s+\S/;

function stripMd(line) {
  return String(line)
    .replace(/^\s*[-*+]\s+/, '')
    .replace(/^\s*\d+[.)]\s+/, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 从 Release 正文里抽「更新内容」：先找小节标题，找不到就退化成全部条目。
 * 返回纯文本条目数组，界面直接列出来，不渲染 HTML。
 */
function parseDigest(body, limitItems = 6) {
  const lines = String(body || '').replace(/\r/g, '').split('\n');
  const pick = (from, to) => {
    const out = [];
    for (let i = from; i < to; i += 1) {
      const raw = lines[i];
      if (!raw || !/^\s*(?:[-*+]|\d+[.)])\s+/.test(raw)) continue;
      const s = stripMd(raw);
      if (!s || s.length < 2) continue;
      out.push(s.length > 120 ? s.slice(0, 119) + '…' : s);
      if (out.length >= limitItems) break;
    }
    return out;
  };

  const start = lines.findIndex((l) => HEAD_RE.test(l.trim()));
  if (start >= 0) {
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i += 1) {
      if (ANY_HEAD_RE.test(lines[i].trim())) {
        end = i;
        break;
      }
    }
    const out = pick(start + 1, end);
    if (out.length) return out;
  }
  return pick(0, lines.length);
}

/* --------------------------------------------------------------- 通道与语言 */

function channels(preferGitee) {
  const gh = { label: 'GitHub', api: GITHUB_API, page: GITHUB_PAGE };
  const gt = GITEE_REPO ? { label: 'Gitee', api: GITEE_API, page: GITEE_PAGE } : null;
  const list = preferGitee && gt ? [gt, gh] : [gh, gt].filter(Boolean);
  return list;
}

/** 设置里的更新源：auto / gitee / github。auto 时中文界面先 Gitee，其余先 GitHub。 */
function resolveSource(pref, lang) {
  const p = String(pref || 'auto').toLowerCase();
  if (p === 'gitee' && GITEE_REPO) return 'gitee';
  if (p === 'github') return 'github';
  if (!GITEE_REPO) return 'github';
  return String(lang || '').toLowerCase().startsWith('en') ? 'github' : 'gitee';
}

/* ------------------------------------------------------------------- 网络层 */

class RateLimited extends Error {
  constructor(code) {
    super(`HTTP ${code}`);
    this.code = code;
  }
}

let userAgent = 'ScreenLedger/0.0.0';
function setVersionForUA(v) {
  userAgent = `ScreenLedger/${v || '0.0.0'} (+https://github.com/${GITHUB_REPO})`;
}

/** Electron net：跟随系统代理，证书严格校验。 */
function fetchViaNet(url, timeout) {
  return new Promise((resolve, reject) => {
    const req = net.request({ url, method: 'GET', redirect: 'follow' });
    let done = false;
    const finish = (fn, arg) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      fn(arg);
    };
    const timer = setTimeout(() => {
      try {
        req.abort();
      } catch {
        /* already gone */
      }
      finish(reject, Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }));
    }, timeout);
    req.setHeader('User-Agent', userAgent);
    req.setHeader('Accept', 'application/vnd.github+json, application/json');
    req.on('response', (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(Buffer.from(c)));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        const code = res.statusCode;
        if (code === 403 || code === 429) {
          finish(reject, new RateLimited(code));
          return;
        }
        if (code < 200 || code >= 300) {
          finish(reject, new Error(`HTTP ${code}`));
          return;
        }
        finish(resolve, body);
      });
      res.on('error', (e) => finish(reject, e));
    });
    req.on('error', (e) => finish(reject, e));
    req.end();
  });
}

/** Node https：直连（绕过系统代理），证书同样严格校验，手动跟 302。 */
function fetchDirect(url, timeout, hops = 0) {
  return new Promise((resolve, reject) => {
    if (hops > 3) {
      reject(new Error('too many redirects'));
      return;
    }
    const req = https.get(
      url,
      {
        headers: { 'User-Agent': userAgent, Accept: 'application/vnd.github+json, application/json' },
        timeout,
      },
      (res) => {
        const code = res.statusCode || 0;
        if (code >= 300 && code < 400 && res.headers.location) {
          res.resume();
          const next = new URL(res.headers.location, url).toString();
          fetchDirect(next, timeout, hops + 1).then(resolve, reject);
          return;
        }
        if (code === 403 || code === 429) {
          res.resume();
          reject(new RateLimited(code));
          return;
        }
        if (code < 200 || code >= 300) {
          res.resume();
          reject(new Error(`HTTP ${code}`));
          return;
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        res.on('error', reject);
      },
    );
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    req.on('error', reject);
  });
}

/* --------------------------------------------------------------- 拉 releases */

function withPage(api, page) {
  return page <= 1 ? api : `${api}&page=${page}`;
}

async function fetchJson(url, timeout) {
  try {
    return await fetchViaNet(url, timeout);
  } catch (e) {
    // 限流不重试：换通道比在同一接口上磨更快，而且换通道还能拿到下载地址
    if (e instanceof RateLimited) throw e;
    return fetchDirect(url, timeout);
  }
}

/**
 * 取一个通道的全部 release（翻页）。任何一页失败就整体失败，交给外层换通道重试。
 * 看到一页条数少于 per_page 就说明到底了。
 */
async function fetchReleases(ch, tries, budgetMs) {
  const started = Date.now();
  let lastErr = null;
  for (let round = 0; round < tries; round += 1) {
    try {
      const all = [];
      for (let page = 1; page <= API_MAX_PAGES; page += 1) {
        const left = budgetMs - (Date.now() - started);
        if (left < 1500) break;
        const text = await fetchJson(withPage(ch.api, page), Math.min(UPDATE_TIMEOUT, left));
        let data = [];
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error('接口返回的不是 JSON');
        }
        if (!Array.isArray(data)) throw new Error('接口返回格式不对');
        all.push(...data);
        if (data.length < API_PER_PAGE) break;
      }
      // 空数组是「还没发过版本」，不是网络失败：交给 parseReleases 走 no-asset 分支
      return all;
    } catch (e) {
      if (e instanceof RateLimited) throw e;
      lastErr = e;
      if (round + 1 < tries) {
        const pause = RETRY_PAUSE[Math.min(round, RETRY_PAUSE.length - 1)];
        if (Date.now() - started + pause < budgetMs) {
          await new Promise((r) => setTimeout(r, pause));
        } else {
          break;
        }
      }
    }
  }
  throw lastErr || new Error('unknown');
}

/** 从一堆 release 里挑出「本平台有安装包」的最新一版，并留下全部可比版本。 */
function parseReleases(data, suffixes, pageFallback) {
  const all = [];
  for (const r of data || []) {
    if (!r || r.draft || r.prerelease) continue;
    const assets = Array.isArray(r.assets) ? r.assets : [];
    let best = null;
    for (const a of assets) {
      const name = String(a.name || '');
      const low = name.toLowerCase();
      const hit = suffixes.find((s) => low.endsWith(s));
      if (!hit) continue;
      const rank = suffixes.indexOf(hit);
      if (!best || rank < best.rank) best = { asset: a, rank, name };
    }
    if (!best) continue;
    const ver = verTuple(r.tag_name) || assetVer(best.name) || verTuple(r.name);
    if (!ver) continue;
    all.push({
      ver,
      tag: r.tag_name || '',
      body: r.body || '',
      strong: updateStrong(r.body),
      asset: best.name,
      url: allowedDownload(best.asset.browser_download_url) ? best.asset.browser_download_url : '',
      page: r.html_url || pageFallback,
      source: r.html_url || pageFallback,
    });
  }
  if (!all.length) return null;
  all.sort((a, b) => {
    for (let i = 0; i < VER_SEG; i += 1) {
      if (a.ver[i] !== b.ver[i]) return b.ver[i] - a.ver[i];
    }
    return 0;
  });
  const top = all[0];
  return { ...top, all };
}

function giteeAssetUrl(tag, name) {
  if (!GITEE_DL || !tag || !name) return '';
  return GITEE_DL.replace('%s', encodeURIComponent(tag)).replace('%s', encodeURIComponent(name));
}

/** 只确认附件真的在：HEAD 拿到 2xx/3xx 就算过，免得把用户引到 404。 */
function probe(url, timeout = 4000) {
  return new Promise((resolve) => {
    const req = net.request({ url, method: 'HEAD', redirect: 'follow' });
    const timer = setTimeout(() => {
      try {
        req.abort();
      } catch {
        /* ignore */
      }
      resolve(false);
    }, timeout);
    req.on('response', (res) => {
      clearTimeout(timer);
      resolve(res.statusCode >= 200 && res.statusCode < 400);
    });
    req.on('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
    req.end();
  });
}

/* ------------------------------------------------------------------- 主入口 */

/**
 * @param {{current:string, lang?:string, source?:string}} opts
 * @returns {Promise<object>} 任何失败都转成 ok:false + 兜底链接，绝不抛到界面
 */
async function checkUpdate(opts = {}) {
  const current = opts.current || '0.0.0';
  const lang = opts.lang || 'zh';
  const cur = verTuple(current) || [0, 0, 0, 0];
  const src = resolveSource(opts.source, lang);
  const list = channels(src === 'gitee');
  const wanted = list.length ? list[0].label : '';
  const errors = [];
  let noAssetPage = '';
  let lastWhy = '';

  for (const ch of list) {
    const tries = ch.label === wanted ? CHANNEL_TRIES : CHANNEL_TRIES_FALLBACK;
    let data;
    try {
      data = await fetchReleases(ch, tries, CHANNEL_BUDGET);
    } catch (e) {
      if (e instanceof RateLimited) {
        lastWhy = 'limited';
        errors.push(`${ch.label}: HTTP ${e.code}（限流）`);
      } else {
        errors.push(`${ch.label}: ${String(e && e.message ? e.message : e).slice(0, 100)}`);
      }
      continue;
    }

    const got = parseReleases(data, PLATFORM_SUFFIXES, ch.page);
    if (!got) {
      noAssetPage = ch.page;
      errors.push(`${ch.label}: 还没有本平台的安装包`);
      continue;
    }

    const latest = verText(got.ver);
    const pending = got.all
      .filter((it) => {
        for (let i = 0; i < VER_SEG; i += 1) {
          if (it.ver[i] !== cur[i]) return it.ver[i] > cur[i];
        }
        return false;
      })
      .map((it) => ({ ver: verText(it.ver), strong: it.strong }));

    // 下载地址：Gitee 上有同名附件就指回 Gitee——国内 GitHub 资产 CDN 基本下不动
    const urls = got.url ? [got.url] : [];
    if (got.asset && GITEE_REPO) {
      const g = giteeAssetUrl(got.tag, got.asset);
      if (g && !urls.includes(g)) {
        if (ch.label !== 'Gitee' && (await probe(g))) urls.unshift(g);
        else urls.push(g);
      }
    }
    const safeUrls = urls.filter(allowedDownload);

    return {
      ok: true,
      current,
      latest,
      hasUpdate: got.ver.some((v, i) => v > cur[i]) && !got.ver.every((v, i) => v === cur[i]),
      strong: !!got.strong,
      url: safeUrls[0] || ch.page,
      urls: safeUrls,
      asset: got.asset,
      channel: ch.label,
      fallbackFrom: ch.label === wanted ? '' : wanted,
      fallbackWhy: ch.label === wanted ? '' : lastWhy,
      preferred: src,
      notes: parseDigest(got.body),
      pending,
      pendingCount: pending.length,
      releasesUrl: ch.page,
      detail: errors.join(' | '),
    };
  }

  if (noAssetPage) {
    return {
      ok: false,
      current,
      noAsset: true,
      error: 'no-asset',
      detail: errors.join(' | '),
      url: noAssetPage,
      releasesUrl: noAssetPage,
    };
  }
  return {
    ok: false,
    current,
    error: lastWhy === 'limited' ? 'rate-limited' : 'unreachable',
    detail: errors.join(' | '),
    url: GITHUB_PAGE,
    releasesUrl: GITHUB_PAGE,
  };
}

module.exports = {
  checkUpdate,
  allowedDownload,
  verTuple,
  verText,
  parseDigest,
  parseReleases,
  resolveSource,
  setVersionForUA,
  GITHUB_REPO,
  GITHUB_PAGE,
  GITEE_REPO,
  GITEE_PAGE,
};
