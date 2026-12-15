// Os Incêndios florestais (6.210.4, RN-163): o relatório da DInter/1, pronto por dia de serviço. Entram os incêndios em vegetação finalizados como "Atendida"; a área é a informada ao finalizar, e o tempo
// de atuação sai dos horários que as guarnições marcaram (da primeira chegada à última saída do local).
import { useQuery } from '@tanstack/react-query';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { baixarIncendios, consultaIncendios } from '@/api/ocorrencias-consultas';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Vazio } from '@/componentes/resposta/Vazio';
import { BotaoExportar } from './BotaoExportar';
import { areaInformada, diaCompleto, duracao, hora } from './formatos';
import { SeletorDeDia, useHojeDeServico } from './SeletorDeDia';
import { FalhaDoServico } from './TelaDeOcorrencias';

export function IncendiosFlorestais({ busca, aoMudar }: { busca: { dia?: string }; aoMudar: (dia: string) => void }) {
  const hoje = useHojeDeServico();
  const dia = busca.dia ?? hoje;
  const consulta = useQuery(consultaIncendios(dia, hoje));
  const r = consulta.data;
  return (
    <Moldura
      titulo="Incêndios florestais"
      ajuda="ocorrencias"
      subtitulo={`Dia de serviço de ${diaCompleto(dia)}. Os incêndios em vegetação finalizados como "Atendida", com a área e o tempo de atuação.`}
      contexto={
        <>
          <SeletorDeDia dia={dia} aoEscolher={aoMudar} />
          <BotaoExportar baixar={() => baixarIncendios(dia)} />
        </>
      }
    >
      {!r ? (
        consulta.isError ? (
          consulta.error instanceof ErroApi && consulta.error.status === 403 ? (
            <Vazio titulo="Você não vê os incêndios florestais." frase={mensagemDe(consulta.error)} />
          ) : (
            <FalhaDoServico erro={mensagemDe(consulta.error)} tentar={() => void consulta.refetch()} />
          )
        ) : (
          <Espera altura={240} />
        )
      ) : (
        <div className="grid gap-3">
          {r.parcial && (
            <p role="note" className="rounded-controle border border-linha bg-passa px-3 py-2 text-apoio">
              Você vê só as ocorrências a que tem acesso, por estar numa guarnição que atendeu: o relatório pode ficar abaixo do do dia.
            </p>
          )}
          <div className="relative overflow-x-auto rounded-xl border border-linha bg-superficie">
            <table className="w-full min-w-190 border-collapse text-corpo">
              <caption className="sr-only">Incêndios florestais do dia de serviço de {diaCompleto(dia)}</caption>
              <thead>
                <tr className="text-left text-apoio text-apagado">
                  {[['Acionada', ''], ['Onde', ''], ['O que queimou', ''], ['Área atingida', 'text-right'], ['Tempo de atuação', 'text-right'], ['Guarnições', '']].map(([t, c]) => (
                    <th key={t} scope="col" className={`px-3 py-2 font-semibold whitespace-nowrap ${c}`}>
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.incendios.length ? (
                  r.incendios.map((i) => (
                    <tr key={i.id} className="border-t border-linha align-top">
                      <td className="px-3 py-2.5 font-cond text-nome font-bold whitespace-nowrap">{hora(i.acionadaEm)}</td>
                      <td className="px-3 py-2.5">
                        {i.municipio}
                        <small className="block text-apoio text-apagado">{i.sbSigla}</small>
                      </td>
                      <td className="px-3 py-2.5 font-semibold">{i.subgrupo}</td>
                      <td className="px-3 py-2.5 text-right font-cond text-nome font-semibold whitespace-nowrap">{i.area ? areaInformada(i.area) : <span className="font-sans text-corpo font-normal text-apagado">Não informada</span>}</td>
                      <td className="px-3 py-2.5 text-right font-cond text-nome font-semibold whitespace-nowrap">
                        {i.tempoDeAtuacaoMinutos === null ? <span className="font-sans text-corpo font-normal text-apagado">Sem horários</span> : duracao(i.tempoDeAtuacaoMinutos)}
                      </td>
                      <td className="px-3 py-2.5">{i.guarnicoes.length ? i.guarnicoes.join(', ') : <span className="text-apagado">Nenhuma</span>}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-apagado">
                      Nenhum incêndio em vegetação atendido neste dia.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="max-w-prose text-apoio text-apagado">
            O tempo de atuação vai da primeira chegada ao local até a última saída do local, entre as guarnições. A área é a informada ao finalizar, em m² ou hectare, como foi digitada.
          </p>
        </div>
      )}
    </Moldura>
  );
}
