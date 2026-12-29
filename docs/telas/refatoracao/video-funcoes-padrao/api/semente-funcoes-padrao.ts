// O cenário do vídeo "Funções padrão": 1ª SB, escala Ordinário. Tudo inventado.
// Dezembro de 2026 foi escalado à mão e está publicado: é o primeiro mês com funções padrão (ninguém tem padrão). Janeiro de 2027 está vazio, em rascunho: o vídeo copia os padrões e gera a pré-escala.
// A Equipe Alfa tem seis militares para sete vagas (o acúmulo cobre a que falta); as outras três têm sete. O Cb VIEIRA, motorista do Incêndio, tem férias de 10 a 19/01/2027 (a reserva assume a vaga).
// As guarnições e as funções têm os nomes do sistema em uso (Incêndio (ABT), Resgate (AR), Chefe de Guarnição…) e o posto é escrito como lá, pelas capturas de tela que o usuário mandou em 28/12/2026; nenhum nome de pessoa veio delas.
import type { Banco } from '../src/banco/banco.ts';
import { garantirEquipesPadrao } from '../src/cadastros/equipes-padrao.ts';
import { quadroParaOPosto } from '../src/cadastros/quadros.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const DEZ = '2026-12', JAN = '2027-01';
const dia = (n: number, mes: string) => `${mes}-${String(n).padStart(2, '0')}`;

/** Quem é quem: o posto, o nome de guerra e a CNH de quem está no quadro de motoristas. A ordem é a da antiguidade em cada posto. */
type Pessoa = [posto: string, nome: string, cnh?: string];
const EQUIPES: Record<string, Pessoa[]> = {
  Alfa: [['2º Sgt', 'ROCHA'], ['Cb', 'VIEIRA', 'D'], ['Sd', 'DANTAS'], ['Sd', 'MOURA', 'D'], ['Sd', 'PAIVA', 'C'], ['Sd', 'CUNHA']],
  Bravo: [['3º Sgt', 'BARROS'], ['Cb', 'LINS', 'D'], ['Sd', 'FARIAS'], ['Sd', 'GOMES'], ['Sd', 'TORRES', 'C'], ['Sd', 'NEVES'], ['Sd', 'REIS']],
  Charlie: [['2º Sgt', 'CAMPOS'], ['Cb', 'MELO', 'D'], ['Sd', 'PINTO'], ['Sd', 'SOUTO'], ['Sd', 'LEAL', 'C'], ['Sd', 'RAMOS'], ['Sd', 'VIANA']],
  Delta: [['3º Sgt', 'FREIRE'], ['Cb', 'AGUIAR', 'D'], ['Sd', 'BRITO'], ['Sd', 'COSTA'], ['Sd', 'MAIA', 'C'], ['Sd', 'NOVAES'], ['Sd', 'SERRA']],
};
const ADM: Pessoa[] = [['St', 'TAVARES'], ['3º Sgt', 'CHAVES'], ['3º Sgt', 'MOREIRA'], ['Cb', 'DINIZ'], ['Sd', 'LOPES'], ['Sd', 'PRADO']];
/** As sete vagas do Pronto, na ordem em que cada equipe as ocupa (a sétima, o segundo socorrista, a Alfa não tem quem ocupe). */
const VAGAS: [guarnicao: 'incendio' | 'resgate', funcao: string][] = [['incendio', 'Chefe de Guarnição'], ['incendio', 'Motorista'], ['incendio', 'Combatente'], ['incendio', 'Combatente'], ['resgate', 'Motorista'], ['resgate', 'Socorrista'], ['resgate', 'Socorrista']];

export async function semear({ banco, pedir, usuarioId }: { banco: Banco; pedir: Pedir; usuarioId: string }) {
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
  // o posto escrito como no sistema em uso ("2º Sgt", "Cb", "Sd"), e não em maiúsculas como na carga de exemplo
  await banco.query("update posto_grad set sigla = replace(replace(replace(replace(sigla, 'SGT', 'Sgt'), 'CB', 'Cb'), 'SD', 'Sd'), 'ST', 'St') where sigla ~ '(SGT|CB|SD|ST)'");
  const postos = new Map((await banco.query<{ id: string; sigla: string }>('select id, sigla from posto_grad')).rows.map((p) => [p.sigla, p.id]));
  const equipes = await garantirEquipesPadrao(banco);
  let n = 0;
  const M: Record<string, string> = {};
  const criar = async ([posto, nome, cnh]: Pessoa, antiguidade: number, equipe: string | null, voluntario: boolean) => {
    n++;
    const id = await ins('militar', { matricula: `1002${String(n).padStart(2, '0')}-${n % 10}`, posto_grad_id: postos.get(posto), nome_guerra: nome, antiguidade, motorista: !!cnh, cnh: cnh ? [cnh] : [], voluntario_pjes: voluntario, de_teste: false });
    const quadro = ((await quadroParaOPosto(banco, postos.get(posto)!, undefined, null)) as { quadroId: string | null }).quadroId;
    await ins('rastreio', { militar_id: id, unidade_id: sb, equipe_id: equipe ? equipes.get(equipe) : null, jornada: equipe ? 'pronto' : 'adm', desde: '2026-01-01', quadro_id: quadro });
    M[nome] = id;
    return id;
  };
  const doPronto: string[][] = [];
  for (const [equipe, pessoas] of Object.entries(EQUIPES)) {
    const ids: string[] = [];
    for (const [i, p] of pessoas.entries()) ids.push(await criar(p, i + 1, equipe, false));
    doPronto.push(ids);
  }
  const doAdm: string[] = [];
  for (const [i, p] of ADM.entries()) doAdm.push(await criar(p, i + 1, null, true));

  // ---- as funções e as duas guarnições do Pronto: o motorista do Incêndio pede CNH D, e o do Resgate, C (como na 1ª SB de verdade: o usuário corrigiu o B da versão 1) ----
  const F: Record<string, string> = {};
  for (const nome of ['Chefe de Guarnição', 'Motorista', 'Combatente', 'Socorrista']) F[nome] = await ins('funcao', { unidade_id: sb, nome });
  const modelo = async (nome: string, viatura: string, prioridade: number, funcoes: [string, number, number, string | null][]) =>
    (await pedir('POST', `${U}/guarnicoes`, { nome, vigencia: '2026-01', versao: { viatura, tipoViatura: viatura, prioridade, ativa: true, composicao: funcoes.map(([f, minimo, maximo, cnhExigida]) => ({ funcaoId: F[f], minimo, maximo, cnhExigida })) } })).id as string;
  const G = {
    incendio: await modelo('Incêndio', 'ABT', 1, [['Chefe de Guarnição', 1, 1, null], ['Motorista', 1, 1, 'D'], ['Combatente', 2, 2, null]]),
    resgate: await modelo('Resgate', 'AR', 2, [['Motorista', 1, 1, 'C'], ['Socorrista', 2, 2, null]]),
  };

  // ---- a escala Ordinário: o Pronto e o JES, com as duas guarnições de dia e de noite, em dezembro e em janeiro ----
  const servico = async (nome: string) => {
    const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, nome]);
    const turnos = (await banco.query<{ id: string; letra: string }>('select id, letra from turno where servico_id = $1 order by letra', [s.id])).rows;
    return { id: s.id, t: Object.fromEntries(turnos.map((t) => [t.letra, t.id])) as Record<string, string> };
  };
  const pronto = await servico('Pronto'), jes = await servico('JES');
  const ord = (await pedir('POST', `${U}/escalas`, { nome: 'Ordinário' })).id as string;
  await pedir('PUT', `/api/escalas/${ord}/servicos`, { servicoIds: [pronto.id, jes.id] });
  const itens = Object.values(G).flatMap((g) => [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }, { guarnicaoId: g, inicio: '20:00', fim: '08:00' }]);
  for (const mes of [DEZ, JAN]) await pedir('PUT', `/api/escalas/${ord}/vinculos/${mes}`, { itens });

  // ---- dezembro, escalado à mão: a equipe do dia nas vagas, 24 horas; na Alfa, o segundo socorrista é do JES (o Adm de dia, e de noite um militar da equipe que folgou dois dias antes) ----
  let alocacoes = 0, gira = 0;
  const alocar = async (militar: string, s: { id: string }, turnoId: string, data: string, [g, funcao]: (typeof VAGAS)[number]) => {
    await ins('alocacao', { militar_id: militar, escala_id: ord, servico_id: s.id, turno_id: turnoId, data, guarnicao_id: G[g], funcao_id: F[funcao], origem: 'manual' });
    alocacoes++;
  };
  for (let d = 1; d <= 31; d++) {
    const data = dia(d, DEZ), equipe = doPronto[(d - 1) % 4]!, folga = doPronto[(d + 1) % 4]!;
    for (const [i, m] of equipe.entries()) for (const letra of ['A', 'B']) await alocar(m, pronto, pronto.t[letra]!, data, VAGAS[i]!);
    for (let i = equipe.length; i < VAGAS.length; i++) {
      // a volta começa nos soldados do Adm
      await alocar(doAdm[(4 + gira++) % doAdm.length]!, jes, jes.t.A!, data, VAGAS[i]!);
      await alocar(folga[2 + (d % 2)]!, jes, jes.t.B!, data, VAGAS[i]!);
    }
  }
  await pedir('POST', `/api/escalas/${ord}/mes/${DEZ}/previa`);
  await pedir('POST', `/api/escalas/${ord}/mes/${DEZ}/publicar`);

  // ---- as férias do motorista do Incêndio da Alfa, em janeiro: é nos dias delas que a reserva assume a vaga ----
  const ferias = (await um("select id from tipo_afastamento where nome = 'Férias'")).id;
  await pedir('POST', `/api/militares/${M.VIEIRA}/afastamentos`, { tipoAfastamentoId: ferias, inicio: dia(10, JAN), fim: dia(19, JAN), servicos: 'remover' });

  // quem grava é gestor da 1ª SB (o nível de quem gera a pré-escala)
  await banco.query("update papel_usuario set papel = 'gestor', unidade_id = $2 where usuario_id = $1", [usuarioId, sb]);
  console.log('militares:', n, '| alocações de dezembro:', alocacoes, '| a Alfa tira serviço em janeiro nos dias', Array.from({ length: 31 }, (_, i) => i + 1).filter((d) => (d + 31 - 1) % 4 === 0).join(', '));
  return { sb, ord, G };
}
