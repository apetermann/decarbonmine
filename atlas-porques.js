/* ============================================================
   DeCarbonMine: Mapa dos porquês
   Cada projeto fica perto das condições em que se apoia, e não do
   país onde está. O visitante marca o que a operação dele tem.
   Dados em atlas/condicoes.json; textos em i18n.js (atlas.w_*, atlas.c_*).
   Projeto sem registro em condicoes.json não aparece neste mapa.
   ============================================================ */
(function () {
  "use strict";
  var box = document.getElementById("porquesMapa"), side = document.getElementById("porquesPainel"), section = document.getElementById("porques");
  if (!box || !window.DCMatlas) return;
  var A = window.DCMatlas, t = A.t, esc = A.esc, txt = A.txt;
  var KEYS = [], need = {}, raw = [], tr = {}, pages = {}, projects = [], have = {}, spots = {}, dots = [];

  function label(k) { return t("c_" + k); }
  function mine() { return KEYS.filter(function (k) { return have[k]; }); }
  function missing(id) { return Object.keys(need[id]).filter(function (k) { return !have[k]; }); }
  function href(id) { return pages[id] ? "atlas/" + id + ".html" : "#" + id; }
  function uses(k) { return projects.filter(function (p) { return need[p.id][k]; }).length; }
  function track(n, p) { if (window.DCMtrack) window.DCMtrack(n, p); }

  /* ---------- Posição das condições: em volta no computador, em duas colunas no celular ---------- */
  function place(W, H, small) {
    var pos = {}, i;
    if (small) {
      var right = Math.ceil(KEYS.length / 2), left = KEYS.length - right;
      for (i = 0; i < KEYS.length; i++) {
        var k = KEYS[(i + 2) % KEYS.length], r = i < right;
        pos[k] = r ? { x: W - 56, y: H * (i + 0.5) / right } : { x: 56, y: H * (left - (i - right) - 0.5) / left };
      }
      return pos;
    }
    var n = KEYS.length - 6, rgt = Math.ceil(n / 2), lft = n - rgt;
    KEYS.forEach(function (k, j) {
      if (j < 3) pos[k] = { x: W * (0.2 + 0.3 * j), y: 34 };
      else if (j < 3 + rgt) pos[k] = { x: W - 86, y: 34 + (H - 68) * (j - 2) / (rgt + 1) };
      else if (j < 6 + rgt) pos[k] = { x: W * (0.8 - 0.3 * (j - 3 - rgt)), y: H - 34 };
      else pos[k] = { x: 86, y: H - 34 - (H - 68) * (j - 5 - rgt) / (lft + 1) };
    });
    return pos;
  }

  /* ---------- Posição dos projetos: média das condições, afastando os que se sobrepõem ---------- */
  function settle(W, H, small) {
    var mx = small ? 122 : 192, my = small ? 16 : 84, big = small ? 10 : 17, low = small ? 6 : 9;
    dots = projects.map(function (p, i) {
      var ks = Object.keys(need[p.id]).filter(function (k) { return spots[k]; }), x = 0, y = 0;
      ks.forEach(function (k) { x += spots[k].x; y += spots[k].y; });
      x = ks.length ? x / ks.length : W / 2; y = ks.length ? y / ks.length : H / 2;
      x = W / 2 + (x - W / 2) * (small ? 0.62 : 0.74); y = H / 2 + (y - H / 2) * (small ? 0.94 : 0.8);
      var r = p.tco2e ? low + (big - low) * Math.min(1, Math.max(0, (Math.log(p.tco2e) / Math.LN10 - 3) / 4)) : low;
      return { p: p, r: r, tx: x, ty: y, x: x + Math.cos(i * 2.4) * 4, y: y + Math.sin(i * 2.4) * 4 };
    });
    for (var s = 0; s < 260; s++) {
      dots.forEach(function (d) { d.x += (d.tx - d.x) * 0.05; d.y += (d.ty - d.y) * 0.05; });
      for (var a = 0; a < dots.length; a++) for (var b = a + 1; b < dots.length; b++) {
        var A1 = dots[a], B1 = dots[b], dx = B1.x - A1.x, dy = B1.y - A1.y, d0 = Math.hypot(dx, dy) || 0.01, min = A1.r + B1.r + (small ? 5 : 12);
        if (d0 < min) { var m = (min - d0) / d0 / 2; A1.x -= dx * m; A1.y -= dy * m; B1.x += dx * m; B1.y += dy * m; }
      }
      dots.forEach(function (d) { d.x = Math.min(W - mx, Math.max(mx, d.x)); d.y = Math.min(H - my, Math.max(my, d.y)); });
    }
  }

  function draw() {
    var W = box.clientWidth, small = W < 620, H = small ? 580 : 600;
    if (!W) return;
    box.style.height = H + "px";
    box.classList.toggle("is-small", small);
    spots = place(W, H, small);
    settle(W, H, small);
    var lines = dots.map(function (d) {
      return '<g data-de="' + esc(d.p.id) + '" data-lv="' + esc(d.p.alavanca) + '">' + Object.keys(need[d.p.id]).map(function (k) {
        var s = spots[k];
        return s ? '<path d="M' + d.x.toFixed(1) + " " + d.y.toFixed(1) + "Q" + ((d.x + s.x) / 2).toFixed(1) + " " + ((d.y * 3 + s.y) / 4).toFixed(1) + " " + s.x.toFixed(1) + " " + s.y.toFixed(1) + '"/>' : "";
      }).join("") + "</g>";
    }).join("");
    box.innerHTML = '<svg width="' + W + '" height="' + H + '" aria-hidden="true">' + lines + "</svg>" +
      KEYS.map(function (k) {
        return '<button type="button" class="pq-key" data-k="' + k + '" style="left:' + spots[k].x.toFixed(1) + "px;top:" + spots[k].y.toFixed(1) + 'px">' + label(k) + "&nbsp;<b>" + uses(k) + "</b></button>";
      }).join("") +
      dots.map(function (d) {
        var tip = txt(d.p.titulo), ks = Object.keys(need[d.p.id]).map(label).join(" + ");
        return '<a class="pq-dot' + (d.p.tco2e ? "" : " pq-dot--nd") + '" data-open="' + esc(d.p.id) + '" data-id="' + esc(d.p.id) + '" data-lv="' + esc(d.p.alavanca) + '" href="' + href(d.p.id) + '" style="left:' + d.x.toFixed(1) + "px;top:" + d.y.toFixed(1) + "px;--r:" + d.r.toFixed(1) + 'px"><i></i><span class="pq-tip ' + (d.y < H * 0.4 ? "below " : "") + (d.x < W * 0.36 ? "left" : d.x > W * 0.64 ? "right" : "") + '"><strong>' + tip + "</strong>" + ks + "</span></a>";
      }).join("");
    light();
  }

  /* ---------- Acender ---------- */
  function light() {
    var any = mine().length > 0;
    box.classList.toggle("is-on", any);
    [].forEach.call(box.querySelectorAll(".pq-key"), function (b) { b.setAttribute("aria-pressed", !!have[b.getAttribute("data-k")]); });
    [].forEach.call(box.querySelectorAll(".pq-dot"), function (el) {
      var m = missing(el.getAttribute("data-id"));
      el.classList.toggle("lit", any && !m.length);
      el.classList.toggle("near", any && m.length === 1 && KEYS.indexOf(m[0]) > -1);
    });
    [].forEach.call(box.querySelectorAll("svg g"), function (g) { g.classList.toggle("lit", any && !missing(g.getAttribute("data-de")).length); });
    panel(any);
  }
  function hover(id, on) {
    var g = box.querySelector('svg g[data-de="' + id + '"]');
    if (g) g.classList.toggle("hot", on);
    KEYS.forEach(function (k) { if (need[id][k]) box.querySelector('[data-k="' + k + '"]').classList.toggle("hot", on); });
  }
  function count(n, one, many) { return t(n === 1 ? one : many).replace("{n}", n); }
  function list(ps, extra) {
    return '<ul class="pq-list">' + ps.map(function (p) {
      return '<li data-lv="' + esc(p.alavanca) + '"><i></i><a data-open="' + esc(p.id) + '" href="' + href(p.id) + '">' + txt(p.titulo) + "</a>" + (extra ? "<small>" + t("w_miss") + " " + extra(p) + "</small>" : "") + "</li>";
    }).join("") + "</ul>";
  }
  function panel(any) {
    var n = projects.length;
    if (!any) {
      var top = KEYS.slice().sort(function (a, b) { return uses(b) - uses(a); }).slice(0, 6);
      side.innerHTML = "<h3>" + t("w_top").replace("{n}", n) + '</h3><ol class="pq-bars">' + top.map(function (k) {
        return '<li><button type="button" data-k="' + k + '"><span>' + label(k) + "</span><b>" + uses(k) + '</b><i style="width:' + Math.round(uses(k) / n * 100) + '%"></i></button></li>';
      }).join("") + "</ol><p>" + t("w_start") + "</p>";
      return;
    }
    var lit = projects.filter(function (p) { return !missing(p.id).length; });
    var near = projects.filter(function (p) { var m = missing(p.id); return m.length === 1 && KEYS.indexOf(m[0]) > -1; });
    var by = {};
    near.forEach(function (p) { var k = missing(p.id)[0]; by[k] = (by[k] || 0) + 1; });
    var next = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; })[0];
    side.innerHTML = '<p class="pq-big"><strong>' + lit.length + "</strong> " + t(lit.length === 1 ? "w_lit1" : "w_lit") + "</p>" +
      (next ? '<button type="button" class="pq-next" data-k="' + next + '"><small>' + t("w_next") + "</small><strong>" + label(next) + "</strong><span>" + count(by[next], "w_more1", "w_more") + "</span></button>" : "") +
      (lit.length ? list(lit) : near.length ? "<h4>" + t("w_near") + "</h4>" + list(near.slice(0, 4), function (p) { return label(missing(p.id)[0]); }) : "") +
      '<div class="atlas-actions"><a class="atlas-btn" href="contato.html?tenho=' + mine().join(",") + '#contactForm">' + t("w_cta") + '</a><button type="button" class="atlas-link" data-copy="' + esc(share()) + '">' + t("copy") + '</button><button type="button" class="atlas-link" data-limpar>' + t("w_clear") + "</button></div>";
  }
  function share() { return location.origin + location.pathname + (mine().length ? "?tenho=" + mine().join(",") : "") + "#porques"; }

  /* ---------- Eventos ---------- */
  section.addEventListener("click", function (e) {
    var el = e.target.closest("[data-k],[data-limpar]");
    if (!el) return;
    var k = el.getAttribute("data-k"), inside = side.contains(el);
    if (k) { have[k] = !have[k]; track("atlas_condicao", { condicao: k, ligada: !!have[k] }); } else have = {};
    try { history.replaceState(null, "", location.pathname + (mine().length ? "?tenho=" + mine().join(",") : "")); } catch (x) {}
    light();
    if (inside) { var b = k ? box.querySelector('[data-k="' + k + '"]') : side.querySelector("button"); if (b) b.focus({ preventScroll: true }); }
  });
  ["mouseover", "mouseout", "focusin", "focusout"].forEach(function (n) {
    box.addEventListener(n, function (e) { var d = e.target.closest(".pq-dot"); if (d) hover(d.getAttribute("data-id"), n === "mouseover" || n === "focusin"); });
  });
  var last = 0;
  window.addEventListener("resize", function () { if (projects.length && box.clientWidth !== last) { last = box.clientWidth; draw(); } });

  function render() {
    projects = raw.map(function (p) { return A.localize(p, tr); });
    last = box.clientWidth;
    draw();
  }
  function optional(u) { return A.json(u).catch(function () { return {}; }); }
  Promise.all([A.json("atlas/projetos.json"), A.json("atlas/condicoes.json"), optional("atlas/projetos.en.json"), optional("atlas/paginas.json")]).then(function (d) {
    KEYS = d[1].condicoes; need = d[1].projetos; tr = d[2];
    (d[3].paginas || []).forEach(function (i) { pages[i] = 1; });
    raw = d[0].projetos.filter(function (p) { return need[p.id]; });
    ((/[?&]tenho=([a-z0-9,]+)/.exec(location.search) || [])[1] || "").split(",").forEach(function (k) { if (KEYS.indexOf(k) > -1) have[k] = true; });
    section.hidden = false;
    render();
    new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    if (location.hash === "#porques") section.scrollIntoView();
  }).catch(function () {});
})();
