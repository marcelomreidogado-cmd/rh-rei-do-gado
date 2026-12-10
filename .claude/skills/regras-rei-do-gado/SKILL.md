---
name: regras-rei-do-gado
description: Regras de negócio aprovadas pelo Marcelo para o RH Rei do Gado — escala 5x2 (folgas, domingo a cada 3 semanas, cobertura entre lojas, 42h teto, lanche dentro da jornada, azul = abaixo do mínimo), folha e padrão de tela. Use antes de mexer em escala5x2.js, escalaRei.js, calc.js, folha.js ou em qualquer tela.
user-invocable: false
---

# Regras do RH Rei do Gado (aprovadas pelo Marcelo)

Fonte completa: documentos do Projeto "Folha Rei Do Gado" — `claude/ESCALA-5x2-REGRAS.md` (24/11/2026) e
`claude/PEDIDOS.md` (histórico e decisões). Na dúvida sobre o que ele quis dizer, CONFIRMAR antes de mudar regra.

## Escala 5x2 — Rei do Gado (motor em `public/js/escalaRei.js`)

### ⚠️ REGRA VIGENTE DE HORAS — 10/12/2026 (vale sobre tudo abaixo que contradiga; modo "Horário único")
- Todos trabalham 5 dias e folgam 2 por semana (segunda fechada + 1; domingo de folga a cada 3 semanas; sábado ninguém folga).
- Dia normal = **8h24 de trabalho + 1h de almoço** (almoço FORA das 8h24). Domingo 9:00–14:00 = **4h45** (lanche de 15 min) → cada domingo trabalhado deixa **3h39** a pagar.
- Horário **fixo e igual para todos**, sem minuto quebrado por pessoa. Saída sempre no fechamento. Sábado 9:00–19:30 e domingo 9:00–14:00 para todos. **NUNCA 2 turnos no sábado.** Nunca sugerir fechar/sair antes.
- O que falta é pago **entrando mais cedo de terça a sexta**, mesmo antes da loja abrir (9:30): a equipe faz outras tarefas; a loja só abre com atendimento + manipulação juntos.
- Cada pessoa **CUMPRE 42h na média do mês** (não pode ficar abaixo). **Entrada FIXA no mês por pessoa** (igual nas semanas com e sem domingo), em passos de 5 min: arredonda para cima se passar no máx. 15 min no mês (3 domingos + 1 folga = **9:05**, +10 min); senão arredonda para baixo e **1 dia** (2 se faltar mais de 30 min) entra mais cedo (2 domingos + 2 folgas = **9:25 e 1 dia 9:05**). Função `E.entradaDoMes`.
- Antes de mudar qualquer regra de horas: CONFIRMAR com o Marcelo. Ele pediu: pensar antes, sem ficar em loop.
- Lojas: Correas, Bingen, Coronel. Mesmo horário: Ter–Sex 9:30–19:00 · Sáb 9:00–19:30 · Dom 9:00–14:00 · **segunda fechada**.
- Mínimo (editável em Ajustes): Correas 1 atend. + 1 manip. · Bingen 1 + 1 · Coronel 2 atend. + 1 manip., com 2 manipuladores na QUINTA e no SÁBADO (confirmado em 29/11).
- Escala 5x2 começa em 14/12/2026 (decidido em 10/12; antes era 16/12) (Ajustes → Início). Antes disso nada é planejado; a semana de 14/12 tem a segunda + 1 folga a partir do dia 16.
- Feriado com a loja FECHADA (25/12 e 01/01): ninguém trabalha, "Fe", não conta como folga (a semana segue com segunda + 1 folga), sai da conta de horas. 24/12 e 31/12 em horário normal.
- Semana que vira o mês pertence ao mês em que começa (a de 28/12 é de dezembro; janeiro só copia). Grupos de domingo seguem os do mês vizinho.
- Só pessoas que fazem as duas funções (atender e manipular): Jeferson (Coronel) e Vanderlei (Correas). Mudanças da 5x2 são para o Rei do Gado; não mexer na FINI ("Outro negócio") sem pedido.
- Abaixo do mínimo = **AZUL** ("avaliar extra"), nunca vermelho de "falta de pessoal" (só no modo Rei do Gado). Cada dia azul traz sugestão com Aplicar.
- **Sempre 5 dias + 2 folgas por semana**, e isso tem que aparecer em todo lugar (segunda fechada = "F"). Ele reclamou quando pareceu 6x1.
- A segunda folga cai de terça a sexta, **nunca no sábado**. **Domingo de folga a cada 3 semanas**, contínuo entre meses; a sugestão nunca troca a folga de domingo.
- FOLGA FIXA SÓ QUANDO O MARCELO ESCOLHE o dia na Equipe (qualquer pessoa, cobrindo outras lojas ou não). Sem dia escolhido = folga que GIRA. O sistema NÃO sugere dia fixo (29/11: "folga fixa — quem escolhe sou eu").
- Quem faz as duas funções (híbrido) cobre a manipulação OU o atendimento, o que faltar; aí alguém de outra loja cobre a outra função.
- Loja de cada pessoa na escala: o Marcelo define à mão (Equipe).
- Horas: o MARCELO ESCOLHE no topo da escala (29/11): "Até 42h por semana" (média de 8h24 por dia; toda semana cheia fecha 42h) (entra mais cedo se o horário da loja não der). Semana com feriado fechado ou com o início da 5x2 tem menos dias: meta proporcional (4 dias = 33h36). Dia de no máximo 10h de trabalho. Ou "Compensatória no mês": horário da loja, e o mês fecha a média de 42h por semana (a coluna h mostra cada semana).
- Gerar a escala só quando ele apertar o botão.
- Cobertura: volante de outra loja que está trabalhando e cuja loja não fica abaixo do mínimo; preferir a MESMA pessoa na mesma loja; "Prefere cobrir" pesa. Modo "✋ Eu escolho" para ele escolher à mão. Nunca mudar a loja do funcionário no cadastro.
- Não deixar 3 manipuladores folgando no mesmo domingo; loja nunca abre descoberta.
- Almoço 1h descontado. **Lanche de 15 min DENTRO da jornada** (conta como trabalhado). Turno de 4–6h desconta 15 min.
- **42h é TETO** (40h a partir de 16/12/2027): nenhuma semana sugerida passa nem 1 minuto; conta sempre em MINUTOS inteiros; ajustes de 5 em 5 min. Qualquer minuto acima = vermelho.
- Duas opções de horas: "Até 42h por semana" (C.turnos5x2) e "Compensatória no mês" (E.horasCompensatoria: mês fecha round(42 × 60 × dias ÷ 7) minutos).
- Horário sugerido fica em quadro SEPARADO da grade. Grade com A/M (atendimento/manipulação), Af = afastado.
- "Outro negócio" (FINI Petrópolis, shopping 10–22 seg–sáb, 11–21 dom): turnos de abertura/intermediário/fechamento; ninguém começa depois de abrir sem alguém abrindo, nem sai antes de fechar sem alguém fechando. Testar sempre esse cenário também.

## Folha / cadastro
- Folha segue a loja do REGISTRO (CNPJ). Escala segue "Trabalha em".
- Motoboy (Márcio): periculosidade 30% + aluguel de moto, só na loja dele. Totais por loja SEM o motoboy.
- Consumo Nota Fácil: R$ 850 por pessoa (Marcelo, Igor, Ary), fora do e-mail da contabilidade. Salário e Líquido também fora do e-mail.
- Desligado: some da folha depois do mês da data de desligamento (linhas restauráveis).

- Descontos parcelados (30/11): empréstimo/compra no cartão da loja descontado em N folhas. Registro: valor total, quantas vezes, 1ª folha, descrição. Entra sozinho no "Descontos Adicionais" de cada folha até a última parcela (parcela k/N), soma nos totais e vai no e-mail. Folha fechada não muda.

## Telas
- Telas LIMPAS: sem texto explicativo, regra de lei ou número que ele não usa. Português do Brasil.
- Tudo que o sistema sugere tem que poder ser ajustado à mão. Campos por dia da semana com "⇉ repetir".
- Padrão visual do CLAUDE.md: sem `style="..."` solto, tabelas compactas, nada passa da tela (390 e 1440 px), números `tabular-nums`.
- Entregar completo e testado de ponta a ponta antes de publicar.
