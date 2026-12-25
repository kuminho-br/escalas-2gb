import type { Servico } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

let api: ApiDeTeste;
let outraSecao: string;
let terceiraSecao: string;
const secao = () => `/api/unidades/${api.ids.secao}`;
const dados = (nome: string, extra: Record<string, unknown> = {}) => ({ nome, tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', ...extra });

async function criar(nome: string, extra: Record<string, unknown> = {}): Promise<Servico> {
  const r = await api.pedir('escalante', 'POST', `${secao()}/servicos`, dados(nome, extra));
  expect(r.status).toBe(201);
  return r.json();
}
async function turno(servicoId: string, letra: string, inicio: string, fim: string): Promise<Response> {
  return api.pedir('escalante', 'POST', `/api/servicos/${servicoId}/turnos`, { letra, inicio, fim });
}

beforeAll(async () => {
  api = await montarApi();
  terceiraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '3ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id; // o nome é único na linha (6.306): o Saldo deste teste fica fora da linha da 1ª SB
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id; // a 2ª SB da carga base (a sigla não se repete entre irmãs)
});
afterAll(async () => {
  await api.fechar();
});

describe('serviços', () => {
  it('cria serviço com turnos e devolve duração e turnos padrão', async () => {
    const s = await criar('Operação Noite', { tipo: 'diaria', operacao: 'Guardiões do Bioma', cor: '#C08A1E' });
    expect(s).toMatchObject({ nome: 'Operação Noite', tipo: 'diaria', operacao: 'Guardiões do Bioma', ativo: true, turnos: [] });
    expect((await turno(s.id, 'C', '16:00', '00:00')).status).toBe(201);
    const r = await turno(s.id, 'A', '00:00', '08:00');
    expect(r.status).toBe(201);
    const com: Servico = await r.json();
    expect(com.turnos.map((t) => t.letra)).toEqual(['A', 'C']);
    expect(com.turnos[1]).toMatchObject({ inicio: '16:00', fim: '00:00', duracaoMinutos: 480, turnosPadrao: [{ dia: 0, turno: 'A' }, { dia: 0, turno: 'B' }] });
    expect(com.turnos[0]).toMatchObject({ duracaoMinutos: 480, turnosPadrao: [{ dia: -1, turno: 'B' }] });
    const lista: Servico[] = await (await api.pedir('escalante', 'GET', `${secao()}/servicos`)).json();
    expect(lista.find((x) => x.id === s.id)?.turnos).toHaveLength(2);
  });

  it('operação em serviço que não é diária é 400 no campo operacao', async () => {
    const r = await api.pedir('escalante', 'POST', `${secao()}/servicos`, dados('Pronto Errado', { operacao: 'X' }));
    expect(r.status).toBe(400);
    expect((await r.json()).campos).toEqual({ operacao: 'Operação só existe em serviço de diária.' });
  });

  it('nome repetido com outra caixa ou acento é 409', async () => {
    await criar('PE SEGURO', { tipo: 'diaria' });
    const r = await api.pedir('escalante', 'POST', `${secao()}/servicos`, dados('Pé Seguro', { tipo: 'diaria' }));
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Já existe o serviço "PE SEGURO".');
    const outro = await criar('Outro Nome');
    const p = await api.pedir('escalante', 'PATCH', `/api/servicos/${outro.id}`, dados('pe seguro'));
    expect(p.status).toBe(409);
  });

  it('editar o serviço muda os dados e aceita mudar só a caixa do próprio nome', async () => {
    const s = await criar('Saldo Teste');
    const r = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('SALDO TESTE', { rotuloImpressao: 'SALDO', cor: '#2B7BB9' }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ nome: 'SALDO TESTE', rotuloImpressao: 'SALDO', cor: '#2B7BB9' });
  });

  it('letra repetida no serviço é 409 legível', async () => {
    const s = await criar('Letras');
    expect((await turno(s.id, 'A', '08:00', '20:00')).status).toBe(201);
    const r = await turno(s.id, 'A', '09:00', '21:00');
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Este serviço já tem o turno A.');
  });

  it('editar e remover turno sem alocação', async () => {
    const s = await criar('Editável');
    const t = ((await (await turno(s.id, 'A', '08:00', '16:00')).json()) as Servico).turnos[0]!;
    const e = await api.pedir('escalante', 'PATCH', `/api/turnos/${t.id}`, { letra: 'A', inicio: '07:00', fim: '19:00' });
    expect(e.status).toBe(200);
    expect(((await e.json()) as Servico).turnos[0]).toMatchObject({ inicio: '07:00', fim: '19:00', duracaoMinutos: 720 });
    const d = await api.pedir('escalante', 'DELETE', `/api/turnos/${t.id}`);
    expect(d.status).toBe(200);
    expect(((await d.json()) as Servico).turnos).toEqual([]);
  });

  it('apagar turno com alocação é 409 legível', async () => {
    const s = await criar('Com Gente');
    const t = ((await (await turno(s.id, 'A', '08:00', '20:00')).json()) as Servico).turnos[0]!;
    const escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Esc Gente', titulo: 'ESCALA', militares_doc: 'todos', dias_doc: 'todos' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, s.id]);
    const posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-S', nome: 'Soldado S', ordem: 950 });
    const militar = await inserir(api.banco, 'militar', { matricula: '100999-1', posto_grad_id: posto, nome_guerra: 'TESTE' });
    await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: escala, servico_id: s.id, turno_id: t.id, data: '2026-12-01', origem: 'manual' });
    const r = await api.pedir('escalante', 'DELETE', `/api/turnos/${t.id}`);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('O turno A de Com Gente já tem militares escalados. Ele pode mudar de horário, mas não pode ser removido.');
  });

  it('desativar e reativar o serviço', async () => {
    const s = await criar('Temporário');
    const d = await api.pedir('escalante', 'POST', `/api/servicos/${s.id}/situacao`, { ativo: false });
    expect(d.status).toBe(200);
    expect((await d.json()).ativo).toBe(false);
    const lista: Servico[] = await (await api.pedir('escalante', 'GET', `${secao()}/servicos`)).json();
    expect(lista.find((x) => x.id === s.id)?.ativo).toBe(false);
    const r = await api.pedir('escalante', 'POST', `/api/servicos/${s.id}/situacao`, { ativo: true });
    expect((await r.json()).ativo).toBe(true);
  });

  it('sem papel na unidade: 403 em criar, editar, situação e turnos', async () => {
    const s = await criar('Protegido');
    const t = ((await (await turno(s.id, 'A', '08:00', '20:00')).json()) as Servico).turnos[0]!;
    expect((await api.pedir('escalante', 'POST', `/api/unidades/${outraSecao}/servicos`, dados('Alheio'))).status).toBe(403);
    expect((await api.pedir('semPapel', 'GET', `${secao()}/servicos`)).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', `${secao()}/servicos`, dados('Sem'))).status).toBe(403);
    expect((await api.pedir('semPapel', 'PATCH', `/api/servicos/${s.id}`, dados('Protegido'))).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', `/api/servicos/${s.id}/situacao`, { ativo: false })).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', `/api/servicos/${s.id}/turnos`, { letra: 'B', inicio: '20:00', fim: '08:00' })).status).toBe(403);
    expect((await api.pedir('semPapel', 'PATCH', `/api/turnos/${t.id}`, { letra: 'A', inicio: '08:00', fim: '20:00' })).status).toBe(403);
    expect((await api.pedir('semPapel', 'DELETE', `/api/turnos/${t.id}`)).status).toBe(403);
  });

  it('serviço inexistente é 404 antes de 403', async () => {
    const nada = '00000000-0000-0000-0000-000000000000';
    expect((await api.pedir('semPapel', 'GET', `/api/servicos/${nada}`)).status).toBe(404);
    expect((await api.pedir('semPapel', 'PATCH', `/api/turnos/${nada}`, { letra: 'A', inicio: '08:00', fim: '20:00' })).status).toBe(404);
  });

  it('quem tem papel deixa o próprio usuario_id na auditoria', async () => {
    const s = await criar('Auditado');
    const { rows } = await api.banco.query<{ usuario_id: string }>("select usuario_id from auditoria where tabela = 'servico' and registro_id = $1", [s.id]);
    expect(rows[0]?.usuario_id).toBe(api.usuarios.escalante);
  });

  it('a letra U não existe mais', async () => {
    const s = await criar('Sem Unico');
    const r = await turno(s.id, 'U', '08:00', '16:00');
    expect(r.status).toBe(400);
    expect((await r.json()).campos).toHaveProperty('letra');
  });
});

describe('trocar o tipo de um serviço que tem cotas', () => {
  const cota = (servicoId: string) => inserir(api.banco, 'cota', { mes: '2026-12-01', unidade_id: api.ids.secao, servico_id: servicoId, quantidade: 3, prioridade: 1 });

  it('para ordinário é 409 com o que fazer, e o serviço continua como estava', async () => {
    const s = await criar('Com cota', { tipo: 'diaria', operacao: 'Bioma' });
    await cota(s.id);
    const r = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('Com cota', { tipo: 'ordinario' }));
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('O serviço "Com cota" tem 1 cota de operações. Apague a cota na tela de Cotas antes de mudar o tipo para Ordinário.');
    const depois: Servico = await (await api.pedir('escalante', 'GET', `/api/servicos/${s.id}`)).json();
    expect(depois).toMatchObject({ tipo: 'diaria', operacao: 'Bioma' });
  });

  it('para PJES (que também tem cota) passa, e sem cota a troca para ordinário passa', async () => {
    const a = await criar('Troca PJES', { tipo: 'diaria' });
    await cota(a.id);
    expect((await api.pedir('escalante', 'PATCH', `/api/servicos/${a.id}`, dados('Troca PJES', { tipo: 'pjes' }))).status).toBe(200);
    const b = await criar('Sem cota', { tipo: 'diaria' });
    expect((await api.pedir('escalante', 'PATCH', `/api/servicos/${b.id}`, dados('Sem cota', { tipo: 'ordinario' }))).status).toBe(200);
  });
});

describe('turno com militares escalados', () => {
  it('mudar o horário ou a letra de um turno com alocação é 409; sem alocação passa', async () => {
    const s = await criar('Com alocação');
    const comTurno: Servico = await (await turno(s.id, 'A', '08:00', '20:00')).json();
    const turnoId = comTurno.turnos[0]!.id;
    const escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Escala X', titulo: 'ESCALA', militares_doc: 'todos', dias_doc: 'todos' });
    await inserir(api.banco, 'escala_servico', { escala_id: escala, servico_id: s.id, ordem: 1 }, 'escala_id');
    const posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-T', nome: 'Soldado T', ordem: 940 });
    const m = await inserir(api.banco, 'militar', { matricula: '100994-1', posto_grad_id: posto, nome_guerra: 'ESCALADO' });
    const edicao = (extra: Record<string, string>) => api.pedir('escalante', 'PATCH', `/api/turnos/${turnoId}`, { letra: 'A', inicio: '08:00', fim: '20:00', ...extra });
    expect((await edicao({ fim: '19:00' })).status).toBe(200);
    await inserir(api.banco, 'alocacao', { militar_id: m, escala_id: escala, servico_id: s.id, turno_id: turnoId, data: '2026-12-05', origem: 'manual' });
    const r = await edicao({ fim: '20:00' });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('O turno A de Com alocação tem 1 militar escalado. Remova-o antes de mudar o horário ou a letra.');
    const trocaDeLetra = await edicao({ letra: 'B' });
    expect(trocaDeLetra.status).toBe(409);
    expect((await trocaDeLetra.json()).erro).toBe('Este turno tem militares escalados. Crie outro turno.');
    // gravar o mesmo horário e a mesma letra não muda nada e passa
    expect((await edicao({ fim: '19:00' })).status).toBe(200);
  });
});

describe('serviços fixos', () => {
  let pronto: Servico;
  beforeAll(async () => {
    pronto = await criar('Pronto');
  });

  it('a leitura diz quem é fixo', async () => {
    const bioma = await criar('Bioma Fixo Teste', { tipo: 'diaria' });
    const lista: Servico[] = await (await api.pedir('escalante', 'GET', `${secao()}/servicos`)).json();
    expect(lista.find((x) => x.id === pronto.id)?.fixo).toBe(true);
    expect(lista.find((x) => x.id === bioma.id)?.fixo).toBe(false);
    expect(((await (await api.pedir('escalante', 'GET', `/api/servicos/${pronto.id}`)).json()) as Servico).fixo).toBe(true);
  });

  it('mudar o nome (até só a caixa) ou o tipo de um fixo é 409 legível', async () => {
    const nome = await api.pedir('escalante', 'PATCH', `/api/servicos/${pronto.id}`, dados('PRONTO'));
    expect(nome.status).toBe(409);
    expect((await nome.json()).erro).toBe('O serviço "Pronto" é fixo: o nome e o tipo não mudam.');
    const tipo = await api.pedir('escalante', 'PATCH', `/api/servicos/${pronto.id}`, dados('Pronto', { tipo: 'diaria' }));
    expect(tipo.status).toBe(409);
    expect((await tipo.json()).erro).toBe('O serviço "Pronto" é fixo: o nome e o tipo não mudam.');
  });

  it('mudar só a cor e o rótulo de um fixo é 200', async () => {
    const r = await api.pedir('escalante', 'PATCH', `/api/servicos/${pronto.id}`, dados('Pronto', { cor: '#123456', rotuloImpressao: 'PRONTO' }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ cor: '#123456', rotuloImpressao: 'PRONTO', fixo: true });
  });

  it('os turnos de um fixo podem ser criados, editados e removidos', async () => {
    const criado: Servico = await (await turno(pronto.id, 'A', '08:00', '20:00')).json();
    const t = criado.turnos[0]!;
    expect((await api.pedir('escalante', 'PATCH', `/api/turnos/${t.id}`, { letra: 'A', inicio: '07:00', fim: '19:00' })).status).toBe(200);
    expect((await api.pedir('escalante', 'DELETE', `/api/turnos/${t.id}`)).status).toBe(200);
  });

  it('desativar um fixo é 409 legível, e reativar é permitido', async () => {
    const r = await api.pedir('escalante', 'POST', `/api/servicos/${pronto.id}/situacao`, { ativo: false });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('O serviço "Pronto" é fixo e não pode ser desativado.');
    expect((await api.pedir('escalante', 'POST', `/api/servicos/${pronto.id}/situacao`, { ativo: true })).status).toBe(200);
  });

  it('criar ou editar um nome fixo com o tipo errado é 409 legível', async () => {
    const r = await api.pedir('escalante', 'POST', `${secao()}/servicos`, dados('jes'));
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('O serviço "jes" é fixo e precisa ser do tipo PJES.');
    const outro = await criar('Virando Saldo');
    const p = await api.pedir('escalante', 'PATCH', `/api/servicos/${outro.id}`, dados('Saldo', { tipo: 'diaria' }));
    expect(p.status).toBe(409);
    expect((await p.json()).erro).toBe('O serviço "Saldo" é fixo e precisa ser do tipo Ordinário.');
  });
});

describe('a opção "Considera o voluntariado" (6.174)', () => {
  it('o serviço novo nasce desligado, para qualquer tipo; com a opção no corpo, nasce ligado; a leitura devolve', async () => {
    for (const tipo of ['ordinario', 'pjes', 'diaria']) expect((await criar(`Sem opção ${tipo}`, { tipo })).consideraVoluntariado).toBe(false);
    const ligado = await criar('Com opção', { tipo: 'ordinario', consideraVoluntariado: true });
    expect(ligado.consideraVoluntariado).toBe(true);
    expect(((await (await api.pedir('escalante', 'GET', `/api/servicos/${ligado.id}`)).json()) as Servico).consideraVoluntariado).toBe(true);
    const lista: Servico[] = await (await api.pedir('escalante', 'GET', `${secao()}/servicos`)).json();
    expect(lista.find((x) => x.id === ligado.id)?.consideraVoluntariado).toBe(true);
  });

  it('Review Focus 4: o PATCH com a opção liga e desliga; sem o campo, não muda', async () => {
    const s = await criar('Opção Editada', { tipo: 'diaria', consideraVoluntariado: true });
    const desliga = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('Opção Editada', { tipo: 'diaria', consideraVoluntariado: false }));
    expect(desliga.status).toBe(200);
    expect(((await desliga.json()) as Servico).consideraVoluntariado).toBe(false);
    // sem o campo (tela antiga, planilha): a opção fica como está, desligada e ligada
    const semCampo = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('Opção Editada', { tipo: 'diaria', cor: '#112233' }));
    expect(((await semCampo.json()) as Servico).consideraVoluntariado).toBe(false);
    await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('Opção Editada', { tipo: 'diaria', consideraVoluntariado: true }));
    const outra = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('Opção Editada', { tipo: 'diaria', cor: '#223344' }));
    expect(((await outra.json()) as Servico).consideraVoluntariado).toBe(true);
  });

  it('um valor que não é sim ou não é 400, e a opção não muda', async () => {
    const s = await criar('Opção Recusada', { consideraVoluntariado: true });
    expect((await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('Opção Recusada', { consideraVoluntariado: 'talvez' }))).status).toBe(400);
    expect(((await (await api.pedir('escalante', 'GET', `/api/servicos/${s.id}`)).json()) as Servico).consideraVoluntariado).toBe(true);
  });

  it('o serviço fixo também escolhe: o Saldo (ordinário), numa seção irmã, liga a opção, e o nome e o tipo seguem fixos', async () => {
    const criado = await api.pedir('admin', 'POST', `/api/unidades/${terceiraSecao}/servicos`, dados('Saldo'));
    expect(criado.status).toBe(201);
    const saldo = (await criado.json()) as Servico;
    expect(saldo.consideraVoluntariado).toBe(false);
    const r = await api.pedir('admin', 'PATCH', `/api/servicos/${saldo.id}`, dados('Saldo', { consideraVoluntariado: true }));
    expect(r.status).toBe(200);
    expect(((await r.json()) as Servico).consideraVoluntariado).toBe(true);
    expect((await api.pedir('admin', 'PATCH', `/api/servicos/${saldo.id}`, dados('Outro nome', { consideraVoluntariado: false }))).status).toBe(409);
  });
});

describe('a opção "Pode tirar o militar do Adm do expediente" (6.37)', () => {
  it('o serviço novo nasce com a opção desligada; ligar e desligar grava e a leitura devolve', async () => {
    const s = await criar('Operação Opção');
    expect(s.tiraDoExpediente).toBe(false);
    const liga = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('Operação Opção', { tiraDoExpediente: true }));
    expect(liga.status).toBe(200);
    expect(((await liga.json()) as Servico).tiraDoExpediente).toBe(true);
    expect(((await (await api.pedir('escalante', 'GET', `/api/servicos/${s.id}`)).json()) as Servico).tiraDoExpediente).toBe(true);
    const desliga = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('Operação Opção', { tiraDoExpediente: false }));
    expect(((await desliga.json()) as Servico).tiraDoExpediente).toBe(false);
  });

  it('editar sem mandar a opção não a muda', async () => {
    const s = await criar('Operação Mantida', { tiraDoExpediente: true });
    expect(s.tiraDoExpediente).toBe(true);
    const r = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('Operação Mantida', { cor: '#112233' }));
    expect(((await r.json()) as Servico).tiraDoExpediente).toBe(true);
  });

  it('o Saldo vem ligado (o criado agora e o que já existia antes da migração); o JES e o Pronto, desligados', async () => {
    const saldo = await criar('Saldo');
    expect(saldo.tiraDoExpediente).toBe(true);
    expect((await criar('JES', { tipo: 'pjes' })).tiraDoExpediente).toBe(false);
    expect((await criar('Expediente')).tiraDoExpediente).toBe(false);
    // dá para desligar pelo cadastro, e o PATCH seguinte (que não mexe no nome) não religa
    const desliga = await api.pedir('escalante', 'PATCH', `/api/servicos/${saldo.id}`, dados('Saldo', { tiraDoExpediente: false }));
    expect(((await desliga.json()) as Servico).tiraDoExpediente).toBe(false);
  });

  it('o Saldo de outra seção, criado direto no banco (importação, carga), também nasce ligado', async () => {
    const id = await inserir(api.banco, 'servico', { unidade_id: outraSecao, nome: 'Saldo', tipo: 'ordinario', cor: '#2B7BB9' });
    const { rows } = await api.banco.query<{ tira_do_expediente: boolean }>('select tira_do_expediente from servico where id = $1', [id]);
    expect(rows[0]!.tira_do_expediente).toBe(true);
  });
});

describe('a marca "Não usa escala nem guarnição" (6.106)', () => {
  const MSG_USA_ESCALA = /Este serviço usa escala: escolha a escala\./;
  let militar: string;
  let dia = 0;
  beforeAll(async () => {
    militar = (await api.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1', [api.usuarios.escalante])).rows[0]!.militar_id;
  });
  const comTurno = async (s: Servico) => ((await (await turno(s.id, 'A', '08:00', '16:00')).json()) as Servico).turnos[0]!.id;
  const lancarSemEscala = (servicoId: string, turnoId: string) =>
    inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: null, unidade_id: api.ids.secao, servico_id: servicoId, turno_id: turnoId, data: `2027-03-${String(++dia).padStart(2, '0')}`, origem: 'manual' });
  const marcar = (s: Servico, semEscala: boolean) => api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados(s.nome, { tipo: s.tipo, semEscala }));

  it('o serviço marcado aceita a alocação sem escala, e a leitura devolve a marca', async () => {
    const s = await criar('Plantão de Sobreaviso', { semEscala: true });
    expect(s.semEscala).toBe(true);
    expect(((await (await api.pedir('escalante', 'GET', `/api/servicos/${s.id}`)).json()) as Servico).semEscala).toBe(true);
    await expect(lancarSemEscala(s.id, await comTurno(s))).resolves.toEqual(expect.any(String));
  });

  it('o serviço sem a marca nasce assim e o banco recusa a alocação sem escala; ligar a marca passa a aceitar; editar sem mandar não a muda', async () => {
    const s = await criar('Plantão Comum');
    expect(s.semEscala).toBe(false);
    const t = await comTurno(s);
    await expect(lancarSemEscala(s.id, t)).rejects.toThrow(MSG_USA_ESCALA);
    expect(((await (await marcar(s, true)).json()) as Servico).semEscala).toBe(true);
    await lancarSemEscala(s.id, t);
    const r = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados(s.nome, { cor: '#112233' }));
    expect(((await r.json()) as Servico).semEscala).toBe(true);
  });

  it('o Expediente nasce marcado, e a marca dele não sai', async () => {
    const lista: Servico[] = await (await api.pedir('escalante', 'GET', `${secao()}/servicos`)).json();
    const expediente = lista.find((x) => x.nome === 'Expediente') ?? (await criar('Expediente'));
    expect(expediente.semEscala).toBe(true);
    const r = await marcar(expediente, false);
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe('O Expediente não usa escala: a marca não sai.');
    // o resto do cadastro dele continua editável
    expect((await marcar(expediente, true)).status).toBe(200);
    // e o criado direto no banco (importação, carga, espelho) também nasce marcado
    const id = await inserir(api.banco, 'servico', { unidade_id: outraSecao, nome: 'Expediente', tipo: 'ordinario', cor: '#8A94A1' });
    expect((await api.banco.query<{ sem_escala: boolean }>('select sem_escala from servico where id = $1', [id])).rows[0]!.sem_escala).toBe(true);
  });

  // Review Focus 2: a marca vale para o que se lança depois
  it('marcar um serviço que já tem alocação com escala não mexe nela', async () => {
    const s = await criar('Operação Antiga');
    const t = await comTurno(s);
    const escala = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Escala Antiga 6.106' })).json()) as { id: string }).id;
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [s.id] })).status).toBe(200);
    const antiga = await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: escala, unidade_id: api.ids.secao, servico_id: s.id, turno_id: t, data: '2027-04-01', origem: 'manual' });
    expect((await marcar(s, true)).status).toBe(200);
    await api.banco.query('update alocacao set presente = true where id = $1', [antiga]);
    expect((await api.banco.query<{ escala_id: string }>('select escala_id from alocacao where id = $1', [antiga])).rows[0]!.escala_id).toBe(escala);
  });

  it('tirar a marca depois não prende a alocação que já está sem escala', async () => {
    const s = await criar('Plantão Desmarcado', { semEscala: true });
    const a = await lancarSemEscala(s.id, await comTurno(s));
    expect((await marcar(s, false)).status).toBe(200);
    await expect(api.banco.query('update alocacao set presente = true where id = $1', [a])).resolves.toBeDefined();
  });

  // decisão da PLANEJAMENTO (4/12, a confirmar pelo usuário): a marca é só do serviço ordinário
  const recusa = async (r: Response) => [r.status, ((await r.json()) as { erro?: string }).erro];
  const SO_ORDINARIO = [400, 'Só serviço ordinário pode ficar sem escala.'];
  const gravado = async (nome: string) => (await api.banco.query<{ tipo: string; sem_escala: boolean }>('select tipo, sem_escala from servico where unidade_id = $1 and nome = $2', [api.ids.secao, nome])).rows;

  it.each(['pjes', 'diaria'])('criar um serviço %s já marcado é recusado, e nada é gravado', async (tipo) => {
    const nome = `Marcado ao Nascer ${tipo}`;
    expect(await recusa(await api.pedir('escalante', 'POST', `${secao()}/servicos`, dados(nome, { tipo, semEscala: true })))).toEqual(SO_ORDINARIO);
    expect(await gravado(nome)).toEqual([]);
  });

  it.each(['pjes', 'diaria'])('marcar um serviço %s é recusado', async (tipo) => {
    const s = await criar(`Pago ${tipo}`, { tipo });
    expect(await recusa(await marcar(s, true))).toEqual(SO_ORDINARIO);
    expect(await gravado(s.nome)).toEqual([{ tipo, sem_escala: false }]);
  });

  it.each(['pjes', 'diaria'])('trocar o tipo de um serviço marcado para %s é recusado; desmarcando junto, a troca passa', async (tipo) => {
    const s = await criar(`Marcado que Muda ${tipo}`, { semEscala: true });
    expect(await recusa(await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados(s.nome, { tipo })))).toEqual(SO_ORDINARIO);
    expect(await gravado(s.nome)).toEqual([{ tipo: 'ordinario', sem_escala: true }]);
    expect((await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados(s.nome, { tipo, semEscala: false }))).status).toBe(200);
    expect(await gravado(s.nome)).toEqual([{ tipo, sem_escala: false }]);
  });
});
