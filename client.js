window.__ModuleLoader__.load({
  id: 'dsh-prompt-polish',
  factory: function (require) {
    const React = require('react');
    /**
     * Guarded createElement: an undefined component type would otherwise surface
     * only as React's minified #130 with no clue which element was wrong.
     */
    const h = function (type, props) {
      if (type === undefined || type === null) {
        const stack = (new Error('bad element type').stack || '').split('\n').slice(1, 6).join(' | ');
        reportError('createElement-undefined', { message: stack });
        return null;
      }
      return React.createElement.apply(React, arguments);
    };

    const API = '/_dsh/prompt-polish';
    const STRENGTHS = ['minimal', 'light', 'standard', 'thorough', 'exhaustive'];
    const MODES = ['polish', 'clarify', 'concise', 'steps', 'translate', 'review'];
    const TIMEOUT_MS = 180000;
    const BATCH_TIMEOUT_MS = 300000;
    const HISTORY_MAX = 5;

    function getReactDom() {
      if (typeof require === 'function') {
        try { return require('react-dom'); } catch (e) { /* fall through */ }
      }
      if (typeof globalThis !== 'undefined' && globalThis.ReactDOM) return globalThis.ReactDOM;
      return null;
    }

    const S = {
      zh: {
        button: '润色',
        buttonAria: '润色输入框里的提示词',
        working: '润色中…',
        empty: '输入框是空的',
        errNoModel: '请先在设置里选择模型',
        errLlmUnavailable: 'LLM 服务未就绪，请稍后重试',
        errEmpty: '模型没有返回内容，请重试',
        errTimeout: '润色超时，请重试',
        errAborted: '润色被中止，请重试',
        errFailed: '润色失败',
        undo: '撤销',
        undoTitle: '回到上一步',
        redo: '恢复',
        redoTitle: '回到下一步',
        repolish: '重新润色',
        repolishTitle: '用当前草稿再润色一次',
        preview: '预览',
        previewTitle: '先看改动，再决定是否采用',
        // panel
        panelTitle: '提示词润色',
        panelApply: '采用',
        panelApplyTitle: '用这个结果替换草稿',
        panelClose: '关闭',
        panelRetry: '重跑',
        panelOriginal: '原文',
        panelResult: '结果',
        panelDiff: '改动',
        panelWorking: '正在生成…',
        panelHint: 'Ctrl+Enter 采用',
        addTag: '新增',
        removeTag: '删除',
        unchanged: '（无变化）',
        modeTitle: '玩法',
        modePolish: '标准润色',
        modeClarify: '补全约束',
        modeConcise: '压缩精简',
        modeSteps: '拆成步骤',
        modeTranslate: '转英文',
        modeReview: '挑毛病',
        strengthTitle: '强度',
        sMinimal: '1 · 只修错字',
        sLight: '2 · 轻度通顺',
        sStandard: '3 · 标准',
        sThorough: '4 · 结构化重写',
        sExhaustive: '5 · 详细规格',
        modelTitle: '模型',
        followDefault: '跟随默认模型',
        multiTitle: '多方案',
        multiBtn: '生成三档对比',
        multiWorking: '正在生成三档…',
        multiCost: '会连续调用 3 次',
        variant: '方案',
        costTitle: '本次用量',
        costIn: '输入',
        costOut: '输出',
        costTime: '耗时',
        tokens: 'tokens',
        sec: '秒',
        history: '历史',
        historyNone: '暂无历史',
        historyRestore: '回到这一版',
        diffOnly: '只看改动',
        sMinimal: '1 · 只修错字',
        sLight: '2 · 轻度通顺',
        sStandard: '3 · 标准',
        sThorough: '4 · 结构化重写',
        sExhaustive: '5 · 详细规格',
        modePolish: '标准润色',
        modeClarify: '补全约束',
        modeConcise: '压缩精简',
        modeSteps: '拆成步骤',
        modeTranslate: '转英文',
        modeReview: '挑毛病',
        settings: {
          title: '提示词润色',
          enabled: '启用润色按钮',
          followSession: '跟随默认模型',
          provider: '固定提供方',
          model: '固定模型',
          strength: '默认强度',
          modeTitle: '默认玩法',
          styleNoteTitle: '长期偏好',
          styleNotePlaceholder: '例如：不要用 emoji，段落短一些，中文回答',
          styleNoteHint: '这段偏好会附加到每次润色的要求里，留空表示不加。',
          save: '保存',
          saved: '已保存',
          saving: '保存中…',
          failed: '保存失败',
          readFailed: '读取设置失败',
          loading: '加载中…',
          autoNote: '修改后会自动保存',
          noModels: '没有发现可用模型',
          noModelsHint: '没有可用模型：请先在 设置 → 模型 里配置提供方',
          modelPlaceholder: '未选择模型',
        },
      },
      en: {
        button: 'Polish',
        buttonAria: 'Polish the prompt in the composer',
        working: 'Polishing…',
        empty: 'The composer is empty',
        errNoModel: 'Choose a model in Settings first',
        errLlmUnavailable: 'The LLM service is not ready, please retry',
        errEmpty: 'The model returned nothing, please retry',
        errTimeout: 'Polish timed out, please retry',
        errAborted: 'Polish was aborted, please retry',
        errFailed: 'Polish failed',
        undo: 'Undo',
        undoTitle: 'Back one step',
        redo: 'Redo',
        redoTitle: 'Forward one step',
        repolish: 'Polish again',
        repolishTitle: 'Polish the current draft once more',
        preview: 'Preview',
        previewTitle: 'Review the change before applying',
        panelTitle: 'Prompt polish',
        panelApply: 'Apply',
        panelApplyTitle: 'Replace the draft with this result',
        panelClose: 'Close',
        panelRetry: 'Run again',
        panelOriginal: 'Original',
        panelResult: 'Result',
        panelDiff: 'Changes',
        panelWorking: 'Generating…',
        panelHint: 'Ctrl+Enter to apply',
        addTag: 'added',
        removeTag: 'removed',
        unchanged: '(no change)',
        modeTitle: 'Mode',
        modePolish: 'Standard polish',
        modeClarify: 'Fill in constraints',
        modeConcise: 'Make it concise',
        modeSteps: 'Split into steps',
        modeTranslate: 'Translate to English',
        modeReview: 'Critique only',
        strengthTitle: 'Strength',
        sMinimal: '1 · Typos only',
        sLight: '2 · Light touch',
        sStandard: '3 · Standard',
        sThorough: '4 · Restructure',
        sExhaustive: '5 · Full spec',
        modelTitle: 'Model',
        followDefault: 'Follow default model',
        multiTitle: 'Variants',
        multiBtn: 'Compare three levels',
        multiWorking: 'Generating three…',
        multiCost: 'Calls the model three times',
        variant: 'Option',
        costTitle: 'Usage',
        costIn: 'in',
        costOut: 'out',
        costTime: 'time',
        tokens: 'tokens',
        sec: 's',
        history: 'History',
        historyNone: 'No history yet',
        historyRestore: 'Restore this version',
        diffOnly: 'Changes only',
        sMinimal: '1 · Typos only',
        sLight: '2 · Light touch',
        sStandard: '3 · Standard',
        sThorough: '4 · Restructure',
        sExhaustive: '5 · Full spec',
        modePolish: 'Standard polish',
        modeClarify: 'Fill in constraints',
        modeConcise: 'Make it concise',
        modeSteps: 'Split into steps',
        modeTranslate: 'Translate to English',
        modeReview: 'Critique only',
        settings: {
          title: 'Prompt polish',
          enabled: 'Enable the polish button',
          followSession: 'Follow the default model',
          provider: 'Pinned provider',
          model: 'Pinned model',
          strength: 'Default strength',
          modeTitle: 'Default mode',
          styleNoteTitle: 'Standing preference',
          styleNotePlaceholder: 'e.g. no emoji, short paragraphs, answer in English',
          styleNoteHint: 'Appended to every polish request; leave empty to omit.',
          save: 'Save',
          saved: 'Saved',
          saving: 'Saving…',
          failed: 'Save failed',
          readFailed: 'Failed to load settings',
          loading: 'Loading…',
          autoNote: 'Changes are saved automatically',
          noModels: 'No models found',
          noModelsHint: 'No models available: configure a provider in Settings → Models first',
          modelPlaceholder: 'No model selected',
        },
      },
    };

    const MODE_LABEL_KEY = {
      polish: 'modePolish',
      clarify: 'modeClarify',
      concise: 'modeConcise',
      steps: 'modeSteps',
      translate: 'modeTranslate',
      review: 'modeReview',
    };
    const STRENGTH_LABEL_KEY = {
      minimal: 'sMinimal',
      light: 'sLight',
      standard: 'sStandard',
      thorough: 'sThorough',
      exhaustive: 'sExhaustive',
    };

    // ── HTTP bridge ─────────────────────────────────────────────────
    async function api(path, init) {
      const res = await fetch(API + path, init);
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok || !data || data.ok === false) {
        const msg = data && data.error && data.error.message ? data.error.message : ('HTTP ' + res.status);
        const err = new Error(msg);
        err.code = data && data.error && data.error.code ? data.error.code : 'http-error';
        throw err;
      }
      return data.value;
    }

    function getConfig() { return api('/config'); }
    function saveConfig(patch) {
      return api('/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) });
    }
    function getModels() { return api('/models'); }

    async function post(path, payload, timeoutMs) {
      const controller = new AbortController();
      const timer = setTimeout(function () { controller.abort(); }, timeoutMs);
      try {
        return await api(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } catch (e) {
        if (e && e.name === 'AbortError') {
          const err = new Error('timeout');
          err.code = 'timeout';
          throw err;
        }
        throw e;
      } finally {
        clearTimeout(timer);
      }
    }

    function polish(text, opts) { return post('/polish', Object.assign({ text: text }, opts || {}), TIMEOUT_MS); }
    function polishBatch(text, opts) { return post('/polish/batch', Object.assign({ text: text }, opts || {}), BATCH_TIMEOUT_MS); }

    function errorText(e, t) {
      const code = e && e.code;
      if (code === 'not-configured') return t.errNoModel;
      if (code === 'llm-unavailable') return t.errLlmUnavailable;
      if (code === 'empty-result') return t.errEmpty;
      if (code === 'timeout') return t.errTimeout;
      if (code === 'aborted') return t.errAborted;
      const msg = e && e.message ? String(e.message) : '';
      if (msg && msg !== 'timeout') return t.errFailed + '：' + msg;
      return t.errFailed;
    }

    // ── Shared config ───────────────────────────────────────────────
    let sharedConfig = null;
    const configSubs = new Set();

    function publishConfig(next) {
      if (!next) return;
      sharedConfig = next;
      configSubs.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } });
    }

    function useSharedConfig() {
      const [tick, setTick] = React.useState(0);
      React.useEffect(function () {
        let alive = true;
        const listener = function () { setTick(function (n) { return n + 1; }); };
        configSubs.add(listener);
        if (!sharedConfig) {
          getConfig().then(function (c) { if (alive) publishConfig(c); }).catch(function () {});
        }
        return function () { alive = false; configSubs.delete(listener); };
      }, []);
      return sharedConfig;
    }

    // ── Text diff (line based, good enough for prompts) ─────────────
    /** Longest-common-subsequence diff on lines; returns ops for rendering. */
    function diffLines(a, b) {
      // An empty side is zero lines, not one empty line, so a blank draft does
      // not render a phantom "removed" row above the whole result.
      const split = function (v) {
        const s = String(v === undefined || v === null ? '' : v);
        return s === '' ? [] : s.split('\n');
      };
      const A = split(a);
      const B = split(b);
      const n = A.length;
      const m = B.length;
      if (n === 0 && m === 0) return [];
      if (n === 0) return [{ type: 'add', text: B.join('\n') }];
      if (m === 0) return [{ type: 'del', text: A.join('\n') }];
      // Guard: a quadratic table on huge drafts would freeze the UI.
      if (n * m > 250000) {
        return [{ type: 'del', text: A.join('\n') }, { type: 'add', text: B.join('\n') }].filter(function (x) { return x.text !== ''; });
      }
      const dp = [];
      for (let i = 0; i <= n; i += 1) { dp.push(new Array(m + 1).fill(0)); }
      for (let i = n - 1; i >= 0; i -= 1) {
        for (let j = m - 1; j >= 0; j -= 1) {
          dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
      const ops = [];
      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        if (A[i] === B[j]) { ops.push({ type: 'same', text: A[i] }); i += 1; j += 1; }
        else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ type: 'del', text: A[i] }); i += 1; }
        else { ops.push({ type: 'add', text: B[j] }); j += 1; }
      }
      while (i < n) { ops.push({ type: 'del', text: A[i] }); i += 1; }
      while (j < m) { ops.push({ type: 'add', text: B[j] }); j += 1; }
      // Merge adjacent ops of the same type for readable blocks.
      const merged = [];
      for (const op of ops) {
        const last = merged[merged.length - 1];
        if (last && last.type === op.type) last.text += '\n' + op.text;
        else merged.push({ type: op.type, text: op.text });
      }
      return merged;
    }

    // ── Styles ──────────────────────────────────────────────────────
    const css = `
.dshpp-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  height: 26px; padding: 0 6px; margin: 0;
  border: 0; border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit; line-height: 1; font-weight: 400;
  white-space: nowrap; flex: none;
  cursor: pointer;
  transition: color .12s, background .12s, opacity .12s;
}
.dshpp-btn:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.dshpp-btn:active:not(:disabled) { background: var(--dsw-alias-bg-layer-1); }
.dshpp-btn:focus-visible { outline: 1.5px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dshpp-btn:disabled { opacity: .42; cursor: default; }
.dshpp-btn[data-busy="true"] { color: var(--dsw-alias-brand-primary); }
.dshpp-btn svg { width: 13px; height: 13px; flex: none; }
.dshpp-count { font-variant-numeric: tabular-nums; opacity: .7; font-size: 11px; }
.dshpp-spin { width: 14px; height: 14px; flex: none; animation: dshpp-rot 1s linear infinite; }
.dshpp-pending .dshpp-spin { width: 14px; height: 14px; }
@keyframes dshpp-rot { to { transform: rotate(360deg); } }
.dshpp-error {
  max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 12px; color: var(--dsw-alias-state-error-primary);
}

/* ── popover panel ── */
.dshpp-backdrop { position: fixed; inset: 0; z-index: 9997; background: transparent; }
.dshpp-panel {
  position: fixed; z-index: 9998;
  width: min(640px, calc(100vw - 24px));
  max-height: min(72vh, 660px);
  display: flex; flex-direction: column;
  border-radius: 16px;
  background: var(--dsw-alias-bg-overlay);
  border: 1px solid var(--dsw-alias-border-l2);
  box-shadow: 0 18px 48px rgba(0,0,0,.45), 0 2px 8px rgba(0,0,0,.22);
  overflow: hidden;
  font-size: 13px;
}
.dshpp-head { display: flex; align-items: center; gap: 8px; padding: 11px 12px 10px 14px; flex: none; }
.dshpp-head-mark { display: inline-flex; width: 15px; height: 15px; align-items: center; justify-content: center; color: var(--dsw-alias-brand-primary); flex: none; }
.dshpp-head-mark svg { width: 100%; height: 100%; }
.dshpp-head-title { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); letter-spacing: .01em; }
.dshpp-head-spacer { flex: 1; }
.dshpp-x {
  width: 26px; height: 26px; padding: 0; border: 0; border-radius: 7px;
  background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
  font: inherit; font-size: 15px; line-height: 1; display: inline-flex; align-items: center; justify-content: center;
}
.dshpp-x:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }

.dshpp-tabs { display: flex; align-items: center; gap: 2px; padding: 0 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); flex: none; }
.dshpp-tab {
  position: relative; height: 30px; padding: 0 10px; border: 0; background: transparent; cursor: pointer;
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12.5px;
}
.dshpp-tab[data-on="true"] { color: var(--dsw-alias-label-primary); font-weight: 600; }
.dshpp-tab[data-on="true"]::after {
  content: ''; position: absolute; left: 10px; right: 10px; bottom: -1px; height: 2px; border-radius: 2px;
  background: var(--dsw-alias-brand-primary);
}
.dshpp-tab:disabled { opacity: .45; cursor: default; }
.dshpp-tabs-spacer { flex: 1; }
.dshpp-check { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); cursor: pointer; margin-right: 2px; }
.dshpp-check input { accent-color: var(--dsw-alias-brand-primary); }

.dshpp-variants { display: flex; gap: 6px; padding: 10px 14px 0; flex: none; }
.dshpp-variant {
  flex: 1; min-width: 0; height: 28px; padding: 0 8px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1); background: transparent;
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11.5px; cursor: pointer;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.dshpp-variant[data-on="true"] { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }

.dshpp-stage { flex: 1; min-height: 0; overflow: auto; padding: 12px 14px; }
.dshpp-stage-inner { font-size: 13px; line-height: 1.7; white-space: pre-wrap; word-break: break-word; color: var(--dsw-alias-label-primary); }
.dshpp-diff-line { display: block; padding: 0 6px; border-radius: 3px; margin: 0 -6px; }
.dshpp-diff-add { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 15%, transparent); }
.dshpp-diff-del { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent); text-decoration: line-through; opacity: .82; }
.dshpp-pending { display: flex; align-items: center; gap: 8px; padding: 26px 6px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.dshpp-errorbar {
  padding: 8px 10px; border-radius: 8px; font-size: 12px; margin-bottom: 10px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  color: var(--dsw-alias-state-error-primary);
}
.dshpp-muted { color: var(--dsw-alias-label-secondary); }

.dshpp-opts { flex: none; display: flex; flex-direction: column; gap: 8px; padding: 10px 14px 12px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dshpp-opt-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.dshpp-opt-label { width: 30px; flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dshpp-chips { display: flex; flex-wrap: wrap; gap: 5px; min-width: 0; }
.dshpp-chip {
  height: 24px; padding: 0 9px; border-radius: 7px;
  border: 1px solid transparent; background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11.5px; cursor: pointer; white-space: nowrap;
}
.dshpp-chip:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }
.dshpp-chip[data-on="true"] { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); border-color: var(--dsw-alias-label-secondary); font-weight: 600; }
.dshpp-chip:disabled { opacity: .5; cursor: default; }
.dshpp-select {
  flex: 1; min-width: 0; height: 28px; padding: 0 8px; border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 12px;
}
.dshpp-strength { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
.dshpp-seg { display: flex; gap: 3px; background: var(--dsw-alias-bg-layer-2); border-radius: 8px; padding: 2px; flex: none; }
.dshpp-seg-btn {
  width: 30px; height: 22px; border: 0; border-radius: 6px; background: transparent; cursor: pointer;
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11.5px; padding: 0;
}
.dshpp-seg-btn[data-on="true"] { background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-base); font-weight: 600; }
.dshpp-seg-btn:disabled { opacity: .5; cursor: default; }
.dshpp-strength-name { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.dshpp-hist-row { display: flex; gap: 5px; flex-wrap: wrap; min-width: 0; }
.dshpp-hist-chip {
  height: 22px; max-width: 150px; padding: 0 8px; border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l1); background: transparent;
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; cursor: pointer;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.dshpp-hist-chip:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-secondary); }

.dshpp-foot {
  flex: none; display: flex; align-items: center; gap: 8px;
  padding: 10px 14px 12px; border-top: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.dshpp-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dshpp-foot-spacer { flex: 1; }
.dshpp-ghost {
  height: 28px; padding: 0 11px; border-radius: 8px; border: 1px solid transparent; background: transparent;
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer;
}
.dshpp-ghost:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.dshpp-ghost:disabled { opacity: .45; cursor: default; }
.dshpp-primary {
  height: 28px; padding: 0 16px; border: 0; border-radius: 8px; cursor: pointer;
  background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-base);
  font: inherit; font-size: 12px; font-weight: 600;
}
.dshpp-primary:disabled { opacity: .45; cursor: default; }
/* ── settings ── */
.dshpp-settings { padding: 4px 0 12px; display: flex; flex-direction: column; gap: 14px; max-width: 620px; }
.dshpp-settings-row { display: flex; align-items: center; gap: 12px; }
.dshpp-settings-row > label { width: 150px; flex: none; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.dshpp-settings-row select,
.dshpp-settings-row input[type="text"] { font: inherit; font-size: 13px; }
.dshpp-settings-row select {
  flex: 1; min-width: 0; height: 34px; padding: 0 8px;
  border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
}
.dshpp-settings-row input[type="text"] {
  flex: 1; min-width: 0; height: 34px; padding: 0 10px;
  border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
}
.dshpp-actions { display: flex; align-items: center; gap: 12px; padding-left: 162px; }
.dshpp-save {
  height: 32px; padding: 0 16px; border-radius: 8px; border: 0; cursor: pointer;
  background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-base);
  font: inherit; font-size: 13px; font-weight: 500;
}
.dshpp-save:disabled { opacity: .5; cursor: default; }
.dshpp-status { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dshpp-status[data-tone="error"] { color: var(--dsw-alias-state-error-primary); }
.dshpp-status[data-tone="ok"] { color: var(--dsw-alias-state-success-primary); }
.dshpp-note { font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
`;

    const STYLE_ID = 'dsh-prompt-polish-css';

    function ensureStyle() {
      if (typeof document === 'undefined' || !document.head) return null;
      let el = document.getElementById(STYLE_ID);
      if (!el) {
        el = document.createElement('style');
        el.id = STYLE_ID;
        el.textContent = css;
        document.head.appendChild(el);
      }
      return el;
    }

    function Sparkle() {
      return h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M12 3l1.9 5.3L19 10l-5.1 1.7L12 17l-1.9-5.3L5 10l5.1-1.7L12 3z' })
      );
    }

    function Spinner() {
      return h('svg', { className: 'dshpp-spin', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, 'aria-hidden': true },
        h('path', { d: 'M12 3a9 9 0 1 0 9 9', strokeLinecap: 'round' })
      );
    }

    // ── Panel host ──────────────────────────────────────────────────
    /**
     * Render the panel inline. A portal into document.body escapes ancestor
     * stacking contexts, but it also turns any failure inside the dialog into a
     * failure of the whole slot subtree. Inline first; the scrim is fixed so it
     * still covers the viewport.
     */
    function TopPortal(props) {
      const reactDom = getReactDom();
      if (typeof document === 'undefined' || !reactDom || typeof reactDom.createPortal !== 'function') {
        return props.children;
      }
      try {
        return reactDom.createPortal(props.children, document.body);
      } catch (e) {
        // A portal failure must not take the composer control down.
        return props.children;
      }
    }
    /** Report a client-side failure to the Host log so it is readable off-screen. */
    function reportError(where, err) {
      try {
        const payload = {
          where: where,
          message: err && err.message ? String(err.message) : String(err),
          stack: err && err.stack ? String(err.stack).slice(0, 4000) : '',
        };
        void fetch(API + '/log', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        }).catch(function () {});
      } catch (e) { /* reporting must never throw */ }
    }

    // Catch failures that escape React so they reach the Host log.
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('error', function (event) {
        const err = event && event.error;
        const text = (err && err.stack) || (event && event.message) || '';
        if (/prompt-polish|dshpp/i.test(String(text))) reportError('window.error', err || event.message);
      });
      window.addEventListener('unhandledrejection', function (event) {
        const err = event && event.reason;
        const text = (err && err.stack) || err || '';
        if (/prompt-polish|dshpp/i.test(String(text))) reportError('unhandledrejection', err);
      });
    }

    /**
     * Contain panel failures: without this, one render error inside the dialog
     * unmounts the entire slot subtree and the composer button disappears.
     * Degrades to a pass-through when the runtime has no class components.
     */
    const PanelBoundary = (typeof React.Component === 'function')
      ? class PanelBoundary extends React.Component {
        constructor(props) {
          super(props);
          this.state = { error: null };
        }

        static getDerivedStateFromError(error) {
          return { error: error };
        }

        componentDidCatch(error) {
          // Keep the failure diagnosable in the console as well as on screen.
          reportError('panel-boundary', error);
          if (typeof console !== 'undefined' && console.error) {
            console.error('dsh-prompt-polish panel error', error);
          }
        }

        render() {
          if (this.state.error) {
            const msg = this.state.error && this.state.error.message
              ? this.state.error.message
              : String(this.state.error);
            return h('div', null,
              h('div', { className: 'dshpp-backdrop', onMouseDown: this.props.onDismiss }),
              h('div', { className: 'dshpp-panel', style: { right: '24px', bottom: '120px' } },
                h('div', { className: 'dshpp-head' },
                  h('span', { className: 'dshpp-head-title' }, this.props.title),
                  h('span', { className: 'dshpp-head-spacer' }),
                  h('button', { type: 'button', className: 'dshpp-x', onClick: this.props.onDismiss }, '✕')
                ),
                h('div', { className: 'dshpp-stage' },
                  h('div', { className: 'dshpp-errorbar', style: { whiteSpace: 'pre-wrap' } }, msg)
                )
              )
            );
          }
          return this.props.children;
        }
      }
      : function PanelBoundaryPassthrough(props) { return props.children; };

    function formatUsage(usage, t) {
      if (!usage) return null;
      const parts = [];
      if (typeof usage.inputTokens === 'number') parts.push(t.costIn + ' ' + usage.inputTokens);
      if (typeof usage.outputTokens === 'number') parts.push(t.costOut + ' ' + usage.outputTokens);
      const total = typeof usage.totalTokens === 'number' ? usage.totalTokens
        : ((usage.inputTokens || 0) + (usage.outputTokens || 0));
      if (parts.length === 0 && total > 0) parts.push(total + ' ' + t.tokens);
      return parts.length > 0 ? parts.join(' / ') : null;
    }

    /** Shared panel body: diff vs result, modes, strengths, model, variants, history. */
    function PanelContent(props) {
      const view = props.view;
      const diffMode = props.diffMode;
      const result = props.result;
      const original = props.original;
      const diffs = React.useMemo(function () { return diffLines(original, result); }, [original, result]);

      if (view === 'original') return h('div', { className: 'dshpp-stage-inner' }, original || '—');
      if (view === 'result') return h('div', { className: 'dshpp-stage-inner' }, result);
      return h('div', { className: 'dshpp-stage-inner' },
        diffs.map(function (op, idx) {
          if (diffMode && op.type === 'same') return null;
          const cls = op.type === 'add' ? 'dshpp-diff-line dshpp-diff-add'
            : op.type === 'del' ? 'dshpp-diff-line dshpp-diff-del' : 'dshpp-diff-line';
          return h('span', { key: idx, className: cls }, op.text + (idx < diffs.length - 1 ? '\n' : ''));
        })
      );
    }

    function PolishPanel(props) {
      const t = props.t;
      const state = props.state;
      const actions = props.actions;
      const setDiffMode = props.setDiffMode;

      if (!state.open) return null;

      const busy = state.busy;
      const variants = state.variants || [];
      const usageText = formatUsage(state.usage, t);
      const timeText = typeof state.elapsedMs === 'number' && state.elapsedMs > 0
        ? t.costTime + ' ' + (state.elapsedMs / 1000).toFixed(1) + ' ' + t.sec
        : null;
      const anchor = props.anchor;
      const panelStyle = anchor
        ? { right: anchor.right + 'px', bottom: anchor.bottom + 'px' }
        : { right: '24px', bottom: '120px' };
      const view = state.view || 'diff';

      const tabs = [
        { id: 'diff', label: t.panelDiff },
        { id: 'result', label: t.panelResult },
        { id: 'original', label: t.panelOriginal },
      ];

      return h(TopPortal, null,
        h('div', { className: 'dshpp-backdrop', onMouseDown: actions.close }),
        h('div', { className: 'dshpp-panel', style: panelStyle, role: 'dialog', 'aria-label': t.panelTitle },

          h('div', { className: 'dshpp-head' },
            h('span', { className: 'dshpp-head-mark' }, h(Sparkle)),
            h('span', { className: 'dshpp-head-title' }, t.panelTitle),
            h('span', { className: 'dshpp-head-spacer' }),
            h('button', { type: 'button', className: 'dshpp-x', onClick: actions.close, title: t.panelClose }, '✕')
          ),

          h('div', { className: 'dshpp-tabs' },
            tabs.map(function (tab) {
              return h('button', {
                key: tab.id,
                type: 'button',
                className: 'dshpp-tab',
                'data-on': view === tab.id ? 'true' : 'false',
                disabled: busy && tab.id !== 'original',
                onClick: function () { props.setView(tab.id); },
              }, tab.label);
            }),
            h('span', { className: 'dshpp-tabs-spacer' }),
            view === 'diff' ? h('label', { className: 'dshpp-check' },
              h('input', {
                type: 'checkbox',
                checked: !!state.diffMode,
                onChange: function () { setDiffMode(!state.diffMode); },
              }),
              h('span', null, t.diffOnly)
            ) : null
          ),

          variants.length > 0 ? h('div', { className: 'dshpp-variants' },
            variants.map(function (v) {
              return h('button', {
                key: v.id,
                type: 'button',
                className: 'dshpp-variant',
                'data-on': state.selectedVariant === v.id ? 'true' : 'false',
                onClick: function () { actions.selectVariant(v); },
                title: v.text || '',
              }, v.label + (v.error ? ' · ' + v.error.code : ''));
            })
          ) : null,

          h('div', { className: 'dshpp-stage' },
            state.error ? h('div', { className: 'dshpp-errorbar', role: 'alert' }, state.error) : null,
            busy
              ? h('div', { className: 'dshpp-pending' }, h(Spinner), h('span', null, state.batchBusy ? t.multiWorking : t.panelWorking))
              : (state.result
                  ? h(PanelContent, { t: t, view: view, diffMode: state.diffMode, setDiffMode: setDiffMode, result: state.result, original: state.original })
                  : (!state.error ? h('div', { className: 'dshpp-pending' }, h('span', null, t.unchanged)) : null))
          ),

          h('div', { className: 'dshpp-opts' },
            h('div', { className: 'dshpp-opt-row' },
              h('span', { className: 'dshpp-opt-label' }, t.modeTitle),
              h('div', { className: 'dshpp-chips' },
                MODES.map(function (m) {
                  return h('button', {
                    key: m,
                    type: 'button',
                    className: 'dshpp-chip',
                    'data-on': state.mode === m ? 'true' : 'false',
                    disabled: busy,
                    onClick: function () { actions.setMode(m); },
                  }, t[MODE_LABEL_KEY[m]]);
                })
              )
            ),

            h('div', { className: 'dshpp-opt-row' },
              h('span', { className: 'dshpp-opt-label' }, t.strengthTitle),
              h('div', { className: 'dshpp-strength' },
                h('div', { className: 'dshpp-seg' },
                  STRENGTHS.map(function (s, i) {
                    return h('button', {
                      key: s,
                      type: 'button',
                      className: 'dshpp-seg-btn',
                      'data-on': state.strength === s ? 'true' : 'false',
                      disabled: busy,
                      title: t[STRENGTH_LABEL_KEY[s]],
                      'aria-label': t[STRENGTH_LABEL_KEY[s]],
                      onClick: function () { actions.setStrength(s); },
                    }, String(i + 1));
                  })
                ),
                h('span', { className: 'dshpp-strength-name' }, t[STRENGTH_LABEL_KEY[state.strength]] || '')
              )
            ),

            h('div', { className: 'dshpp-opt-row' },
              h('span', { className: 'dshpp-opt-label' }, t.modelTitle),
              h('select', {
                className: 'dshpp-select',
                value: state.selectedModel || '',
                disabled: busy || (state.modelOptions || []).length === 0,
                onChange: function (e) { actions.setModel(e.target.value); },
              },
                h('option', { value: '' }, t.followDefault),
                (state.modelOptions || []).map(function (p) {
                  return h('optgroup', { key: p.id, label: p.name },
                    (p.models || []).map(function (m) {
                      return h('option', { key: p.id + '::' + m.id, value: p.id + '::' + m.id }, m.name || m.id);
                    })
                  );
                })
              )
            ),

            (state.history && state.history.length > 0) ? h('div', { className: 'dshpp-opt-row' },
              h('span', { className: 'dshpp-opt-label' }, t.history),
              h('div', { className: 'dshpp-hist-row' },
                state.history.map(function (item, idx) {
                  return h('button', {
                    key: idx,
                    type: 'button',
                    className: 'dshpp-hist-chip',
                    title: t.historyRestore,
                    onClick: function () { actions.restoreHistory(item); },
                  }, item.snip || '—');
                })
              )
            ) : null
          ),

          h('div', { className: 'dshpp-foot' },
            usageText || timeText
              ? h('span', { className: 'dshpp-meta' },
                  usageText ? h('span', null, usageText) : null,
                  timeText ? h('span', null, timeText) : null
                )
              : h('span', { className: 'dshpp-meta' }, h('span', null, t.panelHint)),
            h('span', { className: 'dshpp-foot-spacer' }),
            h('button', {
              type: 'button',
              className: 'dshpp-ghost',
              disabled: busy,
              onClick: actions.runBatch,
              title: t.multiCost,
            }, t.multiBtn),
            h('button', {
              type: 'button',
              className: 'dshpp-ghost',
              disabled: busy,
              onClick: actions.retry,
            }, t.panelRetry),
            h('button', {
              type: 'button',
              className: 'dshpp-primary',
              disabled: busy || !state.result,
              onClick: actions.apply,
              title: t.panelApplyTitle,
            }, t.panelApply)
          )
        )
      );
    }
    // ── Composer control ────────────────────────────────────────────
    function makeComposer(getStrings) {
      return function ComposerPolish(props) {
        const t = getStrings();
        const cfg = useSharedConfig();
        const inputActions = props && props.inputActions;
        const useInput = props && props.useInput;
        const sessionId = props && props.sessionId;

        const draft = (typeof useInput === 'function') ? (function () {
          try { return useInput(function (s) { return (s && s.draft) || ''; }) || ''; } catch (e) { return ''; }
        })() : '';

        const btnRef = React.useRef(null);
        const [anchor, setAnchor] = React.useState(null);
        const [busy, setBusy] = React.useState(false);
        const [batchBusy, setBatchBusy] = React.useState(false);
        const [err, setErr] = React.useState('');
        const [open, setOpen] = React.useState(false);
        const [original, setOriginal] = React.useState('');
        const [result, setResult] = React.useState('');
        const [view, setView] = React.useState('diff');
        const [diffMode, setDiffMode] = React.useState(false);
        const [mode, setMode] = React.useState('polish');
        const [strength, setStrength] = React.useState('standard');
        const [selectedModel, setSelectedModel] = React.useState('');
        const [modelOptions, setModelOptions] = React.useState([]);
        const [usage, setUsage] = React.useState(null);
        const [elapsedMs, setElapsedMs] = React.useState(0);
        const [variants, setVariants] = React.useState([]);
        const [selectedVariant, setSelectedVariant] = React.useState('');
        const [history, setHistory] = React.useState([]);

        // Draft text pinned when the panel opened, so live typing cannot corrupt it.
        const sourceRef = React.useRef('');
        const chainRef = React.useRef(null);

        React.useEffect(function () { setErr(''); }, [draft]);

        React.useEffect(function () {
          if (!cfg) return;
          setMode(MODES.indexOf(cfg.mode) >= 0 ? cfg.mode : 'polish');
          setStrength(STRENGTHS.indexOf(cfg.strength) >= 0 ? cfg.strength : 'standard');
        }, [cfg && cfg.mode, cfg && cfg.strength]);

        // Load the model catalog once (only when the panel first opens).
        React.useEffect(function () {
          if (!open || modelOptions.length > 0) return;
          let alive = true;
          getModels().then(function (list) {
            if (alive) setModelOptions(Array.isArray(list) ? list : []);
          }).catch(function () {});
          return function () { alive = false; };
        }, [open]);

        React.useEffect(function () {
          if (!open) return undefined;
          const onKey = function (ev) {
            if (!ev) return;
            if (ev.key === 'Escape') {
              try { ev.stopPropagation(); } catch (e) {}
              setOpen(false);
              return;
            }
            if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
              try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {}
              if (!busy && result) apply();
            }
          };
          window.addEventListener('keydown', onKey);
          return function () { window.removeEventListener('keydown', onKey); };
        }, [open, busy, result]);

        const canWrite = !!inputActions && typeof inputActions.setDraft === 'function';
        const canRun = !busy && !batchBusy && !!draft && !!draft.trim() && canWrite;

        // One-shot self check: record what the slot actually handed us, so a
        // non-responsive button can be diagnosed from the Host log.
        const probedRef = React.useRef(false);
        if (!probedRef.current) {
          probedRef.current = true;
          reportError('probe', {
            message: JSON.stringify({
              hasInputActions: !!inputActions,
              inputActionKeys: inputActions ? Object.keys(inputActions).slice(0, 20) : [],
              hasSetDraft: !!(inputActions && typeof inputActions.setDraft === 'function'),
              hasUseInput: typeof useInput === 'function',
              draftLen: String(draft || '').length,
              sessionId: sessionId ? 'yes' : 'no',
              cfgEnabled: cfg ? cfg.enabled : 'no-config',
              canWrite: canWrite,
              canRun: canRun,
            }),
          });
        }

        const showingResult = chainRef.current !== null && draft === chainRef.current.result;
        const showingOriginal = chainRef.current !== null && draft === chainRef.current.original;

        function routePayload() {
          const payload = { sessionId: sessionId, mode: mode, strength: strength };
          if (selectedModel) {
            const parts = selectedModel.split('::');
            payload.provider = parts[0];
            payload.model = parts[1];
          }
          return payload;
        }

        function pushHistory(text, kind) {
          const snip = String(text).replace(/\s+/g, ' ').trim().slice(0, 80);
          setHistory(function (prev) {
            const next = [{ text: text, snip: snip, label: kind }, ].concat(prev);
            return next.slice(0, HISTORY_MAX);
          });
        }

        async function run(request) {
          const base = request.source;
          if (!base || !base.trim()) { setErr(t.empty); return; }
          setErr('');
          setBusy(true);
          setVariants([]);
          setSelectedVariant('');
          try {
            const res = await polish(base, routePayload());
            if (!res || typeof res.text !== 'string' || !res.text.trim()) {
              setErr(t.errEmpty);
              return;
            }
            setResult(res.text);
            setUsage(res.usage || null);
            setElapsedMs(res.elapsedMs || 0);
            setView('diff');
            pushHistory(res.text, MODES.indexOf(mode) >= 0 ? t[MODE_LABEL_KEY[mode]] : '');
          } catch (e) {
            setErr(errorText(e, t));
          } finally {
            setBusy(false);
          }
        }

        async function runBatch() {
          const base = sourceRef.current || draft;
          if (!base || !base.trim()) { setErr(t.empty); return; }
          setErr('');
          setBatchBusy(true);
          setVariants([]);
          try {
            const res = await polishBatch(base, routePayload());
            const list = (res && res.variants) || [];
            setVariants(list);
            const firstOk = list.filter(function (v) { return v.text; })[0];
            if (firstOk) {
              setSelectedVariant(firstOk.id);
              setResult(firstOk.text);
              setUsage(firstOk.usage || null);
              setElapsedMs(firstOk.elapsedMs || 0);
            }
            pushHistory((firstOk && firstOk.text) || '', t.multiTitle);
          } catch (e) {
            setErr(errorText(e, t));
          } finally {
            setBatchBusy(false);
          }
        }

        function openPanel() {
          if (!draft || !draft.trim()) {
            // Say why nothing happened instead of silently doing nothing.
            setErr(t.empty);
            reportError('openPanel-empty', { message: 'draft was empty; panel not opened' });
            return;
          }
          try {
            const el = btnRef.current;
            if (el && typeof el.getBoundingClientRect === 'function') {
              const r = el.getBoundingClientRect();
              const right = Math.max(12, (window.innerWidth || 1200) - r.right);
              const bottom = Math.max(12, (window.innerHeight || 800) - r.top + 10);
              setAnchor({ right: right, bottom: bottom });
            }
          } catch (e) { /* keep fallback position */ }
          sourceRef.current = draft;
          setOriginal(draft);
          setResult('');
          setUsage(null);
          setElapsedMs(0);
          setVariants([]);
          setSelectedVariant('');
          setView('diff');
          setOpen(true);
          void run({ source: draft });
        }

        function apply() {
          if (!result || !canWrite) return;
          chainRef.current = { original: chainRef.current && showingResult ? chainRef.current.original : (original || sourceRef.current), result: result };
          inputActions.setDraft(result);
          setOpen(false);
        }

        function close() { setOpen(false); }

        function retry() {
          const base = sourceRef.current || draft;
          void run({ source: base });
        }

        function selectVariant(v) {
          setSelectedVariant(v.id);
          setResult(v.text);
          setUsage(v.usage || null);
          setElapsedMs(v.elapsedMs || 0);
        }

        function restoreHistory(item) {
          if (!canWrite || !item || typeof item.text !== 'string') return;
          chainRef.current = { original: sourceRef.current || draft, result: item.text };
          inputActions.setDraft(item.text);
          setOpen(false);
        }

        function doUndo() {
          const c = chainRef.current;
          if (!c || !canWrite) return;
          inputActions.setDraft(c.original);
          setErr('');
        }

        function doRedo() {
          const c = chainRef.current;
          if (!c || !canWrite) return;
          inputActions.setDraft(c.result);
          setErr('');
        }

        const actions = {
          apply: apply,
          close: close,
          retry: retry,
          runBatch: runBatch,
          setMode: function (m) { setMode(m); },
          setStrength: function (s) { setStrength(s); },
          setModel: function (v) { setSelectedModel(v); },
          selectVariant: selectVariant,
          restoreHistory: restoreHistory,
        };

        const panelState = {
          open: open,
          busy: busy,
          batchBusy: batchBusy,
          error: err,
          original: original,
          result: result,
          view: view,
          diffMode: diffMode,
          mode: mode,
          strength: strength,
          selectedModel: selectedModel,
          modelOptions: modelOptions,
          usage: usage,
          elapsedMs: elapsedMs,
          variants: variants,
          selectedVariant: selectedVariant,
          history: history,
          anchor: anchor,
        };

        if (cfg && cfg.enabled === false) return null;

        const mainLabel = busy ? t.working : (showingResult ? t.repolish : t.button);
        const mainTitle = busy ? t.buttonAria : (showingResult ? t.repolishTitle : t.previewTitle);

        return h(React.Fragment, null,
          err && !open ? h('span', { className: 'dshpp-error', role: 'alert', title: err }, err) : null,
          h('button', {
            type: 'button',
            className: 'dshpp-btn',
            ref: btnRef,
            title: mainTitle,
            'aria-label': t.buttonAria,
            'aria-busy': busy ? 'true' : undefined,
            'data-busy': busy ? 'true' : 'false',
            // Stay clickable with an empty draft: a disabled control that looks
            // identical to an idle one is exactly the "click does nothing"
            // confusion this control must avoid.
            disabled: busy,
            onClick: openPanel,
          },
            busy ? h(Spinner) : h(Sparkle),
            h('span', null, mainLabel)
          ),
          // undo / redo pair — only one is shown at a time
          showingResult && !busy && !open ? h('button', {
            type: 'button', className: 'dshpp-btn', title: t.undoTitle,
            onClick: doUndo, style: { marginLeft: 4 },
          }, h('span', null, t.undo)) : null,
          showingOriginal && !busy && !open ? h('button', {
            type: 'button', className: 'dshpp-btn', title: t.redoTitle,
            onClick: doRedo, style: { marginLeft: 4 },
          }, h('span', null, t.redo)) : null,
          h(PanelBoundary, {
            title: t.panelTitle,
            onDismiss: function () { setErr(''); close(); },
          },
            h(PolishPanel, {
              t: t,
              state: panelState,
              actions: actions,
              setView: setView,
              setDiffMode: setDiffMode,
              anchor: anchor,
            })
          )
        );
      };
    }

    // ── Settings ────────────────────────────────────────────────────
    function normalizeConfig(raw, providers) {
      const src = raw || {};
      const list = Array.isArray(providers) ? providers : [];
      let provider = typeof src.provider === 'string' ? src.provider : '';
      let model = typeof src.model === 'string' ? src.model : '';
      const p = list.filter(function (x) { return x.id === provider; })[0];
      if (p) {
        const ms = p.models || [];
        if (!ms.some(function (m) { return m.id === model; })) model = ms[0] ? ms[0].id : '';
      } else if (list.length > 0) {
        // Pinned pair no longer exists: clear it and follow the default instead.
        provider = '';
        model = '';
      }
      return {
        enabled: src.enabled !== false,
        provider: provider,
        model: model,
        strength: STRENGTHS.indexOf(src.strength) >= 0 ? src.strength : 'standard',
        mode: MODES.indexOf(src.mode) >= 0 ? src.mode : 'polish',
        followSession: src.followSession !== false,
        showCost: src.showCost !== false,
        styleNote: typeof src.styleNote === 'string' ? src.styleNote : '',
      };
    }

    function makeSettings(getStrings) {
      return function SettingsPage() {
        const strings = getStrings();
        const t = strings.settings;
        // Strength/mode labels are shared with the panel, so the settings
        // dropdowns read the same top-level strings instead of duplicating them.
        const strengthLabel = function (s) {
          const key = STRENGTH_LABEL_KEY[s];
          return key && strings[key] ? strings[key] : s;
        };
        const modeLabel = function (m) {
          const key = MODE_LABEL_KEY[m];
          return key && strings[key] ? strings[key] : m;
        };
        const [cfg, setCfg] = React.useState(null);
        const [models, setModels] = React.useState([]);
        const [status, setStatus] = React.useState(null);
        const [saving, setSaving] = React.useState(false);

        React.useEffect(function () {
          let alive = true;
          (async function () {
            let c = null;
            let m = [];
            try { c = await getConfig(); } catch (e) {
              if (alive) setStatus({ tone: 'error', text: t.readFailed + (e && e.message ? '：' + e.message : '') });
            }
            try {
              const list = await getModels();
              m = Array.isArray(list) ? list : [];
            } catch (e) { m = []; }
            if (!alive) return;
            setModels(m);
            const base = c || { enabled: true, strength: 'standard', mode: 'polish' };
            publishConfig(base);
            const normalized = normalizeConfig(base, m);
            setCfg(normalized);
            if (m.length === 0) setStatus({ tone: 'error', text: t.noModelsHint });
          })();
          return function () { alive = false; };
        }, []);

        if (!cfg) {
          return h('div', { className: 'dshpp-settings' }, h('div', { className: 'dshpp-status' }, t.loading));
        }

        const providers = Array.isArray(models) ? models : [];
        const currentProvider = providers.filter(function (p) { return p.id === cfg.provider; })[0] || null;
        const modelsOfProvider = currentProvider ? (currentProvider.models || []) : [];

        async function persist(next) {
          setSaving(true);
          setStatus({ tone: '', text: t.saving });
          try {
            const saved = await saveConfig(next);
            publishConfig(saved);
            setCfg(normalizeConfig(saved, providers));
            setStatus({ tone: 'ok', text: t.saved });
          } catch (e) {
            setStatus({ tone: 'error', text: t.failed + (e && e.message ? '：' + e.message : '') });
          } finally {
            setSaving(false);
          }
        }

        function applyPatch(p) {
          const next = normalizeConfig(Object.assign({}, cfg, p), providers);
          setCfg(next);
          void persist(next);
        }

        return h('div', { className: 'dshpp-settings' },
          h('div', { className: 'dshpp-settings-row' },
            h('label', null, t.enabled),
            h('input', { type: 'checkbox', checked: !!cfg.enabled, disabled: saving, onChange: function (e) { applyPatch({ enabled: e.target.checked }); } })
          ),
          h('div', { className: 'dshpp-settings-row' },
            h('label', null, t.followSession),
            h('input', { type: 'checkbox', checked: !!cfg.followSession, disabled: saving, onChange: function (e) { applyPatch({ followSession: e.target.checked }); } })
          ),
          h('div', { className: 'dshpp-settings-row' },
            h('label', null, t.provider),
            h('select', {
              value: cfg.provider || '',
              disabled: providers.length === 0 || saving || cfg.followSession,
              onChange: function (e) { applyPatch({ provider: e.target.value, model: '' }); },
            },
              h('option', { value: '' }, t.followSession),
              providers.map(function (p) { return h('option', { key: p.id, value: p.id }, p.name + ' (' + p.id + ')'); })
            )
          ),
          h('div', { className: 'dshpp-settings-row' },
            h('label', null, t.model),
            h('select', {
              value: cfg.model || '',
              disabled: modelsOfProvider.length === 0 || saving || cfg.followSession,
              onChange: function (e) { applyPatch({ model: e.target.value }); },
            },
              modelsOfProvider.length === 0 ? h('option', { value: '' }, t.modelPlaceholder) : null,
              modelsOfProvider.map(function (m) { return h('option', { key: m.id, value: m.id }, m.name || m.id); })
            )
          ),
          h('div', { className: 'dshpp-settings-row' },
            h('label', null, t.strength),
            h('select', { value: cfg.strength, disabled: saving, onChange: function (e) { applyPatch({ strength: e.target.value }); } },
              STRENGTHS.map(function (s) { return h('option', { key: s, value: s }, strengthLabel(s)); })
            )
          ),
          h('div', { className: 'dshpp-settings-row' },
            h('label', null, t.modeTitle),
            h('select', { value: cfg.mode, disabled: saving, onChange: function (e) { applyPatch({ mode: e.target.value }); } },
              MODES.map(function (m) { return h('option', { key: m, value: m }, modeLabel(m)); })
            )
          ),
          h('div', { className: 'dshpp-settings-row' },
            h('label', null, t.styleNoteTitle),
            h('input', {
              type: 'text',
              value: cfg.styleNote || '',
              disabled: saving,
              placeholder: t.styleNotePlaceholder,
              onChange: function (e) { setCfg(Object.assign({}, cfg, { styleNote: e.target.value })); },
              onBlur: function (e) { applyPatch({ styleNote: e.target.value }); },
            })
          ),
          h('div', { className: 'dshpp-note' }, t.styleNoteHint),
          h('div', { className: 'dshpp-actions' },
            h('button', { type: 'button', className: 'dshpp-save', disabled: saving, onClick: function () { void persist(normalizeConfig(cfg, providers)); } }, t.save),
            status ? h('span', { className: 'dshpp-status', 'data-tone': status.tone }, status.text)
              : h('span', { className: 'dshpp-status' }, t.autoNote)
          )
        );
      };
    }

    // ── Plugin entry ────────────────────────────────────────────────
    const inject = ['slots'];

    function apply(ctx) {
      function getStrings() {
        try {
          const loc = ctx.get && ctx.get('locale');
          if (loc && typeof loc.getLocale === 'function') {
            const snap = loc.getLocale();
            const id = (snap && snap.id) || 'zh';
            return String(id).toLowerCase().startsWith('en') ? S.en : S.zh;
          }
        } catch (e) { /* ignore */ }
        return S.zh;
      }

      const ComposerPolish = makeComposer(getStrings);
      const SettingsPage = makeSettings(getStrings);

      ctx.effect(function () {
        const el = ensureStyle();
        return function () {
          if (el && el.parentNode) el.parentNode.removeChild(el);
        };
      }, 'dsh-prompt-polish: styles');

      getConfig().then(publishConfig).catch(function () {});

      ctx.effect(function () {
        return ctx.slots.inject('conversation.input.right', function () {
          return ctx.slots.register({
            name: 'conversation.input.right',
            id: 'prompt-polish-button',
            order: 12,
            label: function () { return getStrings().button; },
          }, ComposerPolish);
        });
      }, 'dsh-prompt-polish: composer button');

      ctx.effect(function () {
        return ctx.slots.inject('settings.section', function () {
          return ctx.slots.register({
            name: 'settings.section',
            id: 'dsh-prompt-polish-settings',
            order: 62,
            label: function () { return getStrings().settings.title; },
          }, SettingsPage);
        });
      }, 'dsh-prompt-polish: settings section');
    }

    return {
      inject: inject,
      apply: apply,
    };
  },
});
