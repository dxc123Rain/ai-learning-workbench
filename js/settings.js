/* settings.js — 个性化设置面板（右侧抽屉）
 * 只调 Settings 读写 + 必要时通知 App 联动（rerender / show），不含业务逻辑。
 * 打开即重绘：面板内容永远从 Settings.state 现值渲染，改完即时刷新 on 态。
 */
(function () {
  /* script 在 body 尾执行，DOM 已就绪；Node 冒烟环境无 document 时安全为 null */
  var mask = (typeof document !== 'undefined') ? document.getElementById('settings-mask') : null;
  var drawer = (typeof document !== 'undefined') ? document.getElementById('settings-drawer') : null;
  var bound = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* 分段选择控件：一行互斥按钮，当前值高亮 */
  function seg(key, opts, cur) {
    return '<div class="seg" data-key="' + key + '">' + opts.map(function (o) {
      var v = (typeof o.v === 'boolean') ? (o.v ? '1' : '0') : String(o.v);
      return '<button type="button" data-v="' + v + '"' + (o.v === cur ? ' class="on"' : '') + '>' + esc(o.label) + '</button>';
    }).join('') + '</div>';
  }

  function row(name, desc, ctrl) {
    return '<div class="set-row"><div class="set-name">' + esc(name) + '</div>' +
      (desc ? '<div class="set-desc">' + esc(desc) + '</div>' : '') + ctrl + '</div>';
  }

  function render() {
    var s = Settings.state;
    drawer.innerHTML =
      '<div class="sd-head"><span>⚙ 个性化设置</span><button id="sd-close" class="sd-close" title="关闭（Esc）">✕</button></div>' +
      '<div class="sd-body">' +
      '<div class="set-group">外观</div>' +
      row('主题', '深色适合夜间，浅色适合白天；「跟随系统」随系统设置自动切换',
        seg('theme', [{ v: 'light', label: '浅色' }, { v: 'auto', label: '跟随系统' }, { v: 'dark', label: '深色' }], s.theme)) +
      row('界面大小', '整体放大或缩小界面文字与卡片，适合长时间阅读或小屏',
        seg('fontScale', [{ v: 'compact', label: '紧凑' }, { v: 'std', label: '标准' }, { v: 'big', label: '宽松' }], s.fontScale)) +
      '<div class="set-group">显示</div>' +
      row('启动视图', '每次打开工作台时先看到的页面，选择后立即跳转体验',
        seg('defaultView', [{ v: 'today', label: '今日' }, { v: 'plan', label: '计划' }, { v: 'learn', label: '学习' }, { v: 'copilot', label: 'AI 工坊' }], s.defaultView)) +
      '<div class="set-group">通知</div>' +
      row('逾期任务提醒', '开启后在今日视图顶部显示逾期提醒条，并在「今日」菜单上显示红点徽标；关闭后仅保留统计数字',
        seg('notify', [{ v: true, label: '开启' }, { v: false, label: '关闭' }], s.notify)) +
      '</div>' +
      '<div class="sd-foot">' +
      '<div class="set-hint">所有修改即时生效并自动保存，刷新页面后仍保留。</div>' +
      '<button id="sd-reset" class="sd-reset">恢复默认设置</button>' +
      '</div>';
  }

  function open() {
    if (!mask) return;
    render();
    mask.hidden = false;
  }
  function close() {
    if (!mask) return;
    mask.hidden = true;
  }

  function bind() {
    if (bound || !drawer) return;
    bound = true;

    /* 抽屉内交互：统一 click 委托（抽屉 DOM 是静态骨架，不随开关注册重复） */
    drawer.addEventListener('click', function (e) {
      var b = e.target.closest('.seg [data-v]');
      if (b) {
        var wrap = b.parentElement;
        var k = wrap.dataset.key;
        var v = b.dataset.v;
        if (k === 'notify') v = (v === '1');
        var ok = Settings.set(k, v);
        if (ok) {
          /* 联动：视图内提醒条随 notify 显隐；启动视图立即体验 */
          if (k === 'notify' && window.App) App.rerender();
          if (k === 'defaultView' && window.App) App.show(v);
          render();          /* 重绘 on 态（defaultView 跳转后当前视图变化，面板保持打开） */
          if (window.App) App.toast('已保存');
        }
        return;
      }
      if (e.target.closest('#sd-close')) { close(); return; }
      if (e.target.closest('#sd-reset')) {
        Settings.reset();
        if (window.App) { App.rerender(); App.toast('已恢复默认设置'); }
        render();
      }
    });

    /* 点遮罩空白处关闭 */
    mask.addEventListener('click', function (e) {
      if (e.target === mask) close();
    });

    /* Esc 关闭 */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !mask.hidden) close();
    });
  }

  window.SettingsPanel = {
    open: function () { bind(); open(); },
    close: close
  };
})();
