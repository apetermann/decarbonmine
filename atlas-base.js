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

  /* ---------- Ilustrações por alavanca ---------- */
  var ART = {
    eficiencia: '<path d="M0 190h400v60H0z" fill="#1d4a52"/><path d="M60 190V96h54v94zM128 190v-62h70v62z" fill="#2d6670"/><path d="M74 96V52h26v44z" fill="#3c7a84"/><path d="M212 168h120a22 22 0 0 0 0-44h-92" fill="none" stroke="#ffd166" stroke-width="10" stroke-linecap="round"/><path d="m262 100-26 24 26 24" fill="none" stroke="#ffd166" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M80 36c0-14 14-12 14-26M96 38c0-14 14-12 14-26" stroke="#ffd166" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>',
    eletrificacao: '<path d="M0 200h400v50H0z" fill="#1d4a52"/><path d="M96 200 122 60h16l26 140M104 156h52M112 112h36M92 84h76M100 62h60" fill="none" stroke="#3c7a84" stroke-width="7" stroke-linejoin="round"/><path d="M92 84C40 100 20 98 0 92M168 84c80 34 160 30 232 0M160 62c90 34 170 28 240-6" fill="none" stroke="#8ea6ff" stroke-width="3" opacity=".8"/><path d="m286 96-44 66h34l-12 50 50-70h-36l18-46z" fill="#8ea6ff"/>',
    biomassa: '<path d="M0 196c90-22 160 12 240-4s110-14 160-4v62H0z" fill="#1d4a52"/><path d="M210 196v-40a62 50 0 0 1 124 0v40z" fill="#2d6670"/><path d="M210 158h124" stroke="#3c7a84" stroke-width="6"/><path d="M118 200c0-52 2-82 0-116" stroke="#8fd694" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M118 132c-46 4-62-20-64-50 40-2 64 14 64 50zM118 104c4-40 28-58 66-60 2 40-20 62-66 60z" fill="#8fd694"/>',
    hidrogenio: '<path d="M0 200h400v50H0z" fill="#1d4a52"/><rect x="54" y="118" width="190" height="66" rx="33" fill="#2d6670"/><path d="M96 118v66M202 118v66" stroke="#3c7a84" stroke-width="6"/><path d="M84 184v18M214 184v18" stroke="#3c7a84" stroke-width="10"/><path d="M288 124 336 88" stroke="#eef3f1" stroke-width="8"/><circle cx="286" cy="126" r="27" fill="#5fd6d3"/><circle cx="342" cy="84" r="27" fill="#5fd6d3"/>',
    ccus: '<path d="M0 142h400v108H0z" fill="#1d4a52"/><path d="M0 176c100-16 180 14 260 0s100-8 140-2v76H0z" fill="#163e46"/><path d="M0 214c100-14 200 12 400-4v40H0z" fill="#10313a"/><path d="M70 142V44h30v98zM112 142V86h66v56z" fill="#3c7a84"/><path d="M178 110h78v104" fill="none" stroke="#fd6e2c" stroke-width="9" stroke-linejoin="round"/><path d="m238 200 18 22 18-22" fill="none" stroke="#fd6e2c" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="214" cy="230" r="6" fill="#fd6e2c"/><circle cx="300" cy="232" r="6" fill="#fd6e2c"/><circle cx="326" cy="222" r="4" fill="#fd6e2c"/><circle cx="190" cy="222" r="4" fill="#fd6e2c"/>',
    circularidade: '<path d="M0 200h400v50H0z" fill="#1d4a52"/><path d="M58 200l30-42 34 14 26-30 40 58z" fill="#2d6670"/><path d="M214 200v-34h42v34zM262 200v-34h42v34zM238 162v-34h42v34z" fill="#3c7a84"/><path d="M140 92a62 62 0 0 1 114-16M262 104a62 62 0 0 1-112 20" fill="none" stroke="#eaa0d3" stroke-width="10" stroke-linecap="round"/><path d="m262 50-4 30-29-5M142 150l4-29 29 6" fill="none" stroke="#eaa0d3" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  function art(lever) {
    return '<svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M0 0h400v250H0z" fill="#123840"/>' + (ART[lever] || "") + "</svg>";
  }
  function media(p) {
    return '<div class="atlas-media"' + (p.foto && p.foto.commons ? ' data-photo="' + esc(p.id) + '"' : "") + ">" + art(p.alavanca) +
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

  window.DCMatlas = { t: t, en: en, esc: esc, txt: txt, url: url, num: num, date: date, project: project, projected: projected, localize: localize, json: json, art: art, media: media, paintPhotos: paintPhotos };

  /* ---------- Páginas de projeto (atlas/<id>.html) ---------- */
  var page = document.getElementById("atlasPagina");
  if (page) {
    var foto = page.getAttribute("data-foto");
    [].forEach.call(document.querySelectorAll("[data-art]"), function (el) { el.innerHTML = art(el.getAttribute("data-art")); });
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
