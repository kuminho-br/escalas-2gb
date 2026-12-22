import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, LinhaEscala, MapaDoLote, PainelDoDia, Servico } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.84: escalar e remover em lote na Grade geral. Dezembro de 2026; três militares fictícios; o JES (PJES) e o Pronto (ordinário), turnos A (7h às 19h) e B (19h às 7h).
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: dia(i + 1), diaDaSemana: (2 + i) % 7, feriado: null }));
const JES = { id: 's-jes', nome: 'JES', cor: '#6E56A8', tipo: 'pjes' as const, consideraVoluntariado: true };
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const, consideraVoluntariado: false };
const bloco = (id: string, s: typeof JES | typeof PRONTO, letra: 'A' | 'B' = 'A', escalaNome?: string): BlocoDaGrade => ({ alocacaoId: id, servico: s, letra, inicio: '07:00', fim: '19:00', permuta: null, ...(escalaNome ? { escalaNome } : {}) });
const linha = (nome: string, dias: LinhaDaGrade['dias'] = {}): LinhaDaGrade => ({
  militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, matricula: '100001-1', jornada: 'pronto', dias, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0,
});
const gradeCom = (a: LinhaDaGrade['dias'] = {}, b: LinhaDaGrade['dias'] = {}): GradeDoMes => ({ mes: MES, dias: DIAS, grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [linha('ANDRADE', a), linha('BRAVO', b), linha('CORDEIRO')] }] });
const ESCALAS: LinhaEscala[] = [{ id: 'e-1', nome: 'Ordinário', ativa: true, servicos: ['JES', 'Pronto'], montaBlocosVoluntariado: false, distribuicao: 'pre_escala' }];
const turno = (id: string, letra: 'A' | 'B') => ({ id, letra, inicio: letra === 'A' ? '07:00' : '19:00', fim: letra === 'A' ? '19:00' : '07:00', duracaoMinutos: 720, turnosPadrao: [] });
const servico = (s: typeof JES | typeof PRONTO, ids: [string, string]): Servico => ({ ...s, operacao: null, rotuloImpressao: null, tiraDoExpediente: false, semEscala: false, ativo: true, fixo: true, turnos: [turno(ids[0], 'A'), turno(ids[1], 'B')] });
const SERVICOS = [servico(JES, ['t-jes-a', 't-jes-b']), servico(PRONTO, ['t-pronto-a', 't-pronto-b'])];
const MILITARES = ['ANDRADE', 'BRAVO', 'CORDEIRO'];
const VAGAS: MapaDoLote['vagas'] = [{ guarnicaoId: 'g-abt', funcaoId: 'f-mot', rotulo: 'Motorista, ABT' }, { guarnicaoId: 'g-abt', funcaoId: 'f-chefe', rotulo: 'Chefe, ABT' }];
const FRASE_DA_COTA = 'A cota de JES em dezembro de 2026 acabou. Para escalar mais, aumente a cota na tela Cotas.';
const mapa = (motivos: Record<string, string | null> = {}, cota: MapaDoLote['cota'] = { quantidade: 10, usadas: 2, fraseEsgotada: FRASE_DA_COTA }): MapaDoLote => ({
  turnoId: 't-jes-a', servico: 'JES', cota,
  celulas: MILITARES.flatMap((n) => DIAS.map((d) => ({ militarId: `m-${n}`, data: d.data, motivo: motivos[`${n}|${d.data}`] ?? null }))),
  vagas: VAGAS,
});
const SEM_VOLUNTARIADO = 'Não marcou voluntariado neste horário';
/** O mapa com células que só o voluntariado trava: `sobra` é o que resta sem ele. */
const mapaSemVoluntariado = (sobra: Record<string, string | null>): MapaDoLote => {
  const m = mapa(Object.fromEntries(Object.keys(sobra).map((k) => [k, SEM_VOLUNTARIADO])));
  return { ...m, celulas: m.celulas.map((c) => (c.motivo === SEM_VOLUNTARIADO ? { ...c, motivoSemVoluntariado: sobra[`${c.militarId.slice(2)}|${c.data}`]! } : c)) };
};
const painel = (): PainelDoDia =>
  ({
    opcoes: [
      { escalaId: 'e-1', escala: 'Ordinário', inicio: '07:00', fim: '19:00', guarnicaoId: 'g-abt', guarnicao: 'ABT', funcaoId: 'f-mot', funcao: 'Motorista', servicos: [{ servicoId: 's-jes', turnoId: 't-jes-a', nome: 'JES', semVoluntariado: false }], semVoluntariado: false, ordinario: true },
      { escalaId: 'e-1', escala: 'Ordinário', inicio: '07:00', fim: '19:00', guarnicaoId: null, guarnicao: null, funcaoId: null, funcao: null, servicos: [{ servicoId: 's-jes', turnoId: 't-jes-a', nome: 'JES', semVoluntariado: false }], semVoluntariado: false, ordinario: true },
    ],
  }) as unknown as PainelDoDia;

function api(extra: Parameters<typeof simularApi>[0] = {}, g: GradeDoMes = gradeCom()) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200, corpo: g },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: ESCALAS },
    'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: SERVICOS },
    [`GET /api/escalas/e-1/mes/${MES}/lote`]: { status: 200, corpo: mapa() },
    'POST /api/escalas/e-1/alocacoes': { status: 201, corpo: { alocacaoId: 'n-1' } },
    ...extra,
  });
  // 6.279: depois de cada gravação o lote lê só a linha de quem foi mexido: a resposta traz as linhas pedidas, como estão na Grade
  const original = f.getMockImplementation()!;
  f.mockImplementation(async (entrada, init) => {
    const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, 'http://localhost');
    if (url.pathname !== `/api/unidades/u-1sb/grade/${MES}/linhas`) return original(entrada, init);
    const pedidos = new Set((url.searchParams.get('militares') ?? '').split(','));
    const grupos = g.grupos.map((gr) => ({ chave: gr.chave, linhas: gr.linhas.filter((l) => pedidos.has(l.militarId)) })).filter((gr) => gr.linhas.length);
    return new Response(JSON.stringify({ grupos }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  return f;
}
const LEITURA_DO_MAPA = `GET /api/escalas/e-1/mes/${MES}/lote`;
const LEITURA_DA_GRADE = `GET /api/unidades/u-1sb/grade/${MES}`;
const LEITURA_DAS_LINHAS = `GET /api/unidades/u-1sb/grade/${MES}/linhas`;
const celula = (nome: string, n: number) => screen.findByRole('button', { name: new RegExp(`^SD ${nome}, dia ${n}:`) });
const ligar = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Em lote' }));
  return screen.findByRole('region', { name: 'Lote' });
};
const livre = async (nome: string, n: number) => {
  const c = await celula(nome, n);
  await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'livre'));
  return c;
};

afterEach(() => localStorage.clear());

describe('o lote na Grade (6.84)', () => {
  it('Em lote liga a faixa e desliga o modo Permutas (e o contrário)', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    const permutas = await screen.findByRole('button', { name: /^Permutas/ });
    await userEvent.click(permutas);
    expect(permutas).toHaveAttribute('aria-pressed', 'true');
    const faixa = await ligar();
    expect(permutas).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Em lote' })).toHaveAttribute('aria-pressed', 'true');
    // a faixa abre com Escalar, o primeiro serviço, o primeiro turno e "Vaga: sem função"
    expect(within(faixa).getByRole('button', { name: 'Escalar' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(faixa).getByRole('combobox', { name: 'Serviço' })).toHaveDisplayValue('Serviço: JES');
    expect(within(faixa).getByRole('combobox', { name: 'Turno' })).toHaveDisplayValue('Turno A, 07:00 às 19:00');
    expect(within(faixa).getByRole('combobox', { name: 'Vaga' })).toHaveDisplayValue('Vaga: sem função');
    expect(within(faixa).getByText('Feitos neste lote: 0. Resta da cota: 8.')).toBeInTheDocument();
    // ligar as Permutas fecha o lote
    await userEvent.click(permutas);
    expect(screen.queryByRole('region', { name: 'Lote' })).toBeNull();
    expect(permutas).toHaveAttribute('aria-pressed', 'true');
  });

  it('clicar na célula livre escala na hora e marca com o contorno vinho', async () => {
    const f = api();
    abrir(`/grade?mes=${MES}`);
    await ligar();
    const c = await livre('ANDRADE', 5);
    await userEvent.click(c);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e-1/alocacoes')).toEqual({ militarId: 'm-ANDRADE', data: dia(5), turnoId: 't-jes-a', guarnicaoId: null, funcaoId: null }));
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    expect(c).toHaveClass('ring-vinho-texto');
    expect(screen.getByText(/^Feitos neste lote: 1\./)).toBeInTheDocument();
  });

  it('a célula travada não tem clique e mostra o motivo na dica; no toque, na faixa', async () => {
    const f = api({ [`GET /api/escalas/e-1/mes/${MES}/lote`]: { status: 200, corpo: mapa({ [`BRAVO|${dia(5)}`]: 'Afastado' }) } });
    abrir(`/grade?mes=${MES}`);
    await ligar();
    const c = await celula('BRAVO', 5);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'travada'));
    expect(c).toHaveAttribute('aria-disabled', 'true');
    expect(c).toHaveAttribute('title', 'Afastado');
    expect(c).toHaveClass('lote-travada');
    await userEvent.click(c);
    // no toque não há dica: o motivo aparece na faixa, e nada é gravado
    expect(await screen.findByRole('alert')).toHaveTextContent('Afastado');
    expect(chamadasA(f, 'POST /api/escalas/e-1/alocacoes')).toBe(0);
  });

  // 6.95: o dia fora do vínculo só trava no lote (a célula abre normal fora dele), com o motivo, mesmo que o mapa o dê como livre
  it('no lote, dia fora do vínculo fica travado com o motivo; com serviço desta unidade, não', async () => {
    const g = gradeCom();
    g.grupos[0]!.linhas[0] = { ...g.grupos[0]!.linhas[0]!, dias: { [dia(6)]: [bloco('a-aqui', PRONTO)] }, foraDoVinculo: [dia(5), dia(6)] };
    const f = api({}, g);
    abrir(`/grade?mes=${MES}`);
    await ligar();
    await livre('ANDRADE', 6);
    const c = await celula('ANDRADE', 5);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'travada'));
    expect(c).toHaveAttribute('title', 'Fora do período em que este militar está nesta unidade.');
    await userEvent.click(c);
    expect(await screen.findByRole('alert')).toHaveTextContent('Fora do período em que este militar está nesta unidade.');
    expect(chamadasA(f, 'POST /api/escalas/e-1/alocacoes')).toBe(0);
  });

  // 6.103: o externo sem vínculo no mês vem com todos os dias fora; o mapa não o traz, e o lote diz o mesmo motivo do painel
  it('no lote, o externo sem vínculo nenhum fica travado com o motivo, também no dia em que já tem serviço aqui', async () => {
    const externo: LinhaDaGrade = { ...linha('SOLTO', { [dia(6)]: [bloco('a-solto', PRONTO)] }), foraDoVinculo: DIAS.map((d) => d.data) };
    const g = gradeCom();
    api({}, { ...g, grupos: [...g.grupos, { chave: 'outras', nome: 'Externos', linhas: [externo] }] });
    abrir(`/grade?mes=${MES}`);
    await ligar();
    await livre('ANDRADE', 6);
    for (const n of [5, 6]) {
      const c = await celula('SOLTO', n);
      await waitFor(() => expect(c).toHaveAttribute('title', 'Fora do período em que este militar está nesta unidade.'));
      expect(c).toHaveAttribute('data-lote-estado', 'travada');
    }
  });

  it('na terceira escalada a cota acaba e as livres travam, sem ler o mapa de novo', async () => {
    // o mapa fica como foi lido (3 na cota, nenhuma usada): quem acerta a cota é a tela, a cada escalada do lote
    const f = api({ [`GET /api/escalas/e-1/mes/${MES}/lote`]: { status: 200, corpo: mapa({}, { quantidade: 3, usadas: 0, fraseEsgotada: FRASE_DA_COTA }) } });
    abrir(`/grade?mes=${MES}`);
    await ligar();
    expect(await screen.findByText(/Resta da cota: 3\./)).toBeInTheDocument();
    for (const n of [5, 6, 7]) {
      const c = await livre('ANDRADE', n);
      await userEvent.click(c);
      await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    }
    const outra = await celula('CORDEIRO', 9);
    await waitFor(() => expect(outra).toHaveAttribute('data-lote-estado', 'travada'));
    expect(outra).toHaveAttribute('title', FRASE_DA_COTA);
    expect(screen.getByText(/Resta da cota: 0\./)).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/escalas/e-1/alocacoes')).toBe(3);
    expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(1);
    // ligar "Ignorar voluntariado" não muda a cota: a conta do lote continua
    await userEvent.click(screen.getByRole('checkbox', { name: 'Ignorar voluntariado' }));
    expect(await celula('CORDEIRO', 9)).toHaveAttribute('data-lote-estado', 'travada');
    expect(screen.getByText(/Resta da cota: 0\./)).toBeInTheDocument();
  });

  it('desfazer devolve a cota: a célula travada pela cota volta a ficar livre, com uma leitura do mapa ao fim e a Grade só na linha dele', async () => {
    const f = api({ [`GET /api/escalas/e-1/mes/${MES}/lote`]: { status: 200, corpo: mapa({}, { quantidade: 1, usadas: 0, fraseEsgotada: FRASE_DA_COTA }) }, 'POST /api/alocacoes/n-1/desfazer-escalada': { status: 200, corpo: { escalaId: 'e-1', mes: MES } } });
    abrir(`/grade?mes=${MES}`);
    await ligar();
    const c = await livre('ANDRADE', 5);
    await userEvent.click(c);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    const outra = await celula('CORDEIRO', 9);
    await waitFor(() => expect(outra).toHaveAttribute('data-lote-estado', 'travada'));
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    const historico = await screen.findByRole('complementary', { name: 'Feito neste lote' });
    await userEvent.click(within(historico).getByRole('button', { name: /^Desfazer:/ }));
    await waitFor(() => expect(outra).toHaveAttribute('data-lote-estado', 'livre'));
    expect(screen.getByText(/Resta da cota: 1\./)).toBeInTheDocument();
    // o mapa é lido uma vez ao fim do desfazer (devolve a cota, a vaga e a própria célula); a Grade, só a linha dele
    await waitFor(() => expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(2));
    expect(chamadasA(f, LEITURA_DA_GRADE)).toBe(1);
  });

  // 6.279 (revisão): o mapa lido entre a escalada e o Desfazer já a traz ("Já está neste turno."); depois do Desfazer a célula tem de voltar a ficar livre, sem "Atualizar o mapa"
  it('desfazer uma escalada que o mapa relido já mostrava devolve a célula, sem ficar "Já está neste turno."', async () => {
    let escalada = false;
    let desfeita = false;
    const f = api({ 'POST /api/escalas/e-1/alocacoes': { status: 201, corpo: { alocacaoId: 'n-1' } }, 'POST /api/alocacoes/n-1/desfazer-escalada': { status: 200, corpo: { escalaId: 'e-1', mes: MES } } });
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = String(entrada);
      if (url.includes('/alocacoes') && (init?.method ?? 'GET') === 'POST') escalada = !url.includes('desfazer-escalada');
      if (url.includes('desfazer-escalada')) desfeita = true;
      if (!url.includes(`/api/escalas/e-1/mes/${MES}/lote`)) return original(entrada, init);
      const aindaEscalada = escalada && !desfeita;
      return new Response(JSON.stringify(mapa(aindaEscalada ? { [`ANDRADE|${dia(5)}`]: 'Já está neste turno.' } : {})), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const c = await livre('ANDRADE', 5);
    await userEvent.click(c);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    // o mapa é lido de novo no meio (Atualizar o mapa): agora ele traz a escalada
    await userEvent.click(within(faixa).getByRole('button', { name: 'Atualizar o mapa' }));
    await waitFor(() => expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(2));
    await userEvent.click(within(faixa).getByRole('button', { name: 'Desfazer' }));
    await userEvent.click(within(await screen.findByRole('complementary', { name: 'Feito neste lote' })).getByRole('button', { name: /^Desfazer:/ }));
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'livre'));
  });

  // 6.279: o mapa é lido uma vez por escolha; cada clique lê só a linha do militar, nem a Grade inteira nem o mapa
  it('três cliques leem o mapa uma vez, a Grade inteira uma vez e a linha de cada militar', async () => {
    const f = api();
    abrir(`/grade?mes=${MES}`);
    await ligar();
    for (const [nome, n] of [['ANDRADE', 5], ['BRAVO', 6], ['CORDEIRO', 7]] as const) {
      const c = await livre(nome, n);
      await userEvent.click(c);
      await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    }
    await waitFor(() => expect(chamadasA(f, LEITURA_DAS_LINHAS)).toBe(3));
    expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(1);
    expect(chamadasA(f, LEITURA_DA_GRADE)).toBe(1);
  });

  it('o Remover relê só a linha do militar; trocar de modo e voltar lê o mapa de novo', async () => {
    const f = api({ 'DELETE /api/alocacoes/a-1': { status: 200, corpo: { escalaId: null, remocaoId: 'r-1' } } }, gradeCom({ [dia(5)]: [bloco('a-1', JES)] }));
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await livre('CORDEIRO', 9);
    expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(1);
    await userEvent.click(within(faixa).getByRole('button', { name: 'Remover' }));
    const c = await celula('ANDRADE', 5);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'alvo'));
    await userEvent.click(c);
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-1')).toBe(1));
    await waitFor(() => expect(chamadasA(f, LEITURA_DAS_LINHAS)).toBe(1));
    expect(chamadasA(f, LEITURA_DA_GRADE)).toBe(1);
    expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(1);
    await userEvent.click(within(faixa).getByRole('button', { name: 'Escalar' }));
    await livre('CORDEIRO', 9);
    await waitFor(() => expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(2));
  });

  it('"Atualizar o mapa" relê o mapa e mostra o que outra pessoa lançou enquanto isso; aparece no Escalar e no Remover', async () => {
    let outraPessoaLancou = false;
    const f = api();
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = String(entrada);
      if (!url.includes(`/api/escalas/e-1/mes/${MES}/lote`)) return original(entrada, init);
      return new Response(JSON.stringify(mapa(outraPessoaLancou ? { [`BRAVO|${dia(6)}`]: 'Já está neste turno.' } : {})), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const bravo = await livre('BRAVO', 6);
    expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(1);
    outraPessoaLancou = true;
    await userEvent.click(within(faixa).getByRole('button', { name: 'Atualizar o mapa' }));
    await waitFor(() => expect(bravo).toHaveAttribute('data-lote-estado', 'travada'));
    expect(bravo).toHaveAttribute('title', 'Já está neste turno.');
    expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(2);
    // no Remover o botão também está (6.294, item 258)
    await userEvent.click(within(faixa).getByRole('button', { name: 'Remover' }));
    expect(within(faixa).getByRole('button', { name: 'Atualizar o mapa' })).toBeEnabled();
  });

  // 6.294 (item 258): no Remover não há mapa do lote (o que acende é a própria Grade); "Atualizar o mapa" relê a Grade, para ver o que outra pessoa lançou, e não grava nada
  it('no Remover, "Atualizar o mapa" relê a Grade e mostra o que outra pessoa lançou, sem gravar nada, e fica desligado enquanto lê', async () => {
    let outraPessoaLancou = false;
    let segurar: Promise<void> | null = null;
    const f = api();
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, 'http://localhost');
      if (url.pathname !== `/api/unidades/u-1sb/grade/${MES}` || (init?.method ?? 'GET') !== 'GET') return original(entrada, init);
      if (segurar) await segurar;
      return new Response(JSON.stringify(outraPessoaLancou ? gradeCom({ [dia(5)]: [bloco('a-1', JES)] }) : gradeCom()), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await userEvent.click(within(faixa).getByRole('button', { name: 'Remover' }));
    const c = await celula('ANDRADE', 5);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'apagada'));
    const lerGrade = chamadasA(f, LEITURA_DA_GRADE);
    const lerMapa = chamadasA(f, LEITURA_DO_MAPA);
    const leituras = () => f.mock.calls.filter(([, init]) => (init?.method ?? 'GET').toUpperCase() === 'GET').map(([url]) => new URL(String(url), 'http://localhost').pathname).filter((u) => u.startsWith('/api/') && !u.startsWith('/api/eu'));
    const antes = leituras().length;
    outraPessoaLancou = true;
    let liberar!: () => void;
    segurar = new Promise<void>((ok) => { liberar = ok; });
    await userEvent.click(within(faixa).getByRole('button', { name: 'Atualizar o mapa' }));
    const lendo = await within(faixa).findByRole('button', { name: 'Atualizando…' });
    expect(lendo).toBeDisabled();
    liberar();
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'alvo'));
    expect(within(faixa).getByRole('button', { name: 'Atualizar o mapa' })).toBeEnabled();
    expect(chamadasA(f, LEITURA_DA_GRADE)).toBe(lerGrade + 1);
    // só a Grade é lida de novo: nenhuma outra leitura (busca, painel do dia, painel do mês) acompanha o botão
    expect(leituras().slice(antes)).toEqual([`/api/unidades/u-1sb/grade/${MES}`]);
    // não lê o mapa do lote (o Remover não o usa) e não grava nada
    expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(lerMapa);
    // (as leituras que o site faz por POST, como o registro de acesso e as marcas das notas, não gravam nada na escala)
    expect(f.mock.calls.filter(([url, init]) => /\/alocacoes|\/escalas\//.test(String(url)) && ['POST', 'PUT', 'PATCH', 'DELETE'].includes((init?.method ?? 'GET').toUpperCase()))).toEqual([]);
  });

  it('a recusa do servidor (a cota usada por outra pessoa) fica na faixa, trava a célula, entra no histórico como "Não gravado" e lê o mapa de novo', async () => {
    const f = api({ 'POST /api/escalas/e-1/alocacoes': { status: 409, corpo: { erro: FRASE_DA_COTA } } });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const c = await livre('CORDEIRO', 8);
    await userEvent.click(c);
    expect(await screen.findByRole('alert')).toHaveTextContent('A cota de JES em dezembro de 2026 acabou.');
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'travada'));
    // o mapa é lido de novo (o que traz o estado de agora), e a Grade, só a linha dele
    await waitFor(() => expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(2));
    expect(chamadasA(f, LEITURA_DA_GRADE)).toBe(1);
    await userEvent.click(within(faixa).getByRole('button', { name: 'Desfazer' }));
    const historico = await screen.findByRole('complementary', { name: 'Feito neste lote' });
    const itens = within(historico).getAllByRole('listitem');
    expect(itens).toHaveLength(1);
    expect(itens[0]).toHaveAttribute('data-estado', 'nao-gravado');
    expect(itens[0]).toHaveTextContent(`Não gravado: SD CORDEIRO, dia 08, ${FRASE_DA_COTA}`);
    // não foi feito: sem "Desfazer" no item, fora da conta dos feitos e sem o que desfazer em "Desfazer tudo"
    expect(within(itens[0]!).queryByRole('button')).toBeNull();
    expect(within(faixa).getByText(/^Feitos neste lote: 0\./)).toBeInTheDocument();
    expect(within(historico).getByRole('button', { name: 'Desfazer tudo' })).toBeDisabled();
  });

  it('a recusa do Remover também fica no histórico como "Não gravado", sem ler o mapa', async () => {
    const f = api({ 'DELETE /api/alocacoes/a-1': { status: 409, corpo: { erro: 'A escala mudou.' } } }, gradeCom({ [dia(5)]: [bloco('a-1', JES)] }));
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await userEvent.click(within(faixa).getByRole('button', { name: 'Remover' }));
    const c = await celula('ANDRADE', 5);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'alvo'));
    await userEvent.click(c);
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-1')).toBe(1));
    await userEvent.click(within(faixa).getByRole('button', { name: 'Desfazer' }));
    const historico = await screen.findByRole('complementary', { name: 'Feito neste lote' });
    expect(within(historico).getAllByRole('listitem')[0]).toHaveTextContent('Não gravado: SD ANDRADE, dia 05, A escala mudou.');
    expect(chamadasA(f, LEITURA_DO_MAPA)).toBe(1);
  });

  it('Escolher a cada clique abre as plaquinhas com Sem função primeiro; Esc fecha sem gravar', async () => {
    const f = api({ [`GET /api/unidades/u-1sb/grade/${MES}/militares/m-ANDRADE/dias/${dia(5)}`]: { status: 200, corpo: painel() } });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Vaga' }), 'cada');
    await userEvent.click(await livre('ANDRADE', 5));
    const menu = await screen.findByRole('dialog', { name: 'Escolher a vaga' });
    await waitFor(() => expect(within(menu).getAllByRole('button').map((b) => b.textContent)).toEqual(['Sem função', 'Motorista, ABT']));
    expect(within(menu).queryByRole('button', { name: 'Cancelar' })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Escolher a vaga' })).toBeNull());
    expect(chamadasA(f, 'POST /api/escalas/e-1/alocacoes')).toBe(0);
    // o lote continua ligado
    expect(screen.getByRole('region', { name: 'Lote' })).toBeInTheDocument();
    // escolher grava e fecha
    await userEvent.click(await livre('ANDRADE', 5));
    await userEvent.click(await within(await screen.findByRole('dialog', { name: 'Escolher a vaga' })).findByRole('button', { name: 'Motorista, ABT' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e-1/alocacoes')).toMatchObject({ guarnicaoId: 'g-abt', funcaoId: 'f-mot' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Escolher a vaga' })).toBeNull());
  });

  it('Remover acende só o serviço e o turno escolhidos, e o clique tira na hora', async () => {
    const f = api(
      { 'DELETE /api/alocacoes/a-2': { status: 200, corpo: { escalaId: null, remocaoId: 'r-2' } } },
      gradeCom({ [dia(5)]: [bloco('a-1', JES), bloco('a-2', PRONTO)] }),
    );
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await userEvent.click(within(faixa).getByRole('button', { name: 'Remover' }));
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Serviço' }), 'e-1|s-pronto');
    const c = await celula('ANDRADE', 5);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'alvo'));
    // só o Pronto A acende (contorno tracejado); o JES do mesmo dia apaga
    const acesos = [...c.querySelectorAll('[data-aceso]')];
    expect(acesos).toHaveLength(1);
    expect(acesos[0]).toHaveClass('escolha-alvo');
    expect(c.querySelectorAll('span.opacity-20')).toHaveLength(1);
    // a célula sem nada para tirar fica apagada e sem clique
    expect(await celula('CORDEIRO', 5)).toHaveAttribute('data-lote-estado', 'apagada');
    await userEvent.click(c);
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-2')).toBe(1));
    expect(chamadasA(f, 'DELETE /api/alocacoes/a-1')).toBe(0);
  });

  const remover = async () => {
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await userEvent.click(within(faixa).getByRole('button', { name: 'Remover' }));
    return faixa;
  };
  const grupo = (nome: string, n: number) => screen.findByRole('group', { name: new RegExp(`^SD ${nome}, dia ${n}:`) });
  const APAGAR = { 'DELETE /api/alocacoes/a-1': { status: 200, corpo: { escalaId: null, remocaoId: 'r-1' } }, 'DELETE /api/alocacoes/a-2': { status: 200, corpo: { escalaId: null, remocaoId: 'r-2' } } };

  it('o Remover abre em "Serviço: Todos", sem o Turno nem a caixa "Qualquer serviço", com todos os quadradinhos acesos (6.187)', async () => {
    api({}, gradeCom({ [dia(5)]: [bloco('a-1', JES), bloco('a-2', PRONTO)] }));
    const faixa = await remover();
    expect(within(faixa).getByRole('combobox', { name: 'Serviço' })).toHaveDisplayValue('Serviço: Todos');
    expect(within(faixa).queryByRole('combobox', { name: 'Turno' })).toBeNull();
    expect(within(faixa).queryByRole('checkbox', { name: 'Qualquer serviço' })).toBeNull();
    const c = await grupo('ANDRADE', 5);
    expect(c.querySelectorAll('[data-aceso]')).toHaveLength(2);
    // um serviço escolhido traz o Turno de volta
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Serviço' }), 'e-1|s-pronto');
    expect(within(faixa).getByRole('combobox', { name: 'Turno' })).toBeInTheDocument();
  });

  it('com dois serviços na célula, o clique no quadradinho tira só aquele; o outro fica aceso e sai com outro clique (Review Focus 3)', async () => {
    const f = api(APAGAR, gradeCom({ [dia(5)]: [bloco('a-1', JES), bloco('a-2', PRONTO)] }));
    await remover();
    const c = await grupo('ANDRADE', 5);
    await userEvent.click(within(c).getByRole('button', { name: 'Tirar Pronto A, SD ANDRADE, dia 5' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-2')).toBe(1));
    expect(chamadasA(f, 'DELETE /api/alocacoes/a-1')).toBe(0);
    // o clique no quadradinho não passa para a célula (senão a faixa mandaria clicar nele)
    expect(screen.queryByText('Clique no quadradinho do serviço que sai.')).toBeNull();
    // sobrou um só aceso: a célula inteira volta a ser o alvo
    const resto = await celula('ANDRADE', 5);
    await waitFor(() => expect(resto).toHaveAttribute('data-lote-estado', 'alvo'));
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(resto);
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-1')).toBe(1));
  });

  it('tirado um quadradinho pelo teclado, o foco fica na célula, e não no começo da página', async () => {
    let soltar!: () => void;
    const espera = new Promise<void>((r) => (soltar = r));
    const f = api({ 'DELETE /api/alocacoes/a-2': { status: 200, corpo: { escalaId: null, remocaoId: 'r-2' }, espera } }, gradeCom({ [dia(5)]: [bloco('a-1', JES), bloco('a-2', PRONTO)] }));
    await remover();
    const c = await grupo('ANDRADE', 5);
    within(c).getByRole('button', { name: 'Tirar Pronto A, SD ANDRADE, dia 5' }).focus();
    await userEvent.keyboard('{Enter}');
    // enquanto grava
    await waitFor(async () => expect(await celula('ANDRADE', 5)).toHaveFocus());
    soltar();
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-2')).toBe(1));
    await waitFor(async () => expect(await celula('ANDRADE', 5)).toHaveAttribute('data-lote-estado', 'alvo'));
    expect(await celula('ANDRADE', 5)).toHaveFocus();
  });

  it('se a remoção pelo quadradinho falha, o foco volta a um quadradinho', async () => {
    api({ 'DELETE /api/alocacoes/a-2': { status: 409, corpo: { erro: 'A escala mudou.' } } }, gradeCom({ [dia(5)]: [bloco('a-1', JES), bloco('a-2', PRONTO)] }));
    await remover();
    within(await grupo('ANDRADE', 5)).getByRole('button', { name: 'Tirar Pronto A, SD ANDRADE, dia 5' }).focus();
    await userEvent.keyboard('{Enter}');
    await screen.findByText('A escala mudou.');
    await waitFor(async () => expect(within(await grupo('ANDRADE', 5)).getAllByRole('button')).toContain(document.activeElement));
  });

  it('com dois acesos, o clique fora dos quadradinhos não tira nada: a faixa diz onde clicar', async () => {
    const f = api(APAGAR, gradeCom({ [dia(5)]: [bloco('a-1', JES), bloco('a-2', PRONTO)] }));
    const faixa = await remover();
    await userEvent.click(await grupo('ANDRADE', 5));
    expect(await within(faixa).findByText('Clique no quadradinho do serviço que sai.')).toBeInTheDocument();
    expect(chamadasA(f, 'DELETE /api/alocacoes/a-1') + chamadasA(f, 'DELETE /api/alocacoes/a-2')).toBe(0);
  });

  it('com um só serviço na célula, clicar em qualquer parte dela o tira', async () => {
    const f = api(APAGAR, gradeCom({ [dia(5)]: [bloco('a-1', JES)] }));
    await remover();
    const c = await celula('ANDRADE', 5);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'alvo'));
    await userEvent.click(c);
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-1')).toBe(1));
  });

  it('dois serviços com o mesmo nome, de escalas diferentes: os botões dizem de qual escala são (item 97)', async () => {
    api({}, gradeCom({ [dia(5)]: [bloco('a-1', PRONTO, 'A', 'Escala X'), bloco('a-2', PRONTO, 'A', 'Escala Y')] }));
    await remover();
    const c = await grupo('ANDRADE', 5);
    expect(within(c).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Tirar Pronto A (Escala X), SD ANDRADE, dia 5', 'Tirar Pronto A (Escala Y), SD ANDRADE, dia 5']);
  });

  it('o histórico desfaz um clique e risca; Desfazer tudo para no primeiro erro', async () => {
    let n = 0;
    const f = api({
      'DELETE /api/alocacoes/x': { status: 200, corpo: {} },
      'POST /api/alocacoes/n-3/desfazer-escalada': { status: 200, corpo: { escalaId: 'e-1', mes: MES } },
      'POST /api/alocacoes/n-2/desfazer-escalada': { status: 409, corpo: { erro: 'A escala mudou desde então. Não dá mais para desfazer.' } },
      'POST /api/alocacoes/n-1/desfazer-escalada': { status: 200, corpo: { escalaId: 'e-1', mes: MES } },
    });
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if (new URL(url, 'http://localhost').pathname === '/api/escalas/e-1/alocacoes' && init?.method === 'POST') {
        n++;
        return new Response(JSON.stringify({ alocacaoId: `n-${n}` }), { status: 201, headers: { 'Content-Type': 'application/json' } });
      }
      return original(entrada, init);
    });
    abrir(`/grade?mes=${MES}`);
    await ligar();
    for (const d of [5, 6, 7]) {
      const c = await livre('ANDRADE', d);
      await userEvent.click(c);
      await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    }
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    const historico = await screen.findByRole('complementary', { name: 'Feito neste lote' });
    const itens = () => within(historico).getAllByRole('listitem');
    // o mais novo em cima
    expect(itens().map((i) => i.textContent)).toEqual([expect.stringContaining('dia 7'), expect.stringContaining('dia 6'), expect.stringContaining('dia 5')]);
    // desfaz um: ele fica riscado como desfeito
    await userEvent.click(within(historico).getByRole('button', { name: /^Desfazer: SD ANDRADE, dia 7/ }));
    await waitFor(() => expect(itens()[0]).toHaveAttribute('data-estado', 'desfeito'));
    expect(corpoEnviado(f, 'POST /api/alocacoes/n-3/desfazer-escalada')).toEqual({ guarnicaoId: null, funcaoId: null });
    // Desfazer tudo: do mais novo ao mais antigo, e para no primeiro que falha (o do dia 6); o do dia 5 fica como estava
    await userEvent.click(within(historico).getByRole('button', { name: 'Desfazer tudo' }));
    await waitFor(() => expect(itens()[1]).toHaveAttribute('data-estado', 'nao-desfeito'));
    expect(itens()[1]).toHaveTextContent('não desfeita: A escala mudou desde então. Não dá mais para desfazer.');
    expect(itens()[2]).toHaveAttribute('data-estado', 'feito');
    expect(chamadasA(f, 'POST /api/alocacoes/n-1/desfazer-escalada')).toBe(0);
  });

  // 6.163.1 (Review Focus 3): o aviso do adjunto de dia na resposta de uma escalada do lote aparece em atenção, e o "Desfazer" do lote continua na tela
  it('o lote com o aviso do adjunto em um dos militares: a frase aparece em atenção, e o Desfazer e o histórico seguem inteiros', async () => {
    const FRASE = 'SD ANDRADE é mais antigo que o graduado de dia (SD ROCHA).';
    const f = api();
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if (new URL(url, 'http://localhost').pathname === '/api/escalas/e-1/alocacoes' && init?.method === 'POST') {
        const { militarId } = JSON.parse(String(init.body)) as { militarId: string };
        const corpo = militarId === 'm-ANDRADE' ? { alocacaoId: 'n-1', aviso: FRASE } : { alocacaoId: 'n-2' };
        return new Response(JSON.stringify(corpo), { status: 201, headers: { 'Content-Type': 'application/json' } });
      }
      return original(entrada, init);
    });
    abrir(`/grade?mes=${MES}`);
    await ligar();
    const primeira = await livre('ANDRADE', 5);
    await userEvent.click(primeira);
    expect((await screen.findByText(FRASE)).closest('[role="status"]')).toHaveAttribute('data-tom', 'atencao');
    // o segundo militar, sem aviso: a frase do primeiro segue na tela, e nada some do lote
    const segunda = await livre('BRAVO', 5);
    await userEvent.click(segunda);
    await waitFor(() => expect(segunda).toHaveAttribute('data-lote-estado', 'feita'));
    expect(primeira).toHaveAttribute('data-lote-estado', 'feita');
    expect(screen.getByText(FRASE).closest('[role="status"]')).toHaveAttribute('data-tom', 'atencao');
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    const historico = await screen.findByRole('complementary', { name: 'Feito neste lote' });
    expect(within(historico).getAllByRole('listitem')).toHaveLength(2);
    expect(within(historico).getByRole('button', { name: /^Desfazer: SD ANDRADE, dia 5/ })).toBeInTheDocument();
    expect(within(historico).getByRole('button', { name: /^Desfazer: SD BRAVO, dia 5/ })).toBeInTheDocument();
    expect(within(historico).getByRole('button', { name: 'Desfazer tudo' })).toBeInTheDocument();
  });

  it('escalar e remover a mesma célula: Desfazer tudo devolve a remoção e desfaz a escalada, e a célula fica vazia (item 94)', async () => {
    // a remoção volta como alocação nova (outro id): o desfazer da escalada tem de procurar o id que voltou, não o antigo
    const f = api(
      {
        'DELETE /api/alocacoes/n-1': { status: 200, corpo: { escalaId: null, remocaoId: 'r-1' } },
        'POST /api/remocoes/r-1/desfazer': { status: 200, corpo: { escalaId: null, alocacaoId: 'v-1' } },
        'POST /api/alocacoes/v-1/desfazer-escalada': { status: 200, corpo: { escalaId: 'e-1', mes: MES } },
      },
      gradeCom({ [dia(5)]: [bloco('n-1', JES)] }),
    );
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const c = await livre('ANDRADE', 5);
    await userEvent.click(c);
    await waitFor(() => expect(chamadasA(f, 'POST /api/escalas/e-1/alocacoes')).toBe(1));
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    // no Remover, a mesma célula tira o JES A que acabou de ser escalado
    await userEvent.click(within(faixa).getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'alvo'));
    await userEvent.click(c);
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/n-1')).toBe(1));
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    const historico = await screen.findByRole('complementary', { name: 'Feito neste lote' });
    await userEvent.click(within(historico).getByRole('button', { name: 'Desfazer tudo' }));
    const itens = () => within(historico).getAllByRole('listitem');
    await waitFor(() => expect(itens().map((i) => i.getAttribute('data-estado'))).toEqual(['desfeito', 'desfeito']));
    expect(chamadasA(f, 'POST /api/remocoes/r-1/desfazer')).toBe(1);
    // o desfazer da escalada usa o id que a devolução trouxe, e nunca o antigo
    expect(chamadasA(f, 'POST /api/alocacoes/v-1/desfazer-escalada')).toBe(1);
    expect(chamadasA(f, 'POST /api/alocacoes/n-1/desfazer-escalada')).toBe(0);
  });

  it('remover, desfazer só a remoção e remover de novo: Desfazer tudo segue a cadeia dos ids (v-1 → v-2) até a escalada (item 94, revisão final)', async () => {
    // a mesma alocação é devolvida duas vezes (n-1 → v-1 → v-2): a escalada guardou n-1 e o desfazer dela tem de achar v-2, o que existe agora
    let idNaGrade = 'n-1';
    const f = api(
      {
        'DELETE /api/alocacoes/n-1': { status: 200, corpo: { escalaId: null, remocaoId: 'r-1' } },
        'POST /api/remocoes/r-1/desfazer': { status: 200, corpo: { escalaId: null, alocacaoId: 'v-1' } },
        'DELETE /api/alocacoes/v-1': { status: 200, corpo: { escalaId: null, remocaoId: 'r-2' } },
        'POST /api/remocoes/r-2/desfazer': { status: 200, corpo: { escalaId: null, alocacaoId: 'v-2' } },
        'POST /api/alocacoes/v-2/desfazer-escalada': { status: 200, corpo: { escalaId: 'e-1', mes: MES } },
      },
      gradeCom({ [dia(5)]: [bloco('n-1', JES)] }),
    );
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      const { pathname, searchParams } = new URL(url, 'http://localhost');
      // a Grade inteira e a linha de quem foi mexido (6.279) mostram o id que a alocação tem agora
      if (pathname === `/api/unidades/u-1sb/grade/${MES}`) return new Response(JSON.stringify(gradeCom({ [dia(5)]: [bloco(idNaGrade, JES)] })), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (pathname === `/api/unidades/u-1sb/grade/${MES}/linhas`) {
        const pedidos = new Set((searchParams.get('militares') ?? '').split(','));
        const linhas = gradeCom({ [dia(5)]: [bloco(idNaGrade, JES)] }).grupos[0]!.linhas.filter((l) => pedidos.has(l.militarId));
        return new Response(JSON.stringify({ grupos: [{ chave: 'eq', linhas }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return original(entrada, init);
    });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const c = await livre('ANDRADE', 5);
    await userEvent.click(c);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    await userEvent.click(within(faixa).getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'alvo'));
    await userEvent.click(c);
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/n-1')).toBe(1));
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    const historico = await screen.findByRole('complementary', { name: 'Feito neste lote' });
    const itens = () => within(historico).getAllByRole('listitem');
    // desfaz só a remoção (o item de cima): a alocação volta como v-1, e a Grade relida a mostra
    idNaGrade = 'v-1';
    await userEvent.click(within(itens()[0]!).getByRole('button', { name: /^Desfazer/ }));
    await waitFor(() => expect(itens()[0]).toHaveAttribute('data-estado', 'desfeito'));
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'alvo'));
    await userEvent.click(c);
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/v-1')).toBe(1));
    await userEvent.click(within(historico).getByRole('button', { name: 'Desfazer tudo' }));
    await waitFor(() => expect(itens().map((i) => i.getAttribute('data-estado'))).toEqual(['desfeito', 'desfeito', 'desfeito']));
    expect(chamadasA(f, 'POST /api/alocacoes/v-2/desfazer-escalada')).toBe(1);
    expect(chamadasA(f, 'POST /api/alocacoes/n-1/desfazer-escalada')).toBe(0);
    expect(chamadasA(f, 'POST /api/alocacoes/v-1/desfazer-escalada')).toBe(0);
  });

  it('Concluir tira os contornos e avisa quantos foram feitos', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    await ligar();
    const duas = [await livre('ANDRADE', 5), await livre('ANDRADE', 6)];
    for (const c of duas) {
      await userEvent.click(c);
      await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    }
    await userEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    expect(await screen.findByText('Lote concluído: 2 escalados e 0 removidos.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Lote' })).toBeNull();
    expect(document.querySelector('[data-lote-estado]')).toBeNull();
    expect(duas.every((c) => !c.classList.contains('ring-vinho-texto'))).toBe(true);
  });

  it('Esc fecha o lote', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    await ligar();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Lote' })).toBeNull());
  });

  it('clique duplo na mesma célula grava uma vez só', async () => {
    let solta: () => void = () => {};
    const espera = new Promise<void>((r) => (solta = r));
    const f = api({ 'POST /api/escalas/e-1/alocacoes': { status: 201, corpo: { alocacaoId: 'n-1' }, espera } });
    abrir(`/grade?mes=${MES}`);
    await ligar();
    const c = await livre('ANDRADE', 5);
    fireEvent.click(c);
    fireEvent.click(c);
    await waitFor(() => expect(c).toHaveAttribute('aria-busy', 'true'));
    solta();
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    expect(chamadasA(f, 'POST /api/escalas/e-1/alocacoes')).toBe(1);
  });

  it('mudar o serviço com o histórico aberto mantém o histórico e recalcula as células', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const c = await livre('ANDRADE', 5);
    await userEvent.click(c);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    const historico = await screen.findByRole('complementary', { name: 'Feito neste lote' });
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Serviço' }), 'e-1|s-pronto');
    expect(within(historico).getAllByRole('listitem')).toHaveLength(1);
    expect(within(faixa).getByRole('combobox', { name: 'Turno' })).toHaveDisplayValue('Turno A, 07:00 às 19:00');
  });

  it('a recusa do servidor trava a célula só no turno em que veio: trocar de serviço volta ao que o mapa diz', async () => {
    api({ 'POST /api/escalas/e-1/alocacoes': { status: 409, corpo: { erro: 'A cota de JES em dezembro de 2026 acabou. Para escalar mais, aumente a cota na tela Cotas.' } } });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const c = await livre('CORDEIRO', 8);
    await userEvent.click(c);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'travada'));
    // o Pronto é ordinário e não tem a cota do JES: a célula segue o mapa (livre)
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Serviço' }), 'e-1|s-pronto');
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'livre'));
  });

  it('a célula feita vale só para o turno em que escalou: em outro serviço do mesmo dia o mapa é quem diz', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const c = await livre('ANDRADE', 10);
    await userEvent.click(c);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Serviço' }), 'e-1|s-pronto');
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'livre'));
    expect(c).not.toHaveClass('ring-vinho-texto');
  });

  it('o segundo clique no Remover antes de a Grade ser relida não manda o mesmo DELETE', async () => {
    const f = api(
      { 'DELETE /api/alocacoes/a-2': { status: 200, corpo: { escalaId: null, remocaoId: 'r-2' } } },
      gradeCom({ [dia(5)]: [bloco('a-2', PRONTO)] }),
    );
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await userEvent.click(within(faixa).getByRole('button', { name: 'Remover' }));
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Serviço' }), 'e-1|s-pronto');
    const c = await celula('ANDRADE', 5);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'alvo'));
    await userEvent.click(c);
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-2')).toBe(1));
    // a Grade do teste continua com o bloco (não foi relida): a célula já não é alvo
    await waitFor(() => expect(c).not.toHaveAttribute('data-lote-estado', 'alvo'));
    await userEvent.click(c);
    expect(chamadasA(f, 'DELETE /api/alocacoes/a-2')).toBe(1);
  });

  it('"Ignorar voluntariado" (6.187) só existe no Escalar, nasce desligada e destrava só quem não marcou', async () => {
    const f = api({ [`GET /api/escalas/e-1/mes/${MES}/lote`]: { status: 200, corpo: { ...mapaSemVoluntariado({ [`ANDRADE|${dia(5)}`]: null, [`BRAVO|${dia(5)}`]: 'A cota de JES em dezembro de 2026 acabou.' }), celulas: mapaSemVoluntariado({ [`ANDRADE|${dia(5)}`]: null, [`BRAVO|${dia(5)}`]: 'A cota de JES em dezembro de 2026 acabou.' }).celulas.map((c) => (c.militarId === 'm-CORDEIRO' && c.data === dia(5) ? { ...c, motivo: 'Choque de horário' } : c)) } } });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    const chave = within(faixa).getByRole('checkbox', { name: 'Ignorar voluntariado' });
    expect(chave).not.toBeChecked();
    const andrade = await celula('ANDRADE', 5);
    await waitFor(() => expect(andrade).toHaveAttribute('data-lote-estado', 'travada'));
    await userEvent.click(chave);
    await waitFor(() => expect(andrade).toHaveAttribute('data-lote-estado', 'livre'));
    // quem tem a cota esgotada continua travado, agora com a frase dela; o choque continua como estava (Review Focus 1)
    expect(await celula('BRAVO', 5)).toHaveAttribute('title', 'A cota de JES em dezembro de 2026 acabou.');
    expect(await celula('CORDEIRO', 5)).toHaveAttribute('title', 'Choque de horário');
    await userEvent.click(andrade);
    await waitFor(() => expect(chamadasA(f, 'POST /api/escalas/e-1/alocacoes')).toBe(1));
    // no Remover ela não aparece, e ao voltar está desligada
    await userEvent.click(within(faixa).getByRole('button', { name: 'Remover' }));
    expect(within(faixa).queryByRole('checkbox', { name: 'Ignorar voluntariado' })).toBeNull();
    await userEvent.click(within(faixa).getByRole('button', { name: 'Escalar' }));
    expect(within(faixa).getByRole('checkbox', { name: 'Ignorar voluntariado' })).not.toBeChecked();
  });

  // o mapa pedido com a vaga (a query) é outro: a API de teste responde pela URL inteira
  function apiDaVaga(comVaga: MapaDoLote, extra: Parameters<typeof simularApi>[0] = {}) {
    const f = api(extra);
    const antes = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = String(entrada);
      if (url.includes(`/api/escalas/e-1/mes/${MES}/lote`) && url.includes('funcaoId=')) return new Response(JSON.stringify(comVaga), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return antes(entrada, init);
    });
    return f;
  }
  const pedidosDoMapa = (f: ReturnType<typeof simularApi>) => f.mock.calls.map(([u]) => String(u)).filter((u) => u.includes('/lote?'));

  it('a Vaga (6.187) traz as vagas por função; escolhida, o mapa é pedido com ela e o clique grava direto naquela vaga', async () => {
    const f = apiDaVaga(mapa({ [`BRAVO|${dia(5)}`]: 'pede CNH D', [`CORDEIRO|${dia(5)}`]: 'Motorista, ABT já preenchido' }));
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await livre('ANDRADE', 5);
    const vaga = within(faixa).getByRole('combobox', { name: 'Vaga' });
    expect([...vaga.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Vaga: sem função', 'Vaga: escolher a cada clique', 'Vaga: Motorista, ABT', 'Vaga: Chefe, ABT']);
    await userEvent.selectOptions(vaga, 'Vaga: Motorista, ABT');
    await waitFor(async () => expect(await celula('BRAVO', 5)).toHaveAttribute('title', 'pede CNH D'));
    expect(await celula('CORDEIRO', 5)).toHaveAttribute('title', 'Motorista, ABT já preenchido');
    expect(pedidosDoMapa(f).at(-1)).toContain('guarnicaoId=g-abt&funcaoId=f-mot');
    await userEvent.click(await livre('ANDRADE', 5));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e-1/alocacoes')).toMatchObject({ guarnicaoId: 'g-abt', funcaoId: 'f-mot' }));
    expect(screen.queryByRole('dialog', { name: 'Escolher a vaga' })).toBeNull();
    // o histórico diz a vaga
    await userEvent.click(within(faixa).getByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByRole('complementary', { name: 'Feito neste lote' })).toHaveTextContent('Motorista, ABT');
  });

  it('trocar o serviço ou o turno devolve a Vaga a "sem função", e o mapa é pedido sem ela (6.187, Review Focus 4)', async () => {
    const f = apiDaVaga(mapa());
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await livre('ANDRADE', 5);
    const vaga = () => within(faixa).getByRole('combobox', { name: 'Vaga' });
    await userEvent.selectOptions(vaga(), 'Vaga: Motorista, ABT');
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Serviço' }), 'e-1|s-pronto');
    expect(vaga()).toHaveDisplayValue('Vaga: sem função');
    await waitFor(() => expect(pedidosDoMapa(f).at(-1)).toContain('turnoId=t-pronto-a'));
    expect(pedidosDoMapa(f).at(-1)).not.toContain('funcaoId');
    await userEvent.selectOptions(vaga(), 'Vaga: Chefe, ABT');
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Turno' }), 't-pronto-b');
    expect(vaga()).toHaveDisplayValue('Vaga: sem função');
  });

  it('a vaga cheia continua travada com a chave ligada (6.187, Review Focus 5)', async () => {
    apiDaVaga(mapaSemVoluntariado({ [`ANDRADE|${dia(5)}`]: 'Motorista, ABT já preenchido' }));
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await livre('BRAVO', 5);
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Vaga' }), 'Vaga: Motorista, ABT');
    await userEvent.click(within(faixa).getByRole('checkbox', { name: 'Ignorar voluntariado' }));
    await waitFor(async () => expect(await celula('ANDRADE', 5)).toHaveAttribute('title', 'Motorista, ABT já preenchido'));
    expect(await celula('ANDRADE', 5)).toHaveAttribute('data-lote-estado', 'travada');
  });

  // 6.279: a vaga de máximo 1 enche com a escalada do próprio lote; a tela a trava no dia e o Desfazer, que lê o mapa de novo, a solta
  it('vaga de máximo 1 trava o mesmo dia com "<rótulo> já preenchido" depois da escalada, e o Desfazer solta', async () => {
    const f = apiDaVaga({ ...mapa(), vaga: { maximo: 1, ocupados: {} } }, { 'POST /api/alocacoes/n-1/desfazer-escalada': { status: 200, corpo: { escalaId: 'e-1', mes: MES } } });
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await livre('ANDRADE', 5);
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Vaga' }), 'Vaga: Motorista, ABT');
    await waitFor(() => expect(pedidosDoMapa(f).at(-1)).toContain('funcaoId=f-mot'));
    const primeira = await livre('ANDRADE', 5);
    await userEvent.click(primeira);
    await waitFor(() => expect(primeira).toHaveAttribute('data-lote-estado', 'feita'));
    const mesmoDia = await celula('BRAVO', 5);
    await waitFor(() => expect(mesmoDia).toHaveAttribute('data-lote-estado', 'travada'));
    expect(mesmoDia).toHaveAttribute('title', 'Motorista, ABT já preenchido');
    // outro dia continua livre
    expect(await celula('BRAVO', 6)).toHaveAttribute('data-lote-estado', 'livre');
    await userEvent.click(within(faixa).getByRole('button', { name: 'Desfazer' }));
    await userEvent.click(within(await screen.findByRole('complementary', { name: 'Feito neste lote' })).getByRole('button', { name: /^Desfazer:/ }));
    // o Desfazer lê o mapa de novo (o dele, com a vaga): a célula do mesmo dia volta a ficar livre
    await waitFor(() => expect(mesmoDia).toHaveAttribute('data-lote-estado', 'livre'));
  });

  it('o erro do mapa da vaga trava as células com a frase (a vaga saiu do mês)', async () => {
    const f = api();
    const antes = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => (String(entrada).includes('funcaoId=') ? new Response(JSON.stringify({ erro: 'Esta vaga não faz parte deste turno neste mês.' }), { status: 404, headers: { 'Content-Type': 'application/json' } }) : antes(entrada, init)));
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await livre('ANDRADE', 5);
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Vaga' }), 'Vaga: Chefe, ABT');
    await waitFor(async () => expect(await celula('ANDRADE', 5)).toHaveAttribute('title', 'Esta vaga não faz parte deste turno neste mês.'));
    // a vaga continua escolhida na lista, para a pessoa trocar
    expect(within(faixa).getByRole('combobox', { name: 'Vaga' })).toHaveDisplayValue('Vaga: Chefe, ABT');
  });
});

// 6.196 (item 199): quem a pré-escala pôs no turno sem guarnição vai para a vaga com o clique do lote, e o "Desfazer" o devolve ao turno.
describe('o lote move para a vaga quem está no turno sem guarnição (6.196)', () => {
  const NO_TURNO = 'Já está neste turno.';
  const [MOTORISTA] = VAGAS as [MapaDoLote['vagas'][number]];
  const ABT = { guarnicaoId: 'g-abt', funcaoId: 'f-mot' };
  const VOLTAR = 'POST /api/alocacoes/a-turno/voltar-ao-turno';
  const APAGAR = 'POST /api/alocacoes/a-turno/desfazer-escalada';
  type Celula = MapaDoLote['celulas'][number];
  /** O mapa com a célula de ANDRADE, dia 5, trocada. */
  const mapaCom = (campos: Partial<Celula>): MapaDoLote => {
    const m = mapa();
    return { ...m, celulas: m.celulas.map((c) => (c.militarId === 'm-ANDRADE' && c.data === dia(5) ? { ...c, ...campos } : c)) };
  };
  /** A API: o mapa sem vaga (`sem`), o com vaga (`comVaga`) e a gravação devolvendo a alocação `gravada` e se ela foi `movida` (6.198). */
  function apiDoMovimento({ sem = mapa(), comVaga = mapa(), gravada = 'a-turno', movida = true }: { sem?: MapaDoLote; comVaga?: MapaDoLote; gravada?: string; movida?: boolean } = {}) {
    const f = api({
      'POST /api/escalas/e-1/alocacoes': { status: 201, corpo: { alocacaoId: gravada, movida } },
      [VOLTAR]: { status: 200, corpo: {} },
      [APAGAR]: { status: 200, corpo: { escalaId: 'e-1', mes: MES } },
      [`GET /api/unidades/u-1sb/grade/${MES}/militares/m-BRAVO/dias/${dia(5)}`]: { status: 200, corpo: painel() },
    });
    const antes = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = String(entrada);
      if (!url.includes(`/api/escalas/e-1/mes/${MES}/lote`)) return antes(entrada, init);
      return new Response(JSON.stringify(url.includes('funcaoId=') ? comVaga : sem), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    return f;
  }
  const escolher = async (vaga: string) => {
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await livre('BRAVO', 5);
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Vaga' }), vaga);
    return faixa;
  };
  const historico = async (faixa: HTMLElement) => {
    await userEvent.click(within(faixa).getByRole('button', { name: 'Desfazer' }));
    return screen.findByRole('complementary', { name: 'Feito neste lote' });
  };
  const semVaga = (campos: Partial<NonNullable<Celula['aoEscolher']>> = {}) => mapaCom({ motivo: NO_TURNO, moverAlocacaoId: 'a-turno', aoEscolher: { motivo: null, vagas: [MOTORISTA], ...campos } });

  it('com a vaga escolhida, o clique move, o histórico diz "Moveu" e o "Desfazer" devolve ao turno sem função (Review Focus 3)', async () => {
    const f = apiDoMovimento({ comVaga: mapaCom({ moverAlocacaoId: 'a-turno' }) });
    const faixa = await escolher('Vaga: Motorista, ABT');
    const c = await livre('ANDRADE', 5);
    await userEvent.click(c);
    await waitFor(() => expect(c).toHaveAttribute('data-lote-estado', 'feita'));
    expect(corpoEnviado(f, 'POST /api/escalas/e-1/alocacoes')).toEqual({ militarId: 'm-ANDRADE', data: dia(5), turnoId: 't-jes-a', ...ABT });
    expect(screen.getByText(/^Feitos neste lote: 1\./)).toBeInTheDocument();
    const h = await historico(faixa);
    expect(within(h).getByRole('listitem').querySelector('p')!.textContent).toBe('Moveu SD ANDRADE para Motorista, ABT, dia 5');
    await userEvent.click(within(h).getByRole('button', { name: /^Desfazer: SD ANDRADE/ }));
    await waitFor(() => expect(within(h).getByRole('listitem')).toHaveAttribute('data-estado', 'desfeito'));
    expect(corpoEnviado(f, VOLTAR)).toEqual(ABT);
    expect(chamadasA(f, APAGAR)).toBe(0);
  });

  // 6.198 (Review Focus 1): o mapa desta tela não via ninguém no turno; outra pessoa pôs o militar lá e a API moveu. O "Desfazer" não pode apagar o serviço dela
  it('com o mapa velho, o que a API moveu é "Moveu" no histórico, e o "Desfazer" devolve ao turno sem apagar', async () => {
    const f = apiDoMovimento();
    const faixa = await escolher('Vaga: Motorista, ABT');
    await userEvent.click(await livre('ANDRADE', 5));
    const h = await historico(faixa);
    await waitFor(() => expect(within(h).getByRole('listitem').querySelector('p')!.textContent).toBe('Moveu SD ANDRADE para Motorista, ABT, dia 5'));
    await userEvent.click(within(h).getByRole('button', { name: /^Desfazer: SD ANDRADE/ }));
    await waitFor(() => expect(within(h).getByRole('listitem')).toHaveAttribute('data-estado', 'desfeito'));
    expect(corpoEnviado(f, VOLTAR)).toEqual(ABT);
    expect(chamadasA(f, APAGAR)).toBe(0);
  });

  it('se a escala mudou e o clique criou a alocação, o histórico diz "Escalou" e o "Desfazer" a apaga', async () => {
    const f = apiDoMovimento({ comVaga: mapaCom({ moverAlocacaoId: 'a-velha' }), movida: false });
    const faixa = await escolher('Vaga: Motorista, ABT');
    await userEvent.click(await livre('ANDRADE', 5));
    const h = await historico(faixa);
    await waitFor(() => expect(within(h).getByRole('listitem')).toHaveTextContent('Escalou: SD ANDRADE, dia 5, JES A, Motorista, ABT'));
    await userEvent.click(within(h).getByRole('button', { name: /^Desfazer: SD ANDRADE/ }));
    await waitFor(() => expect(chamadasA(f, APAGAR)).toBe(1));
    expect(chamadasA(f, VOLTAR)).toBe(0);
  });

  it('com "sem função" quem está no turno continua "Já está neste turno."', async () => {
    const f = apiDoMovimento({ sem: semVaga() });
    abrir(`/grade?mes=${MES}`);
    await ligar();
    await livre('BRAVO', 5);
    const c = await celula('ANDRADE', 5);
    expect(c).toHaveAttribute('data-lote-estado', 'travada');
    expect(c).toHaveAttribute('title', NO_TURNO);
    await userEvent.click(c);
    expect(chamadasA(f, 'POST /api/escalas/e-1/alocacoes')).toBe(0);
  });

  it('com "escolher a cada clique", o menu oferece só as vagas e escolher uma move', async () => {
    const f = apiDoMovimento({ sem: semVaga() });
    const faixa = await escolher('Vaga: escolher a cada clique');
    await userEvent.click(await livre('ANDRADE', 5));
    const menu = await screen.findByRole('dialog', { name: 'Escolher a vaga' });
    expect(within(menu).getAllByRole('button').map((b) => b.textContent)).toEqual(['Motorista, ABT']);
    await userEvent.click(within(menu).getByRole('button', { name: 'Motorista, ABT' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e-1/alocacoes')).toMatchObject({ militarId: 'm-ANDRADE', ...ABT }));
    const h = await historico(faixa);
    await waitFor(() => expect(within(h).getByRole('listitem')).toHaveTextContent('Moveu SD ANDRADE para Motorista, ABT, dia 5'));
  });

  // 6.198: o mapa manda o motivo com a lista de vagas vazia
  it('com "escolher a cada clique", quem não cabe em vaga nenhuma mostra o motivo, e o clique não abre o menu nem grava', async () => {
    const f = apiDoMovimento({ sem: semVaga({ motivo: 'pede CNH D', vagas: [] }) });
    await escolher('Vaga: escolher a cada clique');
    const c = await celula('ANDRADE', 5);
    await waitFor(() => expect(c).toHaveAttribute('title', 'pede CNH D'));
    await userEvent.click(c);
    expect(await screen.findByRole('alert')).toHaveTextContent('pede CNH D');
    expect(screen.queryByRole('dialog', { name: 'Escolher a vaga' })).toBeNull();
    expect(chamadasA(f, 'POST /api/escalas/e-1/alocacoes')).toBe(0);
  });

  it('com "escolher a cada clique", o movimento que só o voluntariado trava abre com "Ignorar voluntariado"', async () => {
    apiDoMovimento({ sem: semVaga({ motivo: SEM_VOLUNTARIADO, motivoSemVoluntariado: null }) });
    const faixa = await escolher('Vaga: escolher a cada clique');
    const c = await celula('ANDRADE', 5);
    await waitFor(() => expect(c).toHaveAttribute('title', SEM_VOLUNTARIADO));
    expect(c).toHaveAttribute('data-lote-estado', 'travada');
    await userEvent.click(within(faixa).getByRole('checkbox', { name: 'Ignorar voluntariado' }));
    await livre('ANDRADE', 5);
  });
});

// 6.206: o Remover não tem mapa: a Grade diz, em cada serviço, por que o clique seria recusado (o turno que já começou, a escala remessada)
describe('o Remover trava antes do clique (6.206)', () => {
  const COMECOU = 'Turno que já começou: use o painel do dia.';
  const comTrava = (b: BlocoDaGrade, travaNoLote = COMECOU): BlocoDaGrade => ({ ...b, travaNoLote });
  const APAGAR = { 'DELETE /api/alocacoes/a-1': { status: 200, corpo: { escalaId: null, remocaoId: 'r-1' } }, 'DELETE /api/alocacoes/a-2': { status: 200, corpo: { escalaId: null, remocaoId: 'r-2' } } };
  const remover = async () => {
    abrir(`/grade?mes=${MES}`);
    const faixa = await ligar();
    await userEvent.click(within(faixa).getByRole('button', { name: 'Remover' }));
    return faixa;
  };

  it('a célula do turno que já começou aparece travada, com a dica, e o clique não chama o servidor', async () => {
    const f = api(APAGAR, gradeCom({ [dia(5)]: [comTrava(bloco('a-1', JES))] }, { [dia(5)]: [comTrava(bloco('a-2', PRONTO)), comTrava(bloco('a-1', JES))] }));
    await remover();
    // com um ou com dois serviços travados, a célula é um botão só, travado
    for (const nome of ['ANDRADE', 'BRAVO']) {
      const c = await celula(nome, 5);
      expect(c).toHaveAttribute('data-lote-estado', 'travada');
      expect(c).toHaveAttribute('title', COMECOU);
      expect(c).toHaveAttribute('aria-disabled', 'true');
      expect(c.querySelectorAll('[data-aceso]')).toHaveLength(0);
    }
    await userEvent.click(await celula('ANDRADE', 5));
    expect(await screen.findByRole('alert')).toHaveTextContent(COMECOU);
    expect(chamadasA(f, 'DELETE /api/alocacoes/a-1')).toBe(0);
  });

  it('a frase é a que veio na Grade (a escala remessada)', async () => {
    const FRASE = 'Esta escala já foi remessada. Só o administrador altera.';
    api(APAGAR, gradeCom({ [dia(20)]: [comTrava(bloco('a-1', JES), FRASE)] }));
    await remover();
    const c = await celula('ANDRADE', 20);
    expect(c).toHaveAttribute('data-lote-estado', 'travada');
    expect(c).toHaveAttribute('title', FRASE);
  });

  it('com um serviço travado e outro não, o clique tira só o que não começou; com o travado escolhido no Serviço, a célula trava', async () => {
    const f = api(APAGAR, gradeCom({ [dia(5)]: [comTrava(bloco('a-1', JES)), bloco('a-2', PRONTO)] }));
    const faixa = await remover();
    const c = await celula('ANDRADE', 5);
    expect(c).toHaveAttribute('data-lote-estado', 'alvo');
    expect(c.querySelectorAll('[data-aceso]')).toHaveLength(1);
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Serviço' }), 'e-1|s-jes');
    expect(await celula('ANDRADE', 5)).toHaveAttribute('data-lote-estado', 'travada');
    expect(await celula('ANDRADE', 5)).toHaveAttribute('title', COMECOU);
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Serviço' }), 'todos');
    await userEvent.click(await celula('ANDRADE', 5));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-2')).toBe(1));
    expect(chamadasA(f, 'DELETE /api/alocacoes/a-1')).toBe(0);
  });
});
