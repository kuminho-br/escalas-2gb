import { textoHora, type CandidatoEmChoque } from 'contratos';
import { CotaDeSaldo } from '@/componentes/CotaDeSaldo';
import { Placa } from '@/componentes/Placa';
import { Button } from '@/componentes/ui/button';

/** Quem só não pode porque choca: a placa com a frase do que choca e, quando dá para resolver, o botão de tirar de lá e escalar aqui. */
export function ItemEmChoque({ c, dataDaVaga, salvando, aoResolver, rotuloDoBotao }: { c: CandidatoEmChoque; dataDaVaga: string; salvando: boolean; aoResolver: (s: CandidatoEmChoque['servicos'][number]) => void; /** o que o botão diz, no lugar de "Tirar de … e escalar aqui" (o "Trocar" da Grade diz "Tirar e trocar", 6.174.1) */ rotuloDoBotao?: string }) {
  // o serviço que mostra: o primeiro que dá para resolver (o Saldo, para o Adm no expediente); senão, o primeiro
  const s = c.servicos.find((x) => x.choque.podeResolver) ?? c.servicos[0]!;
  const ch = s.choque;
  const frase = ch.tipo === 'expediente'
    ? 'De expediente neste dia.'
    : `Já está em ${ch.servico} das ${textoHora(ch.inicio)} às ${textoHora(ch.fim)}${ch.data === dataDaVaga ? '' : ` do dia ${ch.data.slice(8)}/${ch.data.slice(5, 7)}`} (${[ch.escala, ch.unidadeSigla].filter(Boolean).join(', ')}).`;
  const botao = rotuloDoBotao ?? (ch.tipo === 'alocacao' ? `Tirar de ${ch.servico} e escalar aqui` : 'Tirar do expediente e escalar aqui');
  return (
    <li className="grid gap-1.5">
      <Placa
        patente={c.posto} nome={c.nomeGuerra} matricula={c.matricula} estado="choque" choque={frase}
        antesDaMatricula={c.saldos ? <CotaDeSaldo feitos={c.saldos.feitos} total={c.saldos.total} /> : undefined}
        extra={c.unidade ? <span className="font-semibold">{c.unidade}</span> : undefined}
      />
      {ch.podeResolver && (
        <Button type="button" variant="secundario" size="sm" disabled={salvando} aria-label={`${botao}: ${c.posto} ${c.nomeGuerra}`} onClick={() => aoResolver(s)} className="justify-self-start">
          {botao}
        </Button>
      )}
    </li>
  );
}
