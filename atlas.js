/* ============================================================
   DeCarbonMine: Atlas da Descarbonização Industrial
   Lê atlas/projetos.json e atlas/mapa.json e monta o mapa,
   os cartões e a janela de detalhes. Textos em i18n.js;
   funções comuns em atlas-base.js.
   ============================================================ */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $("atlasCanvas");
  if (!canvas) return;
  var A = window.DCMatlas, t = A.t, en = A.en, esc = A.esc, txt = A.txt, url = A.url, num = A.num, date = A.date, media = A.media, json = A.json;

  var LEVERS = ["eficiencia", "eletrificacao", "biomassa", "hidrogenio", "ccus", "circularidade"];
  var SECTORS = ["mineracao", "siderurgia", "cimento", "quimica_fertilizantes", "papel_celulose", "vidro_ceramica", "outros"];
  var STATUS = ["operando", "em_construcao", "anunciado"];
  var REGIONS = {
    mundo: null,
    americas: [-125, 50, -32, -36],
    europa: [-11, 62, 27, 36],
    asia: [36, 48, 128, 12],
    oceania: [110, -9, 156, -42]
  };
  var W = 2040, SPAN = 1680, HOME = 1050, TOP = 25, BOTTOM = 890;
  var raw = [], tr = {}, pages = {}, projects = [], byId = {}, updated = "";
  var state = { lever: "", sector: "", status: "", q: "", sort: "recent", sel: null, group: null, region: "mundo" };
  var view = { x: HOME, y: (TOP + BOTTOM) / 2, k: 1 };
  var land = $("atlasLand"), pinsEl = $("atlasPins"), panel = $("atlasPanel"), dialog = $("atlasDialog");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Utilidades ---------- */
  function plain(s) { return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function track(name, props) { if (window.DCMtrack) window.DCMtrack(name, props); }

  /* ---------- Blocos comuns ---------- */
  function tag(p) { return '<p class="atlas-tag" data-lv="' + esc(p.alavanca) + '"><i></i>' + t("a_" + p.alavanca) + " <span>" + t("s_" + p.status) + "</span></p>"; }
  function place(p) { return '<p class="atlas-place">' + txt(p.empresa) + "<br>" + txt(p.local) + ", " + txt(p.pais) + "</p>"; }
  function figure(p) {
    if (p.tco2e == null) return '<p class="atlas-num atlas-num--nd"><strong>' + t("undisclosed") + "</strong></p>";
    return '<p class="atlas-num"><strong>' + num(p.tco2e) + "</strong><span>" + t(A.projected(p) ? "projected" : "per_year") + "</span></p>";
  }

  function replica(p) { return '<div class="atlas-replica"><strong>' + t("transfer") + "</strong><p>" + txt(p.transferibilidade) + "</p></div>"; }
  function contact(p) { return '<a class="atlas-btn" data-cta="' + esc(p.id) + '" href="contato.html?projeto=' + encodeURIComponent(p.id) + '#contactForm">' + t("cta") + "</a>"; }
  function href(p) { return pages[p.id] ? "atlas/" + encodeURIComponent(p.id) + ".html" : "atlas.html#" + encodeURIComponent(p.id); }

  /* ---------- Filtros ---------- */
  function matches(p, skipLever) {
    if (!skipLever && state.lever && p.alavanca !== state.lever) return false;
    if (state.sector && p.setor !== state.sector) return false;
    if (state.status && p.status !== state.status) return false;
    if (state.q) {
      var hay = plain([p.titulo, p.empresa, p.pais, p.local, p.regiao, t("se_" + p.setor), p.capacidade, t("a_" + p.alavanca)].join(" "));
      if (!plain(state.q).split(/\s+/).every(function (w) { return hay.indexOf(w) > -1; })) return false;
    }
    return true;
  }
  function visible() { return projects.filter(function (p) { return matches(p); }); }

  function renderLevers() {
    var pool = projects.filter(function (p) { return matches(p, true); });
    $("atlasLevers").innerHTML = [""].concat(LEVERS).map(function (l) {
      var n = l ? pool.filter(function (p) { return p.alavanca === l; }).length : pool.length;
      return '<button type="button" class="atlas-chip" data-l="' + l + '"' + (l ? ' data-lv="' + l + '"' : "") + ' aria-pressed="' + (state.lever === l) + '">' + (l ? "<i></i>" : "") + t(l ? "a_" + l : "all") + " <span>" + n + "</span></button>";
    }).join("");
  }
  function renderRegions() {
    $("atlasRegions").innerHTML = Object.keys(REGIONS).map(function (r) {
      return '<button type="button" class="atlas-chip" data-r="' + r + '" aria-pressed="' + (state.region === r) + '">' + t("r_" + r) + "</button>";
    }).join("");
  }
  function renderSelects() {
    $("atlasStatus").innerHTML = '<option value="">' + t("all_status") + "</option>" + STATUS.map(function (s) { return '<option value="' + s + '">' + t("s_" + s) + "</option>"; }).join("");
    $("atlasStatus").value = state.status;
    var used = SECTORS.filter(function (s) { return projects.some(function (p) { return p.setor === s; }); });
    [].forEach.call(document.querySelectorAll("[data-sector]"), function (el) {
      el.innerHTML = '<option value="">' + t("all_sectors") + "</option>" + used.map(function (s) { return '<option value="' + s + '">' + t("se_" + s) + "</option>"; }).join("");
      el.value = state.sector;
    });
    $("atlasSort").innerHTML = ["recent", "impact", "score"].map(function (s) { return '<option value="' + s + '">' + t("o_" + s) + "</option>"; }).join("");
    $("atlasSort").value = state.sort;
  }
  function renderStats() {
    var c = {};
    projects.forEach(function (p) { c[p.pais] = 1; });
    var items = [[projects.length, "st_projects"], [Object.keys(c).length, "st_countries"], [projects.filter(function (p) { return p.status === "operando"; }).length, "st_operating"], [date(updated), "st_updated"]];
    $("atlasStats").innerHTML = items.map(function (i) { return "<div><dt>" + t(i[1]) + "</dt><dd>" + i[0] + "</dd></div>"; }).join("");
  }
  function byRecent(a, b) { return b.incluidoEm.localeCompare(a.incluidoEm) || String(b.fonteData).localeCompare(String(a.fonteData)); }

  /* ---------- Cruzamento solução x setor: conta sempre todos os projetos ---------- */
  function renderCross() {
    var most = 1, filled = 0, count = {};
    projects.forEach(function (p) { var k = p.alavanca + "|" + p.setor; (count[k] = count[k] || []).push(p); });
    Object.keys(count).forEach(function (k) { filled++; most = Math.max(most, count[k].length); });
    function btn(l, s, body, name) {
      return '<button type="button" data-x="' + l + "|" + s + '" aria-pressed="' + (state.lever === l && state.sector === s) + '"' + (name ? ' aria-label="' + name + '"' : "") + ">" + body + "</button>";
    }
    function sum(f) { return projects.filter(f).length; }
    $("cruzLede").textContent = t("x_lede").replace("{a}", filled).replace("{b}", LEVERS.length * SECTORS.length);
    $("cruzTabela").innerHTML = '<table class="cruz__table"><thead><tr><th scope="col" class="cruz__corner">' + t("x_lever") + "</th>" +
      SECTORS.map(function (s) { return '<th scope="col">' + btn("", s, "<span>" + t("se_" + s) + "</span>") + "</th>"; }).join("") + '<th scope="col" class="cruz__sum">' + t("x_total") + "</th></tr></thead><tbody>" +
      LEVERS.map(function (l) {
        return '<tr data-lv="' + l + '"><th scope="row">' + btn(l, "", "<i></i><span>" + t("a_" + l) + "</span>") + "</th>" + SECTORS.map(function (s) {
          var ps = count[l + "|" + s];
          if (!ps) return '<td><span class="sr-only">0</span></td>';
          var marks = STATUS.map(function (st) { return ps.filter(function (p) { return p.status === st; }).map(function () { return '<i class="cz cz--' + st + '"></i>'; }).join(""); }).join("");
          var name = t("a_" + l) + ", " + t("se_" + s) + ": " + ps.length + " " + t(ps.length === 1 ? "count1" : "count");
          return '<td style="--n:' + Math.round(26 + 54 * (most > 1 ? (ps.length - 1) / (most - 1) : 1)) + '%">' + btn(l, s, "<b>" + ps.length + '</b><span class="cruz__marks" aria-hidden="true">' + marks + "</span>", name) + "</td>";
        }).join("") + '<td class="cruz__sum">' + sum(function (p) { return p.alavanca === l; }) + "</td></tr>";
      }).join("") + '</tbody><tfoot><tr><th scope="row">' + t("x_total") + "</th>" + SECTORS.map(function (s) { return "<td>" + sum(function (p) { return p.setor === s; }) + "</td>"; }).join("") + '<td class="cruz__sum">' + projects.length + "</td></tr></tfoot></table>";
  }

  /* ---------- Cartões ---------- */
  function renderGrid() {
    var list = visible().sort(state.sort === "impact" ? function (a, b) { return (b.tco2e || 0) - (a.tco2e || 0); } : state.sort === "score" ? function (a, b) { return b.nota - a.nota; } : byRecent);
    var active = [state.lever && t("a_" + state.lever), state.sector && t("se_" + state.sector), state.status && t("s_" + state.status)].filter(Boolean);
    $("atlasCount").innerHTML = list.length ? list.length + " " + t(list.length === 1 ? "count1" : "count") + (active.length ? ": " + active.join(", ") : "") + (active.length || state.q ? ' <button type="button" class="atlas-link" data-clear>' + t("clear") + "</button>" : "") : "";
    var g = $("atlasGrid");
    g.innerHTML = list.length ? list.map(function (p) {
      return '<article class="atlas-card">' + media(p) + '<div class="atlas-card__body">' + tag(p) + '<h3><a data-open="' + esc(p.id) + '" href="' + href(p) + '">' + txt(p.titulo) + "</a></h3>" + place(p) + replica(p) + figure(p) + "</div></article>";
    }).join("") : '<p class="atlas-empty">' + t("none") + ' <button type="button" class="atlas-link" data-clear>' + t("clear") + "</button></p>";
    A.paintPhotos(g, projects);
  }

  /* ---------- Eleição do mês: maior nota entre os que concorrem; empate pela maior redução ---------- */
  function renderLeader() {
    var run = projects.filter(function (p) { return p.elegivel; }).sort(function (a, b) { return b.nota - a.nota || (b.tco2e || 0) - (a.tco2e || 0); });
    var p = run[0], el = $("atlasLeader"), d = updated.split("-");
    el.hidden = !p;
    if (!p) return;
    var month = new Date(+d[0], +d[1] - 1, 1).toLocaleDateString(en() ? "en-US" : "pt-BR", { month: "long", year: "numeric" });
    el.innerHTML = '<div class="atlas-leader__media">' + media(p) + '<p class="atlas-photo-credit"></p></div><div class="atlas-leader__body"><p class="section__index">' + t("leader") + " " + esc(month) + "</p>" + tag(p) +
      "<h2>" + txt(p.titulo) + "</h2>" + place(p) + '<div class="atlas-leader__nums">' + figure(p) + '<p class="atlas-num"><strong>' + esc(p.nota) + " / 50</strong><span>" + t("score") + "</span></p></div>" + replica(p) +
      '<div class="atlas-actions"><a class="atlas-btn" data-open="' + esc(p.id) + '" href="' + href(p) + '">' + t("open") + '</a></div><p class="atlas-leader__rule">' + t("leader_rule").replace("{n}", run.length) + "</p></div>";
    A.paintPhotos(el, projects);
  }

  /* ---------- Painel do mapa ---------- */
  function mini(list) {
    return '<ul class="atlas-mini">' + list.map(function (p) {
      return '<li><button type="button" data-sel="' + esc(p.id) + '" data-lv="' + esc(p.alavanca) + '"><i></i><span><strong>' + txt(p.titulo) + "</strong><small>" + txt(p.local) + ", " + txt(p.pais) + "</small></span></button></li>";
    }).join("") + "</ul>";
  }
  function renderPanel() {
    var p = state.sel && byId[state.sel];
    if (p) {
      panel.innerHTML = media(p) + '<p class="atlas-photo-credit"></p><div class="atlas-panel__pad">' + tag(p) + "<h3>" + txt(p.titulo) + "</h3>" + place(p) + figure(p) +
        '<div class="atlas-actions"><button type="button" class="atlas-btn" data-open="' + esc(p.id) + '">' + t("open") + '</button><a class="atlas-link" data-src="' + esc(p.id) + '" href="' + url(p.fonteUrl) + '" target="_blank" rel="noopener">' + t("source") + '</a><button type="button" class="atlas-link" data-back>' + t("back") + "</button></div></div>";
      A.paintPhotos(panel, projects);
    } else if (state.group) {
      panel.innerHTML = '<div class="atlas-panel__pad"><h3 class="atlas-panel__lead">' + state.group.length + " " + t("here") + "</h3>" + mini(state.group.map(function (i) { return byId[i]; })) + "</div>";
    } else {
      var list = visible().sort(byRecent).slice(0, 5);
      panel.innerHTML = '<div class="atlas-panel__pad"><h3 class="atlas-panel__lead">' + t("latest") + '</h3><p class="atlas-panel__hint">' + (list.length ? t("hint") : t("none")) + "</p>" + mini(list) + "</div>";
    }
    panel.scrollTop = 0;
    [].forEach.call(land.children, function (el) { el.classList.toggle("on", !!p && el.getAttribute("data-c") === String(p.paisIso)); });
  }

  /* ---------- Mapa: enquadramento ---------- */
  function size() { return [canvas.clientWidth || 1, canvas.clientHeight || 1]; }
  function base() { var s = size(); return Math.min(s[0] / SPAN, s[1] / (BOTTOM - TOP)); }
  var MAXK = 14;
  function clamp(v) {
    v.k = Math.max(1, Math.min(MAXK, v.k));
    var s = size(), z = base() * v.k, hw = s[0] / 2 / z, hh = s[1] / 2 / z;
    v.x = hw * 2 >= W ? HOME : Math.max(hw, Math.min(W - hw, v.x));
    v.y = hh * 2 >= BOTTOM - TOP ? (TOP + BOTTOM) / 2 : Math.max(TOP + hh, Math.min(BOTTOM - hh, v.y));
    return v;
  }
  function toScreen(p) { var s = size(), z = base() * view.k; return [(p.xy[0] - view.x) * z + s[0] / 2, (p.xy[1] - view.y) * z + s[1] / 2]; }
  function paint() {
    var s = size(), z = base() * view.k;
    land.setAttribute("transform", "translate(" + (s[0] / 2 - view.x * z) + " " + (s[1] / 2 - view.y * z) + ") scale(" + z + ")");
    renderPins();
  }
  var raf = 0;
  function fly(to) {
    clamp(to);
    window.cancelAnimationFrame(raf);
    if (reduce) { view = to; paint(); return; }
    var from = { x: view.x, y: view.y, k: view.k }, t0 = performance.now();
    (function step(now) {
      var u = Math.min(1, Math.max(0, (now - t0) / 650)), e = 1 - Math.pow(1 - u, 3);
      var k = from.k * Math.pow(to.k / from.k, e), m = to.k === from.k ? e : (1 / from.k - 1 / k) / (1 / from.k - 1 / to.k);
      view = clamp({ k: k, x: from.x + (to.x - from.x) * m, y: from.y + (to.y - from.y) * m });
      paint();
      if (u < 1) raf = window.requestAnimationFrame(step);
    })(t0);
  }
  function fit(pts, pad) {
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; }), s = size(), b = base();
    var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min((s[0] - pad * 2) / Math.max(1, x1 - x0) / b, (s[1] - pad * 2) / Math.max(1, y1 - y0) / b) };
  }
  function setRegion(r) { state.region = r; renderRegions(); }

  /* ---------- Mapa: pontos, agrupados quando se sobrepõem ---------- */
  var pinKey = "";
  function renderPins() {
    var groups = [];
    visible().forEach(function (p) {
      var s = toScreen(p), g = groups.filter(function (g) { return Math.hypot(g.x - s[0], g.y - s[1]) < 27; })[0];
      if (g) { g.ps.push(p); g.x += (s[0] - g.x) / g.ps.length; g.y += (s[1] - g.y) / g.ps.length; }
      else groups.push({ x: s[0], y: s[1], ps: [p] });
    });
    var key = groups.map(function (g) { return g.ps.map(function (p) { return p.id; }).join("+"); }).join(",") + "|" + state.sel + "|" + en();
    if (key !== pinKey) {
      var act = document.activeElement, focus = act && act.parentNode === pinsEl ? act.getAttribute("data-ids") : null;
      pinKey = key;
      pinsEl.innerHTML = groups.map(function (g) {
        var ids = g.ps.map(function (p) { return p.id; }), p = g.ps[0], on = ids.indexOf(state.sel) > -1 ? " is-on" : "";
        if (ids.length > 1) return '<button type="button" class="atlas-pin atlas-pin--group' + on + '" data-ids="' + esc(ids.join(" ")) + '" aria-label="' + ids.length + " " + t("cluster") + '"><b>' + ids.length + "</b></button>";
        return '<button type="button" class="atlas-pin' + on + '" data-ids="' + esc(p.id) + '" data-lv="' + esc(p.alavanca) + '" data-st="' + esc(p.status) + '" aria-label="' + txt(p.titulo + ", " + p.local) + '"><b></b><em aria-hidden="true">' + txt(p.empresa) + "<br>" + txt(p.local) + "</em></button>";
      }).join("");
      if (focus) [].forEach.call(pinsEl.children, function (b) { if (b.getAttribute("data-ids") === focus) b.focus({ preventScroll: true }); });
    }
    var s = size();
    groups.forEach(function (g, i) {
      var el = pinsEl.children[i], tip = el.querySelector("em"), out = g.x < -20 || g.y < -20 || g.x > s[0] + 20 || g.y > s[1] + 20;
      el.style.transform = "translate(" + g.x.toFixed(1) + "px," + g.y.toFixed(1) + "px)";
      el.style.visibility = out ? "hidden" : "";
      if (tip) tip.className = (g.y < 90 ? "below " : "") + (g.x < 120 ? "left" : g.x > s[0] - 120 ? "right" : "");
    });
  }
  function select(id, move) {
    state.sel = id; state.group = null;
    renderPanel(); renderPins();
    if (id && move) { var p = byId[id]; setRegion(""); fly({ x: p.xy[0], y: p.xy[1], k: Math.max(view.k, 5) }); }
    if (id) track("atlas_projeto", { id: id });
  }

  /* ---------- Janela de detalhes ---------- */
  function openDialog(id) {
    var p = byId[id];
    if (!p) return;
    var facts = [["invest", txt(p.investimento)], ["capacity", txt(p.capacidade)], ["sector", t("se_" + p.setor)], ["score", esc(p.nota) + " / 50"], ["election", t(p.elegivel ? "elig" : "inelig")],
      ["sources", [[p.fonte + " (" + date(p.fonteData) + ")", p.fonteUrl]].concat(p.fontesExtra || []).map(function (f) { return '<a href="' + url(f[1]) + '" target="_blank" rel="noopener">' + txt(f[0]) + "</a>"; }).join("")]];
    dialog.innerHTML = '<button type="button" class="atlas-dialog__close" data-close aria-label="' + t("close") + '">×</button>' + media(p) + '<p class="atlas-photo-credit"></p><div class="atlas-dialog__body">' + tag(p) + '<h2 id="dlgTitulo">' + txt(p.titulo) + "</h2>" + place(p) + figure(p) + replica(p) +
      '<div class="atlas-actions">' + contact(p) + '<a class="atlas-link" data-src="' + esc(p.id) + '" href="' + url(p.fonteUrl) + '" target="_blank" rel="noopener">' + t("source") + '</a><button type="button" class="atlas-link" data-map="' + esc(p.id) + '">' + t("see_map") + '</button><button type="button" class="atlas-link" data-copy="' + esc(new URL(href(p), location.href).href) + '">' + t("copy") + "</button></div>" +
      '<dl class="atlas-facts">' + facts.map(function (f) { return "<div><dt>" + t(f[0]) + "</dt><dd>" + f[1] + "</dd></div>"; }).join("") + "</dl></div>";
    dialog.setAttribute("data-id", id);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    A.paintPhotos(dialog, projects);
    try { history.replaceState(null, "", "#" + id); } catch (e) {}
    track("atlas_detalhes", { id: id });
  }
  dialog.addEventListener("close", function () { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} });

  /* ---------- Eventos ---------- */
  function refresh() {
    if (state.sel && !matches(byId[state.sel])) state.sel = null;
    state.group = null;
    renderLevers(); renderCross(); renderGrid(); renderPanel(); renderPins();
  }
  document.addEventListener("click", function (e) {
    var el = e.target.closest ? e.target.closest("[data-open],[data-sel],[data-back],[data-close],[data-map],[data-clear],[data-x],[data-l],[data-r],[data-src],[data-copy],[data-cta]") : null;
    if (e.target === dialog) { dialog.close(); return; }
    if (!el) return;
    var g = function (a) { return el.getAttribute(a); };
    if (el.hasAttribute("data-src")) track("atlas_fonte", { id: g("data-src") });
    else if (el.hasAttribute("data-cta")) track("atlas_contato", { id: g("data-cta") });
    else if (el.hasAttribute("data-copy")) A.copy(el);
    else if (el.hasAttribute("data-open")) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      openDialog(g("data-open"));
    }
    else if (el.hasAttribute("data-sel")) select(g("data-sel"), true);
    else if (el.hasAttribute("data-back")) select(null);
    else if (el.hasAttribute("data-close")) dialog.close();
    else if (el.hasAttribute("data-map")) {
      var id = g("data-map");
      dialog.close();
      if (!matches(byId[id])) { clearFilters(); }
      select(id, true);
      canvas.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    }
    else if (el.hasAttribute("data-clear")) { clearFilters(); }
    else if (el.hasAttribute("data-x")) {
      var x = g("data-x"), v = x.split("|"), off = el.getAttribute("aria-pressed") === "true";
      state.lever = off ? "" : v[0]; state.sector = off ? "" : v[1]; state.status = state.q = ""; $("atlasSearch").value = "";
      renderSelects(); refresh();
      $("cruzTabela").querySelector('[data-x="' + x + '"]').focus({ preventScroll: true });
      if (!off) { track("atlas_cruzamento", { alavanca: v[0], setor: v[1] }); $("listaTopo").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); }
    }
    else if (el.hasAttribute("data-l")) {
      state.lever = g("data-l"); refresh();
      var b = $("atlasLevers").querySelector('[data-l="' + state.lever + '"]'); if (b) b.focus({ preventScroll: true });
    }
    else if (el.hasAttribute("data-r")) {
      var r = g("data-r"), q = REGIONS[r];
      setRegion(r);
      $("atlasRegions").querySelector('[data-r="' + r + '"]').focus({ preventScroll: true });
      fly(q ? fit([A.project(q[1], q[0]), A.project(q[1], q[2]), A.project(q[3], q[0]), A.project(q[3], q[2])], 6) : { x: HOME, y: (TOP + BOTTOM) / 2, k: 1 });
    }
  });
  function clearFilters() { state.lever = state.sector = state.status = state.q = ""; $("atlasSearch").value = ""; renderSelects(); refresh(); }
  $("atlasSearch").addEventListener("input", function () { state.q = this.value.trim(); refresh(); });
  $("atlasStatus").addEventListener("change", function () { state.status = this.value; refresh(); });
  [].forEach.call(document.querySelectorAll("[data-sector]"), function (el) {
    el.addEventListener("change", function () { state.sector = this.value; renderSelects(); refresh(); });
  });
  $("atlasSort").addEventListener("change", function () { state.sort = this.value; renderGrid(); });
  function zoom(f) { setRegion(""); fly({ x: view.x, y: view.y, k: view.k * f }); }
  $("zoomIn").addEventListener("click", function () { zoom(1.8); });
  $("zoomOut").addEventListener("click", function () { zoom(1 / 1.8); });

  var drag = null, moved = false;
  pinsEl.addEventListener("click", function (e) {
    var b = e.target.closest(".atlas-pin");
    if (!b || moved) return;
    var ids = b.getAttribute("data-ids").split(" ");
    if (ids.length === 1) { select(ids[0]); return; }
    var to = clamp(fit(ids.map(function (i) { return byId[i].xy; }), 70));
    if (to.k > view.k * 1.05) { setRegion(""); state.sel = null; renderPanel(); fly(to); }
    else { state.sel = null; state.group = ids; renderPanel(); renderPins(); }
  });
  canvas.addEventListener("pointerdown", function (e) {
    moved = false;
    if (e.button || e.target.closest(".atlas-zoom")) return;
    window.cancelAnimationFrame(raf);
    drag = { px: e.clientX, py: e.clientY, x: view.x, y: view.y };
  });
  window.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.px, dy = e.clientY - drag.py, z = base() * view.k;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    canvas.classList.add("is-dragging");
    view = clamp({ k: view.k, x: drag.x - dx / z, y: drag.y - dy / z });
    paint();
  });
  ["pointerup", "pointercancel"].forEach(function (n) { window.addEventListener(n, function () { drag = null; canvas.classList.remove("is-dragging"); }); });
  canvas.addEventListener("dblclick", function (e) {
    if (e.target.closest(".atlas-pin, .atlas-zoom")) return;
    var r = canvas.getBoundingClientRect(), z = base() * view.k;
    setRegion("");
    fly({ x: view.x + (e.clientX - r.left - r.width / 2) / z, y: view.y + (e.clientY - r.top - r.height / 2) / z, k: view.k * 2 });
  });
  window.addEventListener("resize", function () { if (projects.length) { clamp(view); paint(); } });
  window.addEventListener("hashchange", function () { openDialog(decodeURIComponent(location.hash.slice(1))); });

  function renderAll() {
    projects = raw.map(function (p) { return A.localize(p, tr); });
    projects.forEach(function (p) { p.xy = A.project(p.lat, p.lon); byId[p.id] = p; });
    $("atlasLangNote").textContent = en() && projects.some(function (p) { return !p.traduzido; }) ? t("lang_note") : "";
    renderStats(); renderLeader(); renderSelects(); renderRegions(); renderLevers(); renderCross(); renderGrid(); renderPanel(); paint();
    if (dialog.open) openDialog(dialog.getAttribute("data-id"));
  }

  /* ---------- Carga ---------- */
  function optional(u) { return json(u).catch(function () { return {}; }); }
  Promise.all([json("atlas/projetos.json"), optional("atlas/projetos.en.json"), optional("atlas/paginas.json")]).then(function (all) {
    var d = all[0];
    tr = all[1];
    (all[2].paginas || []).forEach(function (i) { pages[i] = 1; });
    updated = d.atualizadoEm;
    raw = d.projetos;
    renderAll();
    new MutationObserver(renderAll).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    if (location.hash) openDialog(decodeURIComponent(location.hash.slice(1)));
    json("atlas/mapa.json").then(function (m) {
      var has = {};
      projects.forEach(function (p) { has[p.paisIso] = 1; });
      land.innerHTML = m.paises.map(function (c) { return '<path data-c="' + (+c[0]) + '"' + (has[c[0]] ? ' class="has"' : "") + ' d="' + esc(c[1]) + '"/>'; }).join("");
      renderPanel();
    }).catch(function () {});
  }).catch(function () { $("atlasGrid").innerHTML = '<p class="atlas-empty">' + t("error") + "</p>"; });
})();
