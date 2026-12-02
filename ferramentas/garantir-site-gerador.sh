#!/usr/bin/env bash
# GitHub Actions: garante que o site do Gerador de Escala 5x2 (gerador-escala-5x2.web.app) existe no projeto
# motoboy-ddefa antes de publicar (o login do Google vem do passo google-github-actions/auth do workflow).
# Se não der para criar, tira o gerador do firebase.json só nesta publicação — o RH continua publicando
# normalmente — e avisa no resumo do Actions.
set -u
SITE=gerador-escala-5x2
PROJ=motoboy-ddefa
FB="npx -y firebase-tools@13.35.1"
ok=0
if $FB hosting:sites:get "$SITE" --project "$PROJ" --non-interactive >/dev/null 2>&1; then ok=1
elif $FB hosting:sites:create "$SITE" --project "$PROJ" --non-interactive; then ok=1; echo "Site $SITE criado."
fi
if [ "$ok" != 1 ]; then
  echo "::warning::Não consegui criar o site $SITE. O RH publica normalmente; o gerador fica de fora desta publicação."
  echo "Site $SITE não existe e não consegui criar. Crie em Firebase → Hosting → Adicionar outro site, com o nome $SITE." >> "$GITHUB_STEP_SUMMARY"
  node -e "const fs=require('fs');const f=JSON.parse(fs.readFileSync('firebase.json'));f.hosting=f.hosting.filter(h=>h.site!=='$SITE');fs.writeFileSync('firebase.json',JSON.stringify(f,null,2));"
fi
exit 0
