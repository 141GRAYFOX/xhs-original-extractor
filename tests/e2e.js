/* eslint-disable no-console */
/**
 * 小红书笔记原图提取器 · 自动化验证脚本
 * 运行：node tests/e2e.js
 * 使用本地模拟的小红书笔记页面 + Chromium 加载未打包扩展，验证完整交互链路。
 */
'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const http = require('http');
const os = require('os');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const TEST_EXT = path.join(__dirname, 'ext-test');
const SHOTS = path.join(__dirname, 'shots');
const CHROME_PATH = process.env.CHROME_PATH || path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright', 'chromium-1234', 'chrome-win64', 'chrome.exe');

const TOKENS = {
  A: '1040g00830t2hgqelk4005o49b2u097vri7c1ij8',
  B: '1040g2sg31gu854jejo8g4a0bgmqnfotclna6u6g',
  C: '1040g2sg3118gke7q6m4g5p0ej3pqa8ded9qcml8',
  D: '1040g2sg3118gke7q6m5g5p0ej3pqa8de556hi7g',
  E: '1040g008318b6uh350q5g4a5vr30tviboe2rcedo',
  F: '1040g2sg31progress0000000000000000000001',
  G: '1040g2sg31slowroute0000000000000000000001',
  H: '1040g2sg31fallback0000000000000000000001',
  I: '1040g2sg31nopreview000000000000000000001',
};
const REAL_TOKENS = [TOKENS.A, TOKENS.B, TOKENS.C, TOKENS.D, TOKENS.E];

const NOTE_ID = '69e50ae5000000002200faaf';
const NOTE_ID_2 = '69e50ae5000000002200fab2';
const EMPTY_ID = '69e50ae5000000002200faff';
const DOM_ID = '69e50ae5000000002200fafe';
const NOTE_ID_F = '69e50ae5000000002200faf1';
const NOTE_ID_G = '69e50ae5000000002200faf2';
const NOTE_ID_H = '69e50ae5000000002200faf3';
const NOTE_ID_I = '69e50ae5000000002200faf4';

const results = [];
function check(name, condition, detail) {
  const ok = Boolean(condition);
  results.push({ name, ok, detail: detail || '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  —— ${detail}` : ''}`);
  return ok;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function wbUrl(token, kind) {
  const suffix = kind === 'prv' ? 'nd_prv_wlteh_webp_3' : 'nd_dft_wlteh_webp_3';
  return `https://sns-webpic-qc.xhscdn.com/mock/${token}!${suffix}`;
}

function noteObject(title, author, tokens, id) {
  return {
    noteId: id,
    title,
    desc: `${title} 的正文内容，用来测试提取器不会把正文当成图片。`,
    user: { nickname: author, userId: '5f0000000000000000000001' },
    imageList: tokens.map((token) => ({
      width: 1080,
      height: 1440,
      fileId: '',
      livePhoto: false,
      traceId: undefined,
      urlDefault: wbUrl(token, 'dft'),
      urlPre: wbUrl(token, 'prv'),
      infoList: [
        { imageScene: 'WB_PRV', url: wbUrl(token, 'prv') },
        { imageScene: 'WB_DFT', url: wbUrl(token, 'dft') },
      ],
    })),
  };
}

function pageShell({ title, body, stateScript }) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} - 小红书</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; background: #f6f6f8; color: #222; }
  .topbar { height: 64px; display: flex; align-items: center; justify-content: space-between; padding: 0 36px; background: #fff; border-bottom: 1px solid #eee; }
  .logo { color: #ff2442; font-size: 20px; font-weight: 800; letter-spacing: .02em; }
  .search { width: 360px; height: 38px; border-radius: 999px; background: #f4f4f6; display: flex; align-items: center; padding: 0 18px; color: #999; font-size: 13px; }
  .note-detail-mask { min-height: calc(100vh - 64px); display: flex; align-items: flex-start; justify-content: center; padding: 42px 20px 120px; }
  .note-detail-container { width: min(1060px, 100%); background: #fff; border-radius: 20px; display: grid; grid-template-columns: 58% 42%; overflow: hidden; box-shadow: 0 18px 50px rgba(0,0,0,.08); }
  .note-slider { background: #101014; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 16px; align-content: start; min-height: 620px; }
  .swiper-slide img { width: 100%; height: 280px; object-fit: cover; border-radius: 10px; display: block; background: #222; }
  .note-scroller { padding: 26px 28px; }
  .author-wrapper { display: flex; align-items: center; gap: 10px; margin-bottom: 18px; color: #555; font-size: 14px; }
  .avatar { width: 36px; height: 36px; border-radius: 50%; background: linear-gradient(135deg, #ffb3c0, #ff2442); }
  #detail-title { font-size: 21px; line-height: 1.4; margin: 0 0 14px; font-weight: 700; }
  #detail-desc { color: #444; font-size: 14.5px; line-height: 1.85; white-space: pre-line; }
  .tags { margin-top: 14px; color: #2b6cb0; font-size: 13.5px; }
  .feed-card { width: 300px; margin: 0 auto; background: #fff; border-radius: 16px; padding: 18px; box-shadow: 0 8px 24px rgba(0,0,0,.06); color: #666; }
</style>
</head>
<body>
${body}
<script>${stateScript || ''}</script>
</body>
</html>`;
}

function buildNoteHtml(id, { title, author, stateTokens, domTokens = [], withNote = true }) {
  const body = `
  <div class="topbar">
    <div class="logo">小红书</div>
    <div class="search">搜索你感兴趣的内容</div>
    <div style="font-size:13px;color:#777">模拟笔记页</div>
  </div>
  ${withNote ? `
  <div class="note-detail-mask">
    <div class="note-detail-container">
      <div id="noteContainer" class="note-slider">
        ${domTokens.map((token) => `<div class="swiper-slide"><img src="${wbUrl(token, 'prv')}" alt=""></div>`).join('')}
      </div>
      <div class="note-scroller">
        <div class="author-wrapper"><span class="avatar"></span><span class="username">${author}</span></div>
        <div id="detail-title">${title}</div>
        <div class="note-content"><div id="detail-desc">${title} 的正文内容，用来测试提取器不会把正文当成图片。</div></div>
        <div class="tags">#痛车设计 #碧蓝航线 #领克10EMP</div>
      </div>
    </div>
  </div>` : `<div class="feed-card">首页推荐流占位内容，不是笔记详情页。</div>`}
  `;
  let stateScript = '';
  if (withNote) {
    const note = noteObject(title, author, stateTokens, id);
    stateScript = `window.__INITIAL_STATE__ = { note: { currentNoteId: ${JSON.stringify(id)}, noteDetailMap: { ${JSON.stringify(id)}: { note: { __v_isRef: true, _rawValue: ${JSON.stringify(note)} } } } } }; window.__NOTE_OBJ__ = ${JSON.stringify(note)};`;
  } else {
    stateScript = `window.__INITIAL_STATE__ = { note: { currentNoteId: '', noteDetailMap: {} } };`;
  }
  return pageShell({ title, body, stateScript });
}

function buildEmptyNoteHtml(id) {
  const body = `
  <div class="topbar"><div class="logo">小红书</div><div class="search">搜索你感兴趣的内容</div><div></div></div>
  <div class="note-detail-mask">
    <div class="note-detail-container">
      <div id="noteContainer" class="note-slider" style="display:block"><div style="color:#888;padding:60px 20px;text-align:center">笔记内容加载中…</div></div>
      <div class="note-scroller">
        <div class="author-wrapper"><span class="avatar"></span><span class="username">加载中的作者</span></div>
        <div id="detail-title">正在加载的笔记</div>
      </div>
    </div>
  </div>`;
  return pageShell({ title: '加载中的笔记', body, stateScript: `window.__INITIAL_STATE__ = { note: { currentNoteId: '', noteDetailMap: {} } };` });
}

function buildDomOnlyNoteHtml(id) {
  const body = `
  <div class="topbar"><div class="logo">小红书</div><div class="search">搜索你感兴趣的内容</div><div></div></div>
  <div class="note-detail-mask">
    <div class="note-detail-container">
      <div id="noteContainer" class="note-slider">
        ${[TOKENS.A, TOKENS.C, TOKENS.E].map((token) => `<div class="swiper-slide"><img src="${wbUrl(token, 'prv')}" alt=""></div>`).join('')}
      </div>
      <div class="note-scroller">
        <div class="author-wrapper"><span class="avatar"></span><span class="username">DOM 兜底作者</span></div>
        <div id="detail-title">状态缺失时的 DOM 兜底笔记</div>
        <div class="note-content"><div id="detail-desc">页面状态为空，只能从轮播 DOM 提取。</div></div>
      </div>
    </div>
  </div>`;
  return pageShell({ title: '状态缺失时的 DOM 兜底笔记', body, stateScript: `window.__INITIAL_STATE__ = { note: { currentNoteId: '', noteDetailMap: {} } };` });
}

function startServer() {
  const pages = {
    [`/explore/${NOTE_ID}`]: buildNoteHtml(NOTE_ID, {
      title: '碧蓝航线埃塞克斯 × 领克10EMP',
      author: '痛车研究所',
      stateTokens: [TOKENS.A, TOKENS.C, TOKENS.D, TOKENS.E],
      domTokens: [TOKENS.A, TOKENS.B],
    }),
    [`/explore/${NOTE_ID_2}`]: buildNoteHtml(NOTE_ID_2, {
      title: '第二篇笔记 · 城市夜景随拍',
      author: '夜景收集者',
      stateTokens: [TOKENS.C, TOKENS.E],
      domTokens: [TOKENS.C],
    }),
    [`/explore/${EMPTY_ID}`]: buildEmptyNoteHtml(EMPTY_ID),
    [`/explore/${DOM_ID}`]: buildDomOnlyNoteHtml(DOM_ID),
    [`/explore/${NOTE_ID_F}`]: buildNoteHtml(NOTE_ID_F, { title: '加载进度测试笔记', author: '进度观察员', stateTokens: [TOKENS.A], domTokens: [] }),
    [`/explore/${NOTE_ID_G}`]: buildNoteHtml(NOTE_ID_G, { title: '超时切换线路测试笔记', author: '进度观察员', stateTokens: [TOKENS.G], domTokens: [] }),
    [`/explore/${NOTE_ID_H}`]: buildNoteHtml(NOTE_ID_H, { title: '原图不可用回退测试笔记', author: '进度观察员', stateTokens: [TOKENS.H], domTokens: [] }),
    [`/explore/${NOTE_ID_I}`]: buildNoteHtml(NOTE_ID_I, { title: '预览图不可用测试笔记', author: '进度观察员', stateTokens: [TOKENS.I], domTokens: [] }),
    '/home': buildNoteHtml('', { title: '首页', author: '', stateTokens: [], domTokens: [], withNote: false }),
  };

  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://localhost');
      const html = pages[url.pathname];
      if (!html) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

async function prepareTestExtension() {
  await fsp.rm(TEST_EXT, { recursive: true, force: true });
  await fsp.mkdir(TEST_EXT, { recursive: true });
  for (const item of ['manifest.json', 'background.js', 'content', 'icons']) {
    await fsp.cp(path.join(ROOT, item), path.join(TEST_EXT, item), { recursive: true });
  }
  const manifestPath = path.join(TEST_EXT, 'manifest.json');
  const manifest = JSON.parse(await fsp.readFile(manifestPath, 'utf8'));
  const localMatches = ['http://127.0.0.1/*', 'http://localhost/*'];
  manifest.host_permissions = [...manifest.host_permissions, ...localMatches];
  manifest.content_scripts = manifest.content_scripts.map((entry) => ({
    ...entry,
    matches: [...entry.matches, ...localMatches],
  }));
  await fsp.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
}

async function getExtState(page) {
  return page.evaluate(() => {
    const host = document.getElementById('xhs-original-extractor-host');
    const shadow = host && host.shadowRoot;
    if (!shadow) return null;
    const q = (id) => shadow.getElementById(id);
    const img = q('mainImg');
    return {
      overlayHidden: q('overlay').hidden,
      lightboxHidden: q('lightbox').hidden,
      toggleHidden: q('togglePill').hidden,
      toggleChecked: q('togglePill').getAttribute('aria-checked'),
      counter: q('mainCounter').textContent,
      countChip: q('countChip').textContent,
      quality: q('qualityBadge').textContent,
      qualityTitle: q('qualityBadge').title,
      headTitle: q('headTitle').textContent,
      headAuthor: q('headAuthor').textContent,
      zoom: q('mainZoomValue').textContent,
      lbZoom: q('lbZoomValue').textContent,
      transform: img.style.transform,
      imgVisible: img.classList.contains('is-visible'),
      imgNatural: [img.naturalWidth, img.naturalHeight],
      imgSrc: img.currentSrc || img.src,
      imgToken: img.dataset.token || '',
      emptyHidden: q('mainEmpty').hidden,
      errorHidden: q('mainError').hidden,
      loadingHidden: q('mainLoading').hidden,
      loadingText: q('mainLoadingText').textContent,
      loadMeta: q('mainLoadMeta').textContent,
      hudHidden: q('mainHud').hidden,
      hudText: q('mainHudText').textContent,
      hudPercent: q('mainHudPercent').textContent,
      hudMeta: q('mainHudMeta').textContent,
      hudBarWidth: q('mainHudBar').style.width,
      downloadLabel: q('downloadSelectedLabel').textContent,
      downloadDisabled: q('downloadSelectedBtn').disabled,
      copySelectedDisabled: q('copySelectedLinksBtn').disabled,
      selectAllChecked: q('selectAll').checked,
      selectAllIndeterminate: q('selectAll').indeterminate,
      items: Array.from(shadow.querySelectorAll('#imgList .item:not(.skeleton)')).map((row) => ({
        active: row.classList.contains('is-active'),
        selected: row.classList.contains('is-selected'),
        checked: row.querySelector('.item-check').checked,
        name: row.querySelector('.thumb-name') ? row.querySelector('.thumb-name').textContent : '',
        sub: row.querySelector('.thumb-sub') ? row.querySelector('.thumb-sub').textContent : '',
        thumbOk: row.querySelector('.thumb-wrap') ? !row.querySelector('.thumb-wrap').classList.contains('is-broken') : false,
      })),
      toasts: Array.from(shadow.querySelectorAll('#toastWrap .toast')).map((t) => t.textContent),
      emptyTitle: q('emptyTitle').textContent,
    };
  });
}

async function waitFor(fn, timeout = 15000, interval = 150) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    try {
      last = await fn();
      if (last) return last;
    } catch (error) {
      last = error;
    }
    await sleep(interval);
  }
  throw new Error(`waitFor timeout after ${timeout}ms, last=${last && last.message ? last.message : JSON.stringify(last)}`);
}

async function waitForImageReady(page) {
  const started = Date.now();
  let dumped = false;
  try {
    await waitFor(async () => {
      const s = await getExtState(page);
      if (!dumped && Date.now() - started > 5000) {
        dumped = true;
        console.log('WAIT_IMAGE_DEBUG', page.url(), JSON.stringify(s));
        await page.screenshot({ path: path.join(SHOTS, '98-waiting.png') }).catch(() => {});
      }
      return s && s.imgVisible && s.loadingHidden && s.errorHidden && s.hudHidden
        && s.quality === '无损原图 PNG' && s.imgSrc.startsWith('blob:') && s.imgNatural[0] > 0;
    }, 25000, 150);
  } catch (error) {
    console.log('WAIT_IMAGE_FINAL', page.url(), JSON.stringify(await getExtState(page).catch((e) => ({ error: e.message }))));
    throw error;
  }
}

async function main() {
  await fsp.mkdir(SHOTS, { recursive: true });
  await prepareTestExtension();
  const { server, base } = await startServer();
  const userDataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'xhs-ext-profile-'));
  const downloadsDir = path.join(__dirname, 'downloads');
  await fsp.rm(downloadsDir, { recursive: true, force: true });
  await fsp.mkdir(downloadsDir, { recursive: true });

  let context;
  try {
    const chromeArgs = [
      `--disable-extensions-except=${TEST_EXT}`,
      `--load-extension=${TEST_EXT}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-features=Translate,msEdgeTranslate',
    ];
    const proxyServer = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '';
    if (proxyServer) {
      chromeArgs.push(`--proxy-server=${proxyServer}`);
      chromeArgs.push('--proxy-bypass-list=127.0.0.1;localhost');
    }

    context = await chromium.launchPersistentContext(userDataDir, {
      executablePath: CHROME_PATH,
      headless: true,
      acceptDownloads: true,
      downloadsPath: downloadsDir,
      viewport: { width: 1440, height: 900 },
      locale: 'zh-CN',
      args: chromeArgs,
    });

    // 用本地小图模拟小红书默认/预览图 CDN，原图 PNG 仍走真实 xhscdn。
    const thumbFiles = ['photo1.jpg', 'photo2.jpg', 'photo3.jpg', 'photo4.jpg', 'photo5.jpg'].map((f) => fs.readFileSync(path.join(__dirname, 'mockimg', f)));
    const tokenOrder = REAL_TOKENS;
    await context.route('https://sns-webpic-qc.xhscdn.com/mock/**', async (route) => {
      const reqUrl = route.request().url();
      if (reqUrl.includes(TOKENS.I)) {
        await route.fulfill({ status: 404, contentType: 'text/plain', body: 'preview expired' });
        return;
      }
      let idx = tokenOrder.findIndex((token) => reqUrl.includes(token));
      if (idx < 0) idx = 0;
      await route.fulfill({ status: 200, contentType: 'image/jpeg', body: thumbFiles[idx] });
    });

    // 页面内原图显示/复制统一由本地 PNG 返回，避免公网 CDN 波动导致 UI 用例不稳定；
    // 真实批量下载仍由后台 chrome.downloads 访问真实 CDN（下方单独校验）。
    const pngFiles = ['photo1.png', 'photo2.png', 'photo3.png', 'photo4.png', 'photo5.png'].map((f) => fs.readFileSync(path.join(__dirname, 'mockimg', f)));
    const originalRequests = [];
    await context.route(/^https:\/\/(sns-img-(?:hw|bd|qc)\.xhscdn\.com|ci\.xiaohongshu\.com)\//, async (route) => {
      const reqUrl = route.request().url();
      originalRequests.push(reqUrl);
      const hostname = new URL(reqUrl).hostname;
      const notFound = () => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
      const unavailable = () => route.fulfill({ status: 503, contentType: 'text/plain', body: 'unavailable' });

      // F：进度测试笔记的原图请求直接走真实 CDN，测试里用 CDP 限速观察实时百分比/字节进度。
      let frameUrl = '';
      try { frameUrl = route.request().frame().url(); } catch (_error) { frameUrl = ''; }
      if (frameUrl.includes(NOTE_ID_F)) {
        await route.continue();
        return;
      }
      // G：线路 1 挂起超过连接超时，线路 2 正常，用来验证超时自动切换。
      if (reqUrl.includes(TOKENS.G)) {
        if (hostname === 'sns-img-hw.xhscdn.com') {
          await sleep(6800);
          await route.abort('timedout').catch(() => {});
        } else if (hostname === 'sns-img-bd.xhscdn.com') {
          await route.fulfill({
            status: 200,
            contentType: 'image/png',
            body: pngFiles[2],
            headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Length' },
          });
        } else {
          await unavailable();
        }
        return;
      }
      // H：所有原图节点均不可用，用来验证自动回退默认图且不卡加载。
      if (reqUrl.includes(TOKENS.H)) {
        await unavailable();
        return;
      }
      // I：默认图 / 预览图地址都失效，只能直接加载原图（整块进度遮罩路径）。
      if (reqUrl.includes(TOKENS.I)) {
        if (hostname === 'sns-img-hw.xhscdn.com') {
          await route.fulfill({ status: 200, contentType: 'image/png', body: pngFiles[1] });
        } else {
          await unavailable();
        }
        return;
      }

      const idx = tokenOrder.findIndex((token) => reqUrl.includes(token));
      if (idx < 0) {
        await notFound();
        return;
      }
      await route.fulfill({ status: 200, contentType: 'image/png', body: pngFiles[idx] });
    });

    const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 15000 });
    check('扩展 Service Worker 启动', Boolean(sw && sw.url().startsWith('chrome-extension://')), sw && sw.url());

    const page = await context.newPage();
    page.on('pageerror', (err) => console.log('PAGEERROR:', err.message));
    if (process.env.E2E_DEBUG) {
      page.on('response', (res) => {
        if (/xhscdn|xiaohongshu/.test(res.url())) console.log('RESP', res.status(), res.url().slice(0, 130));
      });
      page.on('requestfailed', (req) => console.log('REQFAIL', req.failure() && req.failure().errorText, req.url().slice(0, 130)));
    }
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text().slice(0, 300));
    });

    // 1) 首页不显示开关
    await page.goto(`${base}/home`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#xhs-original-extractor-host', { state: 'attached', timeout: 8000 }).catch(() => {});
    await sleep(900);
    let hostExists = await page.evaluate(() => Boolean(document.getElementById('xhs-original-extractor-host')));
    let homeState = hostExists ? await getExtState(page) : null;
    check('首页内容脚本已挂载', hostExists);
    check('非笔记页不显示开关', Boolean(homeState && homeState.toggleHidden), homeState ? `toggleHidden=${homeState.toggleHidden}` : 'no state');

    // 2) 打开笔记页，开关出现
    await page.goto(`${base}/explore/${NOTE_ID}?xsec_token=test&xsec_source=pc_feed`, { waitUntil: 'load' });
    const pill = page.locator('#togglePill');
    await pill.waitFor({ state: 'visible', timeout: 8000 });
    const pillText = (await pill.textContent()).replace(/\s+/g, '');
    check('笔记页出现原图提取开关', pillText.includes('原图提取'), pillText);
    await sleep(450);
    await page.screenshot({ path: path.join(SHOTS, '01-page-with-toggle.png') });

    // 3) 打开面板
    await pill.click();
    await page.locator('#overlay').waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForFunction(() => {
      const sh = document.getElementById('xhs-original-extractor-host').shadowRoot;
      return sh.querySelectorAll('#imgList .item:not(.skeleton)').length === 4;
    }, { timeout: 20000 });
    await waitForImageReady(page);
    let s = await getExtState(page);
    check('弹窗打开并识别 4 张原图', s.items.length === 4 && s.countChip === '4 张', `items=${s.items.length}, chip=${s.countChip}`);
    check('图片顺序与标题正确', s.counter === '1 / 4' && s.headTitle.includes('碧蓝航线') && s.headAuthor === '@痛车研究所', `${s.counter} | ${s.headTitle} | ${s.headAuthor}`);
    check('首张为无损 PNG 原图', s.quality === '无损原图 PNG' && s.imgToken === TOKENS.A && s.imgSrc.startsWith('blob:') && s.imgNatural[0] === 900, `${s.quality} | token=${s.imgToken} | natural=${s.imgNatural.join('x')}`);
    check('原图真实加载成功', s.imgNatural[0] > 0 && s.imgNatural[1] > 0, `natural=${s.imgNatural.join('x')}`);
    check('默认全选 4 张', s.selectAllChecked && s.downloadLabel === '下载所选 4 张' && s.items.every((it) => it.selected && it.checked), `${s.downloadLabel} / indet=${s.selectAllIndeterminate}`);
    await sleep(700);
    s = await getExtState(page);
    check('缩略图全部加载成功', s.items.every((it) => it.thumbOk), s.items.map((it) => `${it.name}:${it.thumbOk}`).join(', '));
    await page.screenshot({ path: path.join(SHOTS, '02-panel-open.png') });

    const fitZoom = s.zoom;
    const fitTransform = s.transform;
    check('适应窗口缩放比例非 100%', fitZoom.endsWith('%') && fitZoom !== '100%', `zoom=${fitZoom}, transform=${fitTransform}`);

    // 4) 缩放：按钮、1:1、拖拽、滚轮、双击
    await page.locator('#mainZoomBar [data-act="zoom-in"]').click();
    await sleep(150);
    s = await getExtState(page);
    check('放大按钮生效', parseInt(s.zoom, 10) > parseInt(fitZoom, 10), `${fitZoom} -> ${s.zoom}`);
    await page.locator('#mainZoomBar .text-btn[data-act="actual"]').click();
    await sleep(150);
    s = await getExtState(page);
    check('1:1 切换为实际像素 100%', s.zoom === '100%', `zoom=${s.zoom}, transform=${s.transform}`);

    const viewportBox = await page.locator('#mainViewport').boundingBox();
    const beforeDrag = (await getExtState(page)).transform;
    const cx = viewportBox.x + viewportBox.width / 2;
    const cy = viewportBox.y + viewportBox.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 90, cy - 70, { steps: 6 });
    await page.mouse.up();
    await sleep(150);
    s = await getExtState(page);
    check('放大后可拖拽平移', s.transform !== beforeDrag && /translate3d\(-/.test(s.transform), `${beforeDrag} -> ${s.transform}`);

    await page.locator('#mainZoomBar .text-btn[data-act="fit"]').click();
    await sleep(150);
    s = await getExtState(page);
    check('适应按钮恢复初始比例', s.zoom === fitZoom && /scale\(1\)/.test(s.transform), `zoom=${s.zoom}, transform=${s.transform}`);

    await page.mouse.move(cx, cy);
    await page.mouse.wheel(0, -320);
    await sleep(200);
    s = await getExtState(page);
    check('滚轮缩放生效', parseInt(s.zoom, 10) > parseInt(fitZoom, 10), `${fitZoom} -> ${s.zoom}`);
    await page.locator('#mainZoomBar .text-btn[data-act="fit"]').click();
    await sleep(120);

    await page.mouse.dblclick(cx, cy);
    await sleep(200);
    s = await getExtState(page);
    check('双击切换 1:1', s.zoom === '100%', `zoom=${s.zoom}`);
    await page.mouse.dblclick(cx, cy);
    await sleep(200);
    s = await getExtState(page);
    check('再次双击回到适应窗口', s.zoom === fitZoom, `zoom=${s.zoom}`);

    // 5) 键盘切换与缩略图点击
    await page.keyboard.press('ArrowRight');
    await sleep(300);
    await waitForImageReady(page);
    s = await getExtState(page);
    check('方向键切换到第 2 张', s.counter === '2 / 4' && s.items[1].active, `${s.counter}, active=${s.items.findIndex((it) => it.active)}`);
    await page.locator('#imgList .item').nth(2).locator('.item-main').click();
    await sleep(300);
    await waitForImageReady(page);
    s = await getExtState(page);
    check('点击第 3 张缩略图可预览', s.counter === '3 / 4' && s.imgToken === TOKENS.D && s.imgSrc.startsWith('blob:'), `${s.counter} | token=${s.imgToken}`);
    const cRequestsBeforeBack = originalRequests.filter((url) => url.includes(TOKENS.C)).length;
    await page.locator('#mainPrev').click();
    const backImmediate = await getExtState(page);
    await waitFor(async () => {
      const st = await getExtState(page);
      return st && st.counter === '2 / 4' && st.quality === '无损原图 PNG' && st.imgToken === TOKENS.C && st.imgVisible && st.imgNatural[0] > 0;
    }, 6000, 80);
    s = await getExtState(page);
    const cRequestsAfterBack = originalRequests.filter((url) => url.includes(TOKENS.C)).length;
    check('上一张按钮生效', s.counter === '2 / 4', s.counter);
    check(
      '切回已加载过的图片直接命中缓存，不再请求原图也不闪进度',
      cRequestsAfterBack === cRequestsBeforeBack && backImmediate.hudHidden && backImmediate.loadingHidden && s.quality === '无损原图 PNG' && s.imgToken === TOKENS.C,
      `C原图请求 ${cRequestsBeforeBack} -> ${cRequestsAfterBack} | hudHidden=${backImmediate.hudHidden} loadingHidden=${backImmediate.loadingHidden}`,
    );

    // 6) 全屏预览
    const cRequestsBeforeLightbox = cRequestsAfterBack;
    await page.locator('#fullscreenBtn').click();
    await page.locator('#lightbox').waitFor({ state: 'visible', timeout: 4000 });
    await waitFor(async () => {
      const st = await page.evaluate(() => {
        const sh = document.getElementById('xhs-original-extractor-host').shadowRoot;
        const img = sh.getElementById('lbImg');
        return img.classList.contains('is-visible') && img.naturalWidth > 0
          && sh.getElementById('lbHud').hidden && sh.getElementById('lbLoading').hidden
          && (img.currentSrc || img.src).startsWith('blob:');
      });
      return st;
    }, 20000);
    check(
      '全屏预览复用缓存原图，不再重复请求',
      originalRequests.filter((url) => url.includes(TOKENS.C)).length === cRequestsBeforeLightbox,
      `C原图请求次数=${originalRequests.filter((url) => url.includes(TOKENS.C)).length}`,
    );
    await sleep(350);
    await page.screenshot({ path: path.join(SHOTS, '03-lightbox.png') });
    let lbState = await page.evaluate(() => {
      const sh = document.getElementById('xhs-original-extractor-host').shadowRoot;
      return {
        counter: sh.getElementById('lbCounter').textContent,
        zoom: sh.getElementById('lbZoomValue').textContent,
        title: sh.getElementById('lbTitle').textContent,
      };
    });
    check('全屏预览打开并同步当前图片', lbState.counter === '2 / 4' && lbState.title.includes('碧蓝航线'), JSON.stringify(lbState));
    await page.locator('#lbZoomBar .text-btn[data-act="actual"]').click();
    await sleep(150);
    lbState = await page.evaluate(() => ({ zoom: document.getElementById('xhs-original-extractor-host').shadowRoot.getElementById('lbZoomValue').textContent }));
    check('全屏预览支持 1:1 缩放', lbState.zoom === '100%', lbState.zoom);
    await page.keyboard.press('ArrowRight');
    await sleep(400);
    await waitFor(async () => (await getExtState(page)).counter === '3 / 4', 5000);
    check('全屏内方向键切换图片', (await getExtState(page)).counter === '3 / 4', (await getExtState(page)).counter);
    await page.keyboard.press('Escape');
    await sleep(250);
    s = await getExtState(page);
    check('Esc 先退出全屏，弹窗保留', s.lightboxHidden && !s.overlayHidden && s.counter === '3 / 4', `lbHidden=${s.lightboxHidden}, overlayHidden=${s.overlayHidden}`);

    // 7) 复制链接
    await page.locator('#imgList .item').nth(0).locator('.item-main').click();
    await sleep(300);
    await waitForImageReady(page);
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base }).catch(() => {});
    await page.locator('#copyLinkBtn').click();
    await waitFor(async () => (await getExtState(page)).toasts.some((t) => t.includes('已复制原图链接')), 4000);
    const copiedLink = await page.evaluate(() => navigator.clipboard.readText());
    check('复制当前原图链接', copiedLink === `https://sns-img-hw.xhscdn.com/${TOKENS.A}?imageView2/2/w/format/png`, copiedLink);

    // 8) 复制所选链接：取消第 4 张，复制其余 3 条
    await page.locator('#imgList .item').nth(3).locator('.item-check').uncheck();
    await page.locator('#copySelectedLinksBtn').click();
    await waitFor(async () => (await getExtState(page)).toasts.some((t) => t.includes('已复制 3 条原图链接')), 4000);
    const copiedLinks = (await page.evaluate(() => navigator.clipboard.readText())).split('\n');
    check('复制所选链接为 3 条', copiedLinks.length === 3 && copiedLinks[0].includes(TOKENS.A) && copiedLinks[1].includes(TOKENS.C) && copiedLinks[2].includes(TOKENS.D), `count=${copiedLinks.length}`);

    // 9) 复制图片到剪贴板：当前图片已缓存，复制应直接复用缓存的 Blob
    const aRequestsBeforeCopy = originalRequests.filter((url) => url.includes(TOKENS.A)).length;
    await page.locator('#copyImageBtn').click();
    await waitFor(async () => (await getExtState(page)).toasts.some((t) => t.includes('已复制原图到剪贴板') || t.includes('复制图片失败')), 15000);
    s = await getExtState(page);
    const copyToast = s.toasts.find((t) => t.includes('复制图片') || t.includes('已复制原图到剪贴板'));
    let clipboardImage = null;
    try {
      clipboardImage = await page.evaluate(async () => {
        const items = await navigator.clipboard.read();
        if (!items.length) return null;
        const types = items[0].types;
        if (!types.includes('image/png')) return { types };
        const blob = await items[0].getType('image/png');
        return { types, size: blob.size, isPng: blob.type === 'image/png' };
      });
    } catch (error) {
      clipboardImage = { error: error.message };
    }
    check('复制图片到剪贴板', Boolean(clipboardImage && clipboardImage.isPng && clipboardImage.size > 10000 && copyToast && copyToast.includes('已复制原图到剪贴板')), `toast=${copyToast} | clipboard=${JSON.stringify(clipboardImage)}`);
    check(
      '复制图片复用缓存不再请求原图',
      originalRequests.filter((url) => url.includes(TOKENS.A)).length === aRequestsBeforeCopy,
      `A原图请求 ${aRequestsBeforeCopy} -> ${originalRequests.filter((url) => url.includes(TOKENS.A)).length}`,
    );

    // 10) 批量下载：只保留第 1 张选中，验证真实 CDN 下载与目录/命名规则
    await page.locator('#imgList .item').nth(1).locator('.item-check').uncheck();
    await page.locator('#imgList .item').nth(2).locator('.item-check').uncheck();
    await sleep(150);
    s = await getExtState(page);
    check('部分选择时按钮文案同步', s.downloadLabel === '下载所选 1 张' && !s.selectAllChecked && s.selectAllIndeterminate, `${s.downloadLabel}, indet=${s.selectAllIndeterminate}`);
    await page.screenshot({ path: path.join(SHOTS, '04-before-download.png') });
    const downloadStartedAt = Date.now();
    await page.locator('#downloadSelectedBtn').click();
    await waitFor(async () => (await getExtState(page)).toasts.some((t) => t.includes('已下载') || t.includes('下载失败')), 200000);
    await sleep(500);
    s = await getExtState(page);
    const dlToast = s.toasts.find((t) => t.includes('下载'));
    check('批量下载完成提示', Boolean(dlToast && dlToast.includes('已下载 1 张原图')), `${dlToast} (${Math.round((Date.now() - downloadStartedAt) / 1000)}s)`);
    check('下载后按钮恢复', s.downloadLabel === '下载所选 1 张' && !s.downloadDisabled, `${s.downloadLabel}, disabled=${s.downloadDisabled}`);

    const dlRecords = await sw.evaluate(() => chrome.downloads.search({ orderBy: ['-startTime'], limit: 5 }));
    const dlRecord = dlRecords.find((r) => r.url && r.url.includes(TOKENS.A));
    console.log('DOWNLOAD_RECORD', JSON.stringify(dlRecord));
    check('下载记录状态为 complete', Boolean(dlRecord && dlRecord.state === 'complete' && dlRecord.fileSize > 30000), dlRecord ? `state=${dlRecord.state}, size=${dlRecord.fileSize}, mime=${dlRecord.mime}` : 'no record');
    const dlFilename = String((dlRecord && dlRecord.filename) || '').replace(/\\/g, '/');
    const guidFile = fs.readdirSync(downloadsDir).map((f) => path.join(downloadsDir, f)).find((f) => fs.statSync(f).isFile());
    const actualDlFile = dlRecord && fs.existsSync(dlRecord.filename) ? dlRecord.filename : guidFile;
    const dlBuf = actualDlFile ? fs.readFileSync(actualDlFile) : Buffer.alloc(0);
    const dlIsPng = dlBuf.length > 8 && dlBuf[0] === 0x89 && dlBuf[1] === 0x50 && dlBuf[2] === 0x4e && dlBuf[3] === 0x47;
    check('下载文件为有效原图 PNG', dlIsPng && dlBuf.length > 30000, `file=${actualDlFile}, size=${dlBuf.length}`);
    // 说明：Playwright 会把下载重定向为 GUID 临时文件，目录/文件名规则由 tests/unit-background.js 断言 chrome.downloads 的入参。
    console.log('NOTE  下载目录/命名由后台单测覆盖；此处 Playwright 实际落盘路径为:', dlFilename);
    await page.screenshot({ path: path.join(SHOTS, '05-after-download.png') });

    // 11) 全选 / 取消全选
    await page.locator('#selectAll').click();
    await sleep(150);
    s = await getExtState(page);
    check('半选状态点击全选可选中全部', s.selectAllChecked && s.downloadLabel === '下载所选 4 张' && s.items.every((it) => it.checked), s.downloadLabel);
    await page.locator('#selectAll').click();
    await sleep(150);
    s = await getExtState(page);
    check('取消全选后按钮禁用', s.downloadLabel === '请先选择图片' && s.downloadDisabled && s.copySelectedDisabled && !s.selectAllChecked, `${s.downloadLabel}, dlDisabled=${s.downloadDisabled}`);
    await page.locator('#selectAll').click();
    await sleep(150);
    s = await getExtState(page);
    check('重新全选恢复 4 张', s.selectAllChecked && s.downloadLabel === '下载所选 4 张', s.downloadLabel);

    // 12) 手动重新提取
    await page.locator('#refreshBtn').click();
    await waitFor(async () => (await getExtState(page)).toasts.some((t) => t.includes('已重新提取 4 张原图')), 15000);
    s = await getExtState(page);
    check('手动重新提取成功', s.items.length === 4 && s.toasts.some((t) => t.includes('已重新提取 4 张原图')), s.toasts.join(' | '));

    // 13) 关闭弹窗
    await page.locator('#closeBtn').click();
    await sleep(300);
    s = await getExtState(page);
    check('关闭弹窗后开关恢复且为关闭态', s.overlayHidden && !s.toggleHidden && s.toggleChecked === 'false', `overlayHidden=${s.overlayHidden}, toggleHidden=${s.toggleHidden}, checked=${s.toggleChecked}`);

    // 14) 单页路由切换笔记（不刷新页面）
    await pill.click();
    await waitFor(async () => (await getExtState(page)).items.length === 4, 15000);
    await page.evaluate(({ id2, note }) => {
      history.pushState({}, '', `/explore/${id2}?xsec_token=next`);
      window.__INITIAL_STATE__.note.currentNoteId = id2;
      window.__INITIAL_STATE__.note.noteDetailMap[id2] = { note: { __v_isRef: true, _rawValue: note } };
      window.__INITIAL_STATE__.note.noteDetailMap[Object.keys(window.__INITIAL_STATE__.note.noteDetailMap)[0]] = undefined;
      const scroller = document.querySelector('.note-scroller');
      scroller.querySelector('#detail-title').textContent = note.title;
      scroller.querySelector('.username').textContent = note.user.nickname;
      const container = document.querySelector('#noteContainer');
      container.innerHTML = '<div class="swiper-slide"><img src="https://sns-webpic-qc.xhscdn.com/mock/' + note.imageList[0].infoList[0].url.split('/mock/')[1] + '" alt=""></div>';
    }, { id2: NOTE_ID_2, note: noteObject('第二篇笔记 · 城市夜景随拍', '夜景收集者', [TOKENS.C, TOKENS.E], NOTE_ID_2) });
    await waitFor(async () => {
      const st = await getExtState(page);
      return st && st.headTitle === '第二篇笔记 · 城市夜景随拍' && st.items.length === 2;
    }, 15000, 250);
    await sleep(600);
    s = await getExtState(page);
    check('单页切换笔记后自动重新提取', s.items.length === 2 && s.counter === '1 / 2' && s.headAuthor === '@夜景收集者' && s.items[0].name === '原图 01', `${s.counter} | ${s.headTitle} | items=${s.items.length}`);
    await waitForImageReady(page);

    // 15) Esc 关闭弹窗
    await page.keyboard.press('Escape');
    await sleep(250);
    s = await getExtState(page);
    check('Esc 关闭弹窗并复位开关', s.overlayHidden && !s.toggleHidden && s.toggleChecked === 'false', `overlayHidden=${s.overlayHidden}, checked=${s.toggleChecked}`);

    // 15.5) 页面状态缺失时回退到轮播 DOM
    await page.goto(`${base}/explore/${DOM_ID}`, { waitUntil: 'load' });
    await pill.waitFor({ state: 'visible', timeout: 8000 });
    await pill.click();
    await page.locator('#overlay').waitFor({ state: 'visible', timeout: 5000 });
    await waitFor(async () => (await getExtState(page)).items.length === 3, 20000);
    await waitForImageReady(page);
    await sleep(550);
    s = await getExtState(page);
    check('状态缺失时从轮播 DOM 兜底提取', s.items.length === 3 && s.counter === '1 / 3' && s.headTitle === '状态缺失时的 DOM 兜底笔记' && s.headAuthor === '@DOM 兜底作者' && s.quality === '无损原图 PNG', `${s.counter} | ${s.headTitle} | ${s.headAuthor} | ${s.quality} | items=${s.items.length}`);
    check('DOM 兜底图片转换为原图地址', s.imgToken === TOKENS.A && s.imgSrc.startsWith('blob:') && s.quality === '无损原图 PNG', `token=${s.imgToken} | ${s.quality} | ${s.imgSrc}`);
    await page.screenshot({ path: path.join(SHOTS, '08-dom-fallback.png') });
    await page.locator('#closeBtn').click();
    await sleep(250);

    // 16) 无图 / 加载中笔记的空状态
    await page.goto(`${base}/explore/${EMPTY_ID}`, { waitUntil: 'load' });
    await pill.waitFor({ state: 'visible', timeout: 8000 });
    await pill.click();
    await page.locator('#overlay').waitFor({ state: 'visible', timeout: 5000 });
    await waitFor(async () => {
      const st = await getExtState(page);
      return st && !st.emptyHidden;
    }, 15000, 250);
    s = await getExtState(page);
    check('无图笔记显示空状态', !s.emptyHidden && s.emptyTitle.includes('暂未识别') && s.overlayHidden === false, `${s.emptyTitle} | quality=${s.quality}`);
    await sleep(300);
    await page.screenshot({ path: path.join(SHOTS, '06-empty-state.png') });
    await page.locator('#closeBtn').click();

    // 16.1) 加载进度实时刷新：默认图秒出 + 真实原图限速下载，HUD 显示百分比与字节
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: 320 * 1024, uploadThroughput: 320 * 1024 });
    await page.goto(`${base}/explore/${NOTE_ID_F}`, { waitUntil: 'load' });
    await pill.waitFor({ state: 'visible', timeout: 8000 });
    await pill.click();
    await page.locator('#overlay').waitFor({ state: 'visible', timeout: 5000 });
    const progressSamples = [];
    const progressStart = Date.now();
    let progressMidShot = false;
    while (Date.now() - progressStart < 45000) {
      const st = await getExtState(page);
      if (st && !st.hudHidden) {
        progressSamples.push({ quality: st.quality, percent: st.hudPercent, meta: st.hudMeta, text: st.hudText, bar: st.hudBarWidth });
        const samplePercent = parseInt(st.hudPercent, 10);
        if (!progressMidShot && Number.isFinite(samplePercent) && samplePercent >= 25 && samplePercent <= 85) {
          progressMidShot = true;
          await page.screenshot({ path: path.join(SHOTS, '09-loading-progress.png') });
        }
      }
      if (st && st.quality === '无损原图 PNG' && st.hudHidden && st.imgVisible && st.imgSrc.startsWith('blob:')) break;
      await sleep(50);
    }
    s = await getExtState(page);
    const numericPercents = progressSamples.map((sample) => parseInt(sample.percent, 10)).filter((n) => Number.isFinite(n));
    const intermediate = numericPercents.filter((n) => n > 0 && n < 100);
    check(
      '默认图先显示，原图后台加载时出现进度条',
      progressSamples.some((sample) => sample.quality === '默认原图') && progressSamples.some((sample) => sample.text.includes('原图加载中')),
      `samples=${progressSamples.slice(0, 5).map((x) => `${x.quality}:${x.percent}`).join(', ')}`,
    );
    const midSample = progressSamples[Math.floor(progressSamples.length / 2)] || { meta: '' };
    check(
      '进度百分比实时递增并带字节信息',
      intermediate.length >= 2 && progressSamples.every((sample) => !sample.meta || sample.meta.includes('线路 1 / 4')) && progressSamples.some((sample) => /MB|KB/.test(sample.meta)),
      `percents=${numericPercents.slice(0, 6).join(' → ')} → … → ${numericPercents.slice(-2).join(' → ')} (${numericPercents.length} samples) | meta=${midSample.meta}`,
    );
    check(
      '原图加载完成后进度条隐藏并显示无损原图',
      s.hudHidden && s.loadingHidden && s.quality === '无损原图 PNG' && s.imgSrc.startsWith('blob:') && s.imgVisible && s.imgNatural[0] > 0 && s.imgToken === TOKENS.A,
      `quality=${s.quality} hudHidden=${s.hudHidden} natural=${s.imgNatural.join('x')}`,
    );
    await sleep(300);
    await page.screenshot({ path: path.join(SHOTS, '10-original-loaded.png') });
    await page.locator('#closeBtn').click();
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => {});
    await cdp.detach().catch(() => {});

    // 16.2) 原图线路 1 挂起超时 → 自动切换线路 2 并加载成功
    await page.goto(`${base}/explore/${NOTE_ID_G}`, { waitUntil: 'load' });
    await pill.waitFor({ state: 'visible', timeout: 8000 });
    const timeoutStart = Date.now();
    await pill.click();
    await page.locator('#overlay').waitFor({ state: 'visible', timeout: 5000 });
    await waitFor(async () => {
      const st = await getExtState(page);
      return st && st.quality === '无损原图 PNG' && st.hudHidden && st.imgSrc.startsWith('blob:') && st.imgVisible;
    }, 15000, 150);
    const timeoutElapsed = Date.now() - timeoutStart;
    s = await getExtState(page);
    check(
      '原图线路超时后自动切换备用线路成功',
      timeoutElapsed >= 4500 && s.quality === '无损原图 PNG' && s.imgVisible && s.errorHidden,
      `elapsed=${timeoutElapsed}ms | quality=${s.quality} | natural=${s.imgNatural.join('x')}`,
    );
    await page.locator('#closeBtn').click();

    // 16.3) 全部原图线路不可用 → 保留默认图，不卡在加载中，复制回退默认图
    await page.goto(`${base}/explore/${NOTE_ID_H}`, { waitUntil: 'load' });
    await pill.waitFor({ state: 'visible', timeout: 8000 });
    await pill.click();
    await page.locator('#overlay').waitFor({ state: 'visible', timeout: 5000 });
    await waitFor(async () => {
      const st = await getExtState(page);
      return st && st.imgVisible && st.hudHidden && st.loadingHidden && st.quality !== '加载中' && st.quality !== '无损原图 PNG';
    }, 15000, 150);
    s = await getExtState(page);
    check(
      '原图全部不可用时自动回退默认图且不卡加载',
      s.quality === '默认原图' && s.hudHidden && s.loadingHidden && s.imgVisible && s.errorHidden && !s.imgSrc.startsWith('blob:') && s.imgSrc.includes('sns-webpic-qc.xhscdn.com'),
      `quality=${s.quality} hudHidden=${s.hudHidden} src=${s.imgSrc}`,
    );
    check('回退状态给出原图线路说明', s.qualityTitle.includes('原图线路'), s.qualityTitle);
    await sleep(350);
    await page.screenshot({ path: path.join(SHOTS, '11-original-fallback.png') });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base }).catch(() => {});
    await page.locator('#copyImageBtn').click();
    await waitFor(async () => (await getExtState(page)).toasts.some((t) => t.includes('已复制默认图到剪贴板') || t.includes('复制图片失败')), 15000);
    s = await getExtState(page);
    const fallbackToast = s.toasts.find((t) => t.includes('已复制默认图') || t.includes('复制图片失败'));
    const fallbackClipboard = await page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      if (!items.length || !items[0].types.includes('image/png')) return null;
      const blob = await items[0].getType('image/png');
      return { isPng: blob.type === 'image/png', size: blob.size };
    }).catch(() => null);
    check(
      '原图线路不可用时复制自动回退默认图',
      Boolean(fallbackToast && fallbackToast.includes('已复制默认图到剪贴板') && fallbackClipboard && fallbackClipboard.isPng && fallbackClipboard.size > 10000),
      `toast=${fallbackToast} | clipboard=${JSON.stringify(fallbackClipboard)}`,
    );
    await page.locator('#closeBtn').click();

    // 16.4) 默认图 / 预览图都失效时，整块加载遮罩直接加载原图并恢复
    await page.goto(`${base}/explore/${NOTE_ID_I}`, { waitUntil: 'load' });
    await pill.waitFor({ state: 'visible', timeout: 8000 });
    await pill.click();
    await page.locator('#overlay').waitFor({ state: 'visible', timeout: 5000 });
    await waitForImageReady(page);
    s = await getExtState(page);
    check('预览图失效时直接加载原图并恢复显示', s.quality === '无损原图 PNG' && s.imgToken === TOKENS.I && s.imgSrc.startsWith('blob:') && s.hudHidden && s.loadingHidden && s.imgVisible && s.imgNatural[0] === 900, `quality=${s.quality} token=${s.imgToken} natural=${s.imgNatural.join('x')}`);
    await sleep(300);
    await page.screenshot({ path: path.join(SHOTS, '12-preview-failed.png') });
    await page.locator('#closeBtn').click();

    // 17) 窄屏（<=980px）截图
    await page.setViewportSize({ width: 900, height: 760 });
    await page.goto(`${base}/explore/${NOTE_ID}`, { waitUntil: 'load' });
    await pill.waitFor({ state: 'visible', timeout: 8000 });
    await pill.click();
    await waitFor(async () => (await getExtState(page)).items.length === 4, 15000);
    await waitForImageReady(page);
    await sleep(750);
    await page.screenshot({ path: path.join(SHOTS, '07-narrow-panel.png') });
    s = await getExtState(page);
    check('窄屏布局仍可正常提取与预览', s.items.length === 4 && s.imgNatural[0] > 0, `${s.counter}`);

  } catch (error) {
    check('测试流程未中断', false, error && error.stack ? error.stack.split('\n').slice(0, 4).join(' | ') : String(error));
    try {
      const pages = context ? context.pages() : [];
      if (pages.length) {
        const lastPage = pages[pages.length - 1];
        await lastPage.screenshot({ path: path.join(SHOTS, '99-failure.png') });
        console.log('FAILURE URL:', lastPage.url());
        console.log('FAILURE STATE:', JSON.stringify(await getExtState(lastPage), null, 1));
      }
    } catch (debugError) { console.log('debug dump failed', debugError.message); }
  } finally {
    if (context) await context.close().catch(() => {});
    server.close();
    await fsp.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n==== 测试汇总：${results.length - failed.length} / ${results.length} 通过 ====`);
  if (failed.length) {
    console.log('失败项：');
    failed.forEach((f) => console.log(` - ${f.name} :: ${f.detail}`));
  }
  await fsp.writeFile(path.join(__dirname, 'report.json'), JSON.stringify({ when: new Date().toISOString(), results }, null, 2), 'utf8');
  process.exit(failed.length ? 1 : 0);
}

main();
