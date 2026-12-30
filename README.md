# Folha de Pagamento — Rei do Gado

Sistema de folha de pagamento e RH para as três lojas do Rei do Gado (Bingen,
Correas e Coronel). SPA em JavaScript puro (sem build), hospedado no Firebase
Hosting, com dados no Firestore do projeto `motoboy-ddefa`.

## O que o sistema faz

- **Folha mensal por loja** (loja do registro/CNPJ): prêmio, adiantamento, assiduidade,
  consumo na loja, dias trabalhados (passagem = dias × R$ 11,80), faltas
  (uma ou mais datas) e atestados (datas ou "a partir de X dias"). Campos
  recorrentes (salário, prêmio, adiantamento, assiduidade) propagam
  automaticamente para os meses seguintes quando alterados no mês atual.
- **Vale**: coluna ao lado do Adiantamento. Cada vale é lançado com o **dia**
  e o **valor** (pode ter vários no mês); a folha mostra o total e quantos
  vales foram, e o e-mail para a contabilidade mostra o total com os dias
  (ex.: "R$ 150,00 (05/10 R$ 50,00; 12/10 R$ 100,00)"). Vale não passa para o
  mês seguinte.
- Colunas e linhas sem informação no mês podem ser ocultadas (e restauradas
  depois) sem apagar dado nenhum.
- Botão para copiar a tabela (formatada, pronta para colar num e-mail) —
  usado para enviar à contabilidade todo dia 01.
- O mês pode ser fechado (trava edição) ao enviar a tabela ou pelo botão
  **Fechar mês** — sempre com confirmação, para não fechar sem querer. Mês
  fechado mostra o botão **Reabrir mês para editar** direto na tela: reabre,
  corrige e fecha de novo, quantas vezes precisar (fica no Histórico).
- **Contracheques**: depois que a folha volta da contabilidade, os PDFs dos
  contracheques são importados e lidos automaticamente (OCR no navegador,
  com Tesseract.js — não sai nenhum dado do computador). O sistema confere
  as somas de cada contracheque, sinaliza o que precisa conferência manual,
  guarda o líquido a receber, o INSS e o FGTS de cada funcionário, e permite
  enviar o contracheque pelo WhatsApp com UM botão: a extensão do Chrome
  "RH Rei do Gado — WhatsApp" (pasta `extensao-whatsapp/`, também em
  `/extensao-whatsapp.zip` no site) abre a conversa do funcionário no WhatsApp
  Web, cola a imagem do contracheque, escreve a mensagem na legenda, clica em
  Enviar e devolve o "enviado" para o RH. Instalação (uma vez): chrome://extensions
  → Modo do desenvolvedor → Carregar sem compactação → pasta extensao-whatsapp.
  Teste automático com WhatsApp simulado: `tests/whatsapp-ext.test.js`.
- **Escala de domingo**: funcionários classificados como atendimento ou
  manipulação; o sistema sugere uma escala com rodízio (quem trabalhou menos
  domingos entra primeiro) respeitando afastamentos, e avisa quando falta
  gente para completar a quantidade configurada por loja.
- **Férias**: para cada funcionário ativo mostra o período aquisitivo em
  aberto, o vencimento, o prazo para iniciar as férias ("conceder até", igual
  ao relatório da contabilidade) e o saldo de dias. Alerta quem está com prazo
  estourado (férias em dobro) ou com menos de 60 dias para marcar — o número
  aparece no menu. Registra férias (início, dias, abono de 10 dias, férias
  divididas) com avisos da CLT (aviso com 30 dias, período mínimo de 5 dias,
  um período de 14) e o funcionário fica indisponível na escala de domingo
  durante as férias. O relatório "Previsão de Vencimento de Férias" da
  contabilidade (PDF ou foto) pode ser importado: o sistema lê as datas (OCR
  no navegador), mostra para conferir e atualiza o vencimento de cada um. Os
  dados de férias ficam dentro do cadastro do funcionário (`rh_employees`),
  então **não precisa mudar as regras do Firestore**.
- **Folha**: entrada, admissão, função e salário ficam só no cadastro
  (aba Funcionários); a folha mostra os lançamentos do mês e uma coluna de
  **Observação** no fim de cada linha. Nome e cabeçalho ficam fixos ao rolar.
  Funcionário novo cadastrado entra sozinho no mês aberto, na loja do registro.
- **Loja do registro × loja onde trabalha**: a folha segue a loja do registro
  (imposto); a escala de domingo usa a loja onde a pessoa trabalha de verdade
  ("Trabalha em", editável na aba Funcionários ou em Escala → Equipe por loja).
  Função administrativa/financeira fica fora da escala automaticamente.
- **Escala de domingo**: todos trabalham no domingo, cada um com **1 folga
  por mês**. "Sugerir folgas" distribui as folgas (colegas da mesma loja e
  função em domingos diferentes) e, quando a folga deixa a loja abaixo do
  mínimo configurado, chama alguém de outra loja (com sobra). O quadro, a
  imagem e o texto mostram, para cada loja e domingo, só quem **trabalha**
  (atendimento e manipulação) e quem **folga**. Ajuste
  manual por loja/domingo (Editar ou clique no nome); imagem pronta para o
  WhatsApp e impressão em uma folha.
- **Escala 5x2** (em uso desde nov/2026) — aba separada da escala de domingo. Dois modos:
  *Rei do Gado* (equipe real: primeiro confirma quem entra no mês, mostrando
  quem está afastado) e *Outro negócio* (cadastro livre de unidades, funções e
  pessoas). Regras: dia em que a loja não abre (segunda) conta como folga; a
  outra folga **muda de dia a cada semana (v1.24)** e, a cada 3 semanas, é o domingo; nunca
  folga nos dias marcados (sábado); onde a folga deixa uma loja abaixo do
  mínimo, alguém da mesma função (ou híbrido) de outra loja cobre naquele dia,
  e quem cobriu menos vezes vai primeiro. As folgas são planejadas olhando as
  lojas JUNTAS (já contando com essa troca de loja no dia), para sobrar o
  mínimo de falta na rede. **Carga horária**: em Ajustes, horário de
  funcionamento por dia (um só para todas as lojas do Rei do Gado; no Outro
  negócio, por unidade) e intervalo de almoço. **Abrir dia extra**: num dia em
  que a loja normalmente fecha (ex.: uma segunda), escolhe dia, lojas, horário
  e observação; trabalha só o mínimo (o da terça), o resto fica de folga, e quem
  trabalhou ganha folga de compensação na semana quando a rede continua
  coberta; cada pessoa
  soma as horas da loja onde trabalha no dia (ou de um horário próprio, clicando
  no nome). A grade mostra o horário no cabeçalho, marca dia com mais de 10h e a
  coluna h/sem (vermelho acima do limite da EC 141: 44h até 15/12/2026, 42h a
  partir de 16/12/2026, 40h a partir de 16/12/2027). A grade mostra F (folga), A (afastado), dias fechados, quantos
  estão na loja por função (vermelho = abaixo do mínimo) e folgas/domingos por
  pessoa, quem vem cobrir; clicar num dia alterna trabalha → folga → cobre
  outra loja. Dados em rh_sundays
  (5x2-cfg, 5x2-AAAA-MM, 5x2-outro), sem mudar regras.
- **Descontos parcelados na folha (v1.31)**: na coluna "Descontos Adicionais", o botão ＋ abre "Descontos parcelados" do funcionário — descrição (ex.: empréstimo no cartão da loja), valor total, em quantas vezes e a 1ª folha. Cada folha seguinte mostra sozinha a parcela (ex.: "+R$ 483,09 2/4") e soma no total da linha, da loja, no total geral e no e-mail da contabilidade (com "Empréstimo no cartão 2/4" na observação). A última parcela acerta os centavos. O valor digitado na célula continua sendo o desconto avulso do mês. Fica guardado no cadastro do funcionário; não dá para mudar parcelamento que já passou por folha fechada (só "Encerrar aqui" se quitar antes). Com parcela no mês, a coluna nunca fica escondida.
- **Escala 5x2 (v1.36)**: na Equipe, coluna **Na folga, quem cobre** (Automático · Ninguém — quem fica faz as duas funções · uma pessoa). Vale em cadeia (ex.: Vanderlei folga → Gustavo vai para Correas → Jeferson vai para a Coronel → Igor vai para o Bingen); dia em que quem fica faz as duas funções não aparece como abaixo do mínimo. **Versão A (oficial) / Versão B**: gerar uma segunda escala do mês para comparar sem apagar a oficial; "Usar a B como oficial" troca as duas (nada é apagado).
- **Escala 5x2 (v1.35)**: clique no dia da pessoa → **Horário deste dia** (entrada e saída só daquele dia; as horas do mês se ajustam sozinhas; "Voltar ao normal"). No quadro Horário de cada um, por mês: **Por pessoa** (entrada que fecha as horas de cada um) ou **Igual para todos da loja** (uma entrada por loja; o saldo de cada um aparece na coluna Mês). "Alterar equipe" não apaga mais os feriados do mês (v1.34.9).
- **Escala 5x2 (v1.37)**: terceira opção no quadro Horário de cada um — **Um dia no mês**: todo mundo fica no horário da loja e o que falta no mês sai num dia só (a terça escolhida para cada loja; quem folga nela faz no próximo dia que trabalhar; no máximo 2h por dia, o resto vai para o dia seguinte trabalhado; quem tem sobra não entra mais cedo). v1.37.2: acima de 1h, divide em duas terças (a escolhida e a seguinte). Em Ajustes, o horário das lojas tem "Vale a partir de" (mês): os meses antes continuam com o horário que já tinham.
- **Escala 5x2 (v1.38)**: Equipe ganhou a coluna **Nas férias, quem cobre** (vazio = igual à folga); férias e afastamentos já aparecem com a cobertura (em cadeia), sem gerar de novo e sem trocar o que foi feito à mão. Dia da semana que vira o mês (ex.: 03/01, que é da escala de dezembro) agora pode ser mudado direto de janeiro — grava na escala de dezembro (antes o clique não fazia nada). v1.38.1: Equipe → **Férias de verdade** (de/até): quando as férias no cadastro estão adiantadas para não vencer, a escala usa as datas reais. Ajustes avisa se o horário novo vai valer num mês que já está em andamento. v1.38.2: Equipe tem **Salvar sem refazer a escala**; quem sai de férias no meio do mês ganha folga nas semanas que trabalha; com a 5x2 do mês anterior confirmada, os domingos de folga seguem dela (a Escala de domingo antiga não manda mais).
- **Escala 5x2 (v1.39)**: a escala se confere sozinha. Marcou uma folga e a semana ficou com 3 (contando a segunda), o sistema tira a outra (o domingo, se a nova não for domingo) e avisa. Quadro **Conferência das folgas**: semana com folga a mais/a menos e domingo fora do ciclo de 3 semanas — puxando o mês anterior inteiro e a semana que vira o mês —, cada um com Aplicar. v1.40: a semana que vira o mês aparece **inteira** (segunda a domingo) nos dois meses, como espelho (em dezembro aparecem 01–03/01; em janeiro, 28–31/12, com o cabeçalho em azul); mexer em qualquer um grava na escala dona da semana. A janela de cobertura mostra em "Já vem cobrir" só quem cobre aquela função.
- **Escala 5x2 (v1.41)**: botão **📤 Imprimir / WhatsApp** — "Escala para a equipe": o mês numa folha só (A4 deitada), todas as lojas ou uma (com quem vem cobrir), F folga, sigla da loja quando vai cobrir outra, Fe feriado, Fé férias e o horário. Imprimir sai em 1 página; WhatsApp gera a imagem (no celular abre o compartilhar; no computador baixa a imagem e abre o WhatsApp). O Outro negócio continua com a impressão antiga.
- **Escala 5x2 (v1.42)**: Ajustes → **Dias com horário diferente** (logo abaixo do horário de funcionamento): dia, abre, fecha, lojas e obs., para qualquer mês. Se a loja normalmente abre nesse dia vira "Horário diferente"; se não abre (segunda), vira "Abre neste dia". Vale na escala, nas horas e na folha da equipe. O campo "Início da escala 5x2" saiu dos Ajustes (a data continua a mesma).
- **Escala 5x2 (v1.43)**: **gerar de novo por período** — escolha as semanas (segunda a domingo) que quer refazer; as outras ficam como estão, com os ajustes à mão. "Mês inteiro" pede confirmação.
- **Escala 5x2 (v1.50)**: cada loja tem sigla e cor fixas — **Bin** amarelo (Bingen), **Cor** verde (Correas), **Corn** azul (Coronel) — na escala, na folha impressa e na imagem do WhatsApp. A folha separa as lojas por faixa colorida e as semanas por linha; na linha da pessoa fica só o horário de sempre (Ter–Sex) e os dias com horário diferente ganham um ponto na célula e vão para a lista "Horário diferente" embaixo.
- **Escala 5x2 (v1.49)**: **＋ Criar versão B (a partir da A)** — a B nasce **igual à A**, com tudo o que já foi ajustado, e o sistema só sugere as semanas que você marcar. Ao refazer semanas (na B ou em "gerar de novo por período"), ele **aprende com o que já está feito**: as semanas mantidas ficam decididas, o domingo continua do último domingo de folga dado e as coberturas feitas à mão pesam na escolha de quem cobre.
- **Escala 5x2 (v1.48)**: na 👥 Equipe, cada **extra** tem o botão **📅 Dias que vem**: "todo sábado/domingo…" (vale também para os próximos meses) e dias avulsos do mês. Ao gerar a escala ou em "Salvar sem refazer", ele entra trabalhando só nesses dias; mudar os dias ajusta a escala sozinho. **Extra nunca entra na 5x2**: sem dias escolhidos ele fica de folga até você marcar.
- **Folha (v1.47)**: **📥 Importar consumo** lê a listagem de consumo do sistema da loja (.xls, .xlsx ou .csv, todo mês), soma por pessoa e lança sozinho o **Consumo loja** de cada funcionário e o **Consumo Nota Fácil** (Marcelo, Igor, Ary). Na 1ª vez você confirma para quem vai cada nome do arquivo (Igor, Gustavo…); a escolha fica guardada para os próximos meses. Também preenche o período do consumo e mostra o **total geral** (funcionários + Nota Fácil). Leitor de planilha: SheetJS em `public/vendor/sheetjs`.
- **Escala 5x2 (v1.46)**: **folga comprada** — botão "💰 Folga comprada" marca a semana inteira (todas ou algumas lojas) e o clique no dia de folga tem a opção "Folga comprada": a pessoa trabalha e recebe, aparece **FC** na escala e na folha da equipe, a loja conta com ela, e a folga da semana continua contada (nenhuma outra folga muda). Extra aparece com a etiqueta "extra" na grade e na folha.
- **Escala 5x2 (v1.45.1)**: a escala aberta **se atualiza sozinha** quando outro login (ou outro computador) altera o mês; a barra da versão mostra quem alterou e quando, e avisa se a versão B foi mexida depois da oficial (a equipe vê a A).
- **Escala 5x2 (v1.45)**: na 👥 Equipe, "Salvar sem refazer a escala" também **inclui um extra** (ou tira alguém) sem refazer o mês: quem entra vem de folga em todos os dias e você marca na grade os dias em que trabalha; o resto da escala fica igual. Extra não entra na conferência das folgas nem no domingo em verde.
- **Escala 5x2 (v1.44)**: Ajustes → **Regra do domingo**: "Trabalha 3 domingos e folga 1" (a cada 4 semanas, padrão — confirmado pelo Marcelo em 25/12) ou "Trabalha 2 e folga 1" (a cada 3 semanas, mínimo da Lei 10.101/2000). Gerador, grupos, conferência e observação do mês seguem a regra. Na grade, o **domingo em que a pessoa devia folgar** pelo ciclo (contando o mês anterior) e está trabalhando fica **em verde**. O quadro mostra quantos domingos o mês tem (com 5, dois grupos folgam 2 domingos e um trabalha 4).
- **Escala 5x2 (v1.34.7)**: domingos já decididos na Escala de domingo antiga depois do início da 5x2 continuam valendo (ex.: 27/12 — quem trabalha continua trabalhando e ganha a folga noutro dia). Ao gerar um mês, as coberturas do mês anterior (com os ajustes feitos à mão) são repetidas: a mesma pessoa volta a cobrir a mesma loja.
- **Escala 5x2 (v1.34.5)**: ao gerar, os grupos do domingo continuam da **Escala de domingo** antiga (mês atual e anterior): o último domingo de folga de cada pessoa define o grupo, e o domingo a cada 3 semanas segue dali (a 5x2 começou no meio de dezembro com as folgas de domingo já dadas).
- **Escala 5x2 (v1.34) — Horário único (regra de 10/12/2026)**: em Horas, botão **Horário único**: todos no horário da loja; dia de 8h24 + 1h de almoço; domingo 9h–14h = 4h45 (3h39 a pagar). Cada pessoa cumpre as 42h na média do mês com **uma entrada fixa no mês** de terça a sexta, conforme os domingos da escala dela (3 domingos + 1 folga = 9:05; 2 + 2 = 9:25 e 1 dia 9:05; 4 domingos = 8:45). Sábado sempre 9:00–19:30, sem turno dividido. No topo, **Horário de cada um**: por loja, uma linha por pessoa com o horário de terça a sexta, sábado, domingo, o dia diferente (se houver), os domingos e as horas do mês.
- **Escala 5x2 (v1.30)**: folga fixa só quando você escolhe o dia na 👥 Equipe (qualquer pessoa; vazio = "Gira") — o sistema não sugere mais dia fixo e o seletor "Folgas: Rotativa | Fixa" saiu. Depois de montar as folgas que giram, o sistema revisa cada semana e troca o dia da folga de quem gira se a rede ficar mais coberta.
- **Escala 5x2 (v1.29.1)**: no "Até 42h por semana" a semana do início, a do Natal e a do Ano-Novo (4 dias de trabalho) agora também são ajustadas até a meta proporcional (33h36) — antes ficavam no horário da loja (31h15, 33h15, 35h); o dia pode ir até 10h de trabalho (limite legal), e semana com afastamento também fecha a meta dos dias trabalhados. No quadro de horário, "9:30 às 19" quebra em duas linhas em vez de invadir a coluna vizinha.
- **Escala 5x2 Rei do Gado (v1.29) — começo em 16/12/2026**: Ajustes → **Início da escala 5x2** (antes da data a aba não planeja nada; a semana de 14/12 fica com a segunda fechada + 1 folga a partir do dia 16; o mês da compensatória conta só os dias a partir do início). Feriado / dia especial ganhou o tipo **Loja fechada** (ninguém trabalha, aparece **Fe**, não conta como folga e sai da conta de horas do mês); dá para marcar dias das semanas que aparecem na escala, como o 01/01 na de dezembro. **Semana que vira o mês** pertence ao mês em que começa: a de 28/12 a 03/01 é decidida por dezembro e janeiro só copia (ninguém fica com 1 ou 3 folgas); os grupos de domingo continuam os mesmos do mês vizinho, então o domingo a cada 3 semanas segue certo entre os meses. Janeiro mostra essa semana sempre ao vivo da escala de dezembro (se dezembro for refeito, janeiro acompanha) e, para mudar um dia dela, é na escala de dezembro. Quem entra em janeiro sem estar em dezembro ganha a folga normal; domingo com a loja fechada passa a folga para outro dia.
- **Escala 5x2 Rei do Gado (v1.28)**: domingos de folga com as funções espalhadas (nunca 3 que manipulam folgando juntos, a loja nunca folga inteira); quem faz as duas funções passa para a manipulação e vem um atendente cobrir; coluna **Prefere cobrir** na Equipe; a sugestão nunca tira o domingo de folga do ciclo de 3 semanas (Lei 10.101/2000, art. 6º); grade mostra **A**/**M** (atendimento/manipulação) de quem faz as duas funções e de quem vem cobrir (afastado virou **Af**); "Entradas por loja" com a data em cada dia e o "+N reforço".
- **Escala 5x2 Rei do Gado (v1.27)**: botões **Folgas: Rotativa | Fixa** (as duas sugestões, com quantos dias ficam
  azuis em cada uma; na Fixa todo mundo folga sempre no mesmo dia). Cada dia **abaixo do mínimo** traz a **sugestão** do
  que fazer — trocar a folga de alguém, alguém vir de outra loja (mostrando como a loja dele fica) ou chamar extra —
  com **Aplicar** e as outras opções; mostra quando a rede precisa de mais gente do que trabalha no dia (ex.: domingo
  7 × 6). O **Meu horário** passou a ser ponto de partida: a entrada se ajusta para a semana não passar de 42h.
- **Escala 5x2 Rei do Gado (v1.26) — refeita com as regras de 24/11** (`claude/ESCALA-5x2-REGRAS.md` no Projeto;
  motor em `public/js/escalaRei.js`): quem é **fixo da loja** (sem "Cobre outras lojas") folga sempre no mesmo dia
  (o sistema sugere, ajuste na coluna **Folga fixa** da Equipe); quem **cobre outras lojas** tem folga que gira para
  encaixar as coberturas; a **mesma pessoa** cobre a mesma loja sempre que der. Dia abaixo do mínimo dos Ajustes
  fica em **azul** ("avaliar extra ou ajuste"), não é falta de pessoal. Horas com duas sugestões: **Até 42h por
  semana** ou **Compensatória no mês** (horário da loja; o mês fecha 42h × dias ÷ 7, coluna **Mês**). Aviso azul
  quando a loja fica sem ninguém na abertura/fechamento. v1.25.1: Meu horário e Equipe voltaram a salvar.
- **Escala 5x2 (v1.25)**: a jornada semanal é **teto** — a semana nunca passa de 42h (40h a partir
  de 16/12/2027). A conta é feita em minutos inteiros (antes o arredondamento dava 42h05 e o quadro
  sugerido chegava a 42h15, mostrado como “ok”). Qualquer minuto acima aparece em vermelho e no
  aviso da loja. O **lanche de 15 min é dentro da jornada** (conta como trabalhado; só o almoço é
  descontado). Novo quadro **Entradas por loja**: em cada dia, quantas pessoas entram em cada horário.
  Desligamento respeita a data: a pessoa trabalha até o dia do desligamento e sai depois; admitido
  entra sozinho na lista da equipe; ao salvar um desligado com data, as linhas dele nos meses abertos
  seguintes saem da folha (ficam em “Linhas excluídas”).
- **Escala 5x2 (v1.24)**: a folga da semana gira (terça, quarta, quinta, sexta…) em vez de cair
  sempre no mesmo dia: semana a semana, cada pessoa folga no dia em que a rede continua coberta, com mais
  sobra na loja, sem repetir o dia da semana anterior. Domingo a cada 3 semanas, contínuo entre meses, como antes.
  A aba deixou de se chamar "simulação". Domingo curto (9h–14h): na semana em que trabalha o domingo, terça a
  sexta entram mais cedo (≈8h20) para fechar as 42h.
- **Visual (v1.23)**: cabeçalho em duas faixas (abas numa linha só, com a aba aberta
  sublinhada; no celular as abas e os meses deslizam e já mostram o atual), nome das lojas
  com marcador, coluna de nome com largura fixa para as três lojas ficarem alinhadas,
  Férias no celular com linhas compactas e campos de Configurações alinhados. Sem mudança
  de dados nem de regras.
- **Escala 5x2 (v1.22)**: loja longa tem também o turno **Intermediário** (no shopping
  11:11–20:50): dia com 3 pessoas = 1 abre + 1 meio + 1 fecha; 4 = 1 + 2 + 1; 6 = 2 + 2 + 2;
  com 2 pessoas fica só abertura e fechamento. Quem vai para o intermediário é em rodízio.
  O quadro mostra "Na escala do mês" (média de pessoas por dia da semana, com o reforço) e
  quantas pessoas cobrem o mínimo com 2 folgas por semana e domingo a cada 3 semanas
  (sobra = reforço nos dias mais cheios; a folga vai para o dia com mais sobra em relação
  ao mínimo). Botão **⇉ repetir** embaixo de cada dia (horário de funcionamento, mínimo
  e Meu horário) copia aquele dia para os outros.
- **Escala 5x2 (v1.21) — turnos**: quando a loja fica aberta mais do que uma pessoa
  aguenta (ex.: shopping 10h–22h), o sistema monta **Abertura** (abre a loja, 8h24 de
  trabalho) e **Fechamento** (fecha a loja, 8h24); se ainda sobrar buraco, um
  intermediário. Loja que cabe num turno (Rei do Gado, domingo de shopping 11h–21h)
  continua com todos no mesmo horário. O quadro mostra os turnos por dia e "Pessoas no
  dia" pelo mínimo cadastrado (ex.: sáb 4 = 2 abrem + 2 fecham). Na grade cada dia
  mostra **Abre/Fecha**; a pessoa fica no mesmo turno a semana toda e reveza na seguinte;
  turno sem ninguém fica vermelho. Clique no dia troca o turno à mão. **✏️ Meu horário**:
  o Marcelo escreve os turnos (até 3 por dia) e a escala e as horas da semana passam a
  usar esses. Feriado vem com o horário de domingo da loja.
- **Escala 5x2 (v1.20)**: a segunda (loja fechada) aparece como **F** na grade, então
  cada semana mostra as 2 folgas; a coluna Folgas conta as duas. Clicar no dia de uma
  pessoa abre um menu (trabalha / folga / cobrir loja X, mostrando quanto cada loja tem
  e o mínimo). "Quem cobre outra loja": **Automático** ou **✋ Eu escolho** — no modo
  manual o sistema só sugere as folgas, e clicar no número de uma loja (vermelho = falta)
  lista quem de outra loja está trabalhando no dia e com quantos a loja dele fica.
- **Escala 5x2 (v1.19)**: a grade fica limpa (só Col/F/Cos/✓, sem horários
  nas células). Acima das lojas, o quadro **Horário sugerido** mostra o turno
  de referência por dia da semana (Seg–Dom, "Folga" em verde, "Fechado"
  hachurado e total da semana): uma linha para a semana em que trabalha
  domingo e outra para a semana de folga no domingo. Fim de semana usa o
  horário da loja; ter–sex entra mais cedo (de 5 em 5 min) até 42h
  (média 8h24/dia). Almoço 1h + lanche 15 min.
- **Escala 5x2 (v1.17)**: a equipe é uma lista da própria aba (botão
  *👥 Equipe*): nome, loja, função, "cobre outras lojas", quem entra no mês e
  *＋ Incluir extra* (gente que não é funcionário). Na loja coberta aparece
  "Vem cobrir de outra loja" com o NOME de cada um e o horário de entrada nos
  dias em que vem. Turnos sugeridos: horário da loja do dia, com almoço 1h +
  lanche 15 min, e entrada mais cedo (de 15 em 15 min) até fechar a jornada
  semanal — 42h na transição, 40h a partir de 16/12/2027 (editável em
  Ajustes). *📅 Feriado / dia especial*: feriados nacionais do mês num clique,
  horário do dia (padrão 9h–14h) e mínimo de pessoas por loja; também abre
  loja num dia em que ela fecha. Horas de feriado ficam fora da conta da
  jornada (pagas à parte).
- **Híbrido nas escalas**: em Funcionários (ou Escala → Equipe por loja), a
  função nas escalas pode ser *Híbrido* — a pessoa faz atendimento ou
  manipulação e, em cada dia, entra onde estiver faltando gente (na própria
  loja ou cobrindo outra). Na 5x2 aparece como "Atend./Manip." com a/m no dia;
  no domingo, com contorno lilás. Jeferson foi marcado como híbrido
  (29/10/2026). No *Outro negócio* existe "Qualquer função (híbrido)".
- **Contracheques → Totais por loja**: depois de importar os contracheques,
  tabela por loja (do registro) com salários (itens "Salário" dos recibos),
  total de vencimentos, líquido a pagar, INSS e FGTS, e o total — SEM o
  motoboy, que aparece a parte logo abaixo.
- **Salário, totais e líquido na folha**: coluna Salário (só leitura, vem do
  cadastro), linha de total em cada loja e o bloco *Total geral* (por loja e
  somado: salários, assiduidade, prêmio, vale, adiantamento, passagem e
  líquido). Depois de Passagem/Dias, o campo *Líquido* de cada um (valor
  recebido no mês; se vazio, usa o do contracheque importado, em azul).
  Salário e líquido não vão no e-mail. Em **Funcionários**, ao lado do salário:
  o prêmio do último mês fechado e a soma salário + prêmio.
- **Motoboy** (Funcionários → marcar "Motoboy"; Márcio já marcado): na folha
  da loja dele aparecem as colunas *Periculosidade* (30% do salário base,
  percentual editável no cadastro) e *Aluguel moto* (campo só na linha dele,
  repete nos meses seguintes); as duas vão no e-mail da contabilidade.
- **Consumo Nota Fácil** (folha, depois da Coronel): Marcelo, Igor e Ary têm
  R$ 850,00 disponíveis por pessoa no mês; digita o consumo e o sistema mostra o
  devido no mês (consumo − 850) e os totais. Pessoas e valor editáveis no ✏️.
  Controle interno: não vai no e-mail da contabilidade.
- **Valores da folha** aparecem em reais (R$ 1.234,56), na tela e no e-mail.
- **Abas por usuário (v1.18)**: em Configurações → Usuários do sistema,
  marque para cada usuário as abas que ele vê (Folha, Contracheques, Escala de
  domingo, Escala 5x2, Férias, Funcionários, Configurações, Histórico). Quem só
  tem Escala/Escala 5x2/Férias fica com acesso restrito também no banco (não lê
  salário nem CPF); quem tem outra aba recebe acesso total ao banco e só a tela
  é limitada. Escala 5x2: depois de cada domingo, coluna **h** com as horas da
  semana de cada pessoa — verde = fechou a meta (42h), vermelho = quanto falta,
  laranja = quanto passa.
- **Usuários do sistema**: em Configurações → Usuários do sistema, um
  administrador inclui (ID + senha) ou remove o acesso de outras pessoas.
  Remover tira o acesso, mas o login continua no Firebase: para liberar o
  mesmo ID de novo, inclua com a mesma senha (o sistema reativa); com outra
  senha, use outro ID ou apague o login em Firebase → Authentication → Users.
  A tela de login diz exatamente o que falhou (senha, acesso não liberado ou
  regra do banco).
  Requer as regras atualizadas do `firestore.rules.rh` (bloco `rh_admins`).
  Cada usuário tem um **acesso**: *Acesso total* ou *Só Escala e Férias*. O
  segundo só vê as abas Escala de domingo e Férias e, pelas regras do banco,
  não consegue ler folha, salários, CPF, telefones nem contracheques — ele lê
  a coleção `rh_equipe` (cópia do cadastro sem dados sensíveis, mantida pelo
  sistema) e `rh_ferias` (controle de férias).
- **Funcionários**: cadastro com CPF e telefone (validados), loja, cargo,
  categoria (atendimento/manipulação) e situação.
- **Histórico**: toda alteração (quem, quando, o quê) fica registrada.
- **Acesso**: login com ID e senha (Firebase Auth); só quem tem um
  documento em `rh_admins` consegue entrar. Sessão expira após 30 min sem
  uso.

## Estrutura

```
public/            aplicativo (HTML/CSS/JS puro, sem build)
  js/calc.js        regras de negócio (cálculos, datas, afastamentos, férias) — testado
  js/payslip.js      leitura/parser dos contracheques (OCR) — testado
  js/data.js         acesso a dados (Firestore) e regras de propagação
  js/store.js        adaptadores Firestore/memória e autenticação
  js/pdfocr.js        pipeline de OCR no navegador (pdf.js + Tesseract.js)
  js/views/*          telas (folha, contracheques, escala, funcionários, config, histórico)
  vendor/              bibliotecas de terceiros baixadas localmente (ver abaixo)
scripts/seed_from_xlsx.py   converte a planilha original em JSON de carga inicial
tests/               testes automatizados (unitários e ponta-a-ponta)
firestore.rules.rh   bloco de regras para colar nas regras existentes do Firestore
firebase.json, .firebaserc   configuração do Firebase Hosting
.github/workflows/deploy.yml  publica automaticamente a cada push em `main`
```

## Rodando local / testes

```bash
npm ci
npm test                 # testes unitários (calc.js, payslip.js) — não precisam de internet
```

Para rodar a aplicação localmente sem Firebase (modo demonstração, dados em
memória, login `admin`/`admin`):

```bash
npx http-server public -p 8080
# abra http://localhost:8080/?demo
```

Testes ponta-a-ponta (abrem um Chromium de verdade e navegam pelo sistema):

```bash
SEED_JSON=dados-iniciais-REI-DO-GADO.json node --test tests/e2e.test.js
# para testar também a leitura dos PDFs reais e o botão do WhatsApp:
SEED_JSON=dados-iniciais-REI-DO-GADO.json PAYSLIP_DIR=pasta_com_os_pdfs node --test tests/e2e.test.js
# e para testar a leitura do relatório de férias (foto/PDF da contabilidade):
SEED_JSON=dados-iniciais-REI-DO-GADO.json FERIAS_IMG=relatorio-ferias.jpg node --test tests/e2e.test.js
```

## Publicação (GitHub → Firebase Hosting)

O deploy é automático: todo push na branch `main` roda os testes e publica no
Firebase Hosting (workflow em `.github/workflows/deploy.yml`).

### 1. Criar o site de Hosting (uma vez)

O projeto Firebase reaproveitado é o `motoboy-ddefa`, mas os dados de RH
ficam em coleções próprias (`rh_*`) e em um **site de Hosting separado**
(`rh-rei-do-gado`), para não misturar com o site existente do motoboy:

```bash
firebase login
firebase hosting:sites:create rh-rei-do-gado --project motoboy-ddefa
```

(o `firebase.json` já está configurado para publicar nesse site — não
precisa mexer em nada do Hosting que já existe no projeto).

### 2. Criar a credencial do GitHub Actions (uma vez)

```bash
firebase init hosting:github
```

Esse comando cria automaticamente o secret `FIREBASE_SERVICE_ACCOUNT` no
repositório do GitHub (ele pede para você logar no GitHub e escolher o
repositório). Se preferir configurar manualmente, gere uma conta de serviço
em *Configurações do projeto → Contas de serviço* no console do Firebase,
baixe a chave JSON e cole o conteúdo dela num secret do GitHub chamado
`FIREBASE_SERVICE_ACCOUNT` (em *Settings → Secrets and variables → Actions*
do repositório).

### 3. Publicar (teste primeiro, oficial uma vez por pacote)

```bash
git push origin teste   # melhorias do dia → versão de TESTE (prévia, dados fictícios)
git push origin main    # pacote fechado → versão oficial
```

- **Ramo `teste`**: cada envio publica uma prévia em `rh-rei-do-gado--teste-....web.app`
  (o link fica num comentário do commit). A prévia abre sempre em modo
  demonstração (login `admin` / `admin`) com dados **fictícios** na memória —
  não lê nem grava nada no Firestore.
- **Ramo `main`**: versão oficial em https://rh-rei-do-gado.web.app. Recebe as
  melhorias de uma vez só, quando o pacote do dia é fechado (junta `teste` no `main`).

O primeiro administrador (veja o próximo passo) precisa existir **antes** de
alguém conseguir logar no site publicado.

## Criando o primeiro administrador (acesso ao sistema)

> Depois do primeiro, os próximos usuários podem ser incluídos pelo próprio
> sistema (Configurações → Usuários do sistema), desde que as regras do
> Firestore estejam atualizadas com o bloco `rh_admins` do `firestore.rules.rh`.

O sistema usa Firebase Auth (e-mail/senha) por trás de um ID simples: o ID
que a pessoa digita vira o e-mail `<ID>@rh.reidogado.app` internamente.
Passos no [console do Firebase](https://console.firebase.google.com/project/motoboy-ddefa):

1. **Authentication → Users → Add user**
   - E-mail: `admin@rh.reidogado.app` (troque `admin` pelo ID que quiser)
   - Senha: defina uma senha forte
   - Copie o **User UID** gerado
2. **Firestore Database → Start collection** (se a coleção `rh_admins` ainda
   não existir) → ID da coleção: `rh_admins` → ID do documento: **cole o UID
   copiado** → adicione um campo qualquer, por exemplo `id` (string) =
   `admin` → Salvar.
3. Pronto: essa pessoa já consegue logar no site com ID `admin` e a senha
   definida.

Para criar mais administradores, repita os dois passos (novo usuário +
documento em `rh_admins/{uid}`). Para remover o acesso de alguém, apague o
documento em `rh_admins/{uid}` (ou desative o usuário em Authentication).

## Regras do Firestore — MUITO IMPORTANTE

⚠️ **Se as regras do Firestore do projeto `motoboy-ddefa` estiverem abertas
(modo de teste, `allow read, write: if true`), os dados de RH ficam
expostos na internet para qualquer pessoa, mesmo sem login.** O próprio
sistema detecta isso automaticamente e mostra um aviso vermelho na tela de
login quando acontece — mas o ideal é já publicar as regras corretas.

Como pedido, **não mexemos nas regras que já existem** para o restante do
projeto (ex.: dados do motoboy). Em vez disso, o arquivo
[`firestore.rules.rh`](./firestore.rules.rh) tem um bloco pronto para você
**colar dentro** do arquivo de regras atual do projeto, sem apagar nada:

1. Abra [Firestore → Regras](https://console.firebase.google.com/project/motoboy-ddefa/firestore/rules)
2. Copie o conteúdo de `firestore.rules.rh` e cole dentro do bloco
   `match /databases/{database}/documents { ... }` que já existe (junto com
   as regras atuais, não no lugar delas)
3. Clique em **Publicar**

Essas regras liberam leitura/escrita nas coleções `rh_*` **somente** para
usuários logados que tenham um documento em `rh_admins/{uid}` — exatamente
quem foi cadastrado no passo anterior.

Se o projeto ainda não tiver nenhuma regra customizada (Firestore criado
"em modo de teste"), considere fortemente usar um **projeto Firebase
separado** só para o RH, já que o modo de teste expira e volta a bloquear
tudo (inclusive o RH) depois de 30 dias, e qualquer regra aberta ali expõe
os dois sistemas.

## Dados iniciais

O arquivo `dados-iniciais-REI-DO-GADO.json` (entregue separadamente, **não
commitado no Git** — contém CPF, telefone e salários) tem os 17
funcionários (13 ativos), os lançamentos de fevereiro a setembro/2026 e os
afastamentos, extraídos da planilha `FOLHA DE PAGAMENTO REI DO GADO
2026.xlsx`. Para carregar: **Configurações → Importar dados iniciais**
dentro do sistema (só entra o que ainda não existir; nada é sobrescrito).

### Observações sobre os dados originais (conferir)

- **Bruno José Telles Matos**: o CPF na planilha não bate no dígito
  verificador — vale conferir com o documento antes de usar para envios
  oficiais.
- **Marcio Gonçalves** (motofretista): não tem CPF nem telefone na
  planilha — cadastre quando tiver a informação.
- **Jaiane Vitória**: está com licença (salário-maternidade) desde
  05/05/2026; o contracheque de agosto menciona término em 01/09/2026, mas
  a planilha de setembro ainda mostra afastamento — confirme a data de
  retorno antes de fechar a folha de setembro.
- **Gustavo Felix**: falta (16–17/07), atestado (21/07–03/08) e depois
  INSS (04/08 até 24/10, conforme o que estava lançado) — o líquido do mês
  fica zerado enquanto durar o INSS.
- **Leticia Rodrigues**: os atestados de julho/agosto foram carregados a
  partir da planilha; se houver atestado em setembro ele ainda não está no
  arquivo de dados iniciais — lance manualmente na aba Folha se for o caso.
- **Regra de assiduidade**: qualquer afastamento no mês (falta, atestado,
  licença) zera a assiduidade daquele mês — confirme se é assim que a
  empresa aplica antes do primeiro fechamento real.

## Bibliotecas de terceiros (vendorizadas)

Para funcionar sem build e sem depender de CDNs externos em produção, as
bibliotecas ficam salvas em `public/vendor/`:

- **Firebase (compat) 9.23.0** — `app`, `auth`, `firestore`
- **pdf.js 3.11.174** — leitura dos PDFs dos contracheques
- **Tesseract.js 5.1.1** (idioma português, `core` simd-lstm e lstm) — OCR
  no navegador

Nenhum arquivo do funcionário ou contracheque sai do navegador: a leitura
(OCR) acontece localmente na máquina de quem está usando o sistema.

## Painel de contas a pagar (`/contas-a-pagar`)

Página separada do RH (`public/contas-a-pagar.html`), com o mesmo login (ID e senha do RH, perfil total).
Os dados ficam em `rh_config/contas_pagar_rei` e não há nenhum dado real no arquivo.
Na versão de teste (prévia do ramo `teste`) e com `?demo` local, abre sem login, com dados fictícios na memória,
sem ler nem gravar no Firebase — igual ao RH.

- **Agenda:** uma semana por vez, com as vendas que pagam a semana (sex→qui), as despesas (sáb→sex),
  o resultado, o teto de compras (meta − fixos − outras) e o caixa dia a dia. Embaixo, a visão do mês.
- **Agenda de compras:** lançar a compra do dia com prazo de 7, 14, 21 ou 28 dias (um ou mais, para
  parcelar). Mostra o vencimento em dia útil e a sobra no teto da semana; a compra prevista entra no
  caixa e no teto até ser removida.
- **Vendas:** importação do Quadro de Venda Diária (PDF ou XLS), com filtro por loja e visões dia a dia,
  semana × fim de semana e mês a mês, além de leituras automáticas, dia da semana e ranking das lojas.
- **Mês:** mês fechado (01 ao último dia) em faixas 01–07, 08–14, 15–21, 22–28 e 29–fim, com
  vendas realizadas + projeção, pagamentos, resultado e a curva acumulada de vendas × pagamentos.
- **Pagamentos:** pelo dia em que são pagos, dia a dia, por semana (sáb→sex) e próximos 30 dias,
  com filtro fixos/compras/outras, naturezas e fornecedores.
- **DRE:** DRE gerencial em regime de caixa (vendas pelo dia vendido, títulos pelo dia pago) por loja ou total —
  receita bruta, impostos e taxa de cartão, CMV (compras), margem de contribuição, gastos fixos, outras despesas,
  resultado operacional, empréstimos e resultado; ponto de equilíbrio e o dia em que a loja se paga; markup realizado
  × markup mínimo para o lucro desejado. Matriz/gerais rateados pela venda da loja (pode desligar).
  CMV pela compra efetiva do sistema de Compras/Estoque (nota + transferência recebida − enviada, só leitura de
  `compras_gerencial_v3/operations`) ou pelas compras pagas (títulos); quadro "Operação das lojas" com perdas × meta,
  inventário, transferências e produção ao lado da margem e do resultado de cada loja.
- **Ano anterior (automático):** comparação com o mesmo período do ano anterior nas abas Vendas (visão
  "Ano × ano anterior", dia a dia pelo mesmo dia da semana de 52 semanas antes, acumulado do ano), Mês (curva e
  indicadores) e DRE (receita). A projeção dos dias futuros usa o mesmo dia da semana do ano anterior × tendência
  das últimas 4 semanas quando existe histórico; senão, a média do mês anterior.
- **Sem digitação:** dias de venda que faltam são completados pelo extrato do Estoque (marcados como "extrato" e
  trocados pelo Quadro de Venda Diária se ele for importado); a folha da DRE vem dos contracheques do RH
  (`rh_payslips` + loja do funcionário, vencimentos + FGTS); conta que chega com R\$ 0,01 usa o último valor real
  visto para a mesma natureza e fornecedor. Importação de vendas aceita vários arquivos de uma vez.
- **Títulos e Ajustes:** importação do .xls de contas a pagar, grupos (fixo, compra, outra),
  valores estimados e metas.

## Gerador de Escala 5x2 (`gerador-escala/`, site https://gerador-escala-5x2.web.app)
Site **separado da folha** para gerentes de qualquer negócio (restaurante, hamburgueria…) montarem a escala 5x2.
Mesmo projeto Firebase, mas login, telas e coleções próprios (`esc_usuarios`, `esc_unidades`, `esc_escalas`).
- **Acesso:** administrador = ID `admin`, senha `admin` (a conta é criada no primeiro login). Em *Usuários* ele cria
  o login de cada gerente (senha padrão `admin`) e marca as unidades que ele vê. Gerente vê e altera só as unidades
  dele e pode criar unidade nova. A senha digitada ganha um complemento fixo antes de ir ao Firebase (que exige 6+).
- **Jornada única:** 8h24 por dia (42h por semana) em todas as escalas. **Compensação** (Configurar): *na semana*
  (cada semana fecha 42h) ou *no mês* (vale o total do mês). Horário por dia da pessoa (botão **Dias** na Equipe)
  para compensar: dia mais longo / mais curto, máximo 10h.
- **Unidade (Configurar):** horário de funcionamento por dia (dia fechado conta como folga), datas fechadas, almoço,
  funções e **pares/grupos**.
- **Dias sem folga (Configurar, v1.3):** dias da semana em que ninguém folga — **sábado marcado por padrão** (vale também
  para unidade antiga sem a configuração). A escala gerada não põe folga neles, a folga fixa nesses dias fica bloqueada na
  Equipe e a conferência acusa (em vermelho) folga marcada à mão num dia sem folga.
- **Equipe:** nome, função, par/grupo, Folga 1 e Folga 2 (dia fixo ou "Gira"), entrada e saída. O horário é
  **sugerido pelo funcionamento** (em cada função: abertura, fechamento, intermediário; 8h24 + almoço; dia curto =
  horário da loja) e muda sozinho quando o funcionamento muda, menos de quem foi ajustado à mão. "Sugerir horários"
  refaz todos. Mudar a entrada recalcula a saída (8h24 + almoço).
- **Escala:** gera o mês (2 folgas por semana; par/grupo nunca folga junto; cada função com alguém em todo dia
  aberto; quem gira muda de dia; a semana que começou no mês anterior é copiada da escala anterior). Clique no dia
  troca trabalho/folga; confere regras e horas (semana e mês). Copiar para WhatsApp e imprimir.
- **Domingo com compensação (07/12):** na compensação *no mês* (padrão das unidades novas), o que falta no dia curto
  (ex.: domingo 11h–17h) entra nos outros dias pela média de quantas vezes a pessoa trabalha nele (folga fixa entra na
  conta), até 10h/dia; o gerador distribui os dias curtos para o mês de cada um fechar perto da jornada; até 2h de
  diferença no mês fica verde (banco de horas). Avisos de horas agrupados por pessoa; a tabela de horas mostra a diferença.
- **Guardar:** tudo grava sozinho no Firebase. *Baixar cópia* (tela Unidades) salva no computador um arquivo com
  unidades, equipes e escalas (admin: também os usuários); *Restaurar cópia* (admin) volta os dados do arquivo.
  Na escala: *Baixar planilha* (CSV que abre no Excel) e *Imprimir / PDF* (com título, escala e horas).
- **Motor:** `gerador-escala/public/js/motor.js` (testes em `tests/gerador-motor.test.js`); telas em
  `tests/gerador-telas.test.js` (390/1440 px, dados fictícios).
- **Regras do Firestore:** `firestore.rules` é o arquivo inteiro publicado (RH + gerador); o workflow
  *Publicar regras do Firestore* publica quando ele muda no `main`. `firestore.rules.escala` = só o bloco do gerador.
- **Publicação:** junto com o RH (GitHub Actions). O passo `ferramentas/garantir-site-gerador.sh` cria o site se
  ainda não existir. Na prévia do ramo `teste` abre em demonstração (admin/admin ou gerente/gerente).

## v1.32 — revisão de design (07/12/2026)
- Celular: Funcionários, Férias, Contracheques e Histórico viram **cartões** (tabelas `cards-m`; o `ui.js` põe o nome da
  coluna em cada célula); botões com 40 px de altura no celular.
- Funcionários: "sem CPF"/"sem telefone" juntados no topo; na linha só um traço.
- Férias: botão vermelho "Registrar férias" só para prazo estourado/urgente. Contracheques: WhatsApp cinza quando não dá.
- Escala de domingo: sem escala no mês não mostra domingos vazios em vermelho; a partir de dez/2026 aponta a Escala 5×2.
- Histórico em português ("Ajustou configurações", "Importação inicial").

## v1.33 — padrão visual único (07/12/2026)
- Auditoria do design: 238 cores escritas direto viraram variáveis por significado (90 cores → 33 variáveis);
  letras em escala de 6 tamanhos (nada menor que 11 px); 4 arredondamentos; uma etiqueta (`.badge` + ok/aviso/erro/info).
- "Pode tirar" (Férias) passou a azul (informação), separado do laranja de urgente.
- Botões das janelas mostram "carregando" quando demoram e não aceitam clique duplo; `comCarregando()` e `marcarErro()`
  no `ui.js` para os próximos botões/campos. Larguras soltas dos campos viraram classes (`.w-80`, `.w-120`, `.w-150`).
- Documentação no topo do `public/css/app.css`.
