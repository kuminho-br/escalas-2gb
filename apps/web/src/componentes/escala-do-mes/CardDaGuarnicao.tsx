import type { CardDaGuarnicao as Card, FuncaoNoCard, OcupanteDaVaga } from 'contratos';
import { CartaoDaGuarnicao, FuncaoDoCartao } from '@/componentes/CartaoDaGuarnicao';
import { Encaixe } from '@/componentes/Encaixe';
import { NumeroDaCota } from '@/componentes/CotaDeSaldo';
import { Placa, type AcaoDaPlaca } from '@/componentes/Placa';
import { AlvoDaVaga, PlacaPegavel } from '@/componentes/dar-funcao/DarFuncao';
import { MSG_TIRE_O_ACUMULO, type Pegavel } from '@/lib/dar-funcao';
import { listaComE, nomeDaVaga } from '@/lib/escala';

/** A vaga que a tela oferece ao escalante (preenchida pelo diálogo "Escolher militar"). */
export type VagaDaTela = { data: string; inicio: string; fim: string; guarnicaoId: string; guarnicao: string; funcaoId: string; funcao: string; cnhExigida: FuncaoNoCard['cnhExigida'] };

/** Quem ocupa o lugar, como placa: o menu dela tem "Trocar militar" e "Remover da vaga" (em "Sem guarnição", "Remover do turno"). */
export function PlacaDoOcupante({ o, vaga, acoes, dica }: { o: OcupanteDaVaga; vaga: string; acoes?: AcaoDaPlaca[]; /** a dica da placa que não se pega (6.76): ela fica no lugar da dica de sempre */ dica?: string }) {
  return (
    <Placa
      patente={o.posto}
      nome={o.nomeGuerra}
      matricula={o.matricula}
      servico={{ nome: o.servico.nome, cor: o.servico.cor }}
      acumulaCom={o.acumulaCom.length > 0 ? listaComE(o.acumulaCom) : undefined}
      afastamento={o.afastamento}
      permuta={o.permuta ? { numero: o.permuta.numero, deixou: `${o.permuta.deixou.posto} ${o.permuta.deixou.nomeGuerra}` } : undefined}
      depoisDoServico={o.saldos ? <NumeroDaCota feitos={o.saldos.feitos} total={o.saldos.total} noSelo /> : undefined}
      acoes={acoes}
      dica={dica}
      rotuloDasAcoes={`Ações de ${o.nomeGuerra} em ${vaga}`}
    />
  );
}

/** Quem se pega, a partir do ocupante: a escala e a faixa do cartão e a vaga onde ele está (nenhuma, na lista de quem está sem função). */
export function pegavelDe(o: OcupanteDaVaga, faixa: { escalaId: string; data: string; inicio: string; fim: string }, de: Pegavel['de']): Pegavel {
  return { alocacaoId: o.alocacaoId, nome: `${o.posto} ${o.nomeGuerra}`, ...faixa, motorista: o.motorista, cnh: o.cnh, de, ...(o.posicaoGravada ? { posicaoGravada: o.posicaoGravada } : {}) };
}

/** Um cartão por guarnição: nome, viatura, o estado ("Falta 1", "Faltam 2" ou o visto de completa) e, por função, as placas de quem ocupa e o encaixe do que falta. */
export function CardDaGuarnicao({
  card,
  dar,
  aoEscolher,
  aoRemover,
  aoTrocar,
}: {
  card: Card;
  /** com isto as placas se pegam e os lugares aceitam soltar (6.76): a escala e a faixa do cartão */
  dar?: { escalaId: string; data: string; inicio: string; fim: string };
  aoEscolher?: (vaga: Omit<VagaDaTela, 'data' | 'inicio' | 'fim'>) => void;
  aoRemover?: (o: OcupanteDaVaga, guarnicao: string, vaga: string, daVaga: Omit<VagaDaTela, 'data' | 'inicio' | 'fim'>) => void;
  /** "Trocar militar": tira quem está na vaga e abre a escolha da mesma vaga em seguida. */
  aoTrocar?: (o: OcupanteDaVaga, guarnicao: string, vaga: string, daVaga: Omit<VagaDaTela, 'data' | 'inicio' | 'fim'>) => void;
}) {
  // as vagas obrigatórias que ainda estão vazias (o mesmo que o servidor diz em `faltam`, só que em número)
  const faltam = card.funcoes.reduce((n, f) => n + Math.max(0, f.minimo - f.ocupantes.length), 0);
  return (
    <CartaoDaGuarnicao nome={card.nome} viatura={card.viatura} faltam={card.completa ? 0 : faltam} frases={card.faltam.join('. ')}>
      <div data-funcoes className="grid gap-2">
        {card.funcoes.map((f) => {
          const daVaga = { guarnicaoId: card.guarnicaoId, guarnicao: card.nome, funcaoId: f.funcaoId, funcao: f.funcao, cnhExigida: f.cnhExigida };
          const vaga = nomeDaVaga(card.nome, f.funcao, card.funcoes.length);
          // a função sem limite (6.134): só as vagas do mínimo são vagas; o resto é o "Acrescentar" no fim
          const semLimite = f.maximo === null;
          const lugar = { guarnicaoId: card.guarnicaoId, funcaoId: f.funcaoId, lugar: `${f.funcao} da ${card.nome}`, funcao: f.funcao, guarnicao: card.nome, cnhExigida: f.cnhExigida };
          return (
            <FuncaoDoCartao key={f.funcaoId} nome={f.funcao} cnh={f.cnhExigida} conta={semLimite ? `${f.ocupantes.length} ${f.ocupantes.length === 1 ? 'militar' : 'militares'}` : undefined} emColunas={semLimite}>
              {f.ocupantes.map((o) => {
                const acoes: AcaoDaPlaca[] = [];
                if (aoTrocar) acoes.push({ rotulo: 'Trocar militar', aoEscolher: () => aoTrocar(o, card.nome, vaga, daVaga) });
                if (aoRemover) acoes.push({ rotulo: 'Remover da vaga', aoEscolher: () => aoRemover(o, card.nome, vaga, daVaga) });
                const chave = `${o.alocacaoId}|${o.acumuloId ?? ''}`;
                if (!dar) return <PlacaDoOcupante key={chave} o={o} vaga={vaga} acoes={acoes} />;
                const lugar = { guarnicaoId: card.guarnicaoId, funcaoId: f.funcaoId, lugar: `${f.funcao} da ${card.nome}`, funcao: f.funcao, guarnicao: card.nome, cnhExigida: f.cnhExigida };
                // quem tem acúmulo (ou é o próprio acúmulo) não se pega: o militar ocupa mais de uma vaga, e mudar uma mexeria na outra
                if (o.acumuloId !== null || o.acumulaCom.length > 0) {
                  return <PlacaPegavel key={chave} pegavel={pegavelDe(o, dar, lugar)} parada={MSG_TIRE_O_ACUMULO}><PlacaDoOcupante o={o} vaga={vaga} acoes={acoes} dica={MSG_TIRE_O_ACUMULO} /></PlacaPegavel>;
                }
                const pegavel = pegavelDe(o, dar, lugar);
                return (
                  <AlvoDaVaga key={chave} alvo={{ ...lugar, ...dar, ocupante: pegavel }}>
                    <PlacaPegavel pegavel={pegavel}><PlacaDoOcupante o={o} vaga={vaga} acoes={acoes} /></PlacaPegavel>
                  </AlvoDaVaga>
                );
              })}
              {Array.from({ length: Math.max(0, (f.maximo ?? f.minimo) - f.ocupantes.length) }, (_, i) => {
                const encaixe = (
                  <Encaixe
                    key={`v${i}`}
                    obrigatorio={f.ocupantes.length + i < f.minimo}
                    rotuloAcessivel={`Escolher militar para ${f.funcao} de ${card.nome}`}
                    aoEscolher={aoEscolher && (() => aoEscolher(daVaga))}
                  />
                );
                if (!dar) return encaixe;
                return (
                  <AlvoDaVaga key={`v${i}`} alvo={{ ...lugar, ...dar, ocupante: null }}>
                    {encaixe}
                  </AlvoDaVaga>
                );
              })}
              {/* o "Acrescentar" no fim da função sem limite: abre "Escolher militar" e recebe o arraste, como uma vaga, e não conta como vaga vazia (só há quem clicar, então a unidade só de consulta não o vê) */}
              {semLimite && aoEscolher && (
                dar ? (
                  <AlvoDaVaga key="mais" alvo={{ ...lugar, ...dar, ocupante: null }}>
                    <Encaixe obrigatorio={false} rotulo="Acrescentar" rotuloAcessivel={`Acrescentar um militar em ${f.funcao} de ${card.nome}`} aoEscolher={() => aoEscolher(daVaga)} />
                  </AlvoDaVaga>
                ) : (
                  <Encaixe key="mais" obrigatorio={false} rotulo="Acrescentar" rotuloAcessivel={`Acrescentar um militar em ${f.funcao} de ${card.nome}`} aoEscolher={() => aoEscolher(daVaga)} />
                )
              )}
            </FuncaoDoCartao>
          );
        })}
      </div>
    </CartaoDaGuarnicao>
  );
}
