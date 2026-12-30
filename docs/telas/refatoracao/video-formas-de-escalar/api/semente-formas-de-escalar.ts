// O cenário do vídeo "As formas de escalar" (o mapa das formas de pôr um militar na escala): 1ª SB, escala Ordinário, fevereiro de 2027 em rascunho e ainda sem a pré-escala, com o relógio em 20/01/2027. Tudo inventado.
// As guarnições e as funções têm os nomes do vídeo "Funções padrão" (Incêndio, Resgate, Chefe de Guarnição…) e o posto é escrito como lá ("2º Sgt", "Cb", "Sd"). O cenário parte do da "Escala do mês" (DESIGN 2).
// A Delta tira o dia 1º; a Alfa, os dias 2, 6, 10…; a Bravo, 3, 7…; a Charlie, 4, 8…
// O que o mês tem para o passeio, depois de a pré-escala ser gerada no próprio vídeo:
//   - a Alfa tem seis militares para sete vagas: nos dias dela falta o segundo socorrista do Resgate (as vagas que a Escala do mês completa);
//   - na Bravo, o Sd SALES não tem função padrão: entra no turno sem função, e o segundo socorrista fica vago (o que o Efetivo do dia acerta, no dia 3);
//   - o Sd DANTAS (Alfa, combatente do Incêndio) está de férias de 10 a 19/02: nos dias 10, 14 e 18 a vaga dele fica vazia;
//   - na quarta, 10, para a vaga do Sd DANTAS: o Sd SOUTO marcou o voluntariado; o Sd GOMES é voluntário e não marcou; o Sd LOPES está no Bioma das 8h às 16h (choque);
//     o 3º Sgt CHAVES, do Adm, está de expediente; o Sd AMARAL é externo, da 2ª SB;
//   - o JES tem 12 de cota em fevereiro e 8 já lançados, de noite, do dia 21 ao 28: com o da Escala do mês e os três do lote, a cota acaba.
import type { Banco } from '../src/banco/banco.ts';
import { garantirEquipesPadrao } from '../src/cadastros/equipes-padrao.ts';
import { quadroParaOPosto } from '../src/cadastros/quadros.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const FEV = '2027-02';
const dia = (n: number) => `${FEV}-${String(n).padStart(2, '0')}`;

/** Quem é quem: o posto, o nome de guerra, a CNH de quem está no quadro de motoristas e se é voluntário do PJES. A ordem é a da antiguidade em cada posto. */
type Pessoa = [posto: string, nome: string, cnh?: string | null, voluntario?: boolean];
const EQUIPES: Record<string, Pessoa[]> = {
  Alfa: [['2º Sgt', 'ROCHA'], ['Cb', 'VIEIRA', 'D'], ['Sd', 'DANTAS'], ['Sd', 'MOURA'], ['Sd', 'PAIVA', 'C'], ['Sd', 'CUNHA']],
  Bravo: [['3º Sgt', 'BARROS'], ['Cb', 'LINS', 'D'], ['Sd', 'NEVES'], ['Sd', 'LOPES', null, true], ['Sd', 'TORRES', 'C'], ['Sd', 'PRADO'], ['Sd', 'SALES']],
  Charlie: [['2º Sgt', 'CAMPOS'], ['Cb', 'MELO', 'D'], ['Cb', 'FARIAS', null, true], ['Sd', 'RAMOS'], ['Sd', 'LEAL', 'C'], ['Sd', 'SOUTO', null, true], ['Sd', 'VIANA', null, true]],
  Delta: [['3º Sgt', 'FREIRE'], ['Cb', 'AGUIAR', 'D'], ['Sd', 'COSTA', null, true], ['Sd', 'GOMES', null, true], ['Sd', 'MAIA', 'C'], ['Sd', 'NOVAES', null, true], ['Sd', 'SERRA']],
};
const ADM: Pessoa[] = [['St', 'TAVARES'], ['3º Sgt', 'CHAVES', null, true], ['Sd', 'BRITO']];
/** A função padrão de cada um, na ordem da equipe: as sete vagas do Pronto. O sétimo da Alfa não existe (falta um socorrista) e o Sd SALES fica sem padrão. */
type Vaga = [guarnicao: 'incendio' | 'resgate', funcao: string];
const VAGAS: Vaga[] = [['incendio', 'Chefe de Guarnição'], ['incendio', 'Motorista'], ['incendio', 'Combatente'], ['incendio', 'Combatente'], ['resgate', 'Motorista'], ['resgate', 'Socorrista'], ['resgate', 'Socorrista']];
const SEM_PADRAO = ['SALES'];

export async function semear({ banco, pedir, usuarioId }: { banco: Banco; pedir: Pedir; usuarioId: string }) {
  if (new Date().toISOString().slice(0, 7) !== '2027-01') throw new Error('o relógio do cenário é 20/01/2027: suba a API com RELOGIO=2027-01-20');
  const um = async <T = { id: string }>(sql: string, p: unknown[] = []) => (await banco.query<T>(sql, p)).rows[0]!;
  const ins = async (tabela: string, o: Record<string, unknown>) => {
    const k = Object.keys(o);
    return (await um(`insert into ${tabela} (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(o))).id;
  };
  const sb = (await um("select id from unidade where sigla = '1ª SB'")).id, sb2 = (await um("select id from unidade where sigla = '2ª SB'")).id;
  const U = `/api/unidades/${sb}`;

  // ---- os militares: saem os 53 da carga de exemplo (ficam os serviços, os turnos e as equipes padrão) e entram os do vídeo ----
  await banco.query("delete from rastreio where militar_id in (select id from militar where matricula like '1000%')");
  await banco.query("delete from militar where matricula like '1000%'");
  await banco.query("update posto_grad set sigla = replace(replace(replace(replace(sigla, 'SGT', 'Sgt'), 'CB', 'Cb'), 'SD', 'Sd'), 'ST', 'St') where sigla ~ '(SGT|CB|SD|ST)'");
  const postos = new Map((await banco.query<{ id: string; sigla: string }>('select id, sigla from posto_grad')).rows.map((p) => [p.sigla, p.id]));
  const equipes = await garantirEquipesPadrao(banco);
  let n = 0;
  const M: Record<string, string> = {};
  const criar = async ([posto, nome, cnh, voluntario]: Pessoa, antiguidade: number, equipe: string | null, unidade = sb) => {
    n++;
    const id = await ins('militar', { matricula: `1005${String(n).padStart(2, '0')}-${n % 10}`, posto_grad_id: postos.get(posto), nome_guerra: nome, antiguidade, motorista: !!cnh, cnh: cnh ? [cnh] : [], voluntario_pjes: !!voluntario, de_teste: false });
    const quadro = ((await quadroParaOPosto(banco, postos.get(posto)!, undefined, null)) as { quadroId: string | null }).quadroId;
    await ins('rastreio', { militar_id: id, unidade_id: unidade, equipe_id: equipe ? equipes.get(equipe) : null, jornada: equipe ? 'pronto' : 'adm', desde: '2026-01-01', quadro_id: quadro });
    M[nome] = id;
    return id;
  };
  for (const [equipe, pessoas] of Object.entries(EQUIPES)) for (const [i, p] of pessoas.entries()) await criar(p, i + 1, equipe);
  for (const [i, p] of ADM.entries()) await criar(p, i + 1, null);
  // o externo: um soldado da 2ª SB, trazido para tirar serviço extra na 1ª SB
  await criar(['Sd', 'AMARAL', null, true], 9, 'Bravo', sb2);
  await ins('vinculo_externo', { militar_id: M.AMARAL, unidade_id: sb, desde: '2027-01-15' });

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

  // ---- a escala Ordinário: o Pronto, o JES e o Saldo (o serviço que tira o Adm do expediente), com as duas guarnições de dia e de noite ----
  const servico = async (nome: string) => {
    const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, nome]);
    const turnos = (await banco.query<{ id: string; letra: string }>('select id, letra from turno where servico_id = $1 order by letra', [s.id])).rows;
    return { id: s.id, t: Object.fromEntries(turnos.map((t) => [t.letra, t.id])) as Record<string, string> };
  };
  const pronto = await servico('Pronto'), jes = await servico('JES'), saldo = await servico('Saldo'), bioma = await servico('Bioma');
  const ord = (await pedir('POST', `${U}/escalas`, { nome: 'Ordinário' })).id as string;
  await pedir('PUT', `/api/escalas/${ord}/servicos`, { servicoIds: [pronto.id, jes.id, saldo.id] });
  const itens = Object.values(G).flatMap((g) => [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }, { guarnicaoId: g, inicio: '20:00', fim: '08:00' }]);
  await pedir('PUT', `/api/escalas/${ord}/vinculos/${FEV}`, { itens });
  // o Bioma (diária, das 8h às 16h) tem a escala dele: é lá que o Sd LOPES está no dia 10
  const doBioma = (await pedir('POST', `${U}/escalas`, { nome: 'Guardiões do Bioma' })).id as string;
  await pedir('PUT', `/api/escalas/${doBioma}/servicos`, { servicoIds: [bioma.id] });

  // ---- as férias do Sd DANTAS, de 10 a 19/02 ----
  const ferias = (await um("select id from tipo_afastamento where nome = 'Férias'")).id;
  await pedir('POST', `/api/militares/${M.DANTAS}/afastamentos`, { tipoAfastamentoId: ferias, inicio: dia(10), fim: dia(19), servicos: 'remover' });

  // ---- as funções padrão de fevereiro (a pré-escala é gerada no vídeo, com a Delta no dia 1º) ----
  const padroes = Object.values(EQUIPES).flatMap((eq) => eq.map(([, nome], i) => ({ nome, vaga: VAGAS[i]! })).filter((x) => !SEM_PADRAO.includes(x.nome))
    .map(({ nome, vaga: [g, f] }) => ({ militarId: M[nome], guarnicaoId: G[g], funcaoId: F[f], acumulos: [], reservaId: null })));
  await pedir('PUT', `/api/escalas/${ord}/mes/${FEV}/funcoes-padrao?unidade=${sb}`, { padroes });

  // ---- o voluntariado de fevereiro ----
  const DIA: [number, number] = [480, 1200], NOITE: [number, number] = [1200, 1920];
  const marcar = async (nome: string, dias: [number, [number, number]][]) => {
    await ins('voluntariado_lancamento', { militar_id: M[nome], mes: `${FEV}-01`, pelo_militar: true });
    // a disponibilidade é guardada em minutos do dia; a noite passa da meia-noite e continua no dia seguinte
    for (const [d, [de, ate]] of dias) {
      await ins('disponibilidade', { militar_id: M[nome], data: dia(d), inicio_min: de, fim_min: Math.min(ate, 1440), origem: 'militar' });
      if (ate > 1440) await ins('disponibilidade', { militar_id: M[nome], data: new Date(Date.UTC(2027, 1, d + 1)).toISOString().slice(0, 10), inicio_min: 0, fim_min: ate - 1440, origem: 'militar' });   // o dia seguinte ao 28 é 1º de março
    }
  };
  await marcar('FARIAS', [[2, DIA], [22, NOITE], [26, NOITE]]);
  await marcar('VIANA', [[2, DIA], [14, DIA], [21, NOITE], [25, NOITE]]);
  await marcar('SOUTO', [[10, DIA]]);
  await marcar('COSTA', [[19, DIA], [23, NOITE], [27, NOITE]]);
  await marcar('NOVAES', [[23, DIA]]);
  await marcar('LOPES', [[10, DIA], [24, NOITE], [28, NOITE]]);
  await marcar('CHAVES', [[2, DIA], [10, DIA]]);
  await marcar('AMARAL', [[2, DIA], [10, DIA]]);

  // ---- as cotas: o JES tem 12 em fevereiro, e 8 já estão lançados, de noite, do dia 21 ao 28 (no turno, sem vaga) ----
  await pedir('POST', `${U}/cotas`, { mes: FEV, servicoId: jes.id, quantidade: 12, prioridade: 1, acumula: false });
  await pedir('POST', `${U}/cotas`, { mes: FEV, servicoId: bioma.id, quantidade: 10, prioridade: 2, acumula: false });
  // quem tira o JES da noite não é da equipe do dia nem da do dia seguinte (senão a pré-escala o deixaria fora do Pronto, sem o descanso)
  const daNoite: [string, number][] = [['VIANA', 21], ['FARIAS', 22], ['COSTA', 23], ['LOPES', 24], ['VIANA', 25], ['FARIAS', 26], ['COSTA', 27], ['LOPES', 28]];
  for (const [nome, d] of daNoite) await ins('alocacao', { militar_id: M[nome], escala_id: ord, unidade_id: sb, servico_id: jes.id, turno_id: jes.t.B, data: dia(d), guarnicao_id: null, funcao_id: null, origem: 'manual' });
  // o Sd LOPES no Bioma da quarta, 10, das 8h às 16h
  await ins('alocacao', { militar_id: M.LOPES, escala_id: doBioma, unidade_id: sb, servico_id: bioma.id, turno_id: bioma.t.B, data: dia(10), guarnicao_id: null, funcao_id: null, origem: 'manual' });

  // quem grava: o 2º Sgt FONSECA, auxiliar administrativo da 1ª SB, com o nível de acesso de escalante
  await banco.query("update papel_usuario set papel = 'escalante', unidade_id = $2 where usuario_id = $1", [usuarioId, sb]);
  const previa = await pedir('GET', `/api/escalas/${ord}/mes/${FEV}/pre-escala?unidade=${sb}&equipe=${equipes.get('Delta')}`);
  console.log('militares:', n, '| a prévia da pré-escala:', JSON.stringify(previa).slice(0, 500));
}
