/* Headroom: real spend.
 *
 * Reads the Cloud Billing export (standard usage cost) with two SELECTs.
 * There are two ways in, and both use the viewer's own sign-in:
 *   inside Claude    the viewer's BigQuery connector (load)
 *   the public site  BigQuery's own API, with the access token from
 *                    auth.js (loadWithToken)
 * Nothing is stored and no key lives in this page.
 *
 * The result is turned into the same `month` object the sample generator
 * makes (see data.js), so the drawing code does not know the difference.
 *
 * Days and the month follow Google's billing clock (US Pacific), the same
 * clock Cloud Billing budgets and invoices use.
 */
(function (root) {
  "use strict";

  var ZONE = "America/Los_Angeles";
  var TOOL = "execute_sql_readonly";
  var API = "https://bigquery.googleapis.com/bigquery/v2/projects/";
  var PAGE = 5000;

  function fail(kind, detail, code) {
    var e = new Error(detail || kind);
    e.kind = kind;
    e.code = code || null;
    return e;
  }

  /* Today on the billing clock. */
  function billingToday(now) {
    var parts = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(now || new Date());
    var out = {};
    parts.forEach(function (p) { out[p.type] = p.value; });
    return { year: Number(out.year), monthIndex: Number(out.month) - 1, day: Number(out.day) };
  }

  function tableQuery(cfg) {
    return "SELECT table_name FROM `" + cfg.projectId + "." + cfg.datasetId + ".INFORMATION_SCHEMA.TABLES` " +
      "WHERE STARTS_WITH(table_name, 'gcp_billing_export_v1_') ORDER BY table_name LIMIT 1";
  }

  /* Net cost = cost plus credits (credits are negative).
     Part 'cur': this month by day, service and project.
     Part 'prev': last month up to the same day, by service and project. */
  function costQuery(cfg, table) {
    var monthStart = "DATE_TRUNC(CURRENT_DATE('" + ZONE + "'), MONTH)";
    return "WITH base AS (" +
      " SELECT DATE(usage_start_time, '" + ZONE + "') AS d," +
      " service.description AS service," +
      " IFNULL(project.id, 'No project') AS project," +
      " currency," +
      " cost + IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) AS c), 0) AS net" +
      " FROM `" + cfg.projectId + "." + cfg.datasetId + "." + table + "`" +
      " WHERE usage_start_time >= TIMESTAMP(DATE_SUB(" + monthStart + ", INTERVAL 1 MONTH), '" + ZONE + "')" +
      ")" +
      " SELECT 'cur' AS part, FORMAT_DATE('%F', d) AS day, service, project, ANY_VALUE(currency) AS currency, ROUND(SUM(net), 4) AS cost" +
      " FROM base WHERE d >= " + monthStart + " GROUP BY day, service, project" +
      " UNION ALL" +
      " SELECT 'prev' AS part, CAST(NULL AS STRING) AS day, service, project, ANY_VALUE(currency) AS currency, ROUND(SUM(net), 4) AS cost" +
      " FROM base WHERE d < " + monthStart +
      " AND EXTRACT(DAY FROM d) <= EXTRACT(DAY FROM CURRENT_DATE('" + ZONE + "'))" +
      " GROUP BY service, project";
  }

  /* BigQuery answers rows as { f: [ { v }, ... ] } in the order of schema.fields. */
  function readRows(payload) {
    if (typeof payload === "string") {
      try { payload = JSON.parse(payload); } catch (e) { payload = null; }
    }
    if (!payload || typeof payload !== "object") throw fail("unreadable");
    if (payload.jobComplete === false) throw fail("slow");
    var fields = payload.schema && payload.schema.fields ? payload.schema.fields.map(function (f) { return f.name; }) : [];
    return (payload.rows || []).map(function (row) {
      var o = {};
      (row.f || []).forEach(function (cell, i) { o[fields[i] || String(i)] = cell ? cell.v : null; });
      return o;
    });
  }

  function buildMonth(records, now) {
    var t = billingToday(now);
    var daysInMonth = new Date(t.year, t.monthIndex + 1, 0).getDate();
    var rows = [];
    var previous = { service: {}, project: {} };
    var currency = null;
    var lastDay = 0;

    records.forEach(function (r) {
      var cost = Number(r.cost);
      if (!isFinite(cost)) return;
      var service = String(r.service == null ? "Unnamed service" : r.service);
      var project = String(r.project == null ? "No project" : r.project);
      if (r.currency && !currency) currency = String(r.currency);
      if (r.part === "cur") {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(r.day || ""));
        if (!m) return;
        var day = Number(m[3]);
        if (day < 1 || day > daysInMonth) return;
        if (day > lastDay) lastDay = day;
        rows.push({ day: day, service: service, project: project, cost: cost });
      } else if (r.part === "prev") {
        previous.service[service] = (previous.service[service] || 0) + cost;
        previous.project[project] = (previous.project[project] || 0) + cost;
      }
    });

    return {
      sample: false,
      /* null when the export has no rows to say: the page then keeps the currency it knows */
      currency: /^[A-Z]{3}$/.test(currency || "") ? currency : null,
      year: t.year,
      monthIndex: t.monthIndex,
      daysInMonth: daysInMonth,
      today: Math.max(t.day, lastDay),
      rows: rows,
      previous: previous,
      empty: rows.length === 0,
      loadedAt: Date.now()
    };
  }

  function wait(ms) { return new Promise(function (done) { setTimeout(done, ms); }); }

  /* One call, with the single retry the platform allows for errors it marks retryable. */
  function call(mcp, cfg, query) {
    var input = { projectId: cfg.projectId, query: query };
    return mcp.callTool(cfg.server, TOOL, input).catch(function (err) {
      if (err && err.retryable === true) {
        var pause = Math.min(8000, Number(err.retryAfterMs) || 1200 + Math.random() * 1200);
        return wait(pause).then(function () { return mcp.callTool(cfg.server, TOOL, input); });
      }
      throw err;
    });
  }

  function valid(cfg) {
    var ok = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
    return !!cfg && ok.test(cfg.projectId || "") && /^[A-Za-z0-9_]{1,1024}$/.test(cfg.datasetId || "");
  }

  /* The two queries, through whichever way in. ask(query) answers BigQuery's result. */
  function read(cfg, ask) {
    return ask(tableQuery(cfg)).then(function (payload) {
      var found = readRows(payload);
      var table = found.length ? String(found[0].table_name || "") : "";
      if (!table) throw fail("no_table");
      if (!/^gcp_billing_export_v1_[A-Za-z0-9_]+$/.test(table)) throw fail("unreadable");
      return ask(costQuery(cfg, table)).catch(function (err) {
        if (err && err.kind === "not_found") throw fail("no_table", err.message);
        throw err;
      });
    }, function (err) {
      /* The first call is where a missing data set shows up. */
      if (err && (err.code === "tool_error" || err.kind === "not_found")) throw fail("no_dataset", err.message, err.code);
      throw err;
    }).then(function (payload) {
      return buildMonth(readRows(payload));
    });
  }

  /* Inside Claude: through the viewer's BigQuery connector. */
  function load(cfg) {
    if (!valid(cfg)) return Promise.reject(fail("not_set_up"));
    if (!root.claude || typeof root.claude.use !== "function") return Promise.reject(fail("no_connector"));

    return root.claude.use("mcp").then(function (mcp) {
      if (!mcp) throw fail("no_connector");
      return read(cfg, function (query) {
        return call(mcp, cfg, query).then(function (res) { return res && res.payload; });
      });
    }).catch(function (err) {
      if (err && err.kind) throw err;
      var code = err && err.code ? String(err.code) : "upstream_error";
      throw fail("connector", err && err.message ? String(err.message) : "", code);
    });
  }

  /* What BigQuery's API says when it refuses, as one of this page's kinds. */
  function apiError(status, body) {
    var e = (body && body.error) || {};
    var text = String(e.message || "");
    var reason = e.errors && e.errors[0] && e.errors[0].reason ? String(e.errors[0].reason) : "";
    if (status === 401) return fail("signed_out", text);
    if (status === 404 || reason === "notFound") return fail("not_found", text);
    if (status === 403) {
      if (/insufficient authentication scopes/i.test(text)) return fail("scope", text);
      if (reason === "accessNotConfigured" || /has not been used in project|is disabled/i.test(text)) return fail("api_off", text);
      if (reason === "billingNotEnabled") return fail("no_billing", text);
      return fail("denied", text);
    }
    if (status === 429 || status >= 500) return fail("busy", text);
    return fail("rejected", text);
  }

  function api(cfg, token, method, path, body) {
    var options = { method: method, headers: { "Authorization": "Bearer " + token } };
    if (body) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    return root.fetch(API + encodeURIComponent(cfg.projectId) + path, options).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (json) {
        if (res.ok && json) return json;
        throw apiError(res.status, json);
      });
    }, function () {
      throw fail("network");
    });
  }

  /* One query, with any further pages of rows gathered into the first answer. */
  function query(cfg, token, sql) {
    function more(all, page, n) {
      var ref = all.jobReference;
      if (!page.pageToken || !ref || !ref.jobId || n >= 20) return all;
      var path = "/queries/" + encodeURIComponent(ref.jobId) + "?maxResults=" + PAGE +
        "&pageToken=" + encodeURIComponent(page.pageToken) +
        (ref.location ? "&location=" + encodeURIComponent(ref.location) : "");
      return api(cfg, token, "GET", path).then(function (next) {
        all.rows = (all.rows || []).concat(next.rows || []);
        return more(all, next, n + 1);
      });
    }
    return api(cfg, token, "POST", "/queries", { query: sql, useLegacySql: false, timeoutMs: 30000, maxResults: PAGE })
      .then(function (first) {
        if (first.jobComplete === false) throw fail("slow");
        return more(first, first, 0);
      });
  }

  /* The public site: BigQuery's own API, as the Google account that signed in. */
  function loadWithToken(cfg, token) {
    if (!valid(cfg)) return Promise.reject(fail("not_set_up"));
    if (!token || typeof root.fetch !== "function") return Promise.reject(fail("signed_out"));
    return read(cfg, function (sql) { return query(cfg, token, sql); }).catch(function (err) {
      if (err && err.kind) throw err;
      throw fail("rejected", err && err.message ? String(err.message) : "");
    });
  }

  root.Headroom = root.Headroom || {};
  root.Headroom.live = { load: load, loadWithToken: loadWithToken, buildMonth: buildMonth, readRows: readRows, costQuery: costQuery, tableQuery: tableQuery, billingToday: billingToday };
})(typeof window !== "undefined" ? window : globalThis);
