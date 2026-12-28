import { somarMeses, type MilitarParaVerVoluntariado, type RegistroDeAlteracao, type VoluntariadoDoMilitar } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { MSG_SO_PARA_VER, quemEdita } from '../src/voluntariado/edicao.ts';
import { militaresParaVer } from '../src/voluntariado/leitura.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.316: quem escala na unidade que trouxe o militar de outra unidade (auxiliar administrativo = escalante, gestor, ou a competência Escalas) edita o voluntariado dele enquanto o vínculo
// estiver aberto (`ate` vazio ou de hoje em diante, inclusive o que começa no futuro). Cenário fictício (D7): o 2º GB com a 1ª SB e a 2ª SB; a "SEC-DE-FORA" fica em outro ramo (grupamento sob a raiz).
// Contas: AUXUM (escalante na 1ª SB), GESTORUM (gestor na 1ª SB), AUXDOIS (escalante na 2ª SB). Matrículas 1036xx-x.
let api: ApiDeTeste;
let sb1: string;
let sb2: string;
let secaoDeFora: string;
let posto: string;
let ativa: string;
let auxUm: Pessoa;
let gestorUm: Pessoa;
let auxDois: Pessoa;
const militar: Record<string, string> = {};
const hoje = hojeRecife();
const atual = hoje.slice(0, 7);
const mes = somarMeses(atual, 1);
let seq = 10;

/** Cria o militar fictício lotado na unidade (desde o dia 1 do mês atual) e, se pedido, com o vínculo externo na unidade dada. */
async function criar(nome: string, lotado: string, ...vinculos: { unidade: string; desde?: string; ate?: string | null }[]) {
  seq++;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `1036${String(seq)}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: lotado, jornada: 'pronto', desde: `${atual}-01`, ate: null, situacao_id: ativa });
  for (const v of vinculos) await inserir(api.banco, 'vinculo_externo', { militar_id: militar[nome], unidade_id: v.unidade, desde: v.desde ?? `${atual}-01`, ate: v.ate ?? null });
}
const frase = (nome: string, destino: string, origem = 'SEC-DE-FORA / GRUPAMENTO FICTÍCIO') => `Você pode editar: o SD ${nome} foi trazido de ${origem} para a escala de ${destino}.`;
const um = (data: string, ...faixas: [string, string][]) => ({ data, faixas: faixas.map(([inicio, fim]) => ({ inicio, fim })) });

beforeAll(async () => {
  api = await montarApi();
  sb1 = api.ids.secao;
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  const outroRamo = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: 'GRUPAMENTO FICTÍCIO', nome: 'Grupamento fictício', mae_id: api.ids.raiz, desde: '2020-01-01' });
  secaoDeFora = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SEC-DE-FORA', nome: 'Seção de fora do 2º GB', mae_id: outroRamo, desde: '2020-01-01' });
  posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  ativa = await situacaoDoMilitar(api.banco, 'Ativa');

  auxUm = await entrarComo(api, { matricula: '103601-1', nome: 'AUXUM', nivel: { papel: 'escalante', unidadeId: sb1 } });
  gestorUm = await entrarComo(api, { matricula: '103602-2', nome: 'GESTORUM', nivel: { papel: 'gestor', unidadeId: sb1 } });
  auxDois = await entrarComo(api, { matricula: '103603-3', nome: 'AUXDOIS', nivel: { papel: 'escalante', unidadeId: sb2 } });

  await criar('TRAZIDO', secaoDeFora, { unidade: sb1 });
  // o `desde` é 30 dias atrás (não o dia 1): no dia 1º, `ate` de ontem ficaria antes do `desde` e o banco recusa
  await criar('ENCERRADO', secaoDeFora, { unidade: sb1, desde: somarDias(hoje, -30), ate: somarDias(hoje, -1) });
  await criar('FUTURO', secaoDeFora, { unidade: sb1, desde: somarDias(hoje, 1) });
  await criar('DUPLO', secaoDeFora, { unidade: sb1 }, { unidade: sb2 });
  // lotado na 2ª SB (sob o 2º GB) e trazido para a 1ª SB: o gestor do 2º GB já edita pela lotação, e a regra antiga decide primeiro
  await criar('DASEGUNDA', sb2, { unidade: sb1 });
});
afterAll(async () => {
  await api.fechar();
});

describe('quemEdita: o externo trazido', () => {
  it('o auxiliar (escalante) da unidade que trouxe edita, com a frase da origem e do destino', async () => {
    expect(await quemEdita(api.banco, auxUm.usuarioId, militar.TRAZIDO!, hoje)).toEqual({ podeEditar: true, motivo: frase('TRAZIDO', '1ª SB') });
  });

  it('o gestor da unidade que trouxe também edita', async () => {
    expect(await quemEdita(api.banco, gestorUm.usuarioId, militar.TRAZIDO!, hoje)).toEqual({ podeEditar: true, motivo: frase('TRAZIDO', '1ª SB') });
  });

  it('Review Focus 2: quem escala só em outra seção do mesmo GB, sem poder sobre a unidade do vínculo, segue só para ver', async () => {
    expect(await quemEdita(api.banco, auxDois.usuarioId, militar.TRAZIDO!, hoje)).toEqual({ podeEditar: false, motivo: MSG_SO_PARA_VER });
  });

  it('Review Focus 1: o vínculo que terminou ontem volta a "só para ver"', async () => {
    expect(await quemEdita(api.banco, auxUm.usuarioId, militar.ENCERRADO!, hoje)).toEqual({ podeEditar: false, motivo: MSG_SO_PARA_VER });
  });

  it('o vínculo que termina hoje ainda vale (o último dia conta)', async () => {
    await api.banco.query('update vinculo_externo set ate = $2::date where militar_id = $1', [militar.ENCERRADO, hoje]);
    expect((await quemEdita(api.banco, auxUm.usuarioId, militar.ENCERRADO!, hoje)).podeEditar).toBe(true);
    await api.banco.query('update vinculo_externo set ate = $2::date where militar_id = $1', [militar.ENCERRADO, somarDias(hoje, -1)]);
  });

  it('o vínculo que começa amanhã já vale (como na lista de externos)', async () => {
    expect(await quemEdita(api.banco, auxUm.usuarioId, militar.FUTURO!, hoje)).toEqual({ podeEditar: true, motivo: frase('FUTURO', '1ª SB') });
  });

  it('Review Focus 3: trazido para duas unidades, basta uma em que a conta escala (a frase nomeia a dela)', async () => {
    expect(await quemEdita(api.banco, auxUm.usuarioId, militar.DUPLO!, hoje)).toEqual({ podeEditar: true, motivo: frase('DUPLO', '1ª SB') });
    expect(await quemEdita(api.banco, auxDois.usuarioId, militar.DUPLO!, hoje)).toEqual({ podeEditar: true, motivo: frase('DUPLO', '2ª SB') });
  });

  it('Review Focus 4: o externo que também é da árvore de quem edita segue a regra antiga (a frase de sempre)', async () => {
    expect(await quemEdita(api.banco, api.usuarios.gestorGb, militar.DASEGUNDA!, hoje)).toEqual({ podeEditar: true, motivo: 'Você pode editar: o SD DASEGUNDA é da sua seção.' });
    // quem escala na 1ª SB passa a editar pelo vínculo; quem escala na 2ª SB, pela lotação
    expect(await quemEdita(api.banco, auxUm.usuarioId, militar.DASEGUNDA!, hoje)).toEqual({ podeEditar: true, motivo: frase('DASEGUNDA', '1ª SB', '2ª SB / 2º GB') });
    expect((await quemEdita(api.banco, auxDois.usuarioId, militar.DASEGUNDA!, hoje)).motivo).toBe('Você pode editar: o SD DASEGUNDA é da sua seção.');
  });

  it('o próprio militar e quem não tem nível nenhum seguem como sempre', async () => {
    expect((await quemEdita(api.banco, api.usuarios.semPapel, militar.TRAZIDO!, hoje)).podeEditar).toBe(false);
    const conta = await entrarComo(api, { matricula: '103604-4', nome: 'PROPRIO' });
    expect(await quemEdita(api.banco, conta.usuarioId, conta.militarId, hoje)).toEqual({ podeEditar: true, motivo: null });
  });
});

describe('pela rota', () => {
  const rota = (nome: string, m = mes) => `/api/militares/${militar[nome]}/voluntariado/${m}`;

  it('a leitura traz podeEditar e a frase para o auxiliar que trouxe, e só para ver para o outro', async () => {
    const ele = (await (await auxUm.pedir('GET', rota('TRAZIDO'))).json()) as VoluntariadoDoMilitar;
    expect(ele).toMatchObject({ podeEditar: true, motivoDaEdicao: frase('TRAZIDO', '1ª SB') });
    const outro = (await (await auxDois.pedir('GET', rota('TRAZIDO'))).json()) as VoluntariadoDoMilitar;
    expect(outro).toMatchObject({ podeEditar: false, motivoDaEdicao: MSG_SO_PARA_VER });
  });

  it('o PATCH do auxiliar que trouxe grava (200) e o registro sai com o nome dele', async () => {
    const r = await auxUm.pedir('PATCH', rota('TRAZIDO'), { dias: [um(`${mes}-07`, ['08:00', '16:00'])] });
    expect(r.status).toBe(200);
    expect(((await r.json()) as VoluntariadoDoMilitar).faixas).toEqual([{ data: `${mes}-07`, inicio: '08:00', fim: '16:00' }]);
    const registro = (await (await auxUm.pedir('GET', `${rota('TRAZIDO')}/registro`)).json()) as RegistroDeAlteracao[];
    expect(registro[0]).toMatchObject({ tipo: 'voluntariado_corrigido', por: { patente: 'SD', nomeGuerra: 'AUXUM' } });
  });

  it('o PATCH do auxiliar de outra seção é recusado (403) com a frase de só para ver, e nada é gravado', async () => {
    const r = await auxDois.pedir('PATCH', rota('TRAZIDO'), { dias: [um(`${mes}-08`, ['08:00', '16:00'])] });
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ erro: MSG_SO_PARA_VER });
    const lido = (await (await auxUm.pedir('GET', rota('TRAZIDO'))).json()) as VoluntariadoDoMilitar;
    expect(lido.faixas.map((f) => f.data)).toEqual([`${mes}-07`]);
  });

  it('Review Focus 1: o PATCH com o vínculo terminado responde 403', async () => {
    const r = await auxUm.pedir('PATCH', rota('ENCERRADO'), { dias: [um(`${mes}-07`, ['08:00', '16:00'])] });
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ erro: MSG_SO_PARA_VER });
  });

  it('Review Focus 5: "Ver o voluntariado de" mostra o externo trazido como editável para quem o trouxe', async () => {
    const lista = (await (await auxUm.pedir('GET', '/api/voluntariado/militares?texto=TRAZIDO')).json()) as MilitarParaVerVoluntariado[];
    expect(lista.find((m) => m.militarId === militar.TRAZIDO)).toMatchObject({ podeEditar: true });
    const direto = await militaresParaVer(api.banco, auxDois.usuarioId, 'TRAZIDO', hoje);
    expect(direto.find((m) => m.militarId === militar.TRAZIDO)).toMatchObject({ podeEditar: false });
  });
});
