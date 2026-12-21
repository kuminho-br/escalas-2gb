import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { comUsuario } from '../src/banco/banco.ts';
import { documentoDaEscala } from '../src/documentos/escala-do-mes.ts';
import { documentosDaEscala, guardarDocumento } from '../src/documentos/historico.ts';
import type { BlocoDaFolha, Documento } from '../src/documentos/folha.ts';
import { desfazerRemessa, mudarSeiDaRemessa, remessar } from '../src/escala/remessa.ts';
import { registrar } from '../src/registro.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.273, Task 4: o PDF "Escala executada" (o da escala do mês com a folha final) e o "desatualizado". Cenário fictício (D7): "SD TESTE" e "SD OUTRO" na 1ª SB, em novembro de 2026.
const desenhados: Documento[] = [];
vi.mock('../src/documentos/folha.ts', async (original) => {
  const real = await original<typeof import('../src/documentos/folha.ts')>();
  return { ...real, desenharFolhas: (d: Documento, o?: Parameters<typeof real.desenharFolhas>[1]) => (desenhados.push(d), real.desenharFolhas(d, o)) };
});

let api: ApiDeTeste;
let teste: Pessoa;
let outro: Pessoa;
let usuario: string;
let servico: string;
let manha: string;
const MES = '2026-11';
const DEPOIS = new Date('2026-12-02T12:00:00Z');
let n = 0;
const pausa = () => new Promise((r) => setTimeout(r, 30));

beforeAll(async () => {
  api = await montarApi();
  teste = await entrarComo(api, { matricula: '100274-0', nome: 'TESTE' });
  outro = await entrarComo(api, { matricula: '100274-1', nome: 'OUTRO' });
  usuario = api.usuarios.gestorGb;
  servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto da executada', tipo: 'ordinario', cor: '#2F8F5B' });
  manha = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '16:00' });
}, 600000);
afterAll(async () => {
  await api.fechar();
});

const novaEscala = async () => (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: `Executada ${++n}` })).json()).id as string;
const alocar = async (escala: string, dia: string, quem = teste.militarId) => {
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1) on conflict do nothing', [escala, servico]);
  return inserir(api.banco, 'alocacao', { militar_id: quem, escala_id: escala, unidade_id: api.ids.secao, servico_id: servico, turno_id: manha, data: dia, origem: 'manual' });
};
const publicada = (escala: string) => inserir(api.banco, 'escala_estado', { escala_id: escala, unidade_id: api.ids.secao, mes: `${MES}-01`, estado: 'publicada', mudou_por: usuario });
const remessarEscala = (escala: string) => comUsuario(api.banco, usuario, (tx) => remessar(tx, { escalaId: escala, unidadeId: api.ids.secao, mes: MES, usuarioId: usuario, sei: null, agora: DEPOIS }));
const gerarExecutada = async (escala: string) => {
  desenhados.length = 0;
  const d = await documentoDaEscala(api.banco, usuario, escala, MES, api.ids.secao, DEPOIS, { remessadaEm: DEPOIS.toISOString(), por: '1º SGT FICTICIO' });
  return { d: d!, doc: desenhados.at(-1)! };
};
const tabelaDoMes = (doc: Documento) => doc.blocos.find((b) => b.tipo === 'tabela-do-mes')!;
const folhaFinal = (doc: Documento): BlocoDaFolha | undefined => doc.blocos.find((b) => (b.tipo === 'parte' || b.tipo === 'nota') && b.titulo === 'Permutas e alterações registradas');

describe('o documento da escala executada (6.273)', () => {
  it('tem o título, o mês e a linha da remessa no cabeçalho, e é um PDF', async () => {
    const e = await novaEscala();
    await publicada(e);
    await alocar(e, '2026-11-02');
    await remessarEscala(e);
    const { d, doc } = await gerarExecutada(e);
    expect(d.titulo).toBe('Escala executada');
    expect(new TextDecoder().decode(d.pdf.slice(0, 4))).toBe('%PDF');
    expect(d.previa).toBe(false);
    expect(doc.titulo).toBe('Escala executada');
    expect(doc.subtitulo).toBe('Novembro de 2026');
    expect(doc.cabecalho.estado).toEqual({ previa: false, rotulo: 'Remessada', em: 'em 02/12/2026 por 1º SGT FICTICIO' });
    // só os escalados, sem as vagas vazias
    const linhas = tabelaDoMes(doc).tipo === 'tabela-do-mes' ? (tabelaDoMes(doc) as Extract<BlocoDaFolha, { tipo: 'tabela-do-mes' }>).dias.flatMap((x) => x.turnos.flatMap((t) => t.linhas)) : [];
    expect(linhas.filter((l) => l.nome === 'TESTE')).toHaveLength(1);
    expect(linhas.filter((l) => l.nome === '' && l.funcao !== '')).toEqual([]);
  });

  it('a coluna Serviço (6.285) também vale na executada: liga pelo campo da escala, com o serviço de cada linha', async () => {
    const e = await novaEscala();
    await publicada(e);
    await alocar(e, '2026-11-09');
    await remessarEscala(e);
    const tabela = (doc: Documento) => tabelaDoMes(doc) as Extract<BlocoDaFolha, { tipo: 'tabela-do-mes' }>;
    const ligada = tabela((await gerarExecutada(e)).doc);
    expect(ligada.comServico).toBe(true);
    expect(ligada.dias.flatMap((x) => x.turnos.flatMap((t) => t.linhas)).filter((l) => l.nome === 'TESTE').map((l) => l.servico)).toEqual([expect.any(String)]);
    await api.banco.query('update escala set servico_no_pdf = false where id = $1', [e]);
    expect(tabela((await gerarExecutada(e)).doc).comServico).toBe(false);
  });

  it('a folha final lista a permuta (com o SEI) e a alteração no passado (com a justificativa)', async () => {
    const e = await novaEscala();
    await publicada(e);
    const a1 = await alocar(e, '2026-11-03');
    const outraEscala = await novaEscala();
    const a2 = await alocar(outraEscala, '2026-11-03', outro.militarId);
    await api.banco.transacao(async (tx) => {
      const permuta = await inserir(tx, 'permuta', { unidade_id: api.ids.secao, mes: `${MES}-01`, numero: 7, ano: 2026, motivo: 'troca de teste', situacao: 'autorizada', registrada_como: 'gestor', numero_sei: '123' });
      for (const [alocacao, original, novo] of [[a1, outro.militarId, teste.militarId], [a2, teste.militarId, outro.militarId]] as const) {
        await inserir(tx, 'permuta_item', { permuta_id: permuta, alocacao_id: alocacao, militar_original_id: original, militar_novo_id: novo, data: '2026-11-03', servico_id: servico, turno_id: manha });
      }
    });
    await comUsuario(api.banco, usuario, (tx) => registrar(tx, { usuarioId: usuario, unidadeId: api.ids.secao, tipo: 'escala_no_passado', escalaId: e, mes: MES, data: '2026-11-03', antes: null, depois: null, justificativa: 'Trocou por motivo de saúde' }));
    await remessarEscala(e);
    const { doc } = await gerarExecutada(e);
    const parte = folhaFinal(doc);
    expect(parte?.tipo).toBe('parte');
    const tabelas = parte?.tipo === 'parte' ? parte.tabelas : [];
    expect(tabelas.map((t) => t.titulo)).toEqual(['Permutas', 'Alterações em turnos que já tinham começado']);
    expect(tabelas[0]!.colunas.map((c) => c.titulo)).toEqual(['Data', 'Saiu', 'Entrou', 'SEI']);
    expect(tabelas[0]!.linhas).toEqual([['03/11', 'SD OUTRO', 'SD TESTE', '123']]);
    expect(tabelas[1]!.colunas.map((c) => c.titulo)).toEqual(['Data', 'O que mudou', 'Quem alterou', 'Justificativa']);
    expect(tabelas[1]!.linhas).toHaveLength(1);
    expect(tabelas[1]!.linhas[0]![3]).toBe('Trocou por motivo de saúde');
  });

  it('sem permuta nem alteração, a folha final diz que não há registro', async () => {
    const e = await novaEscala();
    await publicada(e);
    await remessarEscala(e);
    const { doc } = await gerarExecutada(e);
    expect(folhaFinal(doc)).toEqual({ tipo: 'nota', titulo: 'Permutas e alterações registradas', texto: 'Nenhuma permuta nem alteração registrada no mês.', tom: 'neutro' });
  });
});

describe('o histórico e o "desatualizado" (6.273)', () => {
  const guardar = (escala: string, documento: 'escala_publicada' | 'escala_executada', geradoEm: Date) =>
    guardarDocumento(api.banco, { documento, unidadeId: api.ids.secao, escalaId: escala, referencia: `${MES}-01`, previa: false, titulo: documento === 'escala_executada' ? 'Escala executada' : 'Escala', pdf: new Uint8Array([37, 80, 68, 70]), geradoPor: usuario, geradoEm, previas: [] });
  const lista = (escala: string) => documentosDaEscala(api.banco, { escalaId: escala, unidadeId: api.ids.secao, mes: MES });

  it('o histórico da escala lista a executada com o tipo próprio', async () => {
    const e = await novaEscala();
    await publicada(e);
    await guardar(e, 'escala_executada', new Date());
    expect((await lista(e)).map((x) => [x.tipo, x.titulo])).toEqual([['escala_executada', 'Escala executada']]);
  });

  it('remessar, mudar o SEI e desfazer não desatualizam o PDF publicado nem a executada; alterar uma alocação depois, sim', async () => {
    const e = await novaEscala();
    await publicada(e);
    const a = await alocar(e, '2026-11-10');
    // um respiro entre cada passo: a auditoria usa o relógio do banco, e o PDF o do servidor
    await pausa();
    const publicado = await guardar(e, 'escala_publicada', new Date());
    await pausa();
    await remessarEscala(e);
    await pausa();
    const executada = await guardar(e, 'escala_executada', new Date());
    await pausa();
    await comUsuario(api.banco, usuario, (tx) => mudarSeiDaRemessa(tx, { escalaId: e, unidadeId: api.ids.secao, mes: MES, sei: '0000000-00.2026.6.00.0000' }));
    await comUsuario(api.banco, usuario, (tx) => desfazerRemessa(tx, { escalaId: e, unidadeId: api.ids.secao, mes: MES, usuarioId: usuario, justificativa: 'Faltava lançar um turno do dia 31' }));
    const marcas = async () => new Map((await lista(e)).map((x) => [x.id, x.desatualizado]));
    expect(await marcas()).toEqual(new Map([[publicado.id, false], [executada.id, false]]));
    // uma alteração de alocação depois (o administrador) marca os dois
    await comUsuario(api.banco, api.usuarios.admin, (tx) => tx.query('update alocacao set militar_id = $2 where id = $1', [a, outro.militarId]));
    expect(await marcas()).toEqual(new Map([[publicado.id, true], [executada.id, true]]));
  });
});
