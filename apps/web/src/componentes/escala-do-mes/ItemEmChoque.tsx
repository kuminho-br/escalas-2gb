import type { ReactNode } from 'react';
import { textoHora, type CandidatoEmChoque, type MarcaDeNota as MarcaDaNota } from 'contratos';
import { CotaDeSaldo } from '@/componentes/CotaDeSaldo';
import { Placa } from '@/componentes/Placa';
import { NotaNaLista } from '@/componentes/militares/MarcaDeNota';
import { Button } from '@/componentes/ui/button';
import { hoje } from '@/lib/meses';
import { cn } from '@/lib/utils';

/** Quem só não pode porque choca: a placa com a frase do que choca e, quando dá para resolver, o botão de tirar de lá e escalar aqui. */
export function ItemEmChoque({ c, dataDaVaga, salvando, aoResolver, rotuloDoBotao, impede, marca, barra }: {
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
  /** 6.282: a barra de PJES ou de diárias do mês (o "Escolher militar" das vagas extras), no fim da placa */
  barra?: ReactNode;
}) {
  // o serviço que mostra: o primeiro que dá para resolver (o Saldo, para o Adm no expediente); senão, o primeiro
  const s = c.servicos.find((x) => x.choque.podeResolver) ?? c.servicos[0]!;
  const ch = s.choque;
  const frase = ch.tipo === 'expediente'
    ? 'De expediente neste dia.'
    : `Já está em ${ch.servico} das ${textoHora(ch.inicio)} às ${textoHora(ch.fim)}${ch.data === dataDaVaga ? '' : ` do dia ${ch.data.slice(8)}/${ch.data.slice(5, 7)}`} (${[ch.escala, ch.unidadeSigla].filter(Boolean).join(', ')}).`;
  const botao = rotuloDoBotao ?? (ch.tipo === 'alocacao' ? `Tirar de ${ch.servico} e escalar aqui` : 'Tirar do expediente e escalar aqui');
  return (
    <li data-impede={impede ? '' : undefined} data-faixa-de-nota={marca ? '' : undefined} className={cn('grid gap-1.5', impede && 'rounded-md border border-alerta p-1.5 ring-2 ring-alerta')}>
      <Placa
        patente={c.posto} nome={c.nomeGuerra} matricula={c.matricula} estado="choque" choque={frase}
        antesDaMatricula={c.saldos ? <CotaDeSaldo feitos={c.saldos.feitos} total={c.saldos.total} /> : undefined}
        extra={c.unidade || barra ? <span className="flex flex-wrap items-center gap-x-2">{c.unidade && <span className="font-semibold">{c.unidade}</span>}{barra && <span className="ml-auto text-tinta">{barra}</span>}</span> : undefined}
        // a faixa da placa (a do serviço, em cinza) vira a do vinho da nota, e a nota entra na placa (6.253)
        className={marca ? '[&>[data-faixa-servico]]:bg-vinho-texto' : undefined}
        nota={marca ? <NotaNaLista marca={marca} hoje={hoje()} noCartao /> : undefined}
      />
      {ch.podeResolver && (
        <Button type="button" variant="secundario" size="sm" disabled={salvando} aria-label={`${botao}: ${c.posto} ${c.nomeGuerra}`} onClick={() => aoResolver(s)} className="justify-self-start">
          {botao}
        </Button>
      )}
    </li>
  );
}
