import ExcelJS from 'exceljs';
import { LAYOUT_DO_ESPELHO, somadasNoEspelho, type EspelhoDoMapa, type IncendiosFlorestais, type TabelaDeOcorrencias } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cenarioDeOcorrencias, DIA, type CenarioDeOcorrencias } from './apoio-ocorrencias.ts';
import { inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.210.4: a Tabela e o Histórico, o Espelho do Mapa e os Incêndios florestais, só com o que a pessoa vê. Dados fictícios; 12:00 (Recife) do dia 10/03/2027.
fixarHoje(DIA);
let c: CenarioDeOcorrencias;
const ids: Record<string, string> = {};
/** Cada ocorrência de teste pelo nome, com o id gravado. */
const o: Record<string, string> = {};
const recife = (dia: string, hhmm: string) => `${dia}T${hhmm}:00-03:00`;

beforeAll(async () => {
  c = await cenarioDeOcorrencias();
  const b = c.api.banco;
  ids.salvamento = await inserir(b, 'ocorrencia_natureza', { nome: 'Salvamento', ordem_no_mapa: 2 });
  ids.prevencao = await inserir(b, 'ocorrencia_natureza', { nome: 'Prevenção', ordem_no_mapa: 3 });
  ids.sb2 = (await b.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [c.api.ids.gb])).rows[0]!.id;
  ids.sb3 = await inserir(b, 'unidade', { tipo: 'secao', sigla: '10ª SB', nome: '10ª Seção fictícia', mae_id: c.api.ids.gb, desde: '2026-01-01' });
  ids.terreno = c.ids.subgrupo; // "Em terreno baldio": não pede área
  ids.mata = c.ids.subArea; // "Em mata": pede área
  const motivo = c.motivo;
  const nova = async (nome: string, extra: Record<string, unknown>) => {
    o[nome] = await inserir(b, 'ocorrencia', {
      unidade_id: c.ids.sb, codigo_ibge: '2600001', natureza_id: c.ids.natureza, registrada_por: c.p.desp.usuarioId, dia_de_servico: DIA, turno_do_mapa: 1, acionada_em: recife(DIA, '09:00'), ...extra,
    });
    return o[nome]!;
  };
  const fim = async (nome: string, nomeDoMotivo: string, em: string, extra: Record<string, unknown> = {}) => {
    await b.query('update ocorrencia set estado = $2, motivo_id = $3, encerrada_em = $4, area_atingida = $5, area_unidade = $6 where id = $1', [
      o[nome], 'finalizada', await motivo(nomeDoMotivo), em, extra.area ?? null, extra.unidade ?? null,
    ]);
  };
  // o dia 10/03: o 1º turno vai das 08h às 20h, o 2º das 20h às 08h
  await nova('atendidaDe', { acionada_em: recife(DIA, '09:00') });
  await fim('atendidaDe', 'Atendida', recife(DIA, '10:00'));
  await nova('atendidaNoite', { acionada_em: recife(DIA, '22:00'), turno_do_mapa: 2, natureza_id: c.ids.natureza });
  await fim('atendidaNoite', 'Atendida', recife(DIA, '23:00'));
  await nova('cancelada', { acionada_em: recife(DIA, '11:00'), natureza_id: ids.salvamento });
  await fim('cancelada', 'Cancelada', recife(DIA, '11:20'));
  await nova('anulada', { acionada_em: recife(DIA, '08:30') });
  await fim('anulada', 'Anulada', recife(DIA, '08:40'));
  await nova('aberta', { acionada_em: recife(DIA, '11:30'), estado: 'em_andamento' });
  await nova('mata', { acionada_em: recife(DIA, '09:30'), grupo_id: c.ids.grupo, subgrupo_id: ids.mata });
  await fim('mata', 'Atendida', recife(DIA, '12:00'), { area: 3.5, unidade: 'ha' });
  await nova('mataTrote', { acionada_em: recife(DIA, '10:30'), grupo_id: c.ids.grupo, subgrupo_id: ids.mata });
  await fim('mataTrote', 'Trote', recife(DIA, '10:40'));
  await nova('terreno', { acionada_em: recife(DIA, '13:00'), grupo_id: c.ids.grupo, subgrupo_id: ids.terreno });
  await fim('terreno', 'Atendida', recife(DIA, '13:40'));
  await nova('outraSb', { unidade_id: ids.sb2, acionada_em: recife(DIA, '14:00'), grupo_id: c.ids.grupo, subgrupo_id: ids.mata });
  await fim('outraSb', 'Atendida', recife(DIA, '15:00'), { area: 400, unidade: 'm2' });
  await nova('ontem', { dia_de_servico: '2027-03-09', acionada_em: recife('2027-03-09', '10:00') });
  await fim('ontem', 'Atendida', recife('2027-03-09', '10:30'));
  // com vítimas, para provar que a planilha não leva o estado delas
  await b.query('update ocorrencia set numero_de_vitimas = 2, estado_das_vitimas = $2 where id = $1', [o.atendidaDe, 'Vítima grave com trauma de crânio']);
  // as guarnições do incêndio em mata: a UR chega primeiro (09:50) e a ABT sai por último (11:40)
  const empenho = (ocorrencia: string, guarnicao: string, chegou: string | null, saiu: string | null) =>
    inserir(b, 'ocorrencia_empenho', { ocorrencia_id: ocorrencia, guarnicao_id: guarnicao, empenhada_em: recife(DIA, '09:35'), chegou_ao_local: chegou && recife(DIA, chegou), saiu_do_local: saiu && recife(DIA, saiu) });
  await empenho(o.mata!, c.ids.abt, '10:05', '11:40');
  await empenho(o.mata!, c.ids.ur, '09:50', '11:00');
  await empenho(o.outraSb!, c.ids.apoio, '14:10', null);
  // a UR chega e sai (14:05 às 14:50), a de apoio chega e esquece de marcar a saída: o tempo não pode ser só o da UR
  await empenho(o.outraSb!, c.ids.ur, '14:05', '14:50');
  // a SB 10 existe só para a ordem das colunas ("10ª SB" depois da "2ª SB")
  await nova('naSb10', { unidade_id: ids.sb3, acionada_em: recife(DIA, '16:00') });
  await fim('naSb10', 'Destaque', recife(DIA, '16:30'));
});
afterAll(async () => {
  await c.api.fechar();
});

const ler = async <T>(r: Response): Promise<T> => (await r.json()) as T;
const pedir = (quem: 'desp' | 'chefe' | 'nada' | 'folga', caminho: string) => c.p[quem].pedir('GET', `/api/ocorrencias/${caminho}`);
const pedirComo = (quem: 'admin' | 'escalante' | 'gestorGb' | 'semPapel', caminho: string) => c.api.pedir(quem, 'GET', `/api/ocorrencias/${caminho}`);
const espelho = async (quem: Parameters<typeof pedirComo>[0], dia = DIA) => ler<EspelhoDoMapa>(await pedirComo(quem, `espelho?dia=${dia}`));
const planilha = async (r: Response) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await r.arrayBuffer());
  return wb;
};

describe('o Espelho do Mapa', () => {
  it('conta só as finalizadas que contam: a Atendida pela natureza, a Cancelada e o Trote na linha própria, a Anulada em lugar nenhum', async () => {
    const e = await espelho('escalante');
    const linha = (nome: string) => e.linhas.find((l) => l.nome === nome)!.chave;
    const sb = c.ids.sb;
    // Atendida: Incêndio, 1ª SB — 09:00 no 1º turno, 22:00 no 2º, a em mata (1º) e a em terreno (1º)
    expect(somadasNoEspelho(e, { linha: linha('Incêndio'), sbId: sb, turno: 1 }).map((x) => x.id).sort()).toEqual([o.atendidaDe, o.mata, o.terreno].sort());
    expect(somadasNoEspelho(e, { linha: linha('Incêndio'), sbId: sb, turno: 2 }).map((x) => x.id)).toEqual([o.atendidaNoite]);
    // Cancelada e Trote: cada uma na linha própria, não na da natureza
    expect(somadasNoEspelho(e, { linha: linha('Cancelada') }).map((x) => x.id)).toEqual([o.cancelada]);
    expect(somadasNoEspelho(e, { linha: linha('Trote') }).map((x) => x.id)).toEqual([o.mataTrote]);
    // a Anulada e a aberta não entram em lugar nenhum
    const todas = somadasNoEspelho(e).map((x) => x.id);
    expect(todas).not.toContain(o.anulada);
    expect(todas).not.toContain(o.aberta);
    expect(e.abertas).toBe(1);
    expect(e.anuladas).toBe(1);
    // cada uma no dia do serviço: a de ontem não aparece
    expect(todas).not.toContain(o.ontem);
  });

  it('o layout vem de uma constante: as naturezas na ordem do Mapa, depois as linhas próprias; 1º e 2º turno; as SBs em ordem de número', async () => {
    const e = await espelho('gestorGb');
    expect(e.linhas.map((l) => [l.nome, l.propria])).toEqual([['Incêndio', false], ['Salvamento', false], ['Prevenção', false], ['Cancelada', true], ['Destaque', true], ['Sem atuação', true], ['Trote', true]]);
    expect(LAYOUT_DO_ESPELHO.turnos.map((t) => t.numero)).toEqual([1, 2]);
    expect(LAYOUT_DO_ESPELHO.blocos).toEqual(['naturezas', 'linhas_proprias']);
    expect(e.sbs.map((s) => s.sigla)).toEqual([...e.sbs.map((s) => s.sigla)].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })));
    expect(e.sbs.map((s) => s.sigla).slice(-1)).toEqual(['10ª SB']);
    // o Destaque na 10ª SB, no 1º turno, tem a própria linha
    const destaque = e.linhas.find((l) => l.nome === 'Destaque')!.chave;
    expect(somadasNoEspelho(e, { linha: destaque, sbId: ids.sb3!, turno: 1 }).map((x) => x.id)).toEqual([o.naSb10]);
  });

  it('cada número lista as ocorrências somadas, com o que a tela mostra ao abrir', async () => {
    const e = await espelho('escalante');
    const somada = somadasNoEspelho(e).find((x) => x.id === o.mata)!;
    expect(somada).toMatchObject({ titulo: 'Em mata', municipio: 'Vila Fictícia', motivo: 'Atendida', turno: 1 });
    expect(somada.guarnicoes).toEqual(['ABT-01', 'UR-01']);
  });

  it('o dia que corre avisa que os números mudam; um dia anterior, não', async () => {
    expect((await espelho('escalante')).emAndamento).toBe(true);
    expect((await espelho('escalante', '2027-03-09')).emAndamento).toBe(false);
  });

  it('o que o paralelo com o AppSheet pede não existe no sistema: vem nulo', async () => {
    expect((await espelho('escalante')).paralelo).toBeNull();
  });

  it('quem não vê as ocorrências não vê o Espelho: nível só da sua SB, despachante e sem acesso', async () => {
    // o escalante da 1ª SB não recebe a ocorrência da outra SB, nem a coluna dela
    const e = await espelho('escalante');
    expect(somadasNoEspelho(e).map((x) => x.id)).not.toContain(o.outraSb);
    expect(somadasNoEspelho(e).map((x) => x.id)).not.toContain(o.naSb10);
    expect(e.sbs.map((s) => s.id)).not.toContain(ids.sb2);
    // o gestor do GB recebe todas
    expect(somadasNoEspelho(await espelho('gestorGb')).map((x) => x.id)).toContain(o.outraSb);
    // quem não despacha, não tem nível e não está numa guarnição não recebe o Espelho nem o relatório
    for (const caminho of [`espelho?dia=${DIA}`, `espelho/exportar?dia=${DIA}`, `incendios-florestais?dia=${DIA}`, `incendios-florestais/exportar?dia=${DIA}`]) {
      const r = await pedirComo('semPapel', caminho);
      expect(r.status, caminho).toBe(403);
      expect(((await r.json()) as { erro: string }).erro).toMatch(/acesso/i);
      expect((await pedir('nada', caminho)).status, caminho).toBe(403);
    }
  });

  it('a guarnição que atendeu vê o que lhe cabe e o Espelho avisa que é parcial', async () => {
    const e = await ler<EspelhoDoMapa>(await pedir('chefe', `espelho?dia=${DIA}`));
    expect(e.parcial).toBe(true);
    expect((await espelho('escalante')).parcial).toBe(false);
    // num dia que passou, sem empenho do chefe: nada
    expect(somadasNoEspelho(await ler<EspelhoDoMapa>(await pedir('chefe', 'espelho?dia=2027-03-09'))).length).toBe(0);
  });

  it('o dia inválido é recusado', async () => {
    expect((await pedirComo('escalante', 'espelho?dia=ontem')).status).toBe(400);
  });
});

describe('a planilha do Espelho', () => {
  it('sai no desenho do Espelho, com os totais, e sem o estado das vítimas', async () => {
    const r = await pedirComo('escalante', `espelho/exportar?dia=${DIA}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toContain('spreadsheetml');
    expect(r.headers.get('Content-Disposition')).toContain('espelho-do-mapa-2027-03-10.xlsx');
    const ws = (await planilha(r)).worksheets[0]!;
    const texto: string[] = [];
    ws.eachRow((linha) => texto.push(linha.values instanceof Array ? linha.values.slice(1).join('|') : ''));
    const todo = texto.join('\n');
    // 6.315.1: o horário no formato do sistema, no título e na linha de baixo
    expect(todo).toContain('Espelho do Mapa: dia de serviço 10/03/2027, das 8h de 10/03/2027 às 8h do dia seguinte');
    expect(todo).toContain('1º turno: das 8h às 20h. 2º turno: das 20h às 8h. A ocorrência conta no turno do acionamento.');
    // a coluna das linhas e as linhas, na ordem do layout
    expect(todo).toContain(LAYOUT_DO_ESPELHO.canto);
    const nomes = texto.map((t) => t.split('|')[0]);
    const posicao = (n: string) => nomes.indexOf(n);
    expect(['Incêndio', 'Salvamento', 'Prevenção', 'Cancelada', 'Destaque', 'Sem atuação', 'Trote', LAYOUT_DO_ESPELHO.total].map(posicao)).toEqual([...Array(8).keys()].map((i) => i + posicao('Incêndio')));
    // o escalante da 1ª SB tem uma coluna de SB só (1º e 2º turno) e o total
    const incendio = ws.getRow(posicao('Incêndio') + 1);
    expect([incendio.getCell(2).value, incendio.getCell(3).value, incendio.getCell(4).value]).toEqual([3, 1, 4]);
    // nada de vítima, nem o texto do estado nem a palavra
    expect(todo).not.toMatch(/v[ií]tima|trauma/i);
    expect(JSON.stringify(ws.model)).not.toMatch(/trauma/i);
  });

  it('quem não vê a ocorrência não a recebe na planilha', async () => {
    const wb = await planilha(await pedirComo('escalante', `espelho/exportar?dia=${DIA}`));
    const todo = JSON.stringify(wb.worksheets[0]!.model);
    expect(todo).not.toContain(ids.sb2);
    expect(todo).not.toContain('2ª SB');
    expect(todo).not.toContain('10ª SB');
  });
});

describe('os Incêndios florestais', () => {
  it('entram só os finalizados como Atendida em subgrupo que pede área, com a área como foi informada e o tempo de atuação', async () => {
    const r = await ler<IncendiosFlorestais>(await pedirComo('escalante', `incendios-florestais?dia=${DIA}`));
    expect(r.incendios.map((i) => i.id)).toEqual([o.mata]);
    expect(r.incendios[0]).toMatchObject({ municipio: 'Vila Fictícia', subgrupo: 'Em mata', area: { valor: 3.5, unidade: 'ha' }, guarnicoes: ['ABT-01', 'UR-01'] });
    // da primeira chegada (09:50, a UR) à última saída (11:40, a ABT): 1h50
    expect(r.incendios[0]!.tempoDeAtuacaoMinutos).toBe(110);
  });

  it('o trote em subgrupo que pede área, o subgrupo que não pede, a aberta e a de outro dia não entram', async () => {
    const todos = (await ler<IncendiosFlorestais>(await pedirComo('gestorGb', `incendios-florestais?dia=${DIA}`))).incendios.map((i) => i.id);
    expect(todos).not.toContain(o.mataTrote);
    expect(todos).not.toContain(o.terreno);
    expect(todos).not.toContain(o.ontem);
  });

  it('se uma guarnição chegou e não marcou a saída, o tempo de atuação fica em branco, e não o das outras', async () => {
    const todos = (await ler<IncendiosFlorestais>(await pedirComo('gestorGb', `incendios-florestais?dia=${DIA}`))).incendios;
    expect(todos.find((i) => i.id === o.outraSb)).toMatchObject({ tempoDeAtuacaoMinutos: null, area: { valor: 400, unidade: 'm2' }, sbSigla: '2ª SB' });
  });

  it('quem não vê a ocorrência não a recebe: nem na lista, nem na planilha', async () => {
    const r = await ler<IncendiosFlorestais>(await pedirComo('escalante', `incendios-florestais?dia=${DIA}`));
    expect(r.incendios.map((i) => i.id)).not.toContain(o.outraSb);
    const wb = await planilha(await pedirComo('escalante', `incendios-florestais/exportar?dia=${DIA}`));
    const ws = wb.worksheets[0]!;
    const linhas: unknown[][] = [];
    ws.eachRow((l) => linhas.push((l.values as unknown[]).slice(1)));
    expect(linhas.length).toBe(2); // o cabeçalho e o incêndio em mata
    expect(linhas[1]!.join('|')).toContain('Em mata');
    expect(JSON.stringify(linhas)).not.toContain('2ª SB');
  });
});

describe('a Tabela e o Histórico', () => {
  it('lista as ocorrências do dia, da mais recente para a mais antiga, com as contagens por estado', async () => {
    const t = await ler<TabelaDeOcorrencias>(await pedirComo('escalante', `tabela?dia=${DIA}`));
    expect(t.emAndamento).toBe(true);
    const horas = t.ocorrencias.map((x) => x.acionadaEm);
    expect(horas).toEqual([...horas].sort().reverse());
    // a anulada continua na lista (riscada pela tela) e a de ontem fica no Histórico
    expect(t.ocorrencias.map((x) => x.id)).toContain(o.anulada);
    expect(t.ocorrencias.map((x) => x.id)).not.toContain(o.ontem);
    expect(t.contagens).toEqual({ todas: 8, acionada: 0, em_andamento: 1, finalizada: 6, anulada: 1 });
  });

  it('o filtro por estado separa a anulada das finalizadas e o filtro por SB vale para a lista e para as contagens', async () => {
    const anuladas = await ler<TabelaDeOcorrencias>(await pedirComo('gestorGb', `tabela?dia=${DIA}&estado=anulada`));
    expect(anuladas.ocorrencias.map((x) => x.id)).toEqual([o.anulada]);
    const abertas = await ler<TabelaDeOcorrencias>(await pedirComo('gestorGb', `tabela?dia=${DIA}&estado=em_andamento`));
    expect(abertas.ocorrencias.map((x) => x.id)).toEqual([o.aberta]);
    const finalizadas = await ler<TabelaDeOcorrencias>(await pedirComo('gestorGb', `tabela?dia=${DIA}&estado=finalizada`));
    expect(finalizadas.ocorrencias.map((x) => x.id)).not.toContain(o.anulada);
    const daSb2 = await ler<TabelaDeOcorrencias>(await pedirComo('gestorGb', `tabela?dia=${DIA}&sb=${ids.sb2}`));
    expect(daSb2.ocorrencias.map((x) => x.id)).toEqual([o.outraSb]);
    expect(daSb2.contagens).toMatchObject({ todas: 1, finalizada: 1 });
  });

  it('um dia anterior é o Histórico', async () => {
    const t = await ler<TabelaDeOcorrencias>(await pedirComo('escalante', 'tabela?dia=2027-03-09'));
    expect(t.emAndamento).toBe(false);
    expect(t.ocorrencias.map((x) => x.id)).toEqual([o.ontem]);
  });

  it('quem não vê não recebe: a outra SB, a guarnição de outro dia e quem não tem acesso', async () => {
    const t = await ler<TabelaDeOcorrencias>(await pedirComo('escalante', `tabela?dia=${DIA}`));
    expect(t.ocorrencias.map((x) => x.id)).not.toContain(o.outraSb);
    expect(t.contagens.todas).toBe(t.ocorrencias.length);
    // o chefe lê o dia de hoje do GB, sem o número nem o estado das vítimas
    const doChefe = await ler<TabelaDeOcorrencias>(await pedir('chefe', `tabela?dia=${DIA}`));
    const atendida = doChefe.ocorrencias.find((x) => x.id === o.atendidaDe)!;
    expect(atendida).toMatchObject({ vitimasOmitidas: true, numeroDeVitimas: null, estadoDasVitimas: null });
    // num dia que passou, o chefe sem empenho não recebe nada
    expect((await ler<TabelaDeOcorrencias>(await pedir('chefe', 'tabela?dia=2027-03-09'))).ocorrencias).toEqual([]);
    // sem acesso nenhum, a lista vem vazia
    for (const quem of ['nada', 'folga'] as const) {
      const vazia = await ler<TabelaDeOcorrencias>(await pedir(quem, `tabela?dia=${DIA}`));
      expect(vazia.ocorrencias, quem).toEqual([]);
      expect(vazia.contagens.todas, quem).toBe(0);
    }
    expect((await ler<TabelaDeOcorrencias>(await pedirComo('semPapel', `tabela?dia=${DIA}`))).ocorrencias).toEqual([]);
  });

  it('o dia futuro é recusado na Tabela, no Espelho e nos Incêndios (e nas planilhas); o dia que corre vale até as 08h seguintes (6.212)', async () => {
    const FUTURO = '2027-03-11';
    const caminhos = (dia: string) => [`tabela?dia=${dia}`, `espelho?dia=${dia}`, `espelho/exportar?dia=${dia}`, `incendios-florestais?dia=${dia}`, `incendios-florestais/exportar?dia=${dia}`];
    for (const caminho of caminhos(FUTURO)) {
      const r = await pedirComo('escalante', caminho);
      expect(r.status, caminho).toBe(400);
      expect(((await r.json()) as { erro: string }).erro, caminho).toBe('Esse dia ainda não começou.');
    }
    for (const caminho of caminhos(DIA)) expect((await pedirComo('escalante', caminho)).status, caminho).toBe(200);
    try {
      // 07:30 de Recife do dia 11: o serviço do dia 10 ainda corre, o do dia 11 ainda não começou
      vi.setSystemTime(new Date('2027-03-11T10:30:00Z'));
      expect((await pedirComo('escalante', `tabela?dia=${FUTURO}`)).status).toBe(400);
      expect((await pedirComo('escalante', `tabela?dia=${DIA}`)).status).toBe(200);
      // 08:30: o dia 11 começou
      vi.setSystemTime(new Date('2027-03-11T11:30:00Z'));
      expect((await pedirComo('escalante', `tabela?dia=${FUTURO}`)).status).toBe(200);
    } finally {
      vi.setSystemTime(new Date(`${DIA}T15:00:00Z`));
    }
  });

  it('o relógio do aparelho até 5 minutos adiantado não derruba a tela: o dia seguinte vale a 4 minutos das 08h, não a 6 (6.212)', async () => {
    const SEGUINTE = '2027-03-11';
    const caminhos = (dia: string) => [`tabela?dia=${dia}`, `espelho?dia=${dia}`, `incendios-florestais?dia=${dia}`];
    try {
      // 07:56 de Recife do dia 11: o aparelho 4 minutos adiantado já pede o dia 11
      vi.setSystemTime(new Date('2027-03-11T10:56:00Z'));
      for (const caminho of caminhos(SEGUINTE)) expect((await pedirComo('escalante', caminho)).status, caminho).toBe(200);
      // o dia depois desse continua no futuro
      for (const caminho of caminhos('2027-03-12')) expect((await pedirComo('escalante', caminho)).status, caminho).toBe(400);
      // 07:54: seis minutos antes, passa da folga
      vi.setSystemTime(new Date('2027-03-11T10:54:00Z'));
      for (const caminho of caminhos(SEGUINTE)) {
        const r = await pedirComo('escalante', caminho);
        expect(r.status, caminho).toBe(400);
        expect(((await r.json()) as { erro: string }).erro, caminho).toBe('Esse dia ainda não começou.');
      }
    } finally {
      vi.setSystemTime(new Date(`${DIA}T15:00:00Z`));
    }
  });

  it('o filtro inválido é recusado', async () => {
    expect((await pedirComo('escalante', 'tabela?estado=qualquer')).status).toBe(400);
    expect((await pedirComo('escalante', 'tabela?sb=nao-e-id')).status).toBe(400);
  });
});
