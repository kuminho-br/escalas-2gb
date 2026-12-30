// O cenário do vídeo "Habilitações e CNH": 1ª SB, escala Ordinário (só o Pronto), com janeiro de 2027 em prévia e fevereiro em rascunho (sem a pré-escala), e o relógio em 12/01/2027. Tudo inventado.
// É o cenário do vídeo "Funções padrão" (DESIGN 2): o Incêndio (ABT) pede CNH D do motorista, e o Resgate (AR), CNH C; o posto é escrito como lá ("2º Sgt", "Cb", "Sd").
// A história: o Sd PAIVA (Alfa) tem CNH B e está no quadro de motoristas, mas a função padrão dele é Motorista do Resgate, que pede C. Por isso entra no turno sem função,
// e a vaga de motorista do Resgate fica vazia nos dias da Alfa (a quarta, 13/01, é o dia do vídeo). A seção atualiza a ficha dele para C, e ele passa a cobrir a vaga.
// O Sd CUNHA (Alfa) não tem CNH: entra com a conta dele e pede a B pela Minha ficha (o pedido fica aguardando).
// Em fevereiro, o Cb VIEIRA (motorista do Incêndio, CNH D) está de férias de 10 a 19, e a reserva dele é o Sd DANTAS, que não tem a D: é a linha da reserva na janela da pré-escala.
import type { Banco } from '../src/banco/banco.ts';
import { garantirEquipesPadrao } from '../src/cadastros/equipes-padrao.ts';
import { quadroParaOPosto } from '../src/cadastros/quadros.ts';
import { criarAdmin } from '../src/usuarios/criar-admin.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const JAN = '2027-01', FEV = '2027-02';
const SENHA = 'senha-do-video-123';
const dia = (n: number, mes = JAN) => `${mes}-${String(n).padStart(2, '0')}`;

type Pessoa = [posto: string, nome: string, cnh?: string | null];
const ORDEM = ['Alfa', 'Bravo', 'Charlie', 'Delta'];
const EQUIPES: Record<string, Pessoa[]> = {
  Alfa: [['2º Sgt', 'ROCHA'], ['Cb', 'VIEIRA', 'D'], ['Sd', 'DANTAS'], ['Sd', 'MOURA'], ['Sd', 'PAIVA', 'B'], ['Sd', 'CUNHA'], ['Sd', 'NERY']],
  Bravo: [['3º Sgt', 'BARROS'], ['Cb', 'LINS', 'D'], ['Sd', 'NEVES'], ['Sd', 'LOPES'], ['Sd', 'TORRES', 'C'], ['Sd', 'PRADO'], ['Sd', 'SALES']],
  Charlie: [['2º Sgt', 'CAMPOS'], ['Cb', 'MELO', 'D'], ['Cb', 'FARIAS'], ['Sd', 'RAMOS'], ['Sd', 'LEAL', 'C'], ['Sd', 'SOUTO'], ['Sd', 'VIANA']],
  Delta: [['3º Sgt', 'FREIRE'], ['Cb', 'AGUIAR', 'D'], ['Sd', 'COSTA'], ['Sd', 'GOMES'], ['Sd', 'MAIA', 'C'], ['Sd', 'NOVAES'], ['Sd', 'SERRA']],
};
const ADM: Pessoa[] = [['St', 'TAVARES'], ['3º Sgt', 'CHAVES'], ['Sd', 'BRITO']];
/** As sete vagas do Pronto, na ordem em que cada equipe as ocupa. */
type Vaga = [guarnicao: 'incendio' | 'resgate', funcao: string];
const VAGAS: Vaga[] = [['incendio', 'Chefe de Guarnição'], ['incendio', 'Motorista'], ['incendio', 'Combatente'], ['incendio', 'Combatente'], ['resgate', 'Motorista'], ['resgate', 'Socorrista'], ['resgate', 'Socorrista']];

export async function semear({ banco, pedir, usuarioId }: { banco: Banco; pedir: Pedir; usuarioId: string }) {
  if (new Date().toISOString().slice(0, 7) !== JAN) throw new Error('o relógio do cenário é 12/01/2027: suba a API com RELOGIO=2027-01-12');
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
  let n = 0;
  const M: Record<string, string> = {}, MATRICULA: Record<string, string> = {};
  const criar = async ([posto, nome, cnh]: Pessoa, antiguidade: number, equipe: string | null) => {
    n++;
    const matricula = `1007${String(n).padStart(2, '0')}-${n % 10}`;
    const id = await ins('militar', { matricula, posto_grad_id: postos.get(posto), nome_guerra: nome, antiguidade, motorista: !!cnh, cnh: cnh ? [cnh] : [], voluntario_pjes: false, de_teste: false });
    const quadro = ((await quadroParaOPosto(banco, postos.get(posto)!, undefined, null)) as { quadroId: string | null }).quadroId;
    await ins('rastreio', { militar_id: id, unidade_id: sb, equipe_id: equipe ? equipes.get(equipe) : null, jornada: equipe ? 'pronto' : 'adm', desde: '2026-01-01', quadro_id: quadro });
    M[nome] = id; MATRICULA[nome] = matricula;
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

  // ---- a escala Ordinário: o Pronto, com as duas guarnições de dia e de noite, em janeiro e em fevereiro ----
  const servico = async (nome: string) => {
    const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, nome]);
    const turnos = (await banco.query<{ id: string; letra: string }>('select id, letra from turno where servico_id = $1 order by letra', [s.id])).rows;
    return { id: s.id, t: Object.fromEntries(turnos.map((t) => [t.letra, t.id])) as Record<string, string> };
  };
  const pronto = await servico('Pronto'), expediente = await servico('Expediente');
  const ord = (await pedir('POST', `${U}/escalas`, { nome: 'Ordinário' })).id as string;
  await pedir('PUT', `/api/escalas/${ord}/servicos`, { servicoIds: [pronto.id] });
  const itens = Object.values(G).flatMap((g) => [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }, { guarnicaoId: g, inicio: '20:00', fim: '08:00' }]);
  for (const mes of [JAN, FEV]) await pedir('PUT', `/api/escalas/${ord}/vinculos/${mes}`, { itens });

  // ---- as funções padrão de janeiro (fevereiro, ainda sem salvar, copia as de janeiro): o Sd PAIVA está como Motorista do Resgate, que pede a C que ele ainda não tem
  //      (a tela não deixa escolher essa função para ele; o padrão vem de antes); a reserva do Cb VIEIRA é o Sd DANTAS, que não tem a D ----
  const padroes = Object.values(EQUIPES).flatMap((eq) => eq.map(([, nome], i) => ({ militarId: M[nome], guarnicaoId: G[VAGAS[i]![0]], funcaoId: F[VAGAS[i]![1]], acumulos: [], reservaId: nome === 'VIEIRA' ? M.DANTAS : null })));
  await pedir('PUT', `/api/escalas/${ord}/mes/${JAN}/funcoes-padrao?unidade=${sb}`, { padroes });

  // ---- janeiro: a equipe do dia nas vagas, 24 horas (o Sd PAIVA entra sem função), e o Adm no expediente dos dias úteis. A Alfa tira os dias 1, 5, 9, 13… ----
  let alocacoes = 0;
  const alocar = async (militar: string, escalaId: string | null, s: { id: string }, turnoId: string, data: string, g: string | null, funcao: string | null) => {
    alocacoes++;
    return ins('alocacao', { militar_id: militar, escala_id: escalaId, unidade_id: sb, servico_id: s.id, turno_id: turnoId, data, guarnicao_id: g, funcao_id: funcao ? F[funcao] : null, origem: 'pre_escala' });
  };
  const daEquipe = (d: number) => (d - 1) % 4;
  for (let d = 1; d <= 31; d++) {
    const data = dia(d), equipe = doPronto[daEquipe(d)]!, semana = new Date(Date.UTC(2027, 0, d)).getUTCDay();
    for (const [i, m] of equipe.entries()) for (const letra of ['A', 'B']) {
      const semFuncao = m === M.PAIVA;
      await alocar(m, ord, pronto, pronto.t[letra]!, data, semFuncao ? null : G[VAGAS[i]![0]], semFuncao ? null : VAGAS[i]![1]);
    }
    if (semana >= 1 && semana <= 5 && d !== 1) for (const m of doAdm) await alocar(m, null, expediente, expediente.t.A!, data, null, null);
  }
  await pedir('POST', `/api/escalas/${ord}/mes/${JAN}/previa`);

  // ---- as férias do Cb VIEIRA em fevereiro, de 10 a 19 ----
  const ferias = (await um("select id from tipo_afastamento where nome = 'Férias'")).id;
  await pedir('POST', `/api/militares/${M.VIEIRA}/afastamentos`, { tipoAfastamentoId: ferias, inicio: dia(10, FEV), fim: dia(19, FEV), servicos: 'remover' });

  // o cadastro completo (nome completo e antiguidade sem repetir), para a ficha abrir sem o aviso de pendência
  await banco.query(`update militar m set nome_completo = (array['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio'])[1 + o.n % 6] || ' ' || initcap(m.nome_guerra) || ' da Silva', antiguidade = o.n
    from (select id, row_number() over (order by matricula)::int as n from militar) o where o.id = m.id`);

  // a conta do Sd CUNHA: um militar sem nível de acesso (só a Minha ficha e a escala dele)
  const doCunha = await criarAdmin(banco, { matricula: MATRICULA.CUNHA!, postoSigla: 'Sd', nomeGuerra: 'CUNHA', email: 'cunha@exemplo.test', senha: SENHA, hoje: '2026-01-01' });
  await banco.query('delete from papel_usuario where usuario_id = $1', [doCunha.usuarioId]);
  // quem grava: o 2º Sgt FONSECA, da 1ª SB, com o nível de acesso de gestor (edita a ficha, escala e pesquisa pela CNH)
  await banco.query("update papel_usuario set papel = 'gestor', unidade_id = $2 where usuario_id = $1", [usuarioId, sb]);
  const previa = await pedir('GET', `/api/escalas/${ord}/mes/${FEV}/pre-escala?unidade=${sb}`);
  console.log('militares:', n, '| alocações de janeiro:', alocacoes, '| equipe de 13/01:', ORDEM[daEquipe(13)], '| a pré-escala de fevereiro:', JSON.stringify({ ...previa, equipes: undefined }).slice(0, 900));
}
