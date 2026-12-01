// Seed FICTÍCIO (nenhum dado real), no mesmo formato de scripts/seed_from_xlsx.py.
// Usado pelo teste de abas e pela versão de teste (prévia) publicada a partir do ramo `teste`.
export /** Seed fictício no mesmo formato de scripts/seed_from_xlsx.py (nenhum dado real). */
function seedFicticio() {
  const hoje = new Date(), pad = (n) => String(n).padStart(2, '0');
  const mk = (k) => { const d = new Date(hoje.getFullYear(), hoje.getMonth() - k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const pessoas = [
    ['ana-teste', 'ANA TESTE', 'ATENDENTE', 'bingen', 'atendimento'], ['bruno-exemplo', 'BRUNO EXEMPLO', 'ACOUGUEIRO', 'bingen', 'manipulacao'],
    ['carla-ficticia', 'CARLA FICTICIA', 'CAIXA', 'bingen', 'atendimento'], ['diego-modelo', 'DIEGO MODELO', 'ACOUGUEIRO', 'correas', 'manipulacao'],
    ['elisa-demo', 'ELISA DEMO', 'ATENDENTE', 'correas', 'atendimento'], ['fabio-teste', 'FABIO TESTE', 'ACOUGUEIRO', 'correas', 'manipulacao'],
    ['gabi-exemplo', 'GABI EXEMPLO', 'ATENDENTE', 'coronel', 'atendimento'], ['hugo-ficticio', 'HUGO FICTICIO', 'ACOUGUEIRO', 'coronel', 'manipulacao'],
    ['iris-modelo', 'IRIS MODELO', 'CAIXA', 'coronel', 'atendimento'], ['joao-demo', 'JOAO DEMO', 'MOTOFRETISTA', 'coronel', 'nenhum'],
  ];
  const employees = pessoas.map(([id, nome, funcao, loja, categoria], i) => ({ id, nome, funcao, loja, categoria, admissao: `2025-0${(i % 9) + 1}-10`, entrada: null,
    salarioBase: 1900 + i * 50, cpf: '', nascimento: null, telefone: '', ativo: true, matricula: '' }));
  const months = {};
  [2, 1, 0].forEach((k) => {
    months[mk(k)] = { status: k ? 'closed' : 'open', consumoPeriodo: '', note: '', entries: employees.map((e) => ({ month: mk(k), empId: e.id, salario: e.salarioBase,
      consumo: 0, horaExtra: 0, feriado: 0, assiduidade: 90, adiantamento: 400, premio: 0, descAdic: 0, descAdicNota: '', dias: 25, vt: 11.8, faltaTxt: '', atestadoTxt: '', excluded: false })) };
  });
  return { version: 1, geradoEm: new Date().toISOString(), employees, months, leaves: [] };
}
