// O cenário dos dois vídeos do ESE ("ESE: configurar a exportação" e "Exportar para o ESE"): 1ª SB, janeiro de 2027, escala Ordinário. Tudo inventado; as listas do ESE são as que a migração 0117 já traz.
// Três guarnições nos dois turnos do Pronto (08h às 20h e 20h às 08h): Incêndio (4 funções), Resgate (3) e Salvamento (2). A equipe do dia tira 24 horas em oito das nove funções; o JES fecha a nona.
// PARTE=configurar (o padrão): nenhum cadastro tem equivalência no ESE; o vídeo marca a OME, o Ponto-base, a Categoria, os Turnos e o bloco "No ESE" do Incêndio. Quem grava é administrador.
// PARTE=exportar: tudo marcado, menos o Turno (ESE) do turno B do Pronto (é o "Falta marcar" do vídeo), e a escala de janeiro no rascunho. Quem grava é gestor da 1ª SB.
import type { Banco } from '../src/banco/banco.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const MES = '2027-01';
const PARTE = process.env.PARTE ?? 'configurar';
const dia = (n: number, mes = MES) => `${mes}-${String(n).padStart(2, '0')}`;

export async function semear({ banco, pedir, usuarioId }: { banco: Banco; pedir: Pedir; usuarioId: string }) {
  if (PARTE !== 'configurar' && PARTE !== 'exportar') throw new Error('PARTE é configurar ou exportar: ' + PARTE);
  const um = async <T = { id: string }>(sql: string, p: unknown[] = []) => (await banco.query<T>(sql, p)).rows[0]!;
  const ins = async (tabela: string, o: Record<string, unknown>) => {
    const k = Object.keys(o);
    return (await um(`insert into ${tabela} (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(o))).id;
  };
  const sb = (await um("select id from unidade where sigla = '1ª SB'")).id;
  const gb = (await um("select id from unidade where sigla = '2º GB'")).id;
  const U = `/api/unidades/${sb}`;

  const servico = async (nome: string) => {
    const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, nome]);
    const turnos = (await banco.query<{ id: string; letra: string }>('select id, letra from turno where servico_id = $1 order by letra', [s.id])).rows;
    return { id: s.id, t: Object.fromEntries(turnos.map((t) => [t.letra, t.id])) as Record<string, string> };
  };
  const pronto = await servico('Pronto'), jes = await servico('JES');

  // ---- funções e modelos de guarnição ----
  const F: Record<string, string> = {};
  for (const nome of ['Chefe de Guarnição', 'Motorista', 'Chefe de Linha', 'Auxiliar de Linha', 'Socorrista']) F[nome] = await ins('funcao', { unidade_id: sb, nome });
  const modelo = async (nome: string, tipoViatura: string, prioridade: number, funcoes: string[]) =>
    (await pedir('POST', `${U}/guarnicoes`, { nome, vigencia: '2026-01', versao: { viatura: null, tipoViatura, prioridade, ativa: true, composicao: funcoes.map((f) => ({ funcaoId: F[f], minimo: 1, maximo: 1, cnhExigida: null })) } })).id as string;
  const G = {
    incendio: await modelo('Incêndio', 'ABT', 1, ['Chefe de Guarnição', 'Motorista', 'Chefe de Linha', 'Auxiliar de Linha']),
    resgate: await modelo('Resgate', 'AR', 2, ['Chefe de Guarnição', 'Motorista', 'Socorrista']),
    salvamento: await modelo('Salvamento', 'ABS', 3, ['Chefe de Guarnição', 'Motorista']),
  };

  // ---- a escala Ordinário: o Pronto e o JES, com as três guarnições de dia e de noite ----
  const ord = (await pedir('POST', `${U}/escalas`, { nome: 'Ordinário' })).id as string;
  await pedir('PUT', `/api/escalas/${ord}/servicos`, { servicoIds: [pronto.id, jes.id] });
  const itens = [G.incendio, G.resgate, G.salvamento].flatMap((g) => [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }, { guarnicaoId: g, inicio: '20:00', fim: '08:00' }]);
  for (const mes of ['2026-12', MES]) await pedir('PUT', `/api/escalas/${ord}/vinculos/${mes}`, { itens });

  // ---- as alocações de janeiro: a equipe do dia nas oito primeiras funções, e o JES (gente do expediente) na nona ----
  const militares = (await banco.query<{ id: string; equipe: string | null }>(
    `select m.id, e.nome as equipe from militar m join rastreio r on r.militar_id = m.id and r.unidade_id = $1 left join equipe e on e.id = r.equipe_id
      where m.matricula like '1000%' order by m.matricula`, [sb])).rows;
  const equipes = ['Alfa', 'Bravo', 'Charlie', 'Delta'].map((n) => militares.filter((m) => m.equipe === n).map((m) => m.id));
  const adm = militares.filter((m) => !m.equipe).map((m) => m.id);
  if (equipes.some((e) => e.length < 8) || adm.length < 4) throw new Error('faltou gente nas equipes: ' + equipes.map((e) => e.length).join() + ' adm ' + adm.length);
  const VAGAS: [string, string][] = [
    [G.incendio, 'Chefe de Guarnição'], [G.incendio, 'Motorista'], [G.incendio, 'Chefe de Linha'], [G.incendio, 'Auxiliar de Linha'],
    [G.resgate, 'Chefe de Guarnição'], [G.resgate, 'Motorista'], [G.resgate, 'Socorrista'],
    [G.salvamento, 'Chefe de Guarnição'], [G.salvamento, 'Motorista'],
  ];
  let n = 0, gira = 0;
  const alocar = async (militar: string, s: { id: string }, turnoId: string, data: string, g: string, funcao: string) => {
    await ins('alocacao', { militar_id: militar, escala_id: ord, servico_id: s.id, turno_id: turnoId, data, guarnicao_id: g, funcao_id: F[funcao], origem: 'manual' }); n++;
  };
  for (let d = 1; d <= 31; d++) {
    const equipe = equipes[(d - 1) % 4]!;
    for (let i = 0; i < 8; i++) for (const letra of ['A', 'B']) await alocar(equipe[i]!, pronto, pronto.t[letra]!, dia(d), VAGAS[i]![0], VAGAS[i]![1]);
    for (const letra of ['A', 'B']) await alocar(adm[gira++ % adm.length]!, jes, jes.t[letra]!, dia(d), VAGAS[8]![0], VAGAS[8]![1]);
  }

  // o cadastro completo (nome completo e antiguidade sem repetir), para nenhuma ficha abrir com aviso de pendência
  await banco.query(`update militar m set nome_completo = (array['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio'])[1 + o.n % 6] || ' ' || initcap(m.nome_guerra) || ' da Silva', antiguidade = o.n
    from (select id, row_number() over (order by matricula)::int as n from militar) o where o.id = m.id`);

  // ---- as equivalências no ESE (só na parte de exportar; na de configurar, é o vídeo que marca) ----
  if (PARTE === 'exportar') {
    const catalogo = (await pedir('GET', '/api/ese/itens')) as { id: string; tipo: string; nome: string; paiId: string | null }[];
    const item = (tipo: string, nome: string, pai?: string) => {
      const i = catalogo.find((x) => x.tipo === tipo && x.nome === nome && (pai === undefined || x.paiId === pai));
      if (!i) throw new Error(`o catálogo do ESE não tem ${tipo} ${nome}`);
      return i.id;
    };
    // a OME é do grupamento (as seções de baixo usam a dele); o Ponto-base é da seção
    await pedir('PUT', `/api/unidades/${gb}/ese`, { omeId: item('ome', '2º GB - 2º GRUPAMENTO DE BOMBEIROS') });
    await pedir('PUT', `${U}/ese`, { pontoBaseId: item('ponto_base', '1ªSB / CARUARU') });
    await pedir('PUT', `/api/servicos/${pronto.id}/ese`, { itemId: item('categoria', 'PRONTO') });
    await pedir('PUT', `/api/servicos/${jes.id}/ese`, { itemId: item('categoria', 'PJES') });
    const T1 = item('turno', '1º TURNO - 08:00 às 20:00'), T2 = item('turno', '2º TURNO - 20:00 às 08:00');
    // o turno B do Pronto fica sem o Turno (ESE): é o "Falta marcar" que o vídeo resolve
    await pedir('PUT', `/api/turnos/${pronto.t.A}/ese`, { itemId: T1 });
    await pedir('PUT', `/api/turnos/${jes.t.A}/ese`, { itemId: T1 });
    await pedir('PUT', `/api/turnos/${jes.t.B}/ese`, { itemId: T2 });
    const bloco = async (g: string, grupo: string, lancamento: string, funcoes: [string, string][]) => {
      const l = item('lancamento', lancamento, item('grupo', grupo));
      await pedir('PUT', `/api/guarnicoes/${g}/ese/normal?unidade=${sb}`, { lancamentoId: l });
      await pedir('PUT', `/api/guarnicoes/${g}/ese/normal/funcoes?unidade=${sb}`, { itens: funcoes.map(([f, noEse]) => ({ funcaoId: F[f], acumuladas: [], eseFuncaoId: item('funcao', noEse, l) })) });
    };
    await bloco(G.incendio, 'INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', [['Chefe de Guarnição', 'CHEFE DE GRUPO'], ['Motorista', 'MOTORISTA'], ['Chefe de Linha', 'COMBATENTE - CHEFE DE LINHA'], ['Auxiliar de Linha', 'COMBATENTE - AUXILIAR DE LINHA']]);
    await bloco(G.resgate, 'ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', [['Chefe de Guarnição', 'CHEFE DE GRUPO'], ['Motorista', 'MOTORISTA'], ['Socorrista', 'SOCORRISTA']]);
    await bloco(G.salvamento, 'SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO', [['Chefe de Guarnição', 'CHEFE DE GRUPO'], ['Motorista', 'MOTORISTA']]);
    // quem grava a parte de exportar é gestor da 1ª SB (a de configurar fica com o administrador, que altera as Listas do ESE)
    await banco.query("update papel_usuario set papel = 'gestor', unidade_id = $2 where usuario_id = $1", [usuarioId, sb]);
  }
  console.log('parte:', PARTE, '| alocações:', n, '| equipes:', equipes.map((e) => e.length).join(), '| adm:', adm.length);
}
