---
name: publicar-rh
description: Conferência completa antes de publicar o RH Rei do Gado — testes, medição de todas as abas em 390/1440 px com dados fictícios, fotos, README, commit e envio.
disable-model-invocation: true
---

# Publicar o RH Rei do Gado

Na raiz do repositório, nesta ordem. Pare e corrija se algum passo falhar.

1. `npm ci && npm test` — inclui `tests/conferir-abas.test.js`: abre todas as abas no modo demonstração com seed **fictício** (gerado no próprio teste), em 390 e 1440 px, e falha se alguma aba der erro de JavaScript ou passar da largura da tela (diz qual elemento). Fotos em `tests/fotos/` (fora do git) — mostre ao Marcelo o antes e depois das telas mexidas.
2. Opcional, só com o Mac ligado — dados reais em teste local (nunca no repositório): `SEED_JSON=<arquivo> node --test tests/e2e.test.js`.
3. Mudança em escala, folha ou férias: rode o agente `revisor-rh` e corrija o que ele apontar.
4. Versão: `node ferramentas/versao.mjs` (ou `node ferramentas/versao.mjs 1.29.0` para função nova) — nunca editar `APP_VERSION` à mão; o `tests/versao.test.js` reprova se `public/` mudou e a versão não. README.md se a funcionalidade mudou.
5. Commit em português e envio para o ramo de TESTE (`git -c push.negotiate=true push origin teste`). O GitHub Actions publica a prévia (dados fictícios, login admin/admin) e deixa o link no commit.
6. Só quando o Marcelo fechar o pacote do dia: juntar `teste` no `main` e enviar uma vez (comando no CLAUDE.md). Aí o GitHub Actions publica em https://rh-rei-do-gado.web.app. O job "Conferir abas" mede tudo de novo no Chrome do GitHub e guarda as fotos.

Nunca usar dados reais nos testes de tela nem commitar `tests/fotos/`.
