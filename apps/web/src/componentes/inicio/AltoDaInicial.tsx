import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { QuadroDeAvisos as Quadro } from 'contratos';
import type { Eu } from '@/api/eu';
import { ATRASO_DA_CHEGADA, atrasoDaChegada, type Chegada } from '@/componentes/inicio/chegada';
import { QuadroDeAvisos, type PainelDosAvisos } from '@/componentes/inicio/QuadroDeAvisos';
import { dataPorExtenso, saudacao } from '@/lib/saudacao';
import { POSICAO_HORIZONTAL_ESTREITA, POSICAO_VERTICAL } from '@/lib/transicao-login/recorte';
import { cn } from '@/lib/utils';

const porCento = (f: number) => `${f * 100}%`;
// o mesmo recorte da animação do login (recorte.ts): quem muda um muda o outro
const CORTE = { '--corte-largo': `center ${porCento(POSICAO_VERTICAL)}`, '--corte-estreito': `${porCento(POSICAO_HORIZONTAL_ESTREITA)} ${porCento(POSICAO_VERTICAL)}` } as CSSProperties;

/**
 * O alto da tela inicial (6.102.1): a foto com a saudação em cima e a busca embaixo, e o painel de avisos ao lado (a partir de 1024 px, na mesma altura;
 * abaixo disso, logo embaixo da foto). Sem aviso e sem poder publicar, a foto ocupa a linha. As marcas `data-faixa-boas-vindas` e
 * `data-saudacao-da-faixa` são por onde a animação do login pousa.
 */
export function AltoDaInicial({ eu, agora, avisos, painelDosAvisos, chegadaDaSaudacao, chegadaDosCartoes, busca }: {
  eu: Eu;
  agora: Date;
  avisos?: Quadro;
  painelDosAvisos: PainelDosAvisos;
  chegadaDaSaudacao: Chegada;
  chegadaDosCartoes: Chegada;
  busca: ReactNode;
}) {
  const titulo = useRef<HTMLHeadingElement>(null);
  // no pouso da animação do login a saudação entra e recebe o foco
  useEffect(() => {
    if (chegadaDaSaudacao === 'entrando') titulo.current?.focus({ preventScroll: true });
  }, [chegadaDaSaudacao]);
  // com as caixas à mão (quem tem nível de acesso, 6.228) o painel fica mesmo vazio: é nele que se marcam de novo
  const comPainel = !!avisos && (avisos.avisos.length > 0 || avisos.podePublicar || !!painelDosAvisos.caixas);
  return (
    <div data-alto-da-inicial className={cn('grid grid-cols-[minmax(0,1fr)] gap-3', comPainel && 'lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-4')}>
      <div data-faixa-boas-vindas className="relative isolate z-10 flex min-h-[330px] min-w-0 flex-col rounded-superficie p-4 text-white lg:min-h-[400px] lg:p-7">
        {/* quem corta nos cantos é a foto e o véu, e não o quadro: a lista da busca passa dele */}
        <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden rounded-superficie bg-casco2">
          <img src="/boas-vindas.jpg" alt="" className="foto-da-inicial size-full object-cover" style={CORTE} />
          <div className="veu-da-foto pointer-events-none absolute inset-0" />
        </div>
        <div data-chegada={chegadaDaSaudacao} className="saudacao-da-chegada flex flex-1 flex-col justify-between gap-4">
          {/* o nome e a data num elemento só: a animação do login mede este retângulo e deixa as brasas mais fracas sobre ele */}
          <div data-saudacao-da-faixa className="grid w-fit max-w-full gap-1.5">
            <h1 ref={titulo} tabIndex={-1} className="saudacao-sobre-a-foto origin-[0_60%] font-cond text-saudacao font-semibold text-balance outline-none">{`${saudacao(agora)}, ${eu.militar.postoGrad} ${eu.militar.nomeGuerra}`}</h1>
            <p className="data text-corpo text-white/90 lg:text-nome">{dataPorExtenso(agora)}</p>
          </div>
          {busca && <div className="w-full max-w-[620px]">{busca}</div>}
        </div>
      </div>
      {comPainel && (
        <div data-chegada={chegadaDosCartoes} style={atrasoDaChegada(ATRASO_DA_CHEGADA.avisos, chegadaDosCartoes)} className="cartao-da-chegada relative isolate flex min-w-0 flex-col lg:min-h-0">
          {/* a foto atrás do painel: só aparece no tema Claro, em que o painel é translúcido (estilo-inicio-v5.css) */}
          <div aria-hidden className="foto-do-painel pointer-events-none absolute inset-0 -z-10 rounded-superficie" />
          {/* ao lado da foto, o painel ocupa a altura dela e rola por dentro, sem esticar a linha */}
          <QuadroDeAvisos quadro={avisos} {...painelDosAvisos} className="max-h-[420px] lg:absolute lg:inset-0 lg:max-h-none" />
        </div>
      )}
    </div>
  );
}
