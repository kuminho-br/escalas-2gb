import { useQuery } from '@tanstack/react-query';
import { nomeDoMes, type RegistroDeAlteracao } from 'contratos';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { consultaRegistroDoVoluntariado } from '@/api/voluntariado';

const FORMATO = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', dateStyle: 'short', timeStyle: 'short' });
/** "25/11/2026 às 11:30", no horário de Recife. */
const quando = (iso: string) => FORMATO.format(new Date(iso)).replace(', ', ' às ');

/** "por 1º Sgt NOGUEIRA · data" (ou "ao ser escalado por …" no que um serviço apagou); sem sessão (carga), só a data. */
const rodape = (r: RegistroDeAlteracao) => (r.por ? `${r.tipo === 'voluntariado_apagado' ? 'ao ser escalado por' : 'por'} ${r.por.patente} ${r.por.nomeGuerra} · ${quando(r.em)}` : quando(r.em));

/** A frase do registro com o "Dia N:" do começo em negrito; as linhas antigas (o mês inteiro) vêm sem ele. */
function Frase({ texto }: { texto: string }) {
  const dia = /^(Dia \d+:)\s(.*)$/.exec(texto);
  if (!dia) return <span>{texto}</span>;
  return (
    <span>
      <strong className="font-semibold">{dia[1]}</strong> {dia[2]}
    </span>
  );
}

/**
 * O que outra pessoa mudou no voluntariado do militar neste mês e o que um serviço apagou, do mais novo para o mais velho. Sem linhas, o quadro não aparece.
 * `quem` é o militar ("Sd FONSECA"), ou null quando é o próprio.
 */
export function RegistroDeCorrecoes({ militarId, mes, quem }: { militarId: string; mes: string; quem: string | null }) {
  const registro = useQuery(consultaRegistroDoVoluntariado(militarId, mes));
  // sem permissão (ou militar sem registro) não há o que mostrar: o quadro some, sem aviso
  const semAcesso = registro.error instanceof ErroApi && [403, 404].includes(registro.error.status);
  if (!registro.data?.length && (semAcesso || !registro.error)) return null;
  return (
    <section aria-label="Correções" className="grid gap-2 rounded-xl border border-linha bg-superficie p-4">
      <h3 className="font-cond text-lg font-semibold">Correções</h3>
      <p className="text-apoio text-apagado">{`O que outra pessoa mudou no ${quem ? `voluntariado do ${quem}` : 'seu voluntariado'} em ${nomeDoMes(mes)}, e o que um serviço apagou.`}</p>
      {registro.error && <p role="alert" className="text-sm text-alerta">{mensagemDe(registro.error)}</p>}
      <ul className="grid gap-2">
        {registro.data?.map((r) => (
          <li key={r.id} className="grid gap-0.5 border-t border-linha pt-2 first:border-t-0 first:pt-0">
            <Frase texto={r.texto} />
            <span className="text-apoio text-apagado">{rodape(r)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
