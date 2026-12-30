import { useQuery } from '@tanstack/react-query';
import type { ServicoDeOutroMes } from 'contratos';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaOutroMes } from '@/api/permutas';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { estiloDaCor } from '@/lib/cores';
import { horarioDoTurno } from '@/lib/horario';
import { normalizarBusca } from '@/lib/texto';
import { classeDaPlaca, diaComMes } from './situacao';

const MSG_MESMO_MES = 'Escolha um dia de outro mês: os deste mês estão na Grade.';
/** O primeiro ano que a API aceita num dia (`Data` dos contratos): o campo de data passa por 0002, 0020 e 0202 enquanto o ano é digitado, e esses não se buscam. */
const ANO_MINIMO = 1900;

/**
 * O "Outro mês" do Registrar permuta (6.325), dentro da caixa da procura pelo nome: o gestor digita o dia, escolhe o militar que tem serviço nele e o serviço, sem carregar a Grade do outro mês.
 * Um dia do mesmo mês do serviço que sai não busca (os desses dias estão na Grade). Cada serviço vem com o motivo de quem não pode trocar: a plaquinha fica à vista, sem clique, com o motivo na dica.
 * "Voltar" devolve a busca de hoje.
 */
export function OutroMes({ sai, mesDoQueSai, unidadeDaGrade, secaoDeQuemSai, colega, aoEscolher, aoVoltar }: {
  /** o serviço que sai */
  sai: string;
  /** "2026-12": o mês dele, do qual a busca por dia foge */
  mesDoQueSai: string;
  /** a unidade de cima, na Grade com "Unidades subordinadas": a chave e os serviços são os dela */
  unidadeDaGrade?: string;
  /** a seção de quem sai: a de outro militar leva a sigla */
  secaoDeQuemSai: string | null;
  /** o colega escolhido agora (a plaquinha dele aparece marcada) */
  colega: string | null;
  aoEscolher: (servico: ServicoDeOutroMes) => void;
  aoVoltar: () => void;
}) {
  const [dia, setDia] = useState('');
  const [texto, setTexto] = useState('');
  const [militarId, setMilitarId] = useState<string | null>(null);
  const completo = /^\d{4}-\d{2}-\d{2}$/.test(dia) && Number(dia.slice(0, 4)) >= ANO_MINIMO;
  const mesmoMes = completo && dia.slice(0, 7) === mesDoQueSai;
  const doDia = useQuery({ ...consultaOutroMes(sai, dia, unidadeDaGrade), enabled: completo && !mesmoMes });
  const servicos = doDia.data?.servicos ?? [];

  const comSecao = (nome: string, sigla: string) => (secaoDeQuemSai !== null && sigla !== secaoDeQuemSai ? `${nome} (${sigla})` : nome);
  // os militares que têm serviço no dia; a busca é a de hoje: nome de guerra (com o posto) ou matrícula (só os dígitos), sem acento nem maiúscula
  const militares = [...new Map(servicos.map((s) => [s.militar.id, s.militar])).values()];
  const procura = normalizarBusca(texto);
  const digitos = /^[\d.\-\s]+$/.test(procura) ? procura.replace(/\D/g, '') : '';
  const achados = procura ? militares.filter((m) => normalizarBusca(m.nome).includes(procura) || (digitos !== '' && m.matricula.replace(/\D/g, '').includes(digitos))).slice(0, 6) : [];
  const escolhido = militarId ? militares.find((m) => m.id === militarId) : undefined;
  const doEscolhido = escolhido ? servicos.filter((s) => s.militar.id === escolhido.id) : [];

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Outro mês</p>
        <Button type="button" variant="link" className="h-auto p-0 max-sm:min-h-11" onClick={aoVoltar}>Voltar</Button>
      </div>
      <Label htmlFor="outro-mes-dia">Dia</Label>
      <Input
        id="outro-mes-dia"
        type="date"
        className="sm:max-w-48"
        value={dia}
        onChange={(e) => {
          setDia(e.target.value);
          setTexto('');
          setMilitarId(null);
        }}
        autoFocus
      />
      {mesmoMes && <p className="text-sm text-apagado">{MSG_MESMO_MES}</p>}
      {completo && !mesmoMes && (
        doDia.error ? (
          <p role="alert" className="text-sm text-alerta">{mensagemDe(doDia.error)}</p>
        ) : doDia.isPending ? (
          <p className="text-sm text-apagado">Buscando os serviços do dia…</p>
        ) : servicos.length === 0 ? (
          <p className="text-sm text-apagado">Nenhum serviço neste dia.</p>
        ) : (
          <>
            <Label htmlFor="outro-mes-militar">Militar (nome de guerra ou matrícula)</Label>
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-apagado" />
              <Input id="outro-mes-militar" type="search" className="pl-9" value={texto} onChange={(e) => { setTexto(e.target.value); setMilitarId(null); }} />
            </div>
            {procura && !escolhido && (
              achados.length > 0 ? (
                <ul aria-label="Militares achados" className="flex flex-wrap gap-1.5">
                  {achados.map((m) => (
                    <li key={m.id}>
                      <Button type="button" variant="secundario" size="sm" className="max-sm:h-11" onClick={() => setMilitarId(m.id)}>{comSecao(m.nome, m.unidadeSigla)}</Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-apagado">Ninguém com esse nome ou matrícula neste dia.</p>
              )
            )}
            {escolhido && (
              <div className="grid gap-1.5">
                <p className="text-sm text-apagado">Serviços de {escolhido.nome} em {diaComMes(dia)}:</p>
                <ul aria-label={`Serviços de ${escolhido.nome} em ${diaComMes(dia)}`} className="flex flex-wrap gap-1.5">
                  {doEscolhido.map((s) => {
                    const livre = s.motivo === null;
                    const marcada = s.alocacaoId === colega;
                    const nome = `${s.servico} ${s.letra}, ${horarioDoTurno(s.inicio, s.fim)}`;
                    return (
                      <li key={s.alocacaoId}>
                        <button
                          type="button"
                          aria-label={livre ? nome : `${nome}: não pode trocar. ${s.motivo}`}
                          aria-disabled={livre ? undefined : true}
                          aria-pressed={livre ? marcada : undefined}
                          title={s.motivo ?? undefined}
                          onClick={() => (livre ? aoEscolher(s) : undefined)}
                          className={classeDaPlaca(livre, marcada)}
                        >
                          <span aria-hidden className="h-[18px] w-5 rounded-sm" style={estiloDaCor(s.cor)} />
                          {s.servico} {s.letra}, {horarioDoTurno(s.inicio, s.fim)}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
