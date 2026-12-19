import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comUsuario } from '../src/banco/banco.ts';
import { estadoDoMes } from '../src/escala/estado.ts';
import { desfazerRemessa, liberacaoDaRemessa, MSG_MES_NAO_TERMINOU, MSG_NAO_REMESSADA, mudarSeiDaRemessa, prazoDaRemessa, remessar, remessaViva, resumoDaRemessa } from '../src/escala/remessa.ts';
import { registrar, lerRegistro } from '../src/registro.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.273, Task 2: o núcleo da remessa (passagem, desfazer, SEI e resumo). Cenário fictício (D7): escalas da 1ª SB com o militar "SD TESTE". O mês é novembro de 2026, e o relógio vem por parâmetro.
let api: ApiDeTeste;
let teste: Pessoa;
let usuario: string;
let servico: string;
let noite: string;
let manha: string;
const MES = '2026-11';
const DEPOIS = new Date('2026-12-02T12:00:00Z');
let n = 0;

beforeAll(async () => {
  api = await montarApi();
  teste = await entrarComo(api, { matricula: '100273-0', nome: 'TESTE' });
  usuario = api.usuarios.gestorGb;
  servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto da remessa', tipo: 'ordinario', cor: '#2F8F5B' });
  noite = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'B', inicio: '20:00', fim: '08:00' });
  manha = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '16:00' });
}, 600000);
afterAll(async () => {
  await api.fechar();
});

const novaEscala = async () => (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: `Remessa ${++n}` })).json()).id as string;
const alocar = async (escala: string, dia: string, turno = manha) => {
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1) on conflict do nothing', [escala, servico]);
  return inserir(api.banco, 'alocacao', { militar_id: teste.militarId, escala_id: escala, unidade_id: api.ids.secao, servico_id: servico, turno_id: turno, data: dia, origem: 'manual' });
};
const estado = (escala: string, para: 'previa' | 'publicada' | 'retificada' | 'remessada', extra: Record<string, unknown> = {}) =>
  inserir(api.banco, 'escala_estado', { escala_id: escala, unidade_id: api.ids.secao, mes: `${MES}-01`, estado: para, mudou_por: usuario, ...extra });
const fazer = (escala: string, agora = DEPOIS, sei: string | null = null) =>
  comUsuario(api.banco, usuario, (tx) => remessar(tx, { escalaId: escala, unidadeId: api.ids.secao, mes: MES, usuarioId: usuario, sei, agora }));
const linhas = async (escala: string) =>
  (await api.banco.query<{ estado_antes: string; sei: string | null; desfeita_em: string | null }>('select estado_antes, sei, desfeita_em from escala_remessa where escala_id = $1 order by remessada_em, id', [escala])).rows;

describe('quando a remessa liga (6.273)', () => {
  it('não remessa antes do fim do mês: o turno das 20h do dia 30 às 08h segura até as 08h do dia 1º', async () => {
    const e = await novaEscala();
    await estado(e, 'publicada');
    await alocar(e, '2026-11-30', noite);
    const libera = await liberacaoDaRemessa(api.banco, e, api.ids.secao, MES);
    expect(libera.toISOString()).toBe('2026-12-01T11:00:00.000Z');
    const cedo = await fazer(e, new Date('2026-12-01T10:59:00.000Z')).catch((x: Error) => x);
    expect(cedo).toBeInstanceOf(Error);
    expect((cedo as Error).message).toBe(MSG_MES_NAO_TERMINOU(libera));
    expect((cedo as Error).message).toBe('O mês ainda não terminou: remessa a partir de 01/12 às 08:00.');
    expect(await fazer(e, new Date('2026-12-01T11:00:00.000Z'))).toBe('remessou');
  });

  it('sem alocação libera às 00h do dia 1º, na hora de Recife', async () => {
    const e = await novaEscala();
    expect((await liberacaoDaRemessa(api.banco, e, api.ids.secao, MES)).toISOString()).toBe('2026-12-01T03:00:00.000Z');
  });

  it('o prazo é o dia-limite do mês seguinte, 5 por padrão', async () => {
    expect(await prazoDaRemessa(api.banco, api.ids.secao, MES)).toBe('2026-12-05');
    expect(await prazoDaRemessa(api.banco, api.ids.secao, '2026-12')).toBe('2027-01-05');
  });
});

describe('a passagem para remessada (6.273)', () => {
  it('recusa o rascunho e a prévia, com a frase de "ainda não publicada"', async () => {
    const rascunho = await novaEscala();
    await expect(fazer(rascunho)).rejects.toMatchObject({ message: 'Esta escala ainda não foi publicada.' });
    const previa = await novaEscala();
    await estado(previa, 'previa');
    await expect(fazer(previa)).rejects.toMatchObject({ message: 'Esta escala ainda não foi publicada.' });
    expect(await linhas(previa)).toEqual([]);
  });

  it('remessa a publicada: o estado fica remessada, a linha guarda o estado de antes e o SEI em branco vira nulo', async () => {
    const e = await novaEscala();
    await estado(e, 'publicada');
    expect(await fazer(e, DEPOIS, '  ')).toBe('remessou');
    expect((await estadoDoMes(api.banco, e, MES, api.ids.secao)).estado).toBe('remessada');
    expect(await linhas(e)).toEqual([{ estado_antes: 'publicada', sei: null, desfeita_em: null }]);
  });

  it('repetir é "ja-estava": não grava outra linha', async () => {
    const e = await novaEscala();
    await estado(e, 'publicada');
    expect(await fazer(e)).toBe('remessou');
    expect(await fazer(e)).toBe('ja-estava');
    expect(await linhas(e)).toHaveLength(1);
  });

  it('em retificação republica antes: o estado de antes é retificada e a retificação apaga', async () => {
    const e = await novaEscala();
    await estado(e, 'publicada', { em_retificacao: true });
    expect(await fazer(e, DEPOIS, '0000000-00.2026.6.00.0000')).toBe('remessou');
    expect(await estadoDoMes(api.banco, e, MES, api.ids.secao)).toMatchObject({ estado: 'remessada', emRetificacao: false });
    expect(await linhas(e)).toEqual([{ estado_antes: 'retificada', sei: '0000000-00.2026.6.00.0000', desfeita_em: null }]);
  });

  it('duas remessas ao mesmo tempo: uma remessa e a outra já estava', async () => {
    const e = await novaEscala();
    await estado(e, 'publicada');
    const resultados = await Promise.all([fazer(e), fazer(e)]);
    expect([...resultados].sort()).toEqual(['ja-estava', 'remessou']);
    expect((await linhas(e)).filter((l) => l.desfeita_em === null)).toHaveLength(1);
  });
});

describe('desfazer e o SEI (6.273)', () => {
  const desfazer = (e: string, justificativa = 'Faltava lançar um serviço do dia 30') =>
    comUsuario(api.banco, usuario, (tx) => desfazerRemessa(tx, { escalaId: e, unidadeId: api.ids.secao, mes: MES, usuarioId: usuario, justificativa }));

  it('desfazer volta ao estado de antes e registra com a justificativa', async () => {
    const e = await novaEscala();
    await estado(e, 'publicada', { em_retificacao: true });
    await fazer(e);
    await desfazer(e);
    expect(await estadoDoMes(api.banco, e, MES, api.ids.secao)).toMatchObject({ estado: 'retificada', emRetificacao: false });
    expect((await linhas(e))[0]!.desfeita_em).not.toBeNull();
    expect(await remessaViva(api.banco, e, api.ids.secao, MES)).toBeNull();
    const reg = await lerRegistro(api.banco, { escalaId: e, unidadeId: api.ids.secao, mes: MES, tipo: 'remessa_desfeita' });
    expect(reg).toHaveLength(1);
    expect(reg[0]!.justificativa).toBe('Faltava lançar um serviço do dia 30');
    expect(reg[0]!.texto).toBe('Desfez a remessa da escala.');
  });

  it('sem remessa viva, desfazer recusa; justificativa curta recusa', async () => {
    const e = await novaEscala();
    await estado(e, 'publicada');
    await expect(desfazer(e)).rejects.toMatchObject({ message: MSG_NAO_REMESSADA });
    await fazer(e);
    await expect(desfazer(e, 'curta')).rejects.toMatchObject({ message: 'Diga o motivo da alteração (pelo menos 10 letras).' });
    expect((await estadoDoMes(api.banco, e, MES, api.ids.secao)).estado).toBe('remessada');
  });

  it('remessar de novo depois de desfazer cria outra linha viva', async () => {
    const e = await novaEscala();
    await estado(e, 'publicada');
    await fazer(e, DEPOIS, '111');
    await desfazer(e);
    expect(await fazer(e, DEPOIS, '222')).toBe('remessou');
    const todas = await linhas(e);
    expect(todas).toHaveLength(2);
    expect(todas.filter((l) => l.desfeita_em === null)).toHaveLength(1);
    expect((await remessaViva(api.banco, e, api.ids.secao, MES))?.sei).toBe('222');
  });

  it('mudar o SEI mexe só em escala_remessa: o estado não muda', async () => {
    const e = await novaEscala();
    await estado(e, 'publicada');
    await fazer(e);
    const antes = (await api.banco.query<{ mudou_em: string }>('select mudou_em::text from escala_estado where escala_id = $1', [e])).rows[0]!.mudou_em;
    await comUsuario(api.banco, usuario, (tx) => mudarSeiDaRemessa(tx, { escalaId: e, unidadeId: api.ids.secao, mes: MES, sei: '0000000-00.2026.6.00.0000' }));
    expect((await remessaViva(api.banco, e, api.ids.secao, MES))?.sei).toBe('0000000-00.2026.6.00.0000');
    expect((await api.banco.query<{ mudou_em: string }>('select mudou_em::text from escala_estado where escala_id = $1', [e])).rows[0]!.mudou_em).toBe(antes);
    await comUsuario(api.banco, usuario, (tx) => mudarSeiDaRemessa(tx, { escalaId: e, unidadeId: api.ids.secao, mes: MES, sei: null }));
    expect((await remessaViva(api.banco, e, api.ids.secao, MES))?.sei).toBeNull();
    const sem = await novaEscala();
    await estado(sem, 'publicada');
    await expect(comUsuario(api.banco, usuario, (tx) => mudarSeiDaRemessa(tx, { escalaId: sem, unidadeId: api.ids.secao, mes: MES, sei: '1' }))).rejects.toMatchObject({ message: MSG_NAO_REMESSADA });
  });
});

describe('o resumo da confirmação (6.273)', () => {
  it('conta serviços, dias, permutas e alterações', async () => {
    const e = await novaEscala();
    await estado(e, 'publicada');
    const a1 = await alocar(e, '2026-11-03');
    await alocar(e, '2026-11-03', noite);
    await alocar(e, '2026-11-04');
    // uma permuta autorizada sobre a primeira alocação, e uma alteração no passado
    const outro = await entrarComo(api, { matricula: '100273-1', nome: 'OUTRO' });
    // a outra ponta da permuta é um serviço do outro militar, em outra escala (não conta nesta)
    const outraEscala = await novaEscala();
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1) on conflict do nothing', [outraEscala, servico]);
    const a4 = await inserir(api.banco, 'alocacao', { militar_id: outro.militarId, escala_id: outraEscala, unidade_id: api.ids.secao, servico_id: servico, turno_id: manha, data: '2026-11-03', origem: 'manual' });
    await api.banco.transacao(async (tx) => {
      const permuta = await inserir(tx, 'permuta', { unidade_id: api.ids.secao, mes: `${MES}-01`, numero: 1, ano: 2026, motivo: 'troca de teste', situacao: 'autorizada', registrada_como: 'gestor' });
      for (const [alocacao, original, novo] of [[a1, outro.militarId, teste.militarId], [a4, teste.militarId, outro.militarId]] as const) {
        await inserir(tx, 'permuta_item', { permuta_id: permuta, alocacao_id: alocacao, militar_original_id: original, militar_novo_id: novo, data: '2026-11-03', servico_id: servico, turno_id: manha });
      }
    });
    await comUsuario(api.banco, usuario, (tx) => registrar(tx, { usuarioId: usuario, unidadeId: api.ids.secao, tipo: 'escala_no_passado', escalaId: e, mes: MES, data: '2026-11-03', antes: null, depois: null, justificativa: 'Trocou por motivo de saúde' }));
    expect(await resumoDaRemessa(api.banco, e, api.ids.secao, MES)).toEqual({ servicos: 3, dias: 2, permutas: 1, alteracoes: 1 });
  });
});
