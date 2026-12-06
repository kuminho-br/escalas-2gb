import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { CategoriaDaEnquete, MinhaEnquete, PessoaDaEnquete } from 'contratos';
import { useEffect, useRef, useState } from 'react';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { consultaCandidatos, consultaMinhaEnquete, votar } from '@/api/enquete';
import { GavetaDeCandidatos } from '@/componentes/enquete/GavetaDeCandidatos';
import { TopoDaEnquete } from '@/componentes/enquete/TopoDaEnquete';
import { diaEHora } from '@/componentes/enquete/datas';
import { NOME_JORNADA } from '@/lib/militares';
import { pedeMenosMovimento } from '@/lib/transicao-login/regra';
import { cn } from '@/lib/utils';

type Passo = 'abertura' | 'm1' | 'm2' | 'revisao';

const FRASE_DA_JORNADA = { pronto: 'Quem mais se destacou no serviço do Pronto.', adm: `Quem mais se destacou no trabalho do ${NOME_JORNADA.adm}.` } as const;
/** Quanto o carimbo fica à vista antes de o painel passar para o outro lado. */
const PASSA_EM = 1050;
/** Quando o voto da pessoa entra na barra da tropa, depois de confirmar. */
const ENTRA_NA_BARRA_EM = 1900;
const NAO_GRAVOU = 'O voto não foi gravado. Tente de novo.';

/**
 * A tela de votar (6.122), fiel ao `votar()` do mockup: a abertura, uma missão de cada vez (o lado operacional à esquerda, o administrativo à direita), o carimbo com o nome, a revisão e o grande
 * final. Com `meuVoto`, é o cartão do voto. O QBMG nunca vê a apuração.
 */
export function TelaDeVotar({ minha }: { minha: NonNullable<MinhaEnquete> }) {
  const queryClient = useQueryClient();
  const calmo = pedeMenosMovimento();
  const categorias = [...minha.categorias].sort((a, b) => a.ordem - b.ordem).slice(0, 2);
  const [escolhas, setEscolhas] = useState<(PessoaDaEnquete | null)[]>([null, null]);
  const [semNinguem, setSemNinguem] = useState([false, false]);
  const [passo, setPasso] = useState<Passo>('abertura');
  /** o lado que acabou de levar o carimbo (a lista fecha e o painel espera para passar) */
  const [bate, setBate] = useState<number | null>(null);
  const [gravando, setGravando] = useState(false);
  /** o voto confirmado nesta visita: o grande final, uma vez */
  const [confirmado, setConfirmado] = useState<NonNullable<MinhaEnquete> | null>(null);
  const [entrou, setEntrou] = useState(false);
  const [anuncio, setAnuncio] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const dados = confirmado ?? minha;
  const voto = dados.meuVoto;
  const final = voto !== null;
  const fase = final ? 'final' : passo;
  const candidatos = useQuery({ ...consultaCandidatos(minha.enquete.id), enabled: !final });
  const centro = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  function missao(k: number) {
    setBate(null);
    setErro(null);
    setPasso(k === 0 ? 'm1' : 'm2');
    setAnuncio(`${categorias[k]!.nome}, escolha ${k + 1} de 2.`);
  }
  function revisao() {
    setBate(null);
    setPasso('revisao');
    setAnuncio('Confira os dois nomes e confirme o voto.');
  }
  /** Depois da missão `k`: o outro lado, se ainda falta, ou a revisão. */
  function seguir(k: number, feitas: boolean[]) {
    if (feitas[1 - k]) revisao();
    else missao(1 - k);
  }
  const feitas = categorias.map((_, k) => escolhas[k] !== null || semNinguem[k]!);

  function escolher(k: number, p: PessoaDaEnquete) {
    if (bate !== null) return;
    setEscolhas((e) => e.map((x, i) => (i === k ? p : x)));
    setBate(k);
    setAnuncio(`Escolhido: ${p.posto} ${p.nomeGuerra}, ${p.lotacao}.`);
  }
  useEffect(() => {
    if (bate === null) return;
    const t = setTimeout(() => seguir(bate, feitas), calmo ? 0 : PASSA_EM);
    return () => clearTimeout(t);
    // o passo é marcado pelo carimbo: o resto não o reinicia
  }, [bate]);

  function seguirSemNinguem(k: number) {
    setSemNinguem((s) => s.map((x, i) => (i === k ? true : x)));
    seguir(k, feitas.map((x, i) => x || i === k));
  }

  async function confirmar() {
    if (gravando) return;
    setGravando(true);
    setErro(null);
    try {
      const votos = categorias.flatMap((c, k) => (escolhas[k] ? [{ categoriaId: c.id, votadoId: escolhas[k]!.id }] : []));
      const resposta = await votar(minha.enquete.id, votos);
      setConfirmado(resposta);
      setAnuncio('Voto registrado.');
      queryClient.setQueryData(consultaMinhaEnquete.queryKey, resposta);
      void queryClient.invalidateQueries({ queryKey: consultaMinhaEnquete.queryKey });
    } catch (e) {
      // já votou em outro aparelho, ou a votação fechou: a tela busca o estado de verdade (o cartão do voto, ou o fim)
      if (e instanceof ErroApi && e.status === 409) await queryClient.refetchQueries({ queryKey: consultaMinhaEnquete.queryKey });
      else if (e instanceof ErroApi && e.status === 400) {
        // um escolhido deixou de poder ser votado: a lista volta a buscar, e a pessoa troca
        setErro(e.message);
        void queryClient.invalidateQueries({ queryKey: consultaCandidatos(minha.enquete.id).queryKey });
      } else setErro(NAO_GRAVOU);
    } finally {
      setGravando(false);
    }
  }

  // o voto da pessoa entra por último na barra da tropa
  const vivo = confirmado !== null && !calmo;
  useEffect(() => {
    if (!confirmado) return;
    const t = setTimeout(() => setEntrou(true), calmo ? 0 : ENTRA_NA_BARRA_EM);
    return () => clearTimeout(t);
  }, [confirmado, calmo]);

  // quem usa o teclado ou o leitor de tela segue o passo: o centro na revisão (nunca o botão, para um segundo Enter não confirmar) e o título no fim
  useEffect(() => {
    if (fase === 'revisao') centro.current?.focus({ preventScroll: true });
    if (fase === 'final') titulo.current?.focus({ preventScroll: true });
  }, [fase]);

  const { votaram, total } = dados.participacao;
  const mostrado = confirmado && !entrou ? votaram - 1 : votaram;
  const faltam = total - votaram;
  const sexo = minha.sexo === 'F' ? 'f' : 'm';
  /** o nome em cada lado: no fim, o voto gravado; antes, a escolha (que some do lado da vez até o carimbo) */
  const noLado = (c: CategoriaDaEnquete, k: number) => {
    if (voto) return voto.escolhas.find((e) => e.categoriaId === c.id)?.votado ?? null;
    if (passo === 'abertura' || (passo === (k === 0 ? 'm1' : 'm2') && bate !== k)) return null;
    return escolhas[k];
  };
  const vez = passo === 'm1' ? 0 : passo === 'm2' ? 1 : null;

  return (
    <div className={cn('ti enq', vivo && 'vivo')} data-fase={fase}>
      <TopoDaEnquete>
        <div className="enq-tropa">
          <span><b>{votaram}</b> de {total} militares já votaram</span>
          <span aria-hidden className="enq-barra"><i style={{ width: `${total ? (votaram / total) * 100 : 0}%` }} /></span>
        </div>
      </TopoDaEnquete>
      <div className="enq-painel">
        {categorias.map((c, k) => {
          const pessoa = noLado(c, k);
          const travavel = !final && pessoa !== null && passo !== 'abertura' && bate === null;
          return [
            k === 1 && (
              <div key="meio" className="enq-meio">
                <span aria-hidden className="faixa" />
                <img className="brasao" src="/brasao-2gb.png" alt="" />
              </div>
            ),
            <section
              key={c.id}
              aria-label={c.nome}
              className={cn('enq-lado', k === 0 ? 'op' : 'adm', !final && bate === k && 'treme', travavel && 'travavel')}
              // tocar no lado travado volta à missão dele, até confirmar (pelo teclado, o "Trocar")
              onClick={travavel ? () => missao(k) : undefined}
            >
              <div aria-hidden className="foto" style={{ backgroundImage: `url(/enquete/enquete-${c.arte}-${sexo}.jpg)` }} />
              <div className="enq-rotulo">
                <small>Missão {k + 1} de 2</small>
                <h2>{c.nome}</h2>
                <p>{FRASE_DA_JORNADA[c.jornada]}</p>
              </div>
              {pessoa && (
                <div key={pessoa.id} className={cn('enq-cravo', bate === k && 'bate')}>
                  <span className="enq-selo">
                    <small>{c.nome}</small>
                    <b><i>{pessoa.posto}</i> {pessoa.nomeGuerra}</b>
                    <em>{pessoa.lotacao}</em>
                  </span>
                  {!final && <button type="button" className="enq-trocar" onClick={(e) => { e.stopPropagation(); if (!gravando) missao(k); }}>Trocar</button>}
                </div>
              )}
              {!final && vez === k && bate !== k && (
                <GavetaDeCandidatos
                  categoria={c}
                  lista={candidatos.data?.find((x) => x.categoriaId === c.id)}
                  erro={candidatos.error ? mensagemDe(candidatos.error) : null}
                  aoEscolher={(p) => escolher(k, p)}
                  aoSeguir={() => seguirSemNinguem(k)}
                />
              )}
            </section>,
          ];
        })}
        {fase === 'abertura' && (
          <div className="enq-centro">
            <h2>Escolha os destaques do 2º GB</h2>
            <p>Um militar do Pronto e um do {NOME_JORNADA.adm}. Você vota uma vez só.</p>
            <button type="button" className="enq-botao" onClick={() => missao(0)}>Começar a votação</button>
            <small>{faltam === 1 ? 'Falta 1 voto, e é o seu.' : `Faltam ${faltam} votos, e um deles é o seu.`}</small>
          </div>
        )}
        {fase === 'revisao' && (
          <div ref={centro} tabIndex={-1} className="enq-centro">
            {escolhas.some(Boolean) ? (
              <>
                <button type="button" className="enq-botao" disabled={gravando} onClick={() => void confirmar()}>Confirmar o voto</button>
                <small>Depois de confirmar, o voto não muda.</small>
                {erro && <p role="alert" className="enq-erro">{erro}</p>}
              </>
            ) : (
              <p>Ninguém para escolher nesta categoria.</p>
            )}
          </div>
        )}
        {voto && (
          <div className="enq-final">
            <h2 ref={titulo} tabIndex={-1}>{confirmado ? 'Você ajudou a escolher os destaques do 2º GB' : 'Você escolheu os destaques do 2º GB'}</h2>
            <div className="tropa">
              <span>
                {votaram === 1 ? 'Você é o primeiro militar do 2º GB a votar' : <>Você é um dos <b className={cn(entrou && 'enq-brilha')}>{mostrado}</b> militares do 2º GB que já votaram</>}
              </span>
              <span aria-hidden className="enq-barra"><i style={{ width: `${total ? (mostrado / total) * 100 : 0}%` }} /></span>
            </div>
            <p className="reg">Voto registrado em {diaEHora(voto.votadoEm)}</p>
            {dados.papel === 'oficial' ? (
              // o oficial que votou (6.126): o botão principal abre o acompanhamento; a tela inicial fica ao lado
              <div className="of-saidas">
                <Link to="/destaques/acompanhamento" className="enq-botao">Ver a votação</Link>
                <Link to="/" className="of-volta">Voltar à tela inicial</Link>
              </div>
            ) : (
              <Link to="/" className="sair">Voltar à tela inicial</Link>
            )}
          </div>
        )}
      </div>
      <p role="status" className="enq-voz">{anuncio || (final ? 'Voto registrado.' : '')}</p>
    </div>
  );
}
