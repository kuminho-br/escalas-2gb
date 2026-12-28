import type { ReactNode } from 'react';
import type { CandidatoEmChoque, MarcaDeNota as MarcaDaNota } from 'contratos';
import { CotaDeSaldo } from '@/componentes/CotaDeSaldo';
import { Placa } from '@/componentes/Placa';
import { NotaNaLista } from '@/componentes/militares/MarcaDeNota';
import { Button } from '@/componentes/ui/button';
import { hoje } from '@/lib/meses';
import { cn } from '@/lib/utils';
import { horarioDoTurno } from '@/lib/horario';

/** Quem só não pode porque choca: a placa com a frase do que choca e, quando dá para resolver, o botão de tirar de lá e escalar aqui. */
/**
 * Onde fica a barra de PJES ou de diárias na placa do Em choque (6.286, opção C do usuário): `botao` é na linha do botão "Tirar de … e escalar aqui", à direita dele (ou sozinha nessa linha, sem botão), onde nos outros
 * grupos fica a ação; `nome` é na linha do nome, à direita; `linha` é numa linha própria, abaixo da frase do choque. Trocar a posição é mudar esta constante.
 */
export const POSICAO_DA_BARRA_NO_CHOQUE: 'nome' | 'linha' | 'botao' = 'botao';

export function ItemEmChoque({ c, dataDaVaga, salvando, aoResolver, rotuloDoBotao, impede, marca, barraDoServico }: {
  c: CandidatoEmChoque;
  dataDaVaga: string;
  salvando: boolean;
  aoResolver: (s: CandidatoEmChoque['servicos'][number]) => void;
  /** o que o botão diz, no lugar de "Tirar de … e escalar aqui" (o "Trocar" da Grade diz "Tirar e trocar", 6.174.1) */
  rotuloDoBotao?: string;
  /** a recusa da troca disse que é este militar quem impede (6.176): a linha ganha o contorno de alerta, como nas outras seções do "Trocar" */
  impede?: boolean;
  /** a nota aberta das Escalas do militar (6.237, 6.249, 6.253): a faixa vinho é a borda esquerda da placa, e a primeira nota fica dentro dela, depois de um fio */
  marca?: MarcaDaNota;
  /** 6.282 e 6.286: a barra de PJES ou de diárias do mês do serviço que a placa mostra (o `s`); nula nos serviços sem tipo extra */
  barraDoServico?: (s: CandidatoEmChoque['servicos'][number]) => ReactNode;
}) {
  // o serviço que mostra: o primeiro que dá para resolver (o Saldo, para o Adm no expediente); senão, o primeiro
  const s = c.servicos.find((x) => x.choque.podeResolver) ?? c.servicos[0]!;
  const ch = s.choque;
  const frase = ch.tipo === 'expediente'
    ? 'De expediente neste dia.'
    : `Já está em ${ch.servico} das ${horarioDoTurno(ch.inicio, ch.fim)}${ch.data === dataDaVaga ? '' : ` do dia ${ch.data.slice(8)}/${ch.data.slice(5, 7)}`} (${[ch.escala, ch.unidadeSigla].filter(Boolean).join(', ')}).`;
  const barra = barraDoServico?.(s) ?? null;
  const botao = rotuloDoBotao ?? (ch.tipo === 'alocacao' ? `Tirar de ${ch.servico} e escalar aqui` : 'Tirar do expediente e escalar aqui');
  const botaoDeResolver = (
    <Button type="button" variant="secundario" size="sm" disabled={salvando} aria-label={`${botao}: ${c.posto} ${c.nomeGuerra}`} onClick={() => aoResolver(s)} className="justify-self-start">
      {botao}
    </Button>
  );
  return (
    <li data-impede={impede ? '' : undefined} data-faixa-de-nota={marca ? '' : undefined} className={cn('grid gap-1.5', impede && 'rounded-md border border-alerta p-1.5 ring-2 ring-alerta')}>
      <Placa
        patente={c.posto} nome={c.nomeGuerra} matricula={c.matricula} estado="choque" choque={frase}
        antesDaMatricula={c.saldos ? <CotaDeSaldo feitos={c.saldos.feitos} total={c.saldos.total} /> : undefined}
        extra={c.unidade || (barra && POSICAO_DA_BARRA_NO_CHOQUE === 'nome') ? <span className="flex flex-wrap items-center gap-x-2">{c.unidade && <span className="font-semibold">{c.unidade}</span>}{barra && POSICAO_DA_BARRA_NO_CHOQUE === 'nome' && <span className="ml-auto text-tinta">{barra}</span>}</span> : undefined}
        // a faixa da placa (a do serviço, em cinza) vira a do vinho da nota, e a nota entra na placa (6.253)
        className={marca ? '[&>[data-faixa-servico]]:bg-vinho-texto' : undefined}
        nota={marca ? <NotaNaLista marca={marca} hoje={hoje()} noCartao /> : undefined}
      />
      {barra && POSICAO_DA_BARRA_NO_CHOQUE === 'linha' && <div className="text-tinta">{barra}</div>}
      {/* a linha da ação (6.286): o botão (quando dá para resolver) e, à direita dele, a barra do mês; sem botão, a barra fica sozinha na linha, à direita. Sem barra, só o botão, como sempre foi (o Trocar) */}
      {barra && POSICAO_DA_BARRA_NO_CHOQUE === 'botao' ? (
        <div data-linha-da-acao className="flex flex-wrap items-center justify-between gap-2">
          {ch.podeResolver && botaoDeResolver}
          <span className="ml-auto text-tinta">{barra}</span>
        </div>
      ) : (
        ch.podeResolver && botaoDeResolver
      )}
    </li>
  );
}
