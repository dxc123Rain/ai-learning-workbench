/* learn-store.js — 学习状态存储：知识点掌握度、自评、复习记录
 * localStorage 键 aiwb_learn_v4；与计划 store（aiwb_state_v4）分开存。
 * 掌握度 level：0 未学 / 1 模糊 / 2 掌握
 * LearnStore.get(id) -> {level, learnedAt, lastReview, reviews}
 */
var LearnStore = (function () {
  var KEY = 'aiwb_learn_v4';
  var state = {};   /* { 知识点id: {level, learnedAt, lastReview, reviews} } */

  function load() {
    try { state = JSON.parse(localStorage.getItem(KEY)) || {}; }
    catch (e) { state = {}; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { /* 存储满等异常：静默，内存态仍可用 */ }
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  return {
    init: load,
    /* 自评：level 0/1/2；首次学到 1 以上记 learnedAt */
    set: function (id, level) {
      var r = state[id] || { level: 0, learnedAt: null, lastReview: null, reviews: 0 };
      r.level = level;
      r.reviews += 1;
      r.lastReview = today();
      if (level >= 1 && !r.learnedAt) r.learnedAt = today();
      state[id] = r;
      save();
      return r;
    },
    get: function (id) { return state[id] || { level: 0, learnedAt: null, lastReview: null, reviews: 0 }; },
    /* 学过（自评过至少一次）的知识点数 */
    touched: function () { return Object.keys(state).length; },
    /* 统计：掌握/模糊/未学（total 由外部传入） */
    stats: function (total) {
      var s = { level2: 0, level1: 0, level0: 0, today: 0 };
      var td = today();
      Object.keys(state).forEach(function (k) {
        var r = state[k];
        if (r.level === 2) s.level2++; else if (r.level === 1) s.level1++; else s.level0++;
        if (r.lastReview === td || r.learnedAt === td) s.today++;
      });
      s.total = total;
      s.pct = total ? Math.round(s.level2 / total * 100) : 0;
      return s;
    },
    /* 复习队列：模糊优先，其次距上次复习最久的学过知识点 */
    reviewQueue: function (ids) {
      var now = Date.now();
      var scored = ids.map(function (id) {
        var r = state[id];
        var last = r && r.lastReview ? new Date(r.lastReview).getTime() : 0;
        var days = last ? Math.floor((now - last) / 86400000) : -1;
        var priority = !r ? 0 : (r.level === 1 ? 100 + days : r.level === 0 ? 50 : days);
        return { id: id, priority: priority };
      });
      scored.sort(function (a, b) { return b.priority - a.priority; });
      return scored.map(function (x) { return x.id; });
    },
    reset: function () { state = {}; save(); }
  };
})();
window.LearnStore = LearnStore;
