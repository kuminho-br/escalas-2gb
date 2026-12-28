import { mesPorExtenso, nomeDoMes, somarMeses, type FichaMilitar, type MeuVoluntariado, type MilitarParaVerVoluntariado, type RegistroDeAlteracao, type ServicoNoVoluntariado, type VoluntariadoDoMilitar } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { podeNoAssunto } from '../src/acesso.ts';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { janelaDeEdicao, mensagemSemJanela, quemEdita } from '../src/voluntariado/edicao.ts';
import { lembreteDoVoluntariado, servicosDoMilitarNoMes, servicosEmRascunhoNoMes } from '../src/voluntariado/leitura.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.186: o voluntariado sem coleta. Cenário fictício (D7): a 1ª SB (o escalante do `montarApi`) e uma seção de fora, no mesmo grupamento. O MILITAR é da 1ª SB e o DEFORA da outra;
// o AVULSO não tem nível de acesso nenhum. Os serviços são postos direto no banco, em escalas com a prévia lançada nos meses usados (no voluntariado o serviço só existe a partir da prévia); `rascunho` é uma escala sem prévia.
let api: ApiDeTeste;
let outra: string;
let militar: Pessoa;
let deFora: Pessoa;
let avulso: Pessoa;
let escala: string;
let escalaDeFora: string;
let rascunho: string;
const hoje = hojeRecife();
const atual = hoje.slice(0, 7);
const mes = somarMeses(atual, 1);
const dia = (n: number, m = mes) => `${m}-${String(n).padStart(2, '0')}`;
type Turno = { servico: string; turno: string };
let pronto: Turno;
let pjes: Turno;
let tarde: Turno;
let saldo: Turno;
let pjesDeFora: Turno;
let expediente: Turno;

async function servico(nome: string, inicio: string, fim: string, o: { unidade?: string; considera?: boolean; semEscala?: boolean; cor?: string; escala?: string } = {}): Promise<Turno> {
  const id = await inserir(api.banco, 'servico', {
    unidade_id: o.unidade ?? api.ids.secao, nome, tipo: o.considera ? 'pjes' : 'ordinario', cor: o.cor ?? '#2F8F5B', considera_voluntariado: o.considera ?? false, sem_escala: o.semEscala ?? false,
  });
  const turno = await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio, fim });
  if (!o.semEscala) await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, (select count(*) from escala_servico where escala_id = $1) + 1)', [o.escala ?? escala, id]);
  return { servico: id, turno };
}
const escalar = (militarId: string, t: Turno, data: string, escalaId: string | null = escala) =>
  inserir(api.banco, 'alocacao', { militar_id: militarId, escala_id: escalaId, servico_id: t.servico, turno_id: t.turno, data, origem: 'manual' });
const marcar = (militarId: string, data: string, inicio: number, fim: number) =>
  api.banco.query("insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem) values ($1, $2, $3, $4, 'militar')", [militarId, data, inicio * 60, fim * 60]);
const lotar = (militarId: string, unidadeId: string) => inserir(api.banco, 'rastreio', { militar_id: militarId, unidade_id: unidadeId, jornada: 'pronto', desde: `${atual}-01` });
const so = (lista: ServicoNoVoluntariado[]) => lista.map((s) => `${s.data} ${s.inicio}-${s.fim} ${s.rotulo}`);

beforeAll(async () => {
  api = await montarApi();
  outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SEC-FORA', nome: 'Seção de fora', mae_id: api.ids.gb, desde: '2026-01-01' });
  const novaEscala = async (unidade: string, nome: string) => ((await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome })).json()) as { id: string }).id;
  escala = await novaEscala(api.ids.secao, 'Ordinário');
  escalaDeFora = await novaEscala(outra, 'Ordinário de fora');
  rascunho = await novaEscala(api.ids.secao, 'Em rascunho');
  // a prévia vem antes das alocações: o gatilho da alocação já as conta
  for (const [e, unidade_id] of [[escala, api.ids.secao], [escalaDeFora, outra]] as const) {
    for (const n of [-1, 0, 1, 2]) await inserir(api.banco, 'escala_estado', { escala_id: e, unidade_id, mes: `${somarMeses(atual, n)}-01`, estado: 'previa' });
  }
  pronto = await servico('Pronto', '08:00', '08:00', { cor: '#B5482A' });
  pjes = await servico('PJES', '16:00', '00:00', { considera: true });
  tarde = await servico('Guarda', '08:30', '12:00');
  saldo = await servico('Saldo', '20:00', '02:00');
  pjesDeFora = await servico('PJES de fora', '08:00', '16:00', { unidade: outra, considera: true, escala: escalaDeFora });
  expediente = await servico('Administrativo', '08:00', '14:00', { semEscala: true });
  militar = await entrarComo(api, { matricula: '107101-1', nome: 'FONSECA' });
  await lotar(militar.militarId, api.ids.secao);
  deFora = await entrarComo(api, { matricula: '107102-2', nome: 'LEMOS' });
  await lotar(deFora.militarId, outra);
  avulso = await entrarComo(api, { matricula: '107103-3', nome: 'AVULSO' });
  await lotar(avulso.militarId, api.ids.secao);
});
afterAll(async () => {
  await api.fechar();
});

describe('os serviços do militar no mês', () => {
  it('o Pronto 8h às 8h no dia 15 dá duas entradas: o dia 15 e o dia 16', async () => {
    await escalar(militar.militarId, pronto, dia(15));
    const lista = await servicosDoMilitarNoMes(api.banco, militar.militarId, mes);
    expect(lista).toEqual([
      { data: dia(15), inicio: '08:00', fim: '24:00', servico: 'Pronto', cor: '#B5482A', rotulo: 'Pronto 8h às 8h', consideraVoluntariado: false },
      { data: dia(16), inicio: '00:00', fim: '08:00', servico: 'Pronto', cor: '#B5482A', rotulo: 'Pronto até 8h', consideraVoluntariado: false },
    ]);
  });

  it('a alocação de outra unidade (como externo) e a de expediente, sem escala, aparecem, e a de escala em rascunho não; a meia-noite em ponto não passa para o dia seguinte', async () => {
    await escalar(militar.militarId, pjes, dia(3));
    await escalar(militar.militarId, pjesDeFora, dia(4), escalaDeFora);
    await escalar(militar.militarId, expediente, dia(5), null);
    await escalar(militar.militarId, tarde, dia(5));
    const escondido = await servico('Em montagem', '08:00', '12:00', { escala: rascunho });
    await escalar(militar.militarId, escondido, dia(6), rascunho);
    const lista = await servicosDoMilitarNoMes(api.banco, militar.militarId, mes);
    expect(so(lista).filter((x) => x < dia(10))).toEqual([
      `${dia(3)} 16:00-24:00 PJES 16h às 24h`,
      `${dia(4)} 08:00-16:00 PJES de fora 8h às 16h`,
      `${dia(5)} 08:00-14:00 Administrativo 8h às 14h`,
      `${dia(5)} 08:30-12:00 Guarda 8h30 às 12h`,
    ]);
    expect(lista.find((s) => s.data === dia(3))!.consideraVoluntariado).toBe(true);
  });

  it('o recorte no mês: o serviço do último dia do mês anterior entra no dia 1; o do último dia deste mês não sai do mês', async () => {
    const ultimoDeHoje = somarDias(dia(1), -1);
    const ultimo = somarDias(dia(1, somarMeses(mes, 1)), -1);
    await escalar(avulso.militarId, saldo, ultimoDeHoje);
    await escalar(avulso.militarId, saldo, ultimo);
    expect(so(await servicosDoMilitarNoMes(api.banco, avulso.militarId, mes))).toEqual([`${dia(1)} 00:00-02:00 Saldo até 2h`, `${ultimo} 20:00-24:00 Saldo 20h às 2h`]);
  });
});

describe('a janela de edição', () => {
  it('de hoje ao fim do mês seguinte; o passado e o depois não têm janela (13/12/2026)', () => {
    expect(janelaDeEdicao('2026-12', '2026-12-13')).toEqual({ de: '2026-12-13', ate: '2026-12-31' });
    expect(janelaDeEdicao('2027-01', '2026-12-13')).toEqual({ de: '2027-01-01', ate: '2027-01-31' });
    expect(janelaDeEdicao('2027-02', '2026-12-13')).toBeNull();
    expect(janelaDeEdicao('2026-11', '2026-12-13')).toBeNull();
  });

  it('o motivo do mês sem janela', () => {
    expect(mensagemSemJanela('2026-11', '2026-12-13')).toBe('Novembro já passou: fica só para ver.');
    expect(mensagemSemJanela('2027-02', '2026-12-13')).toBe('Fevereiro ainda não dá para marcar. Abre em 1º de janeiro.');
  });
});

describe('quem edita', () => {
  const confere = async (usuarioId: string, militarId: string, podeEditar: boolean, motivo: string | null) => {
    expect(await quemEdita(api.banco, usuarioId, militarId, hoje)).toEqual({ podeEditar, motivo });
  };

  it('o próprio militar edita, sem linha de motivo', async () => {
    await confere(militar.usuarioId, militar.militarId, true, null);
  });

  it('pela hierarquia: quem tem nível na seção dele ou acima; o administrador sempre', async () => {
    const motivo = 'Você pode editar: o SD FONSECA é da sua seção.';
    for (const u of [api.usuarios.escalante, api.usuarios.gestorGb, api.usuarios.admin]) {
      await confere(u, militar.militarId, true, motivo);
      expect(await podeNoAssunto(api.banco, u, 'escalas', { militarId: militar.militarId }, hoje)).toBe(true);
    }
  });

  it('sem poder: só para ver, igual ao que o `podeNoAssunto` diz', async () => {
    const motivo = 'Só para ver: quem edita é ele ou quem cuida das escalas dele.';
    for (const [u, m] of [[avulso.usuarioId, militar.militarId], [api.usuarios.escalante, deFora.militarId]] as const) {
      await confere(u, m, false, motivo);
      expect(await podeNoAssunto(api.banco, u, 'escalas', { militarId: m }, hoje)).toBe(false);
    }
  });

  it('pela competência Escalas da unidade de quem edita sobre a seção de fora', async () => {
    const competencia = await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: outra, inclui_abaixo: true, desde: '2026-01-01' });
    await confere(api.usuarios.escalante, deFora.militarId, true, 'Você pode editar: a 1ª SB escala o SD LEMOS, que é de outra seção.');
    expect(await podeNoAssunto(api.banco, api.usuarios.escalante, 'escalas', { militarId: deFora.militarId }, hoje)).toBe(true);
    await api.banco.query('delete from competencia where id = $1', [competencia]);
    await confere(api.usuarios.escalante, deFora.militarId, false, 'Só para ver: quem edita é ele ou quem cuida das escalas dele.');
  });
});

describe('a leitura de um militar', () => {
  it('é de toda conta com sessão: quem não tem nível lê, sem poder editar, com os serviços, a janela e o militar', async () => {
    const r = await avulso.pedir('GET', `/api/militares/${militar.militarId}/voluntariado/${mes}`);
    expect(r.status).toBe(200);
    const v = (await r.json()) as VoluntariadoDoMilitar;
    expect(v).toMatchObject({
      podeEditar: false,
      motivoDaEdicao: 'Só para ver: quem edita é ele ou quem cuida das escalas dele.',
      editavel: { de: dia(1), ate: somarDias(dia(1, somarMeses(mes, 1)), -1) },
      militar: { posto: 'SD', nomeGuerra: 'FONSECA', matricula: '107101-1', lotacao: '1ª SB / 2º GB' },
    });
    expect(so(v.servicos)).toContain(`${dia(16)} 00:00-08:00 Pronto até 8h`);
    const semSessao = await api.app.request(`http://localhost:8787/api/militares/${militar.militarId}/voluntariado/${mes}`, { headers: { Origin: 'http://localhost:8787' } });
    expect(semSessao.status).toBe(401);
  });

  it('o militar que não existe é 404', async () => {
    expect((await avulso.pedir('GET', `/api/militares/00000000-0000-4000-8000-000000000000/voluntariado/${mes}`)).status).toBe(404);
  });

  it('a ficha do militar traz os mesmos campos, inclusive sem seção no mês', async () => {
    const v = (await (await api.pedir('escalante', 'GET', `/api/militares/${militar.militarId}/voluntariado?mes=${mes}`)).json()) as VoluntariadoDoMilitar;
    expect(v).toMatchObject({ podeEditar: true, motivoDaEdicao: 'Você pode editar: o SD FONSECA é da sua seção.', militar: { nomeGuerra: 'FONSECA', lotacao: '1ª SB / 2º GB' } });
    expect(v.servicos.length).toBeGreaterThan(0);
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const semSecao = await inserir(api.banco, 'militar', { matricula: '107104-4', posto_grad_id: posto, nome_guerra: 'SEMSECAO' });
    const s = (await (await api.pedir('admin', 'GET', `/api/militares/${semSecao}/voluntariado?mes=${mes}`)).json()) as VoluntariadoDoMilitar;
    expect(s).toEqual({
      militarId: semSecao, mes, faixas: [], marcacoes: [], doMesAnterior: [], blocos: [], folgas: null, servicos: [], servicosEmRascunho: [],
      editavel: { de: dia(1), ate: somarDias(dia(1, somarMeses(mes, 1)), -1) }, podeEditar: true, motivoDaEdicao: 'Você pode editar: o SD SEMSECAO é da sua seção.',
      militar: { posto: 'SD', nomeGuerra: 'SEMSECAO', matricula: '107104-4', lotacao: '' },
    });
    const ficha = (await (await api.pedir('escalante', 'GET', `/api/militares/${militar.militarId}`)).json()) as FichaMilitar;
    expect(ficha.matricula).toBe('107101-1');
  });
});

describe('o Meu voluntariado sem coleta', () => {
  const meu = async (m: string): Promise<MeuVoluntariado> => (await militar.pedir('GET', `/api/eu/voluntariado/${m}`)).json();

  it('o mês de hoje e o seguinte se marcam, sem abrir nada', async () => {
    const v = await meu(atual);
    expect(v).toMatchObject({ podeMarcar: true, motivo: null, podeEditar: true, motivoDaEdicao: null, editavel: { de: hoje }, lotacao: '1ª SB / 2º GB' });
    expect(await meu(mes)).toMatchObject({ podeMarcar: true, motivo: null });
  });

  it('o mês que passou e o depois do seguinte são só para ver, com o motivo', async () => {
    const passado = somarMeses(atual, -1);
    const depois = somarMeses(atual, 2);
    const maiuscula = (t: string) => t[0]!.toUpperCase() + t.slice(1);
    expect(await meu(passado)).toMatchObject({ podeMarcar: false, editavel: null, motivo: `${maiuscula(nomeDoMes(passado))} já passou: fica só para ver.` });
    expect(await meu(depois)).toMatchObject({ podeMarcar: false, editavel: null, motivo: `${maiuscula(nomeDoMes(depois))} ainda não dá para marcar. Abre em 1º de ${nomeDoMes(mes)}.` });
  });

  it('as marcas continuam como antes, com os serviços do mês ao lado', async () => {
    await marcar(militar.militarId, dia(20), 8, 16);
    const v = await meu(mes);
    expect(v.faixas).toEqual([{ data: dia(20), inicio: '08:00', fim: '16:00' }]);
    expect(v.servicos.length).toBeGreaterThan(0);
  });
});

describe('gravar só os dias que mudaram', () => {
  let alvo: Pessoa;
  const f = (inicio: string, fim: string) => ({ inicio, fim });
  const d = (n: number, ...faixas: { inicio: string; fim: string }[]) => ({ data: dia(n), faixas });
  const doAlvo = (quem: 'escalante' | 'admin' | 'semPapel', dias: unknown, m = mes) => api.pedir(quem, 'PATCH', `/api/militares/${alvo.militarId}/voluntariado/${m}`, { dias });
  const meus = (dias: unknown, m = mes) => alvo.pedir('PATCH', `/api/eu/voluntariado/${m}`, { dias });
  const doDia = async (n: number) => ((await (await alvo.pedir('GET', `/api/eu/voluntariado/${mes}`)).json()) as MeuVoluntariado).faixas.filter((x) => x.data === dia(n)).map((x) => `${x.inicio}-${x.fim}`);
  const registro = async (quem: Pessoa = alvo): Promise<RegistroDeAlteracao[]> => (await quem.pedir('GET', `/api/militares/${alvo.militarId}/voluntariado/${mes}/registro`)).json();
  const linhasDoDia = async (n: number) => (await registro()).filter((l) => l.data === dia(n));
  const erroDe = async (r: Response, status: number) => {
    expect(r.status).toBe(status);
    return ((await r.json()) as { erro: string }).erro;
  };
  const maiuscula = (t: string) => t[0]!.toUpperCase() + t.slice(1);

  beforeAll(async () => {
    alvo = await entrarComo(api, { matricula: '107111-1', nome: 'ALVO' });
    await lotar(alvo.militarId, api.ids.secao);
  });

  it('o de outro com a situação que não permite escala no mês é recusado com a frase que fala dele; o de outra seção, ativo, grava (6.191; 6.194, Review Focus 4)', async () => {
    const parado = await entrarComo(api, { matricula: '107113-3', nome: 'PARADO' });
    await inserir(api.banco, 'rastreio', { militar_id: parado.militarId, unidade_id: api.ids.secao, jornada: 'pronto', desde: `${atual}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Desativado') });
    const dele = () => api.pedir('escalante', 'PATCH', `/api/militares/${parado.militarId}/voluntariado/${mes}`, { dias: [d(9, f('08:00', '16:00'))] });
    expect(await erroDe(await dele(), 409)).toBe(`A situação de SD PARADO em ${mesPorExtenso(mes)} não permite escala. Fale com quem cuida do cadastro dele.`);
    // o próprio, pelo mesmo caminho, é recusado com a frase que fala dele mesmo
    expect(await erroDe(await parado.pedir('PATCH', `/api/militares/${parado.militarId}/voluntariado/${mes}`, { dias: [d(9, f('08:00', '16:00'))] }), 409)).toBe(`A sua situação em ${mesPorExtenso(mes)} não permite escala. Fale com quem cuida do seu cadastro.`);
    expect((await api.banco.query('select 1 from disponibilidade where militar_id = $1', [parado.militarId])).rows).toEqual([]);
    // o de outra seção, ativo, que a conta alcança, grava
    expect((await api.pedir('admin', 'PATCH', `/api/militares/${deFora.militarId}/voluntariado/${mes}`, { dias: [d(9, f('08:00', '16:00'))] })).status).toBe(200);
    // a lotação não é conferida: quem já não estará em seção nenhuma no mês também grava
    const saindo = await entrarComo(api, { matricula: '107114-4', nome: 'SAINDO' });
    await inserir(api.banco, 'rastreio', { militar_id: saindo.militarId, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-01-01', ate: somarDias(`${mes}-01`, -1) });
    expect((await api.pedir('escalante', 'PATCH', `/api/militares/${saindo.militarId}/voluntariado/${mes}`, { dias: [d(9, f('08:00', '16:00'))] })).status).toBe(200);
  });

  it('o militar grava um dia e o escalante outro, um depois do outro, e os dois ficam (Review Focus 4)', async () => {
    const dele = await meus([d(20, f('08:00', '12:00'), f('12:00', '16:00'))]);
    expect(dele.status).toBe(200);
    // as faixas que se tocam viram uma, e a resposta é o Meu voluntariado gravado
    expect(await dele.json()).toMatchObject({ militarId: alvo.militarId, podeMarcar: true, faixas: [{ data: dia(20), inicio: '08:00', fim: '16:00' }] });
    const doEscalante = await doAlvo('escalante', [d(21, f('16:00', '24:00'))]);
    expect(doEscalante.status).toBe(200);
    expect(await doEscalante.json()).toMatchObject({ militarId: alvo.militarId, podeEditar: true, faixas: [{ data: dia(20) }, { data: dia(21) }] });
    expect(await doDia(20)).toEqual(['08:00-16:00']);
    expect(await doDia(21)).toEqual(['16:00-24:00']);
    const origens = (await api.banco.query<{ v: string }>("select distinct to_char(data, 'DD') || ' ' || origem as v from disponibilidade where militar_id = $1 order by 1", [alvo.militarId])).rows.map((x) => x.v);
    expect(origens).toEqual(['20 militar', '21 manual']);
    expect((await api.banco.query<{ pelo_militar: boolean }>('select pelo_militar from voluntariado_lancamento where militar_id = $1 and mes = $2::date', [alvo.militarId, `${mes}-01`])).rows).toEqual([{ pelo_militar: true }]);
  });

  it('lista vazia apaga o dia, e só ele', async () => {
    await meus([d(8, f('08:00', '12:00')), d(9, f('08:00', '12:00'))]);
    expect((await meus([d(8)])).status).toBe(200);
    expect(await doDia(8)).toEqual([]);
    expect(await doDia(9)).toEqual(['08:00-12:00']);
  });

  it('dia que passou não muda (409), o mês depois do seguinte ainda não (409), e o dia de outro mês é recusado (400)', async () => {
    const ontem = somarDias(hoje, -1);
    expect(await erroDe(await meus([{ data: ontem, faixas: [f('08:00', '12:00')] }], ontem.slice(0, 7)), 409)).toBe('Dia que passou não muda.');
    expect(await erroDe(await doAlvo('escalante', [{ data: ontem, faixas: [] }], ontem.slice(0, 7)), 409)).toBe('Dia que passou não muda.');
    const depois = somarMeses(atual, 2);
    const aindaNao = `${maiuscula(nomeDoMes(depois))} ainda não dá para marcar. Abre em 1º de ${nomeDoMes(mes)}.`;
    expect(await erroDe(await meus([{ data: `${depois}-01`, faixas: [] }], depois), 409)).toBe(aindaNao);
    expect(await erroDe(await doAlvo('escalante', [{ data: `${depois}-01`, faixas: [] }], depois), 409)).toBe(aindaNao);
    for (const r of [await meus([d(9), { data: `${depois}-01`, faixas: [] }]), await doAlvo('escalante', [d(9), { data: `${depois}-01`, faixas: [] }])]) {
      expect(r.status).toBe(400);
      expect(((await r.json()) as { campos: Record<string, string> }).campos).toEqual({ 'dias.1': `Use um dia de ${mesPorExtenso(mes)}.` });
    }
    expect((await meus([])).status).toBe(400);
    expect(await doDia(9)).toEqual(['08:00-12:00']);
  });

  it('quem não pode editar recebe 403, antes de qualquer outra recusa', async () => {
    const ontem = somarDias(hoje, -1);
    const texto = 'Só para ver: quem edita é ele ou quem cuida das escalas dele.';
    expect(await erroDe(await doAlvo('semPapel', [d(9, f('08:00', '16:00'))]), 403)).toBe(texto);
    expect(await erroDe(await doAlvo('semPapel', [{ data: ontem, faixas: [] }], ontem.slice(0, 7)), 403)).toBe(texto);
    expect(await doDia(9)).toEqual(['08:00-12:00']);
  });

  it('marcar por cima de um serviço que não considera é 409, com o texto de quem grava, nos dois dias dele; fora do horário dele pode', async () => {
    await escalar(alvo.militarId, pronto, dia(10));
    expect(await erroDe(await meus([d(10, f('04:00', '09:00'))]), 409)).toBe('Você já está escalado: Pronto 8h às 8h. Este horário não se marca.');
    expect(await erroDe(await doAlvo('escalante', [d(10, f('20:00', '24:00'))]), 409)).toBe('Escalado em Pronto 8h às 8h: tire o serviço antes.');
    expect(await erroDe(await meus([d(11, f('07:00', '10:00'))]), 409)).toBe('Você já está escalado: Pronto até 8h. Este horário não se marca.');
    // um dia recusado derruba a gravação inteira
    expect(await erroDe(await meus([d(12, f('08:00', '12:00')), d(11, f('00:00', '01:00'))]), 409)).toContain('Pronto até 8h');
    expect(await doDia(12)).toEqual([]);
    expect((await meus([d(10, f('00:00', '08:00')), d(11, f('08:00', '24:00'))])).status).toBe(200);
  });

  it('a marca que já estava sob um serviço que não considera (de antes dele) pode ficar ou sair; o que não entra é marca nova', async () => {
    await escalar(alvo.militarId, pronto, dia(13));
    await marcar(alvo.militarId, dia(13), 8, 12);
    expect((await meus([d(13, f('00:00', '02:00'), f('08:00', '12:00'))])).status).toBe(200);
    expect((await meus([d(13, f('08:00', '13:00'))])).status).toBe(409);
    expect((await meus([d(13)])).status).toBe(200);
  });

  it('no serviço que considera, a marca fica travada: nem se tira nem se põe; o resto do dia muda', async () => {
    await marcar(alvo.militarId, dia(23), 16, 24);
    await escalar(alvo.militarId, pjes, dia(23));
    const dele = 'Você está escalado em PJES 16h às 24h: a marca fica enquanto o serviço existir.';
    const doOutro = 'Escalado em PJES 16h às 24h: tire o serviço antes.';
    expect(await erroDe(await meus([d(23)]), 409)).toBe(dele);
    expect(await erroDe(await meus([d(23, f('16:00', '20:00'))]), 409)).toBe(dele);
    expect(await erroDe(await doAlvo('escalante', [d(23)]), 409)).toBe(doOutro);
    // escalado sem ter marcado: não se marca
    await escalar(alvo.militarId, pjes, dia(24));
    expect(await erroDe(await meus([d(24, f('18:00', '19:00'))]), 409)).toBe(dele);
    expect((await meus([d(23, f('08:00', '12:00'), f('16:00', '24:00'))])).status).toBe(200);
    expect(await doDia(23)).toEqual(['08:00-12:00', '16:00-24:00']);
  });

  it('dois serviços no mesmo dia: o que não considera apaga só a parte dele, e a marca do que considera segue travada (Review Focus 3)', async () => {
    await marcar(alvo.militarId, dia(25), 8, 24);
    await escalar(alvo.militarId, pjes, dia(25));
    await escalar(alvo.militarId, tarde, dia(25));
    expect(await doDia(25)).toEqual(['08:00-08:30', '12:00-24:00']);
    expect(await erroDe(await meus([d(25, f('08:00', '08:30'), f('12:00', '16:00'))]), 409)).toContain('PJES 16h às 24h');
    expect(await erroDe(await meus([d(25, f('08:00', '09:00'), f('12:00', '24:00'))]), 409)).toContain('Guarda 8h30 às 12h');
  });

  it('o que outra pessoa muda entra nas Correções, uma linha por dia que mudou de verdade, com a frase; o que o militar muda não entra', async () => {
    await meus([d(26, f('08:00', '12:00'))]);
    const antes = (await registro()).length;
    const r = await doAlvo('escalante', [d(26, f('16:00', '24:00')), d(27, f('08:00', '16:00')), d(20, f('08:00', '16:00'))]);
    expect(r.status).toBe(200);
    expect((await registro()).length).toBe(antes + 2);
    expect(await linhasDoDia(26)).toEqual([
      expect.objectContaining({ tipo: 'voluntariado_corrigido', por: { patente: 'SD', nomeGuerra: 'ESCALANTE' }, texto: 'Dia 26: marcou das 16h às 24h; tirou a marca das 8h às 12h.', antes: [{ data: dia(26), inicio: '08:00', fim: '12:00' }], depois: [{ data: dia(26), inicio: '16:00', fim: '24:00' }] }),
    ]);
    expect((await linhasDoDia(27))[0]!.texto).toBe('Dia 27: marcou das 8h às 16h.');
    expect(await linhasDoDia(20)).toEqual([]);
    await doAlvo('escalante', [d(27)]);
    expect((await linhasDoDia(27))[0]!.texto).toBe('Dia 27: tirou a marca das 8h às 16h.');
    // nada do que o próprio militar gravou nesta suíte virou linha
    expect((await registro()).every((l) => l.por?.nomeGuerra !== 'ALVO')).toBe(true);
    // a lista do mês (a Confecção) conta as correções do militar
    const corrigidas = (await registro()).filter((l) => l.tipo === 'voluntariado_corrigido').length;
    expect(corrigidas).toBeGreaterThan(1);
    const lista = (await (await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/voluntariado/${mes}`)).json()) as { militares: { militarId: string; correcoes: number }[] };
    expect(lista.militares.find((m) => m.militarId === alvo.militarId)!.correcoes).toBe(corrigidas);
  });

  it('o que o serviço apagou também aparece nas Correções, sem autor quando não houve sessão, e toda conta lê', async () => {
    await marcar(alvo.militarId, dia(28), 8, 12);
    await marcar(alvo.militarId, dia(28), 14, 24);
    await escalar(alvo.militarId, pronto, dia(28));
    const [linha] = (await registro(avulso)).filter((l) => l.data === dia(28));
    expect(linha).toMatchObject({ tipo: 'voluntariado_apagado', por: null, texto: `Dia 28: o Pronto 8h às 8h ocupou o horário e apagou a marca das 8h às 12h e das 14h às 24h.` });
  });
});

describe('o registro do voluntariado', () => {
  it('é de toda conta com sessão: quem não tem nível nenhum lê o de outro militar (200); o militar que não existe é 404; sem sessão, 401', async () => {
    expect((await avulso.pedir('GET', `/api/militares/${deFora.militarId}/voluntariado/${mes}/registro`)).status).toBe(200);
    expect((await avulso.pedir('GET', `/api/militares/00000000-0000-4000-8000-000000000000/voluntariado/${mes}/registro`)).status).toBe(404);
    const semSessao = await api.app.request(`http://localhost:8787/api/militares/${deFora.militarId}/voluntariado/${mes}/registro`, { headers: { Origin: 'http://localhost:8787' } });
    expect(semSessao.status).toBe(401);
  });
});

describe('a busca "Ver o voluntariado de"', () => {
  const MSG = 'Digite pelo menos 3 letras ou escolha uma unidade.';
  const achar = (quem: Pessoa, texto: string) => quem.pedir('GET', `/api/voluntariado/militares?texto=${encodeURIComponent(texto)}`);

  it('pede pelo menos 3 letras ou a matrícula, e sessão', async () => {
    for (const texto of ['', 'fo', '  le  ']) {
      const r = await achar(avulso, texto);
      expect(r.status).toBe(400);
      expect(((await r.json()) as { erro: string }).erro).toBe(MSG);
    }
    const semSessao = await api.app.request('http://localhost:8787/api/voluntariado/militares?texto=fonseca', { headers: { Origin: 'http://localhost:8787' } });
    expect(semSessao.status).toBe(401);
  });

  it('acha por nome ou matrícula e diz quem a conta pode editar, igual ao `quemEdita`', async () => {
    const escalante = (quem: string) => api.pedir('escalante', 'GET', `/api/voluntariado/militares?texto=${quem}`);
    expect(await (await escalante('fonseca')).json()).toEqual([{ militarId: militar.militarId, posto: 'SD', nomeGuerra: 'FONSECA', matricula: '107101-1', lotacao: '1ª SB / 2º GB', podeEditar: true }]);
    expect(await (await escalante('107102')).json()).toEqual([{ militarId: deFora.militarId, posto: 'SD', nomeGuerra: 'LEMOS', matricula: '107102-2', lotacao: 'SEC-FORA / 2º GB', podeEditar: false }]);
    expect(((await (await achar(avulso, 'fonseca')).json()) as MilitarParaVerVoluntariado[])[0]).toMatchObject({ militarId: militar.militarId, podeEditar: false });
    expect(((await (await achar(avulso, 'avulso')).json()) as MilitarParaVerVoluntariado[])[0]).toMatchObject({ militarId: avulso.militarId, podeEditar: true });
    expect(await (await achar(avulso, 'ninguem com esse nome')).json()).toEqual([]);
  });

  it('traz até 20, só de quem tem o voluntariado para abrir (já teve alguma lotação)', async () => {
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    for (let i = 0; i < 23; i++) {
      const id = await inserir(api.banco, 'militar', { matricula: `108${String(100 + i)}-${i % 10}`, posto_grad_id: posto, nome_guerra: `MUITOS${String(i).padStart(2, '0')}` });
      // os dois primeiros da ordem não têm lotação nenhuma
      if (i >= 2) await lotar(id, api.ids.secao);
    }
    const lista = (await (await achar(avulso, 'muitos')).json()) as MilitarParaVerVoluntariado[];
    expect(lista.map((m) => m.nomeGuerra)).toEqual(Array.from({ length: 20 }, (_, i) => `MUITOS${String(i + 2).padStart(2, '0')}`));
    for (const m of lista.slice(0, 1)) expect((await avulso.pedir('GET', `/api/militares/${m.militarId}/voluntariado/${mes}`)).status).toBe(200);
  });
});

describe('o lembrete do voluntariado', () => {
  let esquecido: Pessoa;
  beforeAll(async () => {
    esquecido = await entrarComo(api, { matricula: '107121-1', nome: 'ESQUECIDO' });
    await lotar(esquecido.militarId, api.ids.secao);
  });

  it('do dia 1º ao 10, quem não marcou nada no mês seguinte', async () => {
    const lembrete = (em: string) => lembreteDoVoluntariado(api.banco, esquecido.militarId, em);
    expect(await lembrete('2027-01-05')).toBe('2027-02');
    expect(await lembrete('2027-01-01')).toBe('2027-02');
    expect(await lembrete('2027-01-10')).toBe('2027-02');
    expect(await lembrete('2027-01-11')).toBeNull();
    expect(await lembrete('2026-12-05')).toBe('2027-01');
    // uma marca no mês atual não conta; uma no seguinte tira o lembrete
    await marcar(esquecido.militarId, '2027-01-20', 8, 12);
    expect(await lembrete('2027-01-05')).toBe('2027-02');
    await marcar(esquecido.militarId, '2027-02-28', 8, 12);
    expect(await lembrete('2027-01-05')).toBeNull();
  });

  it('vem em /eu', async () => {
    await api.banco.query('delete from disponibilidade where militar_id = $1', [esquecido.militarId]);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(`${atual}-05T15:00:00Z`));
      const eu = async () => ((await (await esquecido.pedir('GET', '/api/eu')).json()) as { lembreteVoluntariado: string | null }).lembreteVoluntariado;
      expect(await eu()).toBe(mes);
      // com uma marca no mês seguinte, some (o limite do dia 10 está no teste acima)
      await marcar(esquecido.militarId, dia(2), 8, 12);
      expect(await eu()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

// 6.276: o serviço de uma escala em rascunho aparece no calendário, só para ver (`servicosEmRascunho`), e o servidor segue sem enxergá-lo: não ocupa, não trava e não apaga marca (RN-146 vale da prévia em diante).
describe('os serviços em rascunho (6.276)', () => {
  let alvo: Pessoa;
  const f = (inicio: string, fim: string) => ({ inicio, fim });
  const d = (n: number, ...faixas: { inicio: string; fim: string }[]) => ({ data: dia(n), faixas });
  const meus = (dias: unknown) => alvo.pedir('PATCH', `/api/eu/voluntariado/${mes}`, { dias });
  const doMilitar = async (): Promise<VoluntariadoDoMilitar> => (await (await api.pedir('escalante', 'GET', `/api/militares/${alvo.militarId}/voluntariado?mes=${mes}`)).json()) as VoluntariadoDoMilitar;
  const novaEscalaEmRascunho = async (unidade = api.ids.secao) => ((await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome: `Rascunho ${Math.random().toString(36).slice(2, 8)}` })).json()) as { id: string }).id;
  const lancarPrevia = (e: string, unidade = api.ids.secao) => inserir(api.banco, 'escala_estado', { escala_id: e, unidade_id: unidade, mes: `${mes}-01`, estado: 'previa' });
  const lista = async (rascunhos: boolean) => so(await (rascunhos ? servicosEmRascunhoNoMes : servicosDoMilitarNoMes)(api.banco, alvo.militarId, mes));
  const limpar = async () => {
    await api.banco.query('delete from alocacao where militar_id = $1', [alvo.militarId]);
    await api.banco.query('delete from disponibilidade where militar_id = $1', [alvo.militarId]);
  };

  beforeAll(async () => {
    alvo = await entrarComo(api, { matricula: '107131-1', nome: 'RASCUNHO' });
    await lotar(alvo.militarId, api.ids.secao);
  });

  it('o serviço de escala em rascunho vem à parte, com o mesmo rótulo e o recorte da meia-noite, e fora da lista que ocupa', async () => {
    const e = await novaEscalaEmRascunho();
    const t = await servico('Noturno em rascunho', '20:00', '08:00', { escala: e });
    await escalar(alvo.militarId, t, dia(10), e);
    expect(await lista(true)).toEqual([`${dia(10)} 20:00-24:00 Noturno em rascunho 20h às 8h`, `${dia(11)} 00:00-08:00 Noturno em rascunho até 8h`]);
    expect(await lista(false)).toEqual([]);
    // ao lançar a prévia, sai de uma lista e entra na outra: nunca nas duas
    await lancarPrevia(e);
    expect(await lista(true)).toEqual([]);
    expect(await lista(false)).toEqual([`${dia(10)} 20:00-24:00 Noturno em rascunho 20h às 8h`, `${dia(11)} 00:00-08:00 Noturno em rascunho até 8h`]);
    await limpar();
  });

  it('o rascunho de outra unidade também aparece, e a alocação sem escala (expediente) nunca é rascunho', async () => {
    const e = await novaEscalaEmRascunho(outra);
    const t = await servico('PJES de fora em rascunho', '08:00', '16:00', { unidade: outra, considera: true, escala: e });
    await escalar(alvo.militarId, t, dia(12), e);
    await escalar(alvo.militarId, expediente, dia(13), null);
    expect(await lista(true)).toEqual([`${dia(12)} 08:00-16:00 PJES de fora em rascunho 8h às 16h`]);
    expect(await lista(false)).toEqual([`${dia(13)} 08:00-14:00 Administrativo 8h às 14h`]);
    await limpar();
  });

  it('as duas rotas (a do militar e o Meu voluntariado) trazem servicosEmRascunho, e servicos sem ele', async () => {
    const e = await novaEscalaEmRascunho();
    const t = await servico('Rota em rascunho', '08:00', '12:00', { escala: e });
    await escalar(alvo.militarId, t, dia(14), e);
    const dele = await doMilitar();
    expect(dele.servicosEmRascunho!.map((s) => s.rotulo)).toEqual(['Rota em rascunho 8h às 12h']);
    expect(dele.servicos.map((s) => s.servico)).not.toContain('Rota em rascunho');
    const meu = (await (await alvo.pedir('GET', `/api/eu/voluntariado/${mes}`)).json()) as MeuVoluntariado;
    expect(meu.servicosEmRascunho!.map((s) => s.rotulo)).toEqual(['Rota em rascunho 8h às 12h']);
    expect(meu.servicos.map((s) => s.servico)).not.toContain('Rota em rascunho');
    await limpar();
  });

  // ---- o servidor continua sem enxergar o rascunho (testes de guarda) ----
  it('guarda 1: no serviço que não considera o voluntariado, em rascunho, pôr a marca no horário dele é aceito', async () => {
    const e = await novaEscalaEmRascunho();
    const t = await servico('Guarda em rascunho', '08:00', '12:00', { escala: e });
    await escalar(alvo.militarId, t, dia(16), e);
    expect((await meus([d(16, f('08:00', '12:00'))])).status).toBe(200);
    // a mesma marca depois da prévia é recusada (a RN-146 vale dali em diante)
    await lancarPrevia(e);
    const r = await meus([d(16, f('07:00', '13:00'))]);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toBe('Você já está escalado: Guarda em rascunho 8h às 12h. Este horário não se marca.');
    await limpar();
  });

  it('guarda 2: no serviço que considera o voluntariado, em rascunho, tirar a marca do horário dele é aceito', async () => {
    const e = await novaEscalaEmRascunho();
    const t = await servico('Considera em rascunho', '08:00', '12:00', { escala: e, considera: true });
    await marcar(alvo.militarId, dia(17), 8, 12);
    await escalar(alvo.militarId, t, dia(17), e);
    expect((await meus([d(17)])).status).toBe(200);
    expect(await api.banco.query('select 1 from disponibilidade where militar_id = $1 and data = $2::date', [alvo.militarId, dia(17)]).then((r) => r.rows)).toEqual([]);
    await limpar();
  });

  it('guarda 3 e 4: escalar no rascunho, num serviço que não considera, não apaga a marca nem registra; ao lançar a prévia, apaga e registra', async () => {
    const e = await novaEscalaEmRascunho();
    const t = await servico('Apaga na prévia', '08:00', '12:00', { escala: e });
    await marcar(alvo.militarId, dia(18), 8, 16);
    await escalar(alvo.militarId, t, dia(18), e);
    const marcas = async () => (await api.banco.query<{ inicio_min: number; fim_min: number }>('select inicio_min, fim_min from disponibilidade where militar_id = $1 and data = $2::date order by inicio_min', [alvo.militarId, dia(18)])).rows.map((x) => `${x.inicio_min / 60}-${x.fim_min / 60}`);
    const apagados = async () => (await api.banco.query("select 1 from registro_de_alteracao where tipo = 'voluntariado_apagado' and militar_id = $1", [alvo.militarId])).rows.length;
    const antes = await apagados();
    expect(await marcas()).toEqual(['8-16']);
    expect(await apagados()).toBe(antes);
    await lancarPrevia(e);
    expect(await marcas()).toEqual(['12-16']);
    expect(await apagados()).toBe(antes + 1);
    await limpar();
  });
});
