/**
 * 小红书笔记原图提取器 · 后台 Service Worker
 * 负责：
 *  1. 工具栏图标点击 → 通知当前小红书标签页切换提取面板
 *  2. 探测可用的原图地址（无损 PNG 优先，默认原图兜底）
 *  3. 逐张批量下载到 下载目录/小红书原图/笔记名_编号/ 并回传进度
 */
'use strict';

const DEFAULT_FOLDER = '小红书原图';
const PROBE_TIMEOUT_MS = 4500;
const DOWNLOAD_TIMEOUT_MS = 120000;
const MAX_BATCH_SIZE = 100;

const EXT_BY_MIME = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extFromMime(mime) {
  return EXT_BY_MIME[String(mime || '').toLowerCase()] || '';
}

function extFromUrl(url) {
  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\.(png|jpe?g|webp|gif|avif|bmp)(?:!|$)/i);
    if (!match) return '';
    const ext = match[1].toLowerCase();
    return ext === 'jpeg' ? 'jpg' : ext;
  } catch (_error) {
    return '';
  }
}

function sanitizeSegment(value, fallback, maxLength) {
  let text = String(value == null ? '' : value)
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .trim();
  if (!text) text = fallback;
  if (text.length > maxLength) text = text.slice(0, maxLength).trim();
  return text || fallback;
}

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch (_error) {
    return '';
  }
}

/** 本次批次里连接超时的节点排到候选末尾，避免每张图都重复等待。 */
function orderCandidatesByHost(candidates, slowHosts) {
  if (!slowHosts || !slowHosts.size) return candidates;
  const fast = [];
  const slow = [];
  candidates.forEach((url) => {
    if (slowHosts.has(hostOf(url))) slow.push(url);
    else fast.push(url);
  });
  return fast.concat(slow);
}

function normalizeCandidates(item) {
  const seen = new Set();
  const list = [];
  const push = (value) => {
    if (typeof value !== 'string') return;
    const url = value.trim();
    if (!/^https:\/\//i.test(url) || seen.has(url)) return;
    seen.add(url);
    list.push(url);
  };
  if (Array.isArray(item.candidates)) item.candidates.forEach(push);
  push(item.originalUrl);
  push(item.fallbackUrl);
  return list.slice(0, 8);
}

async function probeImage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  const check = (response) => {
    const type = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const length = Number(response.headers.get('content-length') || 0);
    const isImage = type.indexOf('image/') === 0 && (!Number.isFinite(length) || length === 0 || length > 200);
    return { ok: Boolean(response.ok) && isImage, status: response.status, type };
  };

  try {
    let response = await fetch(url, {
      method: 'HEAD',
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
    });

    let result = check(response);
    if (result.ok) return { ok: true, url, ext: extFromMime(result.type) || extFromUrl(url) || 'png' };

    // 少数节点不支持 HEAD 或拒绝无 Range 的探测，改用小范围 GET 再确认一次。
    if ([403, 405, 501].includes(response.status)) {
      response = await fetch(url, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
        headers: { Range: 'bytes=0-2047' },
        signal: controller.signal,
      });
      result = check(response);
      if (result.ok) {
        try {
          if (response.body && typeof response.body.cancel === 'function') await response.body.cancel();
        } catch (_error) { /* ignore */ }
        return { ok: true, url, ext: extFromMime(result.type) || extFromUrl(url) || 'png' };
      }
    }

    return { ok: false, url, status: result.status, type: result.type };
  } catch (error) {
    const aborted = error && (error.name === 'AbortError' || error.code === 20);
    return {
      ok: false,
      url,
      retryHost: true,
      timeout: Boolean(aborted),
      error: String((error && error.message) || error || 'probe failed'),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** 从 startIndex 起依次探测，返回第一个可用的地址及其后续起点。 */
async function findNextDownload(candidates, startIndex, slowHosts) {
  for (let i = startIndex; i < candidates.length; i += 1) {
    const probe = await probeImage(candidates[i]);
    if (probe.ok) return { url: candidates[i], ext: probe.ext, nextIndex: i + 1 };
    if (probe.retryHost && slowHosts) {
      const host = hostOf(candidates[i]);
      if (host) slowHosts.add(host);
    }
  }
  return null;
}

function downloadOne(url, filename) {
  return new Promise((resolve) => {
    let downloadId = null;
    let settled = false;
    let timer = null;

    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try {
        chrome.downloads.onChanged.removeListener(onChanged);
      } catch (_error) { /* ignore */ }
      resolve(ok);
    };

    const onChanged = (delta) => {
      if (downloadId === null || delta.id !== downloadId || !delta.state) return;
      if (delta.state.current === 'complete') finish(true);
      else if (delta.state.current === 'interrupted') finish(false);
    };

    timer = setTimeout(() => finish(false), DOWNLOAD_TIMEOUT_MS);
    chrome.downloads.onChanged.addListener(onChanged);

    try {
      chrome.downloads.download(
        {
          url,
          filename,
          conflictAction: 'uniquify',
          saveAs: false,
        },
        (id) => {
          if (chrome.runtime.lastError || id === undefined) {
            finish(false);
            return;
          }
          downloadId = id;
          // 下载可能在回调前就已完成或失败，主动查询一次状态兜底。
          chrome.downloads.search({ id }, (records) => {
            const state = records && records[0] && records[0].state;
            if (state === 'complete') finish(true);
            else if (state === 'interrupted') finish(false);
          });
        },
      );
    } catch (_error) {
      finish(false);
    }
  });
}

function notifyTab(tabId, message) {
  if (!tabId) return;
  try {
    chrome.tabs.sendMessage(tabId, message, () => {
      // 标签页关闭或已跳转时忽略回传错误，避免未检查的 lastError。
      void chrome.runtime.lastError;
    });
  } catch (_error) { /* ignore */ }
}

async function handleDownloadBatch(message, sender) {
  const rawItems = Array.isArray(message.items) ? message.items.slice(0, MAX_BATCH_SIZE) : [];
  const folder = sanitizeSegment(message.folder || DEFAULT_FOLDER, DEFAULT_FOLDER, 40);
  const subfolder = sanitizeSegment(message.subfolder || '', '未命名笔记', 48);
  const tabId = sender && sender.tab && sender.tab.id;

  const total = rawItems.length;
  let completed = 0;
  let failed = 0;
  const failures = [];
  const slowHosts = new Set();

  for (let i = 0; i < rawItems.length; i += 1) {
    const item = rawItems[i] || {};
    const position = Number.isFinite(Number(item.position)) && Number(item.position) > 0
      ? Math.floor(Number(item.position))
      : i + 1;

    notifyTab(tabId, {
      type: 'XHS_DOWNLOAD_PROGRESS',
      phase: 'resolving',
      index: i + 1,
      total,
      completed,
      failed,
    });

    let success = false;
    let lastError = '';
    try {
      const candidates = orderCandidatesByHost(normalizeCandidates(item), slowHosts);
      let cursor = 0;
      while (cursor < candidates.length) {
        const found = await findNextDownload(candidates, cursor, slowHosts);
        if (!found) break;
        cursor = found.nextIndex;
        const fileName = `${folder}/${subfolder}/${String(position).padStart(2, '0')}.${found.ext}`;
        const ok = await downloadOne(found.url, fileName);
        if (ok) {
          slowHosts.delete(hostOf(found.url));
          success = true;
          break;
        }
        slowHosts.add(hostOf(found.url));
      }
      if (!success) lastError = candidates.length ? '下载被中断或原图地址不可用' : '原图地址不可用';
    } catch (error) {
      lastError = String((error && error.message) || error || '下载失败');
    }

    if (success) completed += 1;
    else {
      failed += 1;
      failures.push({ position, error: lastError });
    }

    notifyTab(tabId, {
      type: 'XHS_DOWNLOAD_PROGRESS',
      phase: 'progress',
      index: i + 1,
      total,
      completed,
      failed,
    });
  }

  return { ok: true, total, completed, failed, failures };
}

function flashBadge(tabId, text, color) {
  if (!tabId) return;
  try {
    chrome.action.setBadgeBackgroundColor({ tabId, color: color || '#FF2442' });
    chrome.action.setBadgeText({ tabId, text });
    setTimeout(() => {
      try {
        chrome.action.setBadgeText({ tabId, text: '' });
      } catch (_error) { /* ignore */ }
    }, 1800);
  } catch (_error) { /* ignore */ }
}

function sendToggleToTab(tabId) {
  return new Promise((resolve) => {
    try {
      chrome.tabs.sendMessage(tabId, { type: 'XHS_TOGGLE_PANEL' }, () => {
        const error = chrome.runtime.lastError;
        resolve(!error);
      });
    } catch (_error) {
      resolve(false);
    }
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return undefined;

  if (message.type === 'XHS_DOWNLOAD_BATCH') {
    handleDownloadBatch(message, sender)
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, total: 0, completed: 0, failed: 0, failures: [], error: String(error) }));
    return true;
  }

  if (message.type === 'XHS_PING') {
    sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
    return undefined;
  }

  return undefined;
});

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id) return;
  const url = String(tab.url || '');
  const isXhs = /^https:\/\/([a-z0-9-]+\.)*xiaohongshu\.com\//i.test(url);

  if (!isXhs) {
    flashBadge(tab.id, '×', '#6B7280');
    return;
  }

  const sent = await sendToggleToTab(tab.id);
  if (sent) return;

  // 页面在安装扩展之前就已打开时，按需补注入一次并重试。
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content/state-bridge.js'],
      world: 'MAIN',
    });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content/styles.js', 'content/extractor.js'],
    });
    await sleep(160);
    const retried = await sendToggleToTab(tab.id);
    if (!retried) flashBadge(tab.id, '!', '#6B7280');
  } catch (_error) {
    flashBadge(tab.id, '!', '#6B7280');
  }
});
