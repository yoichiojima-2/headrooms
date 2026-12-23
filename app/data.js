/* Headroom: the month's numbers.
 *
 * Everything the screen shows is derived from one plain object, `month`,
 * so that the sample generator below can later be swapped for a query on the
 * Cloud Billing export without touching the drawing code.
 *
 *   month = {
 *     sample: true,
 *     currency: "JPY",
 *     year, monthIndex,          // monthIndex 0-11
 *     daysInMonth, today,        // today = last day that has cost, 1-based
 *     rows: [ { day, service, project, cost } ],   // one row per day/service/project
 *     previous: { service: { name: costToSameDayLastMonth }, project: { ... } }
 *   }
 */
(function (root) {
  "use strict";

  /* Small seeded generator so the sample month stays the same on every visit. */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var SAMPLE_SERVICES = [
    { name: "Vertex AI", base: 148, swing: 0.45, split: [0.8, 0.05, 0.15] },
    { name: "Cloud Run", base: 82, swing: 0.18, split: [0.45, 0.45, 0.1] },
    { name: "BigQuery", base: 47, swing: 0.6, split: [0.6, 0.1, 0.3] },
    { name: "Cloud Storage", base: 23, swing: 0.05, split: [0.3, 0.5, 0.2] },
    { name: "Networking", base: 13, swing: 0.3, split: [0.3, 0.6, 0.1] },
    { name: "Artifact Registry", base: 6, swing: 0.1, split: [0.5, 0.3, 0.2] }
  ];
  var SAMPLE_PROJECTS = ["agent-lab", "personal-site", "sandbox"];

  /* A made-up month, shaped like a small personal account: a steady base,
     quieter weekends, and one busy day on the largest service. */
  function sampleMonth(now) {
    now = now || new Date();
    var year = now.getFullYear();
    var monthIndex = now.getMonth();
    var daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    var today = now.getDate();
    var rand = mulberry32(year * 100 + monthIndex + 1);
    var busyDay = Math.max(2, Math.round(daysInMonth * 0.55));
    var rows = [];
    var day, s, p;

    for (day = 1; day <= today; day++) {
      var weekday = new Date(year, monthIndex, day).getDay();
      var weekend = weekday === 0 || weekday === 6 ? 0.72 : 1;
      for (s = 0; s < SAMPLE_SERVICES.length; s++) {
        var svc = SAMPLE_SERVICES[s];
        var cost = svc.base * weekend * (1 + (rand() - 0.5) * 2 * svc.swing);
        if (s === 0 && day === busyDay) cost *= 3.4;
        if (s === 2 && day === busyDay + 1) cost *= 2.1;
        for (p = 0; p < SAMPLE_PROJECTS.length; p++) {
          rows.push({
            day: day,
            service: svc.name,
            project: SAMPLE_PROJECTS[p],
            cost: Math.round(cost * svc.split[p])
          });
        }
      }
    }

    var previous = { service: {}, project: {} };
    var factors = [0.74, 1.06, 1.31, 0.98, 0.9, 1.0];
    for (s = 0; s < SAMPLE_SERVICES.length; s++) {
      previous.service[SAMPLE_SERVICES[s].name] = 0;
    }
    for (p = 0; p < SAMPLE_PROJECTS.length; p++) previous.project[SAMPLE_PROJECTS[p]] = 0;
    rows.forEach(function (r) {
      var f = factors[SAMPLE_SERVICES.map(function (x) { return x.name; }).indexOf(r.service)];
      previous.service[r.service] += r.cost * f;
      previous.project[r.project] += r.cost * f;
    });

    return {
      sample: true,
      currency: "JPY",
      year: year,
      monthIndex: monthIndex,
      daysInMonth: daysInMonth,
      today: today,
      rows: rows,
      previous: previous
    };
  }

  /* Turn the rows into what the screen needs, grouped by "service" or "project". */
  function summarize(month, groupBy, budget) {
    var n = month.today;
    var totalsByGroup = {};
    var daily = [];
    var d;
    for (d = 0; d < n; d++) daily.push(0);

    month.rows.forEach(function (r) {
      var key = r[groupBy];
      if (!totalsByGroup[key]) {
        totalsByGroup[key] = { name: key, total: 0, daily: daily.map(function () { return 0; }) };
      }
      totalsByGroup[key].total += r.cost;
      totalsByGroup[key].daily[r.day - 1] += r.cost;
      daily[r.day - 1] += r.cost;
    });

    var groups = Object.keys(totalsByGroup)
      .map(function (k) { return totalsByGroup[k]; })
      .sort(function (a, b) { return b.total - a.total; });

    /* Keep the picture readable: five named layers, the rest folded into one. */
    if (groups.length > 6) {
      var rest = groups.slice(5);
      var folded = { name: "Everything else", total: 0, daily: daily.map(function () { return 0; }), folded: rest.length };
      rest.forEach(function (g) {
        folded.total += g.total;
        g.daily.forEach(function (v, i) { folded.daily[i] += v; });
      });
      groups = groups.slice(0, 5).concat([folded]);
    }

    var spent = 0;
    var cumulative = daily.map(function (v) { spent += v; return spent; });
    groups.forEach(function (g) {
      var run = 0;
      g.cumulative = g.daily.map(function (v) { run += v; return run; });
      g.share = spent > 0 ? g.total / spent : 0;
      var before = month.previous && month.previous[groupBy] ? month.previous[groupBy][g.name] : undefined;
      g.change = before > 0 ? (g.total - before) / before : null;
    });

    /* Forecast: the last seven days' average, carried to the end of the month. */
    var window7 = daily.slice(Math.max(0, n - 7));
    var recent = window7.reduce(function (a, b) { return a + b; }, 0) / (window7.length || 1);
    var daysLeft = month.daysInMonth - n;
    var forecast = spent + recent * daysLeft;

    var crossing = null;
    if (spent < budget && forecast > budget && recent > 0) {
      crossing = Math.min(month.daysInMonth, n + Math.ceil((budget - spent) / recent));
    }

    var state = spent >= budget ? "over" : forecast > budget ? "hot" : "calm";

    return {
      groups: groups,
      daily: daily,
      cumulative: cumulative,
      spent: spent,
      budget: budget,
      headroom: budget - spent,
      recentDaily: recent,
      forecast: forecast,
      crossing: crossing,
      daysLeft: daysLeft,
      safeDaily: daysLeft > 0 ? Math.max(0, (budget - spent) / daysLeft) : 0,
      state: state
    };
  }

  root.Headroom = root.Headroom || {};
  root.Headroom.sampleMonth = sampleMonth;
  root.Headroom.summarize = summarize;
})(typeof window !== "undefined" ? window : globalThis);
