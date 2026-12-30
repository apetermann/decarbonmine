"""Gera o que depende de atlas/projetos.json. Rodar na raiz do site, sempre que os dados mudarem:

    python tools/gerar_atlas.py             páginas, mapas, sitemap e versão dos arquivos
    python tools/gerar_atlas.py --imagens   também a imagem de compartilhamento de cada projeto
                                            (precisa de Chrome ou Edge e de Pillow)

    python tools/gerar_atlas.py --conferir  só confere os dados; termina com erro se faltar algo
    python tools/gerar_atlas.py --bases     mostra o valor de "base" de cada tradução que falta

No GitHub, .github/workflows/atlas.yml roda este script a cada mudança de dados na main.

As traduções ficam em atlas/projetos.en.json. Quando o texto em português muda, a
tradução deixa de valer e o script avisa.
"""
import hashlib
import html
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ATLAS = ROOT / "atlas"
SITE = "https://decarbonmine.com/"
MARK = "<!-- gerado por tools/gerar_atlas.py -->"
FIELDS = ["titulo", "empresa", "pais", "local", "investimento", "capacidade", "transferibilidade", "fonte"]


def read(p):
    return p.read_text(encoding="utf-8").replace("\r\n", "\n")


def write(p, s):
    if not p.exists() or read(p) != s:
        p.write_text(s, encoding="utf-8", newline="\n")


def stamp(p):
    """Mesmo cálculo de stamp() em atlas-base.js."""
    b, h = "|".join(p[f] for f in FIELDS).encode("utf-16-le"), 7
    for i in range(0, len(b), 2):
        h = (h * 31 + int.from_bytes(b[i:i + 2], "little")) & 0xFFFFFFFF
    return format(h, "x")


def fmt(s):
    s = re.sub(r"\bm3\b", "m³", str(s).replace("CO2", "CO₂"))
    return re.sub(r"\bH2\b", "H₂", s)


def e(s):
    return html.escape(fmt(s), quote=True)


def link(u):
    return html.escape(u, quote=True) if u.startswith("https://") else "#"


def dictionaries():
    """Lê as chaves atlas.* de i18n.js, para não repetir os textos aqui."""
    src = read(ROOT / "i18n.js")
    cut = src.index('"atlas.lang_note"', src.index('"atlas.lang_note"') + 1)
    start = src.rindex('"atlas.w_index"', 0, cut)
    out = []
    for part in (src[:start], src[start:]):
        out.append({k: json.loads(v) for k, v in re.findall(r'"atlas\.(\w+)":\s*("(?:[^"\\]|\\.)*")', part)})
    return out


PT, EN = dictionaries()


def label(key, tag="span"):
    return f'<{tag} data-i18n="atlas.{key}">{e(PT[key])}</{tag}>'


def projected(p):
    return p["status"] != "operando" or re.search(r"projetad|potencia|esperad", p["capacidade"], re.I)


def both(pt, en, tag, attrs=""):
    alt = f' data-en="{e(en)}"' if en else ""
    return f"<{tag}{attrs}{alt}>{e(pt)}</{tag}>"


def date(d, en=False):
    y, m, dd = d.split("-")
    return d if en else f"{dd}/{m}/{y}"


def number(p):
    if p["tco2e"] is None:
        return f'<p class="atlas-num atlas-num--nd">{label("undisclosed", "strong")}</p>'
    n = f'{p["tco2e"]:,}'
    return f'<p class="atlas-num">{both(n.replace(",", "."), n, "strong")}{label("projected" if projected(p) else "per_year")}</p>'


def tag(p):
    return f'<p class="atlas-tag" data-lv="{p["alavanca"]}"><i></i>{label("a_" + p["alavanca"], "b")} {label("s_" + p["status"])}</p>'


def place(p, t):
    where = both(f'{p["local"]}, {p["pais"]}', t and f'{t["local"]}, {t["pais"]}', "span")
    return f'<p class="atlas-place">{both(p["empresa"], t and (t.get("empresa") or p["empresa"]), "span")}<br>{where}</p>'


def shell():
    """Cabeçalho, menu e rodapé vêm de atlas.html, com caminhos ajustados para a subpasta."""
    src = read(ROOT / "atlas.html")
    fix = lambda s: re.sub(r'(href|src)="(?!https?:|mailto:|#|\.\./)', r'\1="../', s)
    links = src[src.index('  <link rel="apple-touch-icon"'):src.index("</head>")]
    top = src[src.index("<body>"):src.index('  <main id="conteudo">')]
    cta = src[src.index("    <!-- ===== CTA ===== -->"):src.index("  </main>")]
    foot = src[src.index("  <footer"):src.index('  <script src="i18n.js')]
    return tuple(fix(s) for s in (links, top, cta, foot))


def page(p, t, others, parts):
    links, top, cta, foot = parts
    address = f'{SITE}atlas/{p["id"]}.html'
    image = f'atlas/img/{p["id"]}.jpg' if (ATLAS / "img" / f'{p["id"]}.jpg').exists() else "assets/og-image.jpg"
    title = e(p["titulo"])
    desc = e(f'{p["empresa"]}, {p["local"]}, {p["pais"]}. {p["transferibilidade"]}')
    photo = p.get("foto") or {}
    legend = photo.get("legenda", "")
    facts = [("sector", label("se_" + p["setor"])), ("invest", both(p["investimento"], t and t["investimento"], "span")),
             ("capacity", both(p["capacidade"], t and t["capacidade"], "span")), ("score", f'{p["nota"]} / 50')]
    src = [(f'{p["fonte"]} ({date(p["fonteData"])})', t and f'{t["fonte"]} ({date(p["fonteData"], True)})', p["fonteUrl"])]
    for i, (name, u) in enumerate(p.get("fontesExtra") or []):
        src.append((name, t and (t.get("fontesExtra") or [None] * 9)[i], u))
    facts.append(("sources", "".join(both(a, b, "a", f' href="{link(u)}" target="_blank" rel="noopener"') for a, b, u in src)))
    rows = "\n".join(f"            <div>{label(k, 'dt')}<dd>{v}</dd></div>" for k, v in facts)
    cards = "\n".join(
        f'          <article class="atlas-card"><div class="atlas-media">{local_map(o)}</div><div class="atlas-card__body">{tag(o)}'
        f'<h3>{both(o["titulo"], ot and ot["titulo"], "a", chr(32) + "href=" + chr(34) + o["id"] + ".html" + chr(34))}</h3>{place(o, ot)}{number(o)}</div></article>'
        for o, ot in others)
    return f'''<!DOCTYPE html>
<html lang="pt-BR" data-root="../">
<head>
  {MARK}
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{title} | Atlas DeCarbonMine</title>
  <meta name="description" content="{desc}" />
  <link rel="canonical" href="{address}" />
  <meta name="theme-color" content="#123840" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="DeCarbonMine" />
  <meta property="og:locale" content="pt_BR" />
  <meta property="og:url" content="{address}" />
  <meta property="og:title" content="{title}" />
  <meta property="og:description" content="{desc}" />
  <meta property="og:image" content="{SITE}{image}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{title}" />
  <meta name="twitter:description" content="{desc}" />
  <meta name="twitter:image" content="{SITE}{image}" />
{links}</head>
{top}  <main id="conteudo">
    <header class="page-header projeto-hero">
      <div class="page-header__glow" aria-hidden="true"></div>
      <div class="page-header__inner">
        <a class="projeto-back" href="../atlas.html" data-i18n="atlas.all_link">{e(PT["all_link"])}</a>
        {tag(p)}
        {both(p["titulo"], t and t["titulo"], "h1")}
        {place(p, t)}
      </div>
    </header>

    <section class="section">
      <div class="container projeto" id="atlasPagina" data-id="{p["id"]}" data-foto="{html.escape(photo.get("commons", ""), quote=True)}" data-legenda="{e(legend)}">
        <div>
          <div class="atlas-media"{' data-photo="' + p["id"] + '"' if photo else ""}>{local_map(p)}</div>
          <p class="atlas-photo-credit"></p>
          <dl class="atlas-facts">
{rows}
          </dl>
        </div>
        <aside class="projeto__side">
          {number(p)}
          <div class="atlas-replica">{label("transfer", "strong")}{both(p["transferibilidade"], t and t["transferibilidade"], "p")}</div>
          <div class="atlas-actions">
            <a class="atlas-btn" href="../contato.html?projeto={p["id"]}#contactForm" data-i18n="atlas.cta">{e(PT["cta"])}</a>
            <button type="button" class="atlas-link" data-copy="{address}" data-i18n="atlas.copy">{e(PT["copy"])}</button>
          </div>
        </aside>
      </div>
    </section>

    <section class="section projeto-more">
      <div class="container">
        <h2 class="section__title" data-i18n="atlas.more">{e(PT["more"])}</h2>
        <div class="atlas-grid">
{cards}
        </div>
      </div>
    </section>

{cta}  </main>

{foot}  <script src="../i18n.js"></script>
  <script src="../script.js"></script>
  <script src="../atlas-base.js"></script>
  <script src="../analytics.js"></script>
</body>
</html>
'''


def local_map(p):
    return f'<img class="atlas-local" src="mapas/{p["id"]}.svg" alt="" width="400" height="250">'


def related(p, projects, tr):
    rank = lambda o: ((o["setor"] == p["setor"] and p["setor"] != "outros") * 2 + (o["alavanca"] == p["alavanca"]) * 2, o["nota"])
    best = sorted((o for o in projects if o["id"] != p["id"]), key=rank, reverse=True)[:3]
    return [(o, tr.get(o["id"])) for o in best]


LEVER = {"eficiencia": "#ffd166", "eletrificacao": "#8ea6ff", "biomassa": "#8fd694", "hidrogenio": "#5fd6d3", "ccus": "#fd6e2c", "circularidade": "#eaa0d3"}


def locate(lat, lon):
    """Projeção Natural Earth, igual a project() em atlas-base.js."""
    k, l, p = 2000 / (2 * math.pi * 0.8707), math.radians(lon), math.radians(lat)
    a = p * p
    b = a * a
    return (1000 + k * l * (0.8707 - 0.131979 * a + b * (-0.013791 + b * (0.003971 * a - 0.001529 * b))),
            540 - k * p * (1.007226 + a * (0.015085 + b * (-0.044475 + 0.028874 * a - 0.005916 * b))))


def outlines():
    out = []
    for iso, d in json.loads(read(ATLAS / "mapa.json"))["paises"]:
        for ring in re.findall(r"M([^M]+)", d):
            start, _, rest = ring.replace("z", "").partition("l")
            n = [float(v) for v in re.findall(r"-?\d*\.?\d+", start)][:2]
            steps, pts = [float(v) for v in re.findall(r"-?\d*\.?\d+", rest)], [tuple(n)]
            for dx, dy in zip(steps[::2], steps[1::2]):
                pts.append((pts[-1][0] + dx, pts[-1][1] + dy))
            out.append((str(iso), pts))
    return out


def clip(pts, w, h):
    """Corta o contorno na janela 0..w x 0..h, com folga para a borda não aparecer."""
    m = 6
    for axis, limit, sign in ((0, -m, 1), (0, w + m, -1), (1, -m, 1), (1, h + m, -1)):
        out = []
        for a, b in zip(pts, pts[1:] + pts[:1]):
            ia, ib = (a[axis] - limit) * sign >= 0, (b[axis] - limit) * sign >= 0
            if ia:
                out.append(a)
            if ia != ib:
                t = (limit - a[axis]) / (b[axis] - a[axis])
                out.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
        pts = out
        if not pts:
            break
    return pts


def local_maps(projects):
    """Mapa do entorno de cada projeto, com o país em destaque e o ponto no centro."""
    rings, folder = outlines(), ATLAS / "mapas"
    folder.mkdir(exist_ok=True)
    for p in projects:
        x, y = locate(p["lat"], p["lon"])
        own = [r for iso, r in rings if iso == str(p["paisIso"])]
        size = 0
        for r in own:
            xs, ys = [q[0] for q in r], [q[1] for q in r]
            if min(xs) - 3 <= x <= max(xs) + 3 and min(ys) - 3 <= y <= max(ys) + 3:
                size = max(size, max(xs) - min(xs), 1.6 * (max(ys) - min(ys)))
        k = 400 / min(max(size * 1.5, 120), 380)
        groups = {False: "", True: ""}
        for iso, r in rings:
            pts = clip([((a - x) * k + 200, (b - y) * k + 125) for a, b in r], 400, 250)
            slim = pts[:1]
            for q in pts:
                if abs(q[0] - slim[-1][0]) + abs(q[1] - slim[-1][1]) >= 1.2:
                    slim.append(q)
            pts = slim
            if len(pts) > 2:
                groups[iso == str(p["paisIso"])] += "M" + " ".join(f"{a:.1f} {b:.1f}" for a, b in pts) + "z"
        c = LEVER[p["alavanca"]]
        write(folder / f'{p["id"]}.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 250" width="800" height="500" preserveAspectRatio="xMidYMid slice"><path fill="#0e2b32" d="M0 0h400v250H0z"/>'
              f'<g stroke="#0e2b32" stroke-width="1.2" stroke-linejoin="round"><path fill="#1d4a52" d="{groups[False]}"/><path fill="#3c7a84" d="{groups[True]}"/></g>'
              f'<circle cx="200" cy="125" r="26" fill="{c}" opacity=".18"/><circle cx="200" cy="125" r="15" fill="{c}" opacity=".3"/><circle cx="200" cy="125" r="7.5" fill="{c}" stroke="#0e2b32" stroke-width="2.5"/></svg>\n')
    for f in folder.glob("*.svg"):
        if f.stem not in {p["id"] for p in projects}:
            f.unlink()


def mini_map():
    """Contorno simplificado dos países, para a página inicial."""
    paths = []
    for _, d in json.loads(read(ATLAS / "mapa.json"))["paises"]:
        for ring in re.findall(r"M([^M]+)", d):
            start, _, rest = ring.replace("z", "").partition("l")
            nums = lambda s: [float(n) for n in re.findall(r"-?\d*\.?\d+", s)]
            x, y = nums(start)[:2]
            pts, steps = [(round(x), round(y))], nums(rest)
            for dx, dy in zip(steps[::2], steps[1::2]):
                x, y = x + dx, y + dy
                if abs(x - pts[-1][0]) + abs(y - pts[-1][1]) >= 4:
                    pts.append((round(x), round(y)))
            if len(pts) < 4 or max(b for _, b in pts) < 25:
                continue
            out = f"M{pts[0][0]} {pts[0][1]}l"
            out += " ".join(f"{b[0] - a[0]} {b[1] - a[1]}" for a, b in zip(pts, pts[1:])).replace(" -", "-")
            paths.append(out + "z")
    write(ATLAS / "mapa-mini.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="210 25 1680 865"><path fill="#2d6670" stroke="#0e2b32" stroke-width="1.5" d="' + "".join(paths) + '"/></svg>\n')


def sitemap(projects, updated):
    p = ROOT / "sitemap.xml"
    s = re.sub(r"  <!-- projetos do Atlas -->.*?<!-- fim -->\n", "", read(p), flags=re.S)
    urls = "".join(f'  <url>\n    <loc>{SITE}atlas/{x["id"]}.html</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>\n' for x in projects)
    write(p, s.replace("</urlset>", "  <!-- projetos do Atlas -->\n" + urls + "  <!-- fim -->\n</urlset>"))


def version_assets():
    """Põe ?v=<conteúdo> nos estilos e scripts, para o navegador não usar cópia antiga."""
    ver = {f.name: hashlib.sha256(read(f).encode()).hexdigest()[:8] for g in ("*.css", "*.js") for f in ROOT.glob(g)}
    pat = re.compile(r'((?:href|src)="(?:\.\./)?)(' + "|".join(map(re.escape, ver)) + r')(?:\?v=\w+)?"')
    for f in [*ROOT.glob("*.html"), *ATLAS.glob("*.html")]:
        write(f, pat.sub(lambda m: f'{m[1]}{m[2]}?v={ver[m[2]]}"', read(f)))


def images(projects):
    from PIL import Image
    names = ["google-chrome", "chromium", "chrome", "msedge", r"C:\Program Files\Google\Chrome\Application\chrome.exe",
             r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"]
    exe = next((x for x in map(shutil.which, names) if x), None)
    if not exe:
        sys.exit("Chrome ou Edge não encontrado.")
    (ATLAS / "img").mkdir(exist_ok=True)
    record = ATLAS / "img" / "versoes.json"
    done = json.loads(read(record)) if record.exists() else {}
    current = {}

    def one(p):
        n = "" if p["tco2e"] is None else (f'<p class="n">{p["tco2e"]:,}'.replace(",", ".") + f'<small>{e(PT["projected" if projected(p) else "per_year"])}</small></p>')
        doc = f'''<!DOCTYPE html><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@500;700;800&display=block" rel="stylesheet">
<style>*{{margin:0;box-sizing:border-box}}body{{width:1200px;height:630px;overflow:hidden;background:#123840;color:#eef3f1;font-family:"Hanken Grotesk",sans-serif;display:grid;grid-template-columns:760px 440px}}
main{{padding:56px 48px 52px 60px;display:flex;flex-direction:column}}img{{height:42px;align-self:flex-start}}h1{{font-size:{50 if len(p["titulo"]) < 66 else 43}px;line-height:1.12;letter-spacing:-.02em;font-weight:800;margin:auto 0 18px;text-wrap:balance}}
.w{{font-size:25px;color:#b5c4c4;line-height:1.35}}.n{{font-size:46px;font-weight:700;margin-top:26px;letter-spacing:-.02em}}.n small{{display:block;font-size:22px;font-weight:500;letter-spacing:0;color:#c7edc2}}.m{{width:440px;height:630px;object-fit:cover}}</style>
<main><img src="{(ROOT / "assets/logo-full-light.png").as_uri()}"><h1>{e(p["titulo"])}</h1><p class="w">{e(p["empresa"])}<br>{e(p["local"])}, {e(p["pais"])}</p>{n}</main>
<img class="m" src="{(ATLAS / "mapas" / (p["id"] + ".svg")).as_uri()}">'''
        key = hashlib.sha256((doc.replace(ROOT.as_uri(), "") + read(ATLAS / "mapas" / f'{p["id"]}.svg')).encode()).hexdigest()[:12]
        current[p["id"]] = key
        if done.get(p["id"]) == key and (ATLAS / "img" / f'{p["id"]}.jpg').exists():
            return
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            src, png = Path(tmp, "p.html"), Path(tmp, "p.png")
            src.write_text(doc, encoding="utf-8")
            subprocess.run([exe, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={tmp}/u", "--window-size=1200,630",
                            "--virtual-time-budget=6000", f"--screenshot={png}", src.as_uri()], check=True, capture_output=True, timeout=90)
            with Image.open(png) as im:
                im.convert("RGB").crop((0, 0, 1200, 630)).save(ATLAS / "img" / f'{p["id"]}.jpg', quality=84, optimize=True)

    with ThreadPoolExecutor(4) as ex:
        list(ex.map(one, projects))
    write(record, json.dumps(dict(sorted(current.items())), indent=1) + "\n")


def check(projects, all_tr, conditions):
    """Problemas de estrutura (impedem gerar) e pendências (o site funciona, mas incompleto)."""
    broken, pending = [], []
    ids = [p.get("id", "") for p in projects]
    keys = set(conditions["condicoes"]) | {"nuclear"}
    for p in projects:
        i = p.get("id", "")
        if not re.fullmatch(r"[a-z0-9-]+", i) or i == "index" or ids.count(i) > 1:
            broken.append(f"id inválido ou repetido: {i!r}")
            continue
        lost = [f for f in FIELDS + ["setor", "alavanca", "status", "fonteUrl", "fonteData", "nota", "lat", "lon", "paisIso"] if p.get(f) in (None, "")]
        if lost or "tco2e" not in p:
            broken.append(f"{i}: faltam campos {lost or ['tco2e']}")
            continue
        if p["alavanca"] not in LEVER or p["status"] not in ("operando", "em_construcao", "anunciado") or "se_" + p["setor"] not in PT:
            broken.append(f"{i}: alavanca, status ou setor fora da lista")
        if not all(u.startswith("https://") for u in [p["fonteUrl"], *(x[1] for x in p.get("fontesExtra") or [])]):
            broken.append(f"{i}: fonte sem https")
        t = all_tr.get(i, {})
        if t.get("base") != stamp(p):
            pending.append(f"{i}: sem tradução atual (base {stamp(p)})")
        elif [f for f in FIELDS if f != "empresa" and not t.get(f)] or len(t.get("fontesExtra") or []) != len(p.get("fontesExtra") or []):
            pending.append(f"{i}: tradução incompleta")
        why = conditions["projetos"].get(i)
        if not why:
            pending.append(f"{i}: fora do mapa dos porquês (atlas/condicoes.json)")
        text = "|".join(p[f] for f in ("titulo", "transferibilidade", "capacidade", "investimento"))
        for k, quote in (why or {}).items():
            if k not in keys:
                broken.append(f"{i}: condição desconhecida {k!r}")
            if not quote or quote not in text:
                pending.append(f'{i}: trecho de {k} não está na ficha: "{quote}"')
    return broken, pending


def main():
    data = json.loads(read(ATLAS / "projetos.json"))
    projects = data["projetos"]
    all_tr = json.loads(read(ATLAS / "projetos.en.json"))
    broken, pending = check(projects, all_tr, json.loads(read(ATLAS / "condicoes.json")))
    for m in broken:
        print("ERRO", m)
    for m in pending:
        print("PENDENTE", m)
    if broken:
        sys.exit(2)
    if "--conferir" in sys.argv:
        print(f"{len(projects)} projetos conferidos.")
        sys.exit(1 if pending else 0)
    if "--bases" in sys.argv:
        return
    tr = {p["id"]: all_tr[p["id"]] for p in projects if all_tr.get(p["id"], {}).get("base") == stamp(p)}
    local_maps(projects)
    if "--imagens" in sys.argv:
        images(projects)
    parts, ids = shell(), {p["id"] for p in projects}
    for f in ATLAS.glob("*.html"):
        if f.stem not in ids and MARK in read(f):
            f.unlink()
    for p in projects:
        (ATLAS / f'{p["id"]}.html').write_text(page(p, tr.get(p["id"]), related(p, projects, tr), parts), encoding="utf-8", newline="\n")
    write(ATLAS / "paginas.json", json.dumps({"paginas": [p["id"] for p in projects]}, indent=1) + "\n")
    mini_map()
    sitemap(projects, data["atualizadoEm"])
    version_assets()
    print(f"{len(projects)} páginas, {len(tr)} com tradução.")


if __name__ == "__main__":
    main()
