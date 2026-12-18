/**
 * 小红书笔记原图提取器 · 页面状态桥
 * 运行于 MAIN world，只读取当前笔记的公开展示字段，不读取 Cookie / Token / 账号信息。
 * 通过 window.postMessage 响应内容脚本的提取请求。
 */
(() => {
  'use strict';

  if (window.__XHS_ORIGIN_BRIDGE__) return;
  window.__XHS_ORIGIN_BRIDGE__ = true;

  const CHANNEL = 'XHS_ORIGIN_EXTRACTOR';

  const isObject = (value) => value !== null && typeof value === 'object';

  /** 解开 Vue ref / 响应式包装，最多 8 层。 */
  function unref(value) {
    let current = value;
    for (let i = 0; i < 8; i += 1) {
      if (!isObject(current) || Array.isArray(current)) break;

      if (current.__v_isRef === true && !(current instanceof Map) && !(current instanceof Set)) {
        const next = Object.prototype.hasOwnProperty.call(current, '_rawValue') && current._rawValue !== undefined
          ? current._rawValue
          : current.value;
        if (next === current) break;
        current = next;
        continue;
      }

      if (Object.prototype.hasOwnProperty.call(current, '_rawValue') && current._rawValue !== undefined) {
        if (current._rawValue === current) break;
        current = current._rawValue;
        continue;
      }

      if (Object.prototype.hasOwnProperty.call(current, '_value') && current._value !== undefined && current.value === undefined) {
        if (current._value === current) break;
        current = current._value;
        continue;
      }

      const keys = Object.keys(current);
      if (keys.length === 1 && keys[0] === 'value' && isObject(current.value)) {
        if (current.value === current) break;
        current = current.value;
        continue;
      }

      break;
    }
    return current;
  }

  function prop(object, key) {
    const target = unref(object);
    if (!isObject(target)) return undefined;
    try {
      return unref(target[key]);
    } catch (_error) {
      return undefined;
    }
  }

  function pick(object, keys) {
    for (let i = 0; i < keys.length; i += 1) {
      const value = prop(object, keys[i]);
      if (value !== undefined && value !== null && value !== '') return value;
    }
    return undefined;
  }

  function normalizeUrl(value) {
    if (typeof value !== 'string') return '';
    let url = value.trim();
    if (!url) return '';
    url = url.replace(/\\u002F/gi, '/');
    if (url.startsWith('//')) url = `https:${url}`;
    else if (url.startsWith('http://')) url = `https://${url.slice(7)}`;
    return url;
  }

  function getUrlNoteId() {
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

  function toArray(value) {
    const target = unref(value);
    if (Array.isArray(target)) return target.map(unref);
    if (target instanceof Map) return Array.from(target.values()).map(unref);
    if (isObject(target)) return Object.keys(target).map((key) => unref(target[key]));
    return [];
  }

  function extractImages(note) {
    const rawList = prop(note, 'imageList') || prop(note, 'image_list') || prop(note, 'images');
    const list = toArray(rawList).filter(isObject);

    const images = [];
    for (let i = 0; i < list.length; i += 1) {
      const image = list[i];
      const infos = toArray(prop(image, 'infoList') || prop(image, 'info_list'))
        .filter(isObject)
        .map((info) => ({
          scene: String(pick(info, ['imageScene', 'image_scene', 'scene']) || ''),
          url: normalizeUrl(prop(info, 'url') || ''),
        }))
        .filter((info) => Boolean(info.url));

      const urlDefault = normalizeUrl(pick(image, ['urlDefault', 'url_default', 'url']) || '');
      const urlPre = normalizeUrl(pick(image, ['urlPre', 'url_pre']) || '');
      const width = Number(pick(image, ['width', 'w']) || 0);
      const height = Number(pick(image, ['height', 'h']) || 0);
      const fileId = String(pick(image, ['fileId', 'file_id', 'traceId', 'trace_id']) || '');
      const livePhoto = Boolean(prop(image, 'livePhoto') || prop(image, 'live_photo'));

      if (!urlDefault && !urlPre && !infos.length && !fileId) continue;

      images.push({
        index: images.length,
        width: Number.isFinite(width) ? width : 0,
        height: Number.isFinite(height) ? height : 0,
        fileId,
        urlDefault,
        urlPre,
        livePhoto,
        infoList: infos,
      });
    }
    return images;
  }

  function extractNote(note, fallbackKey) {
    const images = extractImages(note);
    const title = String(pick(note, ['title', 'displayTitle', 'display_title']) || '').trim();
    const desc = String(pick(note, ['desc', 'description', 'content']) || '').trim();
    const fallbackTitle = desc ? desc.split(/\r?\n/)[0].trim().slice(0, 60) : '';
    const user = prop(note, 'user') || prop(note, 'userInfo') || prop(note, 'user_info');
    const author = String(pick(user, ['nickname', 'nickName', 'nick_name', 'name', 'userName', 'user_name']) || '').trim();
    const noteId = String(pick(note, ['noteId', 'note_id', 'id', 'id_str']) || fallbackKey || '').trim();

    return {
      key: String(fallbackKey || ''),
      noteId,
      title: title || fallbackTitle,
      author,
      images,
    };
  }

  function noteFromEntry(entry, key) {
    const raw = unref(entry);
    const candidates = [
      prop(raw, 'note'),
      prop(raw, 'noteInfo'),
      prop(raw, 'note_info'),
      prop(raw, 'noteCard'),
      raw,
    ];
    for (let i = 0; i < candidates.length; i += 1) {
      const note = unref(candidates[i]);
      if (!isObject(note) || Array.isArray(note)) continue;
      const hasList = prop(note, 'imageList') !== undefined
        || prop(note, 'image_list') !== undefined
        || prop(note, 'images') !== undefined;
      const hasMeta = prop(note, 'title') !== undefined || prop(note, 'desc') !== undefined;
      if (hasList || hasMeta) return extractNote(note, key);
    }
    return null;
  }

  function scoreCandidate(candidate, targets) {
    let score = 0;
    const ids = [candidate.noteId, candidate.key].filter(Boolean);
    if (targets.length) {
      for (let i = 0; i < targets.length; i += 1) {
        if (ids.includes(targets[i])) score += i === 0 ? 40 : 24;
      }
    }
    if (candidate.images.length) score += 4;
    if (candidate.title) score += 1;
    return score;
  }

  function isMatched(candidate, targets) {
    if (!targets.length) return candidate.images.length > 0;
    return [candidate.noteId, candidate.key].some((id) => id && targets.includes(id));
  }

  function readState() {
    const raw = window.__INITIAL_STATE__ || window.__INITIAL_SSR_STATE__;
    if (!isObject(raw)) return null;
    return unref(raw);
  }

  function resolveCurrentNote() {
    const state = readState();
    const urlId = getUrlNoteId();

    if (!isObject(state)) {
      return { noteId: urlId, title: '', author: '', images: [], noteFound: false };
    }

    const noteStore = prop(state, 'note');
    const storeCurrentId = String(prop(noteStore, 'currentNoteId') || prop(noteStore, 'current_note_id') || '').trim();
    const targets = [];
    if (urlId) targets.push(urlId);
    if (storeCurrentId && !targets.includes(storeCurrentId)) targets.push(storeCurrentId);

    const candidates = [];

    // PC 网页版：state.note.noteDetailMap[noteId].note
    const detailMap = prop(noteStore, 'noteDetailMap');
    let entries = [];
    if (detailMap instanceof Map) {
      entries = Array.from(detailMap.entries()).map(([key, value]) => [String(key), value]);
    } else if (isObject(detailMap)) {
      entries = Object.keys(detailMap).map((key) => [key, detailMap[key]]);
    }
    for (let i = 0; i < entries.length; i += 1) {
      const [key, entry] = entries[i];
      if (!key || key === 'undefined' || key === 'null') continue;
      const candidate = noteFromEntry(entry, key);
      if (candidate) candidates.push(candidate);
    }

    // 移动端 H5：state.noteData.data.noteData
    const noteData = prop(state, 'noteData');
    const mobileNote = prop(noteData, 'data') ? prop(prop(noteData, 'data'), 'noteData') : null;
    if (isObject(mobileNote)) {
      const candidate = extractNote(mobileNote, '');
      if (candidate.images.length || candidate.title) candidates.push(candidate);
    }

    let best = null;
    let bestScore = -1;
    for (let i = 0; i < candidates.length; i += 1) {
      const candidate = candidates[i];
      const score = scoreCandidate(candidate, targets);
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }

    if (best && isMatched(best, targets)) {
      return {
        noteId: best.noteId || targets[0] || '',
        title: best.title,
        author: best.author,
        images: best.images,
        noteFound: true,
      };
    }

    return {
      noteId: targets[0] || urlId || '',
      title: '',
      author: '',
      images: [],
      noteFound: false,
    };
  }

  function buildPayload() {
    try {
      const resolved = resolveCurrentNote();
      return {
        ok: true,
        href: location.href,
        noteId: resolved.noteId || '',
        title: resolved.title || '',
        author: resolved.author || '',
        noteFound: Boolean(resolved.noteFound),
        images: resolved.images || [],
      };
    } catch (error) {
      return {
        ok: false,
        href: location.href,
        noteId: '',
        title: '',
        author: '',
        noteFound: false,
        images: [],
        error: String((error && error.message) || error || 'state error'),
      };
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== CHANNEL || data.type !== 'REQ') return;
    const payload = buildPayload();
    window.postMessage({
      source: CHANNEL,
      type: 'RES',
      reqId: data.reqId,
      payload,
    }, '*');
  });
})();
