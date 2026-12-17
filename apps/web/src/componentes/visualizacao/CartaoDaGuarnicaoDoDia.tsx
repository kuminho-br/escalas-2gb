import { motivoDoAfastamento, type GuarnicaoNaCorporacao, type LinhaDaFuncaoNaCorporacao } from 'contratos';
import { QuadradoDaCor } from '@/componentes/QuadradoDaCor';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { IconeDeTroca, SetaDeSaida } from '@/componentes/visualizacao/IconesDaLinhaQueSaiu';
import { cn } from '@/lib/utils';

// as colunas de uma linha de função: a função, a patente, o nome (com o serviço) e a matrícula; no celular a matrícula sai
const COLUNAS = 'grid grid-cols-[5.25rem_auto_minmax(0,1fr)] items-baseline gap-x-2 md:grid-cols-[5.75rem_auto_minmax(0,1fr)_auto]';

/**
 * A linha de quem saiu (6.181, mockup `.vz-lug-saiu`): logo abaixo da função, nas mesmas colunas, menor e em cinza: o vazio da função, a graduação, o ícone (a seta vermelha de quem saiu por afastamento, a
 * troca em vinho de quem saiu numa permuta), "saiu", o nome riscado e a matrícula, que some no celular. `children` é o texto depois do ícone.
 */
function LinhaDeQuemSaiu({ posto, matricula, icone, children }: { posto: string; matricula: string; icone: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={cn(COLUNAS, '-mx-1.5 -mt-0.5 items-center px-1.5 pb-1 text-apoio text-apagado')}>
      <span />
      <span className="font-cond font-medium">{posto}</span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
        {icone}
        <span>{children}</span>
      </span>
      <span className="tabular-nums max-md:hidden">{matricula}</span>
    </div>
  );
}

function LinhaDaFuncao({ linha }: { linha: LinhaDaFuncaoNaCorporacao }) {
  if (linha.vaga && linha.saiuPorAfastamento) {
    // quem manteve o serviço num afastamento saiu da função, como numa permuta (6.181): a função aparece "(vago)", no tom da vaga mas sem o tracejado (a vaga comum é a tracejada), e embaixo vem quem saiu
    const s = linha.saiuPorAfastamento;
    return (
      <>
        <div className={cn(COLUNAS, '-mx-1.5 rounded-controle px-1.5 py-1 text-corpo text-pendencia')}>
          <span className="text-apoio">{linha.funcao}</span>
          <span />
          <b className="font-cond font-medium italic">(vago)</b>
        </div>
        <LinhaDeQuemSaiu posto={s.posto} matricula={s.matricula} icone={<SetaDeSaida />}>
          <span className="sr-only">Por afastamento: </span>saiu <b className="font-cond font-semibold line-through decoration-vinho-texto decoration-[1.5px]">{s.nomeGuerra}</b>{' '}
          <span>{motivoDoAfastamento(s.afastamento)}</span>
        </LinhaDeQuemSaiu>
      </>
    );
  }
  if (linha.vaga) {
    // a vaga que falta para o mínimo: tracejada e em âmbar; é ela que deixa a guarnição sem ativar
    return (
      <div className={cn(COLUNAS, '-mx-1.5 rounded-controle px-1.5 py-1 text-corpo text-pendencia')}>
        <span className="text-apoio">{linha.funcao}</span>
        <span />
        <span className="flex items-center gap-1.5 font-cond font-medium">
          <span aria-hidden className="w-11.5 border-t-2 border-dashed border-pendencia opacity-60" />
          vaga
        </span>
      </div>
    );
  }
  return (
    <>
      <div className={cn(COLUNAS, '-mx-1.5 rounded-controle px-1.5 py-1 text-corpo hover:bg-passa')}>
        <span className="text-apoio font-medium text-apagado">{linha.funcao}</span>
        <span className="font-cond text-apoio font-medium text-apagado">{linha.posto}</span>
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 font-cond font-semibold">
          <span role="img" aria-label={linha.servico.nome} title={linha.servico.nome} className="flex">
            <QuadradoDaCor cor={linha.servico.cor} ajustada className="size-2 rounded-xs" />
          </span>
          <span className="truncate">{linha.nomeGuerra}</span>
          {/* quem entrou por permuta (6.181, decisão E): o documento já dizia; a tela passa a dizer ao lado do nome (13 px: nenhum texto do sistema fica abaixo disso) */}
          {linha.saiu && <span className="shrink-0 font-sans text-apoio font-medium text-apagado">entrou por permuta</span>}
        </span>
        <span className="text-apoio text-apagado tabular-nums max-md:hidden">{linha.matricula}</span>
      </div>
      {linha.saiu && (
        <LinhaDeQuemSaiu posto={linha.saiu.posto} matricula={linha.saiu.matricula} icone={<IconeDeTroca />}>
          saiu <s>{linha.saiu.nomeGuerra}</s>
        </LinhaDeQuemSaiu>
      )}
    </>
  );
}

/**
 * O cartão de uma guarnição no Efetivo do dia (6.158): o nome, a descrição e a viatura, "Ativada" ou "Não ativada" (o cartão fica cinza) e uma linha por função, com quem ocupa ou a vaga que falta. Só leitura.
 * `ordem` é a posição do cartão no dia: a chegada em cascata espera 50 ms por posição.
 */
export function CartaoDaGuarnicaoDoDia({ g, ordem }: { g: GuarnicaoNaCorporacao; ordem: number }) {
  const subtitulo = [g.descricao, g.viatura].filter(Boolean).join(' · ');
  const previa = g.escala.estado === 'previa';
  return (
    <article
      aria-label={g.nome}
      style={{ animationDelay: `${ordem * 50}ms` }}
      className={cn('grid gap-2 rounded-superficie border border-linha px-3.5 py-3 motion-safe:animate-chega', g.ativada ? 'bg-superficie shadow-apoiada' : 'bg-passa')}
    >
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-0.5">
        <h3 className="font-cond text-bloco leading-tight font-bold">{g.nome}</h3>
        {g.ativada ? (
          <Etiqueta tipo="neutra" className="col-start-2 row-span-2 row-start-1 self-center bg-aprovado-fundo font-semibold text-aprovado">Ativada</Etiqueta>
        ) : (
          <Etiqueta tipo="neutra" className="col-start-2 row-span-2 row-start-1 self-center">Não ativada</Etiqueta>
        )}
        {(subtitulo || previa) && (
          <p className="text-apoio text-apagado">
            {subtitulo}
            {previa && (
              <>
                {subtitulo && ' · '}
                <span className="font-semibold text-pendencia">{g.escala.nome}, prévia</span>
              </>
            )}
          </p>
        )}
      </header>
      <div>
        {g.linhas.map((l, i) => (
          <LinhaDaFuncao key={`${l.funcao}-${i}`} linha={l} />
        ))}
      </div>
    </article>
  );
}
