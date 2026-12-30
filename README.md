# DeCarbonMine — Website Institucional

Website institucional da **DeCarbonMine**, plataforma de ativos industriais de descarbonização.
Site estático (HTML/CSS/JS), bilíngue (PT-BR / EN), publicado via **GitHub Pages** em [decarbonmine.com](https://decarbonmine.com).

## Estrutura

```
index.html            Home (hero em vídeo, problema, parceiros, vídeo de marca, flywheel, CTA)
solucao.html          Solução — plataforma, pilares e frentes de atuação
como-atuamos.html     Como Atuamos — 4 camadas + flywheel
atlas.html            Atlas: mapa interativo e lista de projetos (atlas.js, atlas-base.js, atlas-porques.js, atlas.css)
atlas/projetos.json   Dados do Atlas, atualizados pela rotina diária
atlas/projetos.en.json  Traduções dos projetos para o inglês
atlas/mapa.json       Contornos dos países (Natural Earth, domínio público)
atlas/condicoes.json  Condições em que cada projeto se apoia, com o trecho que as sustenta (mapa dos porquês)
atlas/<id>.html       Uma página por projeto (gerada, não editar à mão)
atlas/mapas/          Mapa do local de cada projeto, usado quando não há foto (gerado)
atlas/img/            Imagem de compartilhamento de cada projeto (gerada)
tools/gerar_atlas.py  Gera as páginas, o sitemap, o mapa da home e a versão dos arquivos
contato.html          Contato — formulário funcional
privacidade.html      Política de Privacidade (LGPD)
404.html              Página de erro

styles.css            Design system (paleta petrol, tipografia, motion, responsivo)
script.js             Interações (nav, reveals, menu, vídeo, formulário)
i18n.js               Motor de tradução PT/EN
analytics.js          Analytics + consentimento (privacy-first, desativado por padrão)

robots.txt · sitemap.xml · site.webmanifest
assets/               Logos, vídeos, poster, OG image, favicons, logos de parceiros
```

## Atualizar o Atlas

Depois de mudar `atlas/projetos.json`, `atlas/projetos.en.json` ou qualquer CSS/JS, rodar na raiz:

```bash
python tools/gerar_atlas.py             # páginas, sitemap, mapa da home e ?v= dos arquivos
python tools/gerar_atlas.py --imagens   # também as imagens de compartilhamento (Chrome ou Edge, e Pillow)
```

O script avisa quais projetos estão sem tradução atual e mostra o valor de `base` a usar em
`projetos.en.json`. Sem tradução atual, o projeto aparece em português na versão em inglês.

No GitHub isso é automático: `.github/workflows/atlas.yml` roda o script a cada mudança na `main` e
publica o resultado. A rotina diária grava só `projetos.json`, `projetos.en.json` e `condicoes.json`,
e confere os três com `python tools/gerar_atlas.py --conferir`.

Todo dia às 9h, `.github/workflows/confere-atlas.yml` confere se os dados estão completos e se todas as
páginas abrem. Se algo faltar, a execução falha e o GitHub avisa por e-mail.

## Configuração necessária

Dois pontos para o site ficar 100% operacional (1 linha cada):

1. **Formulário de contato** — em `script.js`, troque `FORM_ENDPOINT` pelo endpoint real
   (Formspree, Web3Forms ou API própria). Enquanto contém `REPLACE`, roda em modo demo.

2. **Analytics** — em `analytics.js`, defina `ANALYTICS.provider` (`"plausible"` ou `"ga4"`)
   e o ID. Nada é rastreado até isso ser configurado **e** o visitante aceitar o consentimento.

## Desenvolvimento local

Qualquer servidor estático serve. Exemplo:

```bash
python -m http.server 8123
# abra http://localhost:8123
```

## Deploy

Publicado automaticamente pelo GitHub Pages a partir da branch `main`.
O domínio customizado está em `CNAME` (`decarbonmine.com`); `.nojekyll` desativa o Jekyll.
