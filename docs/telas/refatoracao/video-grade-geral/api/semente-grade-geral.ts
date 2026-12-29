// O cenário dos três vídeos da série "Grade geral" (ler, consultar, mexer): 1ª SB, janeiro de 2027, escala Ordinário em rascunho, com o relógio em 12/01/2027. Tudo inventado.
// Cada equipe do Pronto tira 24 h a cada quatro dias: a Alfa nos dias 1, 5, 9, 13, 17…; a Charlie 2, 6…; a Bravo 3, 7, 11, 15, 19…; a Delta 4, 8, 12, 16, 20…
// O mês traz, de propósito, cada marca que a Grade sabe mostrar:
//   o afastado (SD DANTAS, férias de 10 a 19), o choque (SD LOPES: JES B no dia 8 e Pronto A no dia 9), a permuta autorizada (SD BRITO, dia 13, com CB FARIAS, dia 15),
//   os motoristas (CB VIEIRA, CNH D, e SD PAIVA, CNH B), o externo (SD GOMES, da 2ª SB), o serviço em outra unidade (3º SGT TELES, na 2ª SB, dia 14),
//   o saldo acima da cota (CB LACERDA, 8 de 6), o PJES de quem deixou de ser voluntário (SD ITALO), as diárias (Bioma), o feriado (dia 1º) e a nota (2º SGT ROCHA).
// Para o vídeo 3: o SD NERY (Delta) está livre na sexta, 15, com uma vaga aberta no dia; no sábado, 16, o CB FARIAS e o SD LOPES cobrem um combatente da Delta, um de dia e o outro de noite,
// e sobra uma vaga livre; de 18 a 22 o JES do dia não está lançado (fica para o lote), e o JES tem cota no mês.
// COM_UNIDADE_DE_BAIXO=1 (o vídeo 2) cria o "PB Agreste" abaixo da 1ª SB, com três militares, para o agrupamento por unidade.
import type { Banco } from '../src/banco/banco.ts';
import { criarAdmin } from '../src/usuarios/criar-admin.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const MES = '2027-01';
const SENHA = 'senha-do-video-123';
const dia = (n: number, mes = MES) => `${mes}-${String(n).padStart(2, '0')}`;
// a matrícula da carga de exemplo, o nome de guerra no vídeo e a graduação (nula: fica a da carga). Os dois primeiros só saem do caminho: a carga já tinha um PAIVA e um DANTAS no Adm
const NOMES: [string, string, string | null][] = [
  ['100016-6', 'PACHECO', null], ['100004-4', 'DELGADO', null],
  ['100018-8', 'ROCHA', null], ['100022-2', 'VIEIRA', 'CB'], ['100023-3', 'PAIVA', null], ['100024-4', 'DANTAS', null], ['100025-5', 'LOPES', null], ['100026-6', 'BRITO', null],
  ['100036-6', 'FARIAS', 'CB'], ['100053-3', 'NERY', null],
];
// quem tem um papel na história não entra no rodízio do JES (o que cada um tem no mês é o que o vídeo mostra)
const DA_HISTORIA = ['DANTAS', 'LOPES', 'BRITO', 'FARIAS', 'NERY', 'TELES'];
const COMBATENTES: Record<string, string[]> = { Alfa: ['LOPES', 'BRITO'], Bravo: ['FARIAS'], Delta: ['NERY'] };

export async function semear({ banco, pedir, usuarioId }: { banco: Banco; pedir: Pedir; usuarioId: string }) {
  if (new Date().toISOString().slice(0, 7) !== MES) throw new Error('o cenário é de janeiro de 2027: suba a API com RELOGIO=2027-01-12');
  const um = async <T = { id: string }>(sql: string, p: unknown[] = []) => (await banco.query<T>(sql, p)).rows[0]!;
  const ins = async (tabela: string, o: Record<string, unknown>) => {
    const k = Object.keys(o);
    return (await um(`insert into ${tabela} (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(o))).id;
  };
  const sb = (await um("select id from unidade where sigla = '1ª SB'")).id, sb2 = (await um("select id from unidade where sigla = '2ª SB'")).id;
  const U = `/api/unidades/${sb}`;
  for (const [matricula, nome, posto] of NOMES) {
    await banco.query('update militar set nome_guerra = $2, posto_grad_id = coalesce((select id from posto_grad where sigla = $3), posto_grad_id) where matricula = $1', [matricula, nome, posto]);
  }
  // os dois motoristas do vídeo: o carro de bombeiros (D) e o carro de passeio (B), em linhas vizinhas
  await banco.query("update militar set motorista = true, cnh = '{D}' where matricula = '100022-2'");
  await banco.query("update militar set motorista = true, cnh = '{B}' where matricula = '100023-3'");
  // a Bravo fica com sete militares: as linhas dos que aparecem nos vídeos ficam perto umas das outras
  for (const [matricula, equipe] of [['100028-8', 'Delta'], ['100029-9', 'Delta'], ['100030-0', 'Charlie']]) {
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
  const pronto = await servico('Pronto'), jes = await servico('JES'), bioma = await servico('Bioma'), saldo = await servico('Saldo');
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
  await pedir('PUT', `/api/escalas/${ord}/servicos`, { servicoIds: [pronto.id, jes.id, saldo.id] });
  const itens = [G.incendio, G.resgate, G.salvamento].flatMap((g) => [{ guarnicaoId: g, inicio: '08:00', fim: '20:00' }, { guarnicaoId: g, inicio: '20:00', fim: '08:00' }]);
  await pedir('PUT', `/api/escalas/${ord}/vinculos/${MES}`, { itens });   // só janeiro: com o relógio em 12/01, a API não muda o vínculo de um mês passado
  const doBioma = (await pedir('POST', `${U}/escalas`, { nome: 'Guardiões do Bioma' })).id as string;
  await pedir('PUT', `/api/escalas/${doBioma}/servicos`, { servicoIds: [bioma.id] });
  await pedir('PUT', `/api/escalas/${doBioma}/vinculos/${MES}`, { itens: [{ guarnicaoId: G.florestal, inicio: '08:00', fim: '16:00' }] });
  // o JES tem cota no mês: o lote mostra "Resta da cota", e o painel do dia oferece o JES em "Adicionar serviço neste dia"
  await pedir('POST', `${U}/cotas`, { mes: MES, servicoId: jes.id, quantidade: 80, prioridade: 1 });

  const militares = (await banco.query<{ id: string; equipe: string | null; nome: string }>(
    `select m.id, e.nome as equipe, m.nome_guerra as nome from militar m join rastreio r on r.militar_id = m.id and r.unidade_id = $1 left join equipe e on e.id = r.equipe_id
      where m.matricula like '1000%' order by m.matricula`, [sb])).rows;
  const idDe = (nome: string) => { const m = militares.find((x) => x.nome === nome); if (!m) throw new Error('sem o militar ' + nome); return m.id; };
  const ORDEM = ['Alfa', 'Charlie', 'Bravo', 'Delta'];
  const equipes = ORDEM.map((n) => militares.filter((m) => m.equipe === n));
  if (equipes.map((e) => e.length).join() !== '9,10,7,10') throw new Error('as equipes não ficaram como os vídeos esperam: ' + equipes.map((e) => e.length).join());
  // as funções de cada equipe: os três primeiros chefiam, os três seguintes dirigem, os combatentes do Incêndio são os da história (ou os dois mais modernos); o resto, Resgatista e Guarda-vidas
  type Vaga = [string, string];
  const VAGAS: Vaga[] = [[G.incendio, 'Chefe'], [G.resgate, 'Chefe'], [G.salvamento, 'Chefe'], [G.incendio, 'Motorista'], [G.resgate, 'Motorista'], [G.salvamento, 'Motorista'], [G.resgate, 'Resgatista'], [G.salvamento, 'Guarda-vidas']];
  const COMB: Vaga = [G.incendio, 'Combatente'];
  const plano = equipes.map((eq, i) => {
    const nomes = COMBATENTES[ORDEM[i]!] ?? [], comb = eq.filter((m) => nomes.includes(m.nome)), outros = eq.filter((m) => !nomes.includes(m.nome));
    while (comb.length < 2) comb.push(outros.pop()!);
    const doPronto: [{ id: string; nome: string }, Vaga][] = [...comb.map((m) => [m, COMB] as [typeof m, Vaga]), ...outros.slice(0, VAGAS.length).map((m, k) => [m, VAGAS[k]!] as [typeof m, Vaga])];
    return { doPronto, abertas: VAGAS.slice(outros.length), doJes: outros.filter((m) => !DA_HISTORIA.includes(m.nome)).map((m) => m.id) };
  });
  let n = 0;
  const alocar = async (militar: string, escala: string, s: { id: string }, turnoId: string, data: string, g: string | null, funcao: string | null) => {
    n++;
    return ins('alocacao', { militar_id: militar, escala_id: escala, servico_id: s.id, turno_id: turnoId, data, guarnicao_id: g, funcao_id: funcao ? F[funcao] : null, origem: 'manual' });
  };
  const daPermuta: Record<string, string> = {};
  // do dia 20 de dezembro ao fim de janeiro: a Alfa entra nos dias 1, 5, 9… de janeiro
  const datas = [...Array.from({ length: 12 }, (_, i) => ({ data: dia(20 + i, '2026-12'), k: i, d: 0 })), ...Array.from({ length: 31 }, (_, i) => ({ data: dia(i + 1), k: i + 12, d: i + 1 }))];
  for (const { data, k, d } of datas) {
    const p = plano[k % 4]!;
    for (const [m, [g, funcao]] of p.doPronto) {
      if (m.nome === 'DANTAS' && d >= 10 && d <= 19) continue;                                  // de férias: os serviços do período saíram
      // no sábado, 16, o CB FARIAS (de dia) e o SD LOPES (de noite) cobrem o segundo combatente da Delta; e o Guarda-vidas do dia fica sem ninguém (a vaga livre do "Por outra função")
      if (d === 16 && funcao === 'Combatente' && m.nome !== 'NERY') { await alocar(idDe('FARIAS'), ord, pronto, pronto.t.A!, data, g, funcao); await alocar(idDe('LOPES'), ord, pronto, pronto.t.B!, data, g, funcao); continue; }
      if (d === 16 && funcao === 'Guarda-vidas') continue;
      for (const letra of ['A', 'B']) {
        const id = await alocar(m.id, ord, pronto, pronto.t[letra]!, data, g, funcao);
        if (letra === 'A' && ((m.nome === 'BRITO' && d === 13) || (m.nome === 'FARIAS' && d === 15))) daPermuta[m.nome] = id;
      }
    }
    // o JES fecha as vagas que a equipe não preenche, com gente da equipe que trabalhou dois dias antes (24 h de descanso antes e depois): um de dia, outro de noite
    const folga = plano[(k + 2) % 4]!.doJes, abertas = [...p.abertas];
    if (m_dantasFora(d, p)) abertas.push([G.resgate, 'Resgatista']);                             // a vaga do SD DANTAS, enquanto ele está de férias
    const meio = Math.floor(folga.length / 2);                                                    // quem tira o JES de dia e quem tira o de noite nunca é o mesmo; sem gente para a vaga, ela fica aberta
    for (const [i, [g, funcao]] of abertas.entries()) {
      if (i >= meio) break;
      if (d === 15 && funcao === 'Guarda-vidas') continue;                                       // sexta, 15: a vaga fica aberta, para o "Adicionar serviço neste dia" do SD NERY
      if (!(d >= 18 && d <= 22)) await alocar(folga[(k + i) % folga.length]!, ord, jes, jes.t.A!, data, g, funcao);   // de 18 a 22 o JES do dia fica para o lote
      await alocar(folga[(k + i + meio) % folga.length]!, ord, jes, jes.t.B!, data, g, funcao);
    }
  }
  function m_dantasFora(d: number, p: (typeof plano)[number]) { return d >= 10 && d <= 19 && p.doPronto.some(([m]) => m.nome === 'DANTAS'); }

  // o choque: o SD LOPES sai do JES B às 8h do dia 9 e entra no Pronto A do mesmo dia, sem as 12 h de descanso depois do PJES. O contorno liga os dias 8 e 9
  await alocar(idDe('LOPES'), ord, jes, jes.t.B!, dia(8), null, null);
  // as diárias do Bioma (8 h), em dias de folga
  for (const [nome, d] of [['HONORIO', 14], ['SAMPAIO', 23], ['ITALO', 9], ['SALES', 12], ['UCHOA', 20], ['BRAGA', 26], ['SAMPAIO', 7], ['HONORIO', 21]] as [string, number][]) await alocar(idDe(nome), doBioma, bioma, bioma.t.B!, dia(d), G.florestal, 'Combatente');
  // os saldos do Adm, em sábados e domingos (fora do expediente): o CB LACERDA passa da cota de 6; o 3º SGT KLEBER fica dentro dela
  for (const d of [2, 3, 9, 10, 16, 17, 23, 24]) await alocar(idDe('LACERDA'), ord, saldo, saldo.t.A!, dia(d), null, null);
  for (const d of [3, 10, 24]) await alocar(idDe('KLEBER'), ord, saldo, saldo.t.B!, dia(d), null, null);

  // o externo: o SD GOMES, da 2ª SB, trazido para a escala da 1ª SB, com três JES no mês
  const modeloDeSoldado = await um<{ posto_grad_id: string; de_teste: boolean; quadro_id: string | null }>(
    'select m.posto_grad_id, m.de_teste, r.quadro_id from militar m join rastreio r on r.militar_id = m.id where m.matricula = $1', ['100033-3']);
  const gomes = await ins('militar', { matricula: '100201-1', posto_grad_id: modeloDeSoldado.posto_grad_id, nome_guerra: 'GOMES', antiguidade: 201, motorista: false, cnh: '{}', voluntario_pjes: true, de_teste: modeloDeSoldado.de_teste });
  await ins('rastreio', { militar_id: gomes, unidade_id: sb2, equipe_id: null, jornada: 'pronto', desde: '2026-01-01', quadro_id: modeloDeSoldado.quadro_id });
  await ins('vinculo_externo', { militar_id: gomes, unidade_id: sb, desde: '2027-01-01', observacao: 'Reforço do JES em janeiro.' });
  for (const d of [6, 14, 26]) await alocar(gomes, ord, jes, jes.t.A!, dia(d), null, null);

  // o serviço em outra unidade: o 3º SGT TELES tira um Pronto A na 2ª SB na quinta, 14. A escala de lá está em rascunho
  const prontoDe = await um<{ tipo: string; operacao: string | null; cor: string; considera_voluntariado: boolean; quem_tira: string }>('select tipo, operacao, cor, considera_voluntariado, quem_tira from servico where id = $1', [pronto.id]);
  const prontoDaSb2 = await ins('servico', { unidade_id: sb2, nome: 'Pronto', tipo: prontoDe.tipo, operacao: prontoDe.operacao, cor: prontoDe.cor, considera_voluntariado: prontoDe.considera_voluntariado, quem_tira: prontoDe.quem_tira, sem_escala: false, tira_do_expediente: false });
  const turnoDaSb2 = await ins('turno', { servico_id: prontoDaSb2, letra: 'A', inicio: '08:00', fim: '20:00' });
  const escalaDaSb2 = (await pedir('POST', `/api/unidades/${sb2}/escalas`, { nome: 'Ordinário' })).id as string;
  await pedir('PUT', `/api/escalas/${escalaDaSb2}/servicos`, { servicoIds: [prontoDaSb2] });
  await ins('alocacao', { militar_id: idDe('TELES'), escala_id: escalaDaSb2, servico_id: prontoDaSb2, turno_id: turnoDaSb2, data: dia(14), guarnicao_id: null, funcao_id: null, origem: 'manual' });

  // o afastado: o SD DANTAS, de férias de 10 a 19 de janeiro
  const ferias = (await um("select id from tipo_afastamento where nome = 'Férias'")).id;
  await ins('afastamento', { militar_id: idDe('DANTAS'), tipo_afastamento_id: ferias, inicio: dia(10), fim: dia(19) });

  // quem tira PJES é voluntário PJES; o SD ITALO deixou de ser, e a barra dele sai riscada
  await banco.query("update militar set voluntario_pjes = true where id in (select a.militar_id from alocacao a join servico s on s.id = a.servico_id where s.tipo = 'pjes')");
  await banco.query('update militar set voluntario_pjes = false where id = $1', [idDe('ITALO')]);
  // o SD NERY é voluntário PJES: fora do dia da equipe, o militar do Pronto só entra por outro serviço, e o JES é o que o "Adicionar serviço neste dia" oferece a ele na sexta, 15
  await banco.query('update militar set voluntario_pjes = true where id = $1', [idDe('NERY')]);

  // o feriado do mês (se a carga ainda não o tiver, nem a 1ª SB nem acima dela)
  const jaTem = (await banco.query("select 1 from feriado where data = '2027-01-01'")).rows.length > 0;
  if (!jaTem) await pedir('POST', `${U}/feriados`, { data: '2027-01-01', descricao: 'Confraternização Universal', fixo: true });

  // o cadastro completo (nome completo e antiguidade sem repetir), para a ficha abrir sem o aviso de pendência
  await banco.query(`update militar m set nome_completo = (array['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio'])[1 + o.n % 6] || ' ' || initcap(m.nome_guerra) || ' da Silva', antiguidade = o.n
    from (select id, row_number() over (order by matricula)::int as n from militar) o where o.id = m.id`);

  // a permuta autorizada: o SD BRITO deixa o Pronto A da quarta, 13, e assume o da sexta, 15, do CB FARIAS
  if (!daPermuta.BRITO || !daPermuta.FARIAS) throw new Error('sem os dois serviços da permuta');
  await pedir('POST', '/api/permutas', { alocacaoA: daPermuta.BRITO, alocacaoB: daPermuta.FARIAS, motivo: 'Consulta médica.', comoGestor: 'autorizar' });
  // a nota do 2º SGT ROCHA, com prazo
  await pedir('POST', `/api/militares/${idDe('ROCHA')}/notas`, { texto: 'Entregar o atestado do curso de mergulho até o fim do mês.', prazo: '2027-01-29', modulo: 'escalas', lembrar: [] });

  // a unidade de baixo, só no vídeo 2 (o agrupamento "Por unidade"): três militares da Charlie passam a ser do PB Agreste
  if (process.env.COM_UNIDADE_DE_BAIXO === '1') {
    // o tipo é o da própria 1ª SB (qualquer tipo cabe abaixo de qualquer tipo)
    const tipoDaSb = (await um<{ tipo: string }>('select tipo from unidade where id = $1', [sb])).tipo;
    const pb = (await pedir('POST', '/api/unidades', { maeId: sb, tipo: tipoDaSb, sigla: 'PB Agreste', nome: 'Posto de Bombeiros do Agreste', desde: '2026-01-01' })).id as string;
    for (const nome of ['TAVORA', 'UCHOA', 'VALENCA']) await banco.query('update rastreio set unidade_id = $2 where militar_id = $1 and unidade_id = $3', [idDe(nome), pb, sb]);
  }

  // quem grava: o CB MOURA, auxiliar administrativo da 1ª SB, com o nível de acesso de escalante
  const escalante = await criarAdmin(banco, { matricula: '100013-3', postoSigla: 'CB', nomeGuerra: 'MOURA', email: 'moura@exemplo.test', senha: SENHA, hoje: '2026-01-01' });
  await banco.query("update papel_usuario set papel = 'escalante', unidade_id = $2 where usuario_id = $1", [escalante.usuarioId, sb]);
  void usuarioId;
  console.log('alocações:', n, '|', plano.map((p, i) => `${ORDEM[i]}: ${p.doPronto.length} no Pronto, ${p.abertas.length} vagas do JES, ${p.doJes.length} no rodízio do JES`).join(' | '));
}
