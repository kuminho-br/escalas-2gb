// O cenário do vídeo "Permuta pedida pelo próprio militar": 1ª SB, escala Ordinário de janeiro de 2027 em prévia (a Minha escala não mostra rascunho). Tudo inventado.
// Sete militares do Pronto, todos combatentes do Incêndio, cada um com a própria conta: a troca entre eles é de mesmo serviço, mesma duração e mesma função.
// Antes da gravação já existe o pedido do Sd DIAS ao Cb FARIAS (o que o vídeo mostra sendo recusado). A resposta do Sd TAVARES à oferta do Sd LOPES entra no meio da gravação (cena.js), depois que a oferta existe.
// As guarnições e as funções têm os nomes do sistema em uso, e o posto é escrito como lá ("Cb", "Sd"); nenhum nome de pessoa veio de lá.
import type { Banco } from '../src/banco/banco.ts';
import { garantirEquipesPadrao } from '../src/cadastros/equipes-padrao.ts';
import { quadroParaOPosto } from '../src/cadastros/quadros.ts';
import { criarAdmin } from '../src/usuarios/criar-admin.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const MES = '2027-01', SENHA = 'senha-do-video-123';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;

/** Os militares da história: o posto, o nome de guerra, a equipe e os serviços do Pronto em janeiro ([dia, turno]). Todos têm conta: o e-mail é o nome em minúsculas. */
const HISTORIA: { posto: string; nome: string; equipe: string; servicos: [number, 'A' | 'B'][] }[] = [
  { posto: 'Sd', nome: 'BRITO', equipe: 'Alfa', servicos: [[13, 'A'], [19, 'A']] },       // quem pede: troca o dia 13 com o Cb FARIAS e pede o dia 19 ao Sd GOMES (e cancela)
  { posto: 'Cb', nome: 'FARIAS', equipe: 'Bravo', servicos: [[15, 'A'], [26, 'A']] },     // o colega: aceita o pedido do Sd BRITO e recusa o do Sd DIAS
  { posto: 'Sd', nome: 'DIAS', equipe: 'Charlie', servicos: [[24, 'A']] },                // já pediu ao Cb FARIAS o dia 26, antes da gravação
  { posto: 'Sd', nome: 'GOMES', equipe: 'Delta', servicos: [[21, 'A']] },                 // aparece na lista do Sd BRITO
  { posto: 'Sd', nome: 'LOPES', equipe: 'Alfa', servicos: [[18, 'B']] },                  // quem publica no mural (e tem o serviço de 6 h, que ninguém pode trocar)
  { posto: 'Sd', nome: 'NERY', equipe: 'Bravo', servicos: [[20, 'B']] },                  // responde à oferta, no vídeo
  { posto: 'Sd', nome: 'TAVARES', equipe: 'Charlie', servicos: [[22, 'B']] },             // responde à oferta, nos bastidores
];

export async function semear({ banco, pedir, usuarioId, pedirComo }: { banco: Banco; pedir: Pedir; usuarioId: string; pedirComo: (email: string) => Promise<Pedir> }) {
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
  const M: Record<string, string> = {};
  for (const [i, h] of HISTORIA.entries()) {
    const n = i + 1, matricula = `1003${String(n).padStart(2, '0')}-${n % 10}`;
    M[h.nome] = await ins('militar', { matricula, posto_grad_id: postos.get(h.posto), nome_guerra: h.nome, nome_completo: `${h.nome.charAt(0)}${h.nome.slice(1).toLowerCase()} de Souza Lima`, antiguidade: n, de_teste: false });
    const quadro = ((await quadroParaOPosto(banco, postos.get(h.posto)!, undefined, null)) as { quadroId: string | null }).quadroId;
    await ins('rastreio', { militar_id: M[h.nome], unidade_id: sb, equipe_id: equipes.get(h.equipe), jornada: 'pronto', desde: '2026-01-01', quadro_id: quadro });
    // a conta do militar: entra como a de um administrador e perde o nível de acesso (fica o militar comum, que só vê o que é dele)
    const conta = await criarAdmin(banco, { matricula, postoSigla: h.posto, nomeGuerra: h.nome, email: `${h.nome.toLowerCase()}@exemplo.test`, senha: SENHA, hoje: '2026-01-01' });
    await banco.query('delete from papel_usuario where usuario_id = $1', [conta.usuarioId]);
  }

  // ---- o Pronto: a guarnição do Incêndio, de dia e de noite; todos os da história são combatentes dela ----
  const F: Record<string, string> = {};
  for (const nome of ['Chefe de Guarnição', 'Motorista', 'Combatente']) F[nome] = await ins('funcao', { unidade_id: sb, nome });
  const modelo = async (nome: string, viatura: string | null, prioridade: number | null, funcoes: [string, number, number, string | null][]) =>
    (await pedir('POST', `${U}/guarnicoes`, { nome, vigencia: '2026-01', versao: { viatura, tipoViatura: viatura, prioridade, ativa: true, composicao: funcoes.map(([f, minimo, maximo, cnhExigida]) => ({ funcaoId: F[f], minimo, maximo, cnhExigida })) } })).id as string;
  const incendio = await modelo('Incêndio', 'ABT', 1, [['Chefe de Guarnição', 1, 1, null], ['Motorista', 1, 1, 'D'], ['Combatente', 2, 2, null]]);
  const servico = async (nome: string) => {
    const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, nome]);
    const turnos = (await banco.query<{ id: string; letra: string }>('select id, letra from turno where servico_id = $1 order by letra', [s.id])).rows;
    return { id: s.id, t: Object.fromEntries(turnos.map((t) => [t.letra, t.id])) as Record<string, string> };
  };
  const pronto = await servico('Pronto');
  const ord = (await pedir('POST', `${U}/escalas`, { nome: 'Ordinário' })).id as string;
  await pedir('PUT', `/api/escalas/${ord}/servicos`, { servicoIds: [pronto.id] });
  await pedir('PUT', `/api/escalas/${ord}/vinculos/${MES}`, { itens: [{ guarnicaoId: incendio, inicio: '08:00', fim: '20:00' }, { guarnicaoId: incendio, inicio: '20:00', fim: '08:00' }] });

  // ---- o serviço de 6 horas, que só o Sd LOPES tem no mês: é o caso em que ninguém pode trocar ----
  const evento = await ins('servico', { unidade_id: sb, nome: 'Prevenção em evento', tipo: 'pjes', operacao: null, cor: '#178A80', considera_voluntariado: true });
  const turnoDoEvento = await ins('turno', { servico_id: evento, letra: 'A', inicio: '14:00', fim: '20:00' });
  const prevencao = await modelo('Prevenção', null, null, [['Combatente', 2, 2, null]]);
  const doEvento = (await pedir('POST', `${U}/escalas`, { nome: 'Prevenção em evento' })).id as string;
  await pedir('PUT', `/api/escalas/${doEvento}/servicos`, { servicoIds: [evento] });
  await pedir('PUT', `/api/escalas/${doEvento}/vinculos/${MES}`, { itens: [{ guarnicaoId: prevencao, inicio: '14:00', fim: '20:00' }] });

  // ---- os serviços de janeiro ----
  const A: Record<string, string> = {};
  for (const h of HISTORIA) for (const [d, letra] of h.servicos) {
    A[`${h.nome}|${d}`] = await ins('alocacao', { militar_id: M[h.nome], escala_id: ord, servico_id: pronto.id, turno_id: pronto.t[letra], data: dia(d), guarnicao_id: incendio, funcao_id: F.Combatente, origem: 'manual' });
  }
  A['LOPES|23'] = await ins('alocacao', { militar_id: M.LOPES, escala_id: doEvento, servico_id: evento, turno_id: turnoDoEvento, data: dia(23), guarnicao_id: prevencao, funcao_id: F.Combatente, origem: 'manual' });

  // as duas escalas em prévia: a Minha escala mostra, e a permuta vale
  for (const e of [ord, doEvento]) await pedir('POST', `/api/escalas/${e}/mes/${MES}/previa`);

  // o pedido que já espera o Cb FARIAS: o Sd DIAS quer trocar o dia 24 pelo dia 26
  const comoDias = await pedirComo('dias@exemplo.test');
  await comoDias('POST', '/api/minhas-permutas', { minhaAlocacao: A['DIAS|24'], alocacaoDoColega: A['FARIAS|26'], motivo: 'Prova da faculdade no domingo.' });

  // quem semeia continua gestor da 1ª SB (não aparece no vídeo)
  await banco.query("update papel_usuario set papel = 'gestor', unidade_id = $2 where usuario_id = $1", [usuarioId, sb]);
  console.log('militares:', HISTORIA.length, '| serviços de janeiro:', Object.keys(A).length, '| o serviço do Sd TAVARES para a resposta do mural:', A['TAVARES|22']);
  return { sb, ord };
}
