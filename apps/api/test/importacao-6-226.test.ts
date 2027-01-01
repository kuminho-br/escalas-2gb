import ExcelJS from 'exceljs';
import { LIMITE_NOME } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { formulario, planilha } from './planilha-teste.ts';

// Entrega 6.226: a conferência das pendências antigas da importação. Dados fictícios.
let api: ApiDeTeste;
beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

type Linha = (string | number | Date)[];
const CAB_G = ['VIGÊNCIA', 'GUARNIÇÃO', 'VIATURA', 'TIPO', 'ATIVAR', 'PRIORIDADE', 'CNH', 'FUNÇÃO', 'MÍNIMO', 'MÁXIMO'];
async function guarnicoes(linhas: Linha[], confirmar = false, nomeDaAba = 'GUARNIÇÕES') {
  const r = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/importacao/guarnicoes${confirmar ? '?confirmar=1' : ''}`, formulario(await planilha({ [nomeDaAba]: [CAB_G, ...linhas] })));
  return { status: r.status, corpo: await r.json() };
}

describe('guarnições: o que a tela recusa, a importação recusa na linha', () => {
  it('função com nome acima do limite da tela vira problema na linha e não entra no catálogo; a de tamanho certo entra', async () => {
    const longa = 'F'.repeat(LIMITE_NOME + 1);
    const certa = 'G'.repeat(LIMITE_NOME);
    const linhas: Linha[] = [['', 'Funcao Longa', '', '', '', '', '', longa, 1, 1], ['', 'Funcao Certa', '', '', '', '', '', certa, 1, 1]];
    const previa = await guarnicoes(linhas);
    expect(previa.status).toBe(200);
    expect(previa.corpo.problemas).toEqual([
      { aba: 'GUARNIÇÕES', linha: 2, mensagem: `Função de Funcao Longa grande demais: ${LIMITE_NOME + 1} caracteres`, solucao: `Encurte para até ${LIMITE_NOME} caracteres.` },
    ]);
    expect(previa.corpo.novos.map((n: { chave: string }) => n.chave)).toEqual(['Funcao Certa']);
    const r = await guarnicoes(linhas, true);
    expect(r.status).toBe(200);
    expect(r.corpo.gravados).toBe(1);
    const { rows } = await api.banco.query<{ nome: string }>('select nome from funcao where unidade_id = $1', [api.ids.secao]);
    expect(rows.map((f) => f.nome)).toEqual([certa]);
  });

  it('função já cadastrada com nome acima do limite (criada antes da conferência) não recusa a reimportação: o limite vale só para a função nova', async () => {
    const antiga = 'A'.repeat(LIMITE_NOME + 5);
    await api.banco.query('insert into funcao (unidade_id, nome) values ($1, $2)', [api.ids.secao, antiga]);
    try {
      const previa = await guarnicoes([['', 'Funcao Antiga', '', '', '', '', '', antiga, 1, 1]]);
      expect(previa.status).toBe(200);
      expect(previa.corpo.problemas).toEqual([]);
      expect(previa.corpo.novos.map((n: { chave: string }) => n.chave)).toEqual(['Funcao Antiga']);
    } finally {
      await api.banco.query('delete from funcao where unidade_id = $1 and nome = $2', [api.ids.secao, antiga]);
    }
  });
});

describe('CNH repetida e nome da aba', () => {
  it('guarnições: "D/D" e "C D C" valem como uma categoria só (D/D vira D; C D C vira C, a que a outra habilita) e não viram problema', async () => {
    const linhas: Linha[] = [['', 'Cnh Repetida', '', '', '', '', 'D/D', 'Motorista', 1, 1], ['', 'Cnh Repetida', '', '', '', '', 'C D C', 'Combatente', 1, 1]];
    const previa = await guarnicoes(linhas);
    expect(previa.corpo.problemas).toEqual([]);
    expect((await guarnicoes(linhas, true)).corpo.gravados).toBe(1);
    const g = (await api.banco.query<{ funcao: string; cnh: string | null }>(
      `select f.nome as funcao, c.cnh_exigida as cnh from modelo_guarnicao g join modelo_guarnicao_versao v on v.modelo_id = g.id join composicao c on c.modelo_versao_id = v.id join funcao f on f.id = c.funcao_id where g.nome = 'Cnh Repetida'`,
    )).rows;
    expect(g.sort((a, b) => a.funcao.localeCompare(b.funcao))).toEqual([{ funcao: 'Combatente', cnh: 'C' }, { funcao: 'Motorista', cnh: 'D' }]);
  });

  it('o nome da aba vale sem caixa, acento e espaços nas pontas, em todas as importações de abas fixas', async () => {
    for (const aba of ['guarnicoes', ' Guarnições ', 'GUARNIÇÕES']) {
      const r = await guarnicoes([['', 'Aba Qualquer', '', '', '', '', '', 'Motorista', 1, 1]], false, aba);
      expect(r.status, aba).toBe(200);
    }
    const sem = await guarnicoes([], false, 'OUTRA COISA');
    expect(sem.status).toBe(400);
    expect(sem.corpo.erro).toBe('A planilha não tem a aba "GUARNIÇÕES". Baixe o modelo na tela de importação e cole os dados nele, ou confira o nome da aba.');
  });
});

describe('número cru do Excel: a importação cita o que a pessoa vê', () => {
  const CAB_P = ['MATRÍCULA', 'POSTO/GRAD', 'NOME DE GUERRA', 'LOTAÇÃO'];
  async function previaDoPeculio(linhas: { numero: number; formato: string }[]) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('PECÚLIO');
    ws.addRow(CAB_P);
    linhas.forEach((l, i) => {
      const r = ws.addRow([l.numero, 'SD', `FORMATO${i}`, '1ª SB']);
      r.getCell(1).numFmt = l.formato;
    });
    const arquivo = new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer).slice().buffer;
    const r = await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/importacao/peculio`, formulario(arquivo));
    expect(r.status).toBe(200);
    return r.json();
  }

  it('a matrícula numérica com zeros à esquerda do formato vale como aparece na célula, e a recusa cita o mesmo texto', async () => {
    const p = await previaDoPeculio([
      { numero: 123456, formato: '0000000' }, // a pessoa vê 0123456
      { numero: 99, formato: '00000' }, // a pessoa vê 00099
      { numero: 1234567, formato: '000000-0' }, // a pessoa vê 123456-7
    ]);
    expect(p.problemas.map((x: { mensagem: string }) => x.mensagem)).toEqual(['Matrícula inválida: "00099".']);
    expect(p.avisos.join('\n')).toContain('Matrícula 0123456 corrigida para 012345-6 (linha 2).');
    expect(p.novos.map((n: { chave: string }) => n.chave)).toEqual(['012345-6', '123456-7']);
  });

  it('uma matrícula de 7 dígitos que o formato de 8 zeros deixa com 8 dígitos é recusada como a tela recusaria, citando o que a pessoa vê', async () => {
    const p = await previaDoPeculio([{ numero: 1234567, formato: '00000000' }]); // a pessoa vê 01234567
    expect(p.problemas.map((x: { mensagem: string }) => x.mensagem)).toEqual(['Matrícula inválida: "01234567".']);
    expect(p.novos).toEqual([]);
  });

  it.each([['0.00'], ['0.0'], ['0/0'], ['0.00;-0.00']])('um inteiro com o formato %j numa coluna que não é matrícula vale o número cru (MÍNIMO 2 e MÁXIMO 12), sem recusa nem aviso', async (formato) => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('GUARNIÇÕES');
    ws.addRow(CAB_G);
    const r = ws.addRow(['', 'Numero Formatado', '', '', '', '', '', 'Motorista', 2, 12]);
    r.getCell(9).numFmt = formato;
    r.getCell(10).numFmt = formato;
    const arquivo = new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer).slice().buffer;
    const resposta = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/importacao/guarnicoes`, formulario(arquivo));
    expect(resposta.status).toBe(200);
    const previa = await resposta.json();
    expect(previa.problemas).toEqual([]);
    expect(previa.avisos.filter((a: string) => !a.startsWith('Funções novas'))).toEqual([]);
    expect(previa.novos.map((n: { chave: string }) => n.chave)).toEqual(['Numero Formatado']);
  });
});

describe('lote: a gravação do Pecúlio não lê o banco linha a linha', () => {
  const CAB_P = ['MATRÍCULA', 'POSTO/GRAD', 'NOME DE GUERRA', 'LOTAÇÃO'];
  const N = 100;
  const matricula = (i: number) => `88${String(1000 + i).slice(-4)}-${i % 10}`; // fictícias (nunca 990xxx)
  async function confirmar(posto: string) {
    const linhas = Array.from({ length: N }, (_, i) => [matricula(i), posto, `LOTE${i}`, '1ª SB']);
    const arquivo = await planilha({ 'PECÚLIO': [CAB_P, ...linhas] });
    const { resultado: r, medida } = await noPedido(() => api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/importacao/peculio?confirmar=1`, formulario(arquivo)));
    expect(r.status).toBe(200);
    return { corpo: await r.json(), medida };
  }

  it('confirmar 100 militares novos faz só as duas gravações por linha (militar e período); o resto é leitura em lote', async () => {
    const { corpo, medida } = await confirmar('SD');
    expect(corpo.gravados).toBe(N);
    expect(medida.consultas).toBeLessThanOrEqual(2 * N + 30);
  });

  it('confirmar 100 militares que mudam de posto faz só a gravação de cada um (o período aberto e o quadro do posto vêm em lote)', async () => {
    await confirmar('SD'); // os 100 existem antes da mudança, sem depender de outro teste (repetir a mesma planilha não muda nada)
    const { corpo, medida } = await confirmar('CB');
    expect(corpo.gravados).toBe(N);
    expect(medida.consultas).toBeLessThanOrEqual(N + 30);
  });
});

describe('TURNOS: o horário escrito errado nunca vira outro horário válido', () => {
  const CAB_T = ['SERVIÇO', 'TURNO', 'HORÁRIO INÍCIO', 'HORÁRIO FIM', 'DURAÇÃO', 'TIPO DE SERVIÇO', 'ORIGEM'];
  it.each([['08:60'], ['8:5'], ['24:01'], ['25:00'], ['08:00h'], ['0800'], ['8h'], ['08:00:00x']])('o horário %j é problema na linha, com a frase da tela, e nada entra', async (ruim) => {
    const arquivo = await planilha({
      TURNOS: [CAB_T, ['Servico Horario', 'A', ruim, '20:00', 12, 'Ordinário', ''], ['Servico Horario', 'B', '20:00', ruim, 12, 'Ordinário', '']],
      ESCALAS: [['ESCALA', 'SERVIÇOS', 'TÍTULO', 'MILITARES', 'DIAS']],
      'GUARNIÇÕES POR ESCALA': [['VIGÊNCIA (A PARTIR DE)', 'ESCALA', 'TURNO', 'GUARNIÇÃO']],
    });
    const r = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/importacao/servicos-escalas`, formulario(arquivo));
    expect(r.status).toBe(200);
    const previa = await r.json();
    expect(previa.problemas).toEqual([
      { aba: 'TURNOS', linha: 2, mensagem: `Horário "${ruim}" de Servico Horario A`, solucao: 'Use HH:MM (ex.: 08:00).' },
      { aba: 'TURNOS', linha: 3, mensagem: `Horário "${ruim}" de Servico Horario B`, solucao: 'Use HH:MM (ex.: 08:00).' },
    ]);
    expect(previa.novos).toEqual([]);
  });
});
