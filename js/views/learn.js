/* views/learn.js — 学习视图：知识点目录树 + 知识点卡（流程图/术语/自评）+ 翻面卡练习 + 复习队列
 * 数据来自 window.KO（js/ko/*.js），状态存 LearnStore（aiwb_learn_v4）。
 * 视图形状：{ render(), bind(root) }，与 today/plan/copilot 一致。
 */
(function () {
  var mode = 'browse';          /* browse | review */
  var cur = 'c1-1';             /* 当前知识点 id */
  var openP = 'p1';             /* 展开的部分 */
  var openCh = 1;               /* 展开的章 */
  var kw = '';                  /* 搜索词 */
  var review = { list: [], idx: 0, showAns: false, done: 0 };

  var K = window.KO;
  var all = K.items;
  var byId = {};
  all.forEach(function (i) { byId[i.id] = i; });

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function lvDot(id) {
    var lv = LearnStore.get(id).level;
    var c = lv === 2 ? 'ok' : lv === 1 ? 'half' : 'none';
    return '<i class="kd kd-' + c + '"></i>';
  }

  /* ---------- 流程图 SVG：分层有向图 ---------- */
  function flowSVG(flow) {
    var labels = flow.n, edges = flow.e, n = labels.length;
    var level = new Array(n).fill(0);
    for (var it = 0; it < n; it++) {
      var changed = false;
      edges.forEach(function (x) {
        var nl = level[x[0]] + 1;
        if (nl > level[x[1]]) { level[x[1]] = nl; changed = true; }
      });
      if (!changed) break;
    }
    var layers = [];
    for (var i = 0; i < n; i++) (layers[level[i]] = layers[level[i]] || []).push(i);

    /* 节点尺寸：>9 字折两行 */
    var two = labels.map(function (t) { return t.length > 9; });
    var NW = labels.map(function (t, i) { return Math.max(78, Math.min(160, (two[i] ? Math.ceil(t.length / 2) : t.length) * 15 + 26)); });
    var NH = two.map(function (b) { return b ? 52 : 38; });
    var GAPX = 20, GAPY = 26;

    var W = 20;
    layers.forEach(function (layer) {
      var lw = layer.reduce(function (s, i) { return s + NW[i]; }, 0) + GAPX * Math.max(0, layer.length - 1);
      if (lw > W) W = lw;
    });
    W += 20;
    var pos = [];
    var y = 10;
    layers.forEach(function (layer) {
      var lw = layer.reduce(function (s, i) { return s + NW[i]; }, 0) + GAPX * Math.max(0, layer.length - 1);
      var x = (W - lw) / 2;
      layer.forEach(function (i) { pos[i] = { x: x, y: y }; x += NW[i] + GAPX; });
      var hmax = Math.max.apply(null, layer.map(function (i) { return NH[i]; }));
      y += hmax + GAPY;
    });
    var H = y - GAPY + 10;

    var svg = '<svg class="flow" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="流程图">';
    /* 边（先画线，节点盖上面） */
    edges.forEach(function (x) {
      var a = pos[x[0]], b = pos[x[1]];
      var x1 = a.x + NW[x[0]] / 2, y1 = a.y + NH[x[0]];
      var x2 = b.x + NW[x[1]] / 2, y2 = b.y;
      var mid = y1 + (y2 - y1) / 2;
      svg += '<path class="fe" d="M' + x1 + ' ' + y1 + ' V' + mid + ' H' + x2 + ' V' + (y2 - 7) + '"/>';
      svg += '<polygon class="fa" points="' + (x2 - 5) + ',' + (y2 - 8) + ' ' + (x2 + 5) + ',' + (y2 - 8) + ' ' + x2 + ',' + y2 + '"/>';
    });
    /* 节点 */
    labels.forEach(function (t, i) {
      var p = pos[i];
      svg += '<g class="fn"><rect x="' + p.x + '" y="' + p.y + '" width="' + NW[i] + '" height="' + NH[i] + '" rx="10"/>';
      if (two[i]) {
        var cut = Math.ceil(t.length / 2);
        svg += '<text x="' + (p.x + NW[i] / 2) + '" y="' + (p.y + NH[i] / 2 - 4) + '"><tspan x="' + (p.x + NW[i] / 2) + '" dy="0">' + esc(t.slice(0, cut)) + '</tspan><tspan x="' + (p.x + NW[i] / 2) + '" dy="16">' + esc(t.slice(cut)) + '</tspan></text>';
      } else {
        svg += '<text x="' + (p.x + NW[i] / 2) + '" y="' + (p.y + NH[i] / 2 + 5) + '">' + esc(t) + '</text>';
      }
      svg += '</g>';
    });
    return svg + '</svg>';
  }

  /* ---------- 目录树 ---------- */
  function match(it) {
    return !kw || (it.title + it.core + (it.sub || '') + it.sum).toLowerCase().indexOf(kw.toLowerCase()) >= 0;
  }
  function treeHTML() {
    var h = '';
    K.parts.forEach(function (p) {
      var items = all.filter(function (i) { return i.ch >= p.from && i.ch <= p.to; });
      if (!items.some(match)) return;
      var open = p.id === openP;
      h += '<div class="tree-part' + (open ? ' open' : '') + '"><button class="tp-head" data-act="tp" data-p="' + p.id + '">' +
        (open ? '▾' : '▸') + ' 第' + p.id.slice(1) + '部分 · ' + esc(p.name) +
        ' <span class="tp-n">' + items.filter(function (i) { return LearnStore.get(i.id).level === 2; }).length + '/' + items.length + '</span></button>';
      if (open) {
        var lastCh = -1;
        items.forEach(function (i) {
          if (!match(i)) return;
          if (i.ch !== lastCh) {
            lastCh = i.ch;
            var chOpen = i.ch === openCh;
            var chItems = all.filter(function (x) { return x.ch === i.ch; });
            h += '<button class="tp-ch' + (chOpen ? ' open' : '') + '" data-act="tc" data-ch="' + i.ch + '">' +
              (chOpen ? '▾' : '▸') + ' ' + esc(K.chapters[i.ch]) + ' <span class="tp-n">' + chItems.filter(function (x) { return LearnStore.get(x.id).level === 2; }).length + '/' + chItems.length + '</span></button>';
            /* 展开的章：输出该章全部知识点（同章后续条目不再走外层重复输出） */
            if (chOpen) {
              chItems.forEach(function (x) {
                if (!match(x)) return;
                h += '<button class="tp-item' + (x.id === cur && mode === 'browse' ? ' on' : '') + '" data-act="ti" data-id="' + x.id + '">' +
                  lvDot(x.id) + '<span>' + esc(x.title) + '</span></button>';
              });
            }
          }
        });
      }
      h += '</div>';
    });
    return h || '<p class="muted" style="padding:10px">没有匹配的知识点</p>';
  }

  /* ---------- 知识点卡 ---------- */
  function cardHTML(it) {
    var idx = all.indexOf(it);
    var r = LearnStore.get(it.id);
    var h = '<div class="card ko-card">' +
      '<div class="ko-from">' + esc(it.from) + (it.sub ? ' · ' + esc(it.sub) : '') + '</div>' +
      '<h2 class="ko-title">' + esc(it.title) + '</h2>';
    if (r.level > 0) h += '<span class="ko-state s' + r.level + '">' + (r.level === 2 ? '✓ 已掌握' : '◐ 模糊') + '</span>';
    h += '<div class="ko-sec"><h4>核心内容</h4><p>' + esc(it.core) + '</p></div>' +
      '<div class="ko-sec"><h4>关键步骤或关系</h4><ol>' + it.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div>' +
      '<div class="ko-sec"><h4>流程图</h4>' + flowSVG(it.flow) + '</div>';
    if (it.terms.length) {
      h += '<div class="ko-sec"><h4>英文术语</h4><table class="ko-terms">' + it.terms.map(function (t) {
        return '<tr><td>' + esc(t[0]) + '</td><td>' + esc(t[1]) + '</td></tr>';
      }).join('') + '</table></div>';
    }
    h += '<div class="ko-sum"><b>一句话：</b>' + esc(it.sum) + '</div>';
    h += '<div class="ko-rate"><span class="muted">我现在的掌握程度：</span>' +
      '<button class="rate-btn r0' + (r.level === 0 && r.reviews ? ' on' : '') + '" data-act="rate" data-lv="0" data-id="' + it.id + '">还没懂</button>' +
      '<button class="rate-btn r1' + (r.level === 1 ? ' on' : '') + '" data-act="rate" data-lv="1" data-id="' + it.id + '">有点模糊</button>' +
      '<button class="rate-btn r2' + (r.level === 2 ? ' on' : '') + '" data-act="rate" data-lv="2" data-id="' + it.id + '">掌握了</button></div>';
    h += '<div class="ko-nav">' +
      (idx > 0 ? '<button class="pc-btn ghost" data-act="prev">← 上一条</button>' : '') +
      '<span class="muted ko-pos">' + (idx + 1) + ' / ' + all.length + '</span>' +
      (idx < all.length - 1 ? '<button class="pc-btn primary" data-act="next">下一条 →</button>' : '') +
      '</div></div>';
    return h;
  }

  /* ---------- 练习（翻面卡） ---------- */
  function quizHTML() {
    var it = byId[cur];
    if (!it) return '';
    return '<div class="card quiz-card"><h3>🎯 练一练</h3>' +
      '<p class="q-q">' + esc(it.quiz.q) + '</p>' +
      '<div class="q-a' + (qOpen[it.id] ? '' : ' off') + '">' + (qOpen[it.id] ? esc(it.quiz.a) : '') + '</div>' +
      (qOpen[it.id] ? '' : '<button class="pc-btn primary" data-act="flip" data-id="' + it.id + '">显示答案</button>') +
      '</div>';
  }
  var qOpen = {};

  /* ---------- 复习模式 ---------- */
  function reviewHTML() {
    if (review.idx >= review.list.length) {
      var h = '<div class="card ko-card"><h2 class="ko-title">本次复习完成</h2>' +
        '<p class="muted">过了 ' + review.done + ' 张卡。掌握程度按你的自评更新了，' +
        '标「模糊」的知识点会排在下次复习的前面。</p>' +
        '<button class="pc-btn primary" data-act="exit-review">返回知识点列表</button></div>';
      return h;
    }
    var it = byId[review.list[review.idx]];
    var h = '<div class="card ko-card rev-card">' +
      '<div class="ko-from">复习 ' + (review.idx + 1) + ' / ' + review.list.length + ' · ' + esc(it.from) + '</div>' +
      '<h2 class="ko-title">' + esc(it.title) + '</h2>' +
      '<div class="q-q">' + esc(it.quiz.q) + '</div>';
    if (review.showAns) {
      h += '<div class="q-a">' + esc(it.quiz.a) + '</div>' +
        '<div class="ko-sum"><b>再想一遍：</b>' + esc(it.sum) + '</div>' +
        '<div class="ko-rate"><span class="muted">这次想起来了吗？</span>' +
        '<button class="rate-btn r0" data-act="rate-r" data-lv="0" data-id="' + it.id + '">还没懂</button>' +
        '<button class="rate-btn r1" data-act="rate-r" data-lv="1" data-id="' + it.id + '">有点模糊</button>' +
        '<button class="rate-btn r2" data-act="rate-r" data-lv="2" data-id="' + it.id + '">掌握了</button></div>';
    } else {
      h += '<button class="pc-btn primary" data-act="flip-r">显示答案</button>';
    }
    h += '</div>';
    return h;
  }

  /* ---------- 学习阶段（六阶段路线） ---------- */
  function partOf(ch) {
    return K.parts.filter(function (x) { return ch >= x.from && ch <= x.to; })[0];
  }
  function stageOf(ch) {
    var p = partOf(ch);
    if (!p) return K.stages[0];
    var st = K.stages.filter(function (s) {
      return s.parts.map(function (n) { return 'p' + n; }).indexOf(p.id) >= 0;
    });
    return st[0] || K.stages[0];
  }
  function stageItems(s) {
    var pids = s.parts.map(function (n) { return 'p' + n; });
    return all.filter(function (i) {
      var p = partOf(i.ch);
      return p && pids.indexOf(p.id) >= 0;
    });
  }
  /* 当前阶段：最近学过的知识点所在阶段；没学过按当前浏览位置 */
  function curStage() {
    var best = null, bestT = '';
    all.forEach(function (i) {
      var r = LearnStore.get(i.id);
      if (r.learnedAt && r.learnedAt > bestT) { bestT = r.learnedAt; best = i; }
    });
    var anchor = best || byId[cur] || all[0];
    return stageOf(anchor.ch);
  }
  function stageBarHTML() {
    if (!K.stages || !K.stages.length) return '';
    var cs = curStage();
    var lv = function (s) {
      return stageItems(s).filter(function (i) { return LearnStore.get(i.id).level === 2; }).length;
    };
    var h = '<div class="stage-bar"><div class="stage-pills">';
    K.stages.forEach(function (s, idx) {
      var its = stageItems(s), n = lv(s);
      var ok = its.length && n / its.length >= (s.bar || 0.7);
      h += '<button class="stg' + (s.id === cs.id ? ' on' : '') + (ok ? ' ok' : '') + '" data-act="stg" data-st="' + s.id + '" title="' + esc(s.full) + '">' +
        (ok ? '✓' : (idx + 1)) + ' ' + esc(s.name) + ' <span class="stg-n">' + n + '/' + its.length + '</span></button>';
    });
    h += '</div>';
    var its = stageItems(cs), n = lv(cs);
    var pct = its.length ? Math.round(n / its.length * 100) : 0;
    var need = Math.round((cs.bar || 0.7) * 100);
    var idx = K.stages.indexOf(cs);
    var prev = idx > 0 ? K.stages[idx - 1] : null;
    var next = idx < K.stages.length - 1 ? K.stages[idx + 1] : null;
    h += '<div class="stage-cur card">' +
      '<div class="sc-head"><b>📍 当前阶段 · ' + esc(cs.name) + ' — ' + esc(cs.full) + '</b><span class="sc-pct">' + pct + '%</span></div>' +
      '<p><b>目标：</b>' + esc(cs.goal) + '</p>' +
      '<p><b>核心内容：</b>' + esc(cs.core) + '</p>' +
      '<p><b>衔接：</b>' + (prev ? esc(prev.name) + ' → ' : '') + '<b>' + esc(cs.name) + '</b>' + (next ? ' → ' + esc(next.name) : '') + '。' + esc(cs.link) + '</p>' +
      '<p><b>进阶标准：</b>本阶段知识点掌握 ' + need + '% 以上（当前 ' + n + '/' + its.length + '，' + pct + '%' + (pct >= need ? '，已达标 ✓' : '') + '）。' +
      (pct >= need && next ? '后续重点：进入「' + esc(next.name) + '」阶段。' : (pct < need ? '后续重点：把本阶段知识点逐条学到「掌握」。' : '这是最后一个阶段。')) + '</p>' +
      '<button class="pc-btn ghost" data-act="stg-go" data-st="' + cs.id + '">从本阶段第 1 个知识点开始 →</button>' +
      '</div></div>';
    return h;
  }

  /* ---------- 主渲染 ---------- */
  function render() {
    var s = LearnStore.stats(all.length);
    var nCh = Object.keys(K.chapters).length;
    var h = '<div class="learn-hero">' +
      '<div><div class="lh-t">📖 知识点学习</div>' +
      '<div class="lh-s">' + nCh + ' 章 · ' + all.length + ' 个知识点 · 每个都带流程图和练习</div></div>' +
      '<div class="lh-right"><div class="lh-pct">' + s.pct + '%</div><div class="lh-l">总掌握度</div></div></div>';

    h += stageBarHTML();

    h += '<div class="learn-stats">' +
      '<span>✓ 掌握 <b>' + s.level2 + '</b></span><span>◐ 模糊 <b>' + s.level1 + '</b></span>' +
      '<span>○ 未学 <b>' + (all.length - s.level2 - s.level1) + '</b></span>' +
      '<span>今天学过 <b>' + s.today + '</b></span>' +
      (mode === 'review'
        ? '<button class="pc-btn ghost" data-act="exit-review">退出复习</button>'
        : '<button class="pc-btn primary" data-act="review">开始复习（模糊优先）</button>') +
      '</div>';

    h += '<div class="learn-wrap">' +
      '<aside class="learn-side"><input class="tree-search" id="tree-search" placeholder="搜知识点…" value="' + esc(kw) + '">' +
      '<div class="learn-tree" id="learn-tree">' + treeHTML() + '</div></aside>' +
      '<main class="learn-main">';
    if (mode === 'review') h += reviewHTML();
    else h += (byId[cur] ? cardHTML(byId[cur]) + quizHTML() : '<div class="card"><p class="muted">在左侧选一个知识点开始学习。</p></div>');
    h += '</main></div>';
    return h;
  }

  function bind(root) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.dataset.act;
      if (act === 'tp') { openP = openP === b.dataset.p ? '' : b.dataset.p; App.rerender(); }
      else if (act === 'tc') { openCh = openCh === +b.dataset.ch ? -1 : +b.dataset.ch; App.rerender(); }
      else if (act === 'ti') { cur = b.dataset.id; mode = 'browse'; App.rerender(); }
      else if (act === 'rate') {
        LearnStore.set(b.dataset.id, +b.dataset.lv);
        App.rerender();
      }
      else if (act === 'rate-r') {
        LearnStore.set(b.dataset.id, +b.dataset.lv);
        review.idx++; review.showAns = false; review.done++;
        App.rerender();
      }
      else if (act === 'flip') { qOpen[b.dataset.id] = true; App.rerender(); }
      else if (act === 'flip-r') { review.showAns = true; App.rerender(); }
      else if (act === 'review') {
        review = { list: LearnStore.reviewQueue(all.map(function (i) { return i.id; })).slice(0, 30), idx: 0, showAns: false, done: 0 };
        mode = 'review'; App.rerender();
      }
      else if (act === 'exit-review') { mode = 'browse'; App.rerender(); }
      else if (act === 'stg' || act === 'stg-go') {
        var s = (K.stages || []).filter(function (x) { return x.id === b.dataset.st; })[0];
        if (s) {
          var its = stageItems(s), first = its[0];
          if (first) {
            cur = first.id; mode = 'browse';
            var pp = partOf(first.ch);
            if (pp) openP = pp.id;
            openCh = first.ch;
          }
        }
        App.rerender();
      }
      else if (act === 'prev' || act === 'next') {
        var idx = all.indexOf(byId[cur]);
        var ni = act === 'prev' ? Math.max(0, idx - 1) : Math.min(all.length - 1, idx + 1);
        var it = all[ni];
        cur = it.id; openP = K.parts.filter(function (p) { return it.ch >= p.from && it.ch <= p.to; })[0].id;
        openCh = it.ch;
        App.rerender();
      }
    });
    root.addEventListener('input', function (e) {
      if (e.target.id === 'tree-search') {
        kw = e.target.value.trim();
        var tree = document.getElementById('learn-tree');
        if (tree) tree.innerHTML = treeHTML();
      }
    });
  }

  window.Views = window.Views || {};
  window.Views.learn = { render: render, bind: bind };
})();
