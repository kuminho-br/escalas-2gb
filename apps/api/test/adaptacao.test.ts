import { mesPorExtenso, somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.98.6, Tarefa 3: a unidade de baixo adapta o serviço, a guarnição e a escala, e desfaz. Cenário fictício (D7): CBMPE > 2º GB > 1ª SB, e o 3º GB irmão. O `escalante` é o auxiliar da 1ª SB.
let api: ApiDeTeste;
let gb3: string;
let militar: string;
const atual = hojeRecife().slice(0, 7);
const prox = somarMeses(atual, 1);
const depois = somarMeses(atual, 2);
const erro = async (r: Response) => ((await r.json()) as { erro?: string }).erro;
const criar = async (caminho: string, corpo: unknown) => {
  const r = await api.pedir('admin', 'POST', caminho, corpo);
  expect(r.status, caminho).toBeLessThan(300);
  return ((await r.json()) as { id: string }).id;
};
const servico = (unidade: string, nome: string, tipo = 'diaria') => criar(`/api/unidades/${unidade}/servicos`, { nome, tipo, operacao: null, rotuloImpressao: null, cor: '#2F8F5B' });
const turno = (servicoId: string, letra: string, inicio: string, fim: string) => criar(`/api/servicos/${servicoId}/turnos`, { letra, inicio, fim });
const adaptar = (tipo: string, id: string, corpo: Record<string, unknown> = {}, quem: 'escalante' | 'admin' | 'gestorGb' = 'escalante') =>
  api.pedir(quem, 'POST', `/api/${tipo}/${id}/adaptar`, { unidadeId: api.ids.secao, desde: prox, ...corpo });
const adaptado = async (tipo: string, id: string, corpo: Record<string, unknown> = {}) => {
  const r = await adaptar(tipo, id, corpo);
  expect(r.status).toBe(201);
  return ((await r.json()) as { id: string }).id;
};
const desfazer = (tipo: string, id: string, desde: string, quem: 'escalante' | 'admin' = 'escalante') => api.pedir(quem, 'POST', `/api/${tipo}/${id}/desfazer-adaptacao`, { desde });
const linha = async <T>(sql: string, p: unknown[]) => (await api.banco.query<T>(sql, p)).rows;
const turnosDe = (id: string) => linha('select letra, to_char(inicio, \'HH24:MI\') as inicio, to_char(fim, \'HH24:MI\') as fim from turno where servico_id = $1 order by letra', [id]);
const lancar = async (unidade: string, servicoId: string, mes: string) => {
  const dele = async () => (await linha<{ id: string }>('select id from turno where servico_id = $1 limit 1', [servicoId]))[0]?.id;
  // a rota do turno devolve o serviço: o id do turno sai do banco
  if (!(await dele())) await turno(servicoId, 'A', '08:00', '20:00');
  const turnoId = (await dele())!;
  const escala = await inserir(api.banco, 'escala', { unidade_id: unidade, nome: `Lançada ${++lancadas}`, titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' });
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, servicoId]);
  await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: escala, unidade_id: unidade, servico_id: servicoId, turno_id: turnoId, data: `${mes}-0${(lancadas % 8) + 1}`, origem: 'manual' });
};
let lancadas = 0;
const travar = async (unidade: string, corpo: Record<string, unknown>) => expect((await api.pedir('admin', 'POST', `/api/unidades/${unidade}/travas`, corpo)).status).toBe(201);
const soltarTudo = () => api.banco.query('delete from trava');

beforeAll(async () => {
  api = await montarApi();
  const maeDoGb = (await linha<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb]))[0]!.mae_id;
  gb3 = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '3º GB AD', nome: 'Terceiro Grupamento de teste', mae_id: maeDoGb, desde: '2020-01-01' });
  const posto = (await linha<{ id: string }>("select id from posto_grad where sigla = 'SD'", []))[0]!.id;
  militar = await inserir(api.banco, 'militar', { matricula: '100810-1', posto_grad_id: posto, nome_guerra: 'ADAPTA' });
  await inserir(api.banco, 'rastreio', { militar_id: militar, unidade_id: api.ids.secao, equipe_id: await equipePadrao(api.banco, 'Alfa'), jornada: 'pronto', desde: `${atual}-01` });
});
afterAll(async () => {
  await api.fechar();
});

describe('6.98.6: adaptar', () => {
  let origem: string;
  let guarnicao: string;
  let escala: string;
  let funcao: string;

  beforeAll(async () => {
    origem = await servico(api.ids.gb, 'Rotina AD', 'ordinario');
    await turno(origem, 'A', '07:00', '19:00');
    await turno(origem, 'B', '19:00', '07:00');
    funcao = await criar(`/api/unidades/${api.ids.gb}/funcoes`, { nome: 'Combatente AD' });
    guarnicao = await criar(`/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'ABT AD', vigencia: atual, versao: { viatura: 'ABT-1', tipoViatura: null, prioridade: 2, ativa: true, composicao: [{ funcaoId: funcao, minimo: 1, maximo: 3, cnhExigida: 'D' }] } });
    escala = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Ordinário AD' });
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [origem] })).status).toBe(200);
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala}/vinculos/${atual}`, { itens: [{ guarnicaoId: guarnicao, inicio: '07:00', fim: '19:00' }] })).status).toBe(200);
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala}/ordem/${atual}`, { itens: [{ guarnicaoId: guarnicao, funcaoId: funcao, vaga: 1 }] })).status).toBe(200);
  });

  it('o auxiliar da 1ª SB adapta o serviço do GB: cópia própria com os turnos, o elo e o mês; o do GB não muda', async () => {
    const copia = await adaptado('servicos', origem);
    expect((await linha('select unidade_id, nome, adapta_id, to_char(adaptacao_desde, \'YYYY-MM\') as desde, adaptacao_ate, ativo from servico where id = $1', [copia]))[0]).toMatchObject({ unidade_id: api.ids.secao, nome: 'Rotina AD 1ª SB / 2º GB', adapta_id: origem, desde: prox, adaptacao_ate: null, ativo: true });
    expect(await turnosDe(copia)).toEqual(await turnosDe(origem));
    expect((await linha('select unidade_id, adapta_id from servico where id = $1', [origem]))[0]).toEqual({ unidade_id: api.ids.gb, adapta_id: null });
  });

  it('a cópia do serviço leva a marca "Não usa escala nem guarnição" (6.106)', async () => {
    const sobreaviso = await criar(`/api/unidades/${api.ids.gb}/servicos`, { nome: 'Sobreaviso AD', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', semEscala: true });
    const copia = await adaptado('servicos', sobreaviso);
    expect((await linha('select sem_escala from servico where id = $1', [copia]))[0]).toEqual({ sem_escala: true });
  });

  it('a guarnição adaptada tem uma versão no mês de início, igual à em vigor, com a composição', async () => {
    const copia = await adaptado('guarnicoes', guarnicao);
    const versoes = await linha<{ id: string; desde: string; viatura: string; prioridade: number; ativa: boolean }>("select id, to_char(vigencia_desde, 'YYYY-MM') as desde, viatura, prioridade, ativa from guarnicao_versao where guarnicao_id = $1", [copia]);
    expect(versoes).toMatchObject([{ desde: prox, viatura: 'ABT-1', prioridade: 2, ativa: true }]);
    expect(await linha('select funcao_id, minimo, maximo, cnh_exigida from composicao where guarnicao_versao_id = $1', [versoes[0]!.id])).toEqual([{ funcao_id: funcao, minimo: 1, maximo: 3, cnh_exigida: 'D' }]);
  });

  it('o serviço copiado traz a opção "Considera o voluntariado" do original (6.174)', async () => {
    const ligado = await criar(`/api/unidades/${api.ids.gb}/servicos`, { nome: 'Opção Ligada AD', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', consideraVoluntariado: true });
    const desligado = await servico(api.ids.gb, 'Opção Desligada AD', 'ordinario');
    expect(await linha('select considera_voluntariado from servico where id = $1', [await adaptado('servicos', ligado)])).toEqual([{ considera_voluntariado: true }]);
    expect(await linha('select considera_voluntariado from servico where id = $1', [await adaptado('servicos', desligado)])).toEqual([{ considera_voluntariado: false }]);
  });

  it('a escala adaptada tem a composição com os mesmos ids e os vínculos e a ordem em vigor, no mês de início', async () => {
    const copia = await adaptado('escalas', escala);
    expect(await linha('select servico_id, ordem from escala_servico where escala_id = $1', [copia])).toEqual([{ servico_id: origem, ordem: 1 }]);
    expect(await linha("select to_char(v.vigencia_desde, 'YYYY-MM') as desde, g.guarnicao_id, to_char(g.inicio, 'HH24:MI') as inicio from escala_vinculo_versao v join escala_guarnicao g on g.versao_id = v.id where v.escala_id = $1", [copia])).toEqual([{ desde: prox, guarnicao_id: guarnicao, inicio: '07:00' }]);
    expect(await linha("select to_char(v.vigencia_desde, 'YYYY-MM') as desde, i.guarnicao_id, i.funcao_id, i.vaga from ordem_escala_versao v join ordem_escala_item i on i.versao_id = v.id where v.escala_id = $1", [copia])).toEqual([{ desde: prox, guarnicao_id: guarnicao, funcao_id: funcao, vaga: 1 }]);
  });

  it('a cópia da escala leva o resumo por militar da origem (6.173)', async () => {
    const desligada = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Sem resumo AD' });
    await api.banco.query('update escala set resumo_por_militar = false where id = $1', [desligada]);
    const copia = await adaptado('escalas', desligada);
    expect(await linha('select resumo_por_militar from escala where id = $1', [copia])).toEqual([{ resumo_por_militar: false }]);
    // a escala com o resumo ligado (o padrão) é copiada ligada
    const ligada = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Com resumo AD' });
    const outra = await adaptado('escalas', ligada, { nome: 'Cópia com resumo AD' });
    expect(await linha('select resumo_por_militar from escala where id = $1', [outra])).toEqual([{ resumo_por_militar: true }]);
  });

  it('a cópia da escala leva o serviço no PDF da origem (6.285)', async () => {
    const desligada = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Sem serviço AD' });
    await api.banco.query('update escala set servico_no_pdf = false where id = $1', [desligada]);
    const copia = await adaptado('escalas', desligada);
    expect(await linha('select servico_no_pdf from escala where id = $1', [copia])).toEqual([{ servico_no_pdf: false }]);
    const ligada = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Com serviço AD' });
    const outra = await adaptado('escalas', ligada, { nome: 'Cópia com serviço AD' });
    expect(await linha('select servico_no_pdf from escala where id = $1', [outra])).toEqual([{ servico_no_pdf: true }]);
  });

  it('recusa a dona, a unidade de outro ramo, o mês passado e a segunda adaptação aberta', async () => {
    const s = await servico(api.ids.gb, 'Recusas AD');
    for (const unidadeId of [api.ids.gb, gb3]) {
      const r = await adaptar('servicos', s, { unidadeId }, 'admin');
      expect([r.status, await erro(r)]).toEqual([400, 'Só uma unidade abaixo da dona adapta o cadastro.']);
    }
    const passado = await adaptar('servicos', s, { desde: somarMeses(atual, -1) });
    expect([passado.status, await erro(passado)]).toEqual([400, 'A adaptação vale a partir deste mês ou de um mês seguinte.']);
    await adaptado('servicos', s);
    const outra = await adaptar('servicos', s, { nome: 'Outra' });
    expect([outra.status, await erro(outra)]).toEqual([409, 'Esta unidade já adaptou este cadastro.']);
  });

  it('a escala dos oficiais não desce e não se adapta', async () => {
    const rodada = await inserir(api.banco, 'escala', { unidade_id: api.ids.gb, nome: 'Oficiais AD', titulo: 'X', militares_doc: 'todos', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
    const r = await adaptar('escalas', rodada);
    expect([r.status, await erro(r)]).toEqual([400, 'A escala dos oficiais não desce e não se adapta.']);
  });

  it('não começa num mês com a origem lançada: diz o primeiro mês possível', async () => {
    const s = await servico(api.ids.gb, 'Lançado AD');
    await lancar(api.ids.secao, s, prox);
    const r = await adaptar('servicos', s);
    expect([r.status, await erro(r)]).toEqual([409, `Já há escala lançada com este cadastro em ${mesPorExtenso(prox)}. A adaptação pode valer a partir de ${mesPorExtenso(depois)}.`]);
    expect((await adaptar('servicos', s, { desde: depois })).status).toBe(201);
  });

  it('a guarnição sem versão em vigor no mês é recusada', async () => {
    const g = await criar(`/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'Futura AD', vigencia: somarMeses(atual, 3), versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [] } });
    const r = await adaptar('guarnicoes', g);
    expect([r.status, await erro(r)]).toEqual([400, `Esta guarnição não tem versão em vigor em ${mesPorExtenso(prox)}.`]);
  });

  it('o tema ou o item travado no GB recusa; o administrador passa pelas duas', async () => {
    const s = await servico(api.ids.gb, 'Travas AD');
    await travar(api.ids.gb, { assunto: 'servicos' });
    const tema = await adaptar('servicos', s);
    expect([tema.status, await erro(tema)]).toEqual([409, 'Travado por 2º GB.']);
    await soltarTudo();
    await travar(api.ids.gb, { assunto: 'servicos', itemId: s });
    const item = await adaptar('servicos', s);
    expect([item.status, await erro(item)]).toEqual([409, 'Travado por 2º GB.']);
    await travar(api.ids.gb, { assunto: 'guarnicoes' });
    expect((await adaptar('servicos', s, {}, 'admin')).status).toBe(201);
    await soltarTudo();
  });

  it('o nome repetido é recusado, na unidade e na linha da árvore, e com outro nome a adaptação sai', async () => {
    const s = await servico(api.ids.gb, 'Repetido AD');
    // a origem está sempre na mesma linha: o nome dela não serve à cópia
    const daLinha = await adaptar('servicos', s, { nome: 'repetido ad ' });
    expect(daLinha.status).toBe(409);
    expect(await erro(daLinha)).toMatch(/^Já existe "Repetido AD" em .+, na mesma linha da árvore\. Escolha outro nome\.$/);
    // o nome de outro serviço da própria unidade
    await servico(api.ids.secao, 'Da SB AD');
    const daUnidade = await adaptar('servicos', s, { nome: 'DA SB AD' });
    expect([daUnidade.status, await erro(daUnidade)]).toEqual([409, 'Já existe um cadastro com esse nome.']);
    expect((await adaptar('servicos', s, { nome: 'Repetido da SB' })).status).toBe(201);
  });

  it('sem nome, a cópia leva o da origem mais o rótulo da lotação da unidade (o nome é único na linha, 6.306)', async () => {
    const s = await servico(api.ids.gb, 'Sem nome AD');
    const copia = await adaptado('servicos', s);
    expect((await linha<{ nome: string }>('select nome from servico where id = $1', [copia]))[0]!.nome).toBe('Sem nome AD 1ª SB / 2º GB');
  });
});

describe('6.98.6: desfazer a adaptação', () => {
  it('antes do início apaga a cópia e o que ela copiou', async () => {
    const s = await servico(api.ids.gb, 'Apaga AD');
    await turno(s, 'A', '08:00', '20:00');
    const copia = await adaptado('servicos', s);
    const r = await desfazer('servicos', copia, atual);
    expect([r.status, await r.json()]).toEqual([200, { id: copia, apagada: true }]);
    expect(await linha('select 1 from servico where id = $1', [copia])).toEqual([]);
    const g = await criar(`/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'Apaga G AD', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [] } });
    const gc = await adaptado('guarnicoes', g);
    expect(((await (await desfazer('guarnicoes', gc, prox)).json()) as { apagada: boolean }).apagada).toBe(true);
    const e = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Apaga E AD' });
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${e}/servicos`, { servicoIds: [s] })).status).toBe(200);
    const ec = await adaptado('escalas', e);
    expect(((await (await desfazer('escalas', ec, prox)).json()) as { apagada: boolean }).apagada).toBe(true);
    expect(await linha('select 1 from escala where id = $1', [ec])).toEqual([]);
  });

  it('depois do início, grava o último mês em vigor; só se desfaz uma vez', async () => {
    const s = await servico(api.ids.gb, 'Depois AD');
    const copia = await adaptado('servicos', s, { desde: atual });
    const r = await desfazer('servicos', copia, depois);
    expect([r.status, await r.json()]).toEqual([200, { id: copia, apagada: false }]);
    expect((await linha("select to_char(adaptacao_ate, 'YYYY-MM') as ate from servico where id = $1", [copia]))[0]).toEqual({ ate: prox });
    const outra = await desfazer('servicos', copia, depois);
    expect([outra.status, await erro(outra)]).toEqual([409, 'Esta adaptação já foi desfeita.']);
    // adaptar de novo: o mesmo nome fica com a cópia antiga
    expect(await erro(await adaptar('servicos', s, { desde: depois }))).toBe('Já existe um cadastro com esse nome.');
    expect((await adaptar('servicos', s, { desde: depois, nome: 'Depois da SB' })).status).toBe(201);
  });

  it('recusa o que não é adaptação e o mês passado', async () => {
    const s = await servico(api.ids.gb, 'Não é AD');
    const r = await desfazer('servicos', s, prox, 'admin');
    expect([r.status, await erro(r)]).toEqual([400, 'Este cadastro não é uma adaptação.']);
    const copia = await adaptado('servicos', s);
    const passado = await desfazer('servicos', copia, somarMeses(atual, -1));
    expect([passado.status, await erro(passado)]).toEqual([400, 'A adaptação deixa de valer a partir deste mês ou de um mês seguinte.']);
  });

  it('usada numa cota, antes do início não se apaga', async () => {
    const s = await servico(api.ids.gb, 'Cota AD');
    const copia = await adaptado('servicos', s);
    await inserir(api.banco, 'cota', { mes: `${prox}-01`, unidade_id: api.ids.secao, servico_id: copia, quantidade: 2, prioridade: 1 });
    const r = await desfazer('servicos', copia, atual);
    expect([r.status, await erro(r)]).toEqual([409, `A adaptação já é usada em outro cadastro. Escolha um mês depois de ${mesPorExtenso(prox)}.`]);
    expect((await desfazer('servicos', copia, depois)).status).toBe(200);
  });

  it('com lançamento na adaptação, diz o primeiro mês possível; sob trava, desfazer é aceito', async () => {
    const s = await servico(api.ids.gb, 'Uso AD');
    const copia = await adaptado('servicos', s);
    await lancar(api.ids.secao, copia, depois);
    const r = await desfazer('servicos', copia, depois);
    expect([r.status, await erro(r)]).toEqual([409, `Já há escala lançada com a adaptação em ${mesPorExtenso(depois)}. Ela pode deixar de valer a partir de ${mesPorExtenso(somarMeses(atual, 3))}.`]);
    await travar(api.ids.gb, { assunto: 'servicos' });
    expect((await desfazer('servicos', copia, somarMeses(atual, 3))).status).toBe(200);
    await soltarTudo();
  });
});

describe('6.98.6: a ficha diz o que se pode fazer', () => {
  it('a ficha do de cima oferece adaptar; depois, aponta a adaptação; a cópia diz de quem é; sob trava, não oferece', async () => {
    const s = await servico(api.ids.gb, 'Ficha AD');
    const ficha = async (id: string, quem: 'escalante' | 'admin' = 'escalante') => (await (await api.pedir(quem, 'GET', `/api/servicos/${id}?unidade=${api.ids.secao}`)).json()) as Record<string, unknown>;
    expect(await ficha(s)).toMatchObject({ herdadoDe: '2º GB', podeAdaptar: true });
    const copia = await adaptado('servicos', s);
    const depoisDeAdaptar = await ficha(s);
    expect(depoisDeAdaptar).toMatchObject({ adaptacaoDaUnidade: { id: copia } });
    expect(depoisDeAdaptar.podeAdaptar).toBeUndefined();
    expect(await ficha(copia)).toMatchObject({ adaptacao: { origemId: s, de: '2º GB', desde: prox, ate: null } });
    expect((await ficha(copia)).guardada).toBeUndefined();
    await travar(api.ids.gb, { assunto: 'servicos', itemId: s });
    const outro = await servico(api.ids.gb, 'Ficha travada AD');
    await travar(api.ids.gb, { assunto: 'servicos', itemId: outro });
    const travada = await ficha(outro);
    expect(travada).toMatchObject({ trava: { travadoPor: { unidadeId: api.ids.gb, rotulo: expect.stringContaining('2º GB') } } });
    expect(travada.podeAdaptar).toBeUndefined();
    expect(await ficha(copia)).toMatchObject({ guardada: { por: '2º GB', aPartirDe: prox } });
    await soltarTudo();
  });

  it('as fichas da guarnição e da escala também', async () => {
    const g = await criar(`/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'Ficha G AD', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [] } });
    const e = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Ficha E AD' });
    for (const [tipo, id] of [['guarnicoes', g], ['escalas', e]] as const) {
      const ficha = (await (await api.pedir('escalante', 'GET', `/api/${tipo}/${id}?unidade=${api.ids.secao}`)).json()) as Record<string, unknown>;
      expect(ficha, tipo).toMatchObject({ podeAdaptar: true });
      const copia = await adaptado(tipo, id);
      const dela = (await (await api.pedir('escalante', 'GET', `/api/${tipo}/${copia}?unidade=${api.ids.secao}`)).json()) as Record<string, unknown>;
      expect(dela, tipo).toMatchObject({ adaptacao: { origemId: id, de: '2º GB' } });
    }
  });
});

describe('6.98.6: a lista de escalas do mês e o serviço do papel', () => {
  it('a lista pedida por mês mostra a adaptação no lugar da origem a partir do início', async () => {
    const e = await criar(`/api/unidades/${api.ids.gb}/escalas`, { nome: 'Por mês AD' });
    const copia = await adaptado('escalas', e);
    const daLista = async (consulta: string) => ((await (await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/escalas${consulta}`)).json()) as { id: string }[]).map((x) => x.id).filter((id) => id === e || id === copia).sort();
    expect(await daLista('')).toEqual([e, copia].sort());
    expect(await daLista(`?mes=${prox}`)).toEqual([copia]);
    expect((await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/escalas?mes=x`)).status).toBe(400);
  });

  it('qualquer serviço se adapta, o Saldo (o do papel operacional) também, e a cópia leva o nome próprio (6.307.3: o nome não decide)', async () => {
    const saldo = await servico(api.ids.gb, 'Saldo', 'ordinario');
    const r = await adaptar('servicos', saldo, { nome: 'Saldo da SB' });
    expect(r.status).toBe(201);
    expect((await linha<{ nome: string; adapta_id: string }>('select nome, adapta_id from servico where id = $1', [((await r.json()) as { id: string }).id]))[0]).toEqual({ nome: 'Saldo da SB', adapta_id: saldo });
  });
});
