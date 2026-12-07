/* views/today.js — 今日视图（默认）：hero 渐变横幅 + KPI 大数字 + 今日任务打卡 + 逾期条 + 近7天柱图
 * 只调 Store，不碰 AI。视图统一形状：{ render(), bind(root) }
 */
(function () {
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function short(d) { return d ? d.slice(5).replace('-', '/') : ''; }
  function dot(t) {
    return '<button class="dot ' + t.status + '" data-act="punch" data-id="' + t.id + '" title="点击切换：未开始→进行中→完成"></button>';
  }
  function dueChip(t, today) {
    if (t.status === 'done') return '<span class="due-chip done">已完成</span>';
    if (!t.due) return '';
    if (t.due < today) return '<span class="due-chip over">逾期 ' + (diffDays(t.due, today)) + ' 天</span>';
    if (t.due === today) return '<span class="due-chip today">今天</span>';
    return '<span class="due-chip">' + short(t.due) + '</span>';
  }
  function diffDays(from, to) { return Math.round((new Date(to) - new Date(from)) / 86400000); }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  /* 近7天完成柱图数据 */
  function last7(plan) {
    var out = [], d = new Date();
    for (var i = 6; i >= 0; i--) {
      var day = new Date(d); day.setDate(d.getDate() - i);
      var key = day.getFullYear() + '-' + String(day.getMonth() + 1).padStart(2, '0') + '-' + String(day.getDate()).padStart(2, '0');
      var n = 0;
      (plan ? plan.tasks : []).forEach(function (t) {
        if (t.status === 'done' && t.doneAt && t.doneAt.slice(0, 10) === key) n++;
      });
      out.push({ label: i === 0 ? '今天' : i === 1 ? '昨天' : '周' + '日一二三四五六'[day.getDay()], n: n });
    }
    return out;
  }
  function maxN(arr) { return Math.max.apply(null, arr.map(function (x) { return x.n; }).concat([1])); }

  function render() {
    var plan = Store.active();
    if (!plan) {
      return '<div class="card"><h3>还没有计划</h3><p class="muted">点左下角「＋ 跟 AI 生成新计划」，或去「AI 工坊」说一句话就能开始。</p></div>';
    }
    var s = Store.stats(plan);
    var td = todayStr();
    var todays = plan.tasks.filter(function (t) { return t.status !== 'done' && t.due === td; });
    var overs = plan.tasks.filter(function (t) { return t.status !== 'done' && t.due && t.due < td; });
    var bars = last7(plan);
    var hi = maxN(bars);
    var C = 2 * Math.PI * 36;

    var h = '';
    /* hero */
    h += '<div class="hero">' +
      '<div><div class="hero-date">' + new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }) + '</div>' +
      '<div class="hero-hi">今天要学 ' + (todays.length ? todays.length + ' 项' : '0 项') + (overs.length ? '，还有 ' + overs.length + ' 项逾期' : '') + '</div>' +
      '<p class="hero-sub">「' + esc(plan.name) + '」 · 连续打卡 ' + s.streak + ' 天</p></div>' +
      '<div class="hero-ring"><svg width="84" height="84">' +
      '<circle cx="42" cy="42" r="36" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="8"/>' +
      '<circle cx="42" cy="42" r="36" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + (C * s.pct / 100).toFixed(1) + ' ' + C.toFixed(1) + '"/>' +
      '</svg><div class="pct">' + s.pct + '%</div></div></div>';
    /* KPI */
    var LS = window.LearnStore && window.KO ? LearnStore.stats(window.KO.items.length) : null;
    h += '<div class="kpis">' +
      '<div class="kpi"><div class="kpi-value">' + s.done + '/' + s.total + '</div><div class="kpi-label">已完成</div><div class="kpi-hint">进度 ' + s.pct + '%</div></div>' +
      '<div class="kpi"><div class="kpi-value">' + s.streak + ' 天</div><div class="kpi-label">连续打卡</div><div class="kpi-hint">保持住</div></div>' +
      '<div class="kpi"><div class="kpi-value">' + s.today + '</div><div class="kpi-label">今日待办</div><div class="kpi-hint">' + (todays.length ? esc(todays[0].title).slice(0, 10) + '…' : '今天没有排期') + '</div></div>' +
      '<div class="kpi"><div class="kpi-value' + (s.over ? ' danger' : '') + '">' + s.over + '</div><div class="kpi-label">已逾期</div><div class="kpi-hint">' + (s.over ? '建议去 AI 工坊顺延' : '没有逾期') + '</div></div>' +
      (LS ? '<div class="kpi kpi-learn" data-act="go-learn" title="去「学习」视图"><div class="kpi-value">' + LS.pct + '%</div><div class="kpi-label">知识点掌握</div><div class="kpi-hint">' + (LS.today ? '今天学了 ' + LS.today + ' 个' : '今天还没学，去逛逛 →') + '</div></div>' : '') +
      '</div>';
    /* 逾期提醒条：受「设置 → 逾期任务提醒」开关控制（关闭时只留 KPI 数字） */
    if (overs.length && (window.Settings ? Settings.get('notify') : true)) {
      h += '<div class="over-bar">⚠ 有 ' + overs.length + ' 项任务逾期，最久「' + esc(overs[0].title).slice(0, 14) + '」。去「AI 工坊」说『往后顺延 3 天』即可重排。</div>';
    }
    /* 今日任务 */
    h += '<div class="card"><h3>今日任务</h3>';
    if (todays.length) {
      todays.forEach(function (t) {
        h += '<div class="task ' + t.status + '">' + dot(t) +
          '<div class="task-title"><div class="t">' + esc(t.title) + '</div>' +
          '<div class="task-meta">' + (t.note ? esc(t.note).slice(0, 24) : '阶段 ' + (t.phase || '—')) + '</div></div>' +
          dueChip(t, td) + '</div>';
      });
    } else {
      h += '<p class="muted">今天没有排期任务。去「计划」看看下一步，或去「AI 工坊」让 AI 重排节奏。</p>';
    }
    h += '</div>';
    /* 近7天柱图 */
    h += '<div class="card"><h3>近 7 天完成</h3><div class="bars">';
    bars.forEach(function (b) {
      h += '<div class="bar' + (b.n ? '' : ' zero') + '"><i style="height:' + Math.round(b.n / hi * 56) + 'px"></i><span>' + b.label + '</span></div>';
    });
    h += '</div></div>';
    return h;
  }

  function bind(root) {
    root.addEventListener('click', function (e) {
      var g = e.target.closest('[data-act="go-learn"]');
      if (g) { App.show('learn'); return; }
      var d = e.target.closest('[data-act="punch"]');
      if (!d) return;
      var plan = Store.active(); if (!plan) return;
      var t = Store.findTask(plan.id, d.dataset.id); if (!t) return;
      var next = { todo: 'doing', doing: 'done', done: 'todo' }[t.status];
      Store.setTask(plan.id, t.id, { status: next });
      App.rerender();  /* 数据少，整视图重绘最直观 */
    });
  }

  window.Views = window.Views || {};
  window.Views.today = { render: render, bind: bind };
})();
