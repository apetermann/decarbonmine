/* DeCarbonMine: integra atlas/index.html à página atlas.html.
   Aplica as cores e fontes do site e ajusta a altura do quadro ao conteúdo. */
(function () {
  "use strict";
  var frame = document.getElementById("atlasFrame");
  if (!frame) return;

  var THEME =
    ":root{--bg:#0c1728;--card:#13273a;--line:#28465a;--txt:#eef3f1;--mut:#a9bcc0;--acc:#fd6e2c;--acc2:#ffd166}" +
    "html,body{overflow-x:hidden;overflow-y:hidden}" +
    "body{font-family:'Hanken Grotesk',system-ui,sans-serif}" +
    "h1{font-family:'Fraunces',Georgia,serif;font-weight:400}" +
    "button{font:inherit;font-size:14px}" +
    "main{grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))}" +
    "body>footer{display:none}";
  var FONTS = "https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;600;700;800&family=Fraunces:opsz,wght@9..144,400&display=swap";
  var observer = null;

  function setup() {
    var doc;
    try { doc = frame.contentDocument; } catch (e) { return; }
    if (!doc || !doc.body || !doc.body.children.length || doc.getElementById("dcm-theme")) return;

    var link = doc.createElement("link");
    link.rel = "stylesheet";
    link.href = FONTS;
    doc.head.appendChild(link);
    var style = doc.createElement("style");
    style.id = "dcm-theme";
    style.textContent = THEME;
    doc.head.appendChild(style);

    var fit = function () {
      frame.style.height = Math.ceil(doc.body.getBoundingClientRect().height) + "px";
    };
    fit();
    if (observer) observer.disconnect();
    if ("ResizeObserver" in window) {
      observer = new ResizeObserver(fit);
      observer.observe(doc.body);
    } else {
      window.setInterval(fit, 500);
    }
  }

  frame.addEventListener("load", setup);
  if (frame.contentDocument && frame.contentDocument.readyState === "complete") setup();
})();
