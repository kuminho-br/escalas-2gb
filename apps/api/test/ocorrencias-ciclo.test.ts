import { HORARIOS_DA_GUARNICAO, type CatalogosDeOcorrencias, type GuarnicaoDoDia, type MensagemDaOcorrencia, type Ocorrencia, type ServicoDeOcorrencias } from 'contratos';
import { HORARIOS_DO_EMPENHO } from 'dominio';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cenarioDeOcorrencias, DIA, type CenarioDeOcorrencias } from './apoio-ocorrencias.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.210.1, Task 4: o ciclo da ocorrência. Dados fictícios; o relógio começa às 12:00 (Recife) do dia 10/03/2027.
fixarHoje('2027-03-10');
let c: CenarioDeOcorrencias;
const AGORA = '2027-03-10T15:00:00Z';
const as = (iso: string) => vi.setSystemTime(new Date(iso));
beforeAll(async () => {
  c = await cenarioDeOcorrencias();
});
afterAll(async () => {
  await c.api.fechar();
});

type Quem = keyof CenarioDeOcorrencias['p'];
const ler = async <T>(r: Response, status = 200): Promise<T> => {
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(status);
  return (await r.json()) as T;
};
const erro = async (r: Response, status: number) => (await ler<{ erro: string }>(r, status)).erro;
const acionar = (quem: Quem, extra: Record<string, unknown> = {}) => c.p[quem].pedir('POST', '/api/ocorrencias', { unidadeId: c.ids.sb, codigoIbge: '2600001', naturezaId: c.ids.natureza, ...extra });
const nova = async (extra: Record<string, unknown> = {}) => ler<Ocorrencia>(await acionar('desp', extra), 201);
const servico = async (quem: Quem, dia = '') => ler<ServicoDeOcorrencias>(await c.p[quem].pedir('GET', `/api/ocorrencias/servico${dia ? `?dia=${dia}` : ''}`));
const lerUma = async (id: string, quem: Quem = 'desp') => (await servico(quem)).ocorrencias.find((o) => o.id === id)!;
const empenhar = (o: { id: string }, guarnicaoId: string, extra: Record<string, unknown> = {}, quem: Quem = 'desp') => c.p[quem].pedir('POST', `/api/ocorrencias/${o.id}/empenhos`, { guarnicaoId, ...extra });
const horario = (quem: Quem, empenhoId: string, h: string, em = new Date().toISOString()) => c.p[quem].pedir('POST', `/api/empenhos/${empenhoId}/horarios`, { horario: h, em });
const guarnicao = async (id: string, quem: Quem = 'desp'): Promise<GuarnicaoDoDia> => (await servico(quem)).guarnicoes.find((g) => g.id === id)!;
const finalizar = async (quem: Quem, o: { id: string }, motivo: string, extra: Record<string, unknown> = {}) =>
  c.p[quem].pedir('POST', `/api/ocorrencias/${o.id}/finalizar`, { motivoId: await c.motivo(motivo), encerradaEm: new Date().toISOString(), ...extra });

describe('o contrato e o domínio', () => {
  it('têm os mesmos horários da guarnição, na mesma ordem', () => {
    expect([...HORARIOS_DA_GUARNICAO]).toEqual([...HORARIOS_DO_EMPENHO]);
  });
});

describe('o acionamento', () => {
  it('quem despacha aciona com o mínimo; o dia de serviço e o turno vêm da hora; os outros recebem 403', async () => {
    expect(await erro(await acionar('folga'), 403)).toBe('Só quem está despachando registra ocorrências.');
    const o = await nova();
    expect(o).toMatchObject({ estado: 'acionada', diaDeServico: DIA, turnoDoMapa: 1, unidade: { id: c.ids.sb }, natureza: { nome: 'Incêndio' }, grupo: null, registradaPor: 'SD DESP', andamentos: [], empenhos: [] });
    expect(o.pode).toEqual({ acionamento: true, andamento: true, encerramento: true, reabrir: false, anular: true, empenhar: true });
    const madrugada = await nova({ acionadaEm: '2027-03-10T02:00:00-03:00' });
    expect(madrugada).toMatchObject({ diaDeServico: '2027-03-09', turnoDoMapa: 2 });
  });

  it('recusa a classificação que não casa, os dois jeitos de dizer o subgrupo e o acionamento no futuro', async () => {
    const outraNatureza = (await c.api.banco.query<{ id: string }>("insert into ocorrencia_natureza (nome) values ('Salvamento') returning id")).rows[0]!.id;
    expect(await erro(await acionar('desp', { naturezaId: outraNatureza, grupoId: c.ids.grupo }), 400)).toBe('O grupo não é desta natureza.');
    expect(await erro(await acionar('desp', { grupoId: c.ids.grupo, subgrupoId: c.ids.subgrupo, outro: 'x' }), 400)).toBe('Escolha o subgrupo ou escreva em "Outro", não os dois.');
    expect(await erro(await acionar('desp', { acionadaEm: '2027-03-10T16:00:00Z' }), 400)).toBe('O acionamento não pode ser no futuro.');
  });

  it('o PATCH corrige e refaz o dia e o turno; só quem despacha', async () => {
    const o = await nova();
    const r = await ler<Ocorrencia>(await c.p.desp.pedir('PATCH', `/api/ocorrencias/${o.id}`, { acionadaEm: '2027-03-09T21:00:00-03:00', endereco: ' Rua das Flores, 10 ', latitude: -8.1, longitude: -35.2 }));
    expect(r).toMatchObject({ diaDeServico: '2027-03-09', turnoDoMapa: 2, endereco: 'Rua das Flores, 10', latitude: -8.1, longitude: -35.2 });
    expect((await c.p.aux.pedir('PATCH', `/api/ocorrencias/${o.id}`, { endereco: 'x' })).status).toBe(403);
  });
});

describe('quem vê vale em toda rota (Review Focus 1)', () => {
  it('sem nível, competência, despacho nem guarnição empenhada: fora da lista e 403 em tudo', async () => {
    const o = await nova({ estadoDasVitimas: 'Estável' });
    const empenho = (await ler<Ocorrencia>(await empenhar(o, c.ids.ur), 201)).empenhos[0]!;
    expect((await servico('nada')).ocorrencias).toEqual([]);
    expect((await servico('nada')).guarnicoes).toEqual([]);
    const pedidos: [string, string, unknown?][] = [
      ['GET', `/api/ocorrencias/${o.id}/mensagem`], ['PATCH', `/api/ocorrencias/${o.id}`, { endereco: 'x' }], ['POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: AGORA, situacao: 'x' }],
      ['POST', `/api/ocorrencias/${o.id}/finalizar`, { motivoId: await c.motivo('Trote'), encerradaEm: AGORA }], ['POST', `/api/ocorrencias/${o.id}/reabrir`], ['POST', `/api/ocorrencias/${o.id}/empenhos`, { guarnicaoId: c.ids.abt }],
      ['POST', `/api/empenhos/${empenho.id}/horarios`, { horario: 'saiu_do_quartel', em: AGORA }], ['DELETE', `/api/empenhos/${empenho.id}/horarios/saiu_do_quartel`], ['PUT', `/api/empenhos/${empenho.id}/militares`, { militares: [] }],
      ['POST', `/api/guarnicoes/${c.ids.ur}/baixa`, { motivo: 'x' }], ['POST', `/api/guarnicoes/${c.ids.ur}/voltou`], ['POST', '/api/ocorrencias/despacho/assumir'],
    ];
    for (const [metodo, caminho, corpo] of pedidos) expect((await c.p.nada.pedir(metodo, caminho, corpo)).status, `${metodo} ${caminho}`).toBe(403);
    await ler(await horario('desp', empenho.id, 'chegou_no_zero'));
  });
});

describe('o empenho e os horários', () => {
  it('grava quem estava na guarnição, e mudar a escala depois não muda a ocorrência; quem despacha ajusta até as 08h (Review Focus 5)', async () => {
    const o = await nova();
    const r = await ler<Ocorrencia>(await empenhar(o, c.ids.abt), 201);
    const e = r.empenhos[0]!;
    expect(e.guarnicao).toMatchObject({ nome: 'ABT', viatura: 'ABT-01', telefoneFuncional: '(81) 90000-0000' });
    expect(e.militares.map((m) => [m.nome, m.funcao, m.chefe])).toEqual([['SD CHEFE', 'Chefe', true], ['SD AUX', 'Auxiliar', false]]);
    await c.api.banco.query('delete from alocacao where militar_id = $1 and data = $2::date', [c.p.aux.militarId, DIA]);
    expect((await lerUma(o.id)).empenhos[0]!.militares).toHaveLength(2);
    await c.alocar('aux', c.ids.funcaoAux, c.ids.abt);

    expect(await erro(await empenhar(o, c.ids.abt), 409)).toBe('Esta guarnição já está nesta ocorrência.');
    const ajustada = await ler<Ocorrencia>(await c.p.desp.pedir('PUT', `/api/empenhos/${e.id}/militares`, { militares: [{ militarId: c.p.chefe.militarId, funcaoId: c.ids.funcaoChefe }] }));
    expect(ajustada.empenhos[0]!.militares.map((m) => m.nome)).toEqual(['SD CHEFE']);
    // 6.315.1: o chefe da guarnição não ajusta quem estava nela; a recusa diz "até as 8h" (sem zero à esquerda)
    expect(await erro(await c.p.chefe.pedir('PUT', `/api/empenhos/${e.id}/militares`, { militares: [] }), 403)).toBe('Quem estava na guarnição se ajusta até as 8h por quem despacha.');
    // depois das 08h do dia seguinte, o despacho acabou e a lista não se ajusta mais por ele
    as('2027-03-11T11:01:00Z');
    expect((await c.p.desp.pedir('PUT', `/api/empenhos/${e.id}/militares`, { militares: [] })).status).toBe(403);
    expect((await c.api.pedir('gestorGb', 'PUT', `/api/empenhos/${e.id}/militares`, { militares: [] })).status).toBe(200);
    as(AGORA);
    await ler(await horario('desp', e.id, 'chegou_no_zero'));
  });

  it('o chefe e o despachante marcam na ordem; o auxiliar não; o "Desfazer" tira só o último', async () => {
    const o = await nova();
    const e = (await ler<Ocorrencia>(await empenhar(o, c.ids.abt), 201)).empenhos[0]!;
    expect(e.proximos).toEqual(['saiu_do_quartel']);
    expect((await horario('aux', e.id, 'saiu_do_quartel')).status).toBe(403);
    expect((await horario('socorro', e.id, 'saiu_do_quartel')).status).toBe(403);
    await ler(await horario('chefe', e.id, 'saiu_do_quartel', AGORA));
    expect(await erro(await horario('chefe', e.id, 'saiu_do_quartel'), 400)).toBe('Este horário já foi registrado.');
    expect(await erro(await horario('chefe', e.id, 'chegou_ao_local', '2027-03-10T14:00:00Z'), 400)).toBe('O horário não pode ser antes do anterior.');
    const r = await ler<Ocorrencia>(await horario('desp', e.id, 'chegou_ao_local', AGORA));
    expect(r.empenhos[0]!.tempos).toMatchObject({ saiu_do_quartel: '2027-03-10T15:00:00.000Z', chegou_ao_local: '2027-03-10T15:00:00.000Z', saiu_do_local: null });
    expect(await erro(await c.p.chefe.pedir('DELETE', `/api/empenhos/${e.id}/horarios/saiu_do_quartel`), 409)).toBe('Só o último horário se desfaz.');
    const desfeito = await ler<Ocorrencia>(await c.p.chefe.pedir('DELETE', `/api/empenhos/${e.id}/horarios/chegou_ao_local`));
    expect(desfeito.empenhos[0]!.tempos.chegou_ao_local).toBeNull();
    await ler(await horario('desp', e.id, 'chegou_no_zero'));
  });

  it('o desvio deixa o primeiro sem "chegou no zero", e a guarnição só volta a Disponível com o do último (Review Focus 3)', async () => {
    const primeira = await nova();
    const segunda = await nova();
    const e1 = (await ler<Ocorrencia>(await empenhar(primeira, c.ids.abt), 201)).empenhos[0]!;
    await ler(await horario('chefe', e1.id, 'saiu_do_local'));
    expect((await guarnicao(c.ids.abt)).situacao).toMatchObject({ tipo: 'empenhada', ocorrenciaId: primeira.id, fase: 'saiu_do_local', natureza: 'Incêndio' });
    expect(await erro(await empenhar(segunda, c.ids.abt), 409)).toBe('A guarnição está em outra ocorrência: confirme o desvio.');
    const e2 = (await ler<Ocorrencia>(await empenhar(segunda, c.ids.abt, { desviarDe: e1.id }), 201)).empenhos[0]!;
    const antes = (await lerUma(primeira.id)).empenhos[0]!;
    expect(antes.desviadaPara).toEqual({ ocorrenciaId: segunda.id, natureza: 'Incêndio' });
    expect(antes.tempos.chegou_no_zero).toBeNull();
    expect(await erro(await horario('chefe', e1.id, 'chegou_no_zero'), 409)).toBe('Este empenho foi desviado para outra ocorrência.');
    expect((await guarnicao(c.ids.abt)).situacao).toMatchObject({ tipo: 'empenhada', ocorrenciaId: segunda.id });
    await ler(await horario('chefe', e2.id, 'chegou_no_zero'));
    expect((await guarnicao(c.ids.abt)).situacao).toEqual({ tipo: 'disponivel' });
  });
});

describe('o que a revisão apontou (6.210.1)', () => {
  it('o empenho esquecido de ocorrência finalizada em dia anterior não prende a guarnição', async () => {
    const velha = await nova({ acionadaEm: '2027-03-09T10:00:00-03:00' });
    await c.api.banco.query('insert into ocorrencia_empenho (ocorrencia_id, guarnicao_id, empenhada_em) values ($1, $2, $3)', [velha.id, c.ids.ur, '2027-03-09T13:05:00Z']);
    await ler(await finalizar('desp', velha, 'Trote', { encerradaEm: '2027-03-09T13:30:00Z' }));
    const outra = await nova();
    const e = (await ler<Ocorrencia>(await empenhar(outra, c.ids.ur), 201)).empenhos[0]!;
    await ler(await horario('desp', e.id, 'chegou_no_zero'));
  });

  it('o "chegou no zero" não se desfaz com a guarnição já em outra ocorrência', async () => {
    const primeira = await nova();
    const segunda = await nova();
    const e1 = (await ler<Ocorrencia>(await empenhar(primeira, c.ids.abt), 201)).empenhos[0]!;
    await ler(await horario('desp', e1.id, 'chegou_no_zero'));
    const e2 = (await ler<Ocorrencia>(await empenhar(segunda, c.ids.abt), 201)).empenhos[0]!;
    expect(await erro(await c.p.desp.pedir('DELETE', `/api/empenhos/${e1.id}/horarios/chegou_no_zero`), 409)).toBe('A guarnição já está em outra ocorrência: não dá para desfazer.');
    await ler(await horario('desp', e2.id, 'chegou_no_zero'));
  });

  it('não se baixa a guarnição empenhada, nem pelo despachante nem pelo chefe; depois do "chegou no zero" baixa e volta (6.212)', async () => {
    const o = await nova();
    const e = (await ler<Ocorrencia>(await empenhar(o, c.ids.abt), 201)).empenhos[0]!;
    const baixar = (quem: Quem) => c.p[quem].pedir('POST', `/api/guarnicoes/${c.ids.abt}/baixa`, { motivo: 'Pane na bomba' });
    for (const quem of ['desp', 'chefe'] as const) expect(await erro(await baixar(quem), 409), quem).toBe('A guarnição está empenhada. Marque Chegou no zero antes de baixar.');
    expect((await guarnicao(c.ids.abt)).baixa).toBeNull();
    await ler(await horario('desp', e.id, 'chegou_no_zero'));
    await ler(await baixar('desp'));
    expect((await guarnicao(c.ids.abt)).baixa).toMatchObject({ motivo: 'Pane na bomba' });
    await ler(await c.p.desp.pedir('POST', `/api/guarnicoes/${c.ids.abt}/voltou`));
  });

  it('o "chegou no zero" não se desfaz com a guarnição baixada: marque a volta antes (RN-158)', async () => {
    const o = await nova();
    const e = (await ler<Ocorrencia>(await empenhar(o, c.ids.abt), 201)).empenhos[0]!;
    await ler(await horario('desp', e.id, 'chegou_no_zero'));
    await ler(await c.p.desp.pedir('POST', `/api/guarnicoes/${c.ids.abt}/baixa`, { motivo: 'Pane na bomba' }));
    for (const quem of ['desp', 'chefe'] as const) {
      expect(await erro(await c.p[quem].pedir('DELETE', `/api/empenhos/${e.id}/horarios/chegou_no_zero`), 409), quem).toBe('A guarnição está baixada: marque a volta antes de desfazer.');
    }
    expect((await guarnicao(c.ids.abt)).baixa).toMatchObject({ motivo: 'Pane na bomba' });
    expect((await lerUma(o.id)).empenhos[0]!.tempos.chegou_no_zero).not.toBeNull();
    await ler(await c.p.desp.pedir('POST', `/api/guarnicoes/${c.ids.abt}/voltou`));
    await ler(await c.p.desp.pedir('DELETE', `/api/empenhos/${e.id}/horarios/chegou_no_zero`));
    expect((await lerUma(o.id)).empenhos[0]!.tempos.chegou_no_zero).toBeNull();
    await ler(await horario('desp', e.id, 'chegou_no_zero')); // a guarnição volta a Disponível para os outros testes
  });

  it('o encerramento alguns minutos à frente vale como agora (não estica o prazo da correção)', async () => {
    const o = await nova();
    const r = await ler<Ocorrencia>(await finalizar('desp', o, 'Trote', { encerradaEm: '2027-03-10T15:04:00Z' }));
    expect(r.encerramento!.encerradaEm).toBe('2027-03-10T15:00:00.000Z');
  });

  it('o militar com registro em ocorrência não se apaga', async () => {
    const o = await nova();
    await ler(await empenhar(o, c.ids.ur), 201);
    for (const quem of ['desp', 'socorro'] as const) {
      const matricula = (await c.api.banco.query<{ matricula: string }>('select matricula from militar where id = $1', [c.p[quem].militarId])).rows[0]!.matricula;
      const r = await c.api.pedir('admin', 'DELETE', `/api/militares/${c.p[quem].militarId}`, { matricula });
      expect(await erro(r, 409), quem).toBe('Este militar tem registros em ocorrências e não pode ser apagado.');
    }
    await ler(await horario('desp', (await lerUma(o.id)).empenhos[0]!.id, 'chegou_no_zero'));
  });
});

describe('o andamento, o encerramento e a reabertura', () => {
  it('o andamento é uma linha do tempo e põe em andamento; a guarnição empenhada também escreve', async () => {
    const o = await nova();
    await ler(await empenhar(o, c.ids.abt), 201);
    const r = await ler<Ocorrencia>(await c.p.aux.pedir('POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: '2027-03-10T14:50:00Z', situacao: 'Fogo alto', precisaReforco: true }));
    expect(r.estado).toBe('em_andamento');
    const dois = await ler<Ocorrencia>(await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: AGORA, situacao: 'Controlado' }));
    expect(dois.andamentos.map((a) => [a.situacao, a.registradoPor])).toEqual([['Fogo alto', 'SD AUX'], ['Controlado', 'SD DESP']]);
    expect((await c.p.aux.pedir('POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: AGORA })).status).toBe(400);
    await ler(await horario('desp', dois.empenhos[0]!.id, 'chegou_no_zero'));
  });

  it('a Atendida exige a classificação e a área, e o encerramento não é antes do acionamento (Review Focus 4)', async () => {
    const o = await nova();
    expect(await erro(await finalizar('desp', o, 'Atendida'), 400)).toBe('Escolha o grupo. Escolha o subgrupo ou escreva em "Outro".');
    expect(await erro(await finalizar('desp', o, 'Atendida', { grupoId: c.ids.grupo, subgrupoId: c.ids.subArea }), 400)).toBe('Informe a área atingida.');
    expect(await erro(await finalizar('desp', o, 'Trote', { encerradaEm: '2027-03-10T11:00:00Z' }), 400)).toBe('O encerramento não pode ser antes do acionamento.');
    const r = await ler<Ocorrencia>(await finalizar('desp', o, 'Atendida', { grupoId: c.ids.grupo, subgrupoId: c.ids.subArea, areaAtingida: 250, areaUnidade: 'm2', resumoFinal: 'Extinto.', houveApoio: false }));
    expect(r).toMatchObject({ estado: 'finalizada', subgrupo: { nome: 'Em mata', pedeArea: true }, encerramento: { motivo: { nome: 'Atendida', contaNoMapa: 'pela_natureza' }, areaAtingida: 250, areaUnidade: 'm2', resumoFinal: 'Extinto.', finalizadaPor: 'SD DESP' } });
    expect(r.pode).toMatchObject({ andamento: false, reabrir: true, empenhar: false });
    expect(await erro(await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: AGORA, situacao: 'x' }), 409)).toBe('Reabra a ocorrência para atualizar o andamento.');
    expect(await erro(await empenhar(o, c.ids.ur), 409)).toBe('Reabra a ocorrência para empenhar outra guarnição.');
    const reaberta = await ler<Ocorrencia>(await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/reabrir`));
    expect(reaberta).toMatchObject({ estado: 'em_andamento', encerramento: null, encerramentoAnterior: { resumoFinal: 'Extinto.' } });
  });

  it('depois das 08h, quem despacha e a guarnição não reabrem; o nível de acesso sim', async () => {
    const o = await nova();
    await ler(await finalizar('desp', o, 'Cancelada'));
    as('2027-03-11T11:01:00Z');
    expect((await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/reabrir`)).status).toBe(403);
    expect((await c.api.pedir('gestorGb', 'POST', `/api/ocorrencias/${o.id}/reabrir`)).status).toBe(200);
    as(AGORA);
  });
});

describe('a tela do serviço, o despacho e a mensagem', () => {
  it('no dia de agora vêm as dele e as abertas de antes; a finalizada de ontem fica no dia dela; a versão muda quando algo muda', async () => {
    const velhaAberta = await nova({ acionadaEm: '2027-03-09T10:00:00-03:00' });
    const velhaFechada = await nova({ acionadaEm: '2027-03-09T10:00:00-03:00' });
    await ler(await finalizar('desp', velhaFechada, 'Trote', { encerradaEm: '2027-03-09T13:30:00Z' }));
    const hoje = await servico('desp');
    expect(hoje.dia).toBe(DIA);
    expect(hoje.ocorrencias.some((o) => o.id === velhaAberta.id)).toBe(true);
    expect(hoje.ocorrencias.some((o) => o.id === velhaFechada.id)).toBe(false);
    expect(hoje.eu).toEqual({ despacha: true, por: 'escala', podeAssumir: false, unidadeSugeridaId: c.ids.sb });
    const ontem = await servico('desp', '2027-03-09');
    expect(ontem.ocorrencias.map((o) => o.id)).toEqual(expect.arrayContaining([velhaFechada.id]));
    as('2027-03-10T15:00:05Z');
    await ler(await c.p.desp.pedir('POST', `/api/ocorrencias/${velhaAberta.id}/andamentos`, { quando: AGORA, situacao: 'x' }));
    expect((await servico('desp')).versao).not.toBe(hoje.versao);
    as(AGORA);
  });

  it('a finalizada com empenho aberto continua na tela depois das 08h, até o "chegou no zero"', async () => {
    // acionada às 06h e finalizada às 07h50 (dia de serviço 09/03), com o ABT ainda voltando; agora é meio-dia do dia 10
    const o = await nova({ acionadaEm: '2027-03-10T06:00:00-03:00' });
    await c.api.banco.query('insert into ocorrencia_empenho (ocorrencia_id, guarnicao_id, empenhada_em) values ($1, $2, $3)', [o.id, c.ids.abt, '2027-03-10T09:05:00Z']);
    await ler(await finalizar('desp', o, 'Trote', { encerradaEm: '2027-03-10T10:50:00Z' }));
    const presa = (await servico('desp')).ocorrencias.find((x) => x.id === o.id);
    expect(presa).toMatchObject({ diaDeServico: '2027-03-09', estado: 'finalizada' });
    await ler(await horario('desp', presa!.empenhos[0]!.id, 'chegou_no_zero'));
    expect((await servico('desp')).ocorrencias.some((x) => x.id === o.id)).toBe(false);
  });

  it('quem está de serviço assume o despacho; quem não está recebe 403', async () => {
    expect((await servico('aux')).eu).toMatchObject({ despacha: false, podeAssumir: true });
    expect((await c.p.folga.pedir('POST', '/api/ocorrencias/despacho/assumir')).status).toBe(403);
    expect(await ler(await c.p.aux.pedir('POST', '/api/ocorrencias/despacho/assumir'))).toMatchObject({ despacha: true, por: 'assumido' });
    expect((await acionar('aux')).status).toBe(201);
    await c.api.banco.query('delete from despacho_assumido');
  });

  it('os catálogos trazem as listas dos formulários, com a SB sugerida pelo município', async () => {
    const cat = await ler<CatalogosDeOcorrencias>(await c.p.chefe.pedir('GET', '/api/ocorrencias/catalogos'));
    expect(cat.naturezas.find((n) => n.nome === 'Incêndio')).toMatchObject({ nome: 'Incêndio', grupos: [{ nome: 'Em vegetação', subgrupos: [{ nome: 'Em mata', pedeArea: true }, { nome: 'Em terreno baldio', pedeArea: false }] }] });
    expect(cat.motivos.map((m) => m.nome)).toContain('Atendida');
    expect(cat.municipios).toEqual([{ codigoIbge: '2600001', nome: 'Vila Fictícia', unidadeId: c.ids.sb }]);
    expect(cat.unidades.map((u) => u.id)).toContain(c.ids.sb);
  });

  it('os catálogos trazem a árvore do grupamento para a escolha da SB: o grupamento no alto e a mãe de cada unidade', async () => {
    const cat = await ler<CatalogosDeOcorrencias>(await c.p.chefe.pedir('GET', '/api/ocorrencias/catalogos'));
    expect(cat.arvore.find((u) => u.id === c.api.ids.gb)).toEqual({ id: c.api.ids.gb, sigla: '2º GB', maeId: null });
    expect(cat.arvore.find((u) => u.id === c.ids.sb)).toEqual({ id: c.ids.sb, sigla: '1ª SB', maeId: c.api.ids.gb });
    // a corporação, acima do grupamento, não entra; toda mãe citada está na árvore
    expect(cat.arvore.some((u) => u.id === c.api.ids.raiz)).toBe(false);
    expect(cat.arvore.every((u) => u.maeId === null || cat.arvore.some((x) => x.id === u.maeId))).toBe(true);
    // toda unidade que atende ocorrências está na árvore
    expect(cat.unidades.every((u) => cat.arvore.some((x) => x.id === u.id))).toBe(true);
  });

  it('a mensagem segue o estado, com os textos padrão no que falta; a anulada não gera', async () => {
    const o = await nova({ relato: 'Fumaça no terreno', acionadaEm: '2027-03-10T14:05:00Z' });
    const msg = async () => (await ler<MensagemDaOcorrencia>(await c.p.desp.pedir('GET', `/api/ocorrencias/${o.id}/mensagem`))).texto;
    const acionada = await msg();
    expect(acionada).toContain('*OCORRÊNCIA ACIONADA*');
    expect(acionada).toContain('Cidade: Vila Fictícia (1ª SB)');
    expect(acionada).toContain('Acionada: 10/03 11:05');
    expect(acionada).toContain('Endereço: A DEFINIR');
    expect(acionada).toContain('Estado das vítimas: NÃO SE APLICA');
    expect(acionada).toContain('Oficial de operações acionado: NÃO');
    await ler(await c.p.desp.pedir('POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: AGORA, situacao: 'Fogo controlado' }));
    expect(await msg()).toContain('*OCORRÊNCIA EM ANDAMENTO*');
    expect(await msg()).toContain('Situação constatada: Fogo controlado');
    await ler(await finalizar('desp', o, 'Cancelada', { resumoFinal: 'Chamada cancelada.' }));
    expect(await msg()).toContain('*OCORRÊNCIA FINALIZADA*');
    expect(await msg()).toContain('Motivo: Cancelada');
    await ler(await finalizar('desp', o, 'Anulada'));
    expect(await erro(await c.p.desp.pedir('GET', `/api/ocorrencias/${o.id}/mensagem`), 409)).toBe('Ocorrência anulada não gera mensagem.');
  });
});

// 6.210.1, decisão provisória da PLANEJAMENTO (15/12) até o usuário voltar: o chefe abre direto na dele e pode navegar pelas outras.
describe('quem está numa guarnição de serviço lê as do dia, sem os dados das vítimas', () => {
  it('lê a de outra guarnição com o número e o estado das vítimas nulos, e não muda nada nela; na dele, vê tudo', async () => {
    const o = await nova({ numeroDeVitimas: 2, estadoDasVitimas: 'Estável' });
    const e = (await ler<Ocorrencia>(await empenhar(o, c.ids.ur), 201)).empenhos[0]!;
    const lida = await lerUma(o.id, 'chefe');
    expect(lida).toMatchObject({ numeroDeVitimas: null, estadoDasVitimas: null, vitimasOmitidas: true });
    expect(lida.pode).toEqual({ acionamento: false, andamento: false, encerramento: false, reabrir: false, anular: false, empenhar: false });
    expect(lida.empenhos[0]).toMatchObject({ podeMarcar: false, podeAjustar: false });
    const escritas: [string, string, unknown?][] = [
      ['PATCH', `/api/ocorrencias/${o.id}`, { endereco: 'x' }], ['POST', `/api/ocorrencias/${o.id}/andamentos`, { quando: AGORA, situacao: 'x' }],
      ['POST', `/api/ocorrencias/${o.id}/finalizar`, { motivoId: await c.motivo('Trote'), encerradaEm: AGORA }], ['POST', `/api/ocorrencias/${o.id}/empenhos`, { guarnicaoId: c.ids.abt }],
      ['POST', `/api/empenhos/${e.id}/horarios`, { horario: 'saiu_do_quartel', em: AGORA }], ['DELETE', `/api/empenhos/${e.id}/horarios/saiu_do_quartel`], ['PUT', `/api/empenhos/${e.id}/militares`, { militares: [] }],
    ];
    for (const [metodo, caminho, corpo] of escritas) expect((await c.p.chefe.pedir(metodo, caminho, corpo)).status, `${metodo} ${caminho}`).toBe(403);
    const { texto } = await ler<MensagemDaOcorrencia>(await c.p.chefe.pedir('GET', `/api/ocorrencias/${o.id}/mensagem`));
    expect(texto).not.toMatch(/vítimas/i);
    // quem despacha continua vendo tudo
    expect(await lerUma(o.id)).toMatchObject({ numeroDeVitimas: 2, estadoDasVitimas: 'Estável', vitimasOmitidas: false });
    // a guarnição dele empenhada: vê tudo
    await ler(await empenhar(o, c.ids.abt), 201);
    expect(await lerUma(o.id, 'chefe')).toMatchObject({ numeroDeVitimas: 2, estadoDasVitimas: 'Estável', vitimasOmitidas: false });
    for (const g of [c.ids.ur, c.ids.abt]) {
      const empenho = (await lerUma(o.id)).empenhos.find((x) => x.guarnicao.id === g)!;
      await ler(await horario('desp', empenho.id, 'chegou_no_zero'));
    }
  });

  it('só as do dia de serviço: a de ontem fica de fora, e quem não está numa guarnição não lê', async () => {
    const ontem = await nova({ acionadaEm: '2027-03-09T10:00:00-03:00' });
    const hoje = await nova();
    const doChefe = (await servico('chefe')).ocorrencias.map((o) => o.id);
    expect(doChefe).toContain(hoje.id);
    expect(doChefe).not.toContain(ontem.id);
    // a finalizada de hoje ele lê e não reabre
    await ler(await finalizar('desp', hoje, 'Trote'));
    expect((await lerUma(hoje.id, 'chefe')).vitimasOmitidas).toBe(true);
    expect((await c.p.chefe.pedir('POST', `/api/ocorrencias/${hoje.id}/reabrir`)).status).toBe(403);
    expect((await servico('nada')).ocorrencias).toEqual([]);
    expect((await c.p.folga.pedir('GET', `/api/ocorrencias/${hoje.id}/mensagem`)).status).toBe(403);
  });
});
