/* Headroom: the two drawings.
 *
 * field(): the month as a soft colour field. The whole shape is the budget.
 *   Each service (or project) is a band of colour rising from the bottom,
 *   as tall as its share of the budget. The pale space above is what is left.
 *
 * days(): one small rounded bar per day of the month.
 *
 * Both return SVG strings. Colours arrive as CSS values and are only written
 * into style attributes; names from data are escaped before they join markup.
 */
(function (root) {
  "use strict";

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function r1(n) { return Math.round(n * 10) / 10; }

  function field(o) {
    var w = o.width, h = o.height, sum = o.summary, c = o.colors, L = o.labels;
    var radius = o.radius == null ? 34 : o.radius;
    var pad = 22;
    var full = Math.max(sum.budget, sum.spent, 1);
    function y(v) { return h - (v / full) * h; }

    /* Band edges, bottom up. */
    var edges = [h];
    var run = 0, i;
    for (i = 0; i < sum.groups.length; i++) {
      run += sum.groups[i].total;
      edges.push(y(run));
    }
    var surface = edges[edges.length - 1];

    /* One vertical gradient with soft joins between neighbours. */
    var stops = "";
    function stop(yy, color, opacity) {
      var off = Math.max(0, Math.min(1, yy / h));
      stops += '<stop offset="' + off.toFixed(4) + '" style="stop-color:' + color + (opacity == null ? "" : ";stop-opacity:" + opacity) + '"/>';
    }
    var k = sum.groups.length;
    var topColor = k ? c.bands[(k - 1) % c.bands.length] : c.well;
    var haze = Math.min(14, Math.max(2, (h - surface) / 3));
    stop(surface - haze, topColor, 0);
    stop(surface + haze * 0.6, topColor, 1);
    for (i = k - 1; i >= 1; i--) {
      var upper = edges[i] - edges[i + 1];
      var lower = edges[i - 1] - edges[i];
      var soft = Math.min(9, upper / 2.4, lower / 2.4);
      stop(edges[i] - soft, c.bands[i % c.bands.length]);
      stop(edges[i] + soft, c.bands[(i - 1) % c.bands.length]);
    }
    stop(h, k ? c.deep : c.well);

    var out = [];
    out.push("<defs>" +
      '<clipPath id="fx-shape"><rect width="' + w + '" height="' + h + '" rx="' + radius + '"/></clipPath>' +
      '<linearGradient id="fx-fill" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="' + h + '">' + stops + "</linearGradient>" +
      '<filter id="fx-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="n"/>' +
      '<feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 -0.2"/></filter>' +
      "</defs>");

    out.push('<g clip-path="url(#fx-shape)">' +
      '<rect width="' + w + '" height="' + h + '" style="fill:' + c.well + '"/>' +
      '<g class="fx-rise"><rect width="' + w + '" height="' + h + '" fill="url(#fx-fill)"/></g>' +
      '<rect width="' + w + '" height="' + h + '" filter="url(#fx-grain)" style="fill:#fff;opacity:.5"/>' +
      "</g>");

    var later = "";

    /* Names inside the bands that are tall enough to hold one. */
    for (i = 0; i < k; i++) {
      var bandTop = edges[i + 1], bandBottom = edges[i];
      if (bandBottom - bandTop < 30) continue;
      var mid = (bandTop + bandBottom) / 2 + 4.5;
      if (sum.spent > sum.budget && Math.abs(mid - 4.5 - y(sum.budget)) < 15) {
        mid = y(sum.budget) + 22;
        if (mid > bandBottom - 8) continue;
      }
      later += '<text class="fx-name" x="' + pad + '" y="' + r1(mid) + '" style="fill:' + c.ink + '">' + esc(sum.groups[i].name) + "</text>" +
        '<text class="fx-name fx-num" text-anchor="end" x="' + (w - pad) + '" y="' + r1(mid) + '" style="fill:' + c.ink + '">' + esc(L.amounts[i]) + "</text>";
    }

    /* What is left, written in the space that is left. */
    if (sum.headroom > 0 && surface > 86) {
      later += '<text class="fx-cap" x="' + pad + '" y="36" style="fill:' + c.muted + '">' + esc(L.leftOf) + "</text>" +
        '<text class="fx-big" x="' + (pad - 1) + '" y="72" style="fill:' + c.ink + '">' + esc(L.left) + "</text>";
    }

    /* Over budget: mark where the budget sits inside the field. */
    if (sum.spent > sum.budget) {
      var by = y(sum.budget);
      later += '<line x1="' + pad + '" x2="' + (w - pad) + '" y1="' + r1(by) + '" y2="' + r1(by) + '" style="stroke:' + c.ink + ';stroke-width:1.25;stroke-dasharray:1 5;stroke-linecap:round"/>' +
        '<text class="fx-cap" text-anchor="end" x="' + (w - pad) + '" y="' + r1(by - 9) + '" style="fill:' + c.ink + '">' + esc(L.budget) + "</text>";
    }

    /* Forecast for month end. */
    if (sum.daysLeft > 0 && sum.spent <= sum.budget) {
      if (sum.forecast <= full) {
        /* A notch on the right edge, like the mark on a measuring glass. */
        var fy = y(sum.forecast);
        var labelY = Math.max(24, fy + 4);
        later += '<line x1="' + (w - 18) + '" x2="' + w + '" y1="' + r1(fy) + '" y2="' + r1(fy) + '" style="stroke:' + c.ink + ';stroke-width:1.25;stroke-linecap:round"/>' +
          '<text class="fx-cap" text-anchor="end" x="' + (w - 26) + '" y="' + r1(labelY) + '" style="fill:' + c.ink + '">' + esc(L.forecast) + "</text>";
      } else {
        later += '<text class="fx-cap" text-anchor="end" x="' + (w - 26) + '" y="36" style="fill:' + c.warm + '">' + esc(L.forecastOver) + "</text>";
      }
    }

    out.push('<g class="fx-later">' + later + "</g>");

    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(L.aria) + '">' + out.join("") + "</svg>";
  }

  function days(o) {
    var w = o.width, h = o.height, month = o.month, sum = o.summary, c = o.colors;
    var dim = month.daysInMonth, today = month.today;
    var slot = w / dim;
    var bar = Math.max(3, Math.min(8, slot * 0.56));
    var top = 8, base = h - 22;
    var pace = sum.budget / dim;
    var peak = Math.max.apply(null, sum.daily.concat([pace, 1])) * 1.05;
    var out = [], d;

    var py = base - (pace / peak) * (base - top);
    out.push('<line x1="0" x2="' + w + '" y1="' + r1(py) + '" y2="' + r1(py) + '" style="stroke:' + c.ink + ';stroke-opacity:.3;stroke-width:1;stroke-dasharray:1 4;stroke-linecap:round"/>');

    for (d = 1; d <= dim; d++) {
      var cx = (d - 0.5) * slot;
      if (d <= today) {
        var bh = Math.max(bar, (sum.daily[d - 1] / peak) * (base - top));
        out.push('<rect class="dx-bar' + (d === today ? " on" : "") + '" id="dx-' + d + '" x="' + r1(cx - bar / 2) + '" y="' + r1(base - bh) + '" width="' + r1(bar) + '" height="' + r1(bh) + '" rx="' + r1(bar / 2) + '"/>');
      } else {
        out.push('<circle cx="' + r1(cx) + '" cy="' + r1(base - 2) + '" r="1.5" style="fill:' + c.ink + ';fill-opacity:.22"/>');
      }
    }
    var marks = [1, 10, 20, dim];
    marks.forEach(function (m) {
      var anchor = m === 1 ? "start" : m === dim ? "end" : "middle";
      var mx = m === 1 ? 0 : m === dim ? w : (m - 0.5) * slot;
      out.push('<text class="dx-day" text-anchor="' + anchor + '" x="' + r1(mx) + '" y="' + (h - 4) + '" style="fill:' + c.muted + '">' + m + "</text>");
    });

    return {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(o.aria) + '">' + out.join("") + "</svg>",
      slot: slot
    };
  }

  root.Headroom = root.Headroom || {};
  root.Headroom.field = field;
  root.Headroom.days = days;
})(typeof window !== "undefined" ? window : globalThis);
