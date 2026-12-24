// O cenário do vídeo "Afastamentos do militar": 1ª SB, janeiro de 2027, escala Ordinário já publicada (o Efetivo do dia e o PDF dele só existem fora do rascunho). Tudo inventado.
// Cada equipe do Pronto tira 24 h a cada quatro dias; o JES fecha as funções que sobram. Dois militares da mesma equipe recebem o afastamento no vídeo.
import type { Banco } from '../src/banco/banco.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const MES = '2027-01';
const dia = (n: number, mes = MES) => `${mes}-${String(n).padStart(2, '0')}`;

export async function semear({ banco, pedir, usuarioId }: { banco: Banco; pedir: Pedir; usuarioId: string }) {
  const um = async <T = { id: string }>(sql: string, p: unknown[] = []) => (await banco.query<T>(sql, p)).rows[0]!;
  const ins = async (tabela: string, o: Record<string, unknown>) => {
    const k = Object.keys(o);
    return (await um(`insert into ${tabela} (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(o))).id;
  };
  const sb = (await um("select id from unidade where sigla = '1ª SB'")).id;
  const U = `/api/unidades/${sb}`;
  const servico = async (nome: string) => {
    const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, nome]);
    const turnos = (await banco.query<{ id: string; letra: string }>('select id, letra from turno where servico_id = $1 order by letra', [s.id])).rows;
    return { id: s.id, t: Object.fromEntries(turnos.map((t) => [t.letra, t.id])) as Record<string, string> };
  };
  const pronto = await servico('Pronto'), jes = await servico('JES');
  const F: Record<string, string> = {};
  for (const nome of ['Chefe', 'Motorista', 'Combatente', 'Resgatista', 'Guarda-vidas']) F[nome] = await ins('funcao', { unidade_id: sb, nome });
  const modelo = async (nome: string, tipoViatura: string, prioridade: number, funcoes: [string, number, number][]) =>
    (await pedir('POST', `${U}/guarnicoes`, { nome, vigencia: '2026-01', versao: { viatura: null, tipoViatura, prioridade, ativa: true, composicao: funcoes.map(([f, minimo, maximo]) => ({ funcaoId: F[f], minimo, maximo, cnhExigida: null })) } })).id as string;
  const G = {
    incendio: await modelo('Incêndio', 'ABT', 1, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Combatente', 2, 2]]),
    resgate: await modelo('Resgate', 'AR', 2, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Resgatista', 1, 1]]),
    salvamento: await modelo('Salvamento', 'ABSA', 3, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Guarda-vidas', 1, 1]]),
  };
  const ord = (await pedir('POST', `${U}/escalas`, { nome: 'Ordinário' })).id as string;
  await pedir('PUT', `/api/escalas/${ord}/servicos`, { servicoIds: [pronto.id, jes.id] });
  const itens = Object.values(G).flatMap((g) => [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }, { guarnicaoId: g, inicio: '20:00', fim: '08:00' }]);
  for (const mes of ['2026-12', MES]) await pedir('PUT', `/api/escalas/${ord}/vinculos/${mes}`, { itens });

  const militares = (await banco.query<{ id: string; equipe: string | null; nome: string }>(
    `select m.id, e.nome as equipe, m.nome_guerra as nome from militar m join rastreio r on r.militar_id = m.id and r.unidade_id = $1 left join equipe e on e.id = r.equipe_id
      where m.matricula like '1000%' order by m.matricula`, [sb])).rows;
  const equipes = ['Alfa', 'Bravo', 'Charlie', 'Delta'].map((n) => militares.filter((m) => m.equipe === n));
  const adm = militares.filter((m) => !m.equipe).map((m) => m.id);
  const SLOTS: [string, string][] = [[G.incendio, 'Chefe'], [G.incendio, 'Motorista'], [G.incendio, 'Combatente'], [G.incendio, 'Combatente'], [G.resgate, 'Chefe'], [G.resgate, 'Motorista'], [G.resgate, 'Resgatista'], [G.salvamento, 'Chefe'], [G.salvamento, 'Motorista'], [G.salvamento, 'Guarda-vidas']];
  let n = 0, gira = 0;
  const alocar = async (militar: string, s: { id: string }, turnoId: string, data: string, g: string, funcao: string) => {
    await ins('alocacao', { militar_id: militar, escala_id: ord, servico_id: s.id, turno_id: turnoId, data, guarnicao_id: g, funcao_id: F[funcao], origem: 'manual' }); n++;
  };
  // do dia 20 de dezembro ao fim de janeiro: a primeira equipe entra nos dias 1, 5, 9… de janeiro
  const datas = [...Array.from({ length: 12 }, (_, i) => ({ data: dia(20 + i, '2026-12'), k: i })), ...Array.from({ length: 31 }, (_, i) => ({ data: dia(i + 1), k: i + 12 }))];
  for (const { data, k } of datas) {
    const equipe = equipes[k % 4]!;
    const doPronto = Math.min(8, equipe.length);
    for (let i = 0; i < doPronto; i++) for (const letra of ['A', 'B']) await alocar(equipe[i]!.id, pronto, pronto.t[letra]!, data, SLOTS[i]![0], SLOTS[i]![1]);
    // o JES: gente do Adm de dia; de noite, gente da equipe que folgou dois dias antes
    const folga = equipes[(k + 2) % 4]!;
    for (let i = doPronto; i < SLOTS.length; i++) {
      await alocar(adm[gira++ % adm.length]!, jes, jes.t.A!, data, SLOTS[i]![0], SLOTS[i]![1]);
      await alocar(folga[(k + i) % folga.length]!.id, jes, jes.t.B!, data, SLOTS[i]![0], SLOTS[i]![1]);
    }
  }
  // o cadastro completo (nome completo e antiguidade sem repetir), para a ficha abrir sem o aviso de pendência
  await banco.query(`update militar m set nome_completo = (array['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio'])[1 + o.n % 6] || ' ' || initcap(m.nome_guerra) || ' da Silva', antiguidade = o.n
    from (select id, row_number() over (order by matricula)::int as n from militar) o where o.id = m.id`);
  // janeiro já publicado, em 20/12: o Efetivo do dia (e o PDF dele) mostra quem se afastou e manteve o serviço
  await banco.query("insert into escala_estado (escala_id, unidade_id, mes, estado, em_retificacao, mudou_por, mudou_em) values ($1, $2, '2027-01-01', 'publicada', false, $3, '2026-12-20T10:00:00-03:00')", [ord, sb, usuarioId]);
  // quem grava é gestor da 1ª SB: lança o afastamento e recebe a missão da vaga aberta
  await banco.query("update papel_usuario set papel = 'gestor', unidade_id = $2 where usuario_id = $1", [usuarioId, sb]);
  console.log('alocações:', n, '| adm:', adm.length, '|', equipes.map((e, i) => `equipe ${i}: ${e.map((m) => m.nome).join(', ')}`).join(' | '));
}
