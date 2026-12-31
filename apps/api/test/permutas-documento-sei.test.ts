import type { DocumentoParaOSei, Permuta } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unidadesDoCabecalho } from '../src/documentos/textos.ts';
import { parceiraDas24h } from '../src/permutas/documento-sei.ts';
import { aceitar, registrar as registrarPermuta } from '../src/permutas/permutas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.327: o documento da permuta para colar no SEI, e as 24 h do Pronto (duas permutas) num documento só. Dados fictícios (D7), dezembro de 2026: o 2º GB (gestorGb, que autoriza) e a 1ª SB abaixo dele.
// O Pronto tem o turno A das 07h às 19h e o B das 19h às 07h (colados); o "Reserva" é outro serviço com os mesmos horários. As permutas dos testes são montadas à mão, no banco (a conferência das regras
// da escala não é o assunto aqui); cada caso usa militares novos, para que um não vire candidato do outro.
fixarHoje(); // hoje fixo em 17/11/2026: nada aqui depende do dia em que a suíte roda

let api: ApiDeTeste;
let pronto: { id: string; a: string; b: string; c: string };
let reserva: { id: string; a: string; b: string };
let curto: { id: string; a: string; b: string; c: string };
let posto: string;
let escalaDoPronto: string;
let proximoNumero = 800;
let proximoMilitar = 0;
const d = (dia: number) => `2026-12-${String(dia).padStart(2, '0')}`;

type Militar = { id: string; matricula: string };
const militar = async (nome: string, completo: string | null = null): Promise<Militar> => {
  const n = ++proximoMilitar;
  const matricula = `2010${String(n).padStart(2, '0')}-${n % 10}`;
  const id = await inserir(api.banco, 'militar', { matricula, posto_grad_id: posto, nome_guerra: nome, nome_completo: completo, de_teste: true });
  return { id, matricula };
};
type Lado = { m: Militar; dia: number; turno: string; servico?: string };
type Extras = { decididaPor?: string; decididaEm?: string; motivo?: string; numeroSei?: string; id?: string; unidadeId?: string };
/** A alocação do lado (a que existe, ou uma nova): a permuta guarda o vínculo com ela, e a Grade o desfaz se o serviço for removido. */
const alocacaoDe = async (l: Lado): Promise<string> => {
  const servico = l.servico ?? pronto.id;
  const dia = d(l.dia);
  const existente = (await api.banco.query<{ id: string }>('select id from alocacao where militar_id = $1 and data = $2 and servico_id = $3 and turno_id = $4', [l.m.id, dia, servico, l.turno])).rows[0];
  return existente?.id ?? inserir(api.banco, 'alocacao', { militar_id: l.m.id, escala_id: escalaDoPronto, servico_id: servico, turno_id: l.turno, data: dia, origem: 'manual' });
};
/** Uma permuta montada à mão: o primeiro lado troca com o segundo (cada um assume o serviço do outro). */
const permuta = async (situacao: string, a: Lado, b: Lado, extras: Extras = {}): Promise<{ id: string; numero: string }> => {
  const numero = ++proximoNumero;
  const alocacoes = [await alocacaoDe(a), await alocacaoDe(b)];
  const id = await api.banco.transacao(async (tx) => {
    const pid = await inserir(tx, 'permuta', {
      ...(extras.id ? { id: extras.id } : {}),
      mes: '2026-12-01', unidade_id: extras.unidadeId ?? api.ids.secao, numero, ano: 2026, motivo: extras.motivo ?? 'curso de capacitação no dia 7.', situacao, registrada_como: 'gestor',
      numero_sei: extras.numeroSei ?? null, decidida_por: extras.decididaPor ?? null, decidida_em: extras.decididaEm ?? null,
    });
    const vigente = situacao === 'autorizada' || situacao === 'aguardando_aprovacao' || situacao === 'aguardando_aceite';
    const item = (alocacao: string, de: Lado, para: Lado) =>
      inserir(tx, 'permuta_item', { permuta_id: pid, alocacao_id: alocacao, militar_original_id: de.m.id, militar_novo_id: para.m.id, data: d(de.dia), servico_id: de.servico ?? pronto.id, turno_id: de.turno, vigente });
    await item(alocacoes[0]!, a, b);
    await item(alocacoes[1]!, b, a);
    return pid;
  });
  return { id, numero: `${numero}/2026` };
};
const documento = async (id: string, quem: Quem = 'gestorGb'): Promise<DocumentoParaOSei> => {
  const r = await api.pedir(quem, 'GET', `/api/permutas/${id}/documento-sei`);
  expect(r.status, await r.clone().text()).toBe(200);
  return (await r.json()) as DocumentoParaOSei;
};
/** As 24 h do Pronto: o turno A e o B, dos dois lados (o primeiro militar no dia 5, o segundo no dia 7). */
const vinteEQuatro = async (x: Militar, y: Militar, situacaoA = 'aguardando_aprovacao', situacaoB = 'aguardando_aprovacao', extrasA: Extras = {}, extrasB: Extras = {}) => ({
  a: await permuta(situacaoA, { m: x, dia: 5, turno: pronto.a }, { m: y, dia: 7, turno: pronto.a }, extrasA),
  b: await permuta(situacaoB, { m: x, dia: 5, turno: pronto.b }, { m: y, dia: 7, turno: pronto.b }, extrasB),
});

beforeAll(async () => {
  api = await montarApi();
  const servico = async (nome: string, turnos: [string, string, string][]) => {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo: 'ordinario', cor: '#2F8F5B' });
    const ids: string[] = [];
    for (const [letra, inicio, fim] of turnos) ids.push(await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim }));
    return { id, ids };
  };
  const p = await servico('Pronto', [['A', '07:00', '19:00'], ['B', '19:00', '07:00'], ['C', '21:00', '07:00']]);
  pronto = { id: p.id, a: p.ids[0]!, b: p.ids[1]!, c: p.ids[2]! };
  const r = await servico('Reserva', [['A', '07:00', '19:00'], ['B', '19:00', '07:00']]);
  reserva = { id: r.id, a: r.ids[0]!, b: r.ids[1]! };
  const k = await servico('Curto', [['A', '06:00', '12:00'], ['B', '12:00', '18:00'], ['C', '18:00', '00:00']]);
  curto = { id: k.id, a: k.ids[0]!, b: k.ids[1]!, c: k.ids[2]! };
  posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  // a escala dos três serviços, onde ficam as alocações das permutas montadas à mão
  escalaDoPronto = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Ordinário dos testes', titulo: 'ORDINÁRIO', militares_doc: 'todos', dias_doc: 'todos' });
  for (const [k, id] of [pronto.id, reserva.id, curto.id].entries()) await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, $3)', [escalaDoPronto, id, k + 1]);
  // quem autoriza: o gestor do 2º GB, com nome completo e função no cadastro; o nome da conta é outro de propósito
  const funcao = await inserir(api.banco, 'funcao_militar', { nome: 'Subcomandante' });
  await api.banco.query("update militar set nome_completo = 'Maria Gestora Exemplo', nome_guerra = 'GESTORA', funcao_militar_id = $2 where id = (select militar_id from usuario where id = $1)", [api.usuarios.gestorGb, funcao]);
  await api.banco.query("update usuario set nome = 'Nome da Conta' where id = $1", [api.usuarios.gestorGb]);
  // o escalante, que também copia (e autoriza uma das duas, num caso), sem função cadastrada
  await api.banco.query("update militar set nome_completo = 'Paulo Escalante Teste', nome_guerra = 'ESCALANTE' where id = (select militar_id from usuario where id = $1)", [api.usuarios.escalante]);
});
afterAll(async () => {
  await api.fechar();
});

describe('a rota do documento para o SEI', () => {
  it('uma permuta sozinha: uma permuta, as tabelas na ordem certa (a de quem deixa o serviço mais cedo primeiro) e o dia de hoje', async () => {
    const x = await militar('CORREIA', 'João Pedro Correia da Silva');
    const y = await militar('BRAGA', 'Pedro Braga Souza');
    // o primeiro lado é o do dia 7, de propósito: a ordem das tabelas segue o serviço mais cedo, e não a ordem em que a permuta foi registrada
    const p = await permuta('aguardando_aprovacao', { m: y, dia: 7, turno: pronto.b }, { m: x, dia: 5, turno: pronto.a });
    const doc = await documento(p.id);
    expect(doc.permutas).toEqual([{ id: p.id, numero: p.numero }]);
    expect(doc.texto).toContain('solicitam a permuta do serviço entre os dias 5 de dezembro de 2026 (PRONTO) pelo serviço do dia 7 de dezembro de 2026 (PRONTO).');
    const linhaX = `SD\t${x.matricula}\tJoão Pedro CORREIA da Silva\t07/DEZ/26`;
    const linhaY = `SD\t${y.matricula}\tPedro BRAGA Souza\t05/DEZ/26`;
    expect(doc.texto).toContain(linhaX);
    expect(doc.texto).toContain(linhaY);
    expect(doc.texto.indexOf(linhaX)).toBeLessThan(doc.texto.indexOf(linhaY));
    expect(doc.texto).toContain('Motivo: curso de capacitação no dia 7.');
    expect(doc.html.indexOf(x.matricula)).toBeLessThan(doc.html.indexOf(y.matricula));
    // o dia de hoje na linha de local e data (decisão 6)
    expect(doc.texto).toContain('- PE - 17/11/26');
  });

  it('a cidade vem do endereço da unidade em vigor; sem endereço, o espaço para escrever', async () => {
    const p = await permuta('aguardando_aprovacao', { m: await militar('LIMA'), dia: 9, turno: pronto.a }, { m: await militar('TAVARES'), dia: 10, turno: pronto.a });
    expect((await documento(p.id)).texto).toContain('\n____- PE - 17/11/26');
    // o endereço do 2º GB vale para a 1ª SB, que não tem o dela
    expect((await api.pedir('gestorGb', 'PUT', `/api/unidades/${api.ids.gb}/endereco`, { cidade: 'Caruaru', uf: 'PE' })).status).toBe(200);
    const doc = await documento(p.id);
    expect(doc.texto).toContain('\nCaruaru- PE - 17/11/26');
    expect(doc.html).toContain('>Caruaru- PE - 17/11/26<');
  });

  it('antes da autorização, o documento sai sem o nome e sem o cargo, mas com o local e a data', async () => {
    const p = await permuta('aguardando_aprovacao', { m: await militar('DUARTE'), dia: 11, turno: pronto.a }, { m: await militar('NOGUEIRA'), dia: 12, turno: pronto.a });
    const { texto, html } = await documento(p.id);
    expect(texto).not.toContain('Maria');
    expect(texto).not.toMatch(/ BM(\n|$)/);
    expect(texto).not.toContain('Comandante');
    expect(html).not.toContain('Comandante');
    expect(texto.endsWith('- PE - 17/11/26')).toBe(true);
    expect((await documento(p.id)).assinado).toBe(false);
  });

  it('depois de autorizada, sai quem autorizou (e não quem está copiando), com o cargo; o nome da conta não aparece', async () => {
    const p = await permuta('autorizada', { m: await militar('ARAÚJO'), dia: 13, turno: pronto.a }, { m: await militar('PINTO'), dia: 14, turno: pronto.a }, { decididaPor: api.usuarios.gestorGb, decididaEm: '2026-11-16T15:00:00Z' });
    const sigla = (await api.banco.query<{ sigla: string }>('select po.sigla from usuario u join militar m on m.id = u.militar_id join posto_grad po on po.id = m.posto_grad_id where u.id = $1', [api.usuarios.gestorGb])).rows[0]!.sigla;
    // quem copia é o escalante; quem assina é o gestor que autorizou
    for (const quem of ['escalante', 'gestorGb'] as const) {
      const doc = await documento(p.id, quem);
      // o cargo é sempre "Comandante da" e as siglas: a função cadastrada do gestor (Subcomandante) não entra (D6)
      expect(doc.assinado, quem).toBe(true);
      expect(doc.texto.endsWith(`\n\n\nMaria GESTORA Exemplo - ${sigla} BM\nComandante da 1ª SB / 2º GB`), quem).toBe(true);
      expect(doc.html.trimEnd().endsWith('>Comandante da 1ª SB / 2º GB</p>')).toBe(true);
      expect(doc.html).not.toContain('Subcomandante');
      expect(doc.texto).not.toContain('Nome da Conta');
      expect(doc.texto).not.toContain('Paulo');
    }
  });

  // 9.4.1 (decisão do usuário de 31/12): o artigo é sempre "da", débito aceito até o cargo do responsável vir do cadastro (QOD)
  it('o artigo é sempre "da": a permuta do próprio GB (entre seções) sai "Comandante da 2º GB / DInter/1" (a cadeia real: o GB e a diretoria de cima), a de uma seção "Comandante da 1ª SB / 2º GB"; nunca "do"', async () => {
    const decidida = { decididaPor: api.usuarios.gestorGb, decididaEm: '2026-11-16T15:00:00Z' };
    const doGb = await permuta('autorizada', { m: await militar('GB1'), dia: 13, turno: pronto.a }, { m: await militar('GB2'), dia: 14, turno: pronto.a }, { ...decidida, unidadeId: api.ids.gb });
    const gb = await documento(doGb.id);
    // débito aceito: a linha traz as siglas da unidade e da de cima, como na 9.4; o certo (o cargo do responsável de cada unidade) vem com o QOD
    expect(gb.texto.endsWith('\nComandante da 2º GB / DInter/1')).toBe(true);
    expect(gb.html.trimEnd().endsWith('>Comandante da 2º GB / DInter/1</p>')).toBe(true);
    expect(gb.html).not.toContain('Comandante do ');
    const daSecao = await permuta('autorizada', { m: await militar('SE1'), dia: 15, turno: pronto.a }, { m: await militar('SE2'), dia: 16, turno: pronto.a }, decidida);
    expect((await documento(daSecao.id)).texto.endsWith('\nComandante da 1ª SB / 2º GB')).toBe(true);
    // uma unidade de baixo com "º" na sigla segue "da"
    const pelotao = await inserir(api.banco, 'unidade', { mae_id: api.ids.gb, sigla: '3º Pel', nome: '3º Pelotão de teste', tipo: 'secao', desde: '2026-01-01' });
    const doPelotao = await permuta('autorizada', { m: await militar('PE1'), dia: 17, turno: pronto.a }, { m: await militar('PE2'), dia: 18, turno: pronto.a }, { ...decidida, unidadeId: pelotao });
    expect((await documento(doPelotao.id)).texto.endsWith('\nComandante da 3º Pel / 2º GB')).toBe(true);
  });

  it('`autorizada` diz se todas as permutas do documento estão autorizadas, e `assinado` se saiu o nome (quem autorizou com a conta apagada não assina)', async () => {
    const decidida = { decididaPor: api.usuarios.gestorGb, decididaEm: '2026-11-16T15:00:00Z' };
    const autorizada = await permuta('autorizada', { m: await militar('AU1'), dia: 19, turno: pronto.a }, { m: await militar('AU2'), dia: 20, turno: pronto.a }, decidida);
    expect(await documento(autorizada.id)).toMatchObject({ autorizada: true, assinado: true });
    const aguardando = await permuta('aguardando_aprovacao', { m: await militar('AG1'), dia: 21, turno: pronto.a }, { m: await militar('AG2'), dia: 22, turno: pronto.a });
    expect(await documento(aguardando.id)).toMatchObject({ autorizada: false, assinado: false });
    // a conta de quem autorizou foi apagada (a referência fica vazia, como nos avisos): a permuta segue autorizada, mas o documento sai sem quem assina
    const orfa = await permuta('autorizada', { m: await militar('OR1'), dia: 23, turno: pronto.a }, { m: await militar('OR2'), dia: 24, turno: pronto.a }, { decididaEm: '2026-11-16T15:00:00Z' });
    expect(await documento(orfa.id)).toMatchObject({ autorizada: true, assinado: false });
    // as 24 h com uma autorizada e uma aguardando: o documento não está todo autorizado
    const x = await militar('PAR1');
    const y = await militar('PAR2');
    const a = await permuta('autorizada', { m: x, dia: 25, turno: pronto.a }, { m: y, dia: 27, turno: pronto.a }, decidida);
    await permuta('aguardando_aprovacao', { m: x, dia: 25, turno: pronto.b }, { m: y, dia: 27, turno: pronto.b });
    expect(await documento(a.id)).toMatchObject({ autorizada: false, assinado: false });
  });

  it('nomes difíceis: o nome de guerra de duas palavras, com acento diferente, fora do nome completo e com o nome completo vazio', async () => {
    const um = await militar('SILVA NETO', 'maria das dores silva neto');
    const dois = await militar('TONHO', '');
    const tres = await militar('LUCIA', 'Ana Lúcia Ribeiro');
    const quatro = await militar('ARAGÃO', 'Pedro Alves');
    const p = await permuta('aguardando_aprovacao', { m: um, dia: 15, turno: pronto.a }, { m: dois, dia: 16, turno: pronto.a });
    const q = await permuta('aguardando_aprovacao', { m: tres, dia: 17, turno: pronto.a }, { m: quatro, dia: 18, turno: pronto.a });
    const nomes = (await documento(p.id)).texto;
    expect(nomes).toContain(`SD\t${um.matricula}\tMaria das Dores SILVA NETO\t`);
    expect(nomes).toContain(`SD\t${dois.matricula}\tTONHO\t`);
    const outros = (await documento(q.id)).texto;
    expect(outros).toContain(`SD\t${tres.matricula}\tAna LÚCIA Ribeiro\t`);
    expect(outros).toContain(`SD\t${quatro.matricula}\tPedro Alves\t`);
  });

  it('todo texto do cadastro é escapado no HTML (o motivo, por exemplo), e o texto puro fica como foi escrito', async () => {
    const p = await permuta('aguardando_aprovacao', { m: await militar('SOUSA'), dia: 19, turno: pronto.a }, { m: await militar('MOTA'), dia: 20, turno: pronto.a }, { motivo: '<b>consulta</b> & exame' });
    const doc = await documento(p.id);
    expect(doc.html).toContain('<strong>Motivo:</strong> &lt;b&gt;consulta&lt;/b&gt; &amp; exame');
    expect(doc.html).not.toContain('<b>consulta');
    expect(doc.texto).toContain('Motivo: <b>consulta</b> & exame');
  });

  it('só quem escala na unidade da permuta recebe; sem permissão, 403; inexistente, 404; recusada, desfeita e cancelada, 409; a resposta não fica em cópia', async () => {
    const x = await militar('PRADO');
    const y = await militar('CAMPOS');
    const p = await permuta('aguardando_aprovacao', { m: x, dia: 21, turno: pronto.a }, { m: y, dia: 22, turno: pronto.a });
    expect((await api.pedir('semPapel', 'GET', `/api/permutas/${p.id}/documento-sei`)).status).toBe(403);
    expect((await api.pedir('gestorGb', 'GET', '/api/permutas/00000000-0000-4000-8000-000000000000/documento-sei')).status).toBe(404);
    const ok = await api.pedir('escalante', 'GET', `/api/permutas/${p.id}/documento-sei`);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('cache-control')).toBe('no-store');
    for (const situacao of ['recusada', 'desfeita', 'cancelada', 'aguardando_aceite']) {
      const q = await permuta(situacao, { m: await militar('RAMOS'), dia: 23, turno: pronto.a }, { m: await militar('FARIAS'), dia: 24, turno: pronto.a });
      const r = await api.pedir('gestorGb', 'GET', `/api/permutas/${q.id}/documento-sei`);
      expect(r.status, situacao).toBe(409);
      expect(((await r.json()) as { erro: string }).erro, situacao).toBe('Só se exporta o documento de uma permuta aguardando aprovação ou autorizada.');
    }
  });
});

describe('as 24 h do Pronto num documento só (decisão 2)', () => {
  it('os dois turnos dos dois lados, duas permutas: um documento só, pedido por qualquer uma; as datas são a do primeiro turno de cada lado', async () => {
    const x = await militar('CORREIA', 'João Pedro Correia da Silva');
    const y = await militar('BRAGA', 'Pedro Braga Souza');
    const { a, b } = await vinteEQuatro(x, y, 'aguardando_aprovacao', 'aguardando_aprovacao', { motivo: 'motivo da primeira' }, { motivo: 'motivo da segunda' });
    const pelaA = await documento(a.id);
    const pelaB = await documento(b.id);
    expect(pelaA.permutas).toEqual([{ id: a.id, numero: a.numero }, { id: b.id, numero: b.numero }]);
    // pedido pela segunda, o documento é o mesmo, e a ordem é a dos turnos
    expect(pelaB).toEqual(pelaA);
    expect(pelaA.texto).toContain('entre os dias 5 de dezembro de 2026 (PRONTO) pelo serviço do dia 7 de dezembro de 2026 (PRONTO)');
    expect(pelaA.texto).toContain(`SD\t${x.matricula}\tJoão Pedro CORREIA da Silva\t07/DEZ/26`);
    expect(pelaA.texto).toContain(`SD\t${y.matricula}\tPedro BRAGA Souza\t05/DEZ/26`);
    // o motivo é o da permuta mais cedo (a do turno A)
    expect(pelaA.texto).toContain('Motivo: motivo da primeira');
    expect(pelaA.texto).not.toContain('segunda');
  });

  it('os lados podem vir em ordem trocada na segunda permuta, e uma autorizada e uma aguardando também juntam (sem assinatura, porque falta uma autorização)', async () => {
    const x = await militar('PAIVA');
    const y = await militar('GUEDES');
    const a = await permuta('autorizada', { m: x, dia: 5, turno: pronto.a }, { m: y, dia: 7, turno: pronto.a }, { decididaPor: api.usuarios.gestorGb, decididaEm: '2026-11-16T15:00:00Z' });
    const b = await permuta('aguardando_aprovacao', { m: y, dia: 7, turno: pronto.b }, { m: x, dia: 5, turno: pronto.b });
    const doc = await documento(b.id);
    expect(doc.permutas.map((p) => p.id)).toEqual([a.id, b.id]);
    expect(doc.texto).not.toContain('Maria GESTORA');
    expect(doc.texto).not.toContain('Comandante');
    expect(doc.assinado).toBe(false);
  });

  it('as duas autorizadas: assina quem completou a autorização (a decisão mais recente), com o cargo dele', async () => {
    const x = await militar('MEDEIROS');
    const y = await militar('CAVALCANTE');
    // a primeira foi autorizada antes, pelo gestor; a segunda, depois, pelo escalante
    const { a } = await vinteEQuatro(x, y, 'autorizada', 'autorizada', { decididaPor: api.usuarios.gestorGb, decididaEm: '2026-11-16T15:00:00Z' }, { decididaPor: api.usuarios.escalante, decididaEm: '2026-11-16T18:00:00Z' });
    const sigla = (await api.banco.query<{ sigla: string }>('select po.sigla from usuario u join militar m on m.id = u.militar_id join posto_grad po on po.id = m.posto_grad_id where u.id = $1', [api.usuarios.escalante])).rows[0]!.sigla;
    const doc = await documento(a.id);
    expect(doc.assinado).toBe(true);
    expect(doc.texto.endsWith(`\nPaulo ESCALANTE Teste - ${sigla} BM\nComandante da 1ª SB / 2º GB`)).toBe(true);
  });

  it('o número SEI vale para as duas: salvar numa grava nas duas, e a resposta traz o número de qualquer uma', async () => {
    const x = await militar('BEZERRA');
    const y = await militar('CARNEIRO');
    const { a, b } = await vinteEQuatro(x, y);
    const sozinha = await permuta('aguardando_aprovacao', { m: await militar('S1'), dia: 8, turno: pronto.a }, { m: await militar('S2'), dia: 9, turno: pronto.a });
    const lerSei = async (id: string) => (await api.banco.query<{ numero_sei: string | null }>('select numero_sei from permuta where id = $1', [id])).rows[0]!.numero_sei;
    expect((await api.pedir('escalante', 'PATCH', `/api/permutas/${b.id}`, { numeroSei: ' 12345.000123/2026-01 ' })).status).toBe(200);
    expect(await lerSei(a.id)).toBe('12345.000123/2026-01');
    expect(await lerSei(b.id)).toBe('12345.000123/2026-01');
    expect((await documento(a.id)).numeroSei).toBe('12345.000123/2026-01');
    expect((await documento(b.id)).numeroSei).toBe('12345.000123/2026-01');
    // a permuta que não forma as 24 h com ninguém não é tocada
    expect(await lerSei(sozinha.id)).toBeNull();
    // tirar o número tira das duas
    const tirou = await api.pedir('escalante', 'PATCH', `/api/permutas/${a.id}`, { numeroSei: '   ' });
    expect(((await tirou.json()) as Permuta).numeroSei).toBeNull();
    expect(await lerSei(b.id)).toBeNull();
  });

  it('o número SEI de uma permuta recusada não vai para a que ela tinha como par', async () => {
    const x = await militar('ROCHA');
    const y = await militar('ALENCAR');
    const { a, b } = await vinteEQuatro(x, y, 'aguardando_aprovacao', 'recusada');
    expect((await api.pedir('gestorGb', 'PATCH', `/api/permutas/${a.id}`, { numeroSei: '999.1' })).status).toBe(200);
    const lerSei = async (id: string) => (await api.banco.query<{ numero_sei: string | null }>('select numero_sei from permuta where id = $1', [id])).rows[0]!.numero_sei;
    expect(await lerSei(a.id)).toBe('999.1');
    expect(await lerSei(b.id)).toBeNull();
  });
});

describe('o que não forma as 24 h fica sozinho (Review Focus 1 e 2)', () => {
  const base = async () => {
    const x = await militar('K1');
    const y = await militar('K2');
    const a = await permuta('aguardando_aprovacao', { m: x, dia: 5, turno: pronto.a }, { m: y, dia: 7, turno: pronto.a });
    return { x, y, a };
  };
  const sozinha = async (id: string) => expect((await documento(id)).permutas.map((p) => p.id)).toEqual([id]);

  it('serviço diferente', async () => {
    const { x, y, a } = await base();
    await permuta('aguardando_aprovacao', { m: x, dia: 5, turno: reserva.b, servico: reserva.id }, { m: y, dia: 7, turno: reserva.b, servico: reserva.id });
    await sozinha(a.id);
  });

  it('um terceiro militar', async () => {
    const { x, a } = await base();
    await permuta('aguardando_aprovacao', { m: x, dia: 5, turno: pronto.b }, { m: await militar('K3'), dia: 7, turno: pronto.b });
    await sozinha(a.id);
  });

  it('um buraco entre os turnos', async () => {
    const { x, y, a } = await base();
    // o turno C do Pronto começa às 21h, e o A termina às 19h
    await permuta('aguardando_aprovacao', { m: x, dia: 5, turno: pronto.c }, { m: y, dia: 7, turno: pronto.c });
    await sozinha(a.id);
  });

  it('um lado só colado: o outro lado cai em outro dia', async () => {
    const { x, y, a } = await base();
    await permuta('aguardando_aprovacao', { m: x, dia: 5, turno: pronto.b }, { m: y, dia: 8, turno: pronto.b });
    await sozinha(a.id);
  });

  it('a outra recusada, desfeita, cancelada ou ainda esperando o aceite do colega', async () => {
    for (const situacao of ['recusada', 'desfeita', 'cancelada', 'aguardando_aceite']) {
      const { x, y, a } = await base();
      await permuta(situacao, { m: x, dia: 5, turno: pronto.b }, { m: y, dia: 7, turno: pronto.b });
      await sozinha(a.id);
    }
  });

  // revisão final (Opus): remover um serviço na Grade só desliga a permuta da alocação (`alocacao_id` fica nulo); ela segue "aguardando" e disputava o par com a que a substituiu
  it('uma permuta cujos serviços saíram da Grade não entra no par (nem desloca os pares das que a substituíram), mesmo com o id antes', async () => {
    const x = await militar('M1');
    const y = await militar('M2');
    const MORTA = '00000000-0000-4000-8000-0000000000b2';
    const [primeira, segunda] = ['00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c3'];
    const morta = await permuta('aguardando_aprovacao', { m: x, dia: 5, turno: pronto.a }, { m: y, dia: 7, turno: pronto.a }, { id: MORTA });
    // a escala é refeita (os dois serviços saem da Grade e são lançados de novo): a permuta de antes perde o vínculo com as duas alocações e segue aguardando, sem poder mais ser autorizada
    await api.banco.query('delete from alocacao where id in (select alocacao_id from permuta_item where permuta_id = $1)', [MORTA]);
    const nova = await permuta('aguardando_aprovacao', { m: x, dia: 5, turno: pronto.a }, { m: y, dia: 7, turno: pronto.a }, { id: primeira });
    const turnoB = await permuta('aguardando_aprovacao', { m: x, dia: 5, turno: pronto.b }, { m: y, dia: 7, turno: pronto.b }, { id: segunda });
    expect((await api.banco.query('select 1 from permuta_item where permuta_id = $1 and alocacao_id is null', [MORTA])).rows).toHaveLength(2);
    expect((await documento(nova.id)).permutas.map((p) => p.id)).toEqual([nova.id, turnoB.id]);
    expect((await documento(turnoB.id)).permutas.map((p) => p.id)).toEqual([nova.id, turnoB.id]);
    // a permuta morta fica sozinha, e o número SEI dela não vai para nenhuma outra
    expect((await documento(morta.id)).permutas.map((p) => p.id)).toEqual([morta.id]);
    expect((await api.pedir('escalante', 'PATCH', `/api/permutas/${turnoB.id}`, { numeroSei: '777.1' })).status).toBe(200);
    expect((await api.banco.query<{ numero_sei: string | null }>('select numero_sei from permuta where id = $1', [MORTA])).rows[0]!.numero_sei).toBeNull();
    expect((await api.banco.query<{ numero_sei: string | null }>('select numero_sei from permuta where id = $1', [nova.id])).rows[0]!.numero_sei).toBe('777.1');
  });

  it('com três permutas coladas (turnos de 6 h), junta as duas primeiras pela ordem dos turnos, e a terceira fica sozinha', async () => {
    const x = await militar('T1');
    const y = await militar('T2');
    const turno = (letra: 'a' | 'b' | 'c') => curto[letra];
    const [p1, p2, p3] = [
      await permuta('aguardando_aprovacao', { m: x, dia: 5, turno: turno('a'), servico: curto.id }, { m: y, dia: 7, turno: turno('a'), servico: curto.id }),
      await permuta('aguardando_aprovacao', { m: x, dia: 5, turno: turno('b'), servico: curto.id }, { m: y, dia: 7, turno: turno('b'), servico: curto.id }),
      await permuta('aguardando_aprovacao', { m: x, dia: 5, turno: turno('c'), servico: curto.id }, { m: y, dia: 7, turno: turno('c'), servico: curto.id }),
    ];
    expect((await documento(p2.id)).permutas.map((p) => p.id)).toEqual([p1.id, p2.id]);
    expect((await documento(p1.id)).permutas.map((p) => p.id)).toEqual([p1.id, p2.id]);
    await sozinha(p3.id);
  });
});

describe('parceiraDas24h (a regra, sem banco)', () => {
  const linha = (permutaId: string, militarId: string, data: string, inicio: string, fim: string, servicoId = 's') => ({ permutaId, militarId, servicoId, data, inicio, fim });
  const dupla = (id: string, a: [string, string, string, string, string?], b: [string, string, string, string, string?]) => [linha(id, a[0], a[1], a[2], a[3], a[4]), linha(id, b[0], b[1], b[2], b[3], b[4])];

  it('o turno que termina à meia-noite cola com o que começa à meia-noite do dia seguinte', () => {
    const linhas = [
      ...dupla('p', ['x', '2026-12-05', '16:00', '00:00'], ['y', '2026-12-07', '16:00', '00:00']),
      ...dupla('q', ['x', '2026-12-06', '00:00', '08:00'], ['y', '2026-12-08', '00:00', '08:00']),
    ];
    expect(parceiraDas24h('p', linhas)).toBe('q');
    expect(parceiraDas24h('q', linhas)).toBe('p');
  });

  it('a permuta sem par, e a pedida que não está na lista (outra situação), não têm parceira', () => {
    const linhas = dupla('p', ['x', '2026-12-05', '07:00', '19:00'], ['y', '2026-12-07', '07:00', '19:00']);
    expect(parceiraDas24h('p', linhas)).toBeNull();
    expect(parceiraDas24h('fora', linhas)).toBeNull();
  });

  it('o mesmo turno repetido nos dois lados não cola', () => {
    const linhas = [...dupla('p', ['x', '2026-12-05', '07:00', '19:00'], ['y', '2026-12-07', '07:00', '19:00']), ...dupla('q', ['x', '2026-12-05', '07:00', '19:00'], ['y', '2026-12-07', '07:00', '19:00'])];
    expect(parceiraDas24h('p', linhas)).toBeNull();
  });
});

// 9.4 (P4): ao registrar uma permuta que forma as 24 h com outra já registrada, o número SEI passa de uma para a outra quando só uma tem. Aqui as permutas entram pela rota, com a conferência das regras.
describe('o número SEI passa para a outra das 24 h ao registrar (P4)', () => {
  let turnos: { a: string; b: string };
  let alocar: (m: Militar, data: string, turno: string) => Promise<string>;
  const lerSei = async (id: string) => (await api.banco.query<{ numero_sei: string | null }>('select numero_sei from permuta where id = $1', [id])).rows[0]!.numero_sei;
  /** Um par de militares com o turno A e o B nos dois dias (o primeiro no 22, o segundo no 23): as duas permutas que formam as 24 h. */
  const par = async (nome: string) => {
    const [x, y] = [await militar(`${nome}1`), await militar(`${nome}2`)];
    for (const m of [x, y]) await inserir(api.banco, 'rastreio', { militar_id: m.id, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
    return { x, y, alocacoes: { xa: await alocar(x, '2026-12-22', turnos.a), xb: await alocar(x, '2026-12-22', turnos.b), ya: await alocar(y, '2026-12-23', turnos.a), yb: await alocar(y, '2026-12-23', turnos.b) } };
  };
  const registrar = async (alocacaoA: string, alocacaoB: string, numeroSei?: string) => {
    const r = await api.pedir('escalante', 'POST', '/api/permutas', { alocacaoA, alocacaoB, motivo: 'curso de capacitação', ...(numeroSei ? { numeroSei } : {}) });
    expect(r.status, await r.clone().text()).toBe(201);
    return (await r.json()) as Permuta;
  };

  beforeAll(async () => {
    const servicoId = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Registro 24h', tipo: 'ordinario', cor: '#2F8F5B' });
    turnos = { a: await inserir(api.banco, 'turno', { servico_id: servicoId, letra: 'A', inicio: '07:00', fim: '19:00' }), b: await inserir(api.banco, 'turno', { servico_id: servicoId, letra: 'B', inicio: '19:00', fim: '07:00' }) };
    const funcao = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente 24h' });
    const guarnicao = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, { nome: 'ABT24', vigencia: '2026-11', versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: funcao, minimo: 1, maximo: 8, cnhExigida: null }] } })).json()) as { id: string }).id;
    const escala = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Ordinário 24h' })).json()) as { id: string }).id;
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servicoId] })).status).toBe(200);
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/2026-12`, { itens: [{ guarnicaoId: guarnicao, inicio: '07:00', fim: '19:00' }, { guarnicaoId: guarnicao, inicio: '19:00', fim: '07:00' }] })).status).toBe(200);
    alocar = (m, data, turno) => inserir(api.banco, 'alocacao', { militar_id: m.id, escala_id: escala, servico_id: servicoId, turno_id: turno, data, guarnicao_id: guarnicao, funcao_id: funcao, origem: 'manual' });
    // a escala sai do rascunho: o pedido do militar só vale com a escala aberta
    await inserir(api.banco, 'escala_estado', { escala_id: escala, mes: '2026-12-01', estado: 'publicada' });
  });

  it('a segunda permuta, sem número, herda o da primeira; a janela do documento mostra o mesmo número nas duas', async () => {
    const { alocacoes: a } = await par('H');
    const primeira = await registrar(a.xa, a.ya, '12345.000111/2026-01');
    const segunda = await registrar(a.xb, a.yb);
    expect(segunda.numeroSei).toBe('12345.000111/2026-01');
    expect(await lerSei(primeira.id)).toBe('12345.000111/2026-01');
    expect(await lerSei(segunda.id)).toBe('12345.000111/2026-01');
    expect((await documento(segunda.id)).numeroSei).toBe('12345.000111/2026-01');
  });

  it('a segunda registrada com número dá o dele à primeira, que estava sem', async () => {
    const { alocacoes: a } = await par('I');
    const primeira = await registrar(a.xa, a.ya);
    expect(await lerSei(primeira.id)).toBeNull();
    const segunda = await registrar(a.xb, a.yb, '12345.000222/2026-02');
    expect(segunda.numeroSei).toBe('12345.000222/2026-02');
    expect(await lerSei(primeira.id)).toBe('12345.000222/2026-02');
  });

  it('os mesmos dois militares em turnos que não são seguidos não formam as 24 h: o número não passa (9.4.1)', async () => {
    const { x, y, alocacoes: a } = await par('Q');
    const primeira = await registrar(a.xa, a.ya, '666.6');
    const longe = await registrar(await alocar(x, '2026-12-27', turnos.a), await alocar(y, '2026-12-28', turnos.a));
    expect(await lerSei(primeira.id)).toBe('666.6');
    expect(await lerSei(longe.id)).toBeNull();
    expect((await documento(longe.id)).permutas.map((p) => p.id)).toEqual([longe.id]);
  });

  it('as duas sem número seguem sem número, e as duas com o mesmo número seguem com ele', async () => {
    const sem = (await par('O')).alocacoes;
    const primeiraSem = await registrar(sem.xa, sem.ya);
    const segundaSem = await registrar(sem.xb, sem.yb);
    expect(await lerSei(primeiraSem.id)).toBeNull();
    expect(await lerSei(segundaSem.id)).toBeNull();
    const igual = (await par('P')).alocacoes;
    const primeiraIgual = await registrar(igual.xa, igual.ya, '555.5');
    const segundaIgual = await registrar(igual.xb, igual.yb, '555.5');
    expect(await lerSei(primeiraIgual.id)).toBe('555.5');
    expect(await lerSei(segundaIgual.id)).toBe('555.5');
  });

  it('as duas com números diferentes ficam como estão', async () => {
    const { alocacoes: a } = await par('J');
    const primeira = await registrar(a.xa, a.ya, '111.1');
    const segunda = await registrar(a.xb, a.yb, '222.2');
    expect(await lerSei(primeira.id)).toBe('111.1');
    expect(await lerSei(segunda.id)).toBe('222.2');
  });

  // revisão final (Opus): o pedido do militar nasce esperando o aceite, situação que fica fora das 24 h; ao aceitar, a permuta entra no par e o número passa
  it('o pedido do militar, depois do aceite do colega, herda o número da outra das 24 h (e antes do aceite ainda não tem)', async () => {
    const { alocacoes: a } = await par('M');
    const primeira = await registrar(a.xa, a.ya, '12345.000333/2026-03');
    const pedido = await api.banco.transacao((tx) => registrarPermuta(tx, { alocacaoA: a.xb, alocacaoB: a.yb, motivo: 'curso de capacitação' }, api.usuarios.escalante, 'militar'));
    expect(pedido.situacao).toBe('aguardando_aceite');
    expect(await lerSei(pedido.id)).toBeNull();
    const aceita = await api.banco.transacao((tx) => aceitar(tx, pedido.id));
    expect(aceita.situacao).toBe('aguardando_aprovacao');
    expect(aceita.numeroSei).toBe('12345.000333/2026-03');
    expect(await lerSei(primeira.id)).toBe('12345.000333/2026-03');
  });

  it('registrada pelo gestor já autorizando (comoGestor), a segunda herda o número da primeira', async () => {
    const { alocacoes: a } = await par('N');
    const primeira = await registrar(a.xa, a.ya, '12345.000444/2026-04');
    const r = await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: a.xb, alocacaoB: a.yb, motivo: 'curso de capacitação', comoGestor: 'autorizar' });
    expect(r.status, await r.clone().text()).toBe(201);
    const segunda = (await r.json()) as Permuta;
    expect(segunda.situacao).toBe('autorizada');
    expect(segunda.numeroSei).toBe('12345.000444/2026-04');
    expect(await lerSei(primeira.id)).toBe('12345.000444/2026-04');
  });

  it('uma permuta sem par não muda o número de nenhuma outra, e nenhuma recebe número que não era dela', async () => {
    const um = await par('K');
    const dois = await par('L');
    const comNumero = await registrar(um.alocacoes.xa, um.alocacoes.ya, '333.3');
    // a permuta do outro par (outros militares) é só um turno: não forma as 24 h com a do primeiro par
    const sozinha = await registrar(dois.alocacoes.xb, dois.alocacoes.yb);
    expect(await lerSei(comNumero.id)).toBe('333.3');
    expect(await lerSei(sozinha.id)).toBeNull();
  });
});

// 6.109 (itens 121, 73 e 74), que o teste do .docx guardava: o número SEI e a linha do cargo
describe('o número SEI da permuta e as unidades da linha do cargo', () => {
  const mudar = (id: string, numeroSei: string | null, quem: Quem = 'gestorGb') => api.pedir(quem, 'PATCH', `/api/permutas/${id}`, { numeroSei });

  it('registrar grava o número; depois muda; vazio vira nenhum; quem não escala não muda; número grande e permuta que não existe são recusados', async () => {
    const a = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Registro', tipo: 'ordinario', cor: '#2F8F5B' });
    const turno = await inserir(api.banco, 'turno', { servico_id: a, letra: 'A', inicio: '07:00', fim: '19:00' });
    const funcao = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
    const guarnicao = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, { nome: 'ABT', vigencia: '2026-11', versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: funcao, minimo: 1, maximo: 3, cnhExigida: null }] } })).json()) as { id: string }).id;
    const escala = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [a] })).status).toBe(200);
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/2026-12`, { itens: [{ guarnicaoId: guarnicao, inicio: '07:00', fim: '19:00' }] })).status).toBe(200);
    const alocar = async (m: Militar, data: string) => inserir(api.banco, 'alocacao', { militar_id: m.id, escala_id: escala, servico_id: a, turno_id: turno, data, guarnicao_id: guarnicao, funcao_id: funcao, origem: 'manual' });
    const [x, y] = [await militar('REG1'), await militar('REG2')];
    for (const m of [x, y]) await inserir(api.banco, 'rastreio', { militar_id: m.id, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
    const r = await api.pedir('escalante', 'POST', '/api/permutas', { alocacaoA: await alocar(x, '2026-12-22'), alocacaoB: await alocar(y, '2026-12-23'), motivo: 'curso de capacitação', numeroSei: ' 12345.000123/2026-01 ' });
    expect(r.status, await r.clone().text()).toBe(201);
    const p = (await r.json()) as Permuta;
    expect(p.numeroSei).toBe('12345.000123/2026-01');
    expect((await mudar(p.id, '99999.000001/2026-02', 'semPapel')).status).toBe(403);
    expect(((await (await mudar(p.id, '99999.000001/2026-02', 'escalante')).json()) as Permuta).numeroSei).toBe('99999.000001/2026-02');
    expect(((await (await mudar(p.id, '   ')).json()) as Permuta).numeroSei).toBeNull();
    expect((await mudar(p.id, 'x'.repeat(61))).status).toBe(400);
    expect((await mudar('00000000-0000-4000-8000-000000000000', 'x')).status).toBe(404);
  });

  it('a linha do cargo leva as duas últimas unidades que aparecem na lotação, a própria da permuta sempre', () => {
    const u = (nome: string, aparece = true) => ({ nome, aparece });
    expect(unidadesDoCabecalho([u('DGO'), u('DInter/1'), u('2º GB'), u('DivOp', false), u('1ª SB')])).toEqual(['2º GB', '1ª SB']);
    // a própria unidade da permuta entra, mesmo que o tipo dela não apareça na lotação
    expect(unidadesDoCabecalho([u('2º GB'), u('DivOp', false)])).toEqual(['2º GB', 'DivOp']);
    expect(unidadesDoCabecalho([u('2º GB')])).toEqual(['2º GB']);
  });
});
