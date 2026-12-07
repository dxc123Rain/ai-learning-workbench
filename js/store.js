/* store.js — 计划/任务的数据与持久化（唯一碰 localStorage 的模块）
 * 数据结构：
 *   Plan { id, name, goal, createdAt, updatedAt, tasks[] }
 *   Task { id, title, note, phase, status: todo|doing|done, due, doneAt }
 *   State { version, plans[], activeId }
 */
(function () {
  var KEY = 'aiwb_state_v4';
  var LS = window.localStorage;

  function now() { return new Date().toISOString(); }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function fmt(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  var Store = {
    state: { version: 1, plans: [], activeId: null },

    init: function (seed) {
      var raw = null;
      try { raw = JSON.parse(LS.getItem(KEY) || 'null'); } catch (e) { raw = null; }
      if (raw && raw.plans) this.state = raw;
      if (!this.state.plans.length && seed) {
        var p = this.createPlan(seed.name, seed.goal, seed.tasks);
        this.state.activeId = p.id;
      }
      this.save();
      return this.state;
    },
    save: function () { LS.setItem(KEY, JSON.stringify(this.state)); },

    get: function (id) {
      return this.state.plans.find(function (p) { return p.id === id; }) || null;
    },
    active: function () { return this.get(this.state.activeId) || this.state.plans[0] || null; },
    setActive: function (id) { this.state.activeId = id; this.save(); },

    newTask: function (t) {
      t = t || {};
      return {
        id: uid('t'),
        title: t.title || '新任务',
        note: t.note || '',
        phase: t.phase || '',
        status: t.status || 'todo',
        due: t.due || null,
        doneAt: null
      };
    },
    createPlan: function (name, goal, tasks) {
      var plan = {
        id: uid('p'),
        name: name || '未命名计划',
        goal: goal || '',
        createdAt: now(),
        updatedAt: now(),
        tasks: []
      };
      var self = this;
      (tasks || []).forEach(function (t) { plan.tasks.push(self.newTask(t)); });
      this.state.plans.push(plan);
      this.state.activeId = plan.id;
      this.save();
      return plan;
    },
    updatePlan: function (id, patch) {
      var p = this.get(id);
      if (!p) return;
      Object.assign(p, patch, { updatedAt: now() });
      this.save();
    },
    /* AI 调整结果整体替换任务列表（保留任务 id 与完成状态） */
    applyTasks: function (id, tasks) {
      var p = this.get(id);
      if (!p) return;
      p.tasks = tasks;
      p.updatedAt = now();
      this.save();
    },
    deletePlan: function (id) {
      this.state.plans = this.state.plans.filter(function (p) { return p.id !== id; });
      if (this.state.activeId === id) this.state.activeId = this.state.plans[0] ? this.state.plans[0].id : null;
      this.save();
    },

    findTask: function (planId, taskId) {
      var p = this.get(planId);
      if (!p) return null;
      return p.tasks.find(function (t) { return t.id === taskId; }) || null;
    },
    setTask: function (planId, taskId, patch) {
      var t = this.findTask(planId, taskId);
      if (!t) return;
      Object.assign(t, patch);
      if (patch.status === 'done') t.doneAt = now();
      if (patch.status && patch.status !== 'done') t.doneAt = null;
      this.updatePlan(planId, {});
    },
    addTask: function (planId, task) {
      var p = this.get(planId);
      if (!p) return;
      p.tasks.push(this.newTask(task));
      this.updatePlan(planId, {});
    },
    removeTask: function (planId, taskId) {
      var p = this.get(planId);
      if (!p) return;
      p.tasks = p.tasks.filter(function (t) { return t.id !== taskId; });
      this.updatePlan(planId, {});
    },

    stats: function (plan) {
      plan = plan || this.active();
      var r = { total: 0, done: 0, doing: 0, over: 0, today: 0, pct: 0, streak: 0 };
      if (!plan) return r;
      var td = fmt(new Date());
      plan.tasks.forEach(function (t) {
        r.total++;
        if (t.status === 'done') r.done++;
        else if (t.status === 'doing') r.doing++;
        if (t.status !== 'done' && t.due) {
          if (t.due < td) r.over++;
          else if (t.due === td) r.today++;
        }
      });
      r.pct = r.total ? Math.round(r.done * 100 / r.total) : 0;
      r.streak = this.streak(plan);
      return r;
    },
    /* 连续打卡天数：从今天往回数；今天还没打卡则从昨天起算 */
    streak: function (plan) {
      plan = plan || this.active();
      if (!plan) return 0;
      var days = {};
      plan.tasks.forEach(function (t) {
        if (t.status === 'done' && t.doneAt) days[t.doneAt.slice(0, 10)] = 1;
      });
      var n = 0;
      var d = new Date();
      if (!days[fmt(d)]) d.setDate(d.getDate() - 1);
      while (days[fmt(d)]) { n++; d.setDate(d.getDate() - 1); }
      return n;
    },

    exportState: function () { return JSON.parse(JSON.stringify(this.state)); },
    importState: function (obj) {
      if (!obj || obj.version !== 1 || !Array.isArray(obj.plans) ||
          !obj.plans.every(function (p) { return p && p.id && Array.isArray(p.tasks); })) {
        return '格式不对：需要本工作台导出的 JSON';
      }
      this.state = obj;
      this.save();
      return null;
    }
  };

  window.Store = Store;
})();
