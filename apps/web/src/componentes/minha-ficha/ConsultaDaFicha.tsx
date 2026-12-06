import { MSG_SENHA_TROCADA, type MinhaFicha } from 'contratos';
import { KeyRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { JanelaDeTroca } from '@/componentes/acesso/TrocarSenha';
import { CartaoDaSecao, SoConsulta } from '@/componentes/minha-ficha/CartaoDaSecao';
import { Button } from '@/componentes/ui/button';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { cn } from '@/lib/utils';

const JORNADA = { pronto: 'Pronto', adm: 'Administrativo' } as const;

/** O cabeçalho do militar (mockup aprovado, 6.127): quem é e a situação dele numa olhada: posto, nome de guerra, nome completo, matrícula, lotação, jornada e equipe, situação e comportamento. */
export function CabecalhoDoMilitar({ ficha: f }: { ficha: MinhaFicha }) {
  const jornada = f.situacao ? `${JORNADA[f.situacao.jornada]}${f.situacao.equipe ? `, equipe ${f.situacao.equipe}` : ''}` : null;
  const fatos: (ReactNode | null)[] = [
    <>Matrícula <b className="font-semibold text-tinta">{f.matricula}</b></>,
    f.situacao?.lotacao ?? null,
    jornada,
    f.situacao?.situacaoDoMilitar ?? null,
    f.comportamento ? `Comportamento ${f.comportamento.toLowerCase()}` : null,
  ];
  return (
    <section aria-label="Resumo do militar" className="grid gap-0.5 rounded-superficie border border-linha bg-superficie px-4.5 py-4 shadow-[inset_4px_0_0_var(--color-vinho)]">
      <p className="font-cond text-titulo font-semibold tracking-[0.01em]">
        <span className="mr-1 font-sans text-nome font-medium tracking-normal text-apagado">{f.postoGrad}</span>
        <span>{f.nomeGuerra}</span>
      </p>
      {f.nomeCompleto && <p className="text-apagado">{f.nomeCompleto}</p>}
      <ul className="mt-2.5 flex flex-wrap gap-1.5">
        {fatos.filter((x) => x !== null).map((x, i) => (
          <li key={i}>
            <Etiqueta tipo="neutra" className="gap-1">{x}</Etiqueta>
          </li>
        ))}
      </ul>
    </section>
  );
}

const dado = (rotulo: string, valor: string | null | undefined) => (
  <div key={rotulo} className="grid min-w-0 content-start gap-0.5">
    <dt className="flex min-h-5 items-center text-apoio text-apagado">{rotulo}</dt>
    <dd className={cn('m-0 font-medium [overflow-wrap:anywhere]', !valor && 'font-normal text-apagado')}>{valor || 'Sem registro'}</dd>
  </div>
);

/** A Situação funcional: tudo o que vem do Pecúlio e da unidade, sempre para consulta (o militar não pede nada daqui), com a origem dita no alto. */
export function SituacaoFuncional({ ficha: f }: { ficha: MinhaFicha }) {
  return (
    <CartaoDaSecao titulo="Situação funcional" consulta lateral={<SoConsulta texto="Vem do Pecúlio e da unidade" />}>
      <dl className="my-3.75 grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.5rem),1fr))] gap-x-6 gap-y-3.5 @min-[900px]:grid-cols-2">
        {dado('Posto-graduação', f.postoGrad)}
        {dado('Função', f.funcao)}
        {dado('Abono de permanência', f.abonoPermanencia ? 'Sim' : 'Não')}
        {dado('Comportamento', f.comportamento ? `${f.comportamento}${f.comportamentoBoletim ? ` (${f.comportamentoBoletim})` : ''}` : null)}
        {f.situacao ? (
          <>
            {dado('Lotação', f.situacao.lotacao)}
            {dado('Equipe', f.situacao.equipe)}
            {dado('Jornada', JORNADA[f.situacao.jornada])}
            {dado('Quadro', f.situacao.quadro)}
            {dado('Situação', f.situacao.situacaoDoMilitar)}
          </>
        ) : (
          <p className="col-span-full text-apoio text-apagado">Sem lotação neste momento.</p>
        )}
        {dado('Voluntário PJES', f.voluntarioPjes ? 'Sim' : 'Não')}
      </dl>
    </CartaoDaSecao>
  );
}

/** A Senha: uma seção curta, só com "Trocar senha", que abre a janela de trocar a senha. */
export function SecaoDaSenha() {
  const [aberta, setAberta] = useState(false);
  const [trocada, setTrocada] = useState(false);
  return (
    <CartaoDaSecao
      titulo="Senha"
      consulta
      compacto
      lateral={
        <Button type="button" variant="secundario" size="sm" className="px-2.5 text-apoio" onClick={() => { setTrocada(false); setAberta(true); }}>
          <KeyRound aria-hidden className="size-3.5" strokeWidth={2} />
          Trocar senha
        </Button>
      }
    >
      {trocada && <p role="status" className="text-apoio">{MSG_SENHA_TROCADA}</p>}
      {aberta && <JanelaDeTroca aoFechar={() => setAberta(false)} aoTrocar={() => { setAberta(false); setTrocada(true); }} />}
    </CartaoDaSecao>
  );
}
