import type { MinhaFicha } from 'contratos';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { dataBr } from '@/lib/meses';
import { SISTEMA_NEXUS } from '@/lib/titulo-da-aba';
import { estaVazio, nomeDoCampo, textoDoValor, valorDaFicha } from '@/lib/pedido-da-ficha';
import { voluntarioPjesNaFicha } from '@/lib/voluntario-pjes';

const JORNADA = { pronto: 'Pronto', adm: 'Administrativo' } as const;

/** "06/12/2026, às 14h32": o dia e a hora de Recife em que a folha foi emitida. */
function emissao(d: Date): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year}, às ${p.hour}h${p.minute}`;
}

/** Uma linha da tabela: o rótulo e o valor; o que falta é "Sem registro" (ou o texto dado em `vazio`), mais apagado. */
function Linha({ rotulo, valor, vazio }: { rotulo: string; valor: string | null | undefined; vazio?: string }) {
  return (
    <tr>
      <th scope="row">{rotulo}</th>
      <td>{valor ? valor : <span className="folha-da-ficha__nada">{vazio ?? 'Sem registro'}</span>}</td>
    </tr>
  );
}
/** O voluntariado PJES como na tela (6.298): "Sim" ou "Não", o processo embaixo e, de quem saiu, o dia da saída; o que é de quem saiu sai em cinza, o mesmo dos outros apoios da folha. */
function LinhaDoVoluntariado({ ficha }: { ficha: MinhaFicha }) {
  const v = voluntarioPjesNaFicha(ficha);
  const apoio = [v.processo ? `Processo ${v.processo}` : null, v.saiuEm ? `Saiu em ${dataBr(v.saiuEm)}` : null].filter((t): t is string => t !== null);
  return (
    <tr>
      <th scope="row">Voluntário PJES</th>
      <td>
        {v.valor}
        {apoio.length > 0 && (
          <span className={v.apagado ? 'block folha-da-ficha__nada' : 'block'}>
            {apoio.map((t) => <span key={t} className="block">{t}</span>)}
          </span>
        )}
      </td>
    </tr>
  );
}
/** Uma linha de um campo da ficha (o rótulo e o valor saem do mesmo lugar que a tela da Minha ficha). */
function Campo({ ficha, campo }: { ficha: MinhaFicha; campo: string }) {
  const valor = valorDaFicha(ficha, campo);
  return <Linha rotulo={nomeDoCampo(campo)} valor={estaVazio(campo, valor) ? null : textoDoValor(campo, valor)} vazio={estaVazio(campo, valor) ? textoDoValor(campo, valor) : undefined} />;
}
function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section>
      <h3>{titulo}</h3>
      <table>
        <tbody>{children}</tbody>
      </table>
    </section>
  );
}

/**
 * A folha da ficha para o PDF (6.127, mockup aprovado): um documento A4 com os brasões e o nome da corporação no alto, "Ficha do militar" com posto, nome de guerra e matrícula, os blocos em tabela e, no pé, quem emitiu, quando e de onde.
 * Traz só os dados registrados (o que aguarda análise não entra) e não tem a senha. Fica escondida na tela (`display: none`, e fora do alcance dos leitores de tela; o atributo `hidden` não serve, porque o Tailwind o põe com `!important`): o CSS de impressão (`estilo.css`, `.folha-da-ficha`) a mostra e esconde o resto; o navegador salva em PDF.
 */
export function FolhaDaFicha({ ficha: f, emitidaEm }: { ficha: MinhaFicha; emitidaEm: Date }) {
  // filha direta do body (portal): na impressão o resto da tela sai do fluxo, e a folha, em fluxo normal, usa a página A4 com nome
  return createPortal(
    <article aria-hidden="true" aria-label="Folha da ficha do militar" className="folha-da-ficha">
      <header className="folha-da-ficha__cabecalho">
        <img src="/brasao-cbmpe.png" alt="" />
        <div>
          <p>Governo do Estado de Pernambuco</p>
          <p>Corpo de Bombeiros Militar de Pernambuco</p>
          <p>2º Grupamento de Bombeiros</p>
        </div>
        <img src="/brasao-2gb.png" alt="" />
      </header>
      <div className="folha-da-ficha__titulo">
        <h2>Ficha do militar</h2>
        <p>
          <b>{f.postoGrad} {f.nomeGuerra}</b>, matrícula {f.matricula}
        </p>
      </div>
      <div className="folha-da-ficha__corpo">
        <Bloco titulo="Identificação">
          <Campo ficha={f} campo="nomeCompleto" />
          <Campo ficha={f} campo="nomeGuerra" />
          <Campo ficha={f} campo="sexo" />
        </Bloco>
        <Bloco titulo="Situação funcional">
          <Linha rotulo="Patente" valor={f.postoGrad} />
          <Linha rotulo="Função" valor={f.funcao} />
          <Linha rotulo="Abono de permanência" valor={f.abonoPermanencia ? 'Sim' : 'Não'} />
          <Linha rotulo="Comportamento" valor={f.comportamento ? `${f.comportamento}${f.comportamentoBoletim ? ` (${f.comportamentoBoletim})` : ''}` : null} />
          {f.situacao ? (
            <>
              <Linha rotulo="Lotação" valor={f.situacao.lotacao} />
              <Linha rotulo="Equipe" valor={f.situacao.equipe} />
              <Linha rotulo="Jornada" valor={JORNADA[f.situacao.jornada]} />
              <Linha rotulo="Quadro" valor={f.situacao.quadro} />
              <Linha rotulo="Situação" valor={f.situacao.situacaoDoMilitar} />
            </>
          ) : (
            <Linha rotulo="Lotação" valor="Sem lotação neste momento." />
          )}
          <LinhaDoVoluntariado ficha={f} />
        </Bloco>
        <Bloco titulo="Contato">
          <Campo ficha={f} campo="telefone" />
          <Campo ficha={f} campo="email" />
          <Campo ficha={f} campo="emailPessoal" />
        </Bloco>
        <Bloco titulo="Dados pessoais">
          <Campo ficha={f} campo="nascimento" />
          <Campo ficha={f} campo="cpf" />
          <Campo ficha={f} campo="rgFuncional" />
          <Campo ficha={f} campo="endereco" />
        </Bloco>
        <Bloco titulo="Habilitações">
          <Campo ficha={f} campo="motorista" />
          <Campo ficha={f} campo="cnh" />
        </Bloco>
      </div>
      <footer className="folha-da-ficha__pe">
        <p>{`Emitida pelo próprio militar em ${emissao(emitidaEm)}, no ${SISTEMA_NEXUS}. Traz os dados registrados nesse momento; pedidos de atualização que aguardam análise não entram.`}</p>
      </footer>
    </article>,
    document.body,
  );
}
