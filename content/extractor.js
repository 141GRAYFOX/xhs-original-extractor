/**
 * 小红书笔记原图提取器 · 页面内容脚本
 *  - 在小红书笔记页挂载悬浮开关
 *  - 从 __INITIAL_STATE__ 与页面轮播 DOM 合并提取当前笔记全部图片
 *  - 弹窗内支持原图预览、缩放平移、复制图片/链接、单选与批量下载
 */
(() => {
  'use strict';

  if (window.__XHS_EXTRACTOR_LOADED__) return;
  window.__XHS_EXTRACTOR_LOADED__ = true;

  const CHANNEL = 'XHS_ORIGIN_EXTRACTOR';
  const ORIGINAL_HOSTS = ['sns-img-hw.xhscdn.com', 'sns-img-bd.xhscdn.com', 'sns-img-qc.xhscdn.com', 'ci.xiaohongshu.com'];
  const PNG_SUFFIX = '?imageView2/2/w/format/png';
  const DOWNLOAD_FOLDER = '小红书原图';
  const PAGE_SYNC_INTERVAL_MS = 600;

  // 图片加载节奏：先出默认图，再后台加载无损原图并实时刷新进度。
  const PREVIEW_TIMEOUT_MS = 7000;
  const ORIGINAL_CONNECT_TIMEOUT_MS = 5000;
  const ORIGINAL_STALL_TIMEOUT_MS = 12000;
  const ORIGINAL_TOTAL_TIMEOUT_MS = 60000;
  const PROGRESS_PAINT_INTERVAL_MS = 80;
  const BLOCKSIZE = 1024 * 1024;

  // 记录本次页面会话里连接超时的原图节点，后续图片优先走可用节点。
  const slowOriginalHosts = new Set();

  const QUALITY_TEXT = {
    loading: '加载中',
    original: '无损原图 PNG',
    default: '默认原图',
    preview: '预览图',
    error: '加载失败',
    none: '暂无原图',
  };

  const ICONS = {
    logo: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.8" y="5.4" width="15.2" height="13.8" rx="3.4" stroke="currentColor" stroke-width="1.9"/><path d="M3.4 15.8l4.1-3.7 3.2 2.9 2.6-2.3 4.2 3.7" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8" cy="9.7" r="1.35" fill="currentColor"/><path d="M19.4 2.2l.72 2.05 2.05.72-2.05.72-.72 2.05-.72-2.05-2.05-.72 2.05-.72.72-2.05z" fill="currentColor"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="8.5" y="8.5" width="11.5" height="11.5" rx="3" stroke="currentColor" stroke-width="1.9"/><path d="M15.5 8.5V7a2.5 2.5 0 0 0-2.5-2.5H7A2.5 2.5 0 0 0 4.5 7v6A2.5 2.5 0 0 0 7 15.5h1.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10.2 13.8a4.2 4.2 0 0 0 5.94 0l2.7-2.7a4.2 4.2 0 0 0-5.94-5.94l-1.2 1.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M13.8 10.2a4.2 4.2 0 0 0-5.94 0l-2.7 2.7a4.2 4.2 0 0 0 5.94 5.94l1.2-1.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.5v11" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M7.5 10.5L12 15l4.5-4.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 16.5v1.8A2.2 2.2 0 0 0 6.7 20.5h10.6a2.2 2.2 0 0 0 2.2-2.2v-1.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 4.5H6.3A1.8 1.8 0 0 0 4.5 6.3V9M15 4.5h2.7a1.8 1.8 0 0 1 1.8 1.8V9M9 19.5H6.3a1.8 1.8 0 0 1-1.8-1.8V15M15 19.5h2.7a1.8 1.8 0 0 0 1.8-1.8V15" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M19.5 4.5v4.2h-4.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5.5 12h13" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    chevronLeft: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.5 6l-6 6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    chevronRight: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9.5 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    imageOff: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="4" stroke="currentColor" stroke-width="1.8"/><path d="M4.5 16.5l4.2-4 3.1 2.8 2.6-2.2 4.6 4.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 3.5l16 17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4l8.5 15h-17L12 4z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9.5v4.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="16.5" r="1" fill="currentColor"/></svg>',
  };

  // ───────────────────────── 通用工具 ─────────────────────────

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function normalizeUrl(value) {
    if (typeof value !== 'string') return '';
    let url = value.trim();
    if (!url) return '';
    url = url.replace(/\\u002F/gi, '/');
    if (url.startsWith('//')) url = `https:${url}`;
    else if (url.startsWith('http://')) url = `https://${url.slice(7)}`;
    return url;
  }

  function extractToken(url) {
    if (!url) return '';
    const match = String(url).match(/\/(1040g[0-9a-z]+)(?:!|$|\?)/i);
    return match ? match[1] : '';
  }

  function tokenFromFileId(fileId) {
    if (!fileId) return '';
    const match = String(fileId).match(/(1040g[0-9a-z]+)/i);
    return match ? match[1] : '';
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

  function noteIdFromUrl() {
    const path = location.pathname || '';
    let match = path.match(/\/(?:explore|discovery\/item|search_result)\/([0-9a-f]{24})(?:[/?#]|$)/i);
    if (match) return match[1];
    match = path.match(/\/user\/profile\/[0-9a-f]+\/([0-9a-f]{24})(?:[/?#]|$)/i);
    if (match) return match[1];
    try {
      const params = new URLSearchParams(location.search);
      return params.get('noteId') || params.get('note_id') || '';
    } catch (_error) {
      return '';
    }
  }

  function pad2(number) {
    return String(number).padStart(2, '0');
  }

  // ───────────────────────── 状态桥通信 ─────────────────────────

  let bridgeSeq = 0;

  function requestBridgeState(timeoutMs = 700) {
    return new Promise((resolve) => {
      const reqId = `xhs-req-${Date.now()}-${(bridgeSeq += 1)}`;
      let settled = false;
      const timer = setTimeout(() => finish(null), timeoutMs);

      function onMessage(event) {
        if (event.source !== window) return;
        const data = event.data;
        if (!data || data.source !== CHANNEL || data.type !== 'RES' || data.reqId !== reqId) return;
        finish(data.payload || null);
      }

      function finish(payload) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        resolve(payload);
      }

      window.addEventListener('message', onMessage);
      window.postMessage({ source: CHANNEL, type: 'REQ', reqId }, '*');
    });
  }

  // ───────────────────────── DOM 兜底提取 ─────────────────────────

  function extractDomResult() {
    const firstText = (selectors) => {
      for (let i = 0; i < selectors.length; i += 1) {
        const nodes = document.querySelectorAll(selectors[i]);
        for (let j = 0; j < nodes.length; j += 1) {
          const text = (nodes[j].textContent || '').trim();
          if (text) return text;
        }
      }
      return '';
    };

    const title = firstText([
      '#detail-title',
      '.note-content #detail-title',
      '.note-detail-mask #detail-title',
      '.note-detail-container #detail-title',
      '.note-scroller #detail-title',
    ]);
    const author = firstText([
      '.note-detail-mask .author-wrapper .username',
      '.note-detail-mask .author-container .username',
      '.note-detail-mask .info .name',
      '#noteContainer .author-wrapper .username',
      '#noteContainer .author-container .username',
      '.note-scroller .username',
    ]);

    const urls = [];
    const seen = new Set();

    const pushUrl = (raw) => {
      const src = normalizeUrl(raw || '');
      if (!src || !/^https:\/\//i.test(src)) return;
      if (!/(^|\.)xhscdn\.com\//i.test(src) && !/(^|\.)xiaohongshu\.com\//i.test(src)) return;
      if (/avatar|sns-avatar|\/icon\/|logo/i.test(src)) return;
      const key = extractToken(src) || src.split('?')[0];
      if (seen.has(key)) return;
      seen.add(key);
      urls.push(src);
    };

    const sliderSelectors = [
      '#noteContainer .swiper-slide img',
      '.note-detail-container .swiper-slide img',
      '.note-detail-mask .note-detail-slider img',
      '#noteContainer .note-slider img',
      '.note-slider img',
      '.note-detail-slider img',
      '[data-note-detail-slider] img',
      '.media-container .swiper-slide img',
    ];
    document.querySelectorAll(sliderSelectors.join(',')).forEach((img) => {
      pushUrl(img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src') || '');
    });

    if (!urls.length) {
      // 页面结构变化兜底：只在笔记媒体容器里找带 1040g 标识的图片，避免混入头像和推荐流。
      document.querySelectorAll('#noteContainer img, .note-detail-container img, .note-detail-mask .media-container img').forEach((img) => {
        const src = normalizeUrl(img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src') || '');
        if (extractToken(src)) pushUrl(src);
      });
    }

    return { title, author, urls };
  }

  // ───────────────────────── 合并多来源图片 ─────────────────────────

  function pngCandidates(token) {
    return ORIGINAL_HOSTS.map((host) => `https://${host}/${token}${PNG_SUFFIX}`);
  }

  function makeImageItem(input) {
    const cleanToken = input.token || extractToken(input.defaultUrl) || extractToken(input.preUrl) || '';
    const originalUrls = cleanToken ? pngCandidates(cleanToken) : [];
    const candidates = [];
    const push = (value) => {
      const url = normalizeUrl(value || '');
      if (url && !candidates.includes(url)) candidates.push(url);
    };

    originalUrls.forEach(push);
    push(input.defaultUrl);
    push(input.preUrl);
    (input.extraUrls || []).forEach(push);

    if (!candidates.length) return null;

    const defaultUrl = normalizeUrl(input.defaultUrl) || normalizeUrl(input.preUrl) || candidates[0];
    const thumbUrl = normalizeUrl(input.preUrl) || defaultUrl;
    const identity = cleanToken || defaultUrl.split('?')[0];

    return {
      key: identity,
      token: cleanToken,
      width: Number(input.width) || 0,
      height: Number(input.height) || 0,
      hasOriginal: Boolean(cleanToken),
      originalUrls,
      originalUrl: candidates[0],
      defaultUrl,
      previewUrl: defaultUrl,
      thumbUrl,
      candidates,
      source: input.source || 'state',
    };
  }

  function fromStateImage(raw, index) {
    const infos = Array.isArray(raw && raw.infoList) ? raw.infoList : [];
    const dftInfo = infos.find((info) => info && info.scene === 'WB_DFT');
    const prvInfo = infos.find((info) => info && info.scene === 'WB_PRV');
    const rawDefault = normalizeUrl((raw && raw.urlDefault) || '');
    const rawPre = normalizeUrl((raw && raw.urlPre) || '');
    const defaultUrl = normalizeUrl((dftInfo && dftInfo.url) || rawDefault || (raw && raw.url) || '');
    const preUrl = rawPre || normalizeUrl((prvInfo && prvInfo.url) || '');
    const token = extractToken(defaultUrl) || extractToken(rawDefault) || extractToken(preUrl) || tokenFromFileId(raw && raw.fileId);

    const extraUrls = [];
    if (dftInfo && dftInfo.url) extraUrls.push(dftInfo.url);
    if (prvInfo && prvInfo.url) extraUrls.push(prvInfo.url);

    const item = makeImageItem({
      token,
      defaultUrl,
      preUrl,
      extraUrls,
      width: raw && raw.width,
      height: raw && raw.height,
      source: 'state',
    });
    if (item) item.stateIndex = index;
    return item;
  }

  function mergeExtraction(bridge, dom) {
    const items = [];
    const keys = new Set();
    const rawImages = bridge && Array.isArray(bridge.images) ? bridge.images : [];

    rawImages.forEach((raw, index) => {
      const item = fromStateImage(raw, index);
      if (!item || keys.has(item.key)) return;
      keys.add(item.key);
      items.push(item);
    });

    // 页面状态里的 imageList 是当前笔记的完整图集，优先使用；
    // 只有状态缺失或尚未注入时，才回退到轮播 DOM，避免单页切换时混入旧笔记图片。
    if (!items.length) {
      (dom.urls || []).forEach((url) => {
        const token = extractToken(url);
        const item = makeImageItem({ token, defaultUrl: url, source: 'dom' });
        if (!item || keys.has(item.key)) return;
        keys.add(item.key);
        items.push(item);
      });
    }

    items.forEach((item, index) => {
      item.index = index + 1;
    });

    const noteId = (bridge && bridge.noteId) || noteIdFromUrl() || '';
    const title = (bridge && bridge.title) || dom.title || '';
    const author = (bridge && bridge.author) || dom.author || '';

    return {
      noteId,
      title: title || '未命名笔记',
      author,
      images: items,
      fromState: rawImages.length > 0,
      stateNoteFound: Boolean(bridge && bridge.noteFound),
    };
  }

  async function extractAll() {
    const [bridge, dom] = await Promise.all([
      requestBridgeState(700),
      Promise.resolve(extractDomResult()),
    ]);
    return mergeExtraction(bridge, dom);
  }


  function hostOf(url) {
    try {
      return new URL(url).hostname;
    } catch (_error) {
      return '';
    }
  }

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value < 1024) return `${value} B`;
    if (value < BLOCKSIZE) return `${Math.round(value / 1024)} KB`;
    return `${(value / BLOCKSIZE).toFixed(1)} MB`;
  }

  /** 原图候选排序：本次会话里超时的节点排到后面，其余保持原优先级。 */
  function orderOriginalCandidates(urls) {
    const list = [...new Set((urls || []).filter(Boolean))].slice(0, 6);
    if (!slowOriginalHosts.size) return list;
    const fast = [];
    const slow = [];
    list.forEach((url) => {
      if (slowOriginalHosts.has(hostOf(url))) slow.push(url);
      else fast.push(url);
    });
    return fast.concat(slow);
  }

  // ───────────────────────── 原图内存缓存（LRU，有上限） ─────────────────────────
  // 看过的原图以 Blob + objectURL 缓存在当前页面会话里：再次切回或打开全屏预览时直接复用，
  // 不重复下载、不重复显示进度条；超过条数 / 字节上限后淘汰最久未用且未在展示的条目。

  const ORIGINAL_CACHE_MAX_ENTRIES = 6;
  const ORIGINAL_CACHE_MAX_BYTES = 96 * 1024 * 1024;
  const originalCache = new Map();
  const activeCacheKeyCounts = new Map();

  function originalCacheKey(item) {
    if (!item || !Array.isArray(item.originalUrls) || !item.originalUrls.length) return '';
    return item.token ? `token:${item.token}` : `url:${item.originalUrls[0]}`;
  }

  function retainCacheKey(key) {
    if (!key) return;
    activeCacheKeyCounts.set(key, (activeCacheKeyCounts.get(key) || 0) + 1);
  }

  function releaseCacheKey(key) {
    if (!key) return;
    const next = (activeCacheKeyCounts.get(key) || 0) - 1;
    if (next > 0) activeCacheKeyCounts.set(key, next);
    else activeCacheKeyCounts.delete(key);
  }

  function getCachedOriginal(item) {
    const key = originalCacheKey(item);
    if (!key) return null;
    const entry = originalCache.get(key);
    if (!entry) return null;
    entry.lastUsed = Date.now();
    return entry;
  }

  function evictOriginalCache() {
    const totalBytes = () => {
      let sum = 0;
      originalCache.forEach((entry) => { sum += entry.size || 0; });
      return sum;
    };
    while (originalCache.size > ORIGINAL_CACHE_MAX_ENTRIES || totalBytes() > ORIGINAL_CACHE_MAX_BYTES) {
      let victimKey = '';
      let victim = null;
      originalCache.forEach((entry, key) => {
        if (activeCacheKeyCounts.has(key)) return;
        if (!victim || entry.lastUsed < victim.lastUsed) {
          victimKey = key;
          victim = entry;
        }
      });
      if (!victim) break;
      originalCache.delete(victimKey);
      try { URL.revokeObjectURL(victim.objectUrl); } catch (_error) { /* ignore */ }
    }
  }

  /** 把已解码成功的原图 objectURL 交给缓存托管；返回最终可用的缓存条目。 */
  function putCachedOriginal(item, blob, objectUrl) {
    const key = originalCacheKey(item);
    if (!key) return { objectUrl, blob, size: blob.size || 0, lastUsed: Date.now(), transient: true };
    const existing = originalCache.get(key);
    if (existing) {
      try { URL.revokeObjectURL(objectUrl); } catch (_error) { /* ignore */ }
      existing.lastUsed = Date.now();
      return existing;
    }
    const entry = { blob, objectUrl, size: blob.size || 0, lastUsed: Date.now() };
    originalCache.set(key, entry);
    evictOriginalCache();
    return entry;
  }

  function clearOriginalCache() {
    originalCache.forEach((entry) => {
      try { URL.revokeObjectURL(entry.objectUrl); } catch (_error) { /* ignore */ }
    });
    originalCache.clear();
  }

  // ───────────────────────── 图片查看器（缩放 / 平移） ─────────────────────────

  class Viewer {
    constructor(options) {
      this.viewport = options.viewport;
      this.img = options.img;
      this.ui = options.ui || {};
      this.zoomLabel = options.zoomLabel;
      this.zoomBar = options.zoomBar;
      this.onStart = options.onStart || (() => {});
      this.onQuality = options.onQuality || (() => {});
      this.onError = options.onError || (() => {});

      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.baseFitScale = 1;
      this.hasImage = false;
      this.previewLoaded = false;
      this.previewUrlShown = '';
      this.originalLoaded = false;
      this.originalFailed = false;
      this.currentItem = null;
      this.currentUrl = '';
      this.previewCandidates = [];
      this.originalCandidates = [];
      this.loadSeq = 0;
      this.abortController = null;
      this.cacheKey = '';
      this.transientObjectUrl = null;
      this.dragging = false;
      this.dragStart = null;

      this._bind();
    }

    _bind() {
      this.viewport.addEventListener('wheel', (event) => {
        if (!this.hasImage) return;
        event.preventDefault();
        const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
        const factor = Math.exp(-delta * 0.0015);
        if (!Number.isFinite(factor) || Math.abs(factor - 1) < 0.001) return;
        this.zoomAt(factor, this._anchorFromEvent(event));
      }, { passive: false });

      this.viewport.addEventListener('pointerdown', (event) => {
        if (!this.hasImage || event.button !== 0) return;
        this.dragging = true;
        this.dragStart = {
          x: event.clientX,
          y: event.clientY,
          panX: this.panX,
          panY: this.panY,
          pointerId: event.pointerId,
        };
        this.viewport.classList.add('is-dragging');
        try {
          this.viewport.setPointerCapture(event.pointerId);
        } catch (_error) { /* ignore */ }
      });

      this.viewport.addEventListener('pointermove', (event) => {
        if (!this.dragging || !this.dragStart) return;
        this.panX = this.dragStart.panX + (event.clientX - this.dragStart.x);
        this.panY = this.dragStart.panY + (event.clientY - this.dragStart.y);
        this._clampPan();
        this._apply();
      });

      const endDrag = (event) => {
        if (!this.dragging) return;
        this.dragging = false;
        this.viewport.classList.remove('is-dragging');
        try {
          if (event && event.pointerId !== undefined) this.viewport.releasePointerCapture(event.pointerId);
        } catch (_error) { /* ignore */ }
      };
      this.viewport.addEventListener('pointerup', endDrag);
      this.viewport.addEventListener('pointercancel', endDrag);
      this.viewport.addEventListener('lostpointercapture', () => {
        this.dragging = false;
        this.viewport.classList.remove('is-dragging');
      });

      this.viewport.addEventListener('dblclick', (event) => {
        if (!this.hasImage) return;
        event.preventDefault();
        if (this.zoom <= 1.02) this.actual();
        else this.fit();
      });

      this.zoomBar.addEventListener('click', (event) => {
        const button = event.target.closest('[data-act]');
        if (!button) return;
        const action = button.getAttribute('data-act');
        if (action === 'zoom-in') this.zoomAt(1.25);
        else if (action === 'zoom-out') this.zoomAt(0.8);
        else if (action === 'fit') this.fit();
        else if (action === 'actual') this.actual();
      });

      if (typeof ResizeObserver !== 'undefined') {
        this._resizeObserver = new ResizeObserver(() => {
          if (!this.hasImage || !this.viewport.clientWidth || !this.img.naturalWidth) return;
          this._computeBaseScale();
          this._clampPan();
          this._apply();
          this._updateZoomUI();
        });
        this._resizeObserver.observe(this.viewport);
      }
    }

    _ui(name) {
      return this.ui[name] || null;
    }

    _setText(element, text) {
      if (element && text !== undefined) element.textContent = text;
    }

    _renderBar(track, bar, loaded, total, indeterminate) {
      if (!track || !bar) return;
      if (indeterminate || !total || total <= 0) {
        track.classList.add('is-indeterminate');
        bar.style.width = '';
        return;
      }
      track.classList.remove('is-indeterminate');
      const percent = Math.max(0, Math.min(100, Math.round((loaded / total) * 100)));
      bar.style.width = `${percent}%`;
    }

    /** 整块加载遮罩：预览图加载阶段，或没有预览图时直接加载原图。 */
    _setBlocking(show, data) {
      const loading = this._ui('loading');
      if (!loading) return;
      loading.hidden = !show;
      if (!show || !data) return;
      this._setText(this._ui('loadingText'), data.text);
      this._setText(this._ui('loadingMeta'), data.meta);
      if (data.indeterminate !== undefined || data.total !== undefined) {
        this._renderBar(this._ui('loadingTrack'), this._ui('loadingBar'), data.loaded || 0, data.total || 0, data.indeterminate !== undefined ? data.indeterminate : !data.total);
      }
    }

    /** 底部非阻塞进度条：默认图已显示，后台加载原图时使用。 */
    _setHud(show, data) {
      const hud = this._ui('hud');
      if (!hud) return;
      hud.hidden = !show;
      if (!show || !data) return;
      this._setText(this._ui('hudText'), data.text);
      this._setText(this._ui('hudPercent'), data.percent);
      this._setText(this._ui('hudMeta'), data.meta);
      this._renderBar(this._ui('hudTrack'), this._ui('hudBar'), data.loaded || 0, data.total || 0, data.indeterminate !== undefined ? data.indeterminate : !data.total);
    }

    _setControlsEnabled(enabled) {
      this.zoomBar.classList.toggle('is-disabled', !enabled);
    }

    _anchorFromEvent(event) {
      const rect = this.viewport.getBoundingClientRect();
      return {
        x: event.clientX - (rect.left + rect.width / 2),
        y: event.clientY - (rect.top + rect.height / 2),
      };
    }

    _computeBaseScale() {
      const fitWidth = this.img.offsetWidth || 0;
      const naturalWidth = this.img.naturalWidth || 0;
      this.baseFitScale = fitWidth > 0 && naturalWidth > 0 ? fitWidth / naturalWidth : 1;
    }

    _limits() {
      const oneToOne = 1 / (this.baseFitScale || 1);
      return {
        minZoom: 0.5,
        maxZoom: Math.max(6, Math.min(40, oneToOne * 4)),
      };
    }

    _clampPan() {
      const viewWidth = this.viewport.clientWidth || 0;
      const viewHeight = this.viewport.clientHeight || 0;
      const scaledWidth = (this.img.offsetWidth || 0) * this.zoom;
      const scaledHeight = (this.img.offsetHeight || 0) * this.zoom;
      const maxX = Math.max(0, (scaledWidth - viewWidth) / 2);
      const maxY = Math.max(0, (scaledHeight - viewHeight) / 2);
      this.panX = Math.min(maxX, Math.max(-maxX, this.panX));
      this.panY = Math.min(maxY, Math.max(-maxY, this.panY));
      if (!Number.isFinite(this.panX)) this.panX = 0;
      if (!Number.isFinite(this.panY)) this.panY = 0;
    }

    _apply() {
      this.img.style.transform = `translate3d(${this.panX}px, ${this.panY}px, 0) scale(${this.zoom})`;
    }

    _updateZoomUI() {
      const percent = Math.max(1, Math.round(this.zoom * (this.baseFitScale || 1) * 100));
      if (this.zoomLabel) this.zoomLabel.textContent = `${percent}%`;
      const fitActive = Math.abs(this.zoom - 1) < 0.015;
      const actualActive = Math.abs(percent - 100) <= 1;
      this.zoomBar.querySelectorAll('.text-btn[data-act="fit"]').forEach((button) => {
        button.classList.toggle('is-active', fitActive);
      });
      this.zoomBar.querySelectorAll('.text-btn[data-act="actual"]').forEach((button) => {
        button.classList.toggle('is-active', actualActive);
      });
    }

    _qualityFor(url) {
      const item = this.currentItem;
      if (!item) return 'default';
      if ((item.originalUrls || []).includes(url)) return 'original';
      if (url === item.defaultUrl) return 'default';
      return 'preview';
    }

    /** 标记当前查看的图片占用的缓存键，避免展示中的原图被 LRU 淘汰。 */
    _setActiveCacheKey(key) {
      const next = key || '';
      if (this.cacheKey === next) return;
      if (this.cacheKey) releaseCacheKey(this.cacheKey);
      this.cacheKey = next;
      if (next) retainCacheKey(next);
    }

    /** 中断进行中的加载、隐藏所有进度层；共享缓存里的 objectURL 不在此释放。 */
    _teardown() {
      if (this.abortController) {
        const controller = this.abortController;
        this.abortController = null;
        try { controller.abort(); } catch (_error) { /* ignore */ }
      }
      if (this.transientObjectUrl) {
        try { URL.revokeObjectURL(this.transientObjectUrl); } catch (_error) { /* ignore */ }
        this.transientObjectUrl = null;
      }
      this.img.onload = null;
      this.img.onerror = null;
      this._setBlocking(false);
      this._setHud(false);
    }

    /** 清空当前显示并让进行中的加载失效。 */
    clear() {
      this.loadSeq += 1;
      this._teardown();
      this._setActiveCacheKey('');
      this.img.dataset.token = '';
      this.hasImage = false;
      this.previewLoaded = false;
      this.previewUrlShown = '';
      this.originalLoaded = false;
      this.originalFailed = false;
      this.currentItem = null;
      this.currentUrl = '';
      this.previewCandidates = [];
      this.originalCandidates = [];
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.baseFitScale = 1;
      this.img.classList.remove('is-visible');
      this.img.removeAttribute('src');
      this._apply();
      this._setControlsEnabled(false);
      this._updateZoomUI();
    }

    /** 加载一张图片：命中内存缓存时直接显示；否则先显示默认图，再带进度升级为无损原图。 */
    load(item) {
      this.loadSeq += 1;
      const seq = this.loadSeq;
      this._teardown();
      this._setActiveCacheKey(originalCacheKey(item));
      this.currentItem = item || null;
      this.img.dataset.token = (item && item.token) || '';
      this.currentUrl = '';
      this.previewLoaded = false;
      this.previewUrlShown = '';
      this.originalLoaded = false;
      this.originalFailed = false;
      this.previewCandidates = [];
      this.originalCandidates = [];
      this.hasImage = false;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.baseFitScale = 1;
      this.img.classList.remove('is-visible');
      this.img.removeAttribute('src');
      this._apply();
      this._setControlsEnabled(false);
      this._updateZoomUI();
      this.onStart();

      if (!item) {
        this._fail(seq);
        return;
      }

      const cached = getCachedOriginal(item);
      if (cached) {
        this.originalCandidates = (item.originalUrls || []).slice(0, 6);
        this._showCachedOriginal(seq, item, cached);
        return;
      }

      const originalSet = new Set(item.originalUrls || []);
      this.previewCandidates = [...new Set([item.defaultUrl, item.thumbUrl, item.previewUrl]
        .filter((url) => url && !originalSet.has(url)))];
      this.originalCandidates = orderOriginalCandidates(item.originalUrls || []);

      if (!this.previewCandidates.length && !this.originalCandidates.length) {
        this._fail(seq);
        return;
      }
      this._tryPreview(seq, 0);
    }

    /** 命中内存缓存：不显示进度 / 遮罩，直接切到已解码过的原图。 */
    async _showCachedOriginal(seq, item, entry) {
      this.img.classList.remove('is-visible');
      this.img.src = entry.objectUrl;
      this.img.classList.add('is-visible');
      try { await this.img.decode(); } catch (_error) { /* ignore */ }
      if (seq !== this.loadSeq) return;
      this.hasImage = true;
      this.previewLoaded = false;
      this.originalLoaded = true;
      this.originalFailed = false;
      this.currentUrl = item.originalUrl || '';
      this._computeBaseScale();
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this._apply();
      this._updateZoomUI();
      this._setControlsEnabled(true);
      this._setBlocking(false);
      this._setHud(false);
      this.onQuality('original', { originalPending: false, originalFailed: false, cached: true });
    }

    _tryPreview(seq, index) {
      if (seq !== this.loadSeq) return;
      const total = this.previewCandidates.length;
      if (index >= total) {
        this._startOriginal(seq, true);
        return;
      }
      const url = this.previewCandidates[index];
      const host = hostOf(url);
      this._setBlocking(true, {
        text: '正在加载预览图…',
        meta: total > 1 ? `线路 ${index + 1} / ${total} · ${host}` : host,
        indeterminate: true,
      });

      let settled = false;
      let timer = null;
      const finish = () => {
        if (settled) return false;
        settled = true;
        if (timer) clearTimeout(timer);
        return true;
      };

      timer = setTimeout(() => {
        if (!finish() || seq !== this.loadSeq) return;
        this.img.onload = null;
        this.img.onerror = null;
        this._tryPreview(seq, index + 1);
      }, PREVIEW_TIMEOUT_MS);

      this.img.onload = () => {
        if (!finish() || seq !== this.loadSeq) return;
        this.img.onload = null;
        this.img.onerror = null;
        this._onPreviewLoaded(seq, url);
      };
      this.img.onerror = () => {
        if (!finish() || seq !== this.loadSeq) return;
        this.img.onload = null;
        this.img.onerror = null;
        this._tryPreview(seq, index + 1);
      };

      this.img.classList.remove('is-visible');
      this.img.src = url;
    }

    _onPreviewLoaded(seq, url) {
      if (seq !== this.loadSeq) return;
      this.previewLoaded = true;
      this.hasImage = true;
      this.previewUrlShown = url;
      this.currentUrl = url;
      this._setBlocking(false);
      this.img.classList.add('is-visible');
      this._computeBaseScale();
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this._apply();
      this._updateZoomUI();
      this._setControlsEnabled(true);
      this.onQuality(this._qualityFor(url), {
        originalPending: this.originalCandidates.length > 0,
        originalFailed: false,
      });
      if (this.originalCandidates.length) this._startOriginal(seq, false);
    }

    _startOriginal(seq, previewFailed) {
      if (seq !== this.loadSeq) return;
      if (!this.originalCandidates.length) {
        if (!this.previewLoaded) this._fail(seq);
        return;
      }
      this._tryOriginal(seq, 0, previewFailed);
    }

    _tryOriginal(seq, index, previewFailed) {
      if (seq !== this.loadSeq) return;
      const totalCount = this.originalCandidates.length;
      if (index >= totalCount) {
        this._onOriginalFailed(seq, previewFailed);
        return;
      }

      const url = this.originalCandidates[index];
      const host = hostOf(url);
      const attempt = {
        index,
        totalCount,
        host,
        useHud: this.previewLoaded,
        lastPaint: 0,
      };

      if (attempt.useHud) {
        this._setHud(true, {
          text: index === 0 ? '原图加载中' : '备用线路加载中',
          percent: '…',
          meta: `正在连接 ${host} · 线路 ${index + 1} / ${totalCount}`,
          indeterminate: true,
        });
      } else {
        this._setBlocking(true, {
          text: index === 0 ? '正在加载原图…' : '正在切换备用原图线路…',
          meta: `正在连接 ${host} · 线路 ${index + 1} / ${totalCount}`,
          indeterminate: true,
        });
      }

      this._fetchOriginal(seq, url, (progress) => this._renderOriginalProgress(seq, attempt, progress))
        .then((blob) => {
          if (seq !== this.loadSeq) return undefined;
          slowOriginalHosts.delete(host);
          return this._displayBlob(seq, blob, url).then((shown) => {
            if (seq !== this.loadSeq) return;
            if (!shown) {
              this._tryOriginal(seq, index + 1, previewFailed);
              return;
            }
            this.originalLoaded = true;
            this.originalFailed = false;
            this._setHud(false);
            this._setBlocking(false);
            this._setControlsEnabled(true);
            this.onQuality('original', { originalPending: false, originalFailed: false });
          });
        })
        .catch((error) => {
          if (seq !== this.loadSeq) return;
          if (error && error.retryHost) slowOriginalHosts.add(host);
          this._tryOriginal(seq, index + 1, previewFailed);
        });
    }

    _renderOriginalProgress(seq, attempt, progress) {
      if (seq !== this.loadSeq) return;
      const phase = (progress && progress.phase) || 'downloading';
      const loaded = (progress && progress.loaded) || 0;
      const total = (progress && progress.total) || 0;
      const force = Boolean(progress && progress.force);
      const { index, totalCount, host, useHud } = attempt;

      if (phase === 'downloading' && !force) {
        const now = Date.now();
        if (attempt.lastPaint && now - attempt.lastPaint < PROGRESS_PAINT_INTERVAL_MS) return;
        attempt.lastPaint = now;
      }

      const textHud = index === 0 ? '原图加载中' : '备用线路加载中';
      const textBlocking = index === 0 ? '正在加载原图…' : '正在切换备用原图线路…';

      if (phase === 'connecting') {
        const meta = `正在连接 ${host} · 线路 ${index + 1} / ${totalCount}`;
        if (useHud) this._setHud(true, { text: textHud, percent: '…', meta, indeterminate: true });
        else this._setBlocking(true, { text: textBlocking, meta, indeterminate: true });
        return;
      }

      const hasTotal = total > 0;
      const percent = hasTotal ? Math.min(100, Math.floor((loaded / total) * 100)) : 0;
      const loadedText = formatBytes(loaded);
      const totalText = formatBytes(total);
      const route = `线路 ${index + 1} / ${totalCount}`;

      if (useHud) {
        this._setHud(true, {
          text: textHud,
          percent: hasTotal ? `${percent}%` : '…',
          meta: hasTotal ? `${loadedText} / ${totalText} · ${route}` : `已加载 ${loadedText} · ${route}`,
          loaded,
          total,
          indeterminate: !hasTotal,
        });
      } else {
        const sizeText = hasTotal ? `${loadedText} / ${totalText}` : `已加载 ${loadedText}`;
        this._setBlocking(true, {
          text: textBlocking,
          meta: `${hasTotal ? `${percent}% · ` : ''}${sizeText} · ${route}`,
          loaded,
          total,
          indeterminate: !hasTotal,
        });
      }
    }

    _fetchOriginal(seq, url, onProgress) {
      return new Promise((resolve, reject) => {
        const controller = new AbortController();
        this.abortController = controller;
        let finished = false;
        let stallTimer = null;
        let totalTimer = null;

        const cleanup = () => {
          if (stallTimer) {
            clearTimeout(stallTimer);
            stallTimer = null;
          }
          if (totalTimer) {
            clearTimeout(totalTimer);
            totalTimer = null;
          }
          if (this.abortController === controller) this.abortController = null;
        };

        const abort = () => {
          try { controller.abort(); } catch (_error) { /* ignore */ }
        };

        const fail = (message, retryHost) => {
          if (finished) return;
          finished = true;
          cleanup();
          const error = new Error(message);
          error.retryHost = Boolean(retryHost);
          reject(error);
        };

        const armStall = (ms) => {
          if (stallTimer) clearTimeout(stallTimer);
          stallTimer = setTimeout(() => {
            abort();
            fail('timeout', true);
          }, ms);
        };

        const isCancelled = () => seq !== this.loadSeq;
        const guard = () => {
          if (!isCancelled()) return;
          const error = new Error('cancelled');
          error.cancelled = true;
          throw error;
        };

        totalTimer = setTimeout(() => {
          abort();
          fail('timeout', true);
        }, ORIGINAL_TOTAL_TIMEOUT_MS);
        armStall(ORIGINAL_CONNECT_TIMEOUT_MS);
        onProgress({ phase: 'connecting', loaded: 0, total: 0 });

        (async () => {
          let response;
          try {
            response = await fetch(url, {
              signal: controller.signal,
              credentials: 'omit',
              mode: 'cors',
              cache: 'force-cache',
            });
          } catch (error) {
            if (finished) return;
            if (isCancelled()) {
              fail('cancelled', false);
              return;
            }
            fail((error && error.message) || 'network error', true);
            return;
          }

          if (finished) return;
          if (isCancelled()) {
            fail('cancelled', false);
            return;
          }
          if (!response.ok) {
            fail(`HTTP ${response.status}`, false);
            return;
          }

          const contentType = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
          if (!contentType.startsWith('image/')) {
            fail('not an image', false);
            return;
          }

          let total = Number(response.headers.get('content-length')) || 0;
          let loaded = 0;
          armStall(ORIGINAL_STALL_TIMEOUT_MS);
          const paint = (force) => onProgress({ phase: 'downloading', loaded, total, force: Boolean(force) });

          try {
            let blob;
            if (response.body && typeof response.body.getReader === 'function') {
              const reader = response.body.getReader();
              const chunks = [];
              while (true) {
                const step = await reader.read();
                guard();
                if (step.done) break;
                const chunk = step.value;
                if (chunk && chunk.byteLength) {
                  chunks.push(chunk);
                  loaded += chunk.byteLength;
                  armStall(ORIGINAL_STALL_TIMEOUT_MS);
                  paint(false);
                }
              }
              blob = new Blob(chunks, { type: contentType || 'image/png' });
              if (!total) total = blob.size;
              loaded = blob.size;
              paint(true);
            } else {
              blob = await response.blob();
              guard();
              loaded = blob.size;
              if (!total) total = blob.size;
              paint(true);
            }

            if (finished) return;
            if (!blob || blob.size < 256 || !/^image\//i.test(blob.type || '')) {
              fail('empty image', false);
              return;
            }
            finished = true;
            cleanup();
            resolve(blob);
          } catch (error) {
            if (finished) return;
            if (error && error.cancelled) {
              fail('cancelled', false);
              return;
            }
            if (isCancelled()) {
              fail('cancelled', false);
              return;
            }
            fail((error && error.message) || 'stream error', true);
          }
        })();
      });
    }

    async _displayBlob(seq, blob, url) {
      const objectUrl = URL.createObjectURL(blob);
      let decoded = false;
      try {
        decoded = await new Promise((resolve) => {
          const pre = new Image();
          let done = false;
          const timer = setTimeout(() => {
            if (done) return;
            done = true;
            resolve(false);
          }, 9000);
          pre.onload = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve(true);
          };
          pre.onerror = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve(false);
          };
          pre.src = objectUrl;
        });
      } catch (_error) {
        decoded = false;
      }

      if (seq !== this.loadSeq || !decoded) {
        try { URL.revokeObjectURL(objectUrl); } catch (_error) { /* ignore */ }
        return false;
      }

      // 解码成功后才交给缓存；同一张图重复进入时复用已有条目并释放本次临时 objectURL。
      const entry = putCachedOriginal(this.currentItem, blob, objectUrl);
      if (entry.transient) this.transientObjectUrl = entry.objectUrl;
      const displayUrl = entry.objectUrl;

      const previous = {
        hasImage: this.hasImage,
        zoom: this.zoom,
        panX: this.panX,
        panY: this.panY,
      };
      this.img.classList.add('is-visible');
      this.img.src = displayUrl;
      try { await this.img.decode(); } catch (_error) { /* ignore */ }
      if (seq !== this.loadSeq) return false;

      this.hasImage = true;
      this.currentUrl = url;
      this._computeBaseScale();
      if (previous.hasImage) {
        this.zoom = previous.zoom;
        this.panX = previous.panX;
        this.panY = previous.panY;
      } else {
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
      }
      this._clampPan();
      this._apply();
      this._updateZoomUI();
      return true;
    }

    _onOriginalFailed(seq, previewFailed) {
      if (seq !== this.loadSeq) return;
      this._setHud(false);
      this._setBlocking(false);
      if (this.previewLoaded) {
        this.originalFailed = true;
        this._setControlsEnabled(true);
        this.onQuality(this._qualityFor(this.previewUrlShown), {
          originalPending: false,
          originalFailed: true,
        });
        return;
      }
      this._fail(seq);
    }

    _fail(seq) {
      if (seq !== this.loadSeq) return;
      this.hasImage = false;
      this._setHud(false);
      this._setBlocking(false);
      this._setControlsEnabled(false);
      this.img.classList.remove('is-visible');
      this.onError(this.currentItem);
    }

    fit() {
      if (!this.hasImage) return;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this._apply();
      this._updateZoomUI();
    }

    actual() {
      if (!this.hasImage) return;
      this.zoom = 1 / (this.baseFitScale || 1);
      this.panX = 0;
      this.panY = 0;
      this._apply();
      this._updateZoomUI();
    }

    zoomAt(factor, anchor) {
      if (!this.hasImage) return;
      const oldZoom = this.zoom;
      const limits = this._limits();
      const newZoom = Math.min(limits.maxZoom, Math.max(limits.minZoom, oldZoom * factor));
      if (Math.abs(newZoom - oldZoom) < 0.0005) return;

      const point = anchor || { x: 0, y: 0 };
      const qx = (point.x - this.panX) / oldZoom;
      const qy = (point.y - this.panY) / oldZoom;
      this.zoom = newZoom;
      this.panX = point.x - newZoom * qx;
      this.panY = point.y - newZoom * qy;
      this._clampPan();
      this._apply();
      this._updateZoomUI();
    }
  }

  // ───────────────────────── 界面模板 ─────────────────────────

  function zoomBarHtml(barId, labelId) {
    return `
      <div class="zoom-bar is-disabled" id="${barId}">
        <button type="button" data-act="zoom-out" title="缩小" aria-label="缩小">${ICONS.minus}</button>
        <button type="button" class="zoom-value" data-act="fit" title="点击适应窗口" aria-label="当前缩放，点击适应窗口"><span id="${labelId}">100%</span></button>
        <button type="button" data-act="zoom-in" title="放大" aria-label="放大">${ICONS.plus}</button>
        <span class="zoom-divider"></span>
        <button type="button" class="text-btn" data-act="fit" title="适应窗口">适应</button>
        <button type="button" class="text-btn" data-act="actual" title="实际像素 100%">1:1</button>
      </div>`;
  }

  const TEMPLATE = `
    <div class="xhs-ext">
    <button class="toggle-pill" id="togglePill" type="button" role="switch" aria-checked="false" aria-label="打开小红书原图提取器" hidden>
      <span class="toggle-icon">${ICONS.logo}</span>
      <span class="toggle-label">原图提取</span>
      <span class="toggle-switch"><span class="toggle-knob"></span></span>
    </button>

    <div class="overlay" id="overlay" hidden>
      <section class="panel" id="panel" role="dialog" aria-modal="true" aria-label="小红书笔记原图提取器" tabindex="-1">
        <header class="panel-head">
          <div class="brand">
            <span class="brand-mark">${ICONS.logo}</span>
            <div class="brand-text">
              <strong>小红书原图提取器</strong>
              <span>无损原图 · 批量下载</span>
            </div>
          </div>
          <div class="head-note">
            <span class="head-title" id="headTitle"></span>
            <span class="head-author" id="headAuthor"></span>
          </div>
          <div class="head-actions">
            <button class="icon-btn" id="refreshBtn" type="button" title="重新提取" aria-label="重新提取">${ICONS.refresh}</button>
            <button class="icon-btn close" id="closeBtn" type="button" title="关闭" aria-label="关闭">${ICONS.close}</button>
          </div>
        </header>

        <div class="panel-body">
          <div class="stage-col">
            <div class="stage is-empty" id="mainStage">
              <div class="stage-viewport" id="mainViewport">
                <img class="stage-img" id="mainImg" alt="原图预览" draggable="false">
              </div>

              <div class="stage-top">
                <div class="stage-info">
                  <span class="pill counter" id="mainCounter">0 / 0</span>
                  <span class="pill quality" id="qualityBadge">加载中</span>
                </div>
                <div class="stage-actions">
                  <button class="action-btn primary" id="copyImageBtn" type="button" title="复制当前原图到剪贴板">${ICONS.copy}<span>复制图片</span></button>
                  <button class="action-btn" id="copyLinkBtn" type="button" title="复制当前原图链接">${ICONS.link}<span>复制链接</span></button>
                  <button class="action-btn" id="downloadOneBtn" type="button" title="下载当前原图">${ICONS.download}<span>下载原图</span></button>
                  <button class="action-btn icon-only" id="fullscreenBtn" type="button" title="全屏预览" aria-label="全屏预览">${ICONS.expand}</button>
                </div>
              </div>

              <div class="stage-loading" id="mainLoading">
                <span class="spinner"></span>
                <span id="mainLoadingText">正在加载原图…</span>
                <div class="load-track is-indeterminate" id="mainLoadTrack"><i id="mainLoadBar"></i></div>
                <span class="load-meta" id="mainLoadMeta"></span>
              </div>

              <div class="stage-empty" id="mainEmpty" hidden>
                <div class="empty-icon">${ICONS.imageOff}</div>
                <strong id="emptyTitle">暂未识别到这篇笔记的原图</strong>
                <p id="emptyDesc">请确认笔记已加载完成，或点击下方按钮重新提取</p>
                <button class="btn-primary" id="emptyRetryBtn" type="button">重新提取</button>
              </div>

              <div class="stage-error" id="mainError" hidden>
                <div class="empty-icon">${ICONS.alert}</div>
                <strong>这张原图加载失败</strong>
                <p>网络波动或图片地址已失效，可以重新加载或切换其他图片</p>
                <button class="btn-primary" id="errorRetryBtn" type="button">重新加载</button>
              </div>

              <div class="load-hud" id="mainHud" hidden>
                <div class="hud-row">
                  <span class="hud-dot"></span>
                  <span id="mainHudText">原图加载中</span>
                  <span class="hud-percent" id="mainHudPercent">…</span>
                </div>
                <div class="load-track" id="mainHudTrack"><i id="mainHudBar"></i></div>
                <span class="load-meta" id="mainHudMeta"></span>
              </div>

              ${zoomBarHtml('mainZoomBar', 'mainZoomValue')}

              <button class="nav-arrow prev" id="mainPrev" type="button" title="上一张" aria-label="上一张" hidden>${ICONS.chevronLeft}</button>
              <button class="nav-arrow next" id="mainNext" type="button" title="下一张" aria-label="下一张" hidden>${ICONS.chevronRight}</button>
            </div>
            <div class="stage-hint">滚轮缩放 · 按住拖动 · 双击切换 1:1</div>
          </div>

          <aside class="side-col">
            <div class="side-head">
              <div class="side-title-row">
                <strong>全部图片</strong>
                <span class="count-chip" id="countChip">0 张</span>
              </div>
              <label class="select-all">
                <input type="checkbox" id="selectAll">
                <span>全选</span>
              </label>
            </div>
            <div class="img-list" id="imgList"></div>
            <div class="side-foot">
              <button class="btn-primary" id="downloadSelectedBtn" type="button">
                ${ICONS.download}
                <span class="btn-spinner" id="downloadSpinner" hidden></span>
                <span id="downloadSelectedLabel">下载所选</span>
              </button>
              <button class="btn-ghost" id="copySelectedLinksBtn" type="button">
                ${ICONS.link}
                <span>复制所选链接</span>
              </button>
            </div>
          </aside>
        </div>
      </section>
    </div>

    <div class="lightbox" id="lightbox" hidden role="dialog" aria-modal="true" aria-label="全屏原图预览">
      <div class="lb-top">
        <div class="lb-info">
          <span class="pill counter" id="lbCounter">0 / 0</span>
          <span class="lb-title" id="lbTitle"></span>
        </div>
        <div class="lb-actions">
          <button class="action-btn primary" id="lbCopyImageBtn" type="button" title="复制当前原图到剪贴板">${ICONS.copy}<span>复制图片</span></button>
          <button class="action-btn" id="lbDownloadBtn" type="button" title="下载当前原图">${ICONS.download}<span>下载原图</span></button>
          <button class="action-btn icon-only" id="lbCloseBtn" type="button" title="退出全屏预览" aria-label="退出全屏预览">${ICONS.close}</button>
        </div>
      </div>
      <div class="lb-stage">
        <div class="lb-viewport" id="lbViewport">
          <img class="stage-img" id="lbImg" alt="全屏原图预览" draggable="false">
        </div>
        <div class="stage-loading" id="lbLoading">
          <span class="spinner"></span>
          <span id="lbLoadingText">正在加载原图…</span>
          <div class="load-track is-indeterminate" id="lbLoadTrack"><i id="lbLoadBar"></i></div>
          <span class="load-meta" id="lbLoadMeta"></span>
        </div>
        <div class="load-hud" id="lbHud" hidden>
          <div class="hud-row">
            <span class="hud-dot"></span>
            <span id="lbHudText">原图加载中</span>
            <span class="hud-percent" id="lbHudPercent">…</span>
          </div>
          <div class="load-track" id="lbHudTrack"><i id="lbHudBar"></i></div>
          <span class="load-meta" id="lbHudMeta"></span>
        </div>
        <div class="stage-error" id="lbError" hidden>
          <div class="empty-icon">${ICONS.alert}</div>
          <strong>这张原图加载失败</strong>
          <p>网络波动或图片地址已失效，可以重新加载或切换其他图片</p>
          <button class="btn-primary" id="lbErrorRetryBtn" type="button">重新加载</button>
        </div>
        <button class="nav-arrow prev" id="lbPrev" type="button" title="上一张" aria-label="上一张">${ICONS.chevronLeft}</button>
        <button class="nav-arrow next" id="lbNext" type="button" title="下一张" aria-label="下一张">${ICONS.chevronRight}</button>
      </div>
      <div class="lb-bottom">
        <span class="zoom-hint">滚轮缩放 · 拖动平移 · 双击切换 1:1</span>
        ${zoomBarHtml('lbZoomBar', 'lbZoomValue')}
        <span class="zoom-hint right">← / → 切换图片 · Esc 退出</span>
      </div>
    </div>

    <div class="toast-wrap" id="toastWrap" aria-live="polite"></div>
    </div>
  `;

  // ───────────────────────── 挂载与状态 ─────────────────────────

  let host = null;
  let shadow = null;
  let refs = null;
  let mainViewer = null;
  let lbViewer = null;
  let hostObserver = null;

  const state = {
    open: false,
    loading: false,
    refreshing: false,
    lightboxOpen: false,
    toggleVisible: false,
    note: { title: '', author: '', noteId: '' },
    images: [],
    selected: new Set(),
    rowEls: [],
    current: 0,
    downloading: false,
    download: { done: 0, total: 0 },
    copying: false,
    lastHrefKey: '',
    lastFocus: null,
  };

  let extractionSeq = 0;

  function applyShadowStyles(targetShadow) {
    const css = window.__XHS_EXT_STYLES__ || '';
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      targetShadow.adoptedStyleSheets = [sheet];
    } catch (_error) {
      const style = document.createElement('style');
      style.textContent = css;
      targetShadow.appendChild(style);
    }
  }

  function boot() {
    host = document.createElement('div');
    host.id = 'xhs-original-extractor-host';
    host.style.position = 'fixed';
    host.style.top = '0';
    host.style.left = '0';
    host.style.width = '0';
    host.style.height = '0';
    host.style.zIndex = '2147483647';
    host.style.pointerEvents = 'none';

    shadow = host.attachShadow({ mode: 'open' });
    applyShadowStyles(shadow);
    shadow.innerHTML = TEMPLATE;

    refs = {};
    [
      'togglePill', 'overlay', 'panel', 'refreshBtn', 'closeBtn', 'headTitle', 'headAuthor',
      'mainStage', 'mainViewport', 'mainImg', 'mainCounter', 'qualityBadge', 'copyImageBtn', 'copyLinkBtn',
      'downloadOneBtn', 'fullscreenBtn', 'mainLoading', 'mainLoadingText', 'mainLoadTrack', 'mainLoadBar', 'mainLoadMeta',
      'mainHud', 'mainHudText', 'mainHudPercent', 'mainHudTrack', 'mainHudBar', 'mainHudMeta',
      'mainEmpty', 'emptyTitle', 'emptyDesc', 'emptyRetryBtn', 'mainError', 'errorRetryBtn',
      'mainZoomBar', 'mainZoomValue', 'mainPrev', 'mainNext',
      'countChip', 'selectAll', 'imgList', 'downloadSelectedBtn', 'downloadSpinner', 'downloadSelectedLabel',
      'copySelectedLinksBtn', 'lightbox', 'lbCounter', 'lbTitle', 'lbCopyImageBtn', 'lbDownloadBtn', 'lbCloseBtn',
      'lbViewport', 'lbImg', 'lbLoading', 'lbLoadingText', 'lbLoadTrack', 'lbLoadBar', 'lbLoadMeta',
      'lbHud', 'lbHudText', 'lbHudPercent', 'lbHudTrack', 'lbHudBar', 'lbHudMeta',
      'lbError', 'lbErrorRetryBtn', 'lbZoomBar', 'lbZoomValue', 'lbPrev', 'lbNext', 'toastWrap',
    ].forEach((id) => {
      refs[id] = shadow.getElementById(id);
    });

    mainViewer = new Viewer({
      viewport: refs.mainViewport,
      img: refs.mainImg,
      zoomLabel: refs.mainZoomValue,
      zoomBar: refs.mainZoomBar,
      ui: {
        loading: refs.mainLoading,
        loadingText: refs.mainLoadingText,
        loadingTrack: refs.mainLoadTrack,
        loadingBar: refs.mainLoadBar,
        loadingMeta: refs.mainLoadMeta,
        hud: refs.mainHud,
        hudText: refs.mainHudText,
        hudPercent: refs.mainHudPercent,
        hudTrack: refs.mainHudTrack,
        hudBar: refs.mainHudBar,
        hudMeta: refs.mainHudMeta,
      },
      onStart: () => {
        refs.mainError.hidden = true;
        setQualityBadge('loading');
      },
      onQuality: (kind, info) => setQualityBadge(kind, info),
      onError: () => {
        setQualityBadge('error');
        refs.mainError.hidden = false;
      },
    });

    lbViewer = new Viewer({
      viewport: refs.lbViewport,
      img: refs.lbImg,
      zoomLabel: refs.lbZoomValue,
      zoomBar: refs.lbZoomBar,
      ui: {
        loading: refs.lbLoading,
        loadingText: refs.lbLoadingText,
        loadingTrack: refs.lbLoadTrack,
        loadingBar: refs.lbLoadBar,
        loadingMeta: refs.lbLoadMeta,
        hud: refs.lbHud,
        hudText: refs.lbHudText,
        hudPercent: refs.lbHudPercent,
        hudTrack: refs.lbHudTrack,
        hudBar: refs.lbHudBar,
        hudMeta: refs.lbHudMeta,
      },
      onStart: () => {
        refs.lbError.hidden = true;
      },
      onQuality: () => {},
      onError: () => {
        refs.lbError.hidden = false;
        toast('这张原图加载失败，可以重新加载或切换其他图片', 'error');
      },
    });

    bindEvents();

    const mountTarget = document.documentElement || document.body;
    if (mountTarget) mountTarget.appendChild(host);

    // 页面可能重绘 DOM，定时确认宿主节点仍挂在文档上。
    hostObserver = new MutationObserver(() => {
      if (host && !host.isConnected) {
        const target = document.documentElement || document.body;
        if (target) target.appendChild(host);
      }
    });
    if (document.documentElement) {
      hostObserver.observe(document.documentElement, { childList: true });
    }

    syncPage();
    setInterval(syncPage, PAGE_SYNC_INTERVAL_MS);
    window.addEventListener('popstate', syncPage);
    window.addEventListener('hashchange', syncPage);
  }

  // ───────────────────────── 页面同步 ─────────────────────────

  function isNoteUrl() {
    const path = location.pathname || '';
    return /^\/(?:explore|discovery\/item|search_result)\/[0-9a-f]{24}(?:\/|$)/i.test(path)
      || /^\/user\/profile\/[0-9a-f]+\/[0-9a-f]{24}(?:\/|$)/i.test(path);
  }

  function hasVisibleNoteDom() {
    const selectors = [
      '#detail-title',
      '#noteContainer .swiper-slide',
      '.note-detail-container .swiper-slide',
      '.note-detail-mask .note-detail-slider',
      '.note-detail-mask .note-slider',
      '.note-detail-mask .media-container',
      '[data-note-detail-slider]',
    ];
    for (let i = 0; i < selectors.length; i += 1) {
      const nodes = document.querySelectorAll(selectors[i]);
      for (let j = 0; j < nodes.length; j += 1) {
        if (nodes[j].getClientRects().length > 0) return true;
      }
    }
    return false;
  }

  function shouldShowToggle() {
    try {
      return isNoteUrl() || hasVisibleNoteDom();
    } catch (_error) {
      return false;
    }
  }

  function currentHrefKey() {
    return `${location.pathname}|${noteIdFromUrl()}`;
  }

  function syncPage() {
    if (!host) return;

    if (!host.isConnected) {
      const target = document.documentElement || document.body;
      if (target) target.appendChild(host);
    }

    const visible = shouldShowToggle();
    if (visible !== state.toggleVisible) {
      state.toggleVisible = visible;
      refs.togglePill.hidden = !visible || state.open;
      if (!visible && state.open) closePanel();
    }

    if (state.open) {
      const key = currentHrefKey();
      if (key !== state.lastHrefKey) {
        state.lastHrefKey = key;
        if (!visible) {
          closePanel();
          return;
        }
        // 单页路由切换到了另一篇笔记：重置面板并重新提取。
        resetPanelToLoading();
        runExtraction({});
      }
    }
  }

  // ───────────────────────── 提示 ─────────────────────────

  function toast(message, type = 'info', duration = 2400) {
    if (!refs || !refs.toastWrap) return;
    const node = document.createElement('div');
    node.className = `toast ${type}`;
    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    const text = document.createElement('span');
    text.textContent = message;
    node.append(dot, text);
    refs.toastWrap.appendChild(node);
    while (refs.toastWrap.children.length > 3) refs.toastWrap.firstElementChild.remove();
    setTimeout(() => {
      node.classList.add('is-leaving');
      setTimeout(() => node.remove(), 230);
    }, duration);
  }

  // ───────────────────────── 渲染 ─────────────────────────

  function getCurrentItem() {
    return state.images[state.current] || null;
  }

  function setQualityBadge(kind, info = {}) {
    if (!refs || !refs.qualityBadge) return;
    const badge = refs.qualityBadge;
    badge.textContent = QUALITY_TEXT[kind] || QUALITY_TEXT.default;
    badge.classList.toggle('is-fallback', kind !== 'original' && kind !== 'loading');
    if (kind === 'original') badge.title = '当前显示无损 PNG 原图';
    else if (kind === 'loading') badge.title = '正在加载图片';
    else if (info.originalFailed) badge.title = '原图线路加载超时或不可用，当前显示默认图；可点击重新提取后再试';
    else if (info.originalPending) badge.title = '已显示默认图，正在后台加载无损原图';
    else badge.title = '';
  }

  function renderNoteMeta() {
    const hasLoading = state.loading && !state.images.length;
    refs.headTitle.textContent = state.note.title || (hasLoading ? '正在读取笔记…' : '未命名笔记');
    refs.headAuthor.textContent = state.note.author ? `@${state.note.author}` : '';
    refs.headAuthor.hidden = !state.note.author;
    refs.lbTitle.textContent = state.note.title || '未命名笔记';
  }

  function renderSkeletons() {
    refs.imgList.textContent = '';
    for (let i = 0; i < 5; i += 1) {
      const row = document.createElement('div');
      row.className = 'item skeleton';
      row.innerHTML = '<span class="sk sk-check"></span><span class="sk sk-thumb"></span><span class="sk-lines"><span class="sk sk-line"></span><span class="sk sk-line short"></span></span>';
      refs.imgList.appendChild(row);
    }
  }

  function renderList() {
    refs.imgList.textContent = '';
    state.rowEls = [];

    if (state.loading && !state.images.length) {
      renderSkeletons();
      return;
    }

    if (!state.images.length) {
      const empty = document.createElement('div');
      empty.className = 'list-empty';
      const strong = document.createElement('strong');
      strong.textContent = '暂无图片';
      const span = document.createElement('span');
      span.textContent = '笔记加载完成后会显示在这里';
      empty.append(strong, span);
      refs.imgList.appendChild(empty);
      return;
    }

    state.images.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'item';
      row.dataset.index = String(index);

      const check = document.createElement('input');
      check.type = 'checkbox';
      check.className = 'item-check';
      check.checked = state.selected.has(item.key);
      check.setAttribute('aria-label', `选择第 ${index + 1} 张图片`);
      check.addEventListener('change', () => {
        if (check.checked) state.selected.add(item.key);
        else state.selected.delete(item.key);
        updateSelectionUI();
      });

      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'item-main';
      main.title = `预览第 ${index + 1} 张原图`;
      main.setAttribute('aria-label', `预览第 ${index + 1} 张图片`);
      main.addEventListener('click', () => goTo(index));

      const thumbWrap = document.createElement('span');
      thumbWrap.className = 'thumb-wrap';
      thumbWrap.dataset.fallback = pad2(index + 1);

      const thumb = document.createElement('img');
      thumb.alt = '';
      thumb.loading = 'lazy';
      thumb.decoding = 'async';
      thumb.draggable = false;
      thumb.addEventListener('error', () => {
        if (!thumb.dataset.retried && item.originalUrl && thumb.src !== item.originalUrl) {
          thumb.dataset.retried = '1';
          thumb.src = item.originalUrl;
          return;
        }
        thumbWrap.classList.add('is-broken');
      });
      thumb.src = item.thumbUrl || item.previewUrl || item.originalUrl;
      thumbWrap.appendChild(thumb);

      const meta = document.createElement('span');
      meta.className = 'thumb-meta';
      const name = document.createElement('span');
      name.className = 'thumb-name';
      name.textContent = `${item.hasOriginal ? '原图' : '图片'} ${pad2(index + 1)}`;
      const sub = document.createElement('span');
      sub.className = 'thumb-sub';
      sub.textContent = item.width && item.height ? `${item.width} × ${item.height}` : (item.hasOriginal ? 'PNG 无损' : '默认画质');
      meta.append(name, sub);
      main.append(thumbWrap, meta);

      row.append(check, main);
      refs.imgList.appendChild(row);
      state.rowEls.push(row);
    });
  }

  function updateCounts() {
    refs.countChip.textContent = `${state.images.length} 张`;
  }

  function updateCurrentMeta() {
    const total = state.images.length;
    const item = getCurrentItem();
    refs.mainCounter.textContent = item ? `${state.current + 1} / ${total}` : `0 / ${total}`;
    refs.lbCounter.textContent = item ? `${state.current + 1} / ${total}` : `0 / ${total}`;
    const many = total > 1;
    refs.mainPrev.hidden = !many;
    refs.mainNext.hidden = !many;
    refs.lbPrev.hidden = !many;
    refs.lbNext.hidden = !many;
  }

  function ensureRowVisible(row) {
    const list = refs.imgList;
    if (!list || !row) return;
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    if (!listRect.width || !listRect.height) return;
    const horizontal = window.getComputedStyle(list).flexDirection === 'row';
    if (horizontal) {
      if (rowRect.left < listRect.left) list.scrollLeft -= (listRect.left - rowRect.left) + 10;
      else if (rowRect.right > listRect.right) list.scrollLeft += (rowRect.right - listRect.right) + 10;
    } else if (rowRect.top < listRect.top) {
      list.scrollTop -= (listRect.top - rowRect.top) + 6;
    } else if (rowRect.bottom > listRect.bottom) {
      list.scrollTop += (rowRect.bottom - listRect.bottom) + 6;
    }
  }

  function updateActiveRow(scroll) {
    state.rowEls.forEach((row, index) => {
      const active = index === state.current;
      row.classList.toggle('is-active', active);
      if (active && scroll) ensureRowVisible(row);
    });
  }

  function updateActionButtons() {
    const hasItem = Boolean(getCurrentItem());
    refs.copyImageBtn.disabled = !hasItem || state.copying;
    refs.lbCopyImageBtn.disabled = !hasItem || state.copying;
    refs.copyLinkBtn.disabled = !hasItem;
    refs.downloadOneBtn.disabled = !hasItem || state.downloading;
    refs.lbDownloadBtn.disabled = !hasItem || state.downloading;
    refs.fullscreenBtn.disabled = !hasItem;
    refs.refreshBtn.disabled = state.loading;
    refs.refreshBtn.classList.toggle('is-spinning', Boolean(state.loading));
    updateSelectionUI();
  }

  function updateSelectionUI() {
    const total = state.images.length;
    const selectedCount = state.selected.size;

    refs.selectAll.disabled = total === 0;
    refs.selectAll.checked = total > 0 && selectedCount === total;
    refs.selectAll.indeterminate = selectedCount > 0 && selectedCount < total;

    const busy = state.downloading;
    refs.downloadSelectedBtn.disabled = total === 0 || selectedCount === 0 || busy;
    refs.downloadSelectedBtn.classList.toggle('is-busy', busy);
    refs.downloadSpinner.hidden = !busy;
    if (busy) {
      refs.downloadSelectedLabel.textContent = `正在下载 ${state.download.done} / ${state.download.total}`;
    } else if (selectedCount > 0) {
      refs.downloadSelectedLabel.textContent = `下载所选 ${selectedCount} 张`;
    } else {
      refs.downloadSelectedLabel.textContent = total ? '请先选择图片' : '下载所选';
    }
    refs.copySelectedLinksBtn.disabled = total === 0 || selectedCount === 0;

    state.rowEls.forEach((row, index) => {
      const item = state.images[index];
      if (!item) return;
      const isSelected = state.selected.has(item.key);
      row.classList.toggle('is-selected', isSelected);
      const checkbox = row.querySelector('.item-check');
      if (checkbox && checkbox.checked !== isSelected) checkbox.checked = isSelected;
    });
  }

  // ───────────────────────── 展示状态切换 ─────────────────────────

  function resetPanelToLoading() {
    extractionSeq += 1;
    state.note = { title: '', author: '', noteId: '' };
    state.images = [];
    state.selected = new Set();
    state.rowEls = [];
    state.current = 0;
    state.copying = false;
    state.refreshing = false;
    state.loading = true;
    state.lastHrefKey = currentHrefKey();
    if (state.lightboxOpen) closeLightbox({ fromPanelClose: true });
    setLoadingUI();
  }

  function setLoadingUI() {
    state.loading = true;
    renderNoteMeta();
    renderList();
    updateCounts();
    updateCurrentMeta();
    updateSelectionUI();

    refs.mainStage.classList.add('is-empty');
    refs.mainEmpty.hidden = true;
    refs.mainError.hidden = true;
    mainViewer.clear();
    refs.mainLoadingText.textContent = '正在解析笔记原图…';
    refs.mainLoadMeta.textContent = '';
    refs.mainLoadTrack.classList.add('is-indeterminate');
    refs.mainLoadBar.style.width = '';
    refs.mainLoading.hidden = false;
    refs.mainHud.hidden = true;
    refs.qualityBadge.textContent = '解析中';
    refs.qualityBadge.classList.remove('is-fallback');
    refs.qualityBadge.title = '正在读取笔记数据';
    refs.mainCounter.textContent = '0 / 0';
    updateActionButtons();
  }

  function showEmptyState() {
    refs.mainStage.classList.add('is-empty');
    refs.mainEmpty.hidden = false;
    refs.mainError.hidden = true;
    refs.mainLoading.hidden = true;
    refs.mainHud.hidden = true;
    refs.mainImg.classList.remove('is-visible');
    setQualityBadge('none');
    refs.mainCounter.textContent = '0 / 0';
    refs.mainPrev.hidden = true;
    refs.mainNext.hidden = true;
    updateSelectionUI();
    updateActionButtons();
  }

  function applyExtraction(result, options = {}) {
    const previousKey = getCurrentItem() ? getCurrentItem().key : '';
    const previousNoteId = state.note.noteId;

    state.note = {
      title: (result && result.title) || '未命名笔记',
      author: (result && result.author) || '',
      noteId: (result && result.noteId) || '',
    };
    state.images = result && Array.isArray(result.images) ? result.images : [];
    state.selected = new Set(state.images.map((item) => item.key));
    state.loading = false;
    state.refreshing = false;
    state.lastHrefKey = currentHrefKey();

    if (options.preserveCurrent && previousKey && previousNoteId === state.note.noteId && state.images.length) {
      const found = state.images.findIndex((item) => item.key === previousKey);
      state.current = found >= 0 ? found : 0;
    } else {
      state.current = 0;
    }

    if (state.lightboxOpen && !state.images.length) closeLightbox({ fromPanelClose: true });

    renderNoteMeta();
    renderList();
    updateCounts();
    updateCurrentMeta();

    if (state.images.length) {
      refs.mainStage.classList.remove('is-empty');
      refs.mainEmpty.hidden = true;
      refs.mainError.hidden = true;
      updateSelectionUI();
      updateActionButtons();
      goTo(state.current, { forceReload: true, scroll: false });
    } else {
      mainViewer.clear();
      showEmptyState();
    }
  }

  function goTo(index, options = {}) {
    const total = state.images.length;
    if (!total) return;
    const next = ((index % total) + total) % total;
    const item = state.images[next];
    const changed = next !== state.current || options.forceReload || !mainViewer.hasImage;

    state.current = next;
    updateCurrentMeta();
    updateActiveRow(options.scroll !== false);
    updateActionButtons();

    if (changed) {
      mainViewer.load(item);
      if (state.lightboxOpen) lbViewer.load(item);
    }
  }

  // ───────────────────────── 提取流程 ─────────────────────────

  /** 结果是否值得等待页面状态就绪后再重试。 */
  function needsStateRetry(result) {
    if (!result || !result.images || !result.images.length) return true;
    if (result.fromState || result.stateNoteFound) return false;
    // URL 已指向某篇笔记但状态里还没有它时，轮播 DOM 可能仍是上一页残留。
    return Boolean(result.noteId);
  }

  async function runExtraction(options = {}) {
    const seq = (extractionSeq += 1);
    state.loading = true;
    updateActionButtons();

    let result = await extractAll();
    if (seq !== extractionSeq || !state.open) return;

    // 笔记页刚打开或单页切换时数据可能尚未注入，短暂重试等待状态就绪；
    // 状态始终缺失时才接受轮播 DOM 兜底结果。
    if (needsStateRetry(result)) {
      const delays = [450, 850, 1300];
      for (let i = 0; i < delays.length; i += 1) {
        await sleep(delays[i]);
        if (seq !== extractionSeq || !state.open) return;
        result = await extractAll();
        if (!needsStateRetry(result)) break;
      }
    }
    if (seq !== extractionSeq || !state.open) return;

    state.loading = false;
    state.refreshing = false;

    if (result.images.length) {
      applyExtraction(result, { preserveCurrent: Boolean(options.keepCurrent) });
      if (options.manual && options.hadImages) toast(`已重新提取 ${result.images.length} 张原图`, 'success');
      return;
    }

    if (options.keepExisting && state.images.length) {
      updateActionButtons();
      toast('暂未提取到新的原图，已保留当前结果', 'info');
      return;
    }

    applyExtraction(result, {});
  }

  async function refreshExtraction(options = {}) {
    if (!state.open) return;
    if (options.manual && state.loading) return;
    if (state.loading) return;

    const hadImages = state.images.length > 0;
    if (hadImages) {
      state.loading = true;
      state.refreshing = true;
      updateActionButtons();
      await runExtraction({ manual: true, hadImages: true, keepExisting: true, keepCurrent: true });
    } else {
      setLoadingUI();
      await runExtraction({ manual: true, hadImages: false });
    }
  }

  function openPanel() {
    if (state.open) return;
    state.open = true;
    state.lastFocus = document.activeElement;
    setToggleVisual(true);
    refs.togglePill.hidden = true;
    refs.overlay.hidden = false;
    resetPanelToLoading();
    runExtraction({});
    requestAnimationFrame(() => {
      try {
        refs.closeBtn.focus({ preventScroll: true });
      } catch (_error) { /* ignore */ }
    });
  }

  function closePanel() {
    if (!state.open) return;
    state.open = false;
    extractionSeq += 1;
    state.loading = false;
    state.refreshing = false;
    closeLightbox({ fromPanelClose: true });
    refs.overlay.hidden = true;
    refs.lightbox.hidden = true;
    mainViewer.clear();
    lbViewer.clear();
    clearOriginalCache();
    state.images = [];
    state.selected = new Set();
    state.rowEls = [];
    state.current = 0;
    state.copying = false;
    refs.imgList.textContent = '';
    refs.countChip.textContent = '0 张';
    setToggleVisual(false);
    refs.togglePill.hidden = !state.toggleVisible;

    const focusTarget = state.lastFocus;
    state.lastFocus = null;
    if (focusTarget && focusTarget.isConnected && typeof focusTarget.focus === 'function') {
      try {
        focusTarget.focus({ preventScroll: true });
      } catch (_error) { /* ignore */ }
    }
  }

  function setToggleVisual(open) {
    refs.togglePill.setAttribute('aria-checked', open ? 'true' : 'false');
    refs.togglePill.setAttribute('aria-label', open ? '关闭小红书原图提取器' : '打开小红书原图提取器');
  }

  function openLightbox() {
    const item = getCurrentItem();
    if (!item || state.lightboxOpen) return;
    state.lightboxOpen = true;
    refs.lbError.hidden = true;
    refs.lightbox.hidden = false;
    updateCurrentMeta();
    requestAnimationFrame(() => {
      if (!state.lightboxOpen) return;
      lbViewer.load(item);
      try {
        refs.lbCloseBtn.focus({ preventScroll: true });
      } catch (_error) { /* ignore */ }
    });
  }

  function closeLightbox(options = {}) {
    if (!state.lightboxOpen) return;
    state.lightboxOpen = false;
    lbViewer.clear();
    refs.lightbox.hidden = true;
    if (!options.fromPanelClose) {
      try {
        refs.fullscreenBtn.focus({ preventScroll: true });
      } catch (_error) { /* ignore */ }
    }
  }

  // ───────────────────────── 复制与下载 ─────────────────────────

  /** 并发请求同一组候选地址，任意一个成功即返回并中止其余请求。 */
  function fetchFirstBlob(urls, timeoutMs) {
    const list = [...new Set((urls || []).filter(Boolean))].slice(0, 5);
    if (!list.length) return Promise.reject(new Error('no candidate'));
    const controllers = [];
    let settled = false;

    return new Promise((resolve, reject) => {
      let remaining = list.length;
      let lastError = null;

      list.forEach((url) => {
        const controller = new AbortController();
        controllers.push(controller);
        let attemptDone = false;
        const timer = setTimeout(() => {
          if (attemptDone || settled) return;
          attemptDone = true;
          try { controller.abort(); } catch (_error) { /* ignore */ }
          remaining -= 1;
          lastError = new Error('timeout');
          if (remaining <= 0 && !settled) {
            settled = true;
            reject(lastError);
          }
        }, timeoutMs);

        fetch(url, {
          signal: controller.signal,
          credentials: 'omit',
          mode: 'cors',
          cache: 'force-cache',
        }).then(async (response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const blob = await response.blob();
          if (!blob || !/^image\//i.test(blob.type || '') || blob.size < 512) throw new Error('invalid image');
          clearTimeout(timer);
          if (attemptDone || settled) return;
          attemptDone = true;
          settled = true;
          controllers.forEach((item) => {
            if (item !== controller) {
              try { item.abort(); } catch (_error) { /* ignore */ }
            }
          });
          resolve(blob);
        }).catch((error) => {
          clearTimeout(timer);
          if (attemptDone || settled) return;
          attemptDone = true;
          remaining -= 1;
          lastError = error;
          if (remaining <= 0 && !settled) {
            settled = true;
            reject(lastError);
          }
        });
      });
    });
  }

  /** 复制用：优先复用已加载的原图缓存；否则取无损原图，全部不可用时回退默认图/预览图。 */
  async function fetchImageBlob(item) {
    const cached = getCachedOriginal(item);
    if (cached) return { blob: cached.blob, isOriginal: true };
    const originalUrls = (item.originalUrls || []).slice(0, 5);
    if (originalUrls.length) {
      try {
        const blob = await fetchFirstBlob(originalUrls, 9000);
        return { blob, isOriginal: true };
      } catch (_error) { /* 回退默认图 */ }
    }
    const fallbackUrls = [item.defaultUrl, item.thumbUrl, item.previewUrl, ...(item.candidates || [])]
      .filter((url) => url && !originalUrls.includes(url));
    const blob = await fetchFirstBlob(fallbackUrls, 8000);
    return { blob, isOriginal: false };
  }

  async function ensurePngBlob(blob) {
    if (blob.type === 'image/png') return blob;
    const bitmap = await createImageBitmap(blob);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0);
      const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!png) throw new Error('png encode failed');
      return png;
    } finally {
      if (bitmap && typeof bitmap.close === 'function') bitmap.close();
    }
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_error) { /* fallback below */ }

    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      area.style.top = '0';
      area.style.opacity = '0';
      (document.body || document.documentElement).appendChild(area);
      area.focus();
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (_error) {
      return false;
    }
  }

  async function handleCopyImage() {
    const item = getCurrentItem();
    if (!item || state.copying) return;
    state.copying = true;
    updateActionButtons();
    try {
      const { blob, isOriginal } = await fetchImageBlob(item);
      const pngBlob = await ensurePngBlob(blob);
      if (!navigator.clipboard || typeof navigator.clipboard.write !== 'function' || typeof ClipboardItem === 'undefined') {
        throw new Error('clipboard unavailable');
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      toast(isOriginal ? '已复制原图到剪贴板' : '原图线路不可用，已复制默认图到剪贴板', 'success');
    } catch (_error) {
      toast('复制图片失败，可改用复制链接或下载原图', 'error', 3200);
    } finally {
      state.copying = false;
      updateActionButtons();
    }
  }

  async function handleCopyLink() {
    const item = getCurrentItem();
    if (!item) return;
    const link = item.originalUrl || item.previewUrl;
    const ok = await copyText(link);
    toast(ok ? '已复制原图链接' : '复制失败，请检查剪贴板权限', ok ? 'success' : 'error');
  }

  async function handleCopySelectedLinks() {
    const links = state.images
      .filter((item) => state.selected.has(item.key))
      .map((item) => item.originalUrl || item.previewUrl)
      .filter(Boolean);
    if (!links.length) {
      toast('请先选择需要复制的图片', 'info');
      return;
    }
    const ok = await copyText(links.join('\n'));
    toast(ok ? `已复制 ${links.length} 条原图链接` : '复制失败，请检查剪贴板权限', ok ? 'success' : 'error');
  }

  function buildSubfolder() {
    const title = sanitizeSegment(state.note.title || '未命名笔记', '未命名笔记', 36);
    const suffix = String(state.note.noteId || '').replace(/[^0-9a-z]/gi, '').slice(-6);
    return suffix ? `${title}_${suffix}` : title;
  }

  async function downloadItems(items) {
    const list = (items || []).filter(Boolean);
    if (!list.length) {
      toast('请先选择要下载的图片', 'info');
      return;
    }
    if (state.downloading) return;
    if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
      toast('下载服务不可用，请重新加载页面后再试', 'error');
      return;
    }

    state.downloading = true;
    state.download = { done: 0, total: list.length };
    updateActionButtons();

    const payload = {
      type: 'XHS_DOWNLOAD_BATCH',
      folder: DOWNLOAD_FOLDER,
      subfolder: buildSubfolder(),
      items: list.map((item) => ({
        position: item.index,
        candidates: item.candidates,
        originalUrl: item.originalUrl,
        fallbackUrl: item.defaultUrl || item.previewUrl || '',
      })),
    };

    try {
      const response = await chrome.runtime.sendMessage(payload);
      if (!response || !response.ok) throw new Error((response && response.error) || '下载服务未响应');
      if (response.total > 0 && response.completed === response.total) {
        toast(`已下载 ${response.completed} 张原图`, 'success');
      } else if (response.completed > 0) {
        toast(`已下载 ${response.completed} 张，${response.failed} 张失败`, 'error', 3200);
      } else {
        toast('下载失败，请确认原图链接是否有效', 'error', 3200);
      }
    } catch (error) {
      const message = error && error.message ? error.message : '后台服务不可用';
      toast(`下载失败：${message}`, 'error', 3200);
    } finally {
      state.downloading = false;
      state.download = { done: 0, total: 0 };
      updateActionButtons();
    }
  }

  // ───────────────────────── 键盘与焦点 ─────────────────────────

  function getDeepActiveElement() {
    let active = document.activeElement;
    while (active && active.shadowRoot && active.shadowRoot.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    return active;
  }

  function trapFocus(event) {
    const scope = state.lightboxOpen ? refs.lightbox : refs.panel;
    const focusable = Array.from(scope.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'))
      .filter((node) => !node.hidden && !node.closest('[hidden]') && node.getClientRects().length > 0);
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = getDeepActiveElement();

    if (!scope.contains(active)) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (event.shiftKey) {
      if (active === first || active === scope) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onKeyDown(event) {
    if (!state.open) return;

    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    const target = path[0] || event.target;
    const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target && target.isContentEditable);

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (state.lightboxOpen) closeLightbox();
      else closePanel();
      return;
    }

    if (event.key === 'Tab') {
      trapFocus(event);
      return;
    }

    if (typing) return;

    const viewer = state.lightboxOpen ? lbViewer : mainViewer;
    const hasItem = Boolean(getCurrentItem());

    if (event.key === 'ArrowLeft') {
      if (hasItem && state.images.length > 1) {
        event.preventDefault();
        event.stopPropagation();
        goTo(state.current - 1);
      }
    } else if (event.key === 'ArrowRight') {
      if (hasItem && state.images.length > 1) {
        event.preventDefault();
        event.stopPropagation();
        goTo(state.current + 1);
      }
    } else if (event.key === '+' || event.key === '=') {
      if (hasItem) {
        event.preventDefault();
        event.stopPropagation();
        viewer.zoomAt(1.2);
      }
    } else if (event.key === '-' || event.key === '_') {
      if (hasItem) {
        event.preventDefault();
        event.stopPropagation();
        viewer.zoomAt(0.83);
      }
    } else if (event.key === '0') {
      if (hasItem) {
        event.preventDefault();
        event.stopPropagation();
        viewer.fit();
      }
    } else if (event.key === '1') {
      if (hasItem) {
        event.preventDefault();
        event.stopPropagation();
        viewer.actual();
      }
    }
  }

  // ───────────────────────── 事件绑定 ─────────────────────────

  function bindEvents() {
    refs.togglePill.addEventListener('click', () => {
      if (state.open) closePanel();
      else openPanel();
    });

    refs.closeBtn.addEventListener('click', closePanel);
    refs.overlay.addEventListener('click', (event) => {
      if (event.target === refs.overlay) closePanel();
    });

    refs.refreshBtn.addEventListener('click', () => refreshExtraction({ manual: true }));
    refs.emptyRetryBtn.addEventListener('click', () => refreshExtraction({ manual: true }));
    refs.errorRetryBtn.addEventListener('click', () => {
      if (state.images.length) goTo(state.current, { forceReload: true });
    });
    refs.lbErrorRetryBtn.addEventListener('click', () => {
      const item = getCurrentItem();
      if (item && state.lightboxOpen) lbViewer.load(item);
    });

    refs.copyImageBtn.addEventListener('click', handleCopyImage);
    refs.lbCopyImageBtn.addEventListener('click', handleCopyImage);
    refs.copyLinkBtn.addEventListener('click', handleCopyLink);
    refs.downloadOneBtn.addEventListener('click', () => downloadItems([getCurrentItem()]));
    refs.lbDownloadBtn.addEventListener('click', () => downloadItems([getCurrentItem()]));
    refs.fullscreenBtn.addEventListener('click', openLightbox);
    refs.lbCloseBtn.addEventListener('click', () => closeLightbox());

    refs.mainPrev.addEventListener('click', () => goTo(state.current - 1));
    refs.mainNext.addEventListener('click', () => goTo(state.current + 1));
    refs.lbPrev.addEventListener('click', () => goTo(state.current - 1));
    refs.lbNext.addEventListener('click', () => goTo(state.current + 1));

    refs.selectAll.addEventListener('change', () => {
      if (refs.selectAll.checked) state.selected = new Set(state.images.map((item) => item.key));
      else state.selected = new Set();
      updateSelectionUI();
    });

    refs.downloadSelectedBtn.addEventListener('click', () => {
      const items = state.images.filter((item) => state.selected.has(item.key));
      downloadItems(items);
    });
    refs.copySelectedLinksBtn.addEventListener('click', handleCopySelectedLinks);

    window.addEventListener('keydown', onKeyDown, true);

    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((message) => {
        if (!message || typeof message !== 'object') return;

        if (message.type === 'XHS_TOGGLE_PANEL') {
          if (state.open) {
            closePanel();
            return;
          }
          if (!state.toggleVisible) return;
          openPanel();
          return;
        }

        if (message.type === 'XHS_DOWNLOAD_PROGRESS' && state.downloading) {
          const done = Math.max(0, Number(message.completed) || 0) + Math.max(0, Number(message.failed) || 0);
          const total = Math.max(0, Number(message.total) || 0);
          if (total > 0) state.download = { done, total };
          updateSelectionUI();
        }
      });
    }
  }

  if (document.readyState === 'loading' && !document.documentElement) {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
