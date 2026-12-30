#!/usr/bin/env bash
# Confere se o Atlas está completo e no ar. Roda todo dia no GitHub (.github/workflows/confere-atlas.yml).
# Termina com erro se faltar tradução, se um trecho de condição não estiver mais na ficha,
# se os dados tiverem erro ou se alguma página não abrir. Projeto sem condição que sirva gera só um aviso.
cd "$(dirname "$0")/.." || exit 1
PY="${PYTHON:-python3}"; SITE="${SITE:-https://decarbonmine.com}"; falhou=0
erro() { echo "::error::$1"; falhou=1; }

saida=$("$PY" tools/gerar_atlas.py --conferir | tr -d '\r')
echo "$saida"
while IFS= read -r linha; do
  case "$linha" in
    PENDENTE*"fora do mapa dos porquês"*) echo "::warning::$linha" ;;
    PENDENTE*|ERRO*) erro "$linha" ;;
  esac
done <<< "$saida"
case "$saida" in *"projetos conferidos."*) ;; *) erro "A conferência dos dados não chegou ao fim" ;; esac

for arquivo in projetos.json projetos.en.json condicoes.json; do
  curl -fsS --retry 3 --max-time 30 "$SITE/atlas/$arquivo?t=$(date +%s)" | tr -d '\r' | cmp -s - <(tr -d '\r' < "atlas/$arquivo") ||
    erro "atlas/$arquivo no ar é diferente do repositório"
done

ids=$("$PY" -c "import json; print('\n'.join(p['id'] for p in json.load(open('atlas/projetos.json', encoding='utf-8'))['projetos']))" | tr -d '\r')
[ -n "$ids" ] || erro "Nenhum projeto encontrado"
for url in atlas.html $(printf 'atlas/%s.html ' $ids); do
  curl -fsS -o /dev/null --retry 3 --max-time 30 "$SITE/$url" || erro "$SITE/$url não abre"
done

[ "$falhou" = 0 ] && echo "Atlas completo e no ar: $(echo "$ids" | wc -l | tr -d ' ') projetos."
exit "$falhou"
