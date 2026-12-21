import { somarMeses, type Candidatos } from 'contratos';
import { diaDaSemana, diasDoMes } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { avaliarCandidatos, motivoDeFora } from '../src/escala/elegibilidade.ts';
import { equipePadrao, inserir, situacaoDoMilitar, soAlfaNoCiclo } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, quemTiraDoFixo } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// Cenário fictício (D7): seção com Pronto A/B (08h–20h, 20h–08h), "Madrugada" (06h–14h), JES (PJES, 09h–17h) e Bioma
// (diária, 08h–16h) e o serviço Expediente (08h–16h, fora da escala: só a pré-escala o lança, 6.71); militares 990993-x em situações diferentes.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

let api: ApiDeTeste;
let escalaId: string;
let abt: string;
let combatente: string;
let motorista: string;
const turno: Record<string, string> = {};
const T = (k: string) => turno[k]!;
const servico: Record<string, string> = {};
const militar: Record<string, string> = {};
const atual = hojeRecife().slice(0, 7);
const proximo = somarMeses(atual, 1);
const dia = (n: number) => `${atual}-${String(n).padStart(2, '0')}`;
const D = dia(10);
const ontem = (d: string) => new Date(new Date(`${d}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
const FAIXA = { BIOMA_C: { inicio: '16:00', fim: '00:00' }, A: { inicio: '08:00', fim: '20:00' }, B: { inicio: '20:00', fim: '08:00' }, MADRUGADA: { inicio: '06:00', fim: '14:00' }, JES: { inicio: '09:00', fim: '17:00' }, BIOMA: { inicio: '08:00', fim: '16:00' } };
const secao = () => `/api/unidades/${api.ids.secao}`;
const vaga = (data: string, faixa: { inicio: string; fim: string }, comMotorista = false) => ({
  escalaId, unidadeId: api.ids.secao, data, ...faixa, guarnicaoId: abt, funcaoId: comMotorista ? motorista : combatente,
});
const nomes = (c: Candidatos) => c.aptos.map((a) => a.nomeGuerra).sort();
const motivo = (nome: string, data: string, faixa: { inicio: string; fim: string }, turnoId: string, comMotorista = false) =>
  motivoDeFora(api.banco, { ...vaga(data, faixa, comMotorista), militarId: militar[nome]!, turnoId });

const tipoDoServico: Record<string, string> = {};
// 6.174: o serviço diz se considera o voluntariado; sem dizer, os PJES e as diárias deste cenário o consideram (como era a regra fixa de antes) e os ordinários, não
async function criarServico(nome: string, tipo: string, letra: string, faixa: { inicio: string; fim: string }, considera = tipo !== 'ordinario') {
  tipoDoServico[nome] = tipo;
  const s = (await (await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome, tipo, operacao: null, rotuloImpressao: null, cor: '#2F8F5B', consideraVoluntariado: considera, ...quemTiraDoFixo(nome) })).json()) as { id: string };
  const comTurno = await (await api.pedir('escalante', 'POST', `/api/servicos/${s.id}/turnos`, { letra, ...faixa })).json();
  servico[nome] = s.id;
  turno[`${nome} ${letra}`] = comTurno.turnos.find((t: { letra: string }) => t.letra === letra).id;
}
let seq = 0;
async function criarMilitar(nome: string, extra: { cnh?: string[]; jes?: boolean; ativo?: boolean; desde?: string; jornada?: string; posto?: string; foraDoQuadro?: boolean } = {}) {
  seq++;
  const id = await inserir(api.banco, 'militar', {
    matricula: `10${String(3000 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: extra.posto, nome_guerra: nome,
    motorista: !extra.foraDoQuadro && (extra.cnh ?? []).length > 0, cnh: extra.cnh ?? [], voluntario_pjes: extra.jes ?? false,
  });
  militar[nome] = id;
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: extra.jornada === 'adm' ? null : equipe, jornada: extra.jornada ?? 'pronto', desde: extra.desde ?? `${atual}-01`, situacao_id: await situacaoDoMilitar(api.banco, extra.ativo === false ? 'Desativado' : 'Ativa') });
  return id;
}
let equipe: string;
const alocar = (nome: string, servicoNome: string, letra: string, data: string) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: escalaId, servico_id: servico[servicoNome], turno_id: turno[`${servicoNome} ${letra}`], data, origem: 'manual',
  });
// 6.71: o expediente do Adm é só o serviço Expediente lançado pela pré-escala (sem escala)
const lancarExpediente = (nome: string, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: null, servico_id: servico.Expediente, turno_id: turno['Expediente A'], data, origem: 'pre_escala' });
/** Liga ou desliga a opção "Considera o voluntariado" do serviço, pela rota do cadastro (6.174). */
const opcaoDoServico = async (nome: string, ligada: boolean) =>
  expect((await api.pedir('escalante', 'PATCH', `/api/servicos/${servico[nome]}`, { nome, tipo: tipoDoServico[nome], operacao: null, rotuloImpressao: null, cor: '#2F8F5B', consideraVoluntariado: ligada })).status).toBe(200);
const amanha = (d: string) => new Date(new Date(`${d}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
const faixaMarcada = (nome: string, data: string, inicio: number, fim: number) =>
  inserir(api.banco, 'disponibilidade', { militar_id: militar[nome], data, inicio_min: inicio, fim_min: fim, origem: 'manual' });
// o que antes era o turno padrão A (08h às 20h) e B (20h às 08h) vira faixas: B = 20h às 24h do dia e 00h às 08h do dia seguinte
const voluntariar = async (nome: string, data: string, padrao: 'A' | 'B') => {
  if (padrao === 'A') await faixaMarcada(nome, data, 480, 1200);
  else {
    await faixaMarcada(nome, data, 1200, 1440);
    await faixaMarcada(nome, amanha(data), 0, 480);
  }
};

beforeAll(async () => {
  api = await montarApi();
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  // o Pronto deste cenário é montado à mão numa equipe só: as outras posições do ciclo não têm ninguém
  await soAlfaNoCiclo(api.banco);
  equipe = await equipePadrao(api.banco, 'Alfa');
  await criarServico('Pronto', 'ordinario', 'A', FAIXA.A);
  turno['Pronto B'] = (await (await api.pedir('escalante', 'POST', `/api/servicos/${servico.Pronto}/turnos`, { letra: 'B', ...FAIXA.B })).json()).turnos.find((t: { letra: string }) => t.letra === 'B').id;
  await criarServico('Madrugada', 'ordinario', 'A', FAIXA.MADRUGADA);
  await criarServico('JES', 'pjes', 'A', FAIXA.JES);
  await criarServico('Bioma', 'diaria', 'A', FAIXA.BIOMA);
  turno['JES B'] = (await (await api.pedir('escalante', 'POST', `/api/servicos/${servico.JES}/turnos`, { letra: 'B', inicio: '17:00', fim: '21:00' })).json()).turnos.find((t: { letra: string }) => t.letra === 'B').id;
  turno['Bioma C'] = (await (await api.pedir('escalante', 'POST', `/api/servicos/${servico.Bioma}/turnos`, { letra: 'C', ...FAIXA.BIOMA_C })).json()).turnos.find((t: { letra: string }) => t.letra === 'C').id;
  await criarServico('Saldo', 'ordinario', 'A', FAIXA.A);
  await criarServico('Expediente', 'ordinario', 'A', FAIXA.BIOMA);
  // PE Seguro: diária com turno A das 00h às 08h e B das 20h às 08h
  await criarServico('PE Seguro', 'diaria', 'A', { inicio: '00:00', fim: '08:00' });
  turno['PE Seguro B'] = (await (await api.pedir('escalante', 'POST', `/api/servicos/${servico['PE Seguro']}/turnos`, { letra: 'B', inicio: '20:00', fim: '08:00' })).json()).turnos.find((t: { letra: string }) => t.letra === 'B').id;
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: atual,
    versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: 'D' }, { funcaoId: combatente, minimo: 2, maximo: 3, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escalaId = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: [servico.Pronto, servico.Madrugada, servico.JES, servico.Bioma, servico.Saldo, servico['PE Seguro']] })).status).toBe(200);
  // 6.72.1: escalar PJES ou diária confere a cota (sem cota vale cota zero)
  await inserir(api.banco, 'cota', { mes: `${atual}-01`, unidade_id: api.ids.secao, servico_id: servico.JES, quantidade: 100, prioridade: 1 });
  const posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-C', nome: 'Soldado C', ordem: 920 });
  const p = { posto };
  await criarMilitar('APTO', p);
  await criarMilitar('AFASTADO', p);
  await criarMilitar('CNHB', { ...p, cnh: ['B'] });
  await criarMilitar('CNHE', { ...p, cnh: ['E'] });
  await criarMilitar('CHOQUE', p);
  await criarMilitar('VIRADA', p);
  await criarMilitar('FUTURO', { ...p, desde: `${proximo}-01` });
  await criarMilitar('JESVOL', { ...p, jes: true });
  await criarMilitar('JESSEM', { ...p, jes: true });
  await criarMilitar('NAOJES', p);
  await criarMilitar('INATIVO', { ...p, ativo: false });
  await criarMilitar('ADMIN', { ...p, jornada: 'adm' });
  await criarMilitar('ADMJES', { ...p, jornada: 'adm', jes: true });
  await criarMilitar('DIARIAS', p);
  const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
  expect((await api.pedir('gestorGb', 'POST', `/api/militares/${militar.AFASTADO}/afastamentos`, { tipoAfastamentoId: tipo, inicio: dia(8), fim: dia(12) })).status).toBe(201);
  await alocar('CHOQUE', 'Pronto', 'B', ontem(D));
  await alocar('VIRADA', 'Pronto', 'B', ontem(dia(1)));
  await voluntariar('JESVOL', D, 'A');
  await voluntariar('NAOJES', D, 'A');
});
afterAll(async () => {
  await api.fechar();
});

describe('quem pode ocupar a vaga', () => {
  it('o apto vem com o serviço da faixa; os demais ficam fora com o motivo agrupado', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(D, FAIXA.A));
    // 6.71: sem o expediente lançado, o Adm também é apto (não há mais expediente calculado)
    expect(nomes(r)).toEqual(['ADMIN', 'ADMJES', 'APTO', 'CHOQUE', 'CNHB', 'CNHE', 'DIARIAS', 'JESSEM', 'JESVOL', 'NAOJES', 'VIRADA'].sort());
    // 6.260: cada serviço do candidato traz a cor do cadastro (a etiqueta da placa)
    expect(r.aptos.find((a) => a.nomeGuerra === 'APTO')!.servicos[0]!.cor).toBe('#2F8F5B');
    expect(r.aptos.find((a) => a.nomeGuerra === 'APTO')).toMatchObject({ matricula: expect.stringMatching(/^10\d{4}-\d$/), jornada: 'pronto', equipe: 'Alfa', servicos: [{ servicoId: servico.Pronto, turnoId: T('Pronto A'), nome: 'Pronto' }] });
    // quem só entra na seção no mês seguinte não pesa na contagem de "ficaram de fora"
    expect(r.fora).toEqual([{ motivo: 'Afastado', quantidade: 1 }, { motivo: 'Desativado', quantidade: 1 }]);
    // 6.38: quem só não pode porque choca aparece à parte, com o que choca; sem expediente lançado, ninguém está em choque aqui
    expect(r.emChoque.map((e) => e.nomeGuerra).sort()).toEqual([]);
  });

  it('a CNH exigida vale pela hierarquia: B não basta para D, E basta', async () => {
    expect(await motivo('CNHB', D, FAIXA.A, T('Pronto A'), true)).toBe('Sem a CNH exigida');
    expect(await motivo('CNHE', D, FAIXA.A, T('Pronto A'), true)).toBeNull();
    expect(await motivo('CNHB', D, FAIXA.A, T('Pronto A'))).toBeNull();
  });

  it('o turno B do dia anterior (até as 08h) choca com uma vaga que começa às 06h', async () => {
    expect(await motivo('CHOQUE', D, FAIXA.MADRUGADA, T('Madrugada A'))).toBe('Choque de horário');
    expect(await motivo('APTO', D, FAIXA.MADRUGADA, T('Madrugada A'))).toBeNull();
    // emendar sem sobrepor não é choque: o B termina às 08h e o A começa às 08h
    expect(await motivo('CHOQUE', D, FAIXA.A, T('Pronto A'))).toBeNull();
  });

  it('na virada do mês, a alocação do último dia do mês anterior enxerga o dia 1', async () => {
    expect(await motivo('VIRADA', dia(1), FAIXA.MADRUGADA, T('Madrugada A'))).toBe('Choque de horário');
  });

  it('afastamento que cobre o dia barra; o do dia seguinte ao fim não', async () => {
    expect(await motivo('AFASTADO', D, FAIXA.A, T('Pronto A'))).toBe('Afastado');
    expect(await motivo('AFASTADO', dia(13), FAIXA.A, T('Pronto A'))).toBeNull();
    expect(await motivo('AFASTADO', dia(7), FAIXA.A, T('Pronto A'))).toBeNull();
  });

  it('lotado só a partir do mês seguinte: fora neste mês, apto no outro', async () => {
    expect(await motivo('FUTURO', D, FAIXA.A, T('Pronto A'))).toBe('Não está lotado na seção neste dia');
    expect(await motivo('FUTURO', `${proximo}-10`, FAIXA.A, T('Pronto A'))).toBeNull();
    expect(await motivo('INATIVO', D, FAIXA.A, T('Pronto A'))).toBe('Desativado');
  });

  it('JES: só voluntário PJES, e com o voluntariado marcado para o horário', async () => {
    expect(await motivo('JESVOL', D, FAIXA.JES, T('JES A'))).toBeNull();
    expect(await motivo('JESSEM', D, FAIXA.JES, T('JES A'))).toBe('Não marcou voluntariado neste horário');
    expect(await motivo('NAOJES', D, FAIXA.JES, T('JES A'))).toBe('Não é voluntário PJES');
    const r = await avaliarCandidatos(api.banco, vaga(D, FAIXA.JES));
    // quem marcou o horário vem sem o campo; quem não marcou (JESSEM, ADMJES) vem no mesmo grupo com voluntario: false (6.174)
    expect(r.aptos.filter((c) => c.voluntario !== false).map((c) => c.nomeGuerra)).toEqual(['JESVOL']);
    expect(nomes(r)).toEqual(['ADMJES', 'JESSEM', 'JESVOL']);
    // 6.221: quem só está na lista por não ter marcado o horário (voluntario: false) não ganha o campo novo: ele é só de quem já é livre
    expect(r.aptos.filter((c) => 'servicosSemVoluntariado' in c)).toEqual([]);
  });

  it('6.115, Review Focus 3: o "Conferido" do voluntariado PJES não entra na elegibilidade: com ou sem ele, quem marcou o horário continua apto', async () => {
    for (const conferido of [false, true]) {
      await api.banco.query('update militar set voluntario_pjes_conferido = $1 where nome_guerra = $2', [conferido, 'JESVOL']);
      expect(await motivo('JESVOL', D, FAIXA.JES, T('JES A')), `conferido = ${conferido}`).toBeNull();
    }
    await api.banco.query('update militar set voluntario_pjes_conferido = false where nome_guerra = $1', ['JESVOL']);
  });

  it('o voluntariado lançado à mão vale na hora para a lista, e lançar vazio tira (Fase 4.2)', async () => {
    // o dia do cenário pode já ter passado (a API não o grava): o lançamento vai direto ao banco, como o `lancar` deixava
    const lancar = async (faixas: { inicio_min: number; fim_min: number }[]) => {
      await api.banco.query('delete from disponibilidade where militar_id = $1 and data = $2::date', [militar.JESSEM, D]);
      for (const x of faixas) await inserir(api.banco, 'disponibilidade', { militar_id: militar.JESSEM, data: D, ...x, origem: 'manual' });
    };
    expect(await motivo('JESSEM', D, FAIXA.JES, T('JES A'))).toBe('Não marcou voluntariado neste horário');
    await lancar([{ inicio_min: 480, fim_min: 1200 }]);
    expect(await motivo('JESSEM', D, FAIXA.JES, T('JES A'))).toBeNull();
    await lancar([]);
    expect(await motivo('JESSEM', D, FAIXA.JES, T('JES A'))).toBe('Não marcou voluntariado neste horário');
  });

  it('6.37 e 6.71: o expediente lançado do Adm choca com qualquer serviço (Diária, JES; o Pronto é recusado antes, pela RN-03); o dia sem expediente lançado, útil ou não, não choca', async () => {
    const util = diasDoMes(atual).find((d) => d > dia(16) && diaDaSemana(d) >= 1 && diaDaSemana(d) <= 5)!;
    const semLancado = diasDoMes(atual).find((d) => d > util && diaDaSemana(d) >= 1 && diaDaSemana(d) <= 5)!;
    const fim = diasDoMes(atual).find((d) => d > dia(16) && (diaDaSemana(d) === 0 || diaDaSemana(d) === 6))!;
    for (const d of [util, semLancado, fim]) await voluntariar('ADMIN', d, 'A');
    await faixaMarcada('ADMJES', util, 1020, 1260);
    await faixaMarcada('ADMJES', semLancado, 540, 1020);
    await voluntariar('ADMJES', fim, 'A');
    await lancarExpediente('ADMIN', util);
    await lancarExpediente('ADMJES', util);
    // a faixa da Madrugada (06h às 14h) pega o expediente (08h às 16h) sem ser o mesmo horário (o mesmo horário seria "Já escalado")
    expect(await motivo('ADMIN', util, FAIXA.MADRUGADA, T('Madrugada A'))).toBe('De expediente neste dia');
    // um dia útil sem o expediente lançado e um fim de semana: nada choca com expediente
    expect(await motivo('ADMIN', semLancado, FAIXA.MADRUGADA, T('Madrugada A'))).toBeNull();
    expect(await motivo('ADMIN', fim, FAIXA.MADRUGADA, T('Madrugada A'))).toBeNull();
    // 6.129: o Pronto nem chega ao choque: o Adm não tira Pronto (RN-03); o JES também esbarra no expediente lançado
    expect(await motivo('ADMIN', util, FAIXA.A, T('Pronto A'))).toBe('Este serviço é só para militar do Pronto.');
    expect(await motivo('ADMJES', util, FAIXA.JES, T('JES A'))).toBe('De expediente neste dia');
    expect(await motivo('ADMJES', semLancado, FAIXA.JES, T('JES A'))).toBeNull();
    expect(await motivo('ADMJES', fim, FAIXA.JES, T('JES A'))).toBeNull();
    // o JES depois das 16h (sem tocar o expediente) passa: o horário é que decide
    expect(await motivo('ADMJES', util, { inicio: '17:00', fim: '21:00' }, T('JES B'))).toBeNull();
  });

  it('6.37: o Saldo, que pode tirar do expediente, continua sendo choque com o expediente lançado (a resolução vem na 6.38)', async () => {
    const util = diasDoMes(atual).find((d) => d > dia(22) && diaDaSemana(d) >= 1 && diaDaSemana(d) <= 5)!;
    expect(await motivo('ADMIN', util, FAIXA.A, T('Saldo A'))).toBeNull();
    await lancarExpediente('ADMIN', util);
    expect(await motivo('ADMIN', util, FAIXA.A, T('Saldo A'))).toBe('De expediente neste dia');
  });

  it('6.37 (Review Focus 2): um Saldo já gravado: o JES depois dele choca com o Saldo (sem expediente lançado no dia)', async () => {
    const util = diasDoMes(atual).find((d) => d > dia(22) && diaDaSemana(d) >= 1 && diaDaSemana(d) <= 5)!;
    await alocar('ADMJES', 'Saldo', 'A', util);
    // o JES das 09h às 17h choca com o Saldo (08h às 20h)
    expect(await motivo('ADMJES', util, FAIXA.JES, T('JES A'))).toBe('Choque de horário');
    // o JES das 17h às 21h também choca com o Saldo (até as 20h)
    expect(await motivo('ADMJES', util, { inicio: '17:00', fim: '21:00' }, T('JES B'))).toBe('Choque de horário');
  });

  it('6.37 (Review Focus 1): gravar o Adm num JES no horário do expediente lançado é 409 com o motivo, e nada é gravado; o do fim de semana passa', async () => {
    const util = diasDoMes(atual).find((d) => d > dia(24) && diaDaSemana(d) >= 1 && diaDaSemana(d) <= 5)!;
    const fim = diasDoMes(atual).find((d) => d > dia(24) && (diaDaSemana(d) === 0 || diaDaSemana(d) === 6))!;
    await lancarExpediente('ADMJES', util);
    const pedir = (data: string) => api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar.ADMJES, data, turnoId: T('JES A'), guarnicaoId: null, funcaoId: null });
    const barrado = await pedir(util);
    expect(barrado.status).toBe(409);
    expect((await barrado.json()).erro).toBe('De expediente neste dia');
    expect((await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date and escala_id is not null', [militar.ADMJES, util])).rows).toHaveLength(0);
    expect((await pedir(fim)).status).toBe(201);
  });

  it('quem já está nesta faixa, neste dia, não aparece de novo', async () => {
    // já está numa vaga (com guarnição) neste horário; quem está no turno sem guarnição é movido para a vaga (6.40) e tem teste próprio
    await inserir(api.banco, 'alocacao', { militar_id: militar.APTO, escala_id: escalaId, servico_id: servico.Pronto, turno_id: turno['Pronto A'], data: dia(20), guarnicao_id: abt, funcao_id: motorista, origem: 'manual' });
    expect(await motivo('APTO', dia(20), FAIXA.A, T('Pronto A'))).toBe('Já escalado neste horário');
    expect(nomes(await avaliarCandidatos(api.banco, vaga(dia(20), FAIXA.A)))).not.toContain('APTO');
  });

  it('a rota devolve os candidatos para o escalante, 403 para quem não tem papel e 400 para faixa que não existe', async () => {
    const q = `data=${D}&inicio=${FAIXA.A.inicio}&fim=${FAIXA.A.fim}&guarnicaoId=${abt}&funcaoId=${combatente}`;
    const ok = await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${atual}/candidatos?${q}`);
    expect(ok.status).toBe(200);
    expect(nomes(await ok.json())).toContain('APTO');
    expect((await api.pedir('semPapel', 'GET', `/api/escalas/${escalaId}/mes/${atual}/candidatos?${q}`)).status).toBe(403);
    const sem = await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${atual}/candidatos?data=${D}&inicio=01:00&fim=02:00`);
    expect(sem.status).toBe(400);
    expect((await sem.json()).erro).toBe('Esta faixa não existe nesta escala.');
  });
});

describe('regras do motor que a lista aplica: Saldo só para o Adm (RN-03) e uma diária por dia (RN-36)', () => {
  it('o Saldo é recusado para quem não é do Adm e, para o Adm, no fim de semana (sem expediente) é aceito', async () => {
    const fim = diasDoMes(atual).find((d) => d > dia(16) && (diaDaSemana(d) === 0 || diaDaSemana(d) === 6))!;
    expect(await motivo('APTO', D, FAIXA.A, T('Saldo A'))).toBe('Este serviço é só para militar do ADM.');
    expect(await motivo('ADMIN', fim, FAIXA.A, T('Saldo A'))).toBeNull();
  });

  it('na lista, o Adm vem só com o Saldo (6.129: o Adm não tira Pronto) e o do Pronto só com o Pronto', async () => {
    const fim = diasDoMes(atual).find((d) => d > dia(16) && (diaDaSemana(d) === 0 || diaDaSemana(d) === 6))!;
    const r = await avaliarCandidatos(api.banco, vaga(fim, FAIXA.A));
    expect(r.aptos.find((a) => a.nomeGuerra === 'ADMIN')!.servicos.map((s) => s.nome)).toEqual(['Saldo']);
    expect(r.aptos.find((a) => a.nomeGuerra === 'APTO')!.servicos.map((s) => s.nome)).toEqual(['Pronto']);
  });

  it('o horário das faixas decide o voluntariado: quem só marcou 08h às 20h não cobre a diária das 16h às 00h (o defeito que motivou a mudança)', async () => {
    const d = dia(21);
    await faixaMarcada('DIARIAS', d, 480, 1200);
    expect(await motivo('DIARIAS', d, FAIXA.BIOMA_C, T('Bioma C'))).toBe('Não marcou voluntariado neste horário');
    await faixaMarcada('DIARIAS', d, 1200, 1440);
    expect(await motivo('DIARIAS', d, FAIXA.BIOMA_C, T('Bioma C'))).toBeNull();
  });

  it('um serviço das 00h às 08h do dia 1 é coberto pelo bloco 00–08 do próprio dia 1, sem depender do mês anterior (Review Focus 1)', async () => {
    const d = dia(1);
    await faixaMarcada('DIARIAS', d, 0, 480);
    // a madrugada das 00h às 08h é o turno A do PE Seguro (diária): pede voluntariado
    const madrugada = { inicio: '00:00', fim: '08:00' };
    expect(await motivo('DIARIAS', d, madrugada, T('PE Seguro A'))).toBeNull();
  });

  it('um turno de diária das 20h às 08h do último dia pede o 00–08 do dia 1 do mês seguinte (Review Focus 1)', async () => {
    const ultimo = dia(new Date(Date.UTC(Number(atual.slice(0, 4)), Number(atual.slice(5)), 0)).getUTCDate());
    await faixaMarcada('DIARIAS', ultimo, 1200, 1440);
    expect(await motivo('DIARIAS', ultimo, FAIXA.B, T('PE Seguro B'))).toBe('Não marcou voluntariado neste horário');
    await faixaMarcada('DIARIAS', amanha(ultimo), 0, 480);
    expect(await motivo('DIARIAS', ultimo, FAIXA.B, T('PE Seguro B'))).toBeNull();
  });

  it('duas diárias começando no mesmo dia: a segunda é recusada; em outro dia passa', async () => {
    const d = dia(18);
    await voluntariar('DIARIAS', d, 'A');
    await voluntariar('DIARIAS', d, 'B');
    expect(await motivo('DIARIAS', d, FAIXA.BIOMA_C, T('Bioma C'))).toBeNull();
    await alocar('DIARIAS', 'Bioma', 'A', d);
    expect(await motivo('DIARIAS', d, FAIXA.BIOMA_C, T('Bioma C'))).toBe('Já tem uma diária neste dia');
    await voluntariar('DIARIAS', dia(19), 'A');
    await voluntariar('DIARIAS', dia(19), 'B');
    expect(await motivo('DIARIAS', dia(19), FAIXA.BIOMA_C, T('Bioma C'))).toBeNull();
  });
});

describe('quem não marcou o horário, numa vaga de serviço que considera o voluntariado (o escalante pode combinar direto com o militar)', () => {
  const SEM_VOLUNTARIADO = 'Não marcou voluntariado neste horário';

  it('vem em aptos com voluntario: false, com o serviço do turno; quem marcou vem sem o campo; e ninguém mais é contado em "ficaram de fora" por isso', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(D, FAIXA.JES));
    expect(r.consideraVoluntariado).toBe(true);
    // ADMJES (voluntário PJES e do Adm) também não marcou o dia: sem expediente calculado (6.71), ele é candidato como qualquer um
    expect(r.aptos.filter((c) => c.voluntario === false).map((c) => c.nomeGuerra).sort()).toEqual(['ADMJES', 'JESSEM']);
    expect(r.aptos.find((c) => c.nomeGuerra === 'JESSEM')).toMatchObject({ voluntario: false, servicos: [{ servicoId: servico.JES, turnoId: T('JES A'), nome: 'JES' }] });
    const jesvol = r.aptos.find((c) => c.nomeGuerra === 'JESVOL')!;
    expect(jesvol).not.toHaveProperty('voluntario');
    expect(jesvol).not.toHaveProperty('externo');
    expect(r).not.toHaveProperty('semVoluntariado');
    expect(r.fora.map((f) => f.motivo)).not.toContain(SEM_VOLUNTARIADO);
  });

  it('quem não é voluntário PJES numa vaga de PJES não vem, mesmo sem ter marcado nada', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(D, FAIXA.JES));
    expect(nomes(r)).not.toContain('NAOJES');
    expect(await motivo('NAOJES', D, FAIXA.JES, T('JES A'))).toBe('Não é voluntário PJES');
    expect(r.fora).toContainEqual({ motivo: 'Não é voluntário PJES', quantidade: expect.any(Number) });
  });

  it('quem não marcou e também tem choque de horário não vai para aptos: vai para "em choque", com voluntario: false; quem marcou vem em choque sem o campo (Review Focus 3)', async () => {
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD-C'")).rows[0]!.id;
    await criarMilitar('SEMCHOQUE', { posto, jes: true });
    await criarMilitar('CHOQUEMARC', { posto, jes: true });
    for (const nome of ['SEMCHOQUE', 'CHOQUEMARC']) await alocar(nome, 'Madrugada', 'A', dia(24));
    await faixaMarcada('CHOQUEMARC', dia(24), 540, 1020);
    expect(await motivo('SEMCHOQUE', dia(24), FAIXA.JES, T('JES A'))).toBe('Choque de horário');
    const r = await avaliarCandidatos(api.banco, vaga(dia(24), FAIXA.JES));
    expect(nomes(r)).not.toContain('SEMCHOQUE');
    expect(nomes(r)).not.toContain('CHOQUEMARC');
    expect(r.emChoque.find((c) => c.nomeGuerra === 'SEMCHOQUE')).toMatchObject({ voluntario: false });
    expect(r.emChoque.find((c) => c.nomeGuerra === 'CHOQUEMARC')).not.toHaveProperty('voluntario');
  });

  it('a rota devolve consideraVoluntariado e os aptos com voluntario: false, e não tem mais semVoluntariado', async () => {
    const q = `data=${D}&inicio=${FAIXA.JES.inicio}&fim=${FAIXA.JES.fim}&guarnicaoId=${abt}&funcaoId=${combatente}`;
    const corpo = await (await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${atual}/candidatos?${q}`)).json();
    expect(corpo.consideraVoluntariado).toBe(true);
    expect(corpo).not.toHaveProperty('semVoluntariado');
    const sem = corpo.aptos.filter((c: { voluntario?: false }) => c.voluntario === false).map((c: { nomeGuerra: string }) => c.nomeGuerra);
    expect(sem).toContain('JESSEM');
    expect(sem).not.toContain('JESVOL');
    expect(sem).not.toContain('NAOJES');
  });
});

describe('a opção "Considera o voluntariado" do serviço decide o voluntariado (6.174)', () => {
  const SEM_VOLUNTARIADO = 'Não marcou voluntariado neste horário';
  const D26 = dia(26);

  it('Review Focus 1: um ordinário com a opção ligada pelo usuário (o Saldo): o Adm que não marcou o horário vem em aptos com voluntario: false, e escalar mesmo assim grava (201)', async () => {
    await opcaoDoServico('Saldo', true);
    try {
      const r = await avaliarCandidatos(api.banco, vaga(D26, FAIXA.A));
      expect(r.consideraVoluntariado).toBe(true);
      // o Adm não tira o Pronto (RN-03): só o Saldo lhe serve nesta faixa, e ele não marcou o horário
      expect(r.aptos.find((a) => a.nomeGuerra === 'ADMIN')).toMatchObject({ voluntario: false, servicos: [{ servicoId: servico.Saldo, turnoId: T('Saldo A'), nome: 'Saldo' }] });
      expect(await motivo('ADMIN', D26, FAIXA.A, T('Saldo A'))).toBe(SEM_VOLUNTARIADO);
      // quem marcou o horário vem sem o campo
      await voluntariar('ADMIN', D26, 'A');
      expect((await avaliarCandidatos(api.banco, vaga(D26, FAIXA.A))).aptos.find((a) => a.nomeGuerra === 'ADMIN')).not.toHaveProperty('voluntario');
      await api.banco.query('delete from disponibilidade where militar_id = $1 and data = $2::date', [militar.ADMIN, D26]);
      // a API não recusa: só o voluntariado se contorna
      const r201 = await api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar.ADMIN, data: D26, turnoId: T('Saldo A'), guarnicaoId: null, funcaoId: null });
      expect([r201.status, r201.status === 201 ? null : ((await r201.json()) as { erro?: string }).erro]).toEqual([201, null]);
      await api.banco.query('delete from alocacao where militar_id = $1 and data = $2::date', [militar.ADMIN, D26]);
    } finally {
      await opcaoDoServico('Saldo', false);
    }
  });

  it('com a opção desligada no Saldo (o padrão), o mesmo Adm não traz voluntario: false, e a resposta não tem consideraVoluntariado', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(D26, FAIXA.A));
    expect(r).not.toHaveProperty('consideraVoluntariado');
    expect(r.aptos.find((a) => a.nomeGuerra === 'ADMIN')).not.toHaveProperty('voluntario');
    expect(await motivo('ADMIN', D26, FAIXA.A, T('Saldo A'))).toBeNull();
  });

  it('Review Focus 2: a faixa mista (o Pronto desligado e o Saldo ligado): o militar do Pronto que não marcou o horário vem sem voluntario, só com o serviço do Pronto', async () => {
    await opcaoDoServico('Saldo', true);
    try {
      const r = await avaliarCandidatos(api.banco, vaga(D26, FAIXA.A));
      expect(r.consideraVoluntariado).toBe(true);
      const apto = r.aptos.find((a) => a.nomeGuerra === 'APTO')!;
      expect(apto).not.toHaveProperty('voluntario');
      expect(apto.servicos).toEqual([{ servicoId: servico.Pronto, turnoId: T('Pronto A'), nome: 'Pronto', cor: '#2F8F5B' }]);
      // o Saldo é do Adm: quem é do Pronto não tem turno sem voluntariado nesta faixa, e o campo não vem
      expect(apto).not.toHaveProperty('servicosSemVoluntariado');
      expect(await motivo('APTO', D26, FAIXA.A, T('Pronto A'))).toBeNull();
    } finally {
      await opcaoDoServico('Saldo', false);
    }
  });

  // 6.221: o militar do Pronto livre na faixa que também tem um turno de JES (que considera o voluntariado) em que só falta marcar o horário: o campo traz o JES à parte, para a tela mostrá-lo com a chave desmarcada
  it('6.221: o voluntário JES do Pronto livre vem sem voluntario, com o Pronto em servicos e o JES em servicosSemVoluntariado; quem não é voluntário JES e quem marcou o horário não ganham o campo', async () => {
    const jesDoze = await inserir(api.banco, 'turno', { servico_id: servico.JES, letra: 'C', inicio: FAIXA.A.inicio, fim: FAIXA.A.fim });
    try {
      const r = await avaliarCandidatos(api.banco, vaga(D26, FAIXA.A));
      const jessem = r.aptos.find((a) => a.nomeGuerra === 'JESSEM')!;
      expect(jessem).not.toHaveProperty('voluntario');
      expect(jessem.servicos).toEqual([{ servicoId: servico.Pronto, turnoId: T('Pronto A'), nome: 'Pronto', cor: '#2F8F5B' }]);
      expect(jessem.servicosSemVoluntariado).toEqual([{ servicoId: servico.JES, turnoId: jesDoze, nome: 'JES', cor: '#2F8F5B', tipoExtra: 'pjes' }]);
      // quem não é voluntário JES não ganha o JES (o motivo do turno é outro)
      expect(r.aptos.find((a) => a.nomeGuerra === 'APTO')).not.toHaveProperty('servicosSemVoluntariado');
      // o Adm voluntário JES livre no Saldo também leva o JES à parte (a regra é a mesma, vale para qualquer livre)
      const adm = r.aptos.find((a) => a.nomeGuerra === 'ADMJES')!;
      expect(adm.servicos.map((s) => s.nome)).toEqual(['Saldo']);
      expect(adm.servicosSemVoluntariado).toEqual([{ servicoId: servico.JES, turnoId: jesDoze, nome: 'JES', cor: '#2F8F5B', tipoExtra: 'pjes' }]);
      // quem marcou o horário (livre nos dois) vem igual nas duas posições da chave: sem o campo
      await voluntariar('JESSEM', D26, 'A');
      const marcou = (await avaliarCandidatos(api.banco, vaga(D26, FAIXA.A))).aptos.find((a) => a.nomeGuerra === 'JESSEM')!;
      expect(marcou).not.toHaveProperty('servicosSemVoluntariado');
      expect(marcou.servicos.map((s) => s.nome).sort()).toEqual(['JES', 'Pronto']);
      await api.banco.query('delete from disponibilidade where militar_id = $1 and data = $2::date', [militar.JESSEM, D26]);
      // gravar o JES escolhido assim não é recusado: o voluntariado é o único motivo que o escalante contorna
      const gravou = await api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar.JESSEM, data: D26, turnoId: jesDoze, guarnicaoId: null, funcaoId: null });
      expect([gravou.status, gravou.status === 201 ? null : ((await gravou.json()) as { erro?: string }).erro]).toEqual([201, null]);
      await api.banco.query('delete from alocacao where militar_id = $1 and data = $2::date', [militar.JESSEM, D26]);
    } finally {
      await api.banco.query('delete from turno where id = $1', [jesDoze]);
    }
  });

  it('Review Focus 5: desligar a opção vale na hora: a resposta vem sem consideraVoluntariado, ninguém traz voluntario: false e o motivo some; ligar de novo traz tudo de volta', async () => {
    await opcaoDoServico('JES', false);
    try {
      const r = await avaliarCandidatos(api.banco, vaga(D26, FAIXA.JES));
      expect(r).not.toHaveProperty('consideraVoluntariado');
      expect([...r.aptos, ...r.emChoque].filter((c) => c.voluntario === false)).toEqual([]);
      expect(nomes(r)).toEqual(expect.arrayContaining(['JESSEM', 'ADMJES', 'JESVOL']));
      expect(await motivo('JESSEM', D26, FAIXA.JES, T('JES A'))).toBeNull();
    } finally {
      await opcaoDoServico('JES', true);
    }
    const volta = await avaliarCandidatos(api.banco, vaga(D26, FAIXA.JES));
    expect(volta.consideraVoluntariado).toBe(true);
    expect(volta.aptos.find((a) => a.nomeGuerra === 'JESSEM')).toMatchObject({ voluntario: false });
    expect(await motivo('JESSEM', D26, FAIXA.JES, T('JES A'))).toBe(SEM_VOLUNTARIADO);
  });
});

describe('militar fora do quadro de motoristas, com CNH D (Review Focus 2)', () => {
  it('não vale para a vaga de motorista: "Fora do quadro de motoristas" (tem a carteira, falta o quadro); para a de combatente, que não exige CNH, segue apto', async () => {
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD-C'")).rows[0]!.id;
    await criarMilitar('FORAQUADRO', { posto, cnh: ['D'], foraDoQuadro: true });
    await criarMilitar('NOQUADRO', { posto, cnh: ['D'] });
    expect(await motivo('FORAQUADRO', D, FAIXA.A, T('Pronto A'), true)).toBe('Fora do quadro de motoristas');
    expect(await motivo('NOQUADRO', D, FAIXA.A, T('Pronto A'), true)).toBeNull();
    expect(await motivo('FORAQUADRO', D, FAIXA.A, T('Pronto A'))).toBeNull();
    // a lista de quem pode ocupar a vaga de motorista também deixa o militar de fora, com o motivo
    const r = await avaliarCandidatos(api.banco, vaga(D, FAIXA.A, true));
    expect(r.aptos.map((c) => c.nomeGuerra)).toContain('NOQUADRO');
    expect(r.aptos.map((c) => c.nomeGuerra)).not.toContain('FORAQUADRO');
  });
});

describe('o militar externo como candidato (6.33)', () => {
  let outraSecao: string;
  let outraEscala: string;
  const externo: Record<string, string> = {};
  const idsDosExternos = () => Object.values(externo);
  let seqExt = 0;
  /** Um militar da 2ª SB, trazido para a escala da 1ª SB pelo vínculo (desde o dia 1 do mês; `ate` fecha o vínculo). */
  async function criarExterno(nome: string, extra: { jes?: boolean; ate?: string | null } = {}) {
    seqExt++;
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD-C'")).rows[0]!.id;
    const id = await inserir(api.banco, 'militar', { matricula: `10${String(5000 + seqExt).padStart(4, '0')}-${seqExt % 10}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: extra.jes ?? false });
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: outraSecao, jornada: 'pronto', desde: `${atual}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
    await api.banco.query('insert into vinculo_externo (militar_id, unidade_id, desde, ate) values ($1, $2, $3::date, $4::date)', [id, api.ids.secao, `${atual}-01`, extra.ate ?? null]);
    externo[nome] = id;
    return id;
  }
  const motivoExt = (nome: string, data: string, faixa: { inicio: string; fim: string }, turnoId: string) =>
    motivoDeFora(api.banco, { ...vaga(data, faixa), militarId: externo[nome]!, turnoId });

  beforeAll(async () => {
    outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
    await criarExterno('EXTJES', { jes: true });
    await criarExterno('EXTNAO', { jes: false });
    await criarExterno('EXTCHOQUE', { jes: true });
    await criarExterno('EXTSAIU', { jes: true, ate: dia(9) });
    // a 2ª SB tem a escala dela, com o Pronto (08h às 20h): é onde o EXTCHOQUE tem serviço no dia 10
    outraEscala = (await (await api.pedir('admin', 'POST', `/api/unidades/${outraSecao}/escalas`, { nome: 'Ordinário 2ª SB' })).json()).id;
    const s = (await (await api.pedir('admin', 'POST', `/api/unidades/${outraSecao}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string };
    const turnoDela = (await (await api.pedir('admin', 'POST', `/api/servicos/${s.id}/turnos`, { letra: 'A', ...FAIXA.A })).json()).turnos[0].id;
    await api.pedir('admin', 'PUT', `/api/escalas/${outraEscala}/servicos`, { servicoIds: [s.id] });
    await inserir(api.banco, 'alocacao', { militar_id: externo.EXTCHOQUE, escala_id: outraEscala, servico_id: s.id, turno_id: turnoDela, data: D, origem: 'manual' });
  });

  it('o externo vigente aparece na vaga de JES (com externo: true), com a equipe Externa do cadastro; sem marcar o horário, com voluntario: false (6.174); quem não é voluntário PJES fica de fora', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(D, FAIXA.JES));
    expect(nomes(r)).toEqual(expect.arrayContaining(['EXTJES', 'JESVOL']));
    expect(r.aptos.find((a) => a.nomeGuerra === 'EXTJES')).toMatchObject({ equipe: 'Externa', jornada: 'pronto', externo: true, voluntario: false });
    expect(nomes(r)).not.toContain('EXTNAO');
    expect(await motivoExt('EXTNAO', D, FAIXA.JES, T('JES A'))).toBe('Não é voluntário PJES');
    // o voluntariado é do militar (RN-124): o externo também é conferido na escolha (antes o código o pulava)
    expect(await motivoExt('EXTJES', D, FAIXA.JES, T('JES A'))).toBe('Não marcou voluntariado neste horário');
  });

  it('na vaga de Diária, o externo também é candidato, e sem marcar o horário vem com voluntario: false (6.174)', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(D, FAIXA.BIOMA));
    expect(nomes(r)).toEqual(expect.arrayContaining(['EXTJES', 'EXTNAO']));
    expect(r.aptos.find((a) => a.nomeGuerra === 'EXTNAO')).toMatchObject({ externo: true, voluntario: false });
    expect(await motivoExt('EXTNAO', D, FAIXA.BIOMA, T('Bioma A'))).toBe('Não marcou voluntariado neste horário');
  });

  it('Review Focus 3 (6.174): na vaga de JES o externo que marcou o horário vem com externo: true e sem voluntario; na vaga do Pronto não aparece em grupo nenhum', async () => {
    const d = dia(26);
    const sem = await avaliarCandidatos(api.banco, vaga(d, FAIXA.JES));
    expect(sem.aptos.find((a) => a.nomeGuerra === 'EXTJES')).toMatchObject({ externo: true, voluntario: false, servicos: [{ servicoId: servico.JES, turnoId: T('JES A'), nome: 'JES' }] });
    await inserir(api.banco, 'disponibilidade', { militar_id: externo.EXTJES, data: d, inicio_min: 540, fim_min: 1020, origem: 'manual' });
    const com = await avaliarCandidatos(api.banco, vaga(d, FAIXA.JES));
    const marcado = com.aptos.find((a) => a.nomeGuerra === 'EXTJES')!;
    expect(marcado).toMatchObject({ externo: true });
    expect(marcado).not.toHaveProperty('voluntario');
    // quem é da unidade não leva a marca de externo
    expect(com.aptos.find((a) => a.nomeGuerra === 'JESSEM')).not.toHaveProperty('externo');
    // no Pronto (ordinário) o externo fica fora, com o motivo fixo, e não está em nenhum dos grupos
    const pronto = await avaliarCandidatos(api.banco, vaga(d, FAIXA.A));
    for (const grupo of [pronto.aptos, pronto.emChoque, pronto.acumular]) expect(grupo.map((c) => c.nomeGuerra)).not.toContain('EXTJES');
    expect(pronto.fora.map((f) => f.motivo)).toContain('Militar externo só entra em operações.');
    await api.banco.query('delete from disponibilidade where militar_id = $1 and data = $2::date', [externo.EXTJES, d]);
  });

  it('6.64 (Review Focus 4): no Pronto e no Saldo (serviço ordinário) o externo não é candidato, com o motivo fixo; em PJES e Diária segue candidato (6.36)', async () => {
    const MOTIVO = 'Militar externo só entra em operações.';
    expect(await motivoExt('EXTJES', D, FAIXA.A, T('Pronto A'))).toBe(MOTIVO);
    expect(await motivoExt('EXTNAO', D, FAIXA.A, T('Pronto A'))).toBe(MOTIVO);
    expect(await motivoExt('EXTJES', D, FAIXA.A, T('Saldo A'))).toBe(MOTIVO);
    const r = await avaliarCandidatos(api.banco, vaga(D, FAIXA.A));
    expect(nomes(r)).not.toContain('EXTJES');
    expect(nomes(r)).not.toContain('EXTNAO');
    expect(r.fora.map((f) => f.motivo)).toContain(MOTIVO);
    // nas operações ele continua candidato (6.36): só falta marcar o voluntariado (6.174)
    expect(await motivoExt('EXTJES', D, FAIXA.JES, T('JES A'))).toBe('Não marcou voluntariado neste horário');
    expect(await motivoExt('EXTNAO', D, FAIXA.BIOMA, T('Bioma A'))).toBe('Não marcou voluntariado neste horário');
  });

  it('Review Focus 1: o serviço do externo na própria unidade conta: no mesmo horário ou por cima dele é choque, mesmo noutra seção', async () => {
    // o EXTCHOQUE está no Pronto da 2ª SB, das 08h às 20h do dia 10; o JES daqui é das 09h às 17h: choca
    expect(await motivoExt('EXTCHOQUE', D, FAIXA.JES, T('JES A'))).toBe('Choque de horário');
    // e na mesma faixa (08h às 20h) é "já escalado neste horário"
    expect(await motivoExt('EXTCHOQUE', D, FAIXA.A, T('Pronto A'))).toBe('Já escalado neste horário');
    // em outro dia ele está livre (só falta marcar o voluntariado, que vale para o externo também, 6.174)
    expect(await motivoExt('EXTCHOQUE', dia(12), FAIXA.JES, T('JES A'))).toBe('Não marcou voluntariado neste horário');
  });

  it('Review Focus 3: o vínculo tirado no meio do mês: antes da saída ele é candidato; depois, "Não está lotado na seção neste dia"', async () => {
    // antes da saída ele é candidato: só falta marcar o voluntariado (6.174)
    expect(await motivoExt('EXTSAIU', dia(9), FAIXA.JES, T('JES A'))).toBe('Não marcou voluntariado neste horário');
    expect(await motivoExt('EXTSAIU', dia(11), FAIXA.JES, T('JES A'))).toBe('Não está lotado na seção neste dia');
    expect(nomes(await avaliarCandidatos(api.banco, vaga(dia(11), FAIXA.JES)))).not.toContain('EXTSAIU');
  });

  it('escalar o externo à mão: num JES passa (201); no Pronto e no Saldo (ordinários) é 409 com "Militar externo só entra em operações." e nada é gravado; tirar o vínculo depois não apaga o lançamento', async () => {
    const pedir = (data: string, turno: string) => api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: externo.EXTJES, data, turnoId: T(turno), guarnicaoId: null, funcaoId: null });
    expect((await pedir(dia(15), 'JES A')).status).toBe(201);
    // 6.64: o externo só entra em operações (a decisão de 24/11, que o punha também no Pronto à mão, mudou)
    for (const [d, turno] of [[dia(16), 'Pronto A'], [dia(17), 'Saldo A']] as const) {
      const r = await pedir(d, turno);
      expect(r.status, turno).toBe(409);
      expect((await r.json()).erro, turno).toBe('Militar externo só entra em operações.');
      expect((await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date', [externo.EXTJES, d])).rows, turno).toHaveLength(0);
    }
    const vinculo = (await api.banco.query<{ id: string }>('select id from vinculo_externo where militar_id = $1', [externo.EXTJES])).rows[0]!.id;
    expect((await api.pedir('admin', 'DELETE', `/api/unidades/${api.ids.secao}/externos/${vinculo}`)).status).toBe(204);
    expect((await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date', [externo.EXTJES, dia(15)])).rows).toHaveLength(1);
  });

  it('6.37: o choque olha todas as unidades, também para quem é da unidade: o serviço de outra seção no mesmo horário é "Já escalado", e sobreposto é choque', async () => {
    const multi = await criarMilitar('MULTI', { jes: true, posto: (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD-C'")).rows[0]!.id });
    const sPronto = (await api.banco.query<{ id: string }>('select id from servico where unidade_id = $1 and nome = $2', [outraSecao, 'Pronto'])).rows[0]!.id;
    const tPronto = (await api.banco.query<{ id: string }>('select id from turno where servico_id = $1', [sPronto])).rows[0]!.id;
    await inserir(api.banco, 'alocacao', { militar_id: multi, escala_id: outraEscala, servico_id: sPronto, turno_id: tPronto, data: dia(12), origem: 'manual' });
    // o Pronto da 2ª SB (08h às 20h) no dia 12: o Pronto daqui no mesmo horário é "Já escalado", e o JES das 09h às 17h é choque
    expect(await motivo('MULTI', dia(12), FAIXA.A, T('Pronto A'))).toBe('Já escalado neste horário');
    expect(await motivo('MULTI', dia(12), FAIXA.JES, T('JES A'))).toBe('Choque de horário');
    expect(nomes(await avaliarCandidatos(api.banco, vaga(dia(12), FAIXA.A)))).not.toContain('MULTI');
    // em outro dia ele está livre
    expect(await motivo('MULTI', dia(13), FAIXA.A, T('Pronto A'))).toBeNull();
  });

  it('Review Focus 2: a pré-escala do Pronto nunca põe um externo, mesmo com o vínculo vigente e o voluntariado marcado', async () => {
    // o JES marcado para os externos, e o vínculo da ABT à faixa do dia: a pré-escala tem o que planejar
    await api.banco.query('update vinculo_externo set ate = null where militar_id = any($1) and ate is not null', [[externo.EXTJES!]]);
    await inserir(api.banco, 'disponibilidade', { militar_id: externo.EXTNAO, data: D, inicio_min: 480, fim_min: 1200, origem: 'manual' });
    const itens = [{ guarnicaoId: abt, ...FAIXA.A }, { guarnicaoId: abt, ...FAIXA.B }];
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/vinculos/${atual}`, { itens })).status).toBe(200);
    const { planejarPreEscala } = await import('../src/escala/pre-escala.ts');
    const plano = await planejarPreEscala(api.banco, escalaId, atual, equipe, api.ids.secao);
    expect(plano.novas.length).toBeGreaterThan(0);
    expect(plano.novas.filter((n) => idsDosExternos().includes(n.militarId))).toEqual([]);
  });
});

// 6.105 (decisão do usuário de 3/12): serviço e tipo de serviço são coisas diferentes; o atributo vale para todo serviço do tipo PJES, e não só para o serviço JES
describe('o voluntário é do tipo PJES (6.105)', () => {
  const FAIXA_NOVA = { inicio: '10:00', fim: '18:00' };
  beforeAll(async () => {
    await criarServico('CPRH', 'pjes', 'A', FAIXA_NOVA);
    await criarServico('Praia', 'diaria', 'A', FAIXA_NOVA);
    const ids = ['Pronto', 'Madrugada', 'JES', 'Bioma', 'Saldo', 'PE Seguro', 'CPRH', 'Praia'].map((n) => servico[n]);
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: ids })).status).toBe(200);
    await criarMilitar('SEMATRIBUTO', { posto: (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD-C'")).rows[0]!.id });
    await faixaMarcada('SEMATRIBUTO', D, 600, 1080);
  });

  it('um serviço do tipo PJES que não é o JES exige o atributo', async () => {
    expect(await motivo('SEMATRIBUTO', D, FAIXA_NOVA, T('CPRH A'))).toBe('Não é voluntário PJES');
  });

  it('a diária não exige o atributo', async () => {
    expect(await motivo('SEMATRIBUTO', D, FAIXA_NOVA, T('Praia A'))).toBeNull();
  });
});
