import { textoHora, type CandidatoEmChoque, type MarcaDeNota as MarcaDaNota } from 'contratos';
import { CotaDeSaldo } from '@/componentes/CotaDeSaldo';
import { Placa } from '@/componentes/Placa';
import { FAIXA_DE_NOTA_NA_LISTA, MarcaDeNota, TextoDaNota } from '@/componentes/militares/MarcaDeNota';
import { Button } from '@/componentes/ui/button';
import { hoje } from '@/lib/meses';
import { cn } from '@/lib/utils';

/** Quem só não pode porque choca: a placa com a frase do que choca e, quando dá para resolver, o botão de tirar de lá e escalar aqui. */
export function ItemEmChoque({ c, dataDaVaga, salvando, aoResolver, rotuloDoBotao, impede, marca, notaAberta, aoTocarNaNota }: {
  c: CandidatoEmChoque;
  dataDaVaga: string;
  salvando: boolean;
  aoResolver: (s: CandidatoEmChoque['servicos'][number]) => void;
  /** o que o botão diz, no lugar de "Tirar de … e escalar aqui" (o "Trocar" da Grade diz "Tirar e trocar", 6.174.1) */
  rotuloDoBotao?: string;
  /** a recusa da troca disse que é este militar quem impede (6.176): a linha ganha o contorno de alerta, como nas outras seções do "Trocar" */
  impede?: boolean;
  /** a nota aberta das Escalas do militar (6.237, 6.248): a etiqueta depois do nome e a faixa na borda; tocar nela mostra o texto da primeira nota */
  marca?: MarcaDaNota;
  notaAberta?: boolean;
  aoTocarNaNota?: () => void;
}) {
  // o serviço que mostra: o primeiro que dá para resolver (o Saldo, para o Adm no expediente); senão, o primeiro
  const s = c.servicos.find((x) => x.choque.podeResolver) ?? c.servicos[0]!;
  const ch = s.choque;
  const frase = ch.tipo === 'expediente'
    ? 'De expediente neste dia.'
    : `Já está em ${ch.servico} das ${textoHora(ch.inicio)} às ${textoHora(ch.fim)}${ch.data === dataDaVaga ? '' : ` do dia ${ch.data.slice(8)}/${ch.data.slice(5, 7)}`} (${[ch.escala, ch.unidadeSigla].filter(Boolean).join(', ')}).`;
  const botao = rotuloDoBotao ?? (ch.tipo === 'alocacao' ? `Tirar de ${ch.servico} e escalar aqui` : 'Tirar do expediente e escalar aqui');
  return (
    <li data-impede={impede ? '' : undefined} data-faixa-de-nota={marca ? '' : undefined} className={cn('grid gap-1.5', marca && FAIXA_DE_NOTA_NA_LISTA, impede && 'rounded-md border border-alerta p-1.5 ring-2 ring-alerta')}>
      <Placa
        patente={c.posto} nome={c.nomeGuerra} matricula={c.matricula} estado="choque" choque={frase}
        depoisDoNome={marca ? <MarcaDeNota marca={marca} hoje={hoje()} aoTocar={aoTocarNaNota} aberta={notaAberta} className="ml-1.5 align-middle" /> : undefined}
        antesDaMatricula={c.saldos ? <CotaDeSaldo feitos={c.saldos.feitos} total={c.saldos.total} /> : undefined}
        extra={c.unidade ? <span className="font-semibold">{c.unidade}</span> : undefined}
      />
      {marca && notaAberta && <TextoDaNota marca={marca} hoje={hoje()} />}
      {ch.podeResolver && (
        <Button type="button" variant="secundario" size="sm" disabled={salvando} aria-label={`${botao}: ${c.posto} ${c.nomeGuerra}`} onClick={() => aoResolver(s)} className="justify-self-start">
          {botao}
        </Button>
      )}
    </li>
  );
}
