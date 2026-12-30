import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { planilhaDasAlocacoes } from '../src/grade/exportar-alocacoes.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { montarPermuta, type BaseDaPermuta } from './cenario-da-permuta.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.275: a planilha das alocações do mês (backup), pela Grade geral: uma linha por alocação, com os dados em colunas, de todas as escalas do mês e do serviço sem escala. Cenário fictício (D7), dezembro
// de 2026: a 1ª SB tem a escala "Ordinário T275" (publicada; o Pronto das 8h às 20h e das 20h às 8h), a "JES T275" (em rascunho; o JES das 7h às 13h) e o expediente sem escala; o Pelotão fica abaixo
// dela. Matrículas 110xxx-x.
fixarHoje('2026-12-17');
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const CABECALHO = [
  'Data', 'Dia da semana', 'Início', 'Fim', 'Turno', 'Serviço', 'Tipo', 'Escala', 'Estado', 'Unidade', 'Guarnição', 'Função', 'Vaga', 'Posto', 'Nome de guerra', 'Matrícula', 'Equipe', 'Permuta', 'Afastamento',
];

let api: ApiDeTeste;
let secao: string;
let pelotao: string;
let terceira: string;
let base: BaseDaPermuta;
let ordinario: string;
let escalaJes: string;
let gestor: Pessoa;
let semNivel: Pessoa;
const militar: Record<string, { id: string; matricula: string }> = {};
const turno: Record<string, string> = {};
const servico: Record<string, string> = {};
let seq = 0;
let aprincipal: string;

async function criar(nome: string, unidade: string, antiguidade: number, equipe: string | null = null) {
  seq++;
  const matricula = `${110000 + seq}-${seq % 10}`;
  const id = await inserir(api.banco, 'militar', { matricula, posto_grad_id: base.posto, nome_guerra: nome, antiguidade, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: unidade, jornada: 'pronto', equipe_id: equipe, desde: '2026-01-01' });
  militar[nome] = { id, matricula };
}
const alocar = (nome: string, o: { unidade?: string; escala: string | null; servico: string; turno: string; data: string; guarnicao?: string; funcao?: string }) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome]!.id, unidade_id: o.unidade ?? secao, escala_id: o.escala, servico_id: servico[o.servico], turno_id: turno[o.turno], data: o.data, guarnicao_id: o.guarnicao ?? null, funcao_id: o.funcao ?? null, origem: 'manual',
  });

async function ler(arquivo: Uint8Array | ArrayBuffer): Promise<{ aba: string; linhas: string[][]; congelada: boolean }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(arquivo as ArrayBuffer);
  const ws = wb.worksheets[0]!;
  const linhas: string[][] = [];
  // o ExcelJS omite as células vazias do fim da linha: a linha volta completa, uma entrada por coluna do cabeçalho
  ws.eachRow((linha) => linhas.push(Array.from({ length: CABECALHO.length }, (_, i) => { const v = linha.getCell(i + 1).value; return v === null || v === undefined ? '' : String(v); })));
  return { aba: ws.name, linhas, congelada: ws.views[0]?.state === 'frozen' && ws.views[0].ySplit === 1 };
}
const planilha = async (unidade = secao, abaixo = false, mes = MES) => ler((await planilhaDasAlocacoes(api.banco, unidade, mes, abaixo)).arquivo);
const coluna = (linha: string[], nome: (typeof CABECALHO)[number]) => linha[CABECALHO.indexOf(nome)]!;

beforeAll(async () => {
  api = await montarApi();
  secao = api.ids.secao;
  pelotao = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'Pelotão T275', nome: 'Pelotão de teste', mae_id: secao, desde: '2020-01-01' });
  // a "3ª SB T275" é irmã da 1ª SB (as duas são do 2º GB; o id do 2º GB já tem a 3ª SB do cadastro, por isso o sufixo) e tem o id menor de propósito: pela ordem dos ids (a do `caminho` da árvore) ela viria antes; pela sigla, vem depois
  terceira = await inserir(api.banco, 'unidade', { id: '00000000-0000-4000-8000-000000000003', tipo: 'secao', sigla: '3ª SB T275', nome: 'Terceira Seção de teste', mae_id: api.ids.gb, desde: '2020-01-01' });
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const combatente = await inserir(api.banco, 'funcao', { unidade_id: secao, nome: 'Combatente T275' });
  const motorista = await inserir(api.banco, 'funcao', { unidade_id: secao, nome: 'Motorista T275' });
  const guarnicao = async (nome: string) => {
    const g = await inserir(api.banco, 'guarnicao', { unidade_id: secao, nome });
    const v = await inserir(api.banco, 'guarnicao_versao', { guarnicao_id: g, vigencia_desde: `${MES}-01`, ativa: true, prioridade: 1 });
    await inserir(api.banco, 'composicao', { guarnicao_versao_id: v, funcao_id: combatente, minimo: 1, maximo: 3 });
    return g;
  };
  const abt = await guarnicao('ABT T275');
  const aph = await guarnicao('APH T275');
  const novoServico = async (nome: string, tipo: 'ordinario' | 'pjes' | 'diaria', turnos: [string, string, string][], semEscala = false, dona = secao) => {
    servico[nome] = await inserir(api.banco, 'servico', { unidade_id: dona, nome, tipo, cor: '#2F8F5B', sem_escala: semEscala });
    for (const [letra, inicio, fim] of turnos) turno[`${nome}|${letra}`] = await inserir(api.banco, 'turno', { servico_id: servico[nome], letra, inicio, fim });
  };
  await novoServico('Pronto T275', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await novoServico('JES T275', 'pjes', [['A', '07:00', '13:00']]);
  await novoServico('Expediente T275', 'ordinario', [['A', '08:00', '17:00']], true);
  await novoServico('Meia-noite T275', 'diaria', [['A', '18:00', '00:00']], true);
  // o expediente da 3ª SB, que não é de baixo da 1ª SB: o serviço tem de ser da unidade que lança ou de uma acima dela
  await novoServico('Expediente 3a T275', 'ordinario', [['A', '08:00', '17:00']], true, terceira);
  const escala = async (nome: string, servicoNome: string) => {
    const id = await inserir(api.banco, 'escala', { unidade_id: secao, nome, titulo: nome.toUpperCase(), militares_doc: 'todos', dias_doc: 'todos' });
    await inserir(api.banco, 'escala_servico', { escala_id: id, servico_id: servico[servicoNome], ordem: 1 }, 'escala_id');
    return id;
  };
  ordinario = await escala('Ordinário T275', 'Pronto T275');
  escalaJes = await escala('JES escala T275', 'JES T275');
  // a escala do Pronto está publicada no mês; a do JES não tem linha de estado: é rascunho
  await api.banco.query("insert into escala_estado (escala_id, mes, estado) values ($1, $2::date, 'publicada')", [ordinario, `${MES}-01`]);
  base = { secao, mes: MES, servico: servico['Pronto T275']!, turno: turno['Pronto T275|A']!, guarnicao: abt, combatente, motorista, posto };

  const alfa = await equipePadrao(api.banco, 'Alfa');
  await criar('FULANO', secao, 10, alfa);
  await criar('BELTRANO', secao, 20);
  await criar('CICRANO', secao, 30);
  await criar('DELANO', secao, 40);
  await criar('ECO', pelotao, 50);
  await criar('NOITE', secao, 60);
  await criar('TERCEIRO', terceira, 5);

  // 05/12 (sábado): o Pronto das 8h às 20h com um acúmulo, e o das 20h às 8h (vira a meia-noite)
  aprincipal = await alocar('FULANO', { escala: ordinario, servico: 'Pronto T275', turno: 'Pronto T275|A', data: dia(5), guarnicao: abt, funcao: combatente });
  await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: aprincipal, guarnicao_id: aph, funcao_id: combatente });
  await alocar('BELTRANO', { escala: ordinario, servico: 'Pronto T275', turno: 'Pronto T275|B', data: dia(5), guarnicao: abt, funcao: combatente });
  // 07/12: o JES da escala em rascunho
  await alocar('CICRANO', { escala: escalaJes, servico: 'JES T275', turno: 'JES T275|A', data: dia(7) });
  // 08/12: o expediente sem escala, de quem está de férias (o serviço foi mantido no afastamento)
  await alocar('DELANO', { escala: null, servico: 'Expediente T275', turno: 'Expediente T275|A', data: dia(8) });
  const ferias = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: militar.DELANO!.id, tipo_afastamento_id: ferias, inicio: dia(7), fim: dia(9) });
  // 09/12: o Pelotão, abaixo da 1ª SB
  await alocar('ECO', { unidade: pelotao, escala: null, servico: 'Expediente T275', turno: 'Expediente T275|A', data: dia(9) });
  // 05/12, 8h: a 3ª SB, irmã da 1ª SB, no mesmo dia e na mesma hora do Pronto da 1ª SB
  await alocar('TERCEIRO', { unidade: terceira, escala: null, servico: 'Expediente 3a T275', turno: 'Expediente 3a T275|A', data: dia(5) });
  // 20/12: o serviço que termina à meia-noite (18h às 00h): o fim sai 24:00
  await alocar('NOITE', { escala: null, servico: 'Meia-noite T275', turno: 'Meia-noite T275|A', data: dia(20) });
  // 10 e 12/12: a permuta autorizada (ALFA e BRAVO trocam os dias), com as duas alocações já trocadas
  await montarPermuta(api, base, ordinario, { dias: [10, 12] });

  gestor = await entrarComo(api, { matricula: '110901-1', nome: 'GESTOR275', nivel: { papel: 'gestor', unidadeId: secao } });
  semNivel = await entrarComo(api, { matricula: '110903-3', nome: 'SEMNIVEL275' });
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('6.275: a planilha das alocações do mês', () => {
  it('uma linha por alocação, com as colunas na ordem da especificação, a aba ALOCAÇÕES e o cabeçalho parado', async () => {
    const p = await planilha();
    expect(p.aba).toBe('ALOCAÇÕES');
    expect(p.congelada).toBe(true);
    expect(p.linhas[0]).toEqual(CABECALHO);
    // 05/12 (2 + 1 acumulada), 07/12, 08/12, 10/12, 12/12 e 20/12: 8 linhas da 1ª SB
    expect(p.linhas.length - 1).toBe(8);
    const principal = p.linhas[1]!;
    expect(principal).toEqual([
      '05/12/2026', 'sáb', '08:00', '20:00', 'A', 'Pronto T275', 'Ordinário', 'Ordinário T275', 'Publicada', '1ª SB', 'ABT T275', 'Combatente T275', 'Principal', 'SD', 'FULANO', militar.FULANO!.matricula, 'Alfa', '', '',
    ]);
  });

  it('o serviço sem escala vai com "Sem escala" e o estado vazio', async () => {
    const p = await planilha();
    const linha = p.linhas.find((l) => coluna(l, 'Serviço') === 'Expediente T275')!;
    expect(coluna(linha, 'Escala')).toBe('Sem escala');
    expect(coluna(linha, 'Estado')).toBe('');
    expect(coluna(linha, 'Tipo')).toBe('Ordinário');
    expect(coluna(linha, 'Guarnição')).toBe('');
    expect(coluna(linha, 'Função')).toBe('');
  });

  it('o turno que vira a meia-noite sai na data em que começa, com o fim 08:00; o que termina à meia-noite sai 24:00', async () => {
    const p = await planilha();
    const noite = p.linhas.find((l) => coluna(l, 'Nome de guerra') === 'BELTRANO')!;
    expect([coluna(noite, 'Data'), coluna(noite, 'Início'), coluna(noite, 'Fim'), coluna(noite, 'Turno')]).toEqual(['05/12/2026', '20:00', '08:00', 'B']);
    // o dia seguinte não tem a linha dele
    expect(p.linhas.filter((l) => coluna(l, 'Nome de guerra') === 'BELTRANO')).toHaveLength(1);
    const ateAMeiaNoite = p.linhas.find((l) => coluna(l, 'Nome de guerra') === 'NOITE')!;
    expect([coluna(ateAMeiaNoite, 'Início'), coluna(ateAMeiaNoite, 'Fim'), coluna(ateAMeiaNoite, 'Tipo')]).toEqual(['18:00', '24:00', 'Diária']);
  });

  it('o acúmulo ganha a linha "Acumulada", logo depois da principal, com a guarnição e a função dele; o militar não vira dois serviços', async () => {
    const p = await planilha();
    const doFulano = p.linhas.filter((l) => coluna(l, 'Nome de guerra') === 'FULANO' && coluna(l, 'Data') === '05/12/2026');
    expect(doFulano.map((l) => [coluna(l, 'Vaga'), coluna(l, 'Guarnição'), coluna(l, 'Função')])).toEqual([
      ['Principal', 'ABT T275', 'Combatente T275'],
      ['Acumulada', 'APH T275', 'Combatente T275'],
    ]);
    // a linha acumulada repete o serviço (o mesmo turno, escala e militar), e a principal vem logo antes dela
    const i = p.linhas.indexOf(doFulano[0]!);
    expect(p.linhas[i + 1]).toBe(doFulano[1]);
    expect(doFulano[1]!.slice(0, 9)).toEqual(doFulano[0]!.slice(0, 9));
    // só uma linha por alocação com a vaga "Principal": o acúmulo não conta serviço a mais
    expect(p.linhas.filter((l) => coluna(l, 'Vaga') === 'Principal')).toHaveLength(7);
    expect(p.linhas.filter((l) => coluna(l, 'Vaga') === 'Acumulada')).toHaveLength(1);
  });

  it('a permuta e o afastamento vão nas colunas deles: a permuta com o número e quem deixou o serviço', async () => {
    const p = await planilha();
    const permutadas = p.linhas.slice(1).filter((l) => coluna(l, 'Permuta') !== '');
    expect(permutadas.map((l) => [coluna(l, 'Data'), coluna(l, 'Nome de guerra'), coluna(l, 'Permuta')])).toEqual([
      ['10/12/2026', 'BRAVO', '1/2026, deixou SD ALFA'],
      ['12/12/2026', 'ALFA', '1/2026, deixou SD BRAVO'],
    ]);
    const emFerias = p.linhas.slice(1).filter((l) => coluna(l, 'Afastamento') !== '');
    expect(emFerias.map((l) => [coluna(l, 'Nome de guerra'), coluna(l, 'Afastamento')])).toEqual([['DELANO', 'Férias']]);
  });

  it('os estados: a escala publicada sai Publicada, a em rascunho (sem linha de estado), Rascunho', async () => {
    const p = await planilha();
    expect(coluna(p.linhas.find((l) => coluna(l, 'Serviço') === 'JES T275')!, 'Estado')).toBe('Rascunho');
    expect(coluna(p.linhas.find((l) => coluna(l, 'Serviço') === 'JES T275')!, 'Tipo')).toBe('PJES');
    expect(coluna(p.linhas.find((l) => coluna(l, 'Nome de guerra') === 'FULANO')!, 'Estado')).toBe('Publicada');
    // prévia, retificada e remessada também têm o próprio nome
    for (const [estado, nome] of [['previa', 'Prévia'], ['retificada', 'Retificada'], ['remessada', 'Remessada']] as const) {
      await api.banco.query('update escala_estado set estado = $2, em_retificacao = false where escala_id = $1', [ordinario, estado]);
      expect(coluna((await planilha()).linhas.find((l) => coluna(l, 'Nome de guerra') === 'FULANO')!, 'Estado')).toBe(nome);
    }
    await api.banco.query("update escala_estado set estado = 'publicada' where escala_id = $1", [ordinario]);
  });

  it('a escala de rodada de cotas (a dos oficiais) também tem estado: o Estado vem de escala_estado, como nas outras', async () => {
    const rodada = await inserir(api.banco, 'escala', { unidade_id: secao, nome: 'Oficiais T275', titulo: 'OFICIAIS', militares_doc: 'todos', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
    await inserir(api.banco, 'escala_servico', { escala_id: rodada, servico_id: servico['JES T275'], ordem: 1 }, 'escala_id');
    await api.banco.query("insert into escala_estado (escala_id, mes, estado) values ($1, $2::date, 'remessada')", [rodada, `${MES}-01`]);
    const a = await alocar('CICRANO', { escala: rodada, servico: 'JES T275', turno: 'JES T275|A', data: dia(21) });
    try {
      const linha = (await planilha()).linhas.find((l) => coluna(l, 'Escala') === 'Oficiais T275')!;
      expect([coluna(linha, 'Data'), coluna(linha, 'Estado')]).toEqual(['21/12/2026', 'Remessada']);
      // sem linha de estado, a rodada também é rascunho
      await api.banco.query('delete from escala_estado where escala_id = $1', [rodada]);
      expect(coluna((await planilha()).linhas.find((l) => coluna(l, 'Escala') === 'Oficiais T275')!, 'Estado')).toBe('Rascunho');
    } finally {
      await api.banco.query('delete from alocacao where id = $1', [a]);
      await api.banco.query('delete from escala_estado where escala_id = $1', [rodada]);
      await api.banco.query('delete from escala_servico where escala_id = $1', [rodada]);
      await api.banco.query('delete from escala where id = $1', [rodada]);
    }
  });

  it('as linhas vão por data, início, unidade, escala, guarnição, função e antiguidade', async () => {
    const p = await planilha(secao, true);
    const chaves = p.linhas.slice(1).map((l) => [coluna(l, 'Data'), coluna(l, 'Início')].join(' '));
    const ordenadas = [...chaves].sort((a, b) => (a.slice(6, 10) + a.slice(3, 5) + a.slice(0, 2) + a.slice(11)).localeCompare(b.slice(6, 10) + b.slice(3, 5) + b.slice(0, 2) + b.slice(11)));
    expect(chaves).toEqual(ordenadas);
    // no mesmo dia e hora, a unidade da Grade antes das de baixo, e, no mesmo turno, o mais antigo primeiro
    const dia5 = p.linhas.filter((l) => coluna(l, 'Data') === '05/12/2026' && coluna(l, 'Início') === '08:00');
    expect(dia5.map((l) => coluna(l, 'Nome de guerra'))).toEqual(['FULANO', 'FULANO']);
  });

  it('entre unidades irmãs, no mesmo dia e na mesma hora, a ordem é a da árvore, pela sigla: a 1ª SB antes da 3ª SB T275, seja qual for o id delas', async () => {
    const p = await planilha(api.ids.gb, true);
    const das8h = p.linhas.filter((l) => coluna(l, 'Data') === '05/12/2026' && coluna(l, 'Início') === '08:00');
    expect(das8h.map((l) => [coluna(l, 'Unidade'), coluna(l, 'Nome de guerra'), coluna(l, 'Vaga')])).toEqual([
      ['1ª SB', 'FULANO', 'Principal'],
      ['1ª SB', 'FULANO', 'Acumulada'],
      ['3ª SB T275', 'TERCEIRO', 'Principal'],
    ]);
    // a unidade de baixo, se a de cima também tem serviço na hora, vem depois dela (a mãe antes das filhas)
    const noDia9 = (await planilha(secao, true)).linhas.filter((l) => coluna(l, 'Data') === '09/12/2026').map((l) => coluna(l, 'Unidade'));
    expect(noDia9).toEqual(['Pelotão T275']);
  });

  it('sem "abaixo", só a unidade escolhida; com "abaixo", também as de baixo, com a coluna Unidade', async () => {
    const so = await planilha(secao, false);
    expect(so.linhas.slice(1).map((l) => coluna(l, 'Unidade'))).not.toContain('Pelotão T275');
    expect(so.linhas.some((l) => coluna(l, 'Nome de guerra') === 'ECO')).toBe(false);
    const com = await planilha(secao, true);
    expect(com.linhas.length).toBe(so.linhas.length + 1);
    const eco = com.linhas.find((l) => coluna(l, 'Nome de guerra') === 'ECO')!;
    expect([coluna(eco, 'Unidade'), coluna(eco, 'Data'), coluna(eco, 'Escala')]).toEqual(['Pelotão T275', '09/12/2026', 'Sem escala']);
    // a unidade de baixo escolhida sozinha traz só a dela
    expect((await planilha(pelotao, false)).linhas.slice(1).map((l) => coluna(l, 'Nome de guerra'))).toEqual(['ECO']);
  });

  it('o mês sem nenhuma alocação sai só com o cabeçalho, sem erro', async () => {
    const p = await planilha(secao, true, '2027-03');
    expect(p.linhas).toEqual([CABECALHO]);
    expect(p.aba).toBe('ALOCAÇÕES');
  });

  it('o nome do arquivo: alocacoes-<sigla>-<aaaa-mm>.xlsx, com a sigla limpa (sem espaços, acentos nem barras)', async () => {
    expect((await planilhaDasAlocacoes(api.banco, secao, MES, false)).nome).toBe('alocacoes-1aSB-2026-12.xlsx');
    expect((await planilhaDasAlocacoes(api.banco, pelotao, MES, false)).nome).toBe('alocacoes-PelotaoT275-2026-12.xlsx');
    const barra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'DInter/9', nome: 'Com barra', mae_id: secao, desde: '2020-01-01' });
    expect((await planilhaDasAlocacoes(api.banco, barra, MES, false)).nome).toBe('alocacoes-DInter9-2026-12.xlsx');
  });
});

describe('as rotas da planilha', () => {
  const url = (u: string, mes = MES) => `/api/unidades/${u}/grade/${mes}/exportar`;

  it('200 para quem escala, com o .xlsx e o nome do arquivo; abaixo vem do corpo', async () => {
    const r = await gestor.pedir('POST', url(secao), { abaixo: false });
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(r.headers.get('Content-Disposition')).toBe('attachment; filename="alocacoes-1aSB-2026-12.xlsx"');
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const sem = await ler(await r.arrayBuffer());
    const com = await ler(await (await gestor.pedir('POST', url(secao), { abaixo: true })).arrayBuffer());
    expect(com.linhas.length).toBe(sem.linhas.length + 1);
    // o corpo vazio vale "sem abaixo"
    const vazio = await gestor.pedir('POST', url(secao), {});
    expect(vazio.status).toBe(200);
    expect((await ler(await vazio.arrayBuffer())).linhas.length).toBe(sem.linhas.length);
  });

  it('200 também para quem só consulta (a escala é informação pública: quem vê a Grade geral baixa); sem a camada de visão e sem nível, 403', async () => {
    expect((await semNivel.pedir('POST', url(secao), { abaixo: false })).status).toBe(403);
    // a camada "Escala em montagem" liga a leitura da Grade geral sem nível de acesso (6.12): a pessoa só vê, e a planilha é leitura
    await api.banco.query("update visao_bloco set ve = true where bloco = 'escala_em_montagem' and camada = 'todos'");
    try {
      const so = await semNivel.pedir('POST', url(secao), { abaixo: false });
      expect(so.status).toBe(200);
      expect((await ler(await so.arrayBuffer())).linhas[0]).toEqual(CABECALHO);
    } finally {
      await api.banco.query("update visao_bloco set ve = false where bloco = 'escala_em_montagem' and camada = 'todos'");
    }
  });

  it('403 sem nível; 401 sem sessão', async () => {
    expect((await semNivel.pedir('POST', url(secao), { abaixo: false })).status).toBe(403);
    expect((await api.app.request(`http://localhost:8787${url(secao)}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8787' }, body: '{}' })).status).toBe(401);
  });

  it('400 com o mês inválido, com a frase de sempre', async () => {
    const r = await gestor.pedir('POST', url(secao, '2026-13'), { abaixo: false });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { erro: string }).erro).toBe('Mês inválido: use o formato aaaa-mm.');
    expect((await gestor.pedir('POST', url(secao, 'dezembro'), {})).status).toBe(400);
  });

  it('400 com o corpo que não é o pedido', async () => {
    expect((await gestor.pedir('POST', url(secao), { abaixo: 'sim' })).status).toBe(400);
  });
});

describe('o tráfego da planilha', () => {
  it('as consultas não crescem com 200 alocações a mais, e o que vem do banco é do mês', async () => {
    const medir = () => noPedido(() => planilhaDasAlocacoes(api.banco, secao, MES, true));
    const antes = (await medir()).medida;
    expect(antes.consultas).toBeLessThanOrEqual(4);
    for (let i = 0; i < 200; i++) {
      await criar(`MASSA${i}`, i % 2 ? secao : pelotao, 100 + i);
      const a = await alocar(`MASSA${i}`, { unidade: i % 2 ? secao : pelotao, escala: ordinario, servico: 'Pronto T275', turno: 'Pronto T275|A', data: dia(1 + (i % 28)), guarnicao: base.guarnicao, funcao: base.combatente });
      if (i % 5 === 0) await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: a, guarnicao_id: base.guarnicao, funcao_id: base.motorista });
    }
    const depois = (await medir()).medida;
    expect(depois.consultas).toBe(antes.consultas);
    const p = await ler((await planilhaDasAlocacoes(api.banco, secao, MES, true)).arquivo);
    expect(p.linhas.length - 1).toBeGreaterThanOrEqual(200);
  }, 120_000);
});
