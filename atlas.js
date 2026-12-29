/* ============================================================
   DeCarbonMine: Atlas da Descarbonização Industrial
   Lê atlas/projetos.json e atlas/mapa.json e monta o mapa,
   os cartões e a janela de detalhes. Textos em i18n.js.
   ============================================================ */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $("atlasCanvas");
  if (!canvas) return;

  var LEVERS = ["eficiencia", "eletrificacao", "biomassa", "hidrogenio", "ccus", "circularidade"];
  var STATUS = ["operando", "em_construcao", "anunciado"];
  var REGIONS = {
    mundo: null,
    americas: [-125, 50, -32, -36],
    europa: [-11, 62, 27, 36],
    asia: [36, 48, 128, 12],
    oceania: [110, -9, 156, -42]
  };
  var W = 2040, SPAN = 1680, HOME = 1050, TOP = 25, BOTTOM = 890;
  var projects = [], byId = {}, updated = "";
  var state = { lever: "", status: "", q: "", sort: "recent", sel: null, group: null, region: "mundo" };
  var view = { x: HOME, y: (TOP + BOTTOM) / 2, k: 1 };
  var land = $("atlasLand"), pinsEl = $("atlasPins"), panel = $("atlasPanel"), dialog = $("atlasDialog");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Utilidades ---------- */
  function t(k) { return window.DCMi18n ? window.DCMi18n.t("atlas." + k) : k; }
  function en() { return !!window.DCMi18n && window.DCMi18n.getLang() === "en"; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function txt(s) { return esc(s).replace(/CO2/g, "CO₂").replace(/\bm3\b/g, "m³").replace(/\bH2\b/g, "H₂"); }
  function url(u) { return /^https:\/\//i.test(u || "") ? esc(u) : "#"; }
  function num(n) { return n.toLocaleString(en() ? "en-US" : "pt-BR"); }
  function date(d) {
    var p = String(d).split("-");
    return p.length === 3 ? (en() ? p[0] + "-" + p[1] + "-" + p[2] : p[2] + "/" + p[1] + "/" + p[0]) : esc(d);
  }
  function plain(s) { return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function isNew(p) { return (Date.now() - Date.parse(p.incluidoEm)) / 864e5 < 8 && p.incluidoEm !== "2026-12-27"; }
  function track(name, props) { if (window.DCMtrack) window.DCMtrack(name, props); }

  /* Projeção Natural Earth, a mesma usada para gerar mapa.json */
  function project(lat, lon) {
    var k = 2000 / (2 * Math.PI * 0.8707), l = lon * Math.PI / 180, p = lat * Math.PI / 180, a = p * p, b = a * a;
    return [
      1000 + k * l * (0.8707 - 0.131979 * a + b * (-0.013791 + b * (0.003971 * a - 0.001529 * b))),
      540 - k * p * (1.007226 + a * (0.015085 + b * (-0.044475 + 0.028874 * a - 0.005916 * b)))
    ];
  }

  /* ---------- Ilustrações por alavanca ---------- */
  var ART = {
    eficiencia: '<path d="M0 190h400v60H0z" fill="#1d4a52"/><path d="M60 190V96h54v94zM128 190v-62h70v62z" fill="#2d6670"/><path d="M74 96V52h26v44z" fill="#3c7a84"/><path d="M212 168h120a22 22 0 0 0 0-44h-92" fill="none" stroke="#ffd166" stroke-width="10" stroke-linecap="round"/><path d="m262 100-26 24 26 24" fill="none" stroke="#ffd166" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M80 36c0-14 14-12 14-26M96 38c0-14 14-12 14-26" stroke="#ffd166" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>',
    eletrificacao: '<path d="M0 200h400v50H0z" fill="#1d4a52"/><path d="M96 200 122 60h16l26 140M104 156h52M112 112h36M92 84h76M100 62h60" fill="none" stroke="#3c7a84" stroke-width="7" stroke-linejoin="round"/><path d="M92 84C40 100 20 98 0 92M168 84c80 34 160 30 232 0M160 62c90 34 170 28 240-6" fill="none" stroke="#8ea6ff" stroke-width="3" opacity=".8"/><path d="m286 96-44 66h34l-12 50 50-70h-36l18-46z" fill="#8ea6ff"/>',
    biomassa: '<path d="M0 196c90-22 160 12 240-4s110-14 160-4v62H0z" fill="#1d4a52"/><path d="M210 196v-40a62 50 0 0 1 124 0v40z" fill="#2d6670"/><path d="M210 158h124" stroke="#3c7a84" stroke-width="6"/><path d="M118 200c0-52 2-82 0-116" stroke="#8fd694" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M118 132c-46 4-62-20-64-50 40-2 64 14 64 50zM118 104c4-40 28-58 66-60 2 40-20 62-66 60z" fill="#8fd694"/>',
    hidrogenio: '<path d="M0 200h400v50H0z" fill="#1d4a52"/><rect x="54" y="118" width="190" height="66" rx="33" fill="#2d6670"/><path d="M96 118v66M202 118v66" stroke="#3c7a84" stroke-width="6"/><path d="M84 184v18M214 184v18" stroke="#3c7a84" stroke-width="10"/><path d="M288 124 336 88" stroke="#eef3f1" stroke-width="8"/><circle cx="286" cy="126" r="27" fill="#5fd6d3"/><circle cx="342" cy="84" r="27" fill="#5fd6d3"/>',
    ccus: '<path d="M0 142h400v108H0z" fill="#1d4a52"/><path d="M0 176c100-16 180 14 260 0s100-8 140-2v76H0z" fill="#163e46"/><path d="M0 214c100-14 200 12 400-4v40H0z" fill="#10313a"/><path d="M70 142V44h30v98zM112 142V86h66v56z" fill="#3c7a84"/><path d="M178 110h78v104" fill="none" stroke="#fd6e2c" stroke-width="9" stroke-linejoin="round"/><path d="m238 200 18 22 18-22" fill="none" stroke="#fd6e2c" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="214" cy="230" r="6" fill="#fd6e2c"/><circle cx="300" cy="232" r="6" fill="#fd6e2c"/><circle cx="326" cy="222" r="4" fill="#fd6e2c"/><circle cx="190" cy="222" r="4" fill="#fd6e2c"/>',
    circularidade: '<path d="M0 200h400v50H0z" fill="#1d4a52"/><path d="M58 200l30-42 34 14 26-30 40 58z" fill="#2d6670"/><path d="M214 200v-34h42v34zM262 200v-34h42v34zM238 162v-34h42v34z" fill="#3c7a84"/><path d="M140 92a62 62 0 0 1 114-16M262 104a62 62 0 0 1-112 20" fill="none" stroke="#eaa0d3" stroke-width="10" stroke-linecap="round"/><path d="m262 50-4 30-29-5M142 150l4-29 29 6" fill="none" stroke="#eaa0d3" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  function media(p) {
    return '<div class="atlas-media"' + (p.foto && p.foto.commons ? ' data-photo="' + esc(p.id) + '"' : "") + '>' +
      '<svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M0 0h400v250H0z" fill="#123840"/>' + (ART[p.alavanca] || "") + "</svg>" +
      (isNew(p) ? '<span class="atlas-media__new">' + t("new") + "</span>" : "") + "</div>";
  }

  /* ---------- Fotos do Wikimedia Commons: autor e licença vêm da origem ---------- */
  var photos = null;
  function loadPhotos() {
    if (photos) return photos;
    var names = projects.filter(function (p) { return p.foto && p.foto.commons; }).map(function (p) { return "File:" + p.foto.commons; });
    if (!names.length) return (photos = Promise.resolve({}));
    var batches = [];
    for (var i = 0; i < names.length; i += 40) batches.push(names.slice(i, i + 40));
    photos = Promise.all(batches.map(function (b) {
      return fetch("https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=960&iiextmetadatafilter=Artist|LicenseShortName|LicenseUrl&titles=" + encodeURIComponent(b.join("|")), { referrerPolicy: "no-referrer" })
        .then(function (r) { return r.json(); })
        .catch(function () { return {}; });
    })).then(function (all) {
      var map = {};
      all.forEach(function (j) {
        ((j.query && j.query.pages) || []).forEach(function (pg) {
          var ii = pg.imageinfo && pg.imageinfo[0], m = ii && ii.extmetadata;
          if (!m || !m.LicenseShortName || !/^(cc|public domain|pd|no restrictions)/i.test(m.LicenseShortName.value) || /-n[cd]/i.test(m.LicenseShortName.value)) return;
          var artist = new DOMParser().parseFromString((m.Artist && m.Artist.value) || "", "text/html").body.textContent.trim().replace(/\s+/g, " ");
          map[pg.title.replace(/^File:/, "")] = { src: ii.thumburl || ii.url, page: ii.descriptionurl, by: artist.slice(0, 90), lic: m.LicenseShortName.value, licUrl: m.LicenseUrl && m.LicenseUrl.value };
        });
      });
      return map;
    });
    return photos;
  }
  function paintPhotos(root) {
    var els = [].slice.call(root.querySelectorAll("[data-photo]"));
    if (!els.length) return;
    loadPhotos().then(function (map) {
      els.forEach(function (el) {
        var p = byId[el.getAttribute("data-photo")], f = map[p.foto.commons.replace(/_/g, " ")];
        if (!f || !/^https:\/\/upload\.wikimedia\.org\//.test(f.src)) return;
        var img = new Image();
        img.alt = p.foto.legenda || "";
        img.loading = "lazy"; img.decoding = "async"; img.referrerPolicy = "no-referrer";
        img.onload = function () {
          img.classList.add("is-in");
          var c = el.parentNode && el.parentNode.querySelector(".atlas-photo-credit");
          if (c) c.innerHTML = txt(p.foto.legenda ? p.foto.legenda + ". " : "") + t("photo") + ": " + esc(f.by) + (f.by ? ", " : "") +
            (f.licUrl ? '<a href="' + url(f.licUrl.replace(/^http:/, "https:")) + '" target="_blank" rel="noopener">' + esc(f.lic) + "</a>" : esc(f.lic)) +
            ', <a href="' + url(f.page) + '" target="_blank" rel="noopener">Wikimedia Commons</a>.';
        };
        img.onerror = function () { img.remove(); };
        img.src = f.src;
        el.insertBefore(img, el.querySelector(".atlas-media__new"));
      });
    });
  }

  /* ---------- Blocos comuns ---------- */
  function tag(p) { return '<p class="atlas-tag" data-lv="' + esc(p.alavanca) + '"><i></i>' + t("a_" + p.alavanca) + " <span>" + t("s_" + p.status) + "</span></p>"; }
  function place(p) { return '<p class="atlas-place">' + txt(p.empresa) + "<br>" + txt(p.local) + ", " + txt(p.pais) + "</p>"; }
  function figure(p) {
    if (p.tco2e == null) return '<p class="atlas-num atlas-num--nd"><strong>' + t("undisclosed") + "</strong></p>";
    return '<p class="atlas-num"><strong>' + num(p.tco2e) + "</strong><span>" + t(p.status === "operando" ? "per_year" : "projected") + "</span></p>";
  }

  /* ---------- Filtros ---------- */
  function matches(p, skipLever) {
    if (!skipLever && state.lever && p.alavanca !== state.lever) return false;
    if (state.status && p.status !== state.status) return false;
    if (state.q) {
      var hay = plain([p.titulo, p.empresa, p.pais, p.local, p.regiao, p.setor, p.capacidade, t("a_" + p.alavanca)].join(" "));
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

  /* ---------- Cartões ---------- */
  function renderGrid() {
    var list = visible().sort(state.sort === "impact" ? function (a, b) { return (b.tco2e || 0) - (a.tco2e || 0); } : state.sort === "score" ? function (a, b) { return b.nota - a.nota; } : byRecent);
    $("atlasCount").textContent = list.length ? list.length + " " + t(list.length === 1 ? "count1" : "count") : "";
    var g = $("atlasGrid");
    g.innerHTML = list.length ? list.map(function (p) {
      return '<article class="atlas-card">' + media(p) + '<div class="atlas-card__body">' + tag(p) + '<h3><button type="button" data-open="' + esc(p.id) + '">' + txt(p.titulo) + "</button></h3>" + place(p) + figure(p) + "</div></article>";
    }).join("") : '<p class="atlas-empty">' + t("none") + ' <button type="button" class="atlas-link" data-clear>' + t("clear") + "</button></p>";
    paintPhotos(g);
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
      paintPhotos(panel);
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
    var facts = [["invest", txt(p.investimento)], ["capacity", txt(p.capacidade)], ["transfer", txt(p.transferibilidade)], ["score", esc(p.nota) + " / 50"], ["election", t(p.elegivel ? "elig" : "inelig")],
      ["sources", [[p.fonte + " (" + date(p.fonteData) + ")", p.fonteUrl]].concat(p.fontesExtra || []).map(function (f) { return '<a href="' + url(f[1]) + '" target="_blank" rel="noopener">' + txt(f[0]) + "</a>"; }).join("")]];
    dialog.innerHTML = '<button type="button" class="atlas-dialog__close" data-close aria-label="' + t("close") + '">×</button>' + media(p) + '<p class="atlas-photo-credit"></p><div class="atlas-dialog__body">' + tag(p) + '<h2 id="dlgTitulo">' + txt(p.titulo) + "</h2>" + place(p) + figure(p) +
      '<dl class="atlas-facts">' + facts.map(function (f) { return "<div><dt>" + t(f[0]) + "</dt><dd>" + f[1] + "</dd></div>"; }).join("") + "</dl>" +
      '<div class="atlas-actions"><a class="atlas-btn" data-src="' + esc(p.id) + '" href="' + url(p.fonteUrl) + '" target="_blank" rel="noopener">' + t("source") + '</a><button type="button" class="atlas-link" data-map="' + esc(p.id) + '">' + t("see_map") + "</button></div></div>";
    dialog.setAttribute("data-id", id);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    paintPhotos(dialog);
    try { history.replaceState(null, "", "#" + id); } catch (e) {}
    track("atlas_detalhes", { id: id });
  }
  dialog.addEventListener("close", function () { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} });

  /* ---------- Eventos ---------- */
  function refresh() {
    if (state.sel && !matches(byId[state.sel])) state.sel = null;
    state.group = null;
    renderLevers(); renderGrid(); renderPanel(); renderPins();
  }
  document.addEventListener("click", function (e) {
    var el = e.target.closest ? e.target.closest("[data-open],[data-sel],[data-back],[data-close],[data-map],[data-clear],[data-l],[data-r],[data-src]") : null;
    if (e.target === dialog) { dialog.close(); return; }
    if (!el) return;
    var g = function (a) { return el.getAttribute(a); };
    if (el.hasAttribute("data-src")) track("atlas_fonte", { id: g("data-src") });
    else if (el.hasAttribute("data-open")) openDialog(g("data-open"));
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
    else if (el.hasAttribute("data-l")) {
      state.lever = g("data-l"); refresh();
      var b = $("atlasLevers").querySelector('[data-l="' + state.lever + '"]'); if (b) b.focus({ preventScroll: true });
    }
    else if (el.hasAttribute("data-r")) {
      var r = g("data-r"), q = REGIONS[r];
      setRegion(r);
      $("atlasRegions").querySelector('[data-r="' + r + '"]').focus({ preventScroll: true });
      fly(q ? fit([project(q[1], q[0]), project(q[1], q[2]), project(q[3], q[0]), project(q[3], q[2])], 6) : { x: HOME, y: (TOP + BOTTOM) / 2, k: 1 });
    }
  });
  function clearFilters() { state.lever = state.status = state.q = ""; $("atlasSearch").value = ""; renderSelects(); refresh(); }
  $("atlasSearch").addEventListener("input", function () { state.q = this.value.trim(); refresh(); });
  $("atlasStatus").addEventListener("change", function () { state.status = this.value; refresh(); });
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
    renderStats(); renderSelects(); renderRegions(); renderLevers(); renderGrid(); renderPanel(); paint();
    if (dialog.open) openDialog(dialog.getAttribute("data-id"));
  }

  /* ---------- Carga ---------- */
  function json(u) { return fetch(u, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); }
  json("atlas/projetos.json").then(function (d) {
    updated = d.atualizadoEm;
    projects = d.projetos;
    projects.forEach(function (p) { p.xy = project(p.lat, p.lon); byId[p.id] = p; });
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
