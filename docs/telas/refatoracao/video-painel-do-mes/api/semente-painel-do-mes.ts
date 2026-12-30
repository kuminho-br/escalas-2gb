// O cenário do vídeo "Painel do mês" (Confecção de escalas): 1ª SB, janeiro de 2027 já montado, com o relógio em 20/01/2027. Tudo inventado.
// As guarnições e as funções têm os nomes do vídeo "Funções padrão" (Incêndio, Resgate, Chefe de Guarnição…) e o posto é escrito como lá ("2º Sgt", "Cb", "Sd").
// Três escalas, cada uma num estado:
//   "Ordinário" (o Pronto), publicada: a equipe do dia nas sete vagas do Incêndio e do Resgate, 24 horas (a Alfa tem seis militares: nos dias dela o mês pesa menos);
//   "Reforço do JES", em prévia: de nenhum a cinco JES por dia (o primeiro reforça o Incêndio, o segundo o Resgate, e os outros ficam no turno, sem vaga);
//   "Guardiões do Bioma" (diária de 8 h), em rascunho: poucas horas no mês.
// O dia mais cheio é a sexta, 15 (cinco JES e três diárias); o mais vazio, o domingo, 24 (dia da Alfa, sem JES e sem diária).
// O Expediente (sem escala) entra nos dias úteis. O JES e o Bioma têm cota em janeiro, com a meta do dia em alguns dias. O PB Agreste, abaixo da 1ª SB, lança o Pronto dele na mesma escala.
import type { Banco } from '../src/banco/banco.ts';
import { garantirEquipesPadrao } from '../src/cadastros/equipes-padrao.ts';
import { quadroParaOPosto } from '../src/cadastros/quadros.ts';
import { criarAdmin } from '../src/usuarios/criar-admin.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const MES = '2027-01';
const SENHA = 'senha-do-video-123';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;

type Pessoa = [posto: string, nome: string, cnh?: string];
const ORDEM = ['Alfa', 'Bravo', 'Charlie', 'Delta'];
const EQUIPES: Record<string, Pessoa[]> = {
  Alfa: [['2º Sgt', 'ROCHA'], ['Cb', 'VIEIRA', 'D'], ['Sd', 'DANTAS'], ['Sd', 'MOURA'], ['Sd', 'PAIVA', 'C'], ['Sd', 'CUNHA']],
  Bravo: [['3º Sgt', 'BARROS'], ['Cb', 'LINS', 'D'], ['Sd', 'FARIAS'], ['Sd', 'GOMES'], ['Sd', 'TORRES', 'C'], ['Sd', 'NEVES'], ['Sd', 'REIS']],
  Charlie: [['2º Sgt', 'CAMPOS'], ['Cb', 'MELO', 'D'], ['Sd', 'PINTO'], ['Sd', 'SOUTO'], ['Sd', 'LEAL', 'C'], ['Sd', 'NERY', 'B'], ['Sd', 'VIANA']],
  Delta: [['3º Sgt', 'FREIRE'], ['Cb', 'AGUIAR', 'D'], ['Sd', 'LOPES'], ['Sd', 'BRITO'], ['Sd', 'MAIA', 'C'], ['Sd', 'NOVAES'], ['Sd', 'SERRA']],
};
const ADM: Pessoa[] = [['St', 'TAVARES'], ['3º Sgt', 'CHAVES'], ['3º Sgt', 'MOREIRA'], ['Sd', 'COSTA'], ['Sd', 'PRADO']];
// o posto: quatro equipes de três (chefe, motorista e combatente)
const DO_POSTO: Pessoa[][] = [
  [['3º Sgt', 'SALES'], ['Cb', 'UCHOA', 'D'], ['Sd', 'BRAGA']], [['3º Sgt', 'ABREU'], ['Cb', 'BASTOS', 'D'], ['Sd', 'ITALO']],
  [['3º Sgt', 'CORREIA'], ['Cb', 'DUARTE', 'D'], ['Sd', 'ESTEVES']], [['3º Sgt', 'FALCAO'], ['Cb', 'GUEDES', 'D'], ['Sd', 'HOLANDA']],
];
const VAGAS: [guarnicao: 'incendio' | 'resgate', funcao: string][] = [['incendio', 'Chefe de Guarnição'], ['incendio', 'Motorista'], ['incendio', 'Combatente'], ['incendio', 'Combatente'], ['resgate', 'Motorista'], ['resgate', 'Socorrista'], ['resgate', 'Socorrista']];
// quantos JES em cada dia de janeiro (o dia 15 tem cinco; o dia 24, nenhum) e em que dias há diária do Bioma (e quantas)
const JES_DO_DIA = [2, 3, 1, 2, 3, 2, 2, 1, 4, 3, 2, 2, 3, 2, 5, 4, 1, 2, 3, 2, 2, 3, 4, 0, 2, 3, 2, 1, 2, 4, 3];
const BIOMA_DO_DIA: Record<number, number> = { 6: 1, 9: 2, 13: 1, 15: 3, 20: 1, 22: 2, 27: 1, 30: 1 };

export async function semear({ banco, pedir, usuarioId }: { banco: Banco; pedir: Pedir; usuarioId: string }) {
  if (new Date().toISOString().slice(0, 7) !== MES) throw new Error('o cenário é de janeiro de 2027: suba a API com RELOGIO=2027-01-20');
  const um = async <T = { id: string }>(sql: string, p: unknown[] = []) => (await banco.query<T>(sql, p)).rows[0]!;
  const ins = async (tabela: string, o: Record<string, unknown>) => {
    const k = Object.keys(o);
    return (await um(`insert into ${tabela} (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(o))).id;
  };
  const sb = (await um("select id from unidade where sigla = '1ª SB'")).id;
  const U = `/api/unidades/${sb}`;

  // ---- os militares: saem os 53 da carga de exemplo (ficam os serviços, os turnos e as equipes padrão) e entram os do vídeo ----
  await banco.query("delete from rastreio where militar_id in (select id from militar where matricula like '1000%')");
  await banco.query("delete from militar where matricula like '1000%'");
  await banco.query("update posto_grad set sigla = replace(replace(replace(replace(sigla, 'SGT', 'Sgt'), 'CB', 'Cb'), 'SD', 'Sd'), 'ST', 'St') where sigla ~ '(SGT|CB|SD|ST)'");
  const postos = new Map((await banco.query<{ id: string; sigla: string }>('select id, sigla from posto_grad')).rows.map((p) => [p.sigla, p.id]));
  const equipes = await garantirEquipesPadrao(banco);
  const tipoDaSb = (await um<{ tipo: string }>('select tipo from unidade where id = $1', [sb])).tipo;
  const pb = (await pedir('POST', '/api/unidades', { maeId: sb, tipo: tipoDaSb, sigla: 'PB Agreste', nome: 'Posto de Bombeiros do Agreste', desde: '2026-01-01' })).id as string;
  let n = 0;
  const M: Record<string, string> = {};
  const criar = async ([posto, nome, cnh]: Pessoa, antiguidade: number, unidade: string, equipe: string | null) => {
    n++;
    const id = await ins('militar', { matricula: `1002${String(n).padStart(2, '0')}-${n % 10}`, posto_grad_id: postos.get(posto), nome_guerra: nome, antiguidade, motorista: !!cnh, cnh: cnh ? [cnh] : [], voluntario_pjes: true, de_teste: false });
    const quadro = ((await quadroParaOPosto(banco, postos.get(posto)!, undefined, null)) as { quadroId: string | null }).quadroId;
    await ins('rastreio', { militar_id: id, unidade_id: unidade, equipe_id: equipe ? equipes.get(equipe) : null, jornada: equipe ? 'pronto' : 'adm', desde: '2026-01-01', quadro_id: quadro });
    M[nome] = id;
    return id;
  };
  const doPronto: string[][] = [];
  for (const equipe of ORDEM) {
    const ids: string[] = [];
    for (const [i, p] of EQUIPES[equipe]!.entries()) ids.push(await criar(p, i + 1, sb, equipe));
    doPronto.push(ids);
  }
  const doAdm: string[] = [];
  for (const [i, p] of ADM.entries()) doAdm.push(await criar(p, i + 1, sb, null));
  const doPosto: string[][] = [];
  for (const [k, trio] of DO_POSTO.entries()) { const ids: string[] = []; for (const [i, p] of trio.entries()) ids.push(await criar(p, i + 1, pb, ORDEM[k]!)); doPosto.push(ids); }

  // ---- as funções e as duas guarnições da meta; cabe um reforço no Incêndio (terceiro combatente) e um no Resgate (terceiro socorrista) ----
  const F: Record<string, string> = {};
  for (const nome of ['Chefe de Guarnição', 'Motorista', 'Combatente', 'Socorrista']) F[nome] = await ins('funcao', { unidade_id: sb, nome });
  const modelo = async (unidade: string, nome: string, viatura: string | null, prioridade: number, funcoes: [string, number, number, string | null][]) =>
    (await pedir('POST', `/api/unidades/${unidade}/guarnicoes`, { nome, vigencia: '2026-01', versao: { viatura, tipoViatura: viatura ?? 'ABT', prioridade, ativa: true, composicao: funcoes.map(([f, minimo, maximo, cnhExigida]) => ({ funcaoId: F[f], minimo, maximo, cnhExigida })) } })).id as string;
  const G = {
    incendio: await modelo(sb, 'Incêndio', 'ABT', 1, [['Chefe de Guarnição', 1, 1, null], ['Motorista', 1, 1, 'D'], ['Combatente', 2, 3, null]]),
    resgate: await modelo(sb, 'Resgate', 'AR', 2, [['Motorista', 1, 1, 'C'], ['Socorrista', 2, 3, null]]),
  };
  const meta = await ins('meta_padrao_versao', { unidade_id: sb, desde: '2026-01-01' });
  for (const [i, g] of [G.incendio, G.resgate].entries()) await banco.query('insert into meta_padrao_item (versao_id, guarnicao_id, ordem) values ($1, $2, $3)', [meta, g, i + 1]);
  const doPostoG = await modelo(pb, 'Incêndio do posto', null, 1, [['Chefe de Guarnição', 1, 1, null], ['Motorista', 1, 1, 'D'], ['Combatente', 1, 1, null]]);

  // ---- as três escalas ----
  const servico = async (nome: string) => {
    const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, nome]);
    const turnos = (await banco.query<{ id: string; letra: string }>('select id, letra from turno where servico_id = $1 order by letra', [s.id])).rows;
    return { id: s.id, t: Object.fromEntries(turnos.map((t) => [t.letra, t.id])) as Record<string, string> };
  };
  const pronto = await servico('Pronto'), jes = await servico('JES'), bioma = await servico('Bioma'), expediente = await servico('Expediente');
  const escala = async (nome: string, servicos: string[], itens: { guarnicaoId: string; inicio: string; fim: string }[]) => {
    const id = (await pedir('POST', `${U}/escalas`, { nome })).id as string;
    await pedir('PUT', `/api/escalas/${id}/servicos`, { servicoIds: servicos });
    if (itens.length) await pedir('PUT', `/api/escalas/${id}/vinculos/${MES}`, { itens });
    return id;
  };
  const doisTurnos = [G.incendio, G.resgate].flatMap((g) => [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }, { guarnicaoId: g, inicio: '20:00', fim: '08:00' }]);
  const ord = await escala('Ordinário', [pronto.id], doisTurnos);
  const reforco = await escala('Reforço do JES', [jes.id], doisTurnos);
  const doBioma = await escala('Guardiões do Bioma', [bioma.id], []);

  // ---- as cotas de janeiro, com a meta do dia em alguns dias ----
  const cotaJes = (await pedir('POST', `${U}/cotas`, { mes: MES, servicoId: jes.id, quantidade: 90, prioridade: 1 })).id as string;
  const cotaBioma = (await pedir('POST', `${U}/cotas`, { mes: MES, servicoId: bioma.id, quantidade: 16, prioridade: 2 })).id as string;
  await pedir('PUT', `/api/cotas/${cotaJes}/dias`, { dias: [9, 15, 16, 23, 30].map((d) => ({ data: dia(d), minimo: 4, maximo: null })) });
  await pedir('PUT', `/api/cotas/${cotaBioma}/dias`, { dias: [15, 22].map((d) => ({ data: dia(d), minimo: 2, maximo: null })) });

  // ---- o mês ----
  let alocacoes = 0;
  const alocar = async (militar: string, escalaId: string | null, s: { id: string }, turnoId: string, data: string, g: string | null, funcao: string | null, unidade = sb) => {
    alocacoes++;
    return ins('alocacao', { militar_id: militar, escala_id: escalaId, unidade_id: unidade, servico_id: s.id, turno_id: turnoId, data, guarnicao_id: g, funcao_id: funcao ? F[funcao] : null, origem: 'manual' });
  };
  const daEquipe = (d: number) => d % 4;            // a Alfa nos dias 4, 8, …, 24, 28
  let gira = 0;
  for (let d = 1; d <= 31; d++) {
    const data = dia(d), k = daEquipe(d), equipe = doPronto[k]!, folga = doPronto[(k + 2) % 4]!, semana = new Date(Date.UTC(2027, 0, d)).getUTCDay();
    // o Pronto: a equipe do dia, 24 horas
    for (const [i, m] of equipe.entries()) for (const letra of ['A', 'B']) await alocar(m, ord, pronto, pronto.t[letra]!, data, G[VAGAS[i]![0]], VAGAS[i]![1]);
    // o JES: gente da equipe que trabalhou dois dias antes; o primeiro reforça o Incêndio, o segundo o Resgate, e os outros ficam no turno, sem vaga. Um de dia, o seguinte de noite
    for (let j = 0; j < JES_DO_DIA[d - 1]!; j++) {
      const vaga: [string | null, string | null] = j === 0 ? [G.incendio, 'Combatente'] : j === 1 ? [G.resgate, 'Socorrista'] : [null, null];
      await alocar(folga[(d + j) % folga.length]!, reforco, jes, jes.t[j % 2 === 0 ? 'A' : 'B']!, data, vaga[0], vaga[1]);
    }
    // a diária do Bioma (8h às 16h): gente da equipe que trabalha no dia seguinte
    const amanha = doPronto[daEquipe(d + 1)]!;
    for (let j = 0; j < (BIOMA_DO_DIA[d] ?? 0); j++) await alocar(amanha[(gira++ + 2) % amanha.length]!, doBioma, bioma, bioma.t.B!, data, null, null);
    // o expediente, nos dias úteis (sem escala)
    if (semana >= 1 && semana <= 5 && d !== 1) for (const m of doAdm) await alocar(m, null, expediente, expediente.t.A!, data, null, null);
    // o posto: uma equipe de três por dia, 24 horas, na mesma escala
    for (const [i, m] of doPosto[k]!.entries()) for (const letra of ['A', 'B']) await alocar(m, ord, pronto, pronto.t[letra]!, data, doPostoG, ['Chefe de Guarnição', 'Motorista', 'Combatente'][i]!, pb);
  }

  // ---- os estados: o Ordinário publicado (na 1ª SB e no posto), o Reforço do JES em prévia e o Bioma em rascunho ----
  await pedir('POST', `/api/escalas/${ord}/mes/${MES}/previa`);
  await pedir('POST', `/api/escalas/${ord}/mes/${MES}/publicar`);
  await banco.query("insert into escala_estado (escala_id, unidade_id, mes, estado) values ($1, $2, $3, 'publicada') on conflict do nothing", [ord, pb, `${MES}-01`]);
  await pedir('POST', `/api/escalas/${reforco}/mes/${MES}/previa`);

  // o feriado do mês (se a carga ainda não o tiver)
  const jaTem = (await banco.query("select 1 from feriado where data = '2027-01-01'")).rows.length > 0;
  if (!jaTem) await pedir('POST', `${U}/feriados`, { data: '2027-01-01', descricao: 'Confraternização Universal', fixo: true });

  // quem grava: o Cb DINIZ, auxiliar administrativo da 1ª SB, com o nível de acesso de escalante
  const escalante = await criarAdmin(banco, { matricula: '100299-9', postoSigla: 'Cb', nomeGuerra: 'DINIZ', email: 'diniz@exemplo.test', senha: SENHA, hoje: '2026-01-01', lotacao: '1ª SB' });
  await banco.query("update papel_usuario set papel = 'escalante', unidade_id = $2 where usuario_id = $1", [escalante.usuarioId, sb]);
  void usuarioId;
  const total = (await banco.query<{ data: string; h: number }>(`select a.data::text as data, sum(case when t.fim > t.inicio then extract(epoch from t.fim - t.inicio) else extract(epoch from t.fim - t.inicio) + 86400 end) / 3600 as h
    from alocacao a join turno t on t.id = a.turno_id join servico s on s.id = a.servico_id where a.unidade_id = $1 and s.nome <> 'Expediente' group by 1 order by 1`, [sb])).rows;
  console.log('militares:', n, '| alocações:', alocacoes, '| horas por dia (sem o expediente):', total.map((x) => Number(x.h)).join(' '));
}
