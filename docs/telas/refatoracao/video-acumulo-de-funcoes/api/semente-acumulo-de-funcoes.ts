// O cenário do vídeo "O acúmulo de funções": 1ª SB, escala Ordinário, com janeiro de 2027 em prévia e fevereiro em rascunho (ainda sem a pré-escala), e o relógio em 12/01/2027. Tudo inventado.
// É o cenário do vídeo "Funções padrão" (DESIGN 2): as guarnições Incêndio (ABT) e Resgate (AR), as funções com os nomes de lá e o posto escrito como lá ("2º Sgt", "Cb", "Sd").
// A Alfa tem seis militares para sete vagas e tira a quarta, 13/01: nos dias dela falta o segundo socorrista do Resgate.
// No dia 13 ninguém do JES cobre a vaga: de noite o Sd DANTAS, combatente do Incêndio, já a acumula (o acúmulo é por turno); de dia ela está vazia, e é a que ele acumula no vídeo.
// Em fevereiro, as funções padrão são as de janeiro (a tela as copia do último mês salvo); o vídeo põe o acúmulo do Sd DANTAS nelas e gera a pré-escala.
// As guarnições já têm o bloco "No ESE" marcado (o lançamento e as funções), para a cena da combinação "Quando acumula".
import type { Banco } from '../src/banco/banco.ts';
import { garantirEquipesPadrao } from '../src/cadastros/equipes-padrao.ts';
import { quadroParaOPosto } from '../src/cadastros/quadros.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const JAN = '2027-01', FEV = '2027-02', DIA = 13;
const dia = (n: number, mes = JAN) => `${mes}-${String(n).padStart(2, '0')}`;

type Pessoa = [posto: string, nome: string, cnh?: string | null, voluntario?: boolean];
const ORDEM = ['Alfa', 'Bravo', 'Charlie', 'Delta'];
const EQUIPES: Record<string, Pessoa[]> = {
  Alfa: [['2º Sgt', 'ROCHA'], ['Cb', 'VIEIRA', 'D'], ['Sd', 'DANTAS'], ['Sd', 'MOURA'], ['Sd', 'PAIVA', 'C'], ['Sd', 'CUNHA']],
  Bravo: [['3º Sgt', 'BARROS'], ['Cb', 'LINS', 'D'], ['Sd', 'NEVES'], ['Sd', 'LOPES'], ['Sd', 'TORRES', 'C'], ['Sd', 'PRADO'], ['Sd', 'SALES']],
  Charlie: [['2º Sgt', 'CAMPOS'], ['Cb', 'MELO', 'D'], ['Cb', 'FARIAS', null, true], ['Sd', 'RAMOS'], ['Sd', 'LEAL', 'C'], ['Sd', 'SOUTO', null, true], ['Sd', 'VIANA', null, true]],
  Delta: [['3º Sgt', 'FREIRE'], ['Cb', 'AGUIAR', 'D'], ['Sd', 'COSTA', null, true], ['Sd', 'GOMES', null, true], ['Sd', 'MAIA', 'C'], ['Sd', 'NOVAES'], ['Sd', 'SERRA']],
};
const ADM: Pessoa[] = [['St', 'TAVARES'], ['3º Sgt', 'CHAVES'], ['Sd', 'BRITO']];
/** As sete vagas do Pronto, na ordem em que cada equipe as ocupa (a sétima, o segundo socorrista, a Alfa não tem quem ocupe). */
type Vaga = [guarnicao: 'incendio' | 'resgate', funcao: string];
const VAGAS: Vaga[] = [['incendio', 'Chefe de Guarnição'], ['incendio', 'Motorista'], ['incendio', 'Combatente'], ['incendio', 'Combatente'], ['resgate', 'Motorista'], ['resgate', 'Socorrista'], ['resgate', 'Socorrista']];

export async function semear({ banco, pedir, usuarioId }: { banco: Banco; pedir: Pedir; usuarioId: string }) {
  if (new Date().toISOString().slice(0, 7) !== JAN) throw new Error('o relógio do cenário é 12/01/2027: suba a API com RELOGIO=2027-01-12');
  const um = async <T = { id: string }>(sql: string, p: unknown[] = []) => (await banco.query<T>(sql, p)).rows[0]!;
  const ins = async (tabela: string, o: Record<string, unknown>) => {
    const k = Object.keys(o);
    return (await um(`insert into ${tabela} (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(o))).id;
  };
  const sb = (await um("select id from unidade where sigla = '1ª SB'")).id, gb = (await um("select id from unidade where sigla = '2º GB'")).id;
  const U = `/api/unidades/${sb}`;

  // ---- os militares: saem os 53 da carga de exemplo (ficam os serviços, os turnos e as equipes padrão) e entram os do vídeo ----
  await banco.query("delete from rastreio where militar_id in (select id from militar where matricula like '1000%')");
  await banco.query("delete from militar where matricula like '1000%'");
  await banco.query("update posto_grad set sigla = replace(replace(replace(replace(sigla, 'SGT', 'Sgt'), 'CB', 'Cb'), 'SD', 'Sd'), 'ST', 'St') where sigla ~ '(SGT|CB|SD|ST)'");
  const postos = new Map((await banco.query<{ id: string; sigla: string }>('select id, sigla from posto_grad')).rows.map((p) => [p.sigla, p.id]));
  const equipes = await garantirEquipesPadrao(banco);
  let n = 0;
  const M: Record<string, string> = {};
  const criar = async ([posto, nome, cnh, voluntario]: Pessoa, antiguidade: number, equipe: string | null) => {
    n++;
    const id = await ins('militar', { matricula: `1006${String(n).padStart(2, '0')}-${n % 10}`, posto_grad_id: postos.get(posto), nome_guerra: nome, antiguidade, motorista: !!cnh, cnh: cnh ? [cnh] : [], voluntario_pjes: !!voluntario, de_teste: false });
    const quadro = ((await quadroParaOPosto(banco, postos.get(posto)!, undefined, null)) as { quadroId: string | null }).quadroId;
    await ins('rastreio', { militar_id: id, unidade_id: sb, equipe_id: equipe ? equipes.get(equipe) : null, jornada: equipe ? 'pronto' : 'adm', desde: '2026-01-01', quadro_id: quadro });
    M[nome] = id;
    return id;
  };
  const doPronto: string[][] = [];
  for (const equipe of ORDEM) { const ids: string[] = []; for (const [i, p] of EQUIPES[equipe]!.entries()) ids.push(await criar(p, i + 1, equipe)); doPronto.push(ids); }
  const doAdm: string[] = [];
  for (const [i, p] of ADM.entries()) doAdm.push(await criar(p, i + 1, null));

  // ---- as funções e as duas guarnições do Pronto: o motorista do Incêndio pede CNH D, e o do Resgate, C ----
  const F: Record<string, string> = {};
  for (const nome of ['Chefe de Guarnição', 'Motorista', 'Combatente', 'Socorrista']) F[nome] = await ins('funcao', { unidade_id: sb, nome });
  const modelo = async (nome: string, viatura: string, prioridade: number, funcoes: [string, number, number | null, string | null][]) =>
    (await pedir('POST', `${U}/guarnicoes`, { nome, vigencia: '2026-01', versao: { viatura, tipoViatura: viatura, prioridade, ativa: true, composicao: funcoes.map(([f, minimo, maximo, cnhExigida]) => ({ funcaoId: F[f], minimo, maximo, cnhExigida })) } })).id as string;
  const G = {
    incendio: await modelo('Incêndio', 'ABT', 1, [['Chefe de Guarnição', 1, 1, null], ['Motorista', 1, 1, 'D'], ['Combatente', 2, 2, null]]),
    resgate: await modelo('Resgate', 'AR', 2, [['Motorista', 1, 1, 'C'], ['Socorrista', 2, 2, null]]),
  };
  const meta = await ins('meta_padrao_versao', { unidade_id: sb, desde: '2026-01-01' });
  for (const [i, g] of [G.incendio, G.resgate].entries()) await banco.query('insert into meta_padrao_item (versao_id, guarnicao_id, ordem) values ($1, $2, $3)', [meta, g, i + 1]);

  // ---- a escala Ordinário: o Pronto e o JES, com as duas guarnições de dia e de noite, em janeiro e em fevereiro ----
  const servico = async (nome: string) => {
    const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, nome]);
    const turnos = (await banco.query<{ id: string; letra: string }>('select id, letra from turno where servico_id = $1 order by letra', [s.id])).rows;
    return { id: s.id, t: Object.fromEntries(turnos.map((t) => [t.letra, t.id])) as Record<string, string> };
  };
  const pronto = await servico('Pronto'), jes = await servico('JES'), expediente = await servico('Expediente');
  const ord = (await pedir('POST', `${U}/escalas`, { nome: 'Ordinário' })).id as string;
  await pedir('PUT', `/api/escalas/${ord}/servicos`, { servicoIds: [pronto.id, jes.id] });
  const itens = Object.values(G).flatMap((g) => [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }, { guarnicaoId: g, inicio: '20:00', fim: '08:00' }]);
  for (const mes of [JAN, FEV]) await pedir('PUT', `/api/escalas/${ord}/vinculos/${mes}`, { itens });
  await pedir('POST', `${U}/cotas`, { mes: JAN, servicoId: jes.id, quantidade: 40, prioridade: 1, acumula: false });

  // ---- as funções padrão de janeiro (fevereiro, ainda sem salvar, copia as de janeiro) ----
  const padroes = Object.values(EQUIPES).flatMap((eq) => eq.map(([, nome], i) => ({ militarId: M[nome], guarnicaoId: G[VAGAS[i]![0]], funcaoId: F[VAGAS[i]![1]], acumulos: [], reservaId: null })));
  await pedir('PUT', `/api/escalas/${ord}/mes/${JAN}/funcoes-padrao?unidade=${sb}`, { padroes });

  // ---- janeiro: a equipe do dia nas sete vagas, 24 horas, e o Adm no expediente dos dias úteis. A Alfa tira os dias 1, 5, 9, 13… ----
  let alocacoes = 0;
  const alocar = async (militar: string, escalaId: string | null, s: { id: string }, turnoId: string, data: string, g: string | null, funcao: string | null, origem = 'pre_escala') => {
    alocacoes++;
    return ins('alocacao', { militar_id: militar, escala_id: escalaId, unidade_id: sb, servico_id: s.id, turno_id: turnoId, data, guarnicao_id: g, funcao_id: funcao ? F[funcao] : null, origem });
  };
  let daNoiteDoDantas = '';
  const daEquipe = (d: number) => (d - 1) % 4;            // a Alfa nos dias 1, 5, 9, 13, 17…; a Delta fecha o mês no dia 28 e a Charlie, no 31
  for (let d = 1; d <= 31; d++) {
    const data = dia(d), k = daEquipe(d), equipe = doPronto[k]!, folga = doPronto[(k + 2) % 4]!.filter((id) => [M.FARIAS, M.SOUTO, M.VIANA, M.COSTA, M.GOMES].includes(id)), semana = new Date(Date.UTC(2027, 0, d)).getUTCDay();
    for (const [i, m] of equipe.entries()) for (const letra of ['A', 'B']) {
      const id = await alocar(m, ord, pronto, pronto.t[letra]!, data, G[VAGAS[i]![0]], VAGAS[i]![1]);
      if (d === DIA && m === M.DANTAS && letra === 'B') daNoiteDoDantas = id;
    }
    // a vaga que a Alfa não preenche (o segundo socorrista): o JES cobre, de dia e de noite, nos outros dias da Alfa; no dia 13 fica para o acúmulo
    if (equipe.length < VAGAS.length && folga.length && d !== DIA) {
      await alocar(folga[d % folga.length]!, ord, jes, jes.t.B!, data, G.resgate, 'Socorrista', 'manual');
      await alocar(folga[(d + 1) % folga.length]!, ord, jes, jes.t.A!, data, G.resgate, 'Socorrista', 'manual');
    }
    if (semana >= 1 && semana <= 5 && d !== 1) for (const m of doAdm) await alocar(m, null, expediente, expediente.t.A!, data, null, null);
  }
  // o acúmulo da noite do dia 13: o Sd DANTAS já acumula o segundo socorrista do Resgate das 20h às 8h
  await pedir('POST', `/api/alocacoes/${daNoiteDoDantas}/acumulos`, { guarnicaoId: G.resgate, funcaoId: F.Socorrista });
  await pedir('POST', `/api/escalas/${ord}/mes/${JAN}/previa`);

  // ---- o bloco "No ESE" das duas guarnições: o lançamento e a função do ESE de cada função (a combinação de quem acumula é o vídeo que cadastra) ----
  const catalogo = (await pedir('GET', '/api/ese/itens')) as { id: string; tipo: string; nome: string; paiId: string | null }[];
  const item = (tipo: string, nome: string, pai?: string) => {
    const i = catalogo.find((x) => x.tipo === tipo && x.nome === nome && (pai === undefined || x.paiId === pai));
    if (!i) throw new Error(`o catálogo do ESE não tem ${tipo} ${nome}`);
    return i.id;
  };
  const bloco = async (g: string, grupo: string, lancamento: string, funcoes: [string, string][]) => {
    const l = item('lancamento', lancamento, item('grupo', grupo));
    await pedir('PUT', `/api/guarnicoes/${g}/ese/normal?unidade=${sb}`, { lancamentoId: l });
    await pedir('PUT', `/api/guarnicoes/${g}/ese/normal/funcoes?unidade=${sb}`, { itens: funcoes.map(([f, noEse]) => ({ funcaoId: F[f], acumuladas: [], eseFuncaoId: item('funcao', noEse, l) })) });
  };
  await pedir('PUT', `/api/unidades/${gb}/ese`, { omeId: item('ome', '2º GB - 2º GRUPAMENTO DE BOMBEIROS') });
  await pedir('PUT', `${U}/ese`, { pontoBaseId: item('ponto_base', '1ªSB / CARUARU') });
  await bloco(G.incendio, 'INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', [['Chefe de Guarnição', 'CHEFE DE GRUPO'], ['Motorista', 'MOTORISTA'], ['Combatente', 'COMBATENTE - AUXILIAR DE LINHA']]);
  await bloco(G.resgate, 'ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', [['Motorista', 'MOTORISTA'], ['Socorrista', 'SOCORRISTA']]);

  // quem grava: o 2º Sgt FONSECA, auxiliar administrativo da 1ª SB, com o nível de acesso de escalante
  await banco.query("update papel_usuario set papel = 'escalante', unidade_id = $2 where usuario_id = $1", [usuarioId, sb]);
  const previa = await pedir('GET', `/api/escalas/${ord}/mes/${FEV}/pre-escala?unidade=${sb}`);
  console.log('militares:', n, '| alocações de janeiro:', alocacoes, '| equipe de 13/01:', ORDEM[daEquipe(DIA)], '| a pré-escala de fevereiro:', JSON.stringify({ ...previa, equipes: undefined }).slice(0, 400));
  console.log('funções do ESE do Incêndio:', catalogo.filter((x) => x.tipo === 'funcao' && x.paiId === item('lancamento', 'UNIDADE TÁTICA DE INCÊNDIO', item('grupo', 'INCÊNDIO'))).map((x) => x.nome).join(' | '));
}
