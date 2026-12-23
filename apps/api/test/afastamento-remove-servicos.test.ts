import type { Permuta, ServicoQueSai } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.107: o afastamento lançado depois da escala tira o militar dos serviços que ainda não começaram. Cenário fictício (D7), dezembro de 2026, 1ª SB: Pronto (A 08–20), Saldo (C 16–20),
// Plantão 24h (A 07–07), Expediente (sem escala) e Sobreaviso (ordinário sem escala). Cada teste usa o seu militar e a sua escala.
fixarHoje('2026-12-01');

let api: ApiDeTeste;
let ferias: string;
let sd: string;
let usuarioGestor: string;
let militarEscalante: string;
const servico: Record<string, { id: string; turno: string }> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;

let seq = 0;
// 6.129: o Adm não tira Pronto; quem volta ao Pronto pela permuta ou pelo Desfazer é do Pronto (a conferência de sempre recusaria o Adm)
const militar = async (nome: string, unidadeId = api.ids.secao, jornada: 'adm' | 'pronto' = 'adm') => {
  seq++;
  const id = await inserir(api.banco, 'militar', { matricula: `1070${String(seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: unidadeId, jornada, desde: '2026-01-01' });
  return id;
};
const escalaNova = async (nome: string, servicos: string[], unidadeId = api.ids.secao) => {
  const id = (await (await api.pedir('admin', 'POST', `/api/unidades/${unidadeId}/escalas`, { nome })).json()).id as string;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds: servicos.map((s) => servico[s]!.id) })).status).toBe(200);
  return id;
};
const alocar = (militarId: string, escala: string | null, nome: string, data: string, unidadeId = api.ids.secao) =>
  inserir(api.banco, 'alocacao', { militar_id: militarId, escala_id: escala, unidade_id: unidadeId, servico_id: servico[nome]!.id, turno_id: servico[nome]!.turno, data, origem: 'manual' });
const afastar = async (militarId: string, inicio: string, fim: string) => {
  const r = await api.pedir('gestorGb', 'POST', `/api/militares/${militarId}/afastamentos`, { tipoAfastamentoId: ferias, inicio, fim });
  expect(r.status).toBe(201);
  return (await r.json()) as { id: string; removidos: ServicoQueSai[] };
};
const editar = async (afastamento: string, corpo: Record<string, string>) => {
  const r = await api.pedir('gestorGb', 'PATCH', `/api/afastamentos/${afastamento}`, corpo);
  expect(r.status).toBe(200);
  return (await r.json()) as { removidos: ServicoQueSai[] };
};
const existe = async (alocacaoId: string) => (await api.banco.query('select 1 from alocacao where id = $1', [alocacaoId])).rows.length > 0;
const passar = (escala: string, passo: 'previa' | 'publicar', quem: Quem = 'gestorGb') => api.pedir(quem, 'POST', `/api/escalas/${escala}/mes/2026-12/${passo}`);
const estado = async (escala: string) => (await api.banco.query<{ estado: string; em_retificacao: boolean }>('select estado, em_retificacao from escala_estado where escala_id = $1', [escala])).rows[0];
const missoesDe = async (nome: string) =>
  (await api.banco.query<{ id: string; texto: string; prazo: string; modo: string; destino: string; papel: string; unidade: string; so: boolean; autor: string }>(
    `select id, texto, to_char(prazo, 'YYYY-MM-DD') as prazo, modo, destino, destino_papel as papel, destino_unidade_id as unidade, destino_so_a_unidade as so, autor_id as autor
       from missao where texto like $1 order by prazo, texto`,
    [`Vaga aberta: SD ${nome} %`],
  )).rows;
const destinatarios = async (missaoId: string) => (await api.banco.query<{ militar_id: string }>('select militar_id from missao_destinatario where missao_id = $1', [missaoId])).rows.map((r) => r.militar_id);

beforeAll(async () => {
  api = await montarApi();
  sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  ferias = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id;
  usuarioGestor = api.usuarios.gestorGb;
  militarEscalante = (await api.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1', [api.usuarios.escalante])).rows[0]!.militar_id;
  for (const [nome, tipo, inicio, fim, semEscala] of [
    ['Pronto', 'ordinario', '08:00', '20:00', false], ['Saldo', 'ordinario', '16:00', '20:00', false], ['Plantão 24h', 'ordinario', '07:00', '07:00', false],
    ['Expediente', 'ordinario', '08:00', '16:00', true], ['Sobreaviso', 'ordinario', '18:00', '23:00', true],
  ] as const) {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B', sem_escala: semEscala });
    servico[nome] = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: nome === 'Saldo' ? 'C' : 'A', inicio, fim }) };
  }
});
afterAll(async () => {
  await api.fechar();
});

describe('lançar o afastamento tira o militar dos serviços (6.107)', () => {
  it('na prévia: saem os serviços do período, a remoção é devolvível e a escala continua em prévia', async () => {
    const m = await militar('AF1');
    const e = await escalaNova('Prévia 6.107', ['Pronto', 'Saldo']);
    const a = await alocar(m, e, 'Pronto', dia(5));
    const b = await alocar(m, e, 'Saldo', dia(9));
    const fora = await alocar(m, e, 'Pronto', dia(11));
    expect((await passar(e, 'previa', 'escalante')).status).toBe(200);
    const r = await afastar(m, dia(5), dia(10));
    expect(r.removidos.map((x) => [x.alocacaoId, x.data, x.servico, x.turno, x.unidade, x.escalaId, x.estado])).toEqual([
      [a, dia(5), 'Pronto', 'A', '1ª SB', e, 'previa'],
      [b, dia(9), 'Saldo', 'C', '1ª SB', e, 'previa'],
    ]);
    expect([await existe(a), await existe(b), await existe(fora)]).toEqual([false, false, true]);
    expect((await api.banco.query('select 1 from remocao where militar_id = $1 and devolvivel', [m])).rows).toHaveLength(2);
    expect(await estado(e)).toEqual({ estado: 'previa', em_retificacao: false });
  });

  it('na publicada: sai, e a escala entra em retificação', async () => {
    const m = await militar('AF2');
    const e = await escalaNova('Publicada 6.107', ['Pronto']);
    const a = await alocar(m, e, 'Pronto', dia(6));
    expect((await passar(e, 'publicar')).status).toBe(200);
    expect((await afastar(m, dia(5), dia(10))).removidos.map((x) => x.estado)).toEqual(['publicada']);
    expect(await existe(a)).toBe(false);
    expect(await estado(e)).toEqual({ estado: 'publicada', em_retificacao: true });
  });

  // Review Focus 1
  it('o dia que já passou e o turno de hoje que já começou ficam; o de hoje que ainda não começou e os seguintes saem', async () => {
    const m = await militar('AF3');
    const e = await escalaNova('Passado 6.107', ['Pronto', 'Saldo']);
    const passado = await alocar(m, e, 'Pronto', dia(5));
    const comecado = await alocar(m, e, 'Pronto', dia(7));
    const maisTarde = await alocar(m, e, 'Saldo', dia(7));
    const depois = await alocar(m, e, 'Pronto', dia(9));
    // 12:00 em Recife: o Pronto das 08h começou, o Saldo das 16h não
    vi.setSystemTime(new Date(`${dia(7)}T15:00:00Z`));
    try {
      expect((await afastar(m, dia(5), dia(10))).removidos.map((x) => [x.data, x.servico])).toEqual([[dia(7), 'Saldo'], [dia(9), 'Pronto']]);
    } finally {
      vi.setSystemTime(new Date(`${dia(1)}T15:00:00Z`));
    }
    expect([await existe(passado), await existe(comecado), await existe(maisTarde), await existe(depois)]).toEqual([true, true, false, false]);
  });

  // Review Focus 2
  it('o turno de 24 h que começa na véspera e entra no primeiro dia fica', async () => {
    const m = await militar('AF4');
    const e = await escalaNova('Véspera 6.107', ['Plantão 24h']);
    const vespera = await alocar(m, e, 'Plantão 24h', dia(4));
    expect((await afastar(m, dia(5), dia(10))).removidos).toEqual([]);
    expect(await existe(vespera)).toBe(true);
    expect(await missoesDe('AF4')).toEqual([]);
  });

  // Review Focus 3
  it('estender tira só os dias novos, dos dois lados; encurtar não devolve nada', async () => {
    const m = await militar('AF5');
    const e = await escalaNova('Estendida 6.107', ['Pronto']);
    const { id } = await afastar(m, dia(15), dia(20));
    // dentro do período antigo, posto depois pelo escalante mesmo com o afastamento: estender não o tira
    const dentro = await alocar(m, e, 'Pronto', dia(16));
    const antes = await alocar(m, e, 'Pronto', dia(13));
    const depois = await alocar(m, e, 'Pronto', dia(22));
    const r = await editar(id, { inicio: dia(12), fim: dia(25) });
    expect(r.removidos.map((x) => x.data)).toEqual([dia(13), dia(22)]);
    expect([await existe(dentro), await existe(antes), await existe(depois)]).toEqual([true, false, false]);
    expect((await missoesDe('AF5')).map((x) => x.texto)).toEqual(['Vaga aberta: SD AF5 saiu do Pronto A de 13/12 e do Pronto A de 22/12 por afastamento (Férias). Escale outro militar.']);
    expect((await editar(id, { fim: dia(18) })).removidos).toEqual([]);
    expect((await editar(id, { motivo: 'Mudou só o motivo' })).removidos).toEqual([]);
    expect(await existe(depois)).toBe(false);
  });
});

describe('a pendência do escalante (6.107)', () => {
  it('uma missão "uma vez basta" aos escalantes da unidade do serviço, com os dias juntos; o Expediente sem escala não gera, outro sem escala gera', async () => {
    const m = await militar('AF6');
    const e = await escalaNova('Pendência 6.107', ['Pronto', 'Saldo']);
    await alocar(m, e, 'Pronto', dia(5));
    await alocar(m, e, 'Saldo', dia(5));
    await alocar(m, null, 'Expediente', dia(7));
    await alocar(m, null, 'Sobreaviso', dia(9));
    expect((await afastar(m, dia(5), dia(10))).removidos).toHaveLength(4);
    const missoes = await missoesDe('AF6');
    expect(missoes.map((x) => x.texto)).toEqual(['Vaga aberta: SD AF6 saiu do Pronto A de 05/12, do Saldo C de 05/12 e do Sobreaviso A de 09/12 por afastamento (Férias). Escale outro militar.']);
    expect(missoes[0]).toMatchObject({ modo: 'uma_vez', destino: 'nivel', papel: 'escalante', unidade: api.ids.secao, so: true, prazo: dia(5), autor: usuarioGestor });
    expect(await destinatarios(missoes[0]!.id)).toEqual([militarEscalante]);
  });

  it('só o Expediente: nenhuma missão', async () => {
    const m = await militar('AF7');
    await alocar(m, null, 'Expediente', dia(7));
    expect((await afastar(m, dia(5), dia(10))).removidos.map((x) => [x.servico, x.escalaId, x.estado])).toEqual([['Expediente', null, null]]);
    expect(await missoesDe('AF7')).toEqual([]);
  });

  it('quando os dias não cabem em 200 caracteres, uma missão por dia, cada uma com o prazo do seu dia', async () => {
    const m = await militar('AF8');
    const e = await escalaNova('Longa 6.107', ['Pronto', 'Saldo']);
    for (const n of [5, 6, 7, 8]) {
      await alocar(m, e, 'Pronto', dia(n));
      await alocar(m, e, 'Saldo', dia(n));
    }
    await afastar(m, dia(5), dia(10));
    const missoes = await missoesDe('AF8');
    expect(missoes.map((x) => x.prazo)).toEqual([5, 6, 7, 8].map(dia));
    expect(missoes[0]!.texto).toBe('Vaga aberta: SD AF8 saiu do Pronto A de 05/12 e do Saldo C de 05/12 por afastamento (Férias). Escale outro militar.');
    for (const x of missoes) expect(x.texto.length).toBeLessThanOrEqual(200);
  });

  it('sem auxiliar administrativo na unidade, a missão vai ao gestor dela; sem ninguém, não há missão', async () => {
    const outra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
    const m = await militar('AF9', outra);
    // a 2ª SB tem o serviço dela (os da 1ª SB não descem para a irmã)
    const daOutra = await inserir(api.banco, 'servico', { unidade_id: outra, nome: 'Pronto Dois', tipo: 'ordinario', cor: '#2F8F5B' });
    servico['Pronto Dois'] = { id: daOutra, turno: await inserir(api.banco, 'turno', { servico_id: daOutra, letra: 'A', inicio: '08:00', fim: '20:00' }) };
    const e = await escalaNova('Outra 6.107', ['Pronto Dois'], outra);
    await alocar(m, e, 'Pronto Dois', dia(5), outra);
    await afastar(m, dia(5), dia(5));
    expect(await missoesDe('AF9')).toEqual([]);
    await api.banco.query("update papel_usuario set papel = 'gestor', unidade_id = $2 where usuario_id = $1", [api.usuarios.escalante, outra]);
    try {
      await alocar(m, e, 'Pronto Dois', dia(15), outra);
      await afastar(m, dia(15), dia(15));
      const missoes = await missoesDe('AF9');
      expect(missoes.map((x) => [x.papel, x.unidade])).toEqual([['gestor', outra]]);
      expect(await destinatarios(missoes[0]!.id)).toEqual([militarEscalante]);
    } finally {
      await api.banco.query("update papel_usuario set papel = 'escalante', unidade_id = $2 where usuario_id = $1", [api.usuarios.escalante, api.ids.secao]);
    }
  });
});

describe('o que mais acompanha a remoção (6.107)', () => {
  // Review Focus 5
  it('a alocação com permuta autorizada sai como qualquer outra, e a permuta continua no histórico', async () => {
    const [a, b] = [await militar('PERM1', api.ids.secao, 'pronto'), await militar('PERM2', api.ids.secao, 'pronto')];
    const e = await escalaNova('Permuta 6.107', ['Pronto']);
    const a1 = await alocar(a, e, 'Pronto', dia(17));
    const a2 = await alocar(b, e, 'Pronto', dia(18));
    const r = await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: a1, alocacaoB: a2, motivo: 'Troca combinada entre os dois', comoGestor: 'autorizar' });
    expect(r.status).toBe(201);
    const permuta = (await r.json()) as Permuta;
    // depois da troca, o dia 17 é do PERM2
    expect((await afastar(b, dia(17), dia(17))).removidos.map((x) => x.alocacaoId)).toEqual([a1]);
    expect(await existe(a1)).toBe(false);
    const historico = await api.pedir('gestorGb', 'GET', `${secao()}/permutas?mes=2026-12`);
    expect(historico.status).toBe(200);
    expect(((await historico.json()) as Permuta[]).find((x) => x.id === permuta.id)?.situacao).toBe('autorizada');
    expect((await missoesDe('PERM2')).map((x) => x.texto)).toEqual(['Vaga aberta: SD PERM2 saiu do Pronto A de 17/12 por afastamento (Férias). Escale outro militar.']);
  });

  it('a leitura mostra o que sairia, sem mexer em nada; a porta é a do lançar', async () => {
    const m = await militar('PREV');
    const e = await escalaNova('Leitura 6.107', ['Pronto']);
    const a = await alocar(m, e, 'Pronto', dia(5));
    const caminho = `/api/militares/${m}/afastamentos/servicos?inicio=${dia(1)}&fim=${dia(31)}`;
    const r = await api.pedir('gestorGb', 'GET', caminho);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual([{ alocacaoId: a, data: dia(5), servico: 'Pronto', turno: 'A', unidade: '1ª SB', escalaId: e, estado: 'rascunho', administrativo: false }]);
    expect(await existe(a)).toBe(true);
    expect((await api.pedir('semPapel', 'GET', caminho)).status).toBe(403);
    expect((await api.pedir('gestorGb', 'GET', `/api/militares/${m}/afastamentos/servicos?inicio=${dia(9)}&fim=${dia(5)}`)).status).toBe(400);
  });

  it('o "Desfazer" da remoção segue as regras de sempre: com o afastamento no dia recusa; apagado o afastamento, devolve', async () => {
    const m = await militar('VOLTA', api.ids.secao, 'pronto');
    const e = await escalaNova('Desfazer 6.107', ['Pronto']);
    await alocar(m, e, 'Pronto', dia(5));
    const { id } = await afastar(m, dia(5), dia(5));
    const remocao = (await api.banco.query<{ id: string }>('select id from remocao where militar_id = $1', [m])).rows[0]!.id;
    const recusa = await api.pedir('escalante', 'POST', `/api/remocoes/${remocao}/desfazer`);
    expect(recusa.status).toBe(409);
    expect(await erro(recusa)).toBe('A escala mudou desde então. Não dá mais para desfazer.');
    expect((await api.pedir('gestorGb', 'DELETE', `/api/afastamentos/${id}`)).status).toBe(204);
    expect((await api.pedir('escalante', 'POST', `/api/remocoes/${remocao}/desfazer`)).status).toBe(200);
  });
});

describe('o turno de hoje que já começou e quem recebe a pendência (6.107)', () => {
  // o turno que já começou conta como passado, pela hora de Recife e o critério da trava do passado
  it('o LTS lançado às 21h não tira o Pronto das 08h do mesmo dia e tira o de amanhã; nada vai ao registro do passado', async () => {
    const m = await militar('NOITE');
    const e = await escalaNova('Noite 6.107', ['Pronto']);
    const hoje = await alocar(m, e, 'Pronto', dia(3));
    const amanha = await alocar(m, e, 'Pronto', dia(4));
    expect((await passar(e, 'publicar')).status).toBe(200);
    const lts = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'LTS'")).rows[0]!.id;
    // 21h do dia 3 em Recife
    vi.setSystemTime(new Date(`${dia(4)}T00:00:00Z`));
    try {
      const previa = await api.pedir('gestorGb', 'GET', `/api/militares/${m}/afastamentos/servicos?inicio=${dia(3)}&fim=${dia(10)}`);
      expect(((await previa.json()) as ServicoQueSai[]).map((x) => x.data)).toEqual([dia(4)]);
      const r = await api.pedir('gestorGb', 'POST', `/api/militares/${m}/afastamentos`, { tipoAfastamentoId: lts, inicio: dia(3), fim: dia(10) });
      expect(r.status).toBe(201);
      expect(((await r.json()) as { removidos: ServicoQueSai[] }).removidos.map((x) => x.alocacaoId)).toEqual([amanha]);
    } finally {
      vi.setSystemTime(new Date(`${dia(1)}T15:00:00Z`));
    }
    expect([await existe(hoje), await existe(amanha)]).toEqual([true, false]);
    expect((await api.banco.query('select 1 from registro_de_alteracao where escala_id = $1', [e])).rows).toEqual([]);
    expect((await missoesDe('NOITE')).map((x) => x.texto)).toEqual(['Vaga aberta: SD NOITE saiu do Pronto A de 04/12 por afastamento (LTS). Escale outro militar.']);
  });

  it('quem sai de afastamento não recebe a própria pendência: sendo o único auxiliar da unidade, ela vai ao gestor', async () => {
    const e = await escalaNova('Próprio 6.107', ['Pronto']);
    await alocar(militarEscalante, e, 'Pronto', dia(29));
    const gestor = (await api.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1', [api.usuarios.semPapel])).rows[0]!.militar_id;
    await api.banco.query("insert into papel_usuario (usuario_id, papel, unidade_id, desde) values ($1, 'gestor', $2, '2026-01-01')", [api.usuarios.semPapel, api.ids.secao]);
    try {
      const r = await api.pedir('admin', 'POST', `/api/militares/${militarEscalante}/afastamentos`, { tipoAfastamentoId: ferias, inicio: dia(29), fim: dia(29) });
      expect(r.status).toBe(201);
      const missoes = (await api.banco.query<{ id: string; destino_papel: string }>("select id, destino_papel from missao where texto like 'Vaga aberta: SD ESCALANTE %'")).rows;
      expect(missoes.map((x) => x.destino_papel)).toEqual(['gestor']);
      expect(await destinatarios(missoes[0]!.id)).toEqual([gestor]);
    } finally {
      await api.banco.query('delete from papel_usuario where usuario_id = $1', [api.usuarios.semPapel]);
    }
  });
});


// 6.175: quem lança (ou estende) o afastamento escolhe manter ou remover os serviços do período. Sem a escolha vale remover (a 6.107); manter não avisa o escalante, não abre vaga e não põe a escala em retificação.
describe('manter os serviços do período (6.175)', () => {
  const curso = async () => (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Curso'")).rows[0]!.id;
  const lancar = async (militarId: string, inicio: string, fim: string, servicos?: 'manter' | 'remover', tipo?: string) => {
    const r = await api.pedir('gestorGb', 'POST', `/api/militares/${militarId}/afastamentos`, { tipoAfastamentoId: tipo ?? ferias, inicio, fim, ...(servicos ? { servicos } : {}) });
    expect(r.status).toBe(201);
    return (await r.json()) as { id: string; removidos: ServicoQueSai[] };
  };
  const estender = async (afastamento: string, corpo: Record<string, string>) => {
    const r = await api.pedir('gestorGb', 'PATCH', `/api/afastamentos/${afastamento}`, corpo);
    expect(r.status).toBe(200);
    return (await r.json()) as { removidos: ServicoQueSai[] };
  };
  const remocoes = async (militarId: string) => (await api.banco.query('select 1 from remocao where militar_id = $1', [militarId])).rows.length;

  it('o POST com servicos: "manter" deixa os serviços do período na vaga, devolve removidos: [] e não grava remoção nem pendência', async () => {
    const m = await militar('AM1');
    const e = await escalaNova('Manter 6.175', ['Pronto', 'Saldo']);
    const a = await alocar(m, e, 'Pronto', dia(5));
    const b = await alocar(m, e, 'Saldo', dia(9));
    const r = await lancar(m, dia(5), dia(10), 'manter');
    expect(r.removidos).toEqual([]);
    expect([await existe(a), await existe(b)]).toEqual([true, true]);
    expect(await remocoes(m)).toBe(0);
    expect(await missoesDe('AM1')).toEqual([]);
  });

  it('o POST com servicos: "remover", ou sem o campo, faz o que a 6.107 faz (decisão A: a API sem a escolha remove)', async () => {
    for (const [nome, servicos] of [['AM2', 'remover'], ['AM3', undefined]] as const) {
      const m = await militar(nome);
      const e = await escalaNova(`Remover ${nome}`, ['Pronto']);
      const a = await alocar(m, e, 'Pronto', dia(6));
      const r = await lancar(m, dia(5), dia(10), servicos);
      expect(r.removidos.map((x) => x.alocacaoId), nome).toEqual([a]);
      expect(await existe(a), nome).toBe(false);
      expect(await missoesDe(nome), nome).toHaveLength(1);
    }
  });

  // revisão final (RN-19): o expediente nunca cai em dia de afastamento; ele não é serviço que quem lança escolhe manter
  it('manter ainda tira o Expediente sem escala do período, sem pendência, e deixa os outros serviços (o Pronto e o Sobreaviso sem escala)', async () => {
    const m = await militar('AM13');
    const e = await escalaNova('Expediente 6.175', ['Pronto']);
    const pronto = await alocar(m, e, 'Pronto', dia(9));
    const expediente = await alocar(m, null, 'Expediente', dia(10));
    const sobreaviso = await alocar(m, null, 'Sobreaviso', dia(11));
    const r = await lancar(m, dia(8), dia(12), 'manter');
    expect(r.removidos.map((x) => [x.alocacaoId, x.servico])).toEqual([[expediente, 'Expediente']]);
    expect([await existe(pronto), await existe(expediente), await existe(sobreaviso)]).toEqual([true, false, true]);
    expect(await missoesDe('AM13')).toEqual([]);
  });

  it('estender com manter também tira o Expediente dos dias novos, e só ele', async () => {
    const m = await militar('AM14');
    const e = await escalaNova('Expediente ao estender 6.175', ['Pronto']);
    const pronto = await alocar(m, e, 'Pronto', dia(12));
    const expediente = await alocar(m, null, 'Expediente', dia(13));
    const { id } = await lancar(m, dia(8), dia(10), 'manter');
    const r = await estender(id, { fim: dia(14), servicos: 'manter' });
    expect(r.removidos.map((x) => x.alocacaoId)).toEqual([expediente]);
    expect([await existe(pronto), await existe(expediente)]).toEqual([true, false]);
    expect(await missoesDe('AM14')).toEqual([]);
  });

  it('um valor que não é manter nem remover é 400, e nada é gravado', async () => {
    const m = await militar('AM4');
    const r = await api.pedir('gestorGb', 'POST', `/api/militares/${m}/afastamentos`, { tipoAfastamentoId: ferias, inicio: dia(5), fim: dia(10), servicos: 'talvez' });
    expect(r.status).toBe(400);
    expect((await api.banco.query('select 1 from afastamento where militar_id = $1', [m])).rows).toEqual([]);
  });

  // Review Focus 1
  it('estender um afastamento escolhendo manter: os serviços dos dias que o período ganhou ficam, e nenhuma pendência é criada para quem escala', async () => {
    const m = await militar('AM5');
    const e = await escalaNova('Estender manter 6.175', ['Pronto']);
    const { id } = await lancar(m, dia(15), dia(20));
    const antes = await alocar(m, e, 'Pronto', dia(13));
    const depois = await alocar(m, e, 'Pronto', dia(22));
    const r = await estender(id, { inicio: dia(12), fim: dia(25), servicos: 'manter' });
    expect(r.removidos).toEqual([]);
    expect([await existe(antes), await existe(depois)]).toEqual([true, true]);
    expect(await remocoes(m)).toBe(0);
    expect(await missoesDe('AM5')).toEqual([]);
  });

  it('estender escolhendo remover (ou sem o campo) tira só os dias novos, como na 6.107', async () => {
    const m = await militar('AM6');
    const e = await escalaNova('Estender remover 6.175', ['Pronto']);
    const { id } = await lancar(m, dia(15), dia(20));
    const antes = await alocar(m, e, 'Pronto', dia(13));
    const depois = await alocar(m, e, 'Pronto', dia(22));
    expect((await estender(id, { inicio: dia(12), fim: dia(20), servicos: 'remover' })).removidos.map((x) => x.data)).toEqual([dia(13)]);
    expect((await estender(id, { fim: dia(25) })).removidos.map((x) => x.data)).toEqual([dia(22)]);
    expect([await existe(antes), await existe(depois)]).toEqual([false, false]);
  });

  // Review Focus 2
  it('manter numa escala publicada: a escala não entra em retificação, e o estado não muda', async () => {
    const m = await militar('AM7');
    const e = await escalaNova('Publicada manter 6.175', ['Pronto']);
    const a = await alocar(m, e, 'Pronto', dia(6));
    expect((await passar(e, 'publicar')).status).toBe(200);
    expect(await estado(e)).toEqual({ estado: 'publicada', em_retificacao: false });
    expect((await lancar(m, dia(5), dia(10), 'manter')).removidos).toEqual([]);
    expect(await existe(a)).toBe(true);
    expect(await estado(e)).toEqual({ estado: 'publicada', em_retificacao: false });
  });

  describe('a marca do tipo do afastamento no ocupante (Review Focus 3)', () => {
    const ocupantes = async (escala: string, quem: string) => {
      const r = await api.pedir('escalante', 'GET', `/api/escalas/${escala}/mes/2026-12`);
      expect(r.status).toBe(200);
      const mes = (await r.json()) as { dias: { data: string; faixas: { semPosto: { nomeGuerra: string; afastamento?: string }[] }[] }[] };
      return Object.fromEntries(mes.dias.flatMap((d) => d.faixas.flatMap((f) => f.semPosto.filter((o) => o.nomeGuerra === quem).map((o) => [d.data, o] as const))));
    };

    it('o ocupante do dia coberto traz afastamento: "<tipo>"; o do dia de fora, não; o campo nem vai sem afastamento', async () => {
      const m = await militar('AM8');
      const e = await escalaNova('Marca 6.175', ['Pronto']);
      await alocar(m, e, 'Pronto', dia(8));
      await alocar(m, e, 'Pronto', dia(12));
      await lancar(m, dia(7), dia(10), 'manter', await curso());
      const o = await ocupantes(e, 'AM8');
      expect(o[dia(8)]!.afastamento).toBe('Curso');
      expect(o[dia(12)]).toBeDefined();
      expect(o[dia(12)]).not.toHaveProperty('afastamento');
    });

    it('o serviço lançado pelo painel do dia num dia de afastamento (com o aviso aceito) também traz a marca', async () => {
      const m = await militar('AM9', api.ids.secao, 'pronto');
      const e = await escalaNova('Marca painel 6.175', ['Pronto']);
      await lancar(m, dia(14), dia(16), 'manter', await curso());
      const r = await api.pedir('escalante', 'POST', `/api/escalas/${e}/alocacoes`, { militarId: m, data: dia(15), turnoId: servico.Pronto!.turno, guarnicaoId: null, funcaoId: null, mesmoAfastado: true });
      expect(r.status).toBe(201);
      expect((await ocupantes(e, 'AM9'))[dia(15)]!.afastamento).toBe('Curso');
    });

    it('o afastamento de outro militar não marca: a marca é de quem está afastado', async () => {
      const afastado = await militar('AM10');
      const outro = await militar('AM11');
      const e = await escalaNova('Marca outro 6.175', ['Pronto']);
      await alocar(afastado, e, 'Pronto', dia(18));
      await alocar(outro, e, 'Pronto', dia(18));
      await lancar(afastado, dia(17), dia(19), 'manter');
      expect((await ocupantes(e, 'AM10'))[dia(18)]!.afastamento).toBe('Férias');
      expect((await ocupantes(e, 'AM11'))[dia(18)]).not.toHaveProperty('afastamento');
    });

    it('o afastamento que acabou antes do dia não marca, e o que começa depois também não', async () => {
      const m = await militar('AM12');
      const e = await escalaNova('Marca borda 6.175', ['Pronto']);
      await alocar(m, e, 'Pronto', dia(21));
      await alocar(m, e, 'Pronto', dia(24));
      await lancar(m, dia(22), dia(23), 'manter');
      const o = await ocupantes(e, 'AM12');
      expect(o[dia(21)]).not.toHaveProperty('afastamento');
      expect(o[dia(24)]).not.toHaveProperty('afastamento');
    });
  });
});
