import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { lerPlanilha } from '../src/importacao/planilha.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { equipePadrao } from './banco-teste.ts';
import { formulario, planilha } from './planilha-teste.ts';

// Entrega 6.13: o Pecúlio é a origem dos dados do militar. Só a MATRÍCULA é obrigatória; célula vazia não mexe; célula inválida é ignorada,
// com o motivo na prévia, e as outras células da linha valem. Dados fictícios (D7): matrículas 990xxx-x e CPFs fictícios com dígitos válidos.
let api: ApiDeTeste;
let secao1: string;
const hoje = hojeRecife();
const atual = hoje.slice(0, 7);
const CAB = [
  'MATRÍCULA', 'POSTO/GRAD', 'NOME COMPLETO', 'NOME DE GUERRA', 'ANTIGUIDADE', 'SEXO', 'NASCIMENTO', 'TELEFONE', 'E-MAIL', 'COMPORTAMENTO', 'BOLETIM DO COMPORTAMENTO',
  'CPF', 'CEP', 'LOGRADOURO', 'NÚMERO', 'COMPLEMENTO', 'BAIRRO', 'CIDADE', 'UF', 'LOTAÇÃO', 'QUADRO', 'SITUAÇÃO', 'JORNADA', 'EQUIPE', 'MOTORISTA', 'CNH', 'VOLUNTÁRIO PJES',
  'FUNÇÃO', 'ABONO DE PERMANÊNCIA',
];
/** A planilha de antes desta entrega: 20 colunas, sem as sete novas. */
const CAB_DE_20 = CAB.slice(0, 20);
type Celula = string | number | Date;
type Linha = Record<string, Celula>;
const NOVO = (mat: string, guerra: string, extra: Linha = {}): Linha => ({
  'MATRÍCULA': mat, 'POSTO/GRAD': 'SD', 'NOME COMPLETO': `${guerra} de Tal`, 'NOME DE GUERRA': guerra, 'LOTAÇÃO': '1ª SB', ...extra,
});
const ANDRADE: Linha = {
  'MATRÍCULA': '100301-1', 'POSTO/GRAD': 'SD', 'NOME COMPLETO': 'João da Silva Andrade', 'NOME DE GUERRA': 'andrade', 'ANTIGUIDADE': 4001, 'SEXO': 'M', 'NASCIMENTO': '15/03',
  'TELEFONE': '(81) 99999-0001', 'E-MAIL': 'andrade@bombeiros.pe.gov.br', 'COMPORTAMENTO': 'Bom', 'BOLETIM DO COMPORTAMENTO': 'BG 01/2026', 'LOTAÇÃO': '1ª SB',
};
const LIMA: Linha = { 'MATRÍCULA': '100302-2', 'POSTO/GRAD': 'CB', 'NOME COMPLETO': 'Maria de Souza Lima', 'NOME DE GUERRA': 'LIMA', 'SEXO': 'F', 'NASCIMENTO': '29/02', 'LOTAÇÃO': '2ª SB' };

const modelo = (u: string) => `/api/unidades/${u}/importacao/peculio/modelo`;
const caminho = (u: string, confirmar = false) => `/api/unidades/${u}/importacao/peculio${confirmar ? '?confirmar=1' : ''}`;
const comoLinha = (cab: string[], l: Linha) => cab.map((c) => l[c] ?? '');
async function enviar(linhas: Linha[], { quem = 'gestorGb', u = api.ids.gb, confirmar = false, cab = CAB }: { quem?: Quem; u?: string; confirmar?: boolean; cab?: string[] } = {}) {
  return api.pedir(quem, 'POST', caminho(u, confirmar), formulario(await planilha({ 'PECÚLIO': [cab, ...linhas.map((l) => comoLinha(cab, l))] })));
}
async function importar(linhas: Linha[], confirmar = false, cab = CAB) {
  const r = await enviar(linhas, { confirmar, cab });
  expect(r.status).toBe(200);
  return r.json();
}
const militar = async (matricula: string) =>
  (await api.banco.query<Record<string, unknown>>(
    `select m.id, p.sigla as posto, m.nome_completo, m.nome_guerra, m.antiguidade, m.sexo, m.nascimento_dia, m.nascimento_mes, m.nascimento_ano, m.telefone, m.email,
            m.comportamento, m.comportamento_boletim, m.motorista, m.cnh, m.voluntario_pjes, m.cpf, m.cep, m.logradouro, m.numero, m.complemento, m.bairro, m.cidade, m.uf
       from militar m join posto_grad p on p.id = m.posto_grad_id where m.matricula = $1`,
    [matricula],
  )).rows[0];
const rastreio = async (matricula: string) =>
  (await api.banco.query<{ sigla: string; equipe: string | null; jornada: string; quadro: string | null; situacao: string; desde: string; ate: string | null }>(
    `select un.sigla, e.nome as equipe, r.jornada, q.sigla as quadro, s.nome as situacao, to_char(r.desde, 'YYYY-MM-DD') as desde, to_char(r.ate, 'YYYY-MM-DD') as ate
       from rastreio r join militar m on m.id = r.militar_id join unidade un on un.id = r.unidade_id left join equipe e on e.id = r.equipe_id
       left join quadro q on q.id = r.quadro_id join situacao_militar s on s.id = r.situacao_id where m.matricula = $1 order by r.desde`,
    [matricula],
  )).rows;
const auditoria = async () => (await api.banco.query<{ n: number }>('select count(*)::int as n from auditoria')).rows[0]!.n;
type Ignorada = { linha: number; chave: string; coluna: string; motivo: string };
const colunasIgnoradas = (p: { ignoradas: Ignorada[] }, chave: string) => p.ignoradas.filter((i) => i.chave === chave).map((i) => i.coluna);

beforeAll(async () => {
  api = await montarApi();
  secao1 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB'")).rows[0]!.id;
  // o catálogo de funções do militar (6.15): duas ativas e uma desativada
  await api.banco.query("insert into funcao_militar (nome, ativo) values ('Chefe de seção', true), ('Motorista de viatura', true), ('Função antiga', false)");
});
afterAll(async () => {
  await api.fechar();
});

describe('modelo do Pecúlio', () => {
  it('tem a aba PECÚLIO com as 30 colunas na ordem (a E-MAIL PESSOAL, opcional, vem logo depois do E-MAIL), só a MATRÍCULA obrigatória, e a AJUDA com a regra e os valores aceitos', async () => {
    const r = await api.pedir('gestorGb', 'GET', modelo(api.ids.gb));
    expect(r.status).toBe(200);
    const arquivo = await r.arrayBuffer();
    const lidas = await lerPlanilha(arquivo);
    expect(Object.keys(lidas)).toEqual(['PECÚLIO', 'AJUDA']);
    expect(lidas['PECÚLIO']!.cab).toEqual([...CAB.slice(0, 9), 'E-MAIL PESSOAL', ...CAB.slice(9)]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(arquivo);
    const linhas: string[][] = [];
    wb.getWorksheet('AJUDA')!.eachRow((row) => linhas.push((row.values as unknown[]).slice(1).map((v) => String(v ?? ''))));
    expect(linhas.filter((l) => l[0] === 'PECÚLIO' && l[2] === 'Obrigatória').map((l) => l[1])).toEqual(['MATRÍCULA']);
    const ajuda = linhas.flat().join('\n');
    expect(ajuda).toContain('Só a matrícula é obrigatória. Célula vazia não altera nada. Dado inválido é ignorado e aparece no resumo.');
    for (const valor of ['SD', '1ª SB', '7ª SB', 'QBMG', 'QOC', 'Ativa', 'Reserva', 'dd/mm/aaaa', 'PRONTO', 'Chefe de seção', 'Motorista de viatura']) expect(ajuda, valor).toContain(valor);
  });
});

describe('importar o Pecúlio célula por célula (Task 1)', () => {
  it('linha nova cria o militar com os campos e a lotação na seção, a partir do mês atual, Pronto, sem equipe, sem nada da escala', async () => {
    const antes = await auditoria();
    const previa = await importar([ANDRADE, LIMA]);
    expect(previa.problemas).toEqual([]);
    expect(previa.ignoradas).toEqual([]);
    expect(previa.novos.map((n: { chave: string }) => n.chave)).toEqual(['100301-1', '100302-2']);
    expect(await auditoria()).toBe(antes);
    expect((await importar([ANDRADE, LIMA], true)).gravados).toBe(2);
    expect(await militar('100301-1')).toMatchObject({
      posto: 'SD', nome_completo: 'João da Silva Andrade', nome_guerra: 'ANDRADE', antiguidade: 4001, sexo: 'M', nascimento_dia: 15, nascimento_mes: 3,
      telefone: '(81) 99999-0001', email: 'andrade@bombeiros.pe.gov.br', comportamento: 'Bom', comportamento_boletim: 'BG 01/2026', motorista: false, cnh: [], voluntario_pjes: false,
    });
    expect(await rastreio('100301-1')).toEqual([{ sigla: '1ª SB', equipe: null, jornada: 'pronto', quadro: 'QBMG', situacao: 'Ativa', desde: `${atual}-01`, ate: null }]);
    expect(await rastreio('100302-2')).toEqual([expect.objectContaining({ sigla: '2ª SB', jornada: 'pronto', equipe: null })]);
  });

  it('importar o mesmo arquivo de novo não grava nada', async () => {
    expect(await importar([ANDRADE, LIMA])).toMatchObject({ novos: [], alterados: [], iguais: 2, problemas: [], ignoradas: [] });
    expect((await importar([ANDRADE, LIMA], true)).gravados).toBe(0);
  });

  it('planilha só com MATRÍCULA e TELEFONE altera o telefone e não toca em mais nada', async () => {
    const antes = await militar('100301-1');
    const previa = await importar([{ 'MATRÍCULA': '100301-1', 'TELEFONE': '(81) 98888-0002' }], true, ['MATRÍCULA', 'TELEFONE']);
    expect(previa.alterados).toEqual([{ chave: '100301-1', descricao: 'SD ANDRADE', mudancas: ['telefone: (81) 99999-0001 → (81) 98888-0002'] }]);
    expect(await militar('100301-1')).toEqual({ ...antes, telefone: '(81) 98888-0002' });
  });

  it('célula vazia em cada coluna não mexe no dado do banco', async () => {
    const antes = await militar('100301-1');
    const periodos = await rastreio('100301-1');
    const previa = await importar([{ 'MATRÍCULA': '100301-1' }], true);
    expect(previa).toMatchObject({ alterados: [], iguais: 1, ignoradas: [] });
    expect(await militar('100301-1')).toEqual(antes);
    expect(await rastreio('100301-1')).toEqual(periodos);
  });

  it('telefone inválido e e-mail fora do domínio na mesma linha são ignorados, com a coluna e o motivo, e o nome completo da linha é gravado', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100301-1', 'TELEFONE': '1'.repeat(21), 'E-MAIL': 'andrade@gmail.com', 'NOME COMPLETO': 'João Carlos da Silva Andrade' }], true);
    expect(previa.ignoradas).toEqual([
      { linha: 2, chave: '100301-1', coluna: 'TELEFONE', motivo: 'Use no máximo 20 caracteres.' },
      { linha: 2, chave: '100301-1', coluna: 'E-MAIL', motivo: 'Use o e-mail institucional (@bombeiros.pe.gov.br).' },
    ]);
    expect(previa.problemas).toEqual([]);
    expect(await militar('100301-1')).toMatchObject({ nome_completo: 'João Carlos da Silva Andrade', telefone: '(81) 98888-0002', email: 'andrade@bombeiros.pe.gov.br' });
  });

  it('posto que não existe, para quem já existe, é ignorado, e o posto atual fica', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100301-1', 'POSTO/GRAD': 'XYZ', 'ANTIGUIDADE': 4005 }], true);
    expect(previa.ignoradas).toEqual([expect.objectContaining({ coluna: 'POSTO/GRAD', motivo: expect.stringContaining('Posto "XYZ" não existe.') })]);
    expect(await militar('100301-1')).toMatchObject({ posto: 'SD', antiguidade: 4005 });
  });

  it('SEXO, COMPORTAMENTO, NASCIMENTO 31/02, ANTIGUIDADE e UF fora do formato são ignorados; as outras células valem', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100301-1', 'SEXO': 'X', 'COMPORTAMENTO': 'Péssimo', 'NASCIMENTO': '31/02', 'ANTIGUIDADE': 'abc', 'UF': 'XX', 'BAIRRO': 'Centro' }], true);
    expect(colunasIgnoradas(previa, '100301-1')).toEqual(['ANTIGUIDADE', 'SEXO', 'NASCIMENTO', 'UF', 'COMPORTAMENTO']);
    expect(await militar('100301-1')).toMatchObject({ sexo: 'M', comportamento: 'Bom', nascimento_dia: 15, antiguidade: 4005, uf: null, bairro: 'Centro' });
  });

  it('e-mail de outro militar, ou repetido na planilha, é ignorado, sem o nome do outro', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100302-2', 'E-MAIL': 'ANDRADE@bombeiros.pe.gov.br', 'TELEFONE': '(81) 97777-0000' }], true);
    expect(previa.ignoradas).toEqual([{ linha: 2, chave: '100302-2', coluna: 'E-MAIL', motivo: 'Este e-mail já está cadastrado em outro militar.' }]);
    expect(await militar('100302-2')).toMatchObject({ email: null, telefone: '(81) 97777-0000' });
    const dois = await importar([NOVO('100303-3', 'XAVIER', { 'E-MAIL': 'repetido@bombeiros.pe.gov.br' }), NOVO('100304-4', 'YPSILON', { 'E-MAIL': 'Repetido@bombeiros.pe.gov.br' })], true);
    expect(dois.ignoradas).toEqual([expect.objectContaining({ chave: '100304-4', coluna: 'E-MAIL', motivo: 'Este e-mail já está cadastrado em outro militar.' })]);
    expect(await militar('100304-4')).toMatchObject({ nome_guerra: 'YPSILON', email: null });
  });

  it('CPF de outro militar, ou repetido na planilha, é ignorado com o texto fixo, sem o nome do outro', async () => {
    await importar([{ 'MATRÍCULA': '100301-1', 'CPF': '529.982.247-25' }], true);
    const outro = await importar([{ 'MATRÍCULA': '100302-2', 'CPF': '52998224725', 'BAIRRO': 'Boa Vista' }], true);
    expect(outro.ignoradas).toEqual([{ linha: 2, chave: '100302-2', coluna: 'CPF', motivo: 'Este CPF já está cadastrado em outro militar.' }]);
    expect(await militar('100302-2')).toMatchObject({ cpf: null, bairro: 'Boa Vista' });
    const dois = await importar([{ 'MATRÍCULA': '100303-3', 'CPF': '390.533.447-05' }, { 'MATRÍCULA': '100304-4', 'CPF': '39053344705' }], true);
    expect(dois.ignoradas).toEqual([expect.objectContaining({ chave: '100304-4', coluna: 'CPF', motivo: 'Este CPF já está cadastrado em outro militar.' })]);
    // o motivo não diz de quem é o CPF (100303-3 é o XAVIER)
    expect(JSON.stringify(dois.ignoradas)).not.toContain('XAVIER');
    expect(await militar('100303-3')).toMatchObject({ cpf: '39053344705' });
  });

  it('a mudança de CPF na prévia mostra só os 4 últimos dígitos, antes e depois', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100303-3', 'CPF': '111.444.777-35' }]);
    expect(previa.alterados[0].mudancas).toEqual(['CPF: •••.•••.•47-05 → •••.•••.•77-35']);
    expect(JSON.stringify(previa)).not.toContain('390533');
  });

  it('CPF, CEP e UF inválidos são ignorados com o texto fixo', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100303-3', 'CPF': '111.111.111-11', 'CEP': '5003', 'UF': 'XX' }]);
    expect(previa.ignoradas.map((i: Ignorada) => i.motivo)).toEqual(['CPF inválido: confira os 11 dígitos.', 'O CEP tem 8 dígitos.', 'Use a sigla do estado (ex.: PE).']);
  });

  it('militar novo sem posto, sem nome de guerra ou sem lotação não é criado, e a prévia diz qual faltou; as outras linhas seguem', async () => {
    const previa = await importar([
      NOVO('100310-0', 'SEMPOSTO', { 'POSTO/GRAD': '' }),
      NOVO('100311-1', 'X', { 'NOME DE GUERRA': '' }),
      NOVO('100312-2', 'SEMLOTA', { 'LOTAÇÃO': 'DIM' }),
      NOVO('100313-3', 'BOM'),
    ], true);
    expect(previa.problemas.map((p: { linha: number; mensagem: string }) => [p.linha, p.mensagem])).toEqual([
      [2, 'Militar novo sem posto/graduação: não foi criado.'],
      [3, 'Militar novo sem nome de guerra: não foi criado.'],
      [4, 'Militar novo sem lotação: não foi criado.'],
    ]);
    expect(previa.ignoradas).toEqual([expect.objectContaining({ chave: '100312-2', coluna: 'LOTAÇÃO' })]);
    expect(previa.novos.map((n: { chave: string }) => n.chave)).toEqual(['100313-3']);
    expect(await militar('100310-0')).toBeUndefined();
    expect(await militar('100313-3')).toBeDefined();
  });

  it('militar novo só com os três dados é criado, com o nome completo vazio', async () => {
    await importar([{ 'MATRÍCULA': '100314-4', 'POSTO/GRAD': 'CB', 'NOME DE GUERRA': 'MINIMO', 'LOTAÇÃO': '1ª SB' }], true, ['MATRÍCULA', 'POSTO/GRAD', 'NOME DE GUERRA', 'LOTAÇÃO']);
    expect(await militar('100314-4')).toMatchObject({ posto: 'CB', nome_guerra: 'MINIMO', nome_completo: null });
  });

  it('matrícula inválida ou repetida continua sendo problema da linha', async () => {
    const previa = await importar([NOVO('99033', 'MATMAU'), NOVO('100320-0', 'PRIMEIRO'), NOVO('100320-0', 'SEGUNDO')]);
    expect(previa.problemas.map((p: { linha: number; mensagem: string }) => [p.linha, p.mensagem])).toEqual([
      [2, 'Matrícula inválida: "99033".'],
      [4, 'Matrícula 100320-0 repetida na planilha.'],
    ]);
  });

  it('quem tem acesso ao sistema e vem sem e-mail na planilha não é recusado (célula vazia não apaga)', async () => {
    const m = (await militar('100301-1'))!;
    await api.banco.query("insert into usuario (nome, email, militar_id) values ('SD ANDRADE', 'andrade@bombeiros.pe.gov.br', $1)", [m.id]);
    const previa = await importar([{ ...ANDRADE, 'E-MAIL': '', 'TELEFONE': '(81) 96666-0000' }], true);
    expect(previa.problemas).toEqual([]);
    expect(await militar('100301-1')).toMatchObject({ email: 'andrade@bombeiros.pe.gov.br', telefone: '(81) 96666-0000' });
  });

  it('NASCIMENTO que o Excel transformou em data do ano corrente, ou o número de série dele, é ignorado com o motivo (Review Focus 5)', async () => {
    const previa = await importar([
      // a data do ano corrente continua ignorada (o Excel põe o ano de hoje num "15/03" digitado); a de outro ano vale (6.18, item 10)
      { 'MATRÍCULA': '100302-2', 'NASCIMENTO': new Date(Date.UTC(Number(hoje.slice(0, 4)), 2, 15)) },
      { 'MATRÍCULA': '100303-3', 'NASCIMENTO': 31121 },
      { 'MATRÍCULA': '100304-4', 'NASCIMENTO': '1985-03-15' },
    ], true);
    expect(previa.ignoradas.map((i: Ignorada) => [i.chave, i.coluna, i.motivo])).toEqual([
      ['100302-2', 'NASCIMENTO', 'Use dd/mm/aaaa ou dd/mm, em formato de texto.'],
      ['100303-3', 'NASCIMENTO', 'Use dd/mm/aaaa ou dd/mm, em formato de texto.'],
      ['100304-4', 'NASCIMENTO', 'Use dd/mm/aaaa ou dd/mm, em formato de texto.'],
    ]);
    expect(await militar('100302-2')).toMatchObject({ nascimento_dia: 29, nascimento_mes: 2, nascimento_ano: null });
  });

  it('NASCIMENTO dd/mm/aaaa grava o ano; depois, dd/mm muda o dia e o mês e guarda o ano', async () => {
    await importar([{ 'MATRÍCULA': '100303-3', 'NASCIMENTO': '15/03/1985' }], true);
    expect(await militar('100303-3')).toMatchObject({ nascimento_dia: 15, nascimento_mes: 3, nascimento_ano: 1985 });
    await importar([{ 'MATRÍCULA': '100303-3', 'NASCIMENTO': '16/03' }], true);
    expect(await militar('100303-3')).toMatchObject({ nascimento_dia: 16, nascimento_mes: 3, nascimento_ano: 1985 });
  });

  it('a LOTAÇÃO diferente de quem já existe vira aviso, sem mudar o rastreio', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100301-1', 'LOTAÇÃO': '3ª SB', 'TELEFONE': '(81) 95555-0000' }], true);
    expect(previa.avisos.some((a: string) => a.includes('ANDRADE (100301-1)') && a.includes('3ª SB') && a.includes('Alterar situação'))).toBe(true);
    expect((await rastreio('100301-1')).map((r) => r.sigla)).toEqual(['1ª SB']);
  });

  it('a lotação do militar novo precisa ser da unidade da importação ou de baixo', async () => {
    const r = await enviar([NOVO('100330-0', 'OUTRASECAO', { 'LOTAÇÃO': '2ª SB' })], { quem: 'admin', u: secao1 });
    const previa = await r.json();
    expect(previa.problemas).toEqual([expect.objectContaining({ mensagem: 'Militar novo sem lotação: não foi criado.' })]);
    expect(previa.ignoradas).toEqual([expect.objectContaining({ coluna: 'LOTAÇÃO', motivo: expect.stringContaining('"2ª SB"') })]);
  });

  it('planilha sem a coluna MATRÍCULA é problema e nada é gravado', async () => {
    const previa = await importar([{ 'TELEFONE': '1' }], true, ['TELEFONE']);
    expect(previa.problemas).toEqual([expect.objectContaining({ mensagem: 'Falta a coluna MATRÍCULA.' })]);
    expect(previa.gravados).toBe(0);
  });
});

describe('quem pode importar o Pecúlio', () => {
  it('o escalante da 1ª SB importa para a 1ª SB (a hierarquia dá o Pecúlio da seção, 6.93.1), e para o 2º GB é 403, na prévia, na confirmação e no modelo, sem gravar nada', async () => {
    const antes = await auditoria();
    expect((await enviar([ANDRADE], { quem: 'escalante', u: secao1 })).status).toBe(200);
    expect((await api.pedir('escalante', 'GET', modelo(secao1))).status).toBe(200);
    expect(await auditoria()).toBe(antes);
    expect((await enviar([ANDRADE], { quem: 'escalante' })).status).toBe(403);
    expect((await enviar([ANDRADE], { quem: 'escalante', confirmar: true })).status).toBe(403);
    expect((await api.pedir('escalante', 'GET', modelo(api.ids.gb))).status).toBe(403);
    expect((await enviar([ANDRADE], { quem: 'semPapel', u: secao1 })).status).toBe(403);
    expect(await auditoria()).toBe(antes);
  });

  it('o gestor do 2º GB e o administrador importam', async () => {
    expect((await enviar([ANDRADE], { quem: 'gestorGb' })).status).toBe(200);
    expect((await enviar([ANDRADE], { quem: 'admin' })).status).toBe(200);
    expect((await enviar([ANDRADE], { quem: 'gestorGb', u: secao1 })).status).toBe(200);
  });
});

describe('os dados da escala, o quadro e a situação na planilha do Pecúlio (Task 2)', () => {
  it('militar novo sem essas colunas: Pronto, sem equipe, situação padrão, não motorista, sem CNH, não voluntário', async () => {
    await importar([NOVO('100401-1', 'PADRAO')], true);
    expect(await militar('100401-1')).toMatchObject({ motorista: false, cnh: [], voluntario_pjes: false });
    expect(await rastreio('100401-1')).toEqual([expect.objectContaining({ jornada: 'pronto', equipe: null, situacao: 'Ativa', quadro: 'QBMG' })]);
  });

  it('um 2º TEN novo com QUADRO = QOA nasce no QOA; sem a coluna, nasce sem quadro', async () => {
    await importar([NOVO('100402-2', 'TENQOA', { 'POSTO/GRAD': '2º TEN', 'QUADRO': 'qoa' }), NOVO('100403-3', 'TENSEM', { 'POSTO/GRAD': '2º TEN' })], true);
    expect((await rastreio('100402-2'))[0]!.quadro).toBe('QOA');
    expect((await rastreio('100403-3'))[0]!.quadro).toBeNull();
  });

  it('QUADRO que não tem o posto, ou que não existe, é ignorado com o motivo e os quadros que servem', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100401-1', 'QUADRO': 'QOC' }, { 'MATRÍCULA': '100402-2', 'QUADRO': 'QXX' }]);
    expect(previa.ignoradas.map((i: Ignorada) => [i.chave, i.motivo])).toEqual([
      ['100401-1', 'O quadro QOC não tem o posto SD. Use um destes: QBMG.'],
      ['100402-2', 'Quadro "QXX" não existe. Use um destes: QOA, QOC.'],
    ]);
  });

  it('QUADRO que serve muda o período aberto a partir de hoje', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100403-3', 'QUADRO': 'QOC' }], true);
    expect(previa.alterados[0].mudancas).toEqual(['quadro: sem quadro → QOC']);
    expect((await rastreio('100403-3')).at(-1)).toMatchObject({ quadro: 'QOC', ate: null });
  });

  it('SITUAÇÃO pelo nome, sem diferenciar maiúsculas nem acentos; outra coisa é ignorada com a lista', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100401-1', 'SITUAÇÃO': 'RESERVA' }, { 'MATRÍCULA': '100402-2', 'SITUAÇÃO': 'Ferias' }], true);
    expect(previa.ignoradas).toEqual([expect.objectContaining({ chave: '100402-2', coluna: 'SITUAÇÃO', motivo: expect.stringContaining('Use uma destas: Adido, Agregado, Ativa') })]);
    expect((await rastreio('100401-1')).at(-1)).toMatchObject({ situacao: 'Reserva', ate: null });
  });

  it('JORNADA e EQUIPE: a equipe é a do cadastro (a Bravo, pela posição, mesmo escrita "bravo"); a importação não cria equipe (6.64)', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100402-2', 'JORNADA': 'pronto', 'EQUIPE': 'bravo' }, { 'MATRÍCULA': '100403-3', 'JORNADA': 'XX' }], true);
    expect(previa.avisos.some((a: string) => a.startsWith('Equipes novas'))).toBe(false);
    expect(previa.ignoradas).toEqual([expect.objectContaining({ chave: '100403-3', coluna: 'JORNADA', motivo: 'Use PRONTO ou ADM.' })]);
    expect((await rastreio('100402-2')).at(-1)).toMatchObject({ equipe: 'Bravo', jornada: 'pronto' });
    // nenhuma equipe nova na seção: as da corporação bastam
    expect((await api.banco.query<{ n: number }>('select count(*)::int as n from equipe where unidade_id = $1', [secao1])).rows[0]!.n).toBe(0);
  });

  it('equipe que não combina com a jornada, a Externa e um nome que não existe viram aviso; a linha grava o resto e não grava a equipe (Review Focus 5); passar para ADM tira a equipe do Pronto', async () => {
    const frase = (nome: string) => `A equipe '${nome}' não existe ou não combina com a jornada; a equipe não foi gravada.`;
    const previa = await importar([{ 'MATRÍCULA': '100402-2', 'JORNADA': 'ADM', 'EQUIPE': 'BRAVO' }], true);
    expect(previa.avisos.some((a: string) => a.includes(frase('BRAVO')))).toBe(true);
    expect(previa.alterados[0].mudancas).toEqual(['jornada: Pronto → ADM', 'equipe: Bravo → sem equipe']);
    expect((await rastreio('100402-2')).at(-1)).toMatchObject({ jornada: 'adm', equipe: null });
    // quem já é ADM: a equipe do Pronto, a Externa e o nome que não existe viram aviso e nada muda na equipe
    for (const nome of ['BRAVO', 'EXTERNA', 'INEXISTENTE']) {
      const p = await importar([{ 'MATRÍCULA': '100402-2', 'EQUIPE': nome }], true);
      expect(p.avisos.some((a: string) => a.includes(frase(nome))), nome).toBe(true);
      expect(p.alterados, nome).toEqual([]);
    }
    // a equipe do ADM, essa vale (e a equipe é opcional no ADM)
    const adm = await importar([{ 'MATRÍCULA': '100402-2', 'EQUIPE': 'adm' }], true);
    expect(adm.alterados[0].mudancas).toEqual(['equipe: sem equipe → ADM']);
    expect((await rastreio('100402-2')).at(-1)).toMatchObject({ jornada: 'adm', equipe: 'ADM' });
  });

  it('MOTORISTA e VOLUNTÁRIO PJES: SIM, S, X, 1 / NÃO, NAO, N, 0; outra coisa é ignorada', async () => {
    const previa = await importar([
      { 'MATRÍCULA': '100401-1', 'MOTORISTA': 'x', 'VOLUNTÁRIO PJES': '1' },
      { 'MATRÍCULA': '100402-2', 'MOTORISTA': 'nao', 'VOLUNTÁRIO PJES': 'talvez' },
    ], true);
    expect(previa.ignoradas).toEqual([expect.objectContaining({ chave: '100402-2', coluna: 'VOLUNTÁRIO PJES', motivo: 'Use SIM ou NÃO.' })]);
    expect(await militar('100401-1')).toMatchObject({ motorista: true, voluntario_pjes: true });
    expect(await militar('100402-2')).toMatchObject({ motorista: false });
  });

  it('FUNÇÃO pelo nome do catálogo (sem diferenciar maiúsculas nem acentos); a que não existe ou está desativada é ignorada com a lista (6.15)', async () => {
    const previa = await importar([
      { 'MATRÍCULA': '100401-1', 'FUNÇÃO': 'CHEFE DE SECAO' },
      { 'MATRÍCULA': '100402-2', 'FUNÇÃO': 'Função antiga' },
      { 'MATRÍCULA': '100403-3', 'FUNÇÃO': 'Cozinheiro' },
    ], true);
    expect(previa.ignoradas).toEqual([
      expect.objectContaining({ chave: '100402-2', coluna: 'FUNÇÃO', motivo: 'Função "Função antiga" não existe ou está desativada. Use uma destas: Chefe de seção, Motorista de viatura.' }),
      expect.objectContaining({ chave: '100403-3', coluna: 'FUNÇÃO' }),
    ]);
    expect(previa.alterados.find((a: { chave: string }) => a.chave === '100401-1').mudancas).toEqual(['função: vazia → Chefe de seção']);
    const funcao = async (m: string) => (await api.banco.query<{ nome: string | null }>('select f.nome from militar x left join funcao_militar f on f.id = x.funcao_militar_id where x.matricula = $1', [m])).rows[0]!.nome;
    expect(await funcao('100401-1')).toBe('Chefe de seção');
    expect(await funcao('100402-2')).toBeNull();
    expect(await funcao('100403-3')).toBeNull();
  });

  it('FUNÇÃO vazia não tira a função do militar, e repetir a mesma função não muda nada (6.15)', async () => {
    const igual = await importar([{ 'MATRÍCULA': '100401-1', 'FUNÇÃO': 'Chefe de seção' }, { 'MATRÍCULA': '100402-2' }]);
    expect(igual).toMatchObject({ alterados: [], iguais: 2, ignoradas: [] });
    await importar([{ 'MATRÍCULA': '100401-1', 'FUNÇÃO': '', 'TELEFONE': '(81) 97777-0001' }], true);
    const f = (await api.banco.query<{ nome: string | null }>("select f.nome from militar x left join funcao_militar f on f.id = x.funcao_militar_id where x.matricula = '100401-1'")).rows[0]!.nome;
    expect(f).toBe('Chefe de seção');
  });

  it('ABONO DE PERMANÊNCIA: SIM e NÃO; vazio não altera; outra coisa é ignorada (6.15)', async () => {
    const previa = await importar([
      { 'MATRÍCULA': '100401-1', 'ABONO DE PERMANÊNCIA': 'sim' },
      { 'MATRÍCULA': '100402-2', 'ABONO DE PERMANÊNCIA': 'talvez' },
    ], true);
    expect(previa.ignoradas).toEqual([expect.objectContaining({ chave: '100402-2', coluna: 'ABONO DE PERMANÊNCIA', motivo: 'Use SIM ou NÃO.' })]);
    expect(previa.alterados.find((a: { chave: string }) => a.chave === '100401-1').mudancas).toEqual(['abono de permanência: não → sim']);
    const abono = async (m: string) => (await api.banco.query<{ abono_permanencia: boolean }>('select abono_permanencia from militar where matricula = $1', [m])).rows[0]!.abono_permanencia;
    expect(await abono('100401-1')).toBe(true);
    expect(await abono('100402-2')).toBe(false);
    await importar([{ 'MATRÍCULA': '100401-1', 'ABONO DE PERMANÊNCIA': 'NÃO' }], true);
    expect(await abono('100401-1')).toBe(false);
  });

  it('militar novo já entra com a função e o abono da linha (6.15)', async () => {
    await importar([NOVO('100440-0', 'COMFUNCAO', { 'FUNÇÃO': 'Motorista de viatura', 'ABONO DE PERMANÊNCIA': 'SIM' })], true);
    expect((await api.banco.query<{ nome: string; abono_permanencia: boolean }>("select f.nome, x.abono_permanencia from militar x join funcao_militar f on f.id = x.funcao_militar_id where x.matricula = '100440-0'")).rows[0]).toEqual({ nome: 'Motorista de viatura', abono_permanencia: true });
  });

  it('CNH: as letras juntas; uma letra que não é categoria faz a célula inteira ser ignorada', async () => {
    const previa = await importar([{ 'MATRÍCULA': '100401-1', 'CNH': 'da' }, { 'MATRÍCULA': '100402-2', 'CNH': 'AZ' }], true);
    expect(previa.ignoradas).toEqual([expect.objectContaining({ chave: '100402-2', coluna: 'CNH' })]);
    expect(await militar('100401-1')).toMatchObject({ cnh: ['A', 'D'] });
    expect(await militar('100402-2')).toMatchObject({ cnh: [] });
  });

  it('quatro mudanças de rastreio na mesma linha geram um período novo só, a partir de hoje', async () => {
    await importar([NOVO('100405-5', 'QUATRO')], true);
    // o período do militar novo começa no dia 1 do mês: para o teste, ele passa a ter começado antes de hoje
    await api.banco.query("update rastreio set desde = date '2020-01-01' where militar_id = (select id from militar where matricula = '100405-5')");
    await importar([{ 'MATRÍCULA': '100405-5', 'QUADRO': 'QBMG', 'SITUAÇÃO': 'Reserva', 'JORNADA': 'PRONTO', 'EQUIPE': 'ALFA' }], true);
    const r = await rastreio('100405-5');
    expect(r).toHaveLength(2);
    expect(r[1]).toMatchObject({ situacao: 'Reserva', equipe: 'Alfa', jornada: 'pronto', quadro: 'QBMG', desde: hoje, ate: null });
  });

  it('a planilha de 20 colunas de antes desta entrega importa sem tocar em equipe, jornada, motorista, CNH e voluntário PJES (Review Focus 1)', async () => {
    const antes = await militar('100405-5');
    const periodos = await rastreio('100405-5');
    await api.banco.query("update militar set motorista = true, cnh = '{D}', voluntario_pjes = true where matricula = '100405-5'");
    const previa = await importar([{ 'MATRÍCULA': '100405-5', 'POSTO/GRAD': 'SD', 'NOME COMPLETO': 'Quatro de Tal Novo', 'NOME DE GUERRA': 'QUATRO', 'LOTAÇÃO': '1ª SB' }], true, CAB_DE_20);
    expect(previa.alterados[0].mudancas).toEqual(['nome completo: QUATRO de Tal → Quatro de Tal Novo']);
    expect(await militar('100405-5')).toMatchObject({ motorista: true, cnh: ['D'], voluntario_pjes: true, nome_completo: 'Quatro de Tal Novo' });
    expect(await rastreio('100405-5')).toEqual(periodos);
    void antes;
  });

  it('quem está no ADM com equipe (pela ficha) não perde a equipe numa planilha sem a coluna JORNADA (achado da revisão final)', async () => {
    await importar([NOVO('100430-0', 'ADMCOMEQUIPE')], true);
    const equipe = await equipePadrao(api.banco, 'ADM');
    await api.banco.query("update rastreio set jornada = 'adm', equipe_id = $2 where militar_id = (select id from militar where matricula = $1)", ['100430-0', equipe]);
    const periodos = await rastreio('100430-0');
    const previa = await importar([{ 'MATRÍCULA': '100430-0', 'TELEFONE': '(81) 94444-0000' }], true, ['MATRÍCULA', 'TELEFONE']);
    expect(previa.alterados[0].mudancas).toEqual(['telefone: vazio → (81) 94444-0000']);
    expect(await rastreio('100430-0')).toEqual(periodos);
  });

  it('o período aberto em outra seção só muda com nível de acesso acima dela: sem ele, as células do rastreio são ignoradas (achado da revisão final)', async () => {
    const raiz = (await api.banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
    const outroGb = (await api.banco.query<{ id: string }>("insert into unidade (tipo, sigla, nome, mae_id, desde) values ('grupamento', '9º GB', 'Nono Grupamento', $1, '2020-01-01') returning id", [raiz])).rows[0]!.id;
    const secaoDeFora = (await api.banco.query<{ id: string }>("insert into unidade (tipo, sigla, nome, mae_id, desde) values ('secao', '1ª SB/9', 'Seção do 9º GB', $1, '2020-01-01') returning id", [outroGb])).rows[0]!.id;
    await importar([NOVO('100431-1', 'TRANSFERIDO')], true);
    // lotado na 1ª SB neste mês, com a transferência para fora do 2º GB já marcada (o período aberto é o de lá)
    const id = (await militar('100431-1'))!.id;
    await api.banco.query("update rastreio set ate = $2::date + interval '40 days' where militar_id = $1", [id, hoje]);
    await api.banco.query("insert into rastreio (militar_id, unidade_id, jornada, desde) values ($1, $2, 'pronto', $3::date + interval '41 days')", [id, secaoDeFora, hoje]);
    const periodos = await rastreio('100431-1');
    const previa = await importar([{ 'MATRÍCULA': '100431-1', 'JORNADA': 'ADM', 'TELEFONE': '(81) 93333-0000' }], true);
    expect(previa.ignoradas).toEqual([expect.objectContaining({ coluna: 'JORNADA', motivo: expect.stringContaining('1ª SB/9') })]);
    expect(await rastreio('100431-1')).toEqual(periodos);
    expect(await militar('100431-1')).toMatchObject({ telefone: '(81) 93333-0000' });
  });

  it('importar duas vezes a mesma planilha completa: na segunda, tudo cai em iguais e nenhum período novo é aberto', async () => {
    const linha = NOVO('100410-0', 'COMPLETO', { 'QUADRO': 'QBMG', 'SITUAÇÃO': 'Ativa', 'JORNADA': 'PRONTO', 'EQUIPE': 'ALFA', 'MOTORISTA': 'SIM', 'CNH': 'D', 'VOLUNTÁRIO PJES': 'NÃO' });
    await importar([linha], true);
    const periodos = await rastreio('100410-0');
    expect(await importar([linha])).toMatchObject({ novos: [], alterados: [], iguais: 1, ignoradas: [] });
    await importar([linha], true);
    expect(await rastreio('100410-0')).toEqual(periodos);
  });

  it('trocar o posto pela planilha leva o quadro junto, como na ficha', async () => {
    await importar([NOVO('100420-0', 'MAJOR', { 'POSTO/GRAD': 'MAJ', 'QUADRO': 'QOA' })], true);
    await importar([{ 'MATRÍCULA': '100420-0', 'POSTO/GRAD': 'CEL' }], true);
    expect((await rastreio('100420-0')).at(-1)!.quadro).toBe('QOC');
  });
});

describe('o militar com lotação só no futuro, de outra árvore (6.16, Task 4, item 11)', () => {
  it('a mensagem diz "tem lotação marcada na X a partir de dd/mm/aaaa", e não "está lotado na X"', async () => {
    const raiz = (await api.banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
    const outroGb = (await api.banco.query<{ id: string }>("insert into unidade (tipo, sigla, nome, mae_id, desde) values ('grupamento', '8º GB', 'Oitavo Grupamento', $1, '2020-01-01') returning id", [raiz])).rows[0]!.id;
    const secaoFutura = (await api.banco.query<{ id: string }>("insert into unidade (tipo, sigla, nome, mae_id, desde) values ('secao', '1ª SB/8', 'Seção do 8º GB', $1, '2020-01-01') returning id", [outroGb])).rows[0]!.id;
    const id = (await api.banco.query<{ id: string }>("insert into militar (matricula, posto_grad_id, nome_guerra) values ('100450-0', (select id from posto_grad order by ordem limit 1), 'FUTURO') returning id")).rows[0]!.id;
    const desde = (await api.banco.query<{ d: string }>("select to_char(date_trunc('month', current_date) + interval '2 months', 'YYYY-MM-DD') as d")).rows[0]!.d;
    await api.banco.query("insert into rastreio (militar_id, unidade_id, jornada, desde) values ($1, $2, 'adm', $3)", [id, secaoFutura, desde]);
    const previa = await importar([{ 'MATRÍCULA': '100450-0', 'TELEFONE': '(81) 95555-0000' }]);
    const brasil = `${desde.slice(8, 10)}/${desde.slice(5, 7)}/${desde.slice(0, 4)}`;
    expect(previa.problemas).toEqual([expect.objectContaining({ mensagem: expect.stringContaining(`tem lotação marcada na 1ª SB/8 a partir de ${brasil}`) })]);
    expect(JSON.stringify(previa.problemas)).not.toContain('está lotado');
  });
});

describe('a coluna opcional E-MAIL PESSOAL (item 23 da 6.18)', () => {
  const CAB_PESSOAL = [...CAB, 'E-MAIL PESSOAL'];
  const pessoal = async (m: string) => (await api.banco.query<{ email_pessoal: string | null }>('select email_pessoal from militar where matricula = $1', [m])).rows[0]!.email_pessoal;

  it('grava o e-mail pessoal do militar novo e o de quem já existe, de qualquer domínio, e a prévia mostra a mudança', async () => {
    const previa = await importar([NOVO('100390-0', 'PESSOAL', { 'E-MAIL PESSOAL': 'Pessoal.Teste@gmail.com' })], false, CAB_PESSOAL);
    expect(previa.problemas).toEqual([]);
    await importar([NOVO('100390-0', 'PESSOAL', { 'E-MAIL PESSOAL': 'Pessoal.Teste@gmail.com' })], true, CAB_PESSOAL);
    expect(await pessoal('100390-0')).toBe('Pessoal.Teste@gmail.com');
    const troca = await importar([{ 'MATRÍCULA': '100390-0', 'E-MAIL PESSOAL': 'outro@exemplo.test' }], false, CAB_PESSOAL);
    expect(JSON.stringify(troca.alterados)).toContain('e-mail pessoal');
    await importar([{ 'MATRÍCULA': '100390-0', 'E-MAIL PESSOAL': 'outro@exemplo.test' }], true, CAB_PESSOAL);
    expect(await pessoal('100390-0')).toBe('outro@exemplo.test');
    // célula vazia não mexe
    await importar([{ 'MATRÍCULA': '100390-0', 'TELEFONE': '(81) 98888-0000' }], true, CAB_PESSOAL);
    expect(await pessoal('100390-0')).toBe('outro@exemplo.test');
  });

  it('um e-mail malformado, ou o institucional de alguém, é ignorado com o motivo, e as outras células da linha valem', async () => {
    await importar([NOVO('100391-1', 'DONO', { 'E-MAIL': 'dono.da.sigla@bombeiros.pe.gov.br' })], true, CAB_PESSOAL);
    const previa = await importar([
      NOVO('100392-2', 'MALFORMADO', { 'E-MAIL PESSOAL': 'sem-arroba' }),
      NOVO('100393-3', 'INSTITUCIONAL', { 'E-MAIL PESSOAL': 'DONO.da.sigla@bombeiros.pe.gov.br' }),
    ], false, CAB_PESSOAL);
    expect(previa.ignoradas).toEqual(expect.arrayContaining([
      { linha: 2, chave: '100392-2', coluna: 'E-MAIL PESSOAL', motivo: 'Use um e-mail válido.' },
      { linha: 3, chave: '100393-3', coluna: 'E-MAIL PESSOAL', motivo: 'Este é um e-mail institucional: use outro, pessoal.' },
    ]));
    expect(previa.novos.map((n: { chave: string }) => n.chave)).toEqual(expect.arrayContaining(['100392-2', '100393-3']));
  });
});

// 6.105: a planilha é contrato: o cabeçalho é VOLUNTÁRIO PJES, e o antigo não é aceito (quem envia se adapta)
describe('o cabeçalho antigo do voluntário (6.105)', () => {
  it('a coluna VOLUNTÁRIO JES não é reconhecida', async () => {
    const cab = CAB.map((c) => (c === 'VOLUNTÁRIO PJES' ? 'VOLUNTÁRIO JES' : c));
    await importar([NOVO('100488-8', 'CABANTIGO', { 'VOLUNTÁRIO JES': 'SIM' })], true, cab);
    expect(await militar('100488-8')).toMatchObject({ nome_guerra: 'CABANTIGO', voluntario_pjes: false });
  });
});
