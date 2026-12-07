/* app.js — 应用入口：初始化、视图路由、侧栏（计划切换/新建/备份）、弹窗与 toast
 * 不含任何视图的渲染细节（渲染在各 views/*.js）
 */
(function () {
  var view = 'today';   /* 当前视图：today | plan | learn | copilot */
  var VIEWS = ['today', 'plan', 'learn', 'copilot'];

  var App = {
    /* ---------- 视图路由 ---------- */
    show: function (name) {
      if (VIEWS.indexOf(name) < 0) name = 'today';
      view = name;
      /* 不写 location.hash：hash 只作为「外部直达」的一次性输入（启动时消费后即清），
       * 避免刷新时上次停留的 hash 压过用户设置的启动视图 */
      document.querySelectorAll('#side-nav .nav-btn').forEach(function (b) {
        b.classList.toggle('on', b.dataset.view === name);
      });
      this.rerender();
    },
    rerender: function () {
      /* 每次重渲染都换一个干净的容器（浅克隆不带旧监听器），
       * 避免 bind 在同一元素上重复挂载、点击事件被放大 */
      var el = document.getElementById('view');
      var fresh = el.cloneNode(false);
      el.parentNode.replaceChild(fresh, el);
      fresh.innerHTML = Views[view].render();
      Views[view].bind(fresh);
      this.refreshSide();
    },
    refreshSide: function () {
      var sel = document.getElementById('plan-select');
      var p = Store.active();
      sel.innerHTML = Store.state.plans.map(function (x) {
        return '<option value="' + x.id + '"' + (p && x.id === p.id ? ' selected' : '') + '>' + x.name + '</option>';
      }).join('') || '<option value="">（还没有计划）</option>';
      /* 「今日」按钮逾期徽标：通知开关开启且有逾期时显示红点数字 */
      var tb = document.querySelector('#side-nav .nav-btn[data-view="today"]');
      if (tb) {
        var n = 0;
        if (window.Settings && Settings.get('notify') && p) {
          n = Store.stats(p).over || 0;
        }
        if (n > 0) { tb.dataset.n = n; tb.classList.add('badge'); }
        else { tb.classList.remove('badge'); delete tb.dataset.n; }
      }
    },

    /* ---------- 弹窗 / toast ---------- */
    modal: function (html) {
      document.getElementById('modal').innerHTML = html;
      document.getElementById('modal-mask').hidden = false;
    },
    closeModal: function () { document.getElementById('modal-mask').hidden = true; },
    toast: function (text) {
      var t = document.getElementById('toast');
      t.textContent = text; t.hidden = false;
      clearTimeout(this._tt);
      this._tt = setTimeout(function () { t.hidden = true; }, 2200);
    },

    /* ---------- 任务编辑弹窗（plan.js 调用） ---------- */
    editTaskModal: function (planId, taskId) {
      var t = Store.findTask(planId, taskId); if (!t) return;
      var phases = window.SEED.phases || [];
      var opt = function (v, label, cur) { return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + label + '</option>'; };
      this.modal(
        '<h3>编辑任务</h3>' +
        '<label>标题</label><input id="m-title" value="' + t.title.replace(/"/g, '&quot;') + '">' +
        '<label>备注</label><textarea id="m-note">' + (t.note || '') + '</textarea>' +
        '<label>阶段</label><select id="m-phase">' + opt('', '未分阶段', t.phase) +
        phases.map(function (p) { return opt(p.id, p.id + ' · ' + p.name, t.phase); }).join('') + '</select>' +
        '<label>状态</label><select id="m-status">' + opt('todo', '未开始', t.status) + opt('doing', '进行中', t.status) + opt('done', '已完成', t.status) + '</select>' +
        '<label>截止日期</label><input id="m-due" type="date" value="' + (t.due || '') + '">' +
        '<div class="modal-actions">' +
        '<button class="m-btn danger" id="m-del">删除任务</button>' +
        '<button class="m-btn ghost" id="m-cancel">取消</button>' +
        '<button class="m-btn primary" id="m-save">保存</button></div>'
      );
      var self = this;
      document.getElementById('m-cancel').onclick = function () { self.closeModal(); };
      document.getElementById('m-save').onclick = function () {
        Store.setTask(planId, taskId, {
          title: document.getElementById('m-title').value.trim() || t.title,
          note: document.getElementById('m-note').value.trim(),
          phase: document.getElementById('m-phase').value,
          status: document.getElementById('m-status').value,
          due: document.getElementById('m-due').value || null
        });
        self.closeModal(); self.rerender(); self.toast('任务已保存');
      };
      document.getElementById('m-del').onclick = function () {
        Store.removeTask(planId, taskId);
        self.closeModal(); self.rerender(); self.toast('任务已删除');
      };
    },

    /* ---------- 计划编辑弹窗（plan.js 调用） ---------- */
    editPlanModal: function (planId) {
      var p = Store.get(planId); if (!p) return;
      this.modal(
        '<h3>编辑计划</h3>' +
        '<label>计划名称</label><input id="m-name" value="' + p.name.replace(/"/g, '&quot;') + '">' +
        '<label>学习目标</label><textarea id="m-goal">' + (p.goal || '') + '</textarea>' +
        '<div class="modal-actions">' +
        '<button class="m-btn danger" id="m-delplan">删除整个计划</button>' +
        '<button class="m-btn ghost" id="m-cancel">取消</button>' +
        '<button class="m-btn primary" id="m-saveplan">保存</button></div>'
      );
      var self = this;
      document.getElementById('m-cancel').onclick = function () { self.closeModal(); };
      document.getElementById('m-saveplan').onclick = function () {
        Store.updatePlan(planId, {
          name: document.getElementById('m-name').value.trim() || p.name,
          goal: document.getElementById('m-goal').value.trim()
        });
        self.closeModal(); self.rerender(); self.toast('计划已保存');
      };
      document.getElementById('m-delplan').onclick = function () {
        Store.deletePlan(planId);
        self.closeModal(); self.rerender(); self.toast('计划已删除');
      };
    }
  };

  /* ---------- 启动 ---------- */
  Settings.init();                       /* 个性化设置：读取/修补 + 落 data-theme/data-font */
  Settings.apply();
  Store.init(window.SEED && window.SEED.plan);
  LearnStore.init();
  /* 启动视图：地址栏 hash 作为一次性「直达」输入（消费后即清），否则用用户设置的启动视图 */
  (function () {
    var h = (location.hash || '').slice(1);
    var start = (VIEWS.indexOf(h) >= 0) ? h : (Settings.get('defaultView') || 'today');
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
    App.show(start);
  })();

  document.getElementById('side-nav').addEventListener('click', function (e) {
    var b = e.target.closest('.nav-btn');
    if (b) App.show(b.dataset.view);
  });
  document.getElementById('plan-select').addEventListener('change', function () {
    Store.setActive(this.value); App.rerender();
  });
  document.getElementById('btn-new').addEventListener('click', function () {
    App.show('copilot');
    var i = document.getElementById('chat-input');
    if (i) { i.focus(); i.placeholder = '想让 AI 做什么？例：帮我生成一个两周 Python 计划'; }
  });
  /* 个性化设置入口 */
  document.getElementById('btn-settings').addEventListener('click', function () {
    SettingsPanel.open();
  });
  window.addEventListener('hashchange', function () {
    var h = location.hash.slice(1);
    if (VIEWS.indexOf(h) >= 0 && h !== view) App.show(h);
  });

  /* 备份：导出全部数据 / 导入恢复 */
  document.getElementById('btn-export').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(Store.exportState(), null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'AI学习工作台备份_' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  document.getElementById('btn-import').addEventListener('click', function () {
    document.getElementById('file-import').click();
  });
  document.getElementById('file-import').addEventListener('change', function () {
    var f = this.files[0]; this.value = '';
    if (!f) return;
    var r = new FileReader();
    var self = App;
    r.onload = function () {
      var err = null;
      try { err = Store.importState(JSON.parse(r.result)); }
      catch (e) { err = '不是合法的 JSON 文件'; }
      if (err) { self.toast('导入失败：' + err); return; }
      self.rerender(); self.toast('恢复完成');
    };
    r.readAsText(f, 'utf-8');
  });

  /* 点击遮罩关闭弹窗 */
  document.getElementById('modal-mask').addEventListener('click', function (e) {
    if (e.target === this) App.closeModal();
  });

  window.App = App;
})();
