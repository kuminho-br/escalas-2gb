import { nomeDoMes, somarMeses, type FichaMilitar, type MeuVoluntariado, type ServicoNoVoluntariado, type VoluntariadoDoMilitar } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { podeNoAssunto } from '../src/acesso.ts';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { janelaDeEdicao, mensagemSemJanela, quemEdita } from '../src/voluntariado/edicao.ts';
import { servicosDoMilitarNoMes } from '../src/voluntariado/leitura.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.186: o voluntariado sem coleta. Cenário fictício (D7): a 1ª SB (o escalante do `montarApi`) e uma seção de fora, no mesmo grupamento. O MILITAR é da 1ª SB e o DEFORA da outra;
// o AVULSO não tem nível de acesso nenhum. Os serviços são postos direto no banco, numa escala em rascunho (sem linha em `escala_estado`).
let api: ApiDeTeste;
let outra: string;
let militar: Pessoa;
let deFora: Pessoa;
let avulso: Pessoa;
let escala: string;
let escalaDeFora: string;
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
  it('o Pronto 08h–08h no dia 15 dá duas entradas: o dia 15 e o dia 16', async () => {
    await escalar(militar.militarId, pronto, dia(15));
    const lista = await servicosDoMilitarNoMes(api.banco, militar.militarId, mes);
    expect(lista).toEqual([
      { data: dia(15), inicio: '08:00', fim: '24:00', servico: 'Pronto', cor: '#B5482A', rotulo: 'Pronto 08h–08h', consideraVoluntariado: false },
      { data: dia(16), inicio: '00:00', fim: '08:00', servico: 'Pronto', cor: '#B5482A', rotulo: 'Pronto até 08h', consideraVoluntariado: false },
    ]);
  });

  it('a alocação em escala rascunho, a de outra unidade (como externo) e a de expediente, sem escala, aparecem; a meia-noite em ponto não passa para o dia seguinte', async () => {
    await escalar(militar.militarId, pjes, dia(3));
    await escalar(militar.militarId, pjesDeFora, dia(4), escalaDeFora);
    await escalar(militar.militarId, expediente, dia(5), null);
    await escalar(militar.militarId, tarde, dia(5));
    expect((await api.banco.query('select 1 from escala_estado where escala_id = $1', [escala])).rows).toEqual([]);
    const lista = await servicosDoMilitarNoMes(api.banco, militar.militarId, mes);
    expect(so(lista).filter((x) => x < dia(10))).toEqual([
      `${dia(3)} 16:00-24:00 PJES 16h–00h`,
      `${dia(4)} 08:00-16:00 PJES de fora 08h–16h`,
      `${dia(5)} 08:00-14:00 Administrativo 08h–14h`,
      `${dia(5)} 08:30-12:00 Guarda 08h30–12h`,
    ]);
    expect(lista.find((s) => s.data === dia(3))!.consideraVoluntariado).toBe(true);
  });

  it('o recorte no mês: o serviço do último dia do mês anterior entra no dia 1; o do último dia deste mês não sai do mês', async () => {
    const ultimoDeHoje = somarDias(dia(1), -1);
    const ultimo = somarDias(dia(1, somarMeses(mes, 1)), -1);
    await escalar(avulso.militarId, saldo, ultimoDeHoje);
    await escalar(avulso.militarId, saldo, ultimo);
    expect(so(await servicosDoMilitarNoMes(api.banco, avulso.militarId, mes))).toEqual([`${dia(1)} 00:00-02:00 Saldo até 02h`, `${ultimo} 20:00-24:00 Saldo 20h–02h`]);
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
    expect(so(v.servicos)).toContain(`${dia(16)} 00:00-08:00 Pronto até 08h`);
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
      militarId: semSecao, mes, faixas: [], doMesAnterior: [], blocos: [], folgas: null, servicos: [],
      editavel: { de: dia(1), ate: somarDias(dia(1, somarMeses(mes, 1)), -1) }, podeEditar: true, motivoDaEdicao: 'Você pode editar: o SD SEMSECAO é da sua seção.',
      militar: { posto: 'SD', nomeGuerra: 'SEMSECAO', matricula: '107104-4', lotacao: '' },
    });
    const ficha = (await (await api.pedir('escalante', 'GET', `/api/militares/${militar.militarId}`)).json()) as FichaMilitar;
    expect(ficha.matricula).toBe('107101-1');
  });
});

describe('o Meu voluntariado sem coleta', () => {
  const meu = async (m: string): Promise<MeuVoluntariado> => (await militar.pedir('GET', `/api/eu/voluntariado/${m}`)).json();

  it('com a coleta fechada, o mês de hoje e o seguinte se marcam', async () => {
    expect((await api.banco.query('select 1 from voluntariado_coleta')).rows).toEqual([]);
    const v = await meu(atual);
    expect(v).toMatchObject({ coletaAberta: false, podeMarcar: true, motivo: null, podeEditar: true, motivoDaEdicao: null, editavel: { de: hoje }, lotacao: '1ª SB / 2º GB' });
    expect(await meu(mes)).toMatchObject({ coletaAberta: false, podeMarcar: true, motivo: null });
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
