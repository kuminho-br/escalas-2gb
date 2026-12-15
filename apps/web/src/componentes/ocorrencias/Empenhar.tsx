// Empenhar uma guarnição (6.210.2): primeiro as da SB da ocorrência. A disponível se empenha; a que está voltando se desvia para cá; as outras aparecem sem botão, com o
// motivo. Quem estava na guarnição naquela hora a API guarda no empenho.
import type { GuarnicaoDoDia, Ocorrencia } from 'contratos';
import { useId, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import type { Acoes } from '@/api/ocorrencias';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { cn } from '@/lib/utils';
import { faseComHora, hora, tituloDe, useAgora } from './formatos';
import { nomeDaGuarnicao } from './GuarnicoesDoDia';
import { Janela } from './Janela';
import { IconeDaViatura } from './pecas';

export function Empenhar({ ocorrencia: o, guarnicoes, ocorrencias, acoes, aoFechar }: { ocorrencia: Ocorrencia; guarnicoes: GuarnicaoDoDia[]; ocorrencias: Ocorrencia[]; acoes: Acoes; aoFechar: () => void }) {
  const avisar = useAviso();
  const agora = useAgora();
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState<string | null>(null);

  async function empenhar(g: GuarnicaoDoDia, desviarDe: string | null) {
    setGravando(g.id);
    setErro(null);
    try {
      await acoes.empenhar(o.id, desviarDe ? { guarnicaoId: g.id, desviarDe } : { guarnicaoId: g.id });
      const de = g.situacao.tipo === 'empenhada' && ocorrencias.find((x) => x.id === (g.situacao as { ocorrenciaId: string }).ocorrenciaId);
      avisar({ texto: `${nomeDaGuarnicao(g)} empenhada às ${hora(new Date())}${desviarDe ? `, desviada de ${de ? tituloDe(de) : 'outra ocorrência'}` : ''}.` });
      aoFechar();
    } catch (e) {
      setErro(mensagemDe(e));
      setGravando(null);
    }
  }

  const linhas = { ocorrencia: o, ocorrencias, gravando, aoEmpenhar: empenhar };
  return (
    <Janela
      titulo="Empenhar guarnição"
      descricao={`${tituloDe(o)}, ${o.municipio.nome}. Quem está escalado em cada uma vem da escala de agora.`}
      aoFechar={aoFechar}
      nota={`A hora do empenho é a de agora, ${hora(agora)}.`}
      erro={erro}
      rodape={
        <Button type="button" variant="secundario" onClick={aoFechar}>
          Fechar
        </Button>
      }
    >
      <Grupo titulo={`Da ${o.unidade.sigla}`} guarnicoes={guarnicoes.filter((g) => g.unidadeId === o.unidade.id)} {...linhas} />
      <Grupo titulo="Das outras SBs" guarnicoes={guarnicoes.filter((g) => g.unidadeId !== o.unidade.id)} {...linhas} />
      <p className="text-apoio text-apagado">A guarnição que está voltando pode ser desviada: a volta da outra ocorrência fica encerrada, com a marca "desviada".</p>
    </Janela>
  );
}

type DaLinha = { ocorrencia: Ocorrencia; ocorrencias: Ocorrencia[]; gravando: string | null; aoEmpenhar: (g: GuarnicaoDoDia, desviarDe: string | null) => void };

function Grupo({ titulo, guarnicoes, ...resto }: { titulo: string; guarnicoes: GuarnicaoDoDia[] } & DaLinha) {
  const id = useId();
  if (!guarnicoes.length) return null;
  return (
    <div className="grid gap-1.5">
      <h3 id={id} className="text-apoio font-semibold text-apagado">
        {titulo}
      </h3>
      <ul aria-labelledby={id} className="grid gap-1.5">
        {guarnicoes.map((g) => (
          <Linha key={g.id} guarnicao={g} {...resto} />
        ))}
      </ul>
    </div>
  );
}

function Linha({ guarnicao: g, ocorrencia: o, ocorrencias, gravando, aoEmpenhar }: { guarnicao: GuarnicaoDoDia } & DaLinha) {
  const viatura = nomeDaGuarnicao(g);
  const s = g.situacao;
  const dentro = o.empenhos.some((e) => e.guarnicao.id === g.id);
  const voltando = s.tipo === 'empenhada' && (s.fase === 'saiu_do_local' || s.fase === 'saiu_do_hospital') && !!g.empenhoAbertoId;
  const pode = !dentro && !g.baixa && (s.tipo === 'disponivel' || voltando);
  const chefe = (g.escalados.find((m) => m.chefe) ?? g.escalados[0])?.nome;
  let situacao: string;
  if (dentro) situacao = 'Já está nesta ocorrência';
  else if (s.tipo === 'indisponivel') situacao = s.motivo;
  else if (g.baixa) situacao = `Baixada: ${g.baixa.motivo}`;
  else if (s.tipo === 'disponivel') situacao = 'Disponível';
  else {
    const outra = ocorrencias.find((x) => x.id === s.ocorrenciaId);
    situacao = `${outra ? tituloDe(outra) : s.natureza}, ${faseComHora(s.fase, s.desde)}`;
  }
  return (
    <li
      aria-label={viatura}
      className={cn('grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 rounded-controle border border-linha px-2.5 py-1.5 sm:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1.3fr)_auto]', (dentro || s.tipo === 'indisponivel') && 'bg-passa text-apagado', s.tipo === 'indisponivel' && 'border-dashed')}
    >
      <span className="flex items-center gap-1.5">
        <IconeDaViatura tipo={g.tipoViatura} />
        <b className="font-cond text-nome leading-none font-semibold">{viatura}</b>
      </span>{' '}
      <span className="text-apoio max-sm:col-start-1">
        {chefe ?? 'Ninguém escalado'} {g.escalados.length > 0 && <small className="block text-apagado">{g.escalados.length} na guarnição</small>}
      </span>{' '}
      <span className={cn('text-apoio max-sm:col-span-2', pode && s.tipo === 'disponivel' ? 'font-semibold text-aprovado' : 'text-apagado')}>{situacao}</span>
      {pode && (
        <Button
          variant={voltando ? 'secundario' : 'principal'}
          size="sm"
          className="max-sm:col-start-2 max-sm:row-start-1 max-md:h-11"
          aria-label={voltando ? `Desviar para cá: ${viatura}` : `Empenhar ${viatura}`}
          disabled={gravando !== null}
          onClick={() => aoEmpenhar(g, voltando ? g.empenhoAbertoId : null)}
        >
          {voltando ? 'Desviar para cá' : 'Empenhar'}
        </Button>
      )}
    </li>
  );
}
