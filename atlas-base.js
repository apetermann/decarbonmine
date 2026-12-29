/* ============================================================
   DeCarbonMine: base comum do Atlas
   Usada por atlas.html, pelas páginas em atlas/ e pela página inicial.
   ============================================================ */
(function () {
  "use strict";
  var ROOT = document.documentElement.getAttribute("data-root") || "";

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
  function isNew(p) { return (Date.now() - Date.parse(p.incluidoEm)) / 864e5 < 8 && p.incluidoEm !== "2026-12-27"; }
  /* Projeção Natural Earth, a mesma usada para gerar mapa.json */
  function project(lat, lon) {
    var k = 2000 / (2 * Math.PI * 0.8707), l = lon * Math.PI / 180, p = lat * Math.PI / 180, a = p * p, b = a * a;
    return [
      1000 + k * l * (0.8707 - 0.131979 * a + b * (-0.013791 + b * (0.003971 * a - 0.001529 * b))),
      540 - k * p * (1.007226 + a * (0.015085 + b * (-0.044475 + 0.028874 * a - 0.005916 * b)))
    ];
  }

  /* Projeto em operação cujo número a própria fonte descreve como projetado */
  function projected(p) { return p.status !== "operando" || /projetad|potencia|esperad/i.test(p.capacidadePt || p.capacidade); }

  /* ---------- Tradução: só vale enquanto o texto em português for o mesmo que foi traduzido.
     O mesmo cálculo está em tools/gerar_atlas.py. ---------- */
  var FIELDS = ["titulo", "empresa", "pais", "local", "investimento", "capacidade", "transferibilidade", "fonte"];
  function stamp(p) {
    var s = FIELDS.map(function (f) { return p[f]; }).join("|"), h = 7;
    for (var i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0;
    return h.toString(16);
  }
  function localize(p, tr) {
    var e = tr && tr[p.id], o = {};
    if (!en() || !e || e.base !== stamp(p)) return p;
    Object.keys(p).forEach(function (k) { o[k] = p[k]; });
    FIELDS.forEach(function (k) { if (e[k]) o[k] = e[k]; });
    o.capacidadePt = p.capacidade;
    if (e.fontesExtra) o.fontesExtra = (p.fontesExtra || []).map(function (f, i) { return [e.fontesExtra[i] || f[0], f[1]]; });
    if (p.foto && e.legenda) o.foto = { commons: p.foto.commons, legenda: e.legenda };
    o.traduzido = true;
    return o;
  }

  function json(u) { return fetch(ROOT + u, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); }

  /* ---------- Imagem do projeto: mapa do local, coberto pela foto quando existe.
     Os mapas saem de tools/gerar_atlas.py; sem mapa próprio, aparece o mapa-múndi. ---------- */
  function map(id) {
    var base = ROOT + "atlas/";
    return '<img class="atlas-local" src="' + base + "mapas/" + esc(id) + '.svg" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=\'' + base + 'mapa-mini.svg\'">';
  }
  function media(p) {
    return '<div class="atlas-media"' + (p.foto && p.foto.commons ? ' data-photo="' + esc(p.id) + '"' : "") + ">" + map(p.id) +
      (isNew(p) ? '<span class="atlas-media__new">' + t("new") + "</span>" : "") + "</div>";
  }

  /* ---------- Fotos do Wikimedia Commons: autor e licença vêm da origem ---------- */
  var photos = null;
  function loadPhotos(projects) {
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
  function paintPhotos(root, projects) {
    var byId = {};
    projects.forEach(function (p) { byId[p.id] = p; });
    var els = [].slice.call(root.querySelectorAll("[data-photo]"));
    if (!els.length) return;
    loadPhotos(projects).then(function (map) {
      els.forEach(function (el) {
        var p = byId[el.getAttribute("data-photo")], f = map[p.foto.commons.replace(/_/g, " ")];
        if (!f || !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(f.src)) return;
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

  window.DCMatlas = { t: t, en: en, esc: esc, txt: txt, url: url, num: num, date: date, project: project, projected: projected, localize: localize, json: json, media: media, paintPhotos: paintPhotos };

  /* ---------- Páginas de projeto (atlas/<id>.html) ---------- */
  var page = document.getElementById("atlasPagina");
  if (page) {
    var foto = page.getAttribute("data-foto");
    var swap = function () {
      [].forEach.call(document.querySelectorAll("[data-en]"), function (el) {
        if (!el.hasAttribute("data-pt")) el.setAttribute("data-pt", el.textContent);
        el.textContent = el.getAttribute(en() ? "data-en" : "data-pt");
      });
    };
    swap();
    new MutationObserver(swap).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    if (foto) paintPhotos(page, [{ id: page.getAttribute("data-id"), foto: { commons: foto, legenda: page.getAttribute("data-legenda") } }]);
    [].forEach.call(document.querySelectorAll("[data-copy]"), function (b) { b.addEventListener("click", function () { copy(b); }); });
  }
  function copy(b) {
    var link = b.getAttribute("data-copy");
    if (!navigator.clipboard) { window.prompt(t("copy"), link); return; }
    navigator.clipboard.writeText(link).then(function () {
      b.textContent = t("copied");
      window.setTimeout(function () { b.textContent = t("copy"); }, 2200);
    }, function () { window.prompt(t("copy"), link); });
  }
  window.DCMatlas.copy = copy;

  /* ---------- Chamada na página inicial ---------- */
  var home = document.getElementById("homeAtlasPins");
  if (home) json("atlas/projetos.json").then(function (d) {
    var c = {}, P = d.projetos;
    home.innerHTML = P.map(function (p) {
      var q = project(p.lat, p.lon);
      c[p.pais] = 1;
      return '<i data-lv="' + esc(p.alavanca) + '" style="left:' + ((q[0] - 210) / 16.8).toFixed(2) + "%;top:" + ((q[1] - 25) / 8.65).toFixed(2) + '%"></i>';
    }).join("");
    var n = { projetos: P.length, paises: Object.keys(c).length, operando: P.filter(function (p) { return p.status === "operando"; }).length };
    [].forEach.call(document.querySelectorAll("[data-atlas-n]"), function (el) { el.textContent = n[el.getAttribute("data-atlas-n")]; });
    document.getElementById("homeAtlasStats").hidden = false;
  }).catch(function () {});
})();
