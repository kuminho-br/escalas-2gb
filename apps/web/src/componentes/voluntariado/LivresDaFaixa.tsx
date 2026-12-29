import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { horarioDoTurno } from '@/lib/horario';
import { mensagemDe } from '@/api/cliente';
import { consultaLivresNaFaixa } from '@/api/voluntariado';
import { Espera } from '@/componentes/resposta/Espera';
import { diaEMes, type CelulaDaVisao } from './VisaoDoMes';

/**
 * Quem está livre na faixa tocada (6.319), lido na hora do toque. Cada linha tem o posto, o nome de guerra, a seção e a marca "PJES" de quem tem o atributo, na ordem da lista do Voluntariado;
 * tocar no nome abre o calendário desse militar no Voluntariado. Com `soPjes`, ficam só os PJES (a mesma leitura, filtrada aqui). Com duas colunas (a partir de 1024 px) o painel fica parado ao lado da tabela, abaixo do topo fixo,
 * e rola por dentro se a lista passar da tela.
 */
export function LivresDaFaixa({ unidadeId, mes, celula, soPjes }: { unidadeId: string; mes: string; celula: CelulaDaVisao; soPjes: boolean }) {
  const consulta = useQuery(consultaLivresNaFaixa(unidadeId, celula));
  const livres = (consulta.data ?? []).filter((l) => !soPjes || l.voluntarioPjes);
  return (
    <section id="vm-lista" aria-label="Quem está livre" className="grid content-start gap-3 rounded-md border border-linha bg-superficie p-3 lg:sticky lg:top-[calc(var(--faixa)+4.5rem)] lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
      <h2 className="font-cond text-bloco font-semibold">Livres em {diaEMes(celula.data)}, {horarioDoTurno(celula.inicio, celula.fim)}</h2>
      {consulta.isPending && <Espera />}
      {consulta.error && <p role="alert" className="text-alerta">{mensagemDe(consulta.error)}</p>}
      {consulta.data && livres.length === 0 && <p className="text-corpo text-apagado">Ninguém livre neste horário.</p>}
      {livres.length > 0 && (
        <ul className="grid gap-1">
          {livres.map((l) => (
            <li key={l.militarId}>
              <Link to="/voluntariado" search={{ mes, militar: l.militarId }} className="flex flex-wrap items-baseline gap-x-2 rounded-md border border-linha px-3 py-2 text-sm hover:bg-accent">
                <span className="text-xs text-apagado">{l.posto}</span>
                <span className="font-cond text-base font-semibold">{l.nomeGuerra}</span>
                <span className="ml-auto flex items-center gap-1.5 text-xs text-apagado">
                  {l.secao}
                  {l.voluntarioPjes && <span className="rounded border border-linha px-1.5">PJES</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
