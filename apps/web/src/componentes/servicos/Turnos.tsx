import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LetraTurno, type Servico, type TurnoSalvo } from 'contratos';
import { duracaoMinutos } from 'dominio';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaItensDoEse, marcarTurnoNoEse } from '@/api/ese';
import { atualizarServicos, editarTurno, incluirTurno, removerTurno } from '@/api/servicos';
import { EtiquetaPendente, usePendencia, useSincronizar, useTrava } from '@/componentes/AlteracoesPendentes';
import { CampoDoEse } from '@/componentes/ese/CampoDoEse';
import { Secao } from '@/componentes/militares/Secao';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { ReguaDoDia } from '@/componentes/servicos/ReguaDoDia';
import { estiloDaCor } from '@/lib/cores';
import { opcoesDoTipo } from '@/lib/ese';
import { textoDuracao } from '@/lib/turnos';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { useAviso } from '@/componentes/resposta/useAviso';
import { horarioDoTurno } from '@/lib/horario';

/** Turnos dentro do serviço: cada linha grava sozinha. */
export function Turnos({ servico }: { servico: Servico }) {
  const [novo, setNovo] = useState(false);
  const livre = LetraTurno.options.find((l) => !servico.turnos.some((t) => t.letra === l)) ?? 'A';
  return (
    <Secao titulo="Turnos">
      <ReguaDoDia servico={servico} />
      <ul className="grid gap-2">
        {servico.turnos.map((t) => <LinhaTurno key={t.id} servico={servico} turno={t} />)}
        {novo && <LinhaTurno servico={servico} padrao={{ letra: livre, inicio: '08:00', fim: '20:00' }} aoCancelar={() => setNovo(false)} />}
      </ul>
      {servico.turnos.length === 0 && !novo && <p className="text-sm text-apagado">Nenhum turno ainda.</p>}
      {!novo && !servico.herdadoDe && (
        <Button type="button" variant="secundario" size="sm" className="mt-3" onClick={() => setNovo(true)}>
          Incluir turno
        </Button>
      )}
    </Secao>
  );
}

/** Duração calculada pelo horário digitado; null enquanto o horário não vale. */
function duracaoDe(inicio: string, fim: string): string | null {
  try {
    return textoDuracao(duracaoMinutos(inicio, fim));
  } catch {
    return null;
  }
}

/** A duração em destaque, no bloco com a cor do serviço. */
function BlocoDeDuracao({ cor, duracao }: { cor: string; duracao: string | null }) {
  return duracao ? (
    <span className="rounded px-2.5 py-0.5 font-cond text-base font-semibold" style={estiloDaCor(cor)}>
      {duracao}
    </span>
  ) : (
    <span className="rounded bg-fundo px-2.5 py-0.5 font-cond text-base font-semibold text-apagado">—</span>
  );
}

function LinhaTurno({
  servico,
  turno,
  padrao,
  aoCancelar,
}: {
  servico: Servico;
  turno?: TurnoSalvo;
  padrao?: { letra: LetraTurno; inicio: string; fim: string };
  aoCancelar?: () => void;
}) {
  const queryClient = useQueryClient();
  const confirmar = useConfirmar();
  const avisar = useAviso();
  const itensDoEse = useQuery(consultaItensDoEse);
  const base = turno ?? padrao!;
  const [letra, setLetra] = useState<LetraTurno>(base.letra);
  const [inicio, setInicio] = useState(base.inicio);
  const [fim, setFim] = useState(base.fim);
  const [erro, setErro] = useState<string | null>(null);
  const assinatura = (l: string, i: string, f: string) => `${l}|${i}|${f}`;
  // o último gravado: o que difere dele é alteração pendente
  const [salvo, setSalvo] = useState(() => assinatura(base.letra, base.inicio, base.fim));
  const sujo = assinatura(letra, inicio, fim) !== salvo;
  usePendencia(`turno-${turno?.id ?? 'novo'}`, sujo);
  // o turno mudou no servidor (outra pessoa gravou): a linha limpa mostra o novo; a suja guarda o que foi digitado (a linha não é recriada: a chave é só o id)
  // (a linha nova não acompanha o servidor: a letra livre que ela sugere pode mudar sem a pessoa ter mexido)
  useSincronizar(turno ? assinatura(turno.letra, turno.inicio, turno.fim) : salvo, sujo, () => {
    setErro(null);
    setLetra(base.letra);
    setInicio(base.inicio);
    setFim(base.fim);
    setSalvo(assinatura(base.letra, base.inicio, base.fim));
  });
  const nome = turno ? `turno ${turno.letra}` : 'turno novo';
  const duracao = duracaoDe(inicio, fim);

  const { salvando, travar } = useTrava();
  const salvar = travar(gravar);
  async function gravar() {
    setErro(null);
    try {
      if (turno) await editarTurno(turno.id, { letra, inicio, fim });
      else await incluirTurno(servico.id, { letra, inicio, fim });
      setSalvo(assinatura(letra, inicio, fim));
      atualizarServicos(queryClient);
      aoCancelar?.();
    } catch (err) {
      setErro(mensagemDe(err));
    }
  }
  async function remover() {
    if (!(await confirmar({ titulo: 'Remover o turno?', texto: `Turno ${turno!.letra} (${horarioDoTurno(turno!.inicio, turno!.fim)}) de ${servico.nome}.`, verbo: 'Remover', perigoso: true }))) return;
    try {
      await removerTurno(turno!.id);
      atualizarServicos(queryClient);
      avisar({ texto: `Turno ${turno!.letra} de ${servico.nome} removido.` });
    } catch (err) {
      avisar({ texto: mensagemDe(err), erro: true });
    }
  }

  // o turno de um serviço herdado (6.98.5) só se lê: os campos ficam desabilitados e nada vira pendência (6.223)
  const lido = Boolean(servico.herdadoDe);

  return (
    <li className="grid gap-1 rounded-lg border border-linha px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <Selecao aria-label={`Letra do ${nome}`} value={letra} disabled={lido} onChange={(e) => { if (!lido) setLetra(LetraTurno.parse(e.target.value)); }} className="w-16">
          {LetraTurno.options.map((l) => <option key={l} value={l}>{l}</option>)}
        </Selecao>
        <Input aria-label={`Início do ${nome}`} type="time" value={inicio} disabled={lido} onChange={(e) => { if (!lido) setInicio(e.target.value); }} className="w-28" />
        <span className="text-apagado">às</span>
        <Input aria-label={`Fim do ${nome}`} type="time" value={fim} disabled={lido} onChange={(e) => { if (!lido) setFim(e.target.value); }} className="w-28" />
        <BlocoDeDuracao cor={servico.cor} duracao={duracao} />
        {/* o turno de um serviço herdado (6.98.5) só se lê */}
        {!servico.herdadoDe && (
          <span className="ml-auto flex items-center gap-2">
            <EtiquetaPendente sujo={sujo} />
            {/* a linha gravada só mostra Salvar quando muda; a linha nova sempre */}
            {(sujo || !turno) && (
              <Button type="button" size="sm" variant="principal" disabled={salvando} onClick={() => void salvar()} aria-label={`Salvar ${nome}`}>
                Salvar
              </Button>
            )}
            {turno ? (
              <Button type="button" size="sm" variant="discreto" onClick={() => void remover()} aria-label={`Remover ${nome}`}>
                Remover
              </Button>
            ) : (
              <Button type="button" size="sm" variant="discreto" onClick={aoCancelar}>
                Cancelar
              </Button>
            )}
          </span>
        )}
      </div>
      {/* 6.264.1: o turno do ESE grava ao escolher, por rota própria; o turno novo só ganha a equivalência depois de salvo */}
      {turno && (
        <CampoDoEse
          id={`ese-turno-${turno.id}`}
          rotulo="Turno (ESE)"
          valor={turno.eseTurnoId ?? null}
          opcoes={itensDoEse.data && opcoesDoTipo(itensDoEse.data, 'turno', turno.eseTurnoId ?? null)}
          desabilitado={lido}
          className="sm:max-w-sm"
          aoEscolher={async (itemId) => {
            await marcarTurnoNoEse(turno.id, itemId);
            atualizarServicos(queryClient);
          }}
        />
      )}
      {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
    </li>
  );
}
