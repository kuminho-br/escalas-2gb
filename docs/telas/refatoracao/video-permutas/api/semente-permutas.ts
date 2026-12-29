// O cenário do vídeo "Permutas pela Grade geral": 1ª SB, janeiro de 2027, escala Ordinário publicada. Tudo inventado.
// Cada equipe do Pronto tira 24 h a cada quatro dias (Alfa nos dias 1, 5, 9, 13, 17…; Charlie 2, 6…; Bravo 3, 7, 11, 15, 19…; Delta 4, 8…); o JES fecha as funções que sobram.
// Os quatro da história são os combatentes do Incêndio da Alfa (BRITO e LOPES) e da Bravo (FARIAS e NERY): a troca entre eles é de mesmo serviço, mesma duração e mesma função,
// e as quatro linhas ficam perto uma da outra na Grade: os dois da Alfa são os mais modernos dela, e três sargentos da Bravo passam para a Charlie e a Delta.
// Duas contas: o Cb MOURA, auxiliar administrativo com o nível de acesso de escalante, e o 1º Ten ARRUDA, gestor da 1ª SB.
import type { Banco } from '../src/banco/banco.ts';
import { criarAdmin } from '../src/usuarios/criar-admin.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const MES = '2027-01';
const SENHA = 'senha-do-video-123';
const dia = (n: number, mes = MES) => `${mes}-${String(n).padStart(2, '0')}`;
// a matrícula da carga de exemplo, o nome de guerra e a graduação no vídeo
const DA_HISTORIA: [string, string, string][] = [['100026-6', 'BRITO', 'SD'], ['100025-5', 'LOPES', 'SD'], ['100036-6', 'FARIAS', 'CB'], ['100034-4', 'NERY', 'SD']];

export async function semear({ banco, pedir, usuarioId }: { banco: Banco; pedir: Pedir; usuarioId: string }) {
  const um = async <T = { id: string }>(sql: string, p: unknown[] = []) => (await banco.query<T>(sql, p)).rows[0]!;
  const ins = async (tabela: string, o: Record<string, unknown>) => {
    const k = Object.keys(o);
    return (await um(`insert into ${tabela} (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(o))).id;
  };
  const sb = (await um("select id from unidade where sigla = '1ª SB'")).id;
  const U = `/api/unidades/${sb}`;
  for (const [matricula, nome, posto] of DA_HISTORIA) await banco.query('update militar set nome_guerra = $2, posto_grad_id = (select id from posto_grad where sigla = $3) where matricula = $1', [matricula, nome, posto]);
  const nomes = new Set(DA_HISTORIA.map((x) => x[1]));
  // a Bravo fica com sete militares: entre a linha do SD BRITO (a última da Alfa) e as do CB FARIAS e do SD NERY sobram poucas linhas, e as quatro cabem juntas na tela do vídeo
  for (const [matricula, equipe] of [['100028-8', 'Delta'], ['100029-9', 'Delta'], ['100030-0', 'Charlie']]) {
    // a equipe é a de quem já está nela na 1ª SB (as equipes da carga de exemplo não são da seção)
    const mudou = await banco.query(
      `update rastreio set equipe_id = (select r2.equipe_id from rastreio r2 join equipe e on e.id = r2.equipe_id where r2.unidade_id = $2 and e.nome = $3 limit 1)
        where militar_id = (select id from militar where matricula = $1) and unidade_id = $2 returning equipe_id`, [matricula, sb, equipe]);
    if (mudou.rows.length !== 1 || !(mudou.rows[0] as { equipe_id: string | null }).equipe_id) throw new Error('não mudou de equipe: ' + matricula);
  }

  const servico = async (nome: string) => {
    const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, nome]);
    const turnos = (await banco.query<{ id: string; letra: string }>('select id, letra from turno where servico_id = $1 order by letra', [s.id])).rows;
    return { id: s.id, t: Object.fromEntries(turnos.map((t) => [t.letra, t.id])) as Record<string, string> };
  };
  const pronto = await servico('Pronto'), jes = await servico('JES'), bioma = await servico('Bioma');
  const F: Record<string, string> = {};
  for (const nome of ['Chefe', 'Motorista', 'Combatente', 'Resgatista', 'Guarda-vidas']) F[nome] = await ins('funcao', { unidade_id: sb, nome });
  const modelo = async (nome: string, tipoViatura: string, prioridade: number, funcoes: [string, number, number][]) =>
    (await pedir('POST', `${U}/guarnicoes`, { nome, vigencia: '2026-01', versao: { viatura: null, tipoViatura, prioridade, ativa: true, composicao: funcoes.map(([f, minimo, maximo]) => ({ funcaoId: F[f], minimo, maximo, cnhExigida: null })) } })).id as string;
  const G = {
    incendio: await modelo('Incêndio', 'ABT', 1, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Combatente', 2, 2]]),
    resgate: await modelo('Resgate', 'AR', 2, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Resgatista', 1, 1]]),
    salvamento: await modelo('Salvamento', 'ABSA', 3, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Guarda-vidas', 1, 1]]),
    florestal: await modelo('Florestal', 'ABTF', 4, [['Combatente', 2, 2]]),
  };
  const ord = (await pedir('POST', `${U}/escalas`, { nome: 'Ordinário' })).id as string;
  await pedir('PUT', `/api/escalas/${ord}/servicos`, { servicoIds: [pronto.id, jes.id] });
  const itens = [G.incendio, G.resgate, G.salvamento].flatMap((g) => [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }, { guarnicaoId: g, inicio: '20:00', fim: '08:00' }]);
  for (const mes of ['2026-12', MES]) await pedir('PUT', `/api/escalas/${ord}/vinculos/${mes}`, { itens });
  // a escala das diárias do Bioma: o serviço de 8 h que o vídeo mostra hachurado, com "Duração diferente."
  const doBioma = (await pedir('POST', `${U}/escalas`, { nome: 'Guardiões do Bioma' })).id as string;
  await pedir('PUT', `/api/escalas/${doBioma}/servicos`, { servicoIds: [bioma.id] });
  await pedir('PUT', `/api/escalas/${doBioma}/vinculos/${MES}`, { itens: [{ guarnicaoId: G.florestal, inicio: '08:00', fim: '16:00' }] });

  const militares = (await banco.query<{ id: string; equipe: string | null; nome: string }>(
    `select m.id, e.nome as equipe, m.nome_guerra as nome from militar m join rastreio r on r.militar_id = m.id and r.unidade_id = $1 left join equipe e on e.id = r.equipe_id
      where m.matricula like '1000%' order by m.matricula`, [sb])).rows;
  const idDe = (nome: string) => militares.find((m) => m.nome === nome)!.id;
  // a ordem do rodízio: a Alfa entra nos dias 13 e 17 e a Bravo nos dias 15 e 19 (a permuta 1 troca o 13 pelo 15; a permuta 2, o 17 pelo 19)
  const equipes = ['Alfa', 'Charlie', 'Bravo', 'Delta'].map((n) => militares.filter((m) => m.equipe === n));
  if (equipes.map((e) => e.length).join() !== '9,10,7,10') throw new Error('as equipes não ficaram como o vídeo espera: ' + equipes.map((e) => e.length).join());
  const adm = militares.filter((m) => !m.equipe).map((m) => m.id);
  // as funções de cada equipe: os três primeiros chefiam, os três seguintes dirigem, os dois da história (ou, onde não há, os dois mais modernos) são os combatentes do Incêndio; o resto, Resgatista e Guarda-vidas
  type Vaga = [string, string];
  const VAGAS: Vaga[] = [[G.incendio, 'Chefe'], [G.resgate, 'Chefe'], [G.salvamento, 'Chefe'], [G.incendio, 'Motorista'], [G.resgate, 'Motorista'], [G.salvamento, 'Motorista'], [G.resgate, 'Resgatista'], [G.salvamento, 'Guarda-vidas']];
  const COMBATENTES: Vaga[] = [[G.incendio, 'Combatente'], [G.incendio, 'Combatente']];
  const plano = equipes.map((eq) => {
    const outros = eq.filter((m) => !nomes.has(m.nome)), comb = eq.filter((m) => nomes.has(m.nome));
    while (comb.length < 2) comb.push(outros.pop()!);
    const doPronto: [string, Vaga][] = [...comb.map((m, i) => [m.id, COMBATENTES[i]!] as [string, Vaga]), ...outros.slice(0, VAGAS.length).map((m, i) => [m.id, VAGAS[i]!] as [string, Vaga])];
    return { doPronto, abertas: VAGAS.slice(outros.length), folga: outros.map((m) => m.id) };
  });
  let n = 0, gira = 0;
  const alocar = async (militar: string, escala: string, s: { id: string }, turnoId: string, data: string, g: string, funcao: string) => {
    await ins('alocacao', { militar_id: militar, escala_id: escala, servico_id: s.id, turno_id: turnoId, data, guarnicao_id: g, funcao_id: F[funcao], origem: 'manual' }); n++;
  };
  // do dia 20 de dezembro ao fim de janeiro: a primeira equipe entra nos dias 1, 5, 9… de janeiro
  const datas = [...Array.from({ length: 12 }, (_, i) => ({ data: dia(20 + i, '2026-12'), k: i })), ...Array.from({ length: 31 }, (_, i) => ({ data: dia(i + 1), k: i + 12 }))];
  for (const { data, k } of datas) {
    const p = plano[k % 4]!;
    for (const [militar, [g, funcao]] of p.doPronto) for (const letra of ['A', 'B']) await alocar(militar, ord, pronto, pronto.t[letra]!, data, g, funcao);
    // o JES fecha as vagas que a equipe não preenche: gente do Adm de dia; de noite, gente da equipe que folgou dois dias antes (os quatro da história ficam de fora)
    const folga = plano[(k + 2) % 4]!.folga;
    for (const [i, [g, funcao]] of p.abertas.entries()) {
      await alocar(adm[gira++ % adm.length]!, ord, jes, jes.t.A!, data, g, funcao);
      await alocar(folga[(k + i) % folga.length]!, ord, jes, jes.t.B!, data, g, funcao);
    }
  }
  // as diárias do Bioma (8 h, das 8h às 16h), em dias de folga. A do CB HONORIO, no dia 14, fica entre os dois serviços da permuta 1
  for (const [nome, d] of [['HONORIO', 14], ['XAVIER', 23], ['ITALO', 9], ['SALES', 12], ['UCHOA', 20], ['BRAGA', 26]] as [string, number][]) await alocar(idDe(nome), doBioma, bioma, bioma.t.B!, dia(d), G.florestal, 'Combatente');

  // o cadastro completo (nome completo e antiguidade sem repetir), para a ficha abrir sem o aviso de pendência
  await banco.query(`update militar m set nome_completo = (array['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio'])[1 + o.n % 6] || ' ' || initcap(m.nome_guerra) || ' da Silva', antiguidade = o.n
    from (select id, row_number() over (order by matricula)::int as n from militar) o where o.id = m.id`);
  // janeiro já publicado, em 20/12: a permuta é a troca depois que a escala saiu
  for (const e of [ord, doBioma]) await banco.query("insert into escala_estado (escala_id, unidade_id, mes, estado, em_retificacao, mudou_por, mudou_em) values ($1, $2, '2027-01-01', 'publicada', false, $3, '2026-12-20T10:00:00-03:00')", [e, sb, usuarioId]);

  // as duas contas do vídeo: quem escala e quem autoriza, os dois só na 1ª SB
  const escalante = await criarAdmin(banco, { matricula: '100013-3', postoSigla: 'CB', nomeGuerra: 'MOURA', email: 'moura@exemplo.test', senha: SENHA, hoje: '2026-01-01' });
  const gestor = await criarAdmin(banco, { matricula: '100102-2', postoSigla: '1º TEN', nomeGuerra: 'ARRUDA', email: 'arruda@exemplo.test', senha: SENHA, hoje: '2026-01-01', lotacao: '1ª SB' });
  await banco.query("update papel_usuario set papel = 'escalante', unidade_id = $2 where usuario_id = $1", [escalante.usuarioId, sb]);
  await banco.query("update papel_usuario set papel = 'gestor', unidade_id = $2 where usuario_id = $1", [gestor.usuarioId, sb]);
  console.log('alocações:', n, '| adm:', adm.length, '|', plano.map((p, i) => `equipe ${i}: ${p.doPronto.length} no Pronto, ${p.abertas.length} vagas do JES`).join(' | '));
}
