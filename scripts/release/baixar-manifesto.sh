#!/usr/bin/env bash
# Uso: baixar-manifesto.sh <tag> <diretorio> <rascunho|publicada>
# Rascunho: somente o artefato da preparação. Publicada: Pages, depois artefato, depois asset.
set -euo pipefail

tag="$1"
destino="$2"
origem="$3"
versao="${tag#v}"

baixar_do_pages() {
  curl --fail --location --retry 4 "https://issjunior.github.io/laWdo/historico/$tag/manifesto.json" --output "$destino/manifesto.json" \
    && curl --fail --location --retry 4 "https://issjunior.github.io/laWdo/historico/$tag/manifesto.json.sig" --output "$destino/manifesto.json.sig"
}

obter_id_artefato() {
  gh api "repos/$GITHUB_REPOSITORY/actions/artifacts?name=manifesto-assinado-$versao" --jq '.artifacts | map(select(.expired == false)) | sort_by(.created_at) | last.id'
}

extrair_artefato() {
  local arquivo_zip="manifesto-assinado-$versao.zip"
  gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$1/zip" > "$arquivo_zip"
  unzip -q "$arquivo_zip" -d "$destino"
}

if [ "$origem" = rascunho ]; then
  artefato_id="$(obter_id_artefato)"
  test -n "$artefato_id"
  extrair_artefato "$artefato_id"
  exit 0
fi

if baixar_do_pages; then exit 0; fi
rm -f "$destino/manifesto.json" "$destino/manifesto.json.sig"
artefato_id="$(obter_id_artefato)"
if [ -n "$artefato_id" ]; then
  extrair_artefato "$artefato_id"
else
  gh release download "$tag" --repo "$GITHUB_REPOSITORY" --dir "$destino" --pattern 'manifesto.json' --pattern 'manifesto.json.sig'
fi
