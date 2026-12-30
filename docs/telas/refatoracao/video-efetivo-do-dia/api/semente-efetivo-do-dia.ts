// O cenário do vídeo "Efetivo do dia" (Confecção de escalas): 1ª SB, escala Ordinário, janeiro de 2027 em prévia, com o relógio em 20/01/2027. O dia do vídeo é a terça, 26/01. Tudo inventado.
// As guarnições e as funções têm os nomes do vídeo "Funções padrão" (Incêndio (ABT), Resgate (AR), Chefe de Guarnição…) e o posto é escrito como lá ("2º Sgt", "Cb", "Sd").
// Cada equipe do Pronto tira 24 h a cada quatro dias; em 26/01 é a Alfa (seis militares para sete vagas) e, na véspera, a Delta (o Sd LOPES vem dela, até as 8h).
// O dia 26, de propósito:
//   Incêndio (ABT): completa, as 24 h (é a única ativada quando o vídeo começa);
//   Resgate (AR): o segundo socorrista falta das 8h às 20h; quem cobriria é o Sd NERY, que está no JES do dia sem função (CNH B);
//   Salvamento (ABS): a chefia vem por acúmulo (2º Sgt ROCHA), o motorista falta de dia e o combatente falta as 24 h (a vaga cai nos dois horários: é a do "Qual horário?");
//   Sem escala: três militares do expediente;
//   a unidade de baixo: o PB Agreste, com uma guarnição no dia (entra no PDF).
// A Florestal (ABTF) é um modelo ativo fora da meta: é o que a janela "Adicionar guarnição" oferece.
import type { Banco } from '../src/banco/banco.ts';
import { garantirEquipesPadrao } from '../src/cadastros/equipes-padrao.ts';
import { quadroParaOPosto } from '../src/cadastros/quadros.ts';
import { criarAdmin } from '../src/usuarios/criar-admin.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const MES = '2027-01', DIA = 26;
const SENHA = 'senha-do-video-123';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;

/** Quem é quem: o posto, o nome de guerra e a CNH de quem está no quadro de motoristas. A ordem é a da antiguidade em cada posto. */
type Pessoa = [posto: string, nome: string, cnh?: string];
const ORDEM = ['Alfa', 'Bravo', 'Charlie', 'Delta'];
const EQUIPES: Record<string, Pessoa[]> = {
  Alfa: [['2º Sgt', 'ROCHA'], ['Cb', 'VIEIRA', 'D'], ['Sd', 'DANTAS'], ['Sd', 'MOURA'], ['Sd', 'PAIVA', 'C'], ['Sd', 'CUNHA']],
  Bravo: [['3º Sgt', 'BARROS'], ['Cb', 'LINS', 'D'], ['Sd', 'FARIAS'], ['Sd', 'GOMES'], ['Sd', 'TORRES', 'C'], ['Sd', 'NEVES'], ['Sd', 'REIS']],
  Charlie: [['2º Sgt', 'CAMPOS'], ['Cb', 'MELO', 'D'], ['Sd', 'PINTO'], ['Sd', 'SOUTO'], ['Sd', 'LEAL', 'C'], ['Sd', 'NERY', 'B'], ['Sd', 'VIANA']],
  Delta: [['3º Sgt', 'FREIRE'], ['Cb', 'AGUIAR', 'D'], ['Sd', 'LOPES'], ['Sd', 'BRITO'], ['Sd', 'MAIA', 'C'], ['Sd', 'NOVAES'], ['Sd', 'SERRA']],
};
const ADM: Pessoa[] = [['St', 'TAVARES'], ['3º Sgt', 'CHAVES'], ['3º Sgt', 'MOREIRA'], ['Sd', 'COSTA'], ['Sd', 'PRADO']];
const DO_POSTO: Pessoa[] = [['3º Sgt', 'SALES'], ['Cb', 'UCHOA', 'D'], ['Sd', 'BRAGA'], ['Sd', 'ITALO']];
/** As sete vagas do Pronto, na ordem em que cada equipe as ocupa (a sétima, o segundo socorrista, a Alfa não tem quem ocupe). */
const VAGAS: [guarnicao: 'incendio' | 'resgate', funcao: string][] = [['incendio', 'Chefe de Guarnição'], ['incendio', 'Motorista'], ['incendio', 'Combatente'], ['incendio', 'Combatente'], ['resgate', 'Motorista'], ['resgate', 'Socorrista'], ['resgate', 'Socorrista']];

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
  // o posto escrito como no sistema em uso ("2º Sgt", "Cb", "Sd"), e não em maiúsculas como na carga de exemplo
  await banco.query("update posto_grad set sigla = replace(replace(replace(replace(sigla, 'SGT', 'Sgt'), 'CB', 'Cb'), 'SD', 'Sd'), 'ST', 'St') where sigla ~ '(SGT|CB|SD|ST)'");
  const postos = new Map((await banco.query<{ id: string; sigla: string }>('select id, sigla from posto_grad')).rows.map((p) => [p.sigla, p.id]));
  const equipes = await garantirEquipesPadrao(banco);
  // a unidade de baixo (o tipo é o da própria 1ª SB: qualquer tipo cabe abaixo de qualquer tipo)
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
  for (const [i, p] of ADM.entries()) await criar(p, i + 1, sb, null);
  for (const [i, p] of DO_POSTO.entries()) await criar(p, i + 1, pb, 'Alfa');

  // ---- as funções e as guarnições: o motorista do Incêndio e o do Salvamento pedem CNH D, e o do Resgate, C ----
  const F: Record<string, string> = {};
  for (const nome of ['Chefe de Guarnição', 'Motorista', 'Combatente', 'Socorrista']) F[nome] = await ins('funcao', { unidade_id: sb, nome });
  const modelo = async (nome: string, viatura: string, prioridade: number, funcoes: [string, number, number, string | null][]) =>
    (await pedir('POST', `${U}/guarnicoes`, { nome, vigencia: '2026-01', versao: { viatura, tipoViatura: viatura, prioridade, ativa: true, composicao: funcoes.map(([f, minimo, maximo, cnhExigida]) => ({ funcaoId: F[f], minimo, maximo, cnhExigida })) } })).id as string;
  const G = {
    incendio: await modelo('Incêndio', 'ABT', 1, [['Chefe de Guarnição', 1, 1, null], ['Motorista', 1, 1, 'D'], ['Combatente', 2, 2, null]]),
    resgate: await modelo('Resgate', 'AR', 2, [['Motorista', 1, 1, 'C'], ['Socorrista', 2, 2, null]]),
    salvamento: await modelo('Salvamento', 'ABS', 3, [['Chefe de Guarnição', 1, 1, null], ['Motorista', 1, 1, 'D'], ['Combatente', 1, 1, null]]),
    florestal: await modelo('Florestal', 'ABTF', 4, [['Motorista', 1, 1, 'D'], ['Combatente', 2, 2, null]]),
  };
  // a meta padrão da 1ª SB: as três guarnições que devem sair todo dia, nesta ordem (a Florestal fica fora)
  const meta = await ins('meta_padrao_versao', { unidade_id: sb, desde: '2026-01-01' });
  for (const [i, g] of [G.incendio, G.resgate, G.salvamento].entries()) await banco.query('insert into meta_padrao_item (versao_id, guarnicao_id, ordem) values ($1, $2, $3)', [meta, g, i + 1]);

  // ---- a escala Ordinário: o Pronto e o JES, com as três guarnições de dia e de noite ----
  const servico = async (nome: string) => {
    const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, nome]);
    const turnos = (await banco.query<{ id: string; letra: string }>('select id, letra from turno where servico_id = $1 order by letra', [s.id])).rows;
    return { id: s.id, t: Object.fromEntries(turnos.map((t) => [t.letra, t.id])) as Record<string, string> };
  };
  const pronto = await servico('Pronto'), jes = await servico('JES'), expediente = await servico('Expediente');
  const ord = (await pedir('POST', `${U}/escalas`, { nome: 'Ordinário' })).id as string;
  await pedir('PUT', `/api/escalas/${ord}/servicos`, { servicoIds: [pronto.id, jes.id] });
  const itens = [G.incendio, G.resgate, G.salvamento].flatMap((g) => [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }, { guarnicaoId: g, inicio: '20:00', fim: '08:00' }]);
  await pedir('PUT', `/api/escalas/${ord}/vinculos/${MES}`, { itens });   // só janeiro: com o relógio em 20/01, a API não muda o vínculo de um mês passado
  await pedir('POST', `${U}/cotas`, { mes: MES, servicoId: jes.id, quantidade: 80, prioridade: 1 });

  // ---- janeiro: a equipe do dia nas sete vagas do Incêndio e do Resgate, 24 horas; a vaga que a equipe não preenche é do JES (gente da equipe que trabalhou dois dias antes) ----
  let alocacoes = 0;
  type Vaga = [g: string | null, funcao: string | null];
  const alocar = async (militar: string, s: { id: string }, turnoId: string, data: string, [g, funcao]: Vaga, unidade = sb) => {
    alocacoes++;
    return ins('alocacao', { militar_id: militar, escala_id: ord, unidade_id: unidade, servico_id: s.id, turno_id: turnoId, data, guarnicao_id: g, funcao_id: funcao ? F[funcao] : null, origem: 'manual' });
  };
  const daEquipe = (d: number) => (d + 2) % 4;            // a Alfa nos dias 2, 6, …, 22, 26, 30; a Delta na véspera
  const doRocha: string[] = [];
  for (let d = 1; d <= 31; d++) {
    const data = dia(d), k = daEquipe(d), equipe = doPronto[k]!, folga = doPronto[(k + 2) % 4]!;
    for (const [i, m] of equipe.entries()) for (const letra of ['A', 'B']) {
      const id = await alocar(m, pronto, pronto.t[letra]!, data, [G[VAGAS[i]![0]], VAGAS[i]![1]]);
      if (d === DIA && m === M.ROCHA) doRocha.push(id);
    }
    for (let i = equipe.length; i < VAGAS.length; i++) {
      const vaga: Vaga = [G[VAGAS[i]![0]], VAGAS[i]![1]];
      // no dia do vídeo, quem cobriria o segundo socorrista de dia (o Sd NERY) está no JES sem função: a vaga fica aberta das 8h às 20h
      await alocar(d === DIA ? M.NERY! : folga[2 + (d % 2)]!, jes, jes.t.A!, data, d === DIA ? [null, null] : vaga);
      await alocar(d === DIA ? M.SOUTO! : folga[4 + (d % 2)]!, jes, jes.t.B!, data, vaga);
    }
  }
  // o Salvamento em 26/01: a chefia por acúmulo (o 2º Sgt ROCHA, que chefia o Incêndio), o motorista só de noite (Cb MELO, no JES) e o combatente sem ninguém
  for (const id of doRocha) await pedir('POST', `/api/alocacoes/${id}/acumulos`, { guarnicaoId: G.salvamento, funcaoId: F['Chefe de Guarnição'] });
  await alocar(M.MELO!, jes, jes.t.B!, dia(DIA), [G.salvamento, 'Motorista']);
  // quem marcou o voluntariado em 26/01: é quem a janela "Escolher militar" mostra de saída (a Bravo entra de serviço às 8h de 27/01: tirar o JES do dia 26 respeita as 12 h de descanso)
  for (const [nome, turno] of [['LINS', 'A'], ['FARIAS', 'A'], ['GOMES', 'A'], ['NEVES', 'A'], ['NERY', 'A'], ['SOUTO', 'B'], ['MELO', 'B'], ['VIANA', 'B']] as [string, string][]) {
    // o dia vai das 8h às 20h (480 a 1200 minutos); a noite, das 20h às 24h do dia e de 0h às 8h do dia seguinte
    const faixas: [string, number, number][] = turno === 'A' ? [[dia(DIA), 480, 1200]] : [[dia(DIA), 1200, 1440], [dia(DIA + 1), 0, 480]];
    for (const [data, inicio, fim] of faixas) await ins('disponibilidade', { militar_id: M[nome], data, inicio_min: inicio, fim_min: fim, origem: 'militar' });
    await banco.query("insert into voluntariado_lancamento (militar_id, mes, pelo_militar) values ($1, $2, true) on conflict do nothing", [M[nome], MES + '-01']);
  }

  // ---- sem escala: o expediente do dia (quem lança é a Grade geral) ----
  for (const nome of ['TAVARES', 'CHAVES', 'PRADO']) await ins('alocacao', { militar_id: M[nome], escala_id: null, unidade_id: sb, servico_id: expediente.id, turno_id: expediente.t.A, data: dia(DIA), guarnicao_id: null, funcao_id: null, origem: 'manual' });

  // ---- a unidade de baixo: o PB Agreste tira o Pronto na mesma escala, com a guarnição do posto ----
  const doPosto = (await pedir('POST', `/api/unidades/${pb}/guarnicoes`, { nome: 'Incêndio do posto', vigencia: '2026-01', versao: { viatura: null, tipoViatura: 'ABT', prioridade: 1, ativa: true, composicao: [['Chefe de Guarnição', 1], ['Motorista', 1], ['Combatente', 2]].map(([f, q]) => ({ funcaoId: F[f as string], minimo: q, maximo: q, cnhExigida: f === 'Motorista' ? 'D' : null })) } })).id as string;
  const vagasDoPosto = ['Chefe de Guarnição', 'Motorista', 'Combatente', 'Combatente'];
  for (const d of [DIA - 1, DIA]) for (const [i, [, nome]] of DO_POSTO.entries()) for (const letra of ['A', 'B']) await alocar(M[nome]!, pronto, pronto.t[letra]!, dia(d), [doPosto, vagasDoPosto[i]!], pb);

  // ---- a prévia de janeiro: a escala sai do rascunho (o PDF e os blocos das unidades de baixo só contam escala fora do rascunho) ----
  await pedir('POST', `/api/escalas/${ord}/mes/${MES}/previa`);
  await banco.query("insert into escala_estado (escala_id, unidade_id, mes, estado) values ($1, $2, $3, 'previa') on conflict do nothing", [ord, pb, `${MES}-01`]);

  // quem grava: o Cb DINIZ, auxiliar administrativo da 1ª SB, com o nível de acesso de escalante
  const escalante = await criarAdmin(banco, { matricula: '100299-9', postoSigla: 'Cb', nomeGuerra: 'DINIZ', email: 'diniz@exemplo.test', senha: SENHA, hoje: '2026-01-01', lotacao: '1ª SB' });
  await banco.query("update papel_usuario set papel = 'escalante', unidade_id = $2 where usuario_id = $1", [escalante.usuarioId, sb]);
  void usuarioId;
  console.log('militares:', n, '| alocações:', alocacoes, '| equipe de 26/01:', ORDEM[daEquipe(DIA)], '| véspera:', ORDEM[daEquipe(DIA - 1)]);
}
