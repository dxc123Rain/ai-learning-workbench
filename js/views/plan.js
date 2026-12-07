/* views/plan.js — 计划视图：进度条 + 状态/阶段筛选 + 按阶段分组任务 + 任务/计划编辑弹窗
 * 只调 Store。视图统一形状：{ render(), bind(root) }
 */
(function () {
  var fStatus = 'all', fPhase = 'all';   /* 筛选状态（内存级，刷新回全部） */
  var STATUS = { todo: '未开始', doing: '进行中', done: '已完成' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function phaseName(p) {
    var one = (window.SEED.phases || []).filter(function (x) { return x.id === p; })[0];
    return one ? one.id + ' · ' + one.name : (p || '未分阶段');
  }
  function dot(t) {
    return '<button class="dot ' + t.status + '" data-act="punch" data-id="' + t.id + '" title="点击切换状态"></button>';
  }
  function dueChip(t, td) {
    if (t.status === 'done') return '<span class="due-chip done">已完成</span>';
    if (!t.due) return '<span class="due-chip">未排期</span>';
    if (t.due < td) return '<span class="due-chip over">逾期</span>';
    if (t.due === td) return '<span class="due-chip today">今天</span>';
    return '<span class="due-chip">' + t.due.slice(5) + '</span>';
  }

  function render() {
    var plan = Store.active();
    if (!plan) {
      return '<div class="card"><h3>还没有计划</h3><p class="muted">去「AI 工坊」说一句话生成第一个计划。</p></div>';
    }
    var s = Store.stats(plan);
    var td = todayStr();
    var phases = [];
    plan.tasks.forEach(function (t) { if (t.phase && phases.indexOf(t.phase) < 0) phases.push(t.phase); });

    var h = '';
    /* 计划头卡 */
    h += '<div class="card"><div style="display:flex;align-items:flex-start;gap:12px">' +
      '<div style="flex:1;min-width:0"><h3 style="margin:0">' + esc(plan.name) + '</h3>' +
      '<p class="muted" style="margin:4px 0 10px;font-size:12px">' + (plan.goal ? esc(plan.goal) : '（没写学习目标）') + '</p>' +
      '<div class="progress-line"><i style="width:' + s.pct + '%"></i></div>' +
      '<div class="muted" style="font-size:12px">' + s.done + '/' + s.total + ' 完成 · ' + s.doing + ' 进行中 · ' + s.over + ' 逾期 · 连续打卡 ' + s.streak + ' 天</div></div>' +
      '<button class="task-edit" data-act="edit-plan">✎ 编辑计划</button></div></div>';

    /* 筛选 chips */
    h += '<div class="chips">';
    [['all', '全部'], ['todo', '未开始'], ['doing', '进行中'], ['done', '已完成'], ['over', '逾期']].forEach(function (x) {
      h += '<button class="chip' + (fStatus === x[0] ? ' on' : '') + '" data-act="f-status" data-v="' + x[0] + '">' + x[1] + '</button>';
    });
    h += '<span style="width:10px"></span>';
    h += '<button class="chip' + (fPhase === 'all' ? ' on' : '') + '" data-act="f-phase" data-v="all">全部阶段</button>';
    phases.forEach(function (p) {
      h += '<button class="chip' + (fPhase === p ? ' on' : '') + '" data-act="f-phase" data-v="' + p + '">' + p + '</button>';
    });
    h += '</div>';

    /* 任务分组 */
    var list = plan.tasks.filter(function (t) {
      if (fStatus === 'over') return t.status !== 'done' && t.due && t.due < td;
      if (fStatus !== 'all' && t.status !== fStatus) return false;
      if (fPhase !== 'all' && t.phase !== fPhase) return false;
      return true;
    });
    if (!list.length) {
      h += '<div class="card"><p class="muted">没有符合条件的任务。换个筛选条件试试。</p></div>';
      return h;
    }
    var groups = {};
    list.forEach(function (t) { var k = t.phase || ''; (groups[k] = groups[k] || []).push(t); });
    Object.keys(groups).forEach(function (k) {
      h += '<div class="card"><div class="group-head">' + phaseName(k) + ' <span class="n">' + groups[k].length + ' 项</span></div>';
      groups[k].forEach(function (t) {
        h += '<div class="task ' + t.status + '">' + dot(t) +
          '<div class="task-title"><div class="t">' + esc(t.title) + '</div>' +
          (t.note ? '<div class="task-meta">' + esc(t.note).slice(0, 30) + '</div>' : '') + '</div>' +
          dueChip(t, td) +
          '<button class="task-edit" data-act="edit-task" data-id="' + t.id + '">✎</button></div>';
      });
      h += '</div>';
    });
    return h;
  }

  function bind(root) {
    root.addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var plan = Store.active(); if (!plan) return;
      var act = el.dataset.act;

      if (act === 'punch') {
        var t = Store.findTask(plan.id, el.dataset.id); if (!t) return;
        Store.setTask(plan.id, t.id, { status: { todo: 'doing', doing: 'done', done: 'todo' }[t.status] });
        App.rerender();
      } else if (act === 'f-status') {
        fStatus = el.dataset.v; App.rerender();
      } else if (act === 'f-phase') {
        fPhase = el.dataset.v; App.rerender();
      } else if (act === 'edit-task') {
        App.editTaskModal(plan.id, el.dataset.id);
      } else if (act === 'edit-plan') {
        App.editPlanModal(plan.id);
      }
    });
  }

  window.Views = window.Views || {};
  window.Views.plan = { render: render, bind: bind };
})();
