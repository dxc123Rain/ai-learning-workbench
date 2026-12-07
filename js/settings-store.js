/* settings-store.js — 个性化设置的数据与持久化（键 aiwb_settings_v4，与计划/学习数据完全隔离）
 * 职责边界：只管「非业务偏好」的存取校验与 DOM 应用（theme/fontScale），
 * 不碰任何视图渲染；视图/提醒逻辑通过 Settings.get() 自行读取。
 * 可设置项（全部带合法值表，非法值一律按默认处理）：
 *   theme       light | dark | auto（跟随系统）
 *   fontScale   compact | std | big（界面大小）
 *   defaultView today | plan | learn | copilot（启动视图）
 *   notify      true | false（逾期提醒条 + 今日侧栏徽标）
 */
(function () {
  var KEY = 'aiwb_settings_v4';
  var LS = (typeof window !== 'undefined' && window.localStorage) || null;

  var DEFAULTS = { theme: 'auto', fontScale: 'std', defaultView: 'today', notify: true };
  var ALLOWED = {
    theme: ['light', 'dark', 'auto'],
    fontScale: ['compact', 'std', 'big'],
    defaultView: ['today', 'plan', 'learn', 'copilot'],
    notify: [true, false]
  };

  function valid(k, v) {
    return Object.prototype.hasOwnProperty.call(ALLOWED, k) && ALLOWED[k].indexOf(v) >= 0;
  }

  var Settings = {
    state: {},

    /* 读取 + 校验合并：损坏 JSON / 缺字段 / 非法值 → 全部落回默认，绝不让坏数据上屏 */
    init: function () {
      var raw = null;
      try { raw = JSON.parse(LS ? LS.getItem(KEY) : null); } catch (e) { raw = null; }
      this.state = {};
      var self = this;
      Object.keys(DEFAULTS).forEach(function (k) {
        self.state[k] = (raw && valid(k, raw[k])) ? raw[k] : DEFAULTS[k];
      });
      this.save();  /* 顺带把修补后的合法态写回，清掉脏数据 */
      return this.state;
    },

    get: function (k) {
      return (k in this.state) ? this.state[k] : DEFAULTS[k];
    },

    /* 只接受合法值；写入后立即持久化并应用（即时生效） */
    set: function (k, v) {
      if (!valid(k, v)) return false;
      this.state[k] = v;
      this.save();
      this.apply();
      return true;
    },

    reset: function () {
      this.state = {};
      var self = this;
      Object.keys(DEFAULTS).forEach(function (k) { self.state[k] = DEFAULTS[k]; });
      this.save();
      this.apply();
      return this.state;
    },

    save: function () {
      if (!LS) return;
      try { LS.setItem(KEY, JSON.stringify(this.state)); } catch (e) { /* 隐私模式/配额满：内存态仍可用 */ }
    },

    /* 把 theme / fontScale 落到 <html> 属性上，由 CSS 变量接管外观 */
    apply: function () {
      if (typeof document === 'undefined' || !document.documentElement) return;
      var root = document.documentElement;
      root.setAttribute('data-theme', this.get('theme'));
      root.setAttribute('data-font', this.get('fontScale'));
    }
  };

  window.Settings = Settings;
})();
