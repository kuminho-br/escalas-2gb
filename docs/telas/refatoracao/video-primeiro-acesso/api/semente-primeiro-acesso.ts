// O cenário do vídeo "Primeiro acesso (e Esqueci minha senha)": 1ª SB, escala Ordinário em prévia em janeiro de 2027, com o relógio em 12/01/2027. Tudo inventado.
// Dois militares da Alfa ainda sem acesso, cada um com o e-mail institucional na ficha: o Sd PAIVA (recebe a senha provisória da Seção de Pessoal) e o Sd NERY (entra sozinho, pelo código no e-mail).
// O e-mail usa o domínio institucional, que é o único que o cadastro aceita, com a parte do nome claramente inventada (decisão da UNIVERSIDADE em 29/12/2026). Nenhum e-mail sai: o servidor do vídeo só guarda a mensagem.
// Quem é da Seção de Pessoal: o 1º Sgt LEMOS, lotado no 2º GB, com nível de acesso no grupamento (vê o bloco "Acesso ao sistema" de quem é das seções de baixo).
// A Alfa tira a quarta, 13/01: os dois têm serviço no dia seguinte ao do vídeo, para a tela inicial e a Minha escala.
import type { Banco } from '../src/banco/banco.ts';
import { garantirEquipesPadrao } from '../src/cadastros/equipes-padrao.ts';
import { quadroParaOPosto } from '../src/cadastros/quadros.ts';
import { criarAdmin } from '../src/usuarios/criar-admin.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const JAN = '2027-01';
const SENHA = 'senha-do-video-123';
/** O e-mail institucional de cada um dos dois militares do vídeo (o mesmo que o roteiro.js digita). */
export const EMAIL = { PAIVA: 'sd.paiva.exemplo@bombeiros.pe.gov.br', NERY: 'sd.nery.exemplo@bombeiros.pe.gov.br' } as Record<string, string>;
const dia = (n: number) => `${JAN}-${String(n).padStart(2, '0')}`;

type Pessoa = [posto: string, nome: string, cnh?: string | null];
const ORDEM = ['Alfa', 'Bravo', 'Charlie', 'Delta'];
const EQUIPES: Record<string, Pessoa[]> = {
  Alfa: [['2º Sgt', 'ROCHA'], ['Cb', 'VIEIRA', 'D'], ['Sd', 'DANTAS'], ['Sd', 'MOURA'], ['Sd', 'PAIVA', 'C'], ['Sd', 'CUNHA'], ['Sd', 'NERY']],
  Bravo: [['3º Sgt', 'BARROS'], ['Cb', 'LINS', 'D'], ['Sd', 'NEVES'], ['Sd', 'LOPES'], ['Sd', 'TORRES', 'C'], ['Sd', 'PRADO'], ['Sd', 'SALES']],
  Charlie: [['2º Sgt', 'CAMPOS'], ['Cb', 'MELO', 'D'], ['Cb', 'FARIAS'], ['Sd', 'RAMOS'], ['Sd', 'LEAL', 'C'], ['Sd', 'SOUTO'], ['Sd', 'VIANA']],
  Delta: [['3º Sgt', 'FREIRE'], ['Cb', 'AGUIAR', 'D'], ['Sd', 'COSTA'], ['Sd', 'GOMES'], ['Sd', 'MAIA', 'C'], ['Sd', 'NOVAES'], ['Sd', 'SERRA']],
};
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
  const criar = async ([posto, nome, cnh]: Pessoa, antiguidade: number, equipe: string) => {
    n++;
    const id = await ins('militar', { matricula: `1008${String(n).padStart(2, '0')}-${n % 10}`, posto_grad_id: postos.get(posto), nome_guerra: nome, antiguidade, motorista: !!cnh, cnh: cnh ? [cnh] : [], voluntario_pjes: false, de_teste: false, email: EMAIL[nome] ?? null });
    const quadro = ((await quadroParaOPosto(banco, postos.get(posto)!, undefined, null)) as { quadroId: string | null }).quadroId;
    await ins('rastreio', { militar_id: id, unidade_id: sb, equipe_id: equipes.get(equipe), jornada: 'pronto', desde: '2026-01-01', quadro_id: quadro });
    M[nome] = id;
    return id;
  };
  const doPronto: string[][] = [];
  for (const equipe of ORDEM) { const ids: string[] = []; for (const [i, p] of EQUIPES[equipe]!.entries()) ids.push(await criar(p, i + 1, equipe)); doPronto.push(ids); }

  // ---- as funções, as duas guarnições e a escala Ordinário (só o Pronto), com janeiro em prévia: a Alfa tira os dias 1, 5, 9, 13, 17… ----
  const F: Record<string, string> = {};
  for (const nome of ['Chefe de Guarnição', 'Motorista', 'Combatente', 'Socorrista']) F[nome] = await ins('funcao', { unidade_id: sb, nome });
  const modelo = async (nome: string, viatura: string, prioridade: number, funcoes: [string, number, number | null, string | null][]) =>
    (await pedir('POST', `${U}/guarnicoes`, { nome, vigencia: '2026-01', versao: { viatura, tipoViatura: viatura, prioridade, ativa: true, composicao: funcoes.map(([f, minimo, maximo, cnhExigida]) => ({ funcaoId: F[f], minimo, maximo, cnhExigida })) } })).id as string;
  const G = {
    incendio: await modelo('Incêndio', 'ABT', 1, [['Chefe de Guarnição', 1, 1, null], ['Motorista', 1, 1, 'D'], ['Combatente', 2, 2, null]]),
    resgate: await modelo('Resgate', 'AR', 2, [['Motorista', 1, 1, 'C'], ['Socorrista', 2, 2, null]]),
  };
  const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, 'Pronto']);
  const turnos = Object.fromEntries((await banco.query<{ id: string; letra: string }>('select id, letra from turno where servico_id = $1 order by letra', [s.id])).rows.map((t) => [t.letra, t.id])) as Record<string, string>;
  const ord = (await pedir('POST', `${U}/escalas`, { nome: 'Ordinário' })).id as string;
  await pedir('PUT', `/api/escalas/${ord}/servicos`, { servicoIds: [s.id] });
  await pedir('PUT', `/api/escalas/${ord}/vinculos/${JAN}`, { itens: Object.values(G).flatMap((g) => [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }, { guarnicaoId: g, inicio: '20:00', fim: '08:00' }]) });
  let alocacoes = 0;
  for (let d = 1; d <= 31; d++) for (const [i, m] of doPronto[(d - 1) % 4]!.entries()) for (const letra of ['A', 'B']) {
    alocacoes++;
    await ins('alocacao', { militar_id: m, escala_id: ord, unidade_id: sb, servico_id: s.id, turno_id: turnos[letra], data: dia(d), guarnicao_id: G[VAGAS[i]![0]], funcao_id: F[VAGAS[i]![1]], origem: 'pre_escala' });
  }
  await pedir('POST', `/api/escalas/${ord}/mes/${JAN}/previa`);

  // o cadastro completo (nome completo e antiguidade sem repetir), para a ficha abrir sem o aviso de pendência
  await banco.query(`update militar m set nome_completo = (array['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio'])[1 + o.n % 6] || ' ' || initcap(m.nome_guerra) || ' da Silva', antiguidade = o.n
    from (select id, row_number() over (order by matricula)::int as n from militar) o where o.id = m.id`);

  // quem grava a parte da Seção de Pessoal: o 1º Sgt LEMOS, lotado no 2º GB, com nível de acesso de escalante no grupamento
  const lemos = await criarAdmin(banco, { matricula: '100899-9', postoSigla: '1º Sgt', nomeGuerra: 'LEMOS', email: 'lemos@exemplo.test', senha: SENHA, hoje: '2026-01-01', lotacao: '2º GB' });
  await banco.query("update papel_usuario set papel = 'escalante', unidade_id = $2 where usuario_id = $1", [lemos.usuarioId, gb]);
  void usuarioId;
  const semAcesso = (await banco.query<{ nome: string; email: string; conta: boolean }>("select m.nome_guerra as nome, m.email, exists(select 1 from usuario u where u.militar_id = m.id) as conta from militar m where m.email like '%.exemplo@%' order by 1")).rows;
  console.log('militares:', n, '| alocações:', alocacoes, '| sem acesso:', JSON.stringify(semAcesso));
}
