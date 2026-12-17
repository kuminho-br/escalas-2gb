import type { Cota, PedidoDeExportacaoDasCotas } from 'contratos';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sobrasDoMesAnterior } from '../src/cadastros/cota-do-servico.ts';
import { exportarCotas } from '../src/cadastros/exportar-cotas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.179: a planilha das cotas do mês (POST /api/unidades/:u/cotas/exportar). Cenário fictício (D7), dezembro de 2026, na 1ª SB: a cota do PJES (prioridade 1) com turnos de 12 h (de dia e de noite)
// e de 24 h, e a cota da diária (prioridade 2). Todo militar criado aqui leva a marca `de_teste`.
fixarHoje('2026-12-05');
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
let api: ApiDeTeste;
let sb1: string;
let sb2: string;
let pjes: string;
let diaria: string;
let semCota: string;
let cotaDoPjes: Cota & { id: string };
let cotaDaDiaria: Cota & { id: string };
const turno: Record<string, string> = {};
const militar: Record<string, string> = {};
const ROTA = () => `/api/unidades/${sb1}/cotas/exportar`;

let seq = 0;
async function criarMilitar(nome: string, o: { posto: string; antiguidade: number; unidade: string; cpf?: string }) {
  seq++;
  const posto = (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [o.posto])).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', {
    matricula: `10${String(9100 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, nome_completo: `Fulano ${nome}`, antiguidade: o.antiguidade, de_teste: true, ...(o.cpf ? { cpf: o.cpf } : {}),
  });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: o.unidade, jornada: 'pronto', desde: '2026-01-01' });
}
/** A alocação no serviço da cota, sem escala (o serviço de cota pode ser lançado assim, 6.106). */
const alocar = (nome: string, servicoId: string, t: string, data: string, unidade = sb1) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: null, unidade_id: unidade, servico_id: servicoId, turno_id: turno[t], data, origem: 'manual' });

const exportar = (quem: Quem, corpo: Partial<PedidoDeExportacaoDasCotas> & { colunas: string[] }) =>
  api.pedir(quem, 'POST', ROTA(), { mes: MES, forma: 'servico', servicoIds: [pjes, diaria], ...corpo });
/** O arquivo lido como uma lista de linhas { rótulo: texto }; a aba e o cabeçalho vão junto. */
async function lerArquivo(r: Response) {
  expect(r.status, await r.clone().text().catch(() => '')).toBe(200);
  return lerPlanilha(await r.arrayBuffer());
}
async function lerPlanilha(arquivo: ArrayBuffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(arquivo);
  const ws = wb.getWorksheet('COTAS')!;
  expect(ws).toBeTruthy();
  const cab = (ws.getRow(1).values as unknown[]).slice(1).map(String);
  const linhas: Record<string, string>[] = [];
  ws.eachRow((row, i) => {
    if (i === 1) return;
    linhas.push(Object.fromEntries(cab.map((c, k) => [c, row.getCell(k + 1).text])));
  });
  return { cab, linhas, ws };
}
const cotaDe = async (servicoId: string, prioridade: number): Promise<Cota & { id: string }> => {
  const r = await api.pedir('escalante', 'POST', `/api/unidades/${sb1}/cotas`, { mes: MES, servicoId, quantidade: 40, prioridade });
  expect(r.status).toBe(201);
  return r.json();
};

beforeAll(async () => {
  api = await montarApi();
  sb1 = api.ids.secao;
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
  // dois postos só do teste: o TS-A é mais antigo que o TS-B
  await inserir(api.banco, 'posto_grad', { sigla: 'TS-A', nome: 'Posto teste A', ordem: 960 });
  await inserir(api.banco, 'posto_grad', { sigla: 'TS-B', nome: 'Posto teste B', ordem: 959 });
  pjes = await inserir(api.banco, 'servico', { unidade_id: sb1, nome: 'PJES Teste', tipo: 'pjes', cor: '#6E56A8', rotulo_impressao: 'PJ TESTE', sem_escala: true });
  diaria = await inserir(api.banco, 'servico', { unidade_id: sb1, nome: 'Diária Teste', tipo: 'diaria', cor: '#C08A1E', sem_escala: true });
  semCota = await inserir(api.banco, 'servico', { unidade_id: sb1, nome: 'Diária sem alocação', tipo: 'diaria', cor: '#3C5F9C', sem_escala: true });
  const t = async (chave: string, servicoId: string, letra: string, inicio: string, fim: string) => (turno[chave] = await inserir(api.banco, 'turno', { servico_id: servicoId, letra, inicio, fim }));
  await t('dia', pjes, 'A', '07:00', '19:00');
  await t('noite', pjes, 'B', '19:00', '07:00');
  await t('24h', pjes, 'C', '08:00', '08:00');
  await t('diaria', diaria, 'A', '07:00', '19:00');
  await t('vazia', semCota, 'A', '07:00', '19:00');
  cotaDoPjes = await cotaDe(pjes, 1);
  cotaDaDiaria = await cotaDe(diaria, 2);
  await cotaDe(semCota, 3);
  await criarMilitar('BRAVO', { posto: 'TS-A', antiguidade: 50, unidade: sb1 });
  await criarMilitar('ALFA', { posto: 'TS-B', antiguidade: 10, unidade: sb1, cpf: '52998224725' });
  await criarMilitar('DELTA', { posto: 'TS-B', antiguidade: 20, unidade: sb1 });
  await criarMilitar('CHARLIE', { posto: 'TS-B', antiguidade: 30, unidade: sb2, cpf: '11144477735' });
  await criarMilitar('ECO', { posto: 'TS-B', antiguidade: 40, unidade: sb1 });
  // o PJES: dia 10 de dia (BRAVO e ALFA), dia 10 de noite (ALFA), dia 11 (DELTA, em afastamento), dia 12 de 24 h (CHARLIE, de outra unidade) e dia 13 (DELTA, fora do afastamento)
  await alocar('ALFA', pjes, 'dia', dia(10));
  await alocar('BRAVO', pjes, 'dia', dia(10));
  await alocar('ALFA', pjes, 'noite', dia(10));
  await alocar('DELTA', pjes, 'dia', dia(11));
  await alocar('CHARLIE', pjes, '24h', dia(12));
  await alocar('DELTA', pjes, 'dia', dia(13));
  // a diária: ALFA no dia 10 e ECO no dia 14
  await alocar('ALFA', diaria, 'diaria', dia(10));
  await alocar('ECO', diaria, 'diaria', dia(14));
  // fora do mês: não entra
  await alocar('ECO', pjes, 'dia', '2026-11-30');
  const curso = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Curso'")).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: militar.DELTA, tipo_afastamento_id: curso, inicio: dia(11), fim: dia(11) });
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('o arquivo', () => {
  it('é uma planilha .xlsx de nome cotas-<mês>.xlsx, na aba COTAS, com o cabeçalho e uma linha por serviço prestado, a primeira coluna Nº de 1 a N', async () => {
    const r = await exportar('escalante', { colunas: ['NOME COMPLETO', 'SERVIÇO'] });
    expect(r.headers.get('Content-Type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(r.headers.get('Content-Disposition')).toBe('attachment; filename="cotas-2026-12.xlsx"');
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const { cab, linhas } = await lerArquivo(r);
    expect(cab).toEqual(['Nº', 'NOME COMPLETO', 'SERVIÇO']);
    expect(linhas.map((l) => l['Nº'])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
  });

  it('o número de linhas de cada cota é o das "Distribuídas" da tela (e a alocação de outro mês não entra)', async () => {
    const lista = (await (await api.pedir('escalante', 'GET', `/api/unidades/${sb1}/cotas?mes=${MES}`)).json()) as Cota[];
    const distribuidas = (id: string) => lista.find((x) => x.id === id)!.distribuidas;
    const { linhas } = await lerArquivo(await exportar('escalante', { colunas: ['SERVIÇO'] }));
    expect(linhas.filter((l) => l['SERVIÇO'] === 'PJES Teste')).toHaveLength(distribuidas(cotaDoPjes.id));
    expect(linhas.filter((l) => l['SERVIÇO'] === 'Diária Teste')).toHaveLength(distribuidas(cotaDaDiaria.id));
    expect(distribuidas(cotaDoPjes.id)).toBe(6);
  });

  it('os campos pedidos saem na ordem dos grupos e dos campos, e não na ordem do pedido; a cota não marcada não entra', async () => {
    const r = await exportar('escalante', { servicoIds: [diaria], colunas: ['AFASTADO NO DIA', 'QT. COTAS', 'INÍCIO', 'SERVIÇO', 'NOME COMPLETO', 'MATRÍCULA', 'POSTO/GRAD'] });
    const { cab, linhas } = await lerArquivo(r);
    expect(cab).toEqual(['Nº', 'POSTO/GRAD', 'MATRÍCULA', 'NOME COMPLETO', 'SERVIÇO', 'INÍCIO', 'QT. COTAS', 'AFASTADO NO DIA']);
    expect(linhas.map((l) => l['SERVIÇO'])).toEqual(['Diária Teste', 'Diária Teste']);
  });

  it('a ordem das linhas: a prioridade da cota, depois a data e a hora, depois o posto, a antiguidade e o nome', async () => {
    const { linhas } = await lerArquivo(await exportar('escalante', { colunas: ['NOME COMPLETO', 'SERVIÇO', 'INÍCIO'] }));
    expect(linhas.map((l) => [l['SERVIÇO'], l['NOME COMPLETO'], l['INÍCIO']])).toEqual([
      ['PJES Teste', 'Fulano BRAVO', '10/12/2026 07:00'], // o posto mais antigo vem antes, no mesmo horário
      ['PJES Teste', 'Fulano ALFA', '10/12/2026 07:00'],
      ['PJES Teste', 'Fulano ALFA', '10/12/2026 19:00'],
      ['PJES Teste', 'Fulano DELTA', '11/12/2026 07:00'],
      ['PJES Teste', 'Fulano CHARLIE', '12/12/2026 08:00'],
      ['PJES Teste', 'Fulano DELTA', '13/12/2026 07:00'],
      ['Diária Teste', 'Fulano ALFA', '10/12/2026 07:00'],
      ['Diária Teste', 'Fulano ECO', '14/12/2026 07:00'],
    ]);
  });

  it('os rótulos do serviço, do turno e do dia: tipo, rótulo da impressão, letra, horas e data', async () => {
    const { linhas } = await lerArquivo(await exportar('escalante', { servicoIds: [pjes], colunas: ['TIPO DO SERVIÇO', 'RÓTULO DA IMPRESSÃO', 'TURNO', 'HORAS', 'DATA'] }));
    expect(linhas[0]).toMatchObject({ 'TIPO DO SERVIÇO': 'PJES', 'RÓTULO DA IMPRESSÃO': 'PJ TESTE', 'TURNO': 'A', 'HORAS': '12', 'DATA': '10/12/2026' });
    const diarias = await lerArquivo(await exportar('escalante', { servicoIds: [diaria], colunas: ['TIPO DO SERVIÇO', 'RÓTULO DA IMPRESSÃO'] }));
    expect(diarias.linhas[0]).toMatchObject({ 'TIPO DO SERVIÇO': 'DIÁRIA', 'RÓTULO DA IMPRESSÃO': '' });
  });

  it('sem nenhuma alocação nas cotas marcadas, a planilha sai só com o cabeçalho', async () => {
    const { cab, linhas } = await lerArquivo(await exportar('escalante', { servicoIds: [semCota], colunas: ['NOME COMPLETO', 'SERVIÇO'] }));
    expect(cab).toEqual(['Nº', 'NOME COMPLETO', 'SERVIÇO']);
    expect(linhas).toEqual([]);
  });
});

describe('a quantidade de cotas e o turno (Review Focus 1 e 2)', () => {
  it('Review Focus 1: o serviço de 24 h sai com QT. COTAS 2 e o de 12 h com 1, e o número de linhas continua o das distribuídas', async () => {
    const { linhas } = await lerArquivo(await exportar('escalante', { servicoIds: [pjes], colunas: ['NOME COMPLETO', 'HORAS', 'QT. COTAS'] }));
    expect(linhas).toHaveLength(6);
    expect(linhas.find((l) => l['NOME COMPLETO'] === 'Fulano CHARLIE')).toMatchObject({ 'HORAS': '24', 'QT. COTAS': '2' });
    expect(linhas.filter((l) => l['NOME COMPLETO'] !== 'Fulano CHARLIE').map((l) => [l['HORAS'], l['QT. COTAS']])).toEqual([['12', '1'], ['12', '1'], ['12', '1'], ['12', '1'], ['12', '1']]);
  });

  it('Review Focus 2: o turno das 19h às 07h do dia 10 sai de 10/12/2026 19:00 a 11/12/2026 07:00; o de 24 h termina no dia seguinte, na mesma hora', async () => {
    const { linhas } = await lerArquivo(await exportar('escalante', { servicoIds: [pjes], colunas: ['NOME COMPLETO', 'TURNO', 'INÍCIO', 'TÉRMINO'] }));
    expect(linhas.find((l) => l['TURNO'] === 'B')).toMatchObject({ 'INÍCIO': '10/12/2026 19:00', 'TÉRMINO': '11/12/2026 07:00' });
    expect(linhas.find((l) => l['TURNO'] === 'C')).toMatchObject({ 'INÍCIO': '12/12/2026 08:00', 'TÉRMINO': '13/12/2026 08:00' });
    expect(linhas.find((l) => l['NOME COMPLETO'] === 'Fulano BRAVO')).toMatchObject({ 'INÍCIO': '10/12/2026 07:00', 'TÉRMINO': '10/12/2026 19:00' });
  });
});

describe('o que a conta vê do militar (Review Focus 3)', () => {
  it('o escalante da 1ª SB leva o CPF de quem é da 1ª SB e não o de quem é de outra unidade; o gestor do GB leva os dois', async () => {
    const colunas = ['NOME COMPLETO', 'LOTAÇÃO', 'CPF'];
    const doEscalante = (await lerArquivo(await exportar('escalante', { servicoIds: [pjes], colunas }))).linhas;
    expect(doEscalante.find((l) => l['NOME COMPLETO'] === 'Fulano ALFA')).toMatchObject({ 'CPF': '52998224725', 'LOTAÇÃO': '1ª SB' });
    // a identificação (nome, lotação) sai; o CPF, que é da ficha completa, não
    expect(doEscalante.find((l) => l['NOME COMPLETO'] === 'Fulano CHARLIE')).toMatchObject({ 'CPF': '', 'LOTAÇÃO': '2ª SB' });
    const doGestor = (await lerArquivo(await exportar('gestorGb', { servicoIds: [pjes], colunas }))).linhas;
    expect(doGestor.find((l) => l['NOME COMPLETO'] === 'Fulano CHARLIE')).toMatchObject({ 'CPF': '11144477735' });
    expect(doGestor.find((l) => l['NOME COMPLETO'] === 'Fulano ALFA')).toMatchObject({ 'CPF': '52998224725' });
  });

  it('a lotação sai pela data do serviço: o militar que mudou de unidade aparece na unidade em que estava no dia', async () => {
    // o ECO foi para a 2ª SB no dia 12: o serviço do dia 14 já é de lá, e o de 30/11 (fora do mês) não entra. A mudança do rastreio é desfeita no fim, para não valer para os testes seguintes
    let periodoNovo: string | undefined;
    let doDia8: string | undefined;
    const original = (await api.banco.query<{ id: string }>('select id from rastreio where militar_id = $1 and ate is null', [militar.ECO])).rows[0]!.id;
    try {
      await api.banco.query('update rastreio set ate = $2 where militar_id = $1', [militar.ECO, dia(11)]);
      periodoNovo = await inserir(api.banco, 'rastreio', { militar_id: militar.ECO, unidade_id: sb2, jornada: 'pronto', desde: dia(12) });
      const { linhas } = await lerArquivo(await exportar('escalante', { servicoIds: [diaria], colunas: ['NOME COMPLETO', 'LOTAÇÃO'] }));
      expect(linhas.find((l) => l['NOME COMPLETO'] === 'Fulano ECO')).toMatchObject({ 'LOTAÇÃO': '2ª SB' });
      expect(linhas.find((l) => l['NOME COMPLETO'] === 'Fulano ALFA')).toMatchObject({ 'LOTAÇÃO': '1ª SB' });

      // com um serviço dele também no dia 8 (ainda na 1ª SB), a linha por serviço traz cada lotação, e a linha por militar traz a do último serviço do mês
      doDia8 = await alocar('ECO', diaria, 'diaria', dia(8));
      const porServico = (await lerArquivo(await exportar('escalante', { servicoIds: [diaria], colunas: ['NOME COMPLETO', 'LOTAÇÃO'] }))).linhas.filter((l) => l['NOME COMPLETO'] === 'Fulano ECO');
      expect(porServico.map((l) => l['LOTAÇÃO'])).toEqual(['1ª SB', '2ª SB']);
      const porMilitar = (await lerArquivo(await exportar('escalante', { servicoIds: [diaria], forma: 'militar', colunas: ['NOME COMPLETO', 'LOTAÇÃO', 'SERVIÇOS'] }))).linhas.filter((l) => l['NOME COMPLETO'] === 'Fulano ECO');
      expect(porMilitar).toEqual([expect.objectContaining({ 'LOTAÇÃO': '2ª SB', 'SERVIÇOS': '2' })]);
    } finally {
      if (doDia8) await api.banco.query('delete from alocacao where id = $1', [doDia8]);
      if (periodoNovo) await api.banco.query('delete from rastreio where id = $1', [periodoNovo]);
      await api.banco.query('update rastreio set ate = null where id = $1', [original]);
    }
  });
});

describe('o que a conta vê da ficha segue a lotação de hoje, e não a do dia do serviço (revisão final)', () => {
  it('quem saiu da unidade depois do serviço leva o CPF vazio para o escalante de antes, e quem chegou depois leva o CPF; a coluna LOTAÇÃO continua a do dia do serviço', async () => {
    const servicoNovo = await inserir(api.banco, 'servico', { unidade_id: sb1, nome: 'Diária da mudança', tipo: 'diaria', cor: '#3C5F9C', sem_escala: true });
    turno.mudanca = await inserir(api.banco, 'turno', { servico_id: servicoNovo, letra: 'A', inicio: '07:00', fim: '19:00' });
    const cotaNova = await cotaDe(servicoNovo, 9);
    // o MUDOU serviu na 1ª SB e foi para a 2ª SB em janeiro; o CHEGOU serviu como emprestado da 2ª SB e foi para a 1ª SB em dezembro
    await criarMilitar('MUDOU', { posto: 'TS-B', antiguidade: 60, unidade: sb1, cpf: '12345678909' });
    await criarMilitar('CHEGOU', { posto: 'TS-B', antiguidade: 70, unidade: sb2, cpf: '98765432100' });
    const periodos = async (nome: string) => (await api.banco.query<{ id: string }>('select id from rastreio where militar_id = $1 order by desde', [militar[nome]])).rows.map((r) => r.id);
    const [doMudou, doChegou] = [(await periodos('MUDOU'))[0]!, (await periodos('CHEGOU'))[0]!];
    const novos: string[] = [];
    const alocacoes: string[] = [];
    try {
      await api.banco.query('update rastreio set ate = $2 where id = $1', [doMudou, '2026-12-31']);
      novos.push(await inserir(api.banco, 'rastreio', { militar_id: militar.MUDOU, unidade_id: sb2, jornada: 'pronto', desde: '2027-01-01' }));
      await api.banco.query('update rastreio set ate = $2 where id = $1', [doChegou, '2026-12-19']);
      novos.push(await inserir(api.banco, 'rastreio', { militar_id: militar.CHEGOU, unidade_id: sb1, jornada: 'pronto', desde: '2026-12-20' }));
      alocacoes.push(await alocar('MUDOU', servicoNovo, 'mudanca', dia(10)), await alocar('CHEGOU', servicoNovo, 'mudanca', dia(10)));
      const pedido = { mes: MES, forma: 'servico' as const, servicoIds: [servicoNovo], colunas: ['NOME COMPLETO', 'LOTAÇÃO', 'CPF'] };
      // hoje é 15/01/2027: o MUDOU já é da 2ª SB, e o CHEGOU, da 1ª SB
      const deQuem = async (usuarioId: string) => {
        const r = await exportarCotas(api.banco, usuarioId, sb1, pedido, '2027-01-15');
        expect(r.ok).toBe(true);
        return (await lerPlanilha((r as { ok: true; arquivo: ArrayBuffer }).arquivo)).linhas;
      };
      const doEscalante = await deQuem(api.usuarios.escalante);
      expect(doEscalante.find((l) => l['NOME COMPLETO'] === 'Fulano MUDOU')).toMatchObject({ 'LOTAÇÃO': '1ª SB', 'CPF': '' });
      expect(doEscalante.find((l) => l['NOME COMPLETO'] === 'Fulano CHEGOU')).toMatchObject({ 'LOTAÇÃO': '2ª SB', 'CPF': '98765432100' });
      // o gestor do GB vê as duas unidades: os dois CPFs saem
      const doGestor = await deQuem(api.usuarios.gestorGb);
      expect(doGestor.map((l) => l['CPF']).sort()).toEqual(['12345678909', '98765432100']);
    } finally {
      // o rastreio volta ao de antes: os períodos novos saem e os dois originais voltam a abertos
      await api.banco.query('delete from alocacao where id = any($1::uuid[])', [alocacoes]);
      await api.banco.query('delete from rastreio where id = any($1::uuid[])', [novos]);
      await api.banco.query('update rastreio set ate = null where id = any($1::uuid[])', [[doMudou, doChegou]]);
      await api.banco.query('delete from cota where id = $1', [cotaNova.id]);
    }
  });
});

describe('a linha só da sobra (6.178)', () => {
  it('o serviço sem cota no mês e com sobra do mês anterior pode ser exportado: sai com as alocações dele no mês', async () => {
    // novembro: cota de 40 e nenhuma alocação, então dezembro (sem cota do serviço) recebe 40 de sobra
    const servicoNovo = await inserir(api.banco, 'servico', { unidade_id: sb1, nome: 'Diária da sobra', tipo: 'diaria', cor: '#3C5F9C', sem_escala: true });
    turno.sobra = await inserir(api.banco, 'turno', { servico_id: servicoNovo, letra: 'A', inicio: '07:00', fim: '19:00' });
    const r = await api.pedir('escalante', 'POST', `/api/unidades/${sb1}/cotas`, { mes: '2026-11', servicoId: servicoNovo, quantidade: 40, prioridade: 5 });
    expect(r.status).toBe(201);
    const novembro = (await r.json()) as Cota & { id: string };
    const alocacao = await alocar('ECO', servicoNovo, 'sobra', dia(14));
    try {
      const dezembro = (await (await api.pedir('escalante', 'GET', `/api/unidades/${sb1}/cotas?mes=${MES}`)).json()) as Cota[];
      expect(dezembro.find((c) => c.servicoId === servicoNovo)).toMatchObject({ id: null, quantidade: 0, sobra: { quantidade: 40, mes: '2026-11' } });
      const { linhas } = await lerArquivo(await exportar('escalante', { servicoIds: [servicoNovo], colunas: ['NOME COMPLETO', 'SERVIÇO', 'INÍCIO'] }));
      expect(linhas.map((l) => [l['SERVIÇO'], l['NOME COMPLETO'], l['INÍCIO']])).toEqual([['Diária da sobra', 'Fulano ECO', '14/12/2026 07:00']]);
      // um serviço que não tem cota nem sobra no mês continua recusado
      const semNada = await exportar('escalante', { servicoIds: [servicoNovo, '00000000-0000-4000-8000-000000000000'], colunas: ['SERVIÇO'] });
      expect(semNada.status).toBe(400);
      expect(((await semNada.json()) as { erro: string }).erro).toBe('Escolha cotas deste mês.');
    } finally {
      await api.banco.query('delete from alocacao where id = $1', [alocacao]);
      await api.banco.query('delete from cota where id = $1', [novembro.id]);
    }
  });
});

describe('o serviço mantido num afastamento (Review Focus 4)', () => {
  it('sai com AFASTADO NO DIA igual ao tipo; o mesmo militar num dia sem afastamento sai vazio', async () => {
    const { linhas } = await lerArquivo(await exportar('escalante', { servicoIds: [pjes], colunas: ['NOME COMPLETO', 'DATA', 'AFASTADO NO DIA'] }));
    const doDelta = linhas.filter((l) => l['NOME COMPLETO'] === 'Fulano DELTA');
    expect(doDelta.map((l) => [l['DATA'], l['AFASTADO NO DIA']])).toEqual([['11/12/2026', 'Curso'], ['13/12/2026', '']]);
    expect(linhas.filter((l) => l['NOME COMPLETO'] !== 'Fulano DELTA').every((l) => l['AFASTADO NO DIA'] === '')).toBe(true);
  });
});

describe('a linha por militar em cada cota (Review Focus 5)', () => {
  const colunas = ['NOME COMPLETO', 'SERVIÇO', 'TOTAL DE COTAS', 'SERVIÇOS'];

  it('uma linha por militar e por cota, com o total de cotas e a contagem de serviços; quem tirou PJES e diária fica com duas linhas', async () => {
    const { cab, linhas } = await lerArquivo(await exportar('escalante', { forma: 'militar', colunas }));
    expect(cab).toEqual(['Nº', 'NOME COMPLETO', 'SERVIÇO', 'TOTAL DE COTAS', 'SERVIÇOS']);
    // a ordem: a prioridade da cota, depois o posto, a antiguidade e o nome
    expect(linhas.map((l) => [l['SERVIÇO'], l['NOME COMPLETO'], l['TOTAL DE COTAS'], l['SERVIÇOS']])).toEqual([
      ['PJES Teste', 'Fulano BRAVO', '1', '1'],
      ['PJES Teste', 'Fulano ALFA', '2', '2'],
      ['PJES Teste', 'Fulano DELTA', '2', '2'],
      ['PJES Teste', 'Fulano CHARLIE', '2', '1'], // um serviço de 24 h: 2 cotas
      ['Diária Teste', 'Fulano ALFA', '1', '1'],
      ['Diária Teste', 'Fulano ECO', '1', '1'],
    ]);
    expect(linhas.map((l) => l['Nº'])).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('o total de cotas de uma cota é a soma da QT. COTAS das linhas por serviço dela', async () => {
    const porServico = (await lerArquivo(await exportar('escalante', { servicoIds: [pjes], colunas: ['NOME COMPLETO', 'QT. COTAS'] }))).linhas;
    const somaDoServico = porServico.reduce((s, l) => s + Number(l['QT. COTAS']), 0);
    const porMilitar = (await lerArquivo(await exportar('escalante', { servicoIds: [pjes], forma: 'militar', colunas: ['NOME COMPLETO', 'TOTAL DE COTAS'] }))).linhas;
    expect(porMilitar.reduce((s, l) => s + Number(l['TOTAL DE COTAS']), 0)).toBe(somaDoServico);
  });

  it('um campo de Turno ou de Dia na linha por militar responde 400 com a frase; o de Soma na linha por serviço também', async () => {
    for (const campo of ['DATA', 'INÍCIO', 'TURNO', 'QT. COTAS', 'AFASTADO NO DIA']) {
      const r = await exportar('escalante', { forma: 'militar', colunas: ['NOME COMPLETO', campo] });
      expect([campo, r.status]).toEqual([campo, 400]);
      expect(((await r.json()) as { erro: string }).erro).toBe('Na linha por militar em cada cota, a data e o turno variam: saem o total de cotas e o número de serviços.');
    }
    const soma = await exportar('escalante', { forma: 'servico', colunas: ['NOME COMPLETO', 'TOTAL DE COTAS'] });
    expect(soma.status).toBe(400);
    expect(((await soma.json()) as { erro: string }).erro).toBe('O total de cotas e o número de serviços só saem na linha por militar em cada cota.');
  });
});

// 6.235: a terceira forma, "uma linha por militar em cada dia": a chave é o militar, o dia (o do início do serviço) e a cota; a QT. COTAS soma os serviços da chave
describe('a linha por militar em cada dia (6.235)', () => {
  const colunas = ['NOME COMPLETO', 'DATA', 'QT. COTAS', 'AFASTADO NO DIA'];
  const porDia = (corpo: Partial<PedidoDeExportacaoDasCotas> & { colunas: string[] }) => exportar('escalante', { forma: 'dia', ...corpo });

  it('Review Focus 1: dois serviços de 12 h da mesma cota no mesmo dia dão uma linha com QT. COTAS 2', async () => {
    const { cab, linhas } = await lerArquivo(await porDia({ servicoIds: [pjes], colunas }));
    expect(cab).toEqual(['Nº', 'NOME COMPLETO', 'DATA', 'QT. COTAS', 'AFASTADO NO DIA']);
    // o ALFA fez o turno A (07h) e o B (19h) no dia 10: uma linha só
    expect(linhas.filter((l) => l['NOME COMPLETO'] === 'Fulano ALFA')).toEqual([expect.objectContaining({ 'DATA': '10/12/2026', 'QT. COTAS': '2' })]);
    expect(linhas.filter((l) => l['NOME COMPLETO'] === 'Fulano BRAVO')).toEqual([expect.objectContaining({ 'DATA': '10/12/2026', 'QT. COTAS': '1' })]);
  });

  it('um serviço de 24 h dá uma linha com QT. COTAS 2', async () => {
    const { linhas } = await lerArquivo(await porDia({ servicoIds: [pjes], colunas }));
    expect(linhas.filter((l) => l['NOME COMPLETO'] === 'Fulano CHARLIE')).toEqual([expect.objectContaining({ 'DATA': '12/12/2026', 'QT. COTAS': '2' })]);
  });

  it('a soma da QT. COTAS das linhas por dia é a da linha por serviço prestado', async () => {
    const soma = (linhas: Record<string, string>[]) => linhas.reduce((s, l) => s + Number(l['QT. COTAS']), 0);
    const doDia = (await lerArquivo(await porDia({ servicoIds: [pjes, diaria], colunas: ['QT. COTAS'] }))).linhas;
    const doServico = (await lerArquivo(await exportar('escalante', { servicoIds: [pjes, diaria], colunas: ['QT. COTAS'] }))).linhas;
    expect(soma(doDia)).toBe(soma(doServico));
    expect(doDia.length).toBeLessThan(doServico.length);
  });

  it('Review Focus 2: JES e CPRH no mesmo dia saem em duas linhas, a da cota de maior prioridade primeiro (aqui, o PJES e a diária do ALFA no dia 10)', async () => {
    const { linhas } = await lerArquivo(await porDia({ colunas: ['NOME COMPLETO', 'SERVIÇO', 'DATA', 'QT. COTAS'] }));
    expect(linhas.filter((l) => l['NOME COMPLETO'] === 'Fulano ALFA').map((l) => [l['SERVIÇO'], l['DATA'], l['QT. COTAS']])).toEqual([
      ['PJES Teste', '10/12/2026', '2'],
      ['Diária Teste', '10/12/2026', '1'],
    ]);
    expect(linhas.map((l) => l['SERVIÇO'])).toEqual(['PJES Teste', 'PJES Teste', 'PJES Teste', 'PJES Teste', 'PJES Teste', 'Diária Teste', 'Diária Teste']);
  });

  it('Review Focus 3: o serviço das 20h às 08h conta no dia do início (a DATA é a da alocação)', async () => {
    const servicoNovo = await inserir(api.banco, 'servico', { unidade_id: sb1, nome: 'Diária da madrugada', tipo: 'diaria', cor: '#3C5F9C', sem_escala: true });
    turno.madrugada = await inserir(api.banco, 'turno', { servico_id: servicoNovo, letra: 'C', inicio: '20:00', fim: '08:00' });
    await cotaDe(servicoNovo, 8);
    try {
      await alocar('ECO', servicoNovo, 'madrugada', dia(10));
      const { linhas } = await lerArquivo(await porDia({ servicoIds: [servicoNovo], colunas }));
      expect(linhas).toEqual([expect.objectContaining({ 'NOME COMPLETO': 'Fulano ECO', 'DATA': '10/12/2026', 'QT. COTAS': '1' })]);
    } finally {
      await api.banco.query('delete from alocacao where servico_id = $1', [servicoNovo]);
      await api.banco.query('delete from cota where servico_id = $1', [servicoNovo]);
    }
  });

  it('a ordem dentro da cota é o militar (a antiguidade) e depois a data', async () => {
    // o ALFA ganha um serviço no dia 12: ALFA tem os dias 10 e 12, DELTA os dias 11 e 13 (e a ordem não é a da data)
    const extra = await alocar('ALFA', pjes, 'dia', dia(12));
    try {
      const { linhas } = await lerArquivo(await porDia({ servicoIds: [pjes], colunas }));
      expect(linhas.map((l) => [l['NOME COMPLETO'], l['DATA']])).toEqual([
        ['Fulano BRAVO', '10/12/2026'], // o posto mais antigo primeiro
        ['Fulano ALFA', '10/12/2026'],
        ['Fulano ALFA', '12/12/2026'],
        ['Fulano DELTA', '11/12/2026'],
        ['Fulano DELTA', '13/12/2026'],
        ['Fulano CHARLIE', '12/12/2026'],
      ]);
    } finally {
      await api.banco.query('delete from alocacao where id = $1', [extra]);
    }
  });

  it('Review Focus 4: AFASTADO NO DIA sai só na linha do dia do afastamento', async () => {
    const { linhas } = await lerArquivo(await porDia({ servicoIds: [pjes], colunas }));
    expect(linhas.filter((l) => l['NOME COMPLETO'] === 'Fulano DELTA').map((l) => [l['DATA'], l['AFASTADO NO DIA']])).toEqual([['11/12/2026', 'Curso'], ['13/12/2026', '']]);
    expect(linhas.filter((l) => l['NOME COMPLETO'] !== 'Fulano DELTA').every((l) => l['AFASTADO NO DIA'] === '')).toBe(true);
  });

  it('a ficha e o serviço da linha são os do primeiro serviço do dia: o SERVIÇO e a lotação aparecem uma vez', async () => {
    const { linhas } = await lerArquivo(await porDia({ servicoIds: [pjes], colunas: ['NOME COMPLETO', 'LOTAÇÃO', 'SERVIÇO', 'DATA', 'QT. COTAS'] }));
    expect(linhas.find((l) => l['NOME COMPLETO'] === 'Fulano ALFA')).toMatchObject({ 'LOTAÇÃO': '1ª SB', 'SERVIÇO': 'PJES Teste', 'QT. COTAS': '2' });
  });

  it('recusa Turno e Soma na linha por dia (TURNO, INÍCIO, TÉRMINO, HORAS, TOTAL DE COTAS, SERVIÇOS), com a frase', async () => {
    for (const campo of ['TURNO', 'INÍCIO', 'TÉRMINO', 'HORAS', 'TOTAL DE COTAS', 'SERVIÇOS']) {
      const r = await porDia({ colunas: ['NOME COMPLETO', campo] });
      expect([campo, r.status]).toEqual([campo, 400]);
      expect(((await r.json()) as { erro: string }).erro).toBe('Na linha por militar em cada dia, o turno varia e as somas são do mês: saem a data e as cotas do dia.');
    }
  });

  it('as frases das outras duas formas dizem "em cada cota"', async () => {
    const militar = await exportar('escalante', { forma: 'militar', colunas: ['NOME COMPLETO', 'DATA'] });
    expect(((await militar.json()) as { erro: string }).erro).toBe('Na linha por militar em cada cota, a data e o turno variam: saem o total de cotas e o número de serviços.');
  });

  it('o limite conta as linhas já agrupadas: o PJES tem 6 serviços em 5 linhas (militar e dia)', async () => {
    const pedido = { mes: MES, forma: 'dia' as const, servicoIds: [pjes], colunas: ['NOME COMPLETO', 'DATA'] };
    const cabe = await exportarCotas(api.banco, api.usuarios.escalante, sb1, pedido, '2026-12-05', 5);
    expect(cabe.ok).toBe(true);
    expect(await exportarCotas(api.banco, api.usuarios.escalante, sb1, pedido, '2026-12-05', 4)).toEqual({ ok: false, status: 400, erro: 'Mais de 4 linhas. Marque menos cotas.' });
  });

  it('as camadas de visão valem: o CPF de quem é de outra unidade sai vazio para o escalante', async () => {
    const { linhas } = await lerArquivo(await porDia({ servicoIds: [pjes], colunas: ['NOME COMPLETO', 'LOTAÇÃO', 'CPF', 'DATA'] }));
    expect(linhas.find((l) => l['NOME COMPLETO'] === 'Fulano CHARLIE')).toMatchObject({ 'CPF': '', 'LOTAÇÃO': '2ª SB' });
    expect(linhas.find((l) => l['NOME COMPLETO'] === 'Fulano ALFA')).toMatchObject({ 'CPF': '52998224725' });
  });
});

// 6.179.1: duas cotas marcadas podem dar no mesmo serviço em vigor (uma no serviço de cima e outra na adaptação dele, 6.98.6). O serviço sai uma vez só, na cota do serviço mais adaptado: a planilha
// serve para pagar, e a linha repetida viraria pagamento em dobro.
describe('o serviço sai uma vez só, na cota do serviço adaptado (6.179.1)', () => {
  /** Um serviço de diária do GB, a adaptação dele pela 1ª SB (em vigor em dezembro), as cotas de dezembro dos dois e duas alocações de militares fictícios na adaptação; desfeito no fim. */
  async function comAdaptacao(teste: (c: { deCima: string; adaptada: string; cotaDeCima: Cota & { id: string } }) => Promise<void>, extra?: { sobraDeNovembro: boolean }) {
    let deCima: string | undefined;
    let adaptada: string | undefined;
    try {
      deCima = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'Diária do GB', tipo: 'diaria', cor: '#C08A1E', sem_escala: true });
      adaptada = await inserir(api.banco, 'servico', { unidade_id: sb1, nome: 'Diária adaptada', tipo: 'diaria', cor: '#C08A1E', sem_escala: true, adapta_id: deCima, adaptacao_desde: '2026-12-01' });
      turno.deCima = await inserir(api.banco, 'turno', { servico_id: deCima, letra: 'A', inicio: '07:00', fim: '19:00' });
      turno.adaptada = await inserir(api.banco, 'turno', { servico_id: adaptada, letra: 'A', inicio: '07:00', fim: '19:00' });
      if (extra?.sobraDeNovembro) {
        // novembro: cota de 40 no serviço de cima e nenhuma alocação, então dezembro recebe 40 de sobra no serviço em vigor (a adaptação)
        const r = await api.pedir('escalante', 'POST', `/api/unidades/${sb1}/cotas`, { mes: '2026-11', servicoId: deCima, quantidade: 40, prioridade: 1 });
        expect(r.status).toBe(201);
      }
      const cotaDeCima = await cotaDe(deCima, 1);
      // gravada direto: a API não aceita mais as duas cotas no mesmo serviço em vigor (6.178.1), e esta é a que já existia antes da regra (decisão B do plano)
      await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: sb1, servico_id: adaptada, quantidade: 40, prioridade: 3 });
      await alocar('ALFA', adaptada, 'adaptada', dia(15));
      await alocar('BRAVO', adaptada, 'adaptada', dia(16));
      await teste({ deCima, adaptada, cotaDeCima });
    } finally {
      // o que chegou a ser criado sai, mesmo quando a criação parou no meio
      const ids = [deCima, adaptada].filter((x): x is string => !!x);
      await api.banco.query('delete from alocacao where servico_id = any($1::uuid[])', [ids]);
      await api.banco.query('delete from cota where servico_id = any($1::uuid[])', [ids]);
      await api.banco.query('delete from turno where servico_id = any($1::uuid[])', [ids]);
      if (adaptada) await api.banco.query('delete from servico where id = $1', [adaptada]);
      if (deCima) await api.banco.query('delete from servico where id = $1', [deCima]);
    }
  }

  it('as duas cotas marcadas: cada serviço sai uma vez, na posição da cota da adaptação (prioridade 3) e não na da cota de cima (prioridade 1)', () =>
    comAdaptacao(async ({ deCima, adaptada }) => {
      const { linhas } = await lerArquivo(await exportar('escalante', { servicoIds: [deCima, diaria, adaptada], colunas: ['NOME COMPLETO', 'SERVIÇO'] }));
      expect(linhas.map((l) => [l['SERVIÇO'], l['NOME COMPLETO']])).toEqual([
        ['Diária Teste', 'Fulano ALFA'],
        ['Diária Teste', 'Fulano ECO'],
        ['Diária adaptada', 'Fulano ALFA'], // o dia 15
        ['Diária adaptada', 'Fulano BRAVO'], // o dia 16
      ]);
    }));

  it('na linha por militar, o total de cotas e os serviços contam o serviço uma vez', () =>
    comAdaptacao(async ({ deCima, adaptada }) => {
      const { linhas } = await lerArquivo(await exportar('escalante', { forma: 'militar', servicoIds: [deCima, adaptada], colunas: ['NOME COMPLETO', 'TOTAL DE COTAS', 'SERVIÇOS'] }));
      expect(linhas).toHaveLength(2);
      expect(linhas.filter((l) => l['NOME COMPLETO'] === 'Fulano ALFA')).toEqual([expect.objectContaining({ 'TOTAL DE COTAS': '1', 'SERVIÇOS': '1' })]);
      expect(linhas.filter((l) => l['NOME COMPLETO'] === 'Fulano BRAVO')).toEqual([expect.objectContaining({ 'TOTAL DE COTAS': '1', 'SERVIÇOS': '1' })]);
    }));

  it('só a cota do serviço de cima marcada: as linhas saem nela', () =>
    comAdaptacao(async ({ deCima }) => {
      const { linhas } = await lerArquivo(await exportar('escalante', { servicoIds: [deCima], colunas: ['NOME COMPLETO', 'SERVIÇO'] }));
      expect(linhas.map((l) => [l['SERVIÇO'], l['NOME COMPLETO']]).sort()).toEqual([['Diária adaptada', 'Fulano ALFA'], ['Diária adaptada', 'Fulano BRAVO']]);
    }));

  it('só a cota da adaptação marcada: as linhas saem nela', () =>
    comAdaptacao(async ({ adaptada }) => {
      const { linhas } = await lerArquivo(await exportar('escalante', { servicoIds: [adaptada], colunas: ['NOME COMPLETO', 'SERVIÇO'] }));
      expect(linhas.map((l) => [l['SERVIÇO'], l['NOME COMPLETO']]).sort()).toEqual([['Diária adaptada', 'Fulano ALFA'], ['Diária adaptada', 'Fulano BRAVO']]);
    }));

  it('Review Focus 5 (6.235): na linha por militar em cada dia, o serviço das duas cotas sai uma vez, na cota da adaptada', () =>
    comAdaptacao(async ({ deCima, adaptada }) => {
      const { linhas } = await lerArquivo(await exportar('escalante', { forma: 'dia', servicoIds: [deCima, adaptada], colunas: ['NOME COMPLETO', 'SERVIÇO', 'DATA', 'QT. COTAS'] }));
      expect(linhas.map((l) => [l['SERVIÇO'], l['NOME COMPLETO'], l['DATA'], l['QT. COTAS']])).toEqual([
        ['Diária adaptada', 'Fulano BRAVO', '16/12/2026', '1'], // o posto mais antigo primeiro
        ['Diária adaptada', 'Fulano ALFA', '15/12/2026', '1'],
      ]);
    }));

  it('o teto conta as linhas depois de tirar a repetição', () =>
    comAdaptacao(async ({ deCima, adaptada }) => {
      const pedido = { mes: MES, forma: 'servico' as const, servicoIds: [deCima, adaptada], colunas: ['NOME COMPLETO'] };
      const cabe = await exportarCotas(api.banco, api.usuarios.escalante, sb1, pedido, '2026-12-05', 2);
      expect(cabe.ok).toBe(true);
      expect(await exportarCotas(api.banco, api.usuarios.escalante, sb1, pedido, '2026-12-05', 1)).toEqual({ ok: false, status: 400, erro: 'Mais de 1 linhas. Marque menos cotas.' });
    }));

  it('com sobra do mês anterior no serviço em vigor, as duas cotas do mês marcadas dão cada serviço uma vez', () =>
    comAdaptacao(
      async ({ deCima, adaptada }) => {
        // a premissa: a sobra de novembro (40) existe e cai no serviço em vigor, a adaptação (um mapa por serviço em vigor: nunca uma linha só da sobra ao lado de uma cota do mês nele)
        expect((await sobrasDoMesAnterior(api.banco, sb1, MES)).get(adaptada)).toMatchObject({ quantidade: 40, mes: '2026-11' });
        const { linhas } = await lerArquivo(await exportar('escalante', { servicoIds: [deCima, adaptada], colunas: ['NOME COMPLETO', 'SERVIÇO'] }));
        expect(linhas.map((l) => [l['SERVIÇO'], l['NOME COMPLETO']])).toEqual([['Diária adaptada', 'Fulano ALFA'], ['Diária adaptada', 'Fulano BRAVO']]);
      },
      { sobraDeNovembro: true },
    ));
});

describe('o acesso e o pedido', () => {
  it('quem não lê a escala da unidade recebe 403; a unidade que não existe, 404', async () => {
    expect((await exportar('semPapel', { colunas: ['NOME COMPLETO'] })).status).toBe(403);
    const r = await api.pedir('escalante', 'POST', '/api/unidades/00000000-0000-4000-8000-000000000000/cotas/exportar', { mes: MES, forma: 'servico', servicoIds: [pjes], colunas: ['NOME COMPLETO'] });
    expect(r.status).toBe(404);
  });

  it('um serviço que não é de cota deste mês da unidade responde 400 com "Escolha cotas deste mês."', async () => {
    const ordinario = await inserir(api.banco, 'servico', { unidade_id: sb1, nome: 'Pronto de teste', tipo: 'ordinario', cor: '#2F8F5B' });
    for (const servicoIds of [[ordinario], [pjes, '00000000-0000-4000-8000-000000000000']]) {
      const r = await exportar('escalante', { servicoIds, colunas: ['NOME COMPLETO'] });
      expect([servicoIds.length, r.status]).toEqual([servicoIds.length, 400]);
      expect(((await r.json()) as { erro: string }).erro).toBe('Escolha cotas deste mês.');
    }
    // o mês pedido sem a cota e sem sobra: 400 também (janeiro de 2027 teria a sobra de dezembro — 6.178 —, e março não tem nem a de fevereiro, que não encadeia)
    const outroMes = await exportar('escalante', { mes: '2027-03', colunas: ['NOME COMPLETO'] });
    expect(outroMes.status).toBe(400);
    expect(((await outroMes.json()) as { erro: string }).erro).toBe('Escolha cotas deste mês.');
  });

  it('o corpo sem campo, sem cota ou com campo que não existe é recusado, com a frase de contratos', async () => {
    const semCampo = await exportar('escalante', { colunas: [] });
    expect(semCampo.status).toBe(400);
    expect(JSON.stringify(await semCampo.json())).toContain('Marque ao menos um campo.');
    const semCotas = await exportar('escalante', { servicoIds: [], colunas: ['SERVIÇO'] });
    expect(semCotas.status).toBe(400);
    expect(JSON.stringify(await semCotas.json())).toContain('Marque ao menos uma cota.');
    expect((await exportar('escalante', { colunas: ['CAMPO INVENTADO'] })).status).toBe(400);
  });

  it('acima do limite de linhas, a frase pede menos cotas (o limite é de 5.000; aqui reduzido para 3)', async () => {
    const r = await exportarCotas(api.banco, api.usuarios.escalante, sb1, { mes: MES, forma: 'servico', servicoIds: [pjes], colunas: ['NOME COMPLETO'] }, '2026-12-05', 3);
    expect(r).toEqual({ ok: false, status: 400, erro: 'Mais de 3 linhas. Marque menos cotas.' });
    const cabe = await exportarCotas(api.banco, api.usuarios.escalante, sb1, { mes: MES, forma: 'servico', servicoIds: [pjes], colunas: ['NOME COMPLETO'] }, '2026-12-05', 6);
    expect(cabe.ok).toBe(true);
  });
});

// 6.202: a unidade de cima leva na planilha as cotas das de baixo, com a coluna UNIDADE
describe('a planilha da unidade de cima (6.202)', () => {
  const daCima = (corpo: Record<string, unknown>) => api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/cotas/exportar`, { mes: MES, forma: 'servico', servicoIds: [], colunas: ['MATRÍCULA', 'SERVIÇO'], ...corpo });

  it('a coluna UNIDADE diz de quem é cada linha, e sem cota própria marcada vêm só as de baixo', async () => {
    const { cab, linhas } = await lerArquivo(await daCima({ abaixo: [{ unidadeId: sb1, servicoIds: [pjes, diaria] }] }));
    expect(cab.slice(0, 2)).toEqual(['Nº', 'UNIDADE']);
    expect(new Set(linhas.map((l) => l.UNIDADE))).toEqual(new Set(['1ª SB']));
    expect(linhas.length).toBeGreaterThan(1);
    // a numeração segue corrida
    expect(linhas.map((l) => l['Nº'])).toEqual(linhas.map((_, i) => String(i + 1)));
  });

  it('as de baixo saem na ordem dos números das siglas: a 2ª SB antes da 10ª SB (6.206)', async () => {
    const decima = await inserir(api.banco, 'unidade', { mae_id: api.ids.gb, sigla: '10ª SB', nome: '10ª Seção de Bombeiros', tipo: 'secao', desde: '2026-01-01' });
    const criados: string[] = [];
    try {
      const pedidas: { unidadeId: string; servicoIds: string[] }[] = [];
      for (const [unidadeId, nome] of [[decima, 'DEZ'], [sb2, 'DOIS']] as const) {
        const servico = await inserir(api.banco, 'servico', { unidade_id: unidadeId, nome: `Diária ${nome}`, tipo: 'diaria', cor: '#C08A1E', sem_escala: true });
        criados.push(servico);
        turno[nome] = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '07:00', fim: '19:00' });
        await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: unidadeId, servico_id: servico, quantidade: 2, prioridade: 1 });
        await criarMilitar(nome, { posto: 'TS-B', antiguidade: 60, unidade: unidadeId });
        await alocar(nome, servico, nome, dia(20), unidadeId);
        pedidas.push({ unidadeId, servicoIds: [servico] });
      }
      const { linhas } = await lerArquivo(await daCima({ abaixo: pedidas }));
      expect(linhas.map((l) => l.UNIDADE)).toEqual(['2ª SB', '10ª SB']);
    } finally {
      await api.banco.query('delete from alocacao where servico_id = any($1::uuid[])', [criados]);
      await api.banco.query('delete from cota where servico_id = any($1::uuid[])', [criados]);
    }
  });

  it('a exportação sem as de baixo segue sem a coluna UNIDADE', async () => {
    const { cab } = await lerArquivo(await exportar('escalante', { colunas: ['MATRÍCULA', 'SERVIÇO'] }));
    expect(cab).not.toContain('UNIDADE');
  });

  it('recusa a unidade que não é de baixo, o pedido sem cota nenhuma e a cota que não é da unidade marcada', async () => {
    const recusa = async (corpo: Record<string, unknown>) => {
      const r = await daCima(corpo);
      expect(r.status).toBe(400);
      return ((await r.json()) as { erro: string }).erro;
    };
    await recusa({ abaixo: [{ unidadeId: api.ids.gb, servicoIds: [pjes] }] });
    await recusa({ abaixo: [] });
    expect(await recusa({ abaixo: [{ unidadeId: sb2, servicoIds: [pjes] }] })).toBe('Escolha cotas deste mês.');
  });
});
