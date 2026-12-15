// A mensagem do WhatsApp (6.210.1): o texto do estado atual da ocorrência, como o do AppSheet. Campo em branco sai com o texto padrão ("NÃO", "NÃO SE APLICA", "A DEFINIR").
import type { HorarioDaGuarnicao, Ocorrencia } from 'contratos';

const ESTADO = { acionada: 'ACIONADA', em_andamento: 'EM ANDAMENTO', finalizada: 'FINALIZADA' } as const;
const NOME_DO_HORARIO: Record<HorarioDaGuarnicao, string> = {
  saiu_do_quartel: 'saiu do quartel', chegou_ao_local: 'chegou ao local', saiu_do_local: 'saiu do local', chegou_ao_hospital: 'chegou ao hospital', saiu_do_hospital: 'saiu do hospital', chegou_no_zero: 'chegou no zero',
};
const RECIFE = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const quando = (instante: string) => {
  const p = Object.fromEntries(RECIFE.formatToParts(new Date(instante)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`;
};

const definir = (v: string | null | undefined) => v?.trim() || 'A DEFINIR';
const seAplica = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? 'NÃO SE APLICA' : String(v));
const simNao = (v: boolean | null | undefined) => (v ? 'SIM' : 'NÃO');

export function mensagemDa(o: Ocorrencia): string {
  const tipo = [o.grupo?.nome, o.subgrupo?.nome ?? o.outro].filter(Boolean).join(' › ');
  const linhas = [
    `*OCORRÊNCIA ${ESTADO[o.estado]}*`,
    `Natureza: ${o.natureza.nome}`,
    `Tipo: ${definir(tipo)}`,
    `Cidade: ${o.municipio.nome} (${o.unidade.sigla})`,
    `Endereço: ${definir(o.endereco)}`,
    `Acionada: ${quando(o.acionadaEm)}`,
    `Relato: ${definir(o.relato)}`,
    // quem só lê não recebe os dados das vítimas: as duas linhas saem, em vez de dizer que não há
    ...(o.vitimasOmitidas ? [] : [`Vítimas: ${seAplica(o.numeroDeVitimas)}`, `Estado das vítimas: ${seAplica(o.estadoDasVitimas)}`]),
    `Oficial de operações acionado: ${simNao(o.oficialAcionado)}`,
    'Guarnições:',
    ...(o.empenhos.length
      ? o.empenhos.map((e) => {
          const tempos = Object.entries(e.tempos).filter(([, v]) => v).map(([h, v]) => `${NOME_DO_HORARIO[h as HorarioDaGuarnicao]} ${quando(v!)}`);
          const desvio = e.desviadaPara ? [`desviada para ${e.desviadaPara.natureza}`] : [];
          return `- ${e.guarnicao.nome} (${e.guarnicao.unidadeSigla}): ${[`acionada ${quando(e.empenhadaEm)}`, ...tempos, ...desvio].join(', ')}`;
        })
      : ['- A DEFINIR']),
  ];
  const a = o.andamentos.at(-1);
  if (o.estado === 'em_andamento' && a) {
    linhas.push(
      `Andamento (${quando(a.quando)}):`,
      `Situação constatada: ${definir(a.situacao)}`,
      `Ações realizadas: ${definir(a.acoes)}`,
      `Riscos persistentes: ${seAplica(a.riscos)}`,
      `Necessidade de reforço: ${simNao(a.precisaReforco)}`,
      `Apoio de outras instituições: ${seAplica(a.apoio)}`,
      `Previsão de evolução: ${definir(a.previsao)}`,
    );
  }
  const f = o.encerramento;
  if (f) {
    linhas.push(
      `Encerrada: ${quando(f.encerradaEm)}`,
      `Motivo: ${f.motivo.nome}`,
      `Resumo final: ${definir(f.resumoFinal)}`,
      `Danos materiais: ${seAplica(f.danosMateriais)}`,
      `Apoio de outras instituições: ${f.houveApoio ? definir(f.apoioQuais) : 'NÃO'}`,
      `Causa provável: ${definir(f.causaProvavel)}`,
      `Situação do local: ${definir(f.situacaoDoLocal)}`,
      `AVCB: ${f.avcb === 'sim' ? 'SIM' : f.avcb === 'nao' ? 'NÃO' : 'NÃO SE APLICA'}`,
      ...(f.areaAtingida ? [`Área atingida: ${String(f.areaAtingida).replace('.', ',')} ${f.areaUnidade === 'ha' ? 'ha' : 'm²'}`] : []),
    );
  }
  return linhas.join('\n');
}
