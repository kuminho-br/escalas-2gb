import { mesPorExtenso, type MeuServico } from 'contratos';
import { ArrowLeftRight, ChevronRight, CircleAlert } from 'lucide-react';
import { type CSSProperties, useState } from 'react';
import { Button } from '@/componentes/ui/button';
import { hoje, mesAtual } from '@/lib/meses';
import { diaDaSemanaCurto, linhaDoDia, nomeDoEstado } from '@/lib/proximos-servicos';
import { cn } from '@/lib/utils';
import { cor as corDoCartao } from './Pecas';
import { contagem, ehFimDeSemana, horarioDoServico, type PermutaDoServico, rotuloDaPermuta } from './texto';

type Comum = { permutas: Map<string, PermutaDoServico>; unidadeDe: (s: MeuServico) => string; aoPermutar: (s: MeuServico) => void };

const cor = (s: MeuServico) => corDoCartao(s.cor);
const dia = (s: MeuServico) => Number(s.data.slice(8));
// o serviço lançado sem escala (6.119) e o da escala dos oficiais (6.141) não têm guarnições nem entram em permuta
const semGuarnicoes = (s: MeuServico) => s.dosOficiais || s.escala === null;
const nomeDaEscala = (s: MeuServico) => s.escala ?? 'Sem escala';

/**
 * A aba Serviços (6.140.1): o próximo serviço em destaque, os de depois numa lista curta que abre ao tocar e os que já passaram recolhidos.
 * "Próximo" e "já passaram" contam pelo dia em que o serviço começa.
 */
export function Servicos({ mes, servicos, ...comum }: Comum & { mes: string; servicos: MeuServico[] }) {
  const [passadosAbertos, setPassadosAbertos] = useState(false);
  if (servicos.length === 0) {
    return (
      <div className="me-vazio">
        <b>{`Nenhum serviço em ${mesPorExtenso(mes)}`}</b>
        <span>Você não está em nenhuma escala deste mês que já tenha saído do rascunho. Quando o escalante publicar a prévia, o serviço aparece aqui.</span>
      </div>
    );
  }
  const [proximo, ...depois] = servicos.filter((s) => s.data >= hoje());
  const passados = servicos.filter((s) => s.data < hoje());
  // a linha curta só diz a unidade de quem, no mês, tem serviço em mais de uma
  const variasUnidades = new Set(servicos.map((s) => s.unidadeId)).size > 1;
  const item = (s: MeuServico, passado: boolean) => <Linha key={s.alocacaoId} s={s} passado={passado} comUnidade={variasUnidades} {...comum} />;
  return (
    <>
      {proximo ? (
        <Proximo s={proximo} rotulo={mes <= mesAtual() ? 'Seu próximo serviço' : 'Seu primeiro serviço do mês'} {...comum} />
      ) : (
        <div className="me-vazio">
          <b>Nenhum serviço daqui para a frente</b>
          <span>Os deste mês já passaram.</span>
        </div>
      )}
      {(depois.length > 0 || passados.length > 0) && (
        <div className="me-lista">
          {depois.length > 0 && <h3>Depois</h3>}
          {depois.map((s) => item(s, false))}
          {passados.length > 0 && (
            <div className="me-passados">
              <button type="button" aria-expanded={passadosAbertos} onClick={() => setPassadosAbertos((v) => !v)}>
                <ChevronRight aria-hidden />
                {`Já passaram (${passados.length})`}
              </button>
              {passadosAbertos && passados.map((s) => item(s, true))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

function Proximo({ s, rotulo, permutas, unidadeDe, aoPermutar }: Comum & { s: MeuServico; rotulo: string }) {
  const permuta = permutas.get(s.alocacaoId) ?? null;
  const { quando, hora } = contagem(s, hoje(), new Date());
  return (
    <section className="me-prox" style={cor(s)} aria-label="Próximo serviço">
      <span className="rot">{rotulo}</span>
      <div className="alto">
        <div className={cn('dia', ehFimDeSemana(s.data) && 'fds')} aria-hidden>
          <b>{dia(s)}</b>
          <small>{diaDaSemanaCurto(s.data)}</small>
        </div>
        <div>
          <h2>{`${s.servico}, das ${horarioDoServico(s)}`}</h2>
          <p className="qd">{`${linhaDoDia(s)} · ${nomeDaEscala(s)} · ${unidadeDe(s)}`}</p>
          <div className="etqs">
            <Etiquetas s={s} permuta={permuta} />
          </div>
        </div>
        <div className="conta">
          <b>{quando}</b>
          <span>{hora}</span>
        </div>
      </div>
      <Avisos s={s} />
      <Guarnicao s={s} />
      <Acao s={s} permuta={permuta} aoPermutar={aoPermutar} />
    </section>
  );
}

function Linha({ s, passado, comUnidade, permutas, unidadeDe, aoPermutar }: Comum & { s: MeuServico; passado: boolean; comUnidade: boolean }) {
  const [aberto, setAberto] = useState(false);
  const permuta = permutas.get(s.alocacaoId) ?? null;
  const guarnicao = s.guarnicao ? ['Guarnição ' + s.guarnicao, s.funcao].filter(Boolean).join(' · ') : semGuarnicoes(s) ? null : 'Guarnição a definir';
  // sem nada para abrir (o serviço sem escala e o dos oficiais já publicado), a linha não é botão nem tem seta
  const temCorpo = !semGuarnicoes(s) || Boolean(s.guarnicao) || s.estado === 'previa' || s.emRetificacao;
  const resumo = (
    <>
      <span className={cn('dia', ehFimDeSemana(s.data) && 'fds')}>
        {dia(s)}
        <small>{diaDaSemanaCurto(s.data)}</small>
      </span>
      <span className="que">
        <span className="s">
          {s.servico}
          <span className="hora">{horarioDoServico(s)}</span>
          <Etiquetas s={s} permuta={permuta} />
        </span>
        <span className="g">{[guarnicao, nomeDaEscala(s), comUnidade ? unidadeDe(s) : null].filter(Boolean).join(' · ')}</span>
      </span>
    </>
  );
  return (
    <div className={cn('me-item', passado && 'passado')} style={cor(s)} data-aberto={aberto}>
      {temCorpo ? (
        <button type="button" className="linha" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
          {resumo}
          <ChevronRight className="seta" aria-hidden />
        </button>
      ) : (
        <div className="linha">{resumo}</div>
      )}
      {temCorpo && aberto && (
        <div className="corpo">
          <Avisos s={s} curto />
          <Guarnicao s={s} />
          <Acao s={s} permuta={permuta} aoPermutar={aoPermutar} />
        </div>
      )}
    </div>
  );
}

function Etiquetas({ s, permuta }: { s: MeuServico; permuta: PermutaDoServico | null }) {
  return (
    <>
      {s.estado && <span className={cn('me-etq', s.estado === 'previa' && 'previa')}>{nomeDoEstado(s.estado)}</span>}
      {s.emRetificacao && <span className="me-etq retif">Escala em retificação</span>}
      {permuta && (
        <span className="me-etq permuta">
          <ArrowLeftRight aria-hidden />
          {rotuloDaPermuta(permuta)}
        </span>
      )}
    </>
  );
}

function Avisos({ s, curto }: { s: MeuServico; curto?: boolean }) {
  return (
    <>
      {s.estado === 'previa' && (
        <p className="me-aviso">
          <CircleAlert aria-hidden />
          <span>
            <b>Em prévia.</b> Pode mudar até o dia do serviço.
          </span>
        </p>
      )}
      {s.emRetificacao && (
        <p className="me-aviso">
          <CircleAlert aria-hidden />
          <span>
            <b>Escala em retificação.</b>
            {curto ? ' Confira de novo perto do dia.' : ' O escalante está corrigindo a escala. Confira de novo perto do dia.'}
          </span>
        </p>
      )}
    </>
  );
}

/** A guarnição: um botão que abre os lugares, com a função, a patente e o nome; o lugar do militar diz "Você". */
function Guarnicao({ s }: { s: MeuServico }) {
  const [aberta, setAberta] = useState(false);
  if (!s.guarnicao && semGuarnicoes(s)) return null;
  if (!s.guarnicao) {
    return (
      <div className="me-guar">
        <p>
          <b>Guarnição a definir</b> <small>o escalante ainda não pôs você numa guarnição</small>
        </p>
      </div>
    );
  }
  const n = s.composicao.length;
  const resto = [s.funcao, n === 0 ? null : n === 1 ? '1 militar' : `${n} militares`].filter(Boolean).join(' · ');
  const nome = (
    <>
      <b>{`Guarnição ${s.guarnicao}`}</b> {resto && <small>{`· ${resto}`}</small>}
    </>
  );
  if (n === 0) return <div className="me-guar"><p>{nome}</p></div>;
  return (
    <div className="me-guar">
      <button type="button" aria-expanded={aberta} onClick={() => setAberta((v) => !v)}>
        <ChevronRight aria-hidden />
        {nome}
      </button>
      {aberta && (
        <ol className="me-banco" aria-label={`Quem compõe ${s.guarnicao}`}>
          {s.composicao.map((c, i) => (
            <li key={`${c.nomeGuerra}-${i}`} className={cn('me-lugar', c.eu && 'eu')} style={{ '--i': i } as CSSProperties}>
              <span className="fn">{c.funcao}</span>
              <span className="pat">{c.patente}</span>
              <b>{c.eu ? 'Você' : c.nomeGuerra}</b>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** O botão "Permuta" dos serviços de hoje em diante; com permuta viva, a etiqueta em palavras no lugar dele. Os dos oficiais e os sem escala não entram em permuta. */
function Acao({ s, permuta, aoPermutar }: { s: MeuServico; permuta: PermutaDoServico | null; aoPermutar: (s: MeuServico) => void }) {
  if (s.data < hoje() || semGuarnicoes(s)) return null;
  return (
    <div className="me-acoes">
      {permuta ? (
        <span className="me-nota">{`${rotuloDaPermuta(permuta)}. Veja na aba Permutas.`}</span>
      ) : (
        <Button type="button" variant="secundario" className="me-permutar max-sm:h-11" aria-label={`Permuta do serviço do dia ${dia(s)}, ${horarioDoServico(s)}`} onClick={() => aoPermutar(s)}>
          <ArrowLeftRight aria-hidden />
          Permuta
        </Button>
      )}
    </div>
  );
}
