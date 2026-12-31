import { describe, expect, it } from 'vitest';
import { aplicarFila, ajustarToque, comNomesNovos, descricaoDoItem, horaDoItem, rotaDoItem, tirarToque, type AcaoDaFila, type ItemDaFila } from '@/lib/fila-sem-sinal';
import { ABS103, ABT101, CATALOGOS, EM_ANDAMENTO, FINALIZADA, quando, servico } from './apoio-ocorrencias';

// 6.210.5, Task 2: a fila sem sinal, pura. O que falta enviar deita sobre a última leitura do servidor, na ordem, como o servidor faria. Dados fictícios.
const item = (acao: AcaoDaFila, feitoEm = quando('18h53'), extra: Partial<ItemDaFila> = {}): ItemDaFila => ({ chave: `k-${Math.random()}`, feitoEm, acao, recusa: null, ...extra });
const horario = (empenhoId: string, h: 'saiu_do_quartel' | 'chegou_ao_local' | 'saiu_do_local' | 'chegou_no_zero', em: string) => item({ tipo: 'horario', empenhoId, corpo: { horario: h, em } }, em);
const abt = (s: ReturnType<typeof aplicarFila>) => s.ocorrencias.find((o) => o.id === 'o-andamento')!.empenhos.find((e) => e.id === 'e-abt101')!;
const NOVA = { id: 'n-1', unidadeId: 'u-1sb', codigoIbge: '2602803', naturezaId: 'n-inc', grupoId: 'g-edif', subgrupoId: 's-resid', acionadaEm: quando('18h50') };

describe('aplicarFila', () => {
  it('um toque guardado aparece na tela, e a releitura que já o tem não o repete', () => {
    const itens = [horario('e-abt101', 'saiu_do_local', quando('18h40'))];
    const na = aplicarFila(servico(), itens, CATALOGOS);
    expect(abt(na).tempos.saiu_do_local).toBe(quando('18h40'));
    expect(abt(na).proximos).toEqual(['chegou_ao_hospital', 'chegou_no_zero']);
    expect(na.guarnicoes.find((g) => g.id === 'gu-abt101')!.situacao).toMatchObject({ tipo: 'empenhada', fase: 'saiu_do_local' });
    expect(na.pendentes.horarios).toEqual(new Set(['e-abt101:saiu_do_local']));
    expect(na.pendentes.ocorrencias).toEqual(new Set(['o-andamento']));
    // o servidor já tem o toque: a tela mostra o servidor, sem marca de "não enviado"
    const depois = aplicarFila(na, itens, CATALOGOS);
    expect(abt(depois).tempos.saiu_do_local).toBe(quando('18h40'));
    expect(depois.pendentes.horarios.size).toBe(0);
    expect(depois.pendentes.ocorrencias.size).toBe(0);
  });

  it('a ocorrência criada sem sinal recebe o empenho e o horário da mesma fila', () => {
    const itens = [
      item({ tipo: 'acionar', corpo: NOVA }, NOVA.acionadaEm),
      item({ tipo: 'empenhar', ocorrenciaId: 'n-1', corpo: { id: 'e-novo', modeloId: 'gu-abs103', empenhadaEm: quando('18h51') } }, quando('18h51')),
      horario('e-novo', 'saiu_do_quartel', quando('18h52')),
    ];
    const na = aplicarFila(servico(), itens, CATALOGOS);
    const nova = na.ocorrencias[0]!;
    expect(nova).toMatchObject({
      id: 'n-1', estado: 'acionada', diaDeServico: '2026-12-14', turnoDoMapa: 1, registradaPor: 'Você', andamentos: [],
      municipio: { nome: 'Caruaru' }, unidade: { sigla: '1ª SB' }, natureza: { nome: 'Incêndio' }, subgrupo: { nome: 'Incêndio em residência' },
    });
    expect(nova.pode).toMatchObject({ acionamento: true, andamento: true, encerramento: true, empenhar: true, reabrir: false, anular: false });
    expect(nova.empenhos).toHaveLength(1);
    expect(nova.empenhos[0]).toMatchObject({ id: 'e-novo', guarnicao: { viatura: 'ABS 103' }, podeMarcar: true, proximos: ['chegou_ao_local'] });
    expect(nova.empenhos[0]!.tempos.saiu_do_quartel).toBe(quando('18h52'));
    expect(nova.empenhos[0]!.militares.length).toBeGreaterThan(0);
    expect(na.guarnicoes.find((g) => g.id === 'gu-abs103')!.situacao).toMatchObject({ tipo: 'empenhada', ocorrenciaId: 'n-1', fase: 'saiu_do_quartel' });
    expect(na.guarnicoes.find((g) => g.id === 'gu-abs103')!.empenhoAbertoId).toBe('e-novo');
    expect([...na.pendentes.ocorrencias]).toEqual(['n-1']);
    expect(na.pendentes.empenhos.has('e-novo')).toBe(true);
    // a ocorrência que o servidor já devolveu não se repete
    const depois = aplicarFila(na, itens, CATALOGOS);
    expect(depois.ocorrencias.filter((o) => o.id === 'n-1')).toHaveLength(1);
    expect(depois.ocorrencias[0]!.empenhos).toHaveLength(1);
  });

  it('o empenho com desvio marca o outro empenho como desviado', () => {
    const itens = [item({ tipo: 'empenhar', ocorrenciaId: 'o-acionada', corpo: { id: 'e-desvio', modeloId: 'gu-abt101', desviarDe: 'e-abt101', empenhadaEm: quando('18h54') } }, quando('18h54'))];
    const na = aplicarFila(servico(), itens, CATALOGOS);
    expect(abt(na).desviadaPara).toMatchObject({ ocorrenciaId: 'o-acionada' });
    expect(na.guarnicoes.find((g) => g.id === 'gu-abt101')!.empenhoAbertoId).toBe('e-desvio');
  });

  it('o andamento com o id que o servidor já devolveu não aparece duas vezes; o novo entra no fim e põe em andamento', () => {
    const base = { situacao: 'Rescaldo', quando: quando('18h45') };
    const repetido = aplicarFila(servico(), [item({ tipo: 'andamento', ocorrenciaId: 'o-andamento', corpo: { ...base, id: 'a2' } })], CATALOGOS);
    expect(repetido.ocorrencias.find((o) => o.id === 'o-andamento')!.andamentos).toHaveLength(2);
    expect(repetido.pendentes.andamentos.size).toBe(0);
    const novo = aplicarFila(servico(), [item({ tipo: 'andamento', ocorrenciaId: 'o-acionada', corpo: { ...base, id: 'a-novo' } })], CATALOGOS);
    const o = novo.ocorrencias.find((x) => x.id === 'o-acionada')!;
    expect(o.estado).toBe('em_andamento');
    expect(o.andamentos.at(-1)).toMatchObject({ id: 'a-novo', situacao: 'Rescaldo', registradoPor: 'Você' });
    expect(novo.pendentes.andamentos).toEqual(new Set(['a-novo']));
  });

  it('o item recusado não entra na tela, e o de uma ocorrência que saiu da leitura é pulado', () => {
    const recusado = item({ tipo: 'andamento', ocorrenciaId: 'o-acionada', corpo: { id: 'a-r', quando: quando('18h45'), situacao: 'Recusado' } }, quando('18h45'), { recusa: 'Reabra a ocorrência para atualizar o andamento.' });
    const sumiu = item({ tipo: 'andamento', ocorrenciaId: 'o-que-saiu', corpo: { id: 'a-s', quando: quando('18h45'), situacao: 'Sumiu' } });
    const na = aplicarFila(servico(), [recusado, sumiu], CATALOGOS);
    expect(na.ocorrencias).toEqual(servico().ocorrencias);
    expect(na.pendentes.ocorrencias.size + na.pendentes.andamentos.size).toBe(0);
  });

  it('finalizar move para finalizada com o motivo, e reabrir devolve e guarda o encerramento anterior', () => {
    const fim = item({ tipo: 'finalizar', ocorrenciaId: 'o-andamento', corpo: { motivoId: 'm-atendida', encerradaEm: quando('18h55'), resumoFinal: 'Fogo extinto.' } }, quando('18h55'));
    const finalizada = aplicarFila(servico(), [fim], CATALOGOS).ocorrencias.find((o) => o.id === 'o-andamento')!;
    expect(finalizada.estado).toBe('finalizada');
    expect(finalizada.encerramento).toMatchObject({ encerradaEm: quando('18h55'), motivo: { nome: 'Atendida' }, resumoFinal: 'Fogo extinto.', finalizadaPor: 'Você' });
    const reaberta = aplicarFila(servico(), [fim, item({ tipo: 'reabrir', ocorrenciaId: 'o-andamento' })], CATALOGOS).ocorrencias.find((o) => o.id === 'o-andamento')!;
    expect(reaberta.estado).toBe('em_andamento');
    expect(reaberta.encerramento).toBeNull();
    expect(reaberta.encerramentoAnterior).toMatchObject({ motivo: { nome: 'Atendida' } });
    // reabrir uma que o servidor já reabriu (não está finalizada) não muda nada
    expect(aplicarFila(servico(), [item({ tipo: 'reabrir', ocorrenciaId: 'o-andamento' })], CATALOGOS).ocorrencias.find((o) => o.id === 'o-andamento')!.estado).toBe('em_andamento');
    expect(FINALIZADA.estado).toBe('finalizada');
  });

  it('corrigir o acionamento troca os campos que vieram, com os nomes dos catálogos', () => {
    const na = aplicarFila(servico(), [item({ tipo: 'alterar', ocorrenciaId: 'o-acionada', corpo: { codigoIbge: '2601904', endereco: 'Rua Nova, 3', subgrupoId: 's-moto', grupoId: 'g-tran', naturezaId: 'n-aph' } })], CATALOGOS);
    expect(na.ocorrencias.find((o) => o.id === 'o-acionada')).toMatchObject({ municipio: { nome: 'Bezerros' }, endereco: 'Rua Nova, 3', natureza: { nome: 'Atendimento pré-hospitalar' }, subgrupo: { nome: 'Queda de moto' } });
  });

  it('desfazer tira o horário gravado, e a baixa e a volta da guarnição mudam o painel', () => {
    const desfeito = aplicarFila(servico(), [item({ tipo: 'desfazer', empenhoId: 'e-abt101', horario: 'chegou_ao_local' })], CATALOGOS);
    expect(abt(desfeito).tempos.chegou_ao_local).toBeNull();
    expect(abt(desfeito).proximos).toEqual(['chegou_ao_local']);
    const baixada = aplicarFila(servico(), [item({ tipo: 'baixar', modeloId: 'gu-abs103', corpo: { motivo: 'Pane na bomba' } }, quando('18h53'))], CATALOGOS);
    expect(baixada.guarnicoes.find((g) => g.id === 'gu-abs103')).toMatchObject({ baixa: { motivo: 'Pane na bomba', desde: quando('18h53') }, situacao: { tipo: 'indisponivel', motivo: 'Baixada: Pane na bomba' } });
    expect(baixada.pendentes.guarnicoes).toEqual(new Set(['gu-abs103']));
    const voltou = aplicarFila(baixada, [item({ tipo: 'voltou', modeloId: 'gu-abs103' })], CATALOGOS);
    expect(voltou.guarnicoes.find((g) => g.id === 'gu-abs103')).toMatchObject({ baixa: null, situacao: { tipo: 'disponivel' } });
  });
});

describe('o toque guardado', () => {
  const a = horario('e-abt101', 'saiu_do_local', quando('18h40'));
  const b = item({ tipo: 'andamento', ocorrenciaId: 'o-andamento', corpo: { id: 'a-9', quando: quando('18h41'), situacao: 'X' } });
  it('tirarToque e ajustarToque mexem só no item do toque', () => {
    expect(tirarToque([b, a], 'e-abt101', 'saiu_do_local')).toEqual([b]);
    expect(tirarToque([b], 'e-abt101', 'saiu_do_local')).toBeNull();
    expect(tirarToque([a], 'e-abt101', 'chegou_ao_local')).toBeNull();
    const ajustado = ajustarToque([b, a], 'e-abt101', 'saiu_do_local', quando('18h30'))!;
    expect(ajustado[0]).toBe(b);
    expect(ajustado[1]).toMatchObject({ chave: a.chave, acao: { tipo: 'horario', corpo: { horario: 'saiu_do_local', em: quando('18h30') } } });
    expect(ajustarToque([b], 'e-abt101', 'saiu_do_local', quando('18h30'))).toBeNull();
  });
});

describe('o texto e a rota de cada item', () => {
  it('descricaoDoItem diz o que foi feito, como no mockup', () => {
    const s = servico();
    const toque = item({ tipo: 'horario', empenhoId: 'e-abt101', corpo: { horario: 'chegou_ao_local', em: quando('18h46') } }, quando('18h46'));
    expect(descricaoDoItem(toque, s)).toBe('ABT 101: "Chegou ao local" na ocorrência Incêndio em residência, Caruaru');
    expect(descricaoDoItem(item({ tipo: 'andamento', ocorrenciaId: 'o-andamento', corpo: { id: 'a-1', quando: quando('18h49'), situacao: 'X' } }), s)).toBe('Andamento na ocorrência Incêndio em residência, Caruaru');
    expect(descricaoDoItem(item({ tipo: 'empenhar', ocorrenciaId: 'o-andamento', corpo: { id: 'e-1', modeloId: ABS103.id } }), s)).toBe('ABS 103 empenhada na ocorrência Incêndio em residência, Caruaru');
    expect(descricaoDoItem(item({ tipo: 'finalizar', ocorrenciaId: 'o-andamento', corpo: { motivoId: 'm-trote', encerradaEm: quando('18h55') } }), s, CATALOGOS)).toBe('Ocorrência Incêndio em residência, Caruaru finalizada como Trote');
    expect(descricaoDoItem(item({ tipo: 'finalizar', ocorrenciaId: 'o-andamento', corpo: { motivoId: 'm-trote', encerradaEm: quando('18h55') } }), s)).toBe('Ocorrência Incêndio em residência, Caruaru finalizada');
    expect(descricaoDoItem(item({ tipo: 'reabrir', ocorrenciaId: 'o-andamento' }), s)).toBe('Ocorrência Incêndio em residência, Caruaru reaberta');
    expect(descricaoDoItem(item({ tipo: 'baixar', modeloId: ABT101.id, corpo: { motivo: 'Pane' } }), s)).toBe('ABT 101 baixada: Pane');
    expect(descricaoDoItem(item({ tipo: 'voltou', modeloId: ABT101.id }), s)).toBe('ABT 101 voltou ao serviço');
    // a ocorrência criada sem sinal está na tela com o texto do que a pessoa acionou
    const comNova = aplicarFila(s, [item({ tipo: 'acionar', corpo: NOVA })], CATALOGOS);
    expect(descricaoDoItem(item({ tipo: 'acionar', corpo: NOVA }), comNova)).toBe('Ocorrência nova: Incêndio em residência, Caruaru');
    // sem a ocorrência na leitura, ainda há um texto
    expect(descricaoDoItem(item({ tipo: 'andamento', ocorrenciaId: 'o-que-saiu', corpo: { id: 'a-2', quando: quando('18h49'), situacao: 'X' } }), s)).toBe('Andamento numa ocorrência');
  });

  it('horaDoItem é a hora do toque, e não a do envio', () => {
    expect(horaDoItem(item({ tipo: 'acionar', corpo: NOVA }, quando('19h00')))).toBe(NOVA.acionadaEm);
    expect(horaDoItem(item({ tipo: 'andamento', ocorrenciaId: 'o', corpo: { id: 'a', quando: quando('18h41'), situacao: 'X' } }, quando('19h00')))).toBe(quando('18h41'));
    expect(horaDoItem(item({ tipo: 'finalizar', ocorrenciaId: 'o', corpo: { motivoId: 'm', encerradaEm: quando('18h55') } }, quando('19h00')))).toBe(quando('18h55'));
    expect(horaDoItem(item({ tipo: 'empenhar', ocorrenciaId: 'o', corpo: { id: 'e', modeloId: 'g', empenhadaEm: quando('18h51') } }, quando('19h00')))).toBe(quando('18h51'));
    expect(horaDoItem(horario('e', 'saiu_do_quartel', quando('18h52')))).toBe(quando('18h52'));
    expect(horaDoItem(item({ tipo: 'reabrir', ocorrenciaId: 'o' }, quando('19h00')))).toBe(quando('19h00'));
    expect(horaDoItem(item({ tipo: 'baixar', modeloId: 'g', corpo: { motivo: 'm', em: quando('18h30') } }, quando('19h00')))).toBe(quando('18h30'));
    expect(horaDoItem(item({ tipo: 'voltou', modeloId: 'g', em: quando('18h31') }, quando('19h00')))).toBe(quando('18h31'));
  });

  it('rotaDoItem dá o método e o caminho de cada tipo', () => {
    const r = (a: AcaoDaFila) => rotaDoItem(a);
    expect(r({ tipo: 'acionar', corpo: NOVA })).toEqual({ metodo: 'POST', caminho: '/api/ocorrencias', corpo: NOVA });
    expect(r({ tipo: 'alterar', ocorrenciaId: 'o1', corpo: { endereco: 'x' } })).toEqual({ metodo: 'PATCH', caminho: '/api/ocorrencias/o1', corpo: { endereco: 'x' } });
    expect(r({ tipo: 'andamento', ocorrenciaId: 'o1', corpo: { id: 'a', quando: 'q' } }).caminho).toBe('/api/ocorrencias/o1/andamentos');
    expect(r({ tipo: 'finalizar', ocorrenciaId: 'o1', corpo: { motivoId: 'm', encerradaEm: 'q' } }).caminho).toBe('/api/ocorrencias/o1/finalizar');
    expect(r({ tipo: 'reabrir', ocorrenciaId: 'o1' })).toEqual({ metodo: 'POST', caminho: '/api/ocorrencias/o1/reabrir' });
    expect(r({ tipo: 'empenhar', ocorrenciaId: 'o1', corpo: { id: 'e', modeloId: 'g' } }).caminho).toBe('/api/ocorrencias/o1/empenhos');
    expect(r({ tipo: 'horario', empenhoId: 'e1', corpo: { horario: 'saiu_do_quartel', em: 'q' } }).caminho).toBe('/api/empenhos/e1/horarios');
    expect(r({ tipo: 'desfazer', empenhoId: 'e1', horario: 'chegou_ao_local' })).toEqual({ metodo: 'DELETE', caminho: '/api/empenhos/e1/horarios/chegou_ao_local' });
    expect(r({ tipo: 'baixar', modeloId: 'g1', corpo: { motivo: 'm' } }).caminho).toBe('/api/guarnicoes/g1/baixa');
    expect(r({ tipo: 'voltou', modeloId: 'g1' })).toEqual({ metodo: 'POST', caminho: '/api/guarnicoes/g1/voltou' });
    // a hora do toque vai junto: a baixa e a volta valem a hora em que a pessoa tocou, e não a do envio
    expect(r({ tipo: 'voltou', modeloId: 'g1', em: 'q' })).toEqual({ metodo: 'POST', caminho: '/api/guarnicoes/g1/voltou', corpo: { em: 'q' } });
    expect(EM_ANDAMENTO.id).toBe('o-andamento');
  });
});

// 9.1.1: a fila fica guardada no aparelho; o que foi guardado antes da troca de nomes tem `guarnicaoId` (o id do modelo) e segue valendo
describe('comNomesNovos', () => {
  const guardado = (acao: unknown): ItemDaFila => ({ chave: 'k-velha', feitoEm: quando('18h53'), acao, recusa: null }) as ItemDaFila;
  it('lê o guarnicaoId da ação (baixar e voltou) e do corpo do empenho como modeloId, sem mexer no resto', () => {
    expect(comNomesNovos(guardado({ tipo: 'baixar', guarnicaoId: 'g1', corpo: { motivo: 'Pane' } })).acao).toEqual({ tipo: 'baixar', modeloId: 'g1', corpo: { motivo: 'Pane' } });
    expect(comNomesNovos(guardado({ tipo: 'voltou', guarnicaoId: 'g1', em: quando('18h30') })).acao).toEqual({ tipo: 'voltou', modeloId: 'g1', em: quando('18h30') });
    expect(comNomesNovos(guardado({ tipo: 'empenhar', ocorrenciaId: 'o1', corpo: { id: 'e1', guarnicaoId: 'g2', empenhadaEm: quando('18h40') } })).acao).toEqual({
      tipo: 'empenhar',
      ocorrenciaId: 'o1',
      corpo: { id: 'e1', modeloId: 'g2', empenhadaEm: quando('18h40') },
    });
  });
  it('o item que já tem modeloId passa como está, e o que não tem id de guarnição também', () => {
    const novo = item({ tipo: 'voltou', modeloId: 'g3' });
    expect(comNomesNovos(novo)).toBe(novo);
    const horarioDoToque = horario('e-abt101', 'saiu_do_quartel', quando('17h36'));
    expect(comNomesNovos(horarioDoToque)).toBe(horarioDoToque);
  });
});
