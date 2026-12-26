# Instruções para o Claude — RH Rei do Gado

## Modo de trabalho: AUTÔNOMO
ANTES DE TUDO: leia o documento do Projeto `claude/PEDIDOS.md` (lista de pedidos e status) e continue o que
estiver pendente. Registre ali todo pedido novo e marque "publicado" (com o commit) ao terminar — conversas
novas não enxergam as anteriores, só os documentos do Projeto.

Quando o Marcelo pedir melhoria/alteração/correção, faça tudo sem pedir confirmação.
A fonte da verdade é o GitHub. Não existe mais cópia do código no Mac (a antiga saiu de Downloads em 28/11/2026).

### Regra de publicação (30/11/2026): melhorias vão para o TESTE; a oficial sobe uma vez só
O Marcelo não quer publicar cada melhoria na hora (gasta leituras/gravações e publicações).
- **Ramo `teste`** = versão de teste. Todas as melhorias do dia vão para ele. Cada envio publica uma
  **prévia** (canal de prévia `teste` do Firebase Hosting, endereço `rh-rei-do-gado--teste-....web.app`,
  vale 30 dias) que abre SEMPRE em modo demonstração com dados fictícios na memória (login admin / admin) —
  não lê nem grava nada no Firestore. O link fica num comentário no commit (`gh api repos/.../commits/<sha>/comments`).
- **Ramo `main`** = versão oficial (https://rh-rei-do-gado.web.app). Só recebe o pacote fechado, num envio só.
- **Fechar o pacote**: quando o Marcelo disser que terminou ("pode subir", "fecha o pacote", "terminamos por hoje")
  e o `teste` estiver com os testes verdes, junte `teste` no `main` e envie UMA vez, sem pedir confirmação.
- Exceção: erro que trava o uso da versão oficial pode ir direto para o `main` (depois junte o `main` no `teste`).

1. Tudo na NUVEM (desde 28/11/2026 nada depende do Mac): anexe o repositório à sessão com
   `add_repo` (owner `marcelomreidogado-cmd`, repo `rh-rei-do-gado`, access `push`), depois
   `git clone --depth 1 https://github.com/marcelomreidogado-cmd/rh-rei-do-gado /home/claude/rh-rei-do-gado`
   e `git config user.name Claude && git config user.email noreply@anthropic.com`.
   Depois pegue o ramo de teste: `git fetch --depth=50 origin teste main && git checkout -B teste origin/teste`
   (se ainda não existir, `git checkout -b teste`).
   Se o `add_repo` for recusado, diga ao Marcelo que falta a autorização e peça um "pode enviar" — não use token.
2. Leia o código relevante em `public/` (JS puro, sem build) e faça a alteração.
3. `npm ci && npm test` (testes de regra + medição de todas as abas com dados FICTÍCIOS; Chromium em
   /opt/pw-browsers). Se algo quebrar, corrija antes.
   E2E com dados reais é opcional e só se o Mac estiver ligado: stage
   `/Users/marcelomaiasilva/Downloads/dados-iniciais-REI-DO-GADO.json` e rode
   `SEED_JSON=<caminho> node --test tests/e2e.test.js` (`FERIAS_IMG=<foto>` testa o relatório de férias).
4. Atualize o README.md se a funcionalidade mudou. `git commit` (mensagem em pt-BR). A versão (`APP_VERSION`)
   é comparada com o `main`: basta subir uma vez por pacote (`node ferramentas/versao.mjs`).
5. ENVIO direto da nuvem para o TESTE: `git -c push.negotiate=true push origin teste`.
   Ao fechar o pacote: `git fetch --depth=50 origin main && git checkout -B main origin/main && git merge --no-ff teste -m "Pacote de melhorias <data>" && git -c push.negotiate=true push origin main`.
   O caminho antigo pelo Mac (patch + token no device_bash) NÃO funciona mais: o ambiente do Mac
   só deixa baixar do GitHub, não enviar (bloqueado em 28/11/2026). Nunca grave token no repositório.
6. O GitHub Actions testa e publica sozinho: `teste` → prévia; `main` → https://rh-rei-do-gado.web.app
   (1–3 min). Responda em 1–2 frases o que mudou e mande o link da prévia.

Só pergunte antes se a mudança APAGAR dados no Firestore ou mexer em
`firestore.rules.rh` / login / permissões. Em qualquer outro caso, decida e siga.

## Automações (28/11/2026)
- `tests/conferir-abas.test.js` (entra no `npm test`): abre todas as abas no modo demonstração com seed fictício gerado no teste, em 390 e 1440 px; falha se alguma aba der erro ou passar da largura da tela (diz o elemento). Fotos em `tests/fotos/` (fora do git). Medição de 28/11: 16 telas, 0 problemas.
- Gancho do Claude Code depois de editar (`.claude/hooks/apos-editar.py`): `node --check` em todo `public/js/*.js` editado + testes rápidos de regra (calc, payslip, escala5x2, escalaRei, ferias — ~1 s). Se quebrar, corrija antes de seguir.
- Gancho antes de agir (`.claude/hooks/proteger.py`): bloqueia editar dados reais/credenciais (dados-iniciais*.json, backup-rh-*, token, chave do Firebase); pede confirmação antes de mexer em `firestore.rules.rh`; antes de `git commit`/`push`/`format-patch`, bloqueia se sair dado real, token do GitHub ou chave privada.
- Regras de negócio aprovadas no repositório: `.claude/skills/regras-rei-do-gado` (o Claude lê sozinho antes de mexer em escala, folha ou telas).
- Testador (24/12/2026): agente `testador-rh` (`.claude/agents/testador-rh.md`) usa as telas no demo como o Marcelo, inclusive com outro login, e confere TODOS os erros já pegos por ele em `tests/RECLAMACOES.md`. Rodar junto com o revisor antes de pedir para subir; todo erro novo que ele achar entra em RECLAMACOES.md.
- Revisor independente: agente `revisor-rh` (`.claude/agents/revisor-rh.md`) — rodar antes de publicar mudanças de escala/folha; só lê e aponta problemas.
- `/publicar-rh` (`.claude/skills/publicar-rh`): roteiro de conferência e publicação.
- Versão (29/11/2026): `node ferramentas/versao.mjs` sobe a `APP_VERSION`; `tests/versao.test.js` (no `npm test`, no GitHub Actions comparando com o envio anterior e no gancho `Stop`) reprova se `public/` mudou sem trocar a versão.
- Gravação (29/11/2026): `tests/gravacao.test.js` reprova coleção fora de `rh_*` (o Firebase é dividido com o Caixa e o Compras) e acesso ao Firestore fora do `store.js`.
- Dados reais (29/11/2026): `.gitignore` e o `proteger.py` também recusam PDF, Excel e CSV no commit/envio (contracheques, planilhas, exportações), exceto `public/vendor/` e `tests/fixtures/`.
- GitHub Actions: job "conferir-abas" mede as abas no Chrome do GitHub e guarda as fotos (não segura a publicação). Ações em versões de Node 24 (checkout/setup-node v5, upload-artifact v6).

## Gerador de Escala 5x2 (`gerador-escala/`) — NÃO mexer por aqui
Decisão do Marcelo em 07/12/2026: "nas próximas o gerador a gente não mexe mais por aqui". Mudanças no
Gerador de Escala (site gerador-escala-5x2.web.app) são feitas em outra conversa. Nesta (RH/folha), não editar
`gerador-escala/`, `tests/gerador-*.test.js` nem `firestore.rules.escala`; se ele pedir algo do gerador aqui,
lembrar dessa decisão antes de mexer.

## Regras técnicas
- Textos da interface sempre em português do Brasil.
- Nunca commitar dados reais (dados-iniciais*.json, backups, PDFs de contracheque)
  nem chaves/tokens.
- Firebase: projeto `motoboy-ddefa`, site `rh-rei-do-gado`, coleções `rh_*`.

## Padrão visual (obrigatório em toda mudança)
Polimento visual feito em 15/11/2026. Para não regredir (o Compras piorou em 16–17/11 por isso):
- **Não colocar estilo solto (`style="..."`) em linhas de tabela, listas ou cartões.** Criar ou reutilizar classes no bloco de CSS do projeto (indicado abaixo). Estilo inline só para valores dinâmicos (cor de loja, largura de barra).
- **Tabelas compactas:** cada linha de produto/cliente/lançamento cabe em ~2 linhas de texto. Controles extras (marcações, botões) ficam pequenos e na mesma linha; detalhes vão para um modal ou para a dica (`title`).
- **Nada passa da largura da tela**, exceto tabelas largas dentro de um contêiner que desliza (com a coluna de nome fixa à esquerda no celular).
- **Celular primeiro:** conferir em 390 px e em 1440 px. No celular: navegação numa faixa/barra única, filtros e chips em faixa que desliza, indicadores em 2 colunas, textos sem cortar no meio da palavra.
- **Números** com algarismos alinhados (`font-variant-numeric: tabular-nums`), sem fonte monoespaçada; valores com sinal não quebram linha.
- Reaproveitar as cores, raios, botões e chips que o sistema já usa — não criar um estilo novo para cada tela.

### Conferência antes de publicar
1. Abrir o sistema com **dados fictícios** e **sem acesso ao banco real** (veja "Como testar o visual" abaixo).
2. Fotografar as telas alteradas em 390 px e 1440 px (Playwright já instalado no ambiente; Chromium em `/opt/pw-browsers`).
3. Medir que `document.documentElement.scrollWidth` não passa da largura da janela em todas as abas.
4. Mostrar ao Marcelo as fotos de **antes e depois** na resposta e dizer o que não foi testado.

### Onde fica o visual / como testar o visual
- CSS em `public/css/app.css`. No TOPO está o **padrão visual** (auditoria 07/12/2026): variáveis de cor por significado (`--ok`, `--aviso`, `--red`/`--erro-*`, `--blue`/`--info-*`, `-bg` forte, `-claro` p/ fundo de linha, `-line` p/ borda), letras `--fs-*` (nada < 11px), arredondamentos `--r-*` e a lista de componentes. **Nunca escrever cor em hexadecimal nem tamanho solto** — use as variáveis (só `#fff` é livre). Etiqueta = `.badge` (+ `.ok .warn .erro .info`); botão demorado = `.loading` (`comCarregando()` no ui.js; modais já fazem sozinhos); campo com erro = `marcarErro()` no ui.js. Cabeçalho com abas numa faixa única; tabelas `.grid` com coluna `c-nome` de largura fixa.
- Teste: modo demonstração (`/?demo`, login admin/admin) servido por `tests/e2e/server.js` com um seed **fictício** (mesmo formato de `scripts/seed_from_xlsx.py`); navegar pelos hashes `#folha/AAAA-MM`, `#ferias` etc. Rodar também `npm test`.
