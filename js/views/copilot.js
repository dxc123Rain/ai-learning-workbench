/* views/copilot.js — AI 工坊：对话生成/调整计划，结果先预览、确认才写入
 * 调 AI.generatePlan / AI.adjustPlan 与 Store。
 * 对话流存内存（刷新清空；采用过的计划都在 Store 里，不丢数据）。
 * 视图统一形状：{ render(), bind(root) }
 */
(function () {
  var msgs = [];        /* {role:'user'|'ai', text} */
  var pending = null;   /* 待确认草稿 { type:'gen'|'adj', name, goal, tasks, note } */
  var ADJ_RE = /(推迟|顺延|延后|往后|挪|重排|节奏|每天|隔天|放宽|收紧|太紧|太赶|太密|提前|压缩|赶一|抓紧|紧凑)/;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function short(d) { return d ? d.slice(5) : ''; }

  function chatHtml() {
    var h = '';
    msgs.forEach(function (m, i) {
      if (m.role === 'user') { h += '<div class="msg user">' + esc(m.text) + '</div>'; }
      else if (m.card === 'preview') { h += previewCard(i); }
      else { h += '<div class="msg ai">' + esc(m.text) + '</div>'; }
    });
    return h;
  }
  function previewCard(i) {
    var p = pending; if (!p) return '';
    var h = '<div class="preview-card"><div class="pc-head">✦ ' +
      (p.type === 'gen' ? '新计划预览：' + esc(p.name) : '调整预览：「' + esc(Store.active().name) + '」') + '</div>';
    p.tasks.slice(0, 6).forEach(function (t) {
      h += '<div class="task" style="padding:6px 0;border-bottom:1px dashed var(--line)">' +
        '<div class="task-title"><div class="t" style="font-size:13px">' + esc(t.title) + '</div></div>' +
        (t.due ? '<span class="due-chip">' + short(t.due) + '</span>' : '') + '</div>';
    });
    if (p.tasks.length > 6) h += '<div class="muted" style="font-size:12px;margin:6px 0">…共 ' + p.tasks.length + ' 个任务</div>';
    h += '<div class="pc-note">' + esc(p.note) + '</div>';
    h += '<div class="pc-actions">' +
      '<button class="pc-btn primary" data-act="adopt">' + (p.type === 'gen' ? '采用为新计划' : '应用到当前计划') + '</button>' +
      '<button class="pc-btn ghost" data-act="drop">放弃</button></div></div>';
    return h;
  }

  function render() {
    var h = '<div class="card"><h3>AI 工坊 · 计划的生成与调整都在这里</h3>' +
      '<div class="chat-list" id="chat-list">' + chatHtml() + '</div>' +
      '<div class="chat-input-row">' +
      '<input id="chat-input" type="text" autocomplete="off" placeholder="例：帮我生成一个两周的 AI 通识入门计划">' +
      '<button id="chat-send" class="send-btn">✦ 发送</button></div>' +
      '<div class="suggest">试试：<b data-q="帮我生成一个两周 AI 通识计划">生成计划</b> ·' +
      ' <b data-q="从明天开始每天 1 章">重排节奏</b> · <b data-q="往后顺延 3 天">顺延</b> ·' +
      ' <b data-q="太紧了，放宽一倍">放宽</b></div>' +
      '<div class="muted" style="font-size:11px;margin-top:8px">对话不会保存（刷新即清）；「采用/应用」过的计划才会保存到本机。</div>' +
      '</div>';
    if (!msgs.length) {
      h += '<div class="card"><h3>怎么用</h3><p class="muted" style="margin:0">说一句学习目标（含时长更好，如「两周」），AI 挑出对应阶段的任务并排好日期；' +
        '对现有计划可以说「往后顺延 3 天」「从明天开始每天 1 章」「太紧了放宽一倍」。所有结果先预览，你点按钮才生效。</p></div>';
    }
    return h;
  }

  function bind(root) {
    var send = function () {
      var input = root.querySelector('#chat-input');
      var text = (input.value || '').trim();
      if (!text) return;
      input.value = '';
      msgs.push({ role: 'user', text: text });
      pending = null;
      App.rerender();
      root.querySelector('#chat-input').focus();

      var plan = Store.active();
      var wantAdj = ADJ_RE.test(text) && plan;
      if (wantAdj) {
        AI.adjustPlan(plan, text).then(function (r) {
          if (r.ok) { pending = { type: 'adj', tasks: r.plan.tasks, note: r.changes.join('\n') }; msgs.push({ role: 'ai', card: 'preview' }); }
          else msgs.push({ role: 'ai', text: r.changes.join('\n') });
          App.rerender();
        });
      } else {
        AI.generatePlan({ goal: text }).then(function (r) {
          if (r.ok && r.tasks.length) {
            pending = { type: 'gen', name: r.name, goal: r.goal, tasks: r.tasks, note: r.note };
            msgs.push({ role: 'ai', card: 'preview' });
          } else {
            msgs.push({ role: 'ai', text: '这个目标我暂时没匹配到合适的任务，换个说法试试（比如提到 Python、大模型、智能体、部署）。\n（本地规则引擎，接真模型后能力会增强）' });
          }
          App.rerender();
        });
      }
    };
    root.querySelector('#chat-send').addEventListener('click', send);
    root.querySelector('#chat-input').addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });

    root.addEventListener('click', function (e) {
      var sug = e.target.closest('[data-q]');
      if (sug) { root.querySelector('#chat-input').value = sug.dataset.q; send(); return; }
      var act = (e.target.closest('[data-act]') || {}).dataset ? e.target.closest('[data-act]').dataset.act : null;
      if (act === 'adopt' && pending) {
        if (pending.type === 'gen') {
          Store.createPlan(pending.name, pending.goal, pending.tasks);
          msgs.push({ role: 'ai', text: '已采用「' + pending.name + '」，左上角可以切换计划。去「今日」开始学习吧。' });
        } else {
          Store.applyTasks(Store.active().id, pending.tasks);
          msgs.push({ role: 'ai', text: '已应用调整。去「计划」查看新排期。' });
        }
        pending = null;
        App.rerender();
      } else if (act === 'drop' && pending) {
        pending = null;
        msgs.push({ role: 'ai', text: '已放弃本次结果，不影响已有计划。' });
        App.rerender();
      }
    });
  }

  window.Views = window.Views || {};
  window.Views.copilot = { render: render, bind: bind };
})();
