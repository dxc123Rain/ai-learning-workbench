/* ai.js — AI 适配层（对外两个异步接口，按真大模型 API 的形状设计）
 *   AI.generatePlan({ goal, startDate, daysPerTask }) → Promise<{ ok, name, goal, tasks, note }>
 *   AI.adjustPlan(plan, instruction)                  → Promise<{ ok, plan, changes }>
 * 当前实现 = 本地规则引擎（关键词选阶段 + 时长/节奏解析 + 日期运算）。
 * 将来接真大模型：只改本文件内部实现，接口签名与其余模块不动。
 */
(function () {
  var SEED_TASKS = (window.SEED && window.SEED.plan && window.SEED.plan.tasks) || [];
  var ALL_STAGES = ((window.SEED && window.SEED.phases) || []).map(function (p) { return p.id; });

  /* 目标关键词 → 文档学习阶段 */
  var TOPICS = [
    { re: /python|编程|写代码|入门|起步/i, stages: ['S2'] },
    { re: /大模型|llm|transformer|提示词|rag|检索|训练/i, stages: ['S3'] },
    { re: /智能体|agent|工具调用|本地模型|ollama/i, stages: ['S4'] },
    { re: /工程|可靠|测试|自测|上线检查/i, stages: ['S5'] },
    { re: /数据|pandas|numpy|sql|表格|清洗/i, stages: ['S6'] },
    { re: /业务|半导体|统计|实验/i, stages: ['S7'] },
    { re: /项目|落地|需求|交付/i, stages: ['S8'] },
    { re: /服务器|部署|发布|运维/i, stages: ['S9'] },
    { re: /方法|复盘|交接|进阶/i, stages: ['S10'] },
    { re: /全部|整体|完整|通识|零基础|从头/i, stages: ALL_STAGES }
  ];

  function fmt(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function parseDate(s) {
    if (!s) return null;
    if (/今天/.test(s)) return new Date();
    if (/明天/.test(s)) { var d = new Date(); d.setDate(d.getDate() + 1); return d; }
    var m = String(s).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    return null;
  }
  function addDays(base, n) { var d = new Date(base); d.setDate(d.getDate() + n); return d; }
  function cnNum(s) {
    var map = { '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
    return map[s] || parseInt(s, 10) || 0;
  }
  function delay(ms, value) {
    return new Promise(function (r) { setTimeout(function () { r(value); }, ms); });
  }
  function pickStages(goal) {
    for (var i = 0; i < TOPICS.length; i++) {
      if (TOPICS[i].re.test(goal)) return TOPICS[i].stages;
    }
    return ['S1', 'S2'];
  }
  /* 目标里的时长（“两周 / 14 天”），返回天数或 null */
  function parseDuration(text) {
    var m = text.match(/([0-9一二两三四五六七八九十]+)\s*(?:周|星期)/);
    if (m) return cnNum(m[1]) * 7;
    m = text.match(/(?<!每)([0-9一二两三四五六七八九十]+)\s*天/);
    if (m) return cnNum(m[1]);
    return null;
  }

  var AI = {
    /* 生成：关键词选阶段 → 组任务 → 按时长/节奏排期 */
    generatePlan: function (opt) {
      opt = opt || {};
      var goal = (opt.goal || '').trim();
      var stages = pickStages(goal);
      var tasks = SEED_TASKS.filter(function (t) { return stages.indexOf(t.phase) >= 0; })
        .map(function (t) {
          return { title: t.title, phase: t.phase, note: t.note, status: 'todo', due: null, doneAt: null };
        });
      if (!tasks.length) {
        tasks = SEED_TASKS.slice(0, 10).map(function (t) {
          return { title: t.title, phase: t.phase, note: t.note, status: 'todo', due: null, doneAt: null };
        });
      }
      var start = parseDate(opt.startDate) || new Date();
      var days = opt.daysPerTask || 1;
      var m = goal.match(/每天\s*([0-9一二两三四五六七八九十]+)\s*[章个篇题]/);
      if (m) {
        days = 1 / cnNum(m[1]);
      } else {
        var dur = parseDuration(goal);
        if (dur && tasks.length) days = Math.max(0.5, dur / tasks.length);
      }
      tasks.forEach(function (t, i) { t.due = fmt(addDays(start, Math.floor(i * days))); });
      var name = (goal.replace(/帮我|生成|新建|排一个|来一份|做一份|一个|学习|计划/g, '').trim() || '新学习').slice(0, 16);
      return delay(500, {
        ok: true,
        name: name + ' 计划',
        goal: goal,
        tasks: tasks,
        note: '本地规则引擎：按关键词选中阶段 ' + stages.join('、') +
          '，共 ' + tasks.length + ' 个任务，约 ' + days + ' 天/任务，从 ' + fmt(start) + ' 开始。' +
          '（接真大模型后此处为模型输出）'
      });
    },

    /* 调整：识别四类指令 —— 顺延 / 重排节奏 / 放宽 / 收紧 */
    adjustPlan: function (plan, ins) {
      ins = (ins || '').trim();
      var tasks = (plan.tasks || []).map(function (t) { return Object.assign({}, t); });
      var changes = [];
      var m, n, i;

      /* 1) 顺延 N 天（只动未完成且有日期的任务） */
      m = ins.match(/(?:推迟|顺延|延后|挪|往后)[^0-9一二两三四五六七八九十]*([0-9一二两三四五六七八九十]+)\s*天/);
      if (m) {
        n = cnNum(m[1]);
        if (n > 0) {
          var moved = 0;
          tasks.forEach(function (t) {
            if (t.due && t.status !== 'done') { t.due = fmt(addDays(parseDate(t.due), n)); moved++; }
          });
          if (moved) changes.push(moved + ' 个未完成任务的截止日往后挪了 ' + n + ' 天');
          else changes.push('没有带日期的未完成任务可顺延');
        }
      }
      /* 2) 重排节奏：从 X 开始每天 N 章 */
      else if (/每天|隔天|重排|节奏/.test(ins)) {
        var per = 1;
        m = ins.match(/每天\s*([0-9一二两三四五六七八九十]+)\s*[章个篇题]/);
        if (m) per = cnNum(m[1]);
        else if (/隔天/.test(ins)) per = 0.5;
        var start = /明天/.test(ins) ? addDays(new Date(), 1) : (parseDate(ins) || new Date());
        var days = per > 0 ? 1 / per : 1;
        i = 0;
        tasks.forEach(function (t) {
          if (t.status !== 'done') { t.due = fmt(addDays(start, Math.floor(i * days))); i++; }
        });
        changes.push('未完成任务已重排：从 ' + fmt(start) + ' 起，每天 ' + (per === 0.5 ? '0.5' : per) + ' 章');
      }
      /* 3) 放宽 / 收紧：整体节奏 ×2 / ×0.5 */
      else if (/太紧|放宽|松一|太赶|太密/.test(ins) || /提前|压缩|赶一|抓紧|紧凑/.test(ins)) {
        var factor = /太紧|放宽|松一|太赶|太密/.test(ins) ? 2 : 0.5;
        var pend = tasks.filter(function (t) { return t.status !== 'done' && t.due; });
        if (pend.length) {
          var anchor = parseDate(pend[0].due);
          pend.forEach(function (t) {
            var off = (parseDate(t.due) - anchor) / 86400000;
            t.due = fmt(addDays(anchor, Math.round(off * factor)));
          });
          changes.push('整体节奏' + (factor > 1 ? '放宽一倍（间隔 ×2）' : '收紧一半（间隔 ×0.5）') + '，共 ' + pend.length + ' 个任务');
        } else {
          changes.push('没有已排期的未完成任务，可先说「从明天开始每天 1 章」');
        }
      }
      /* 4) 没听懂 */
      else {
        return delay(400, {
          ok: false,
          plan: null,
          changes: ['这句我没听懂。可以试试：\n· 从明天开始每天 1 章\n· 往后顺延 3 天\n· 太紧了，放宽一倍']
        });
      }
      return delay(500, { ok: true, plan: Object.assign({}, plan, { tasks: tasks }), changes: changes });
    }
  };

  window.AI = AI;
})();
