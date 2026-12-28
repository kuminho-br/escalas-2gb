import { Fragment, type JSX } from 'react';

export type Trecho = { texto: string; negrito: boolean };
export type Bloco =
  | { tipo: 'paragrafo'; linhas: Trecho[][] }
  | { tipo: 'numerada'; itens: { numero: number; trechos: Trecho[] }[] }
  | { tipo: 'marcadores'; itens: Trecho[][] };

// `**texto**`: o texto não começa nem termina em espaço nem em asterisco, e não atravessa outro `**`; assim `** x **`, `****` e um `**` sem par ficam como texto, nunca sai um negrito vazio, e
// `**Cotas ** e **Grade**` não vira um negrito só com `**` no meio
const NEGRITO = /\*\*([^\s*](?:(?:(?!\*\*).)*?[^\s*])?)\*\*/g;
const ITEM_NUMERADO = /^(\d{1,6})\. +(\S.*)$/;
const ITEM_DE_TRACO = /^- +(\S.*)$/;

/** Quebra uma linha em trechos, marcando os que estão entre `**`. Nada mais é interpretado. */
export function trechosDaLinha(linha: string): Trecho[] {
  const trechos: Trecho[] = [];
  let fim = 0;
  for (const m of linha.matchAll(NEGRITO)) {
    if (m.index > fim) trechos.push({ texto: linha.slice(fim, m.index), negrito: false });
    trechos.push({ texto: m[1]!, negrito: true });
    fim = m.index + m[0].length;
  }
  if (fim < linha.length) trechos.push({ texto: linha.slice(fim), negrito: false });
  return trechos;
}

/**
 * O texto da ajuda em blocos (6.309): a linha que começa com "1. " é item de lista numerada (o número escrito é o que aparece), a que começa com "- " é item com marcador, linhas seguidas do
 * mesmo tipo formam uma lista só, e uma linha comum, em branco ou do outro tipo a encerra. Linha em branco separa parágrafos; a quebra simples dentro do parágrafo continua valendo. `\r\n` vale como `\n`.
 */
export function blocosDoTexto(texto: string): Bloco[] {
  const blocos: Bloco[] = [];
  let atual: Bloco | null = null; // o bloco que a próxima linha pode continuar
  for (const crua of texto.split(/\r\n|\r|\n/)) {
    const linha = crua.trim();
    if (linha === '') {
      atual = null;
      continue;
    }
    const numerado = ITEM_NUMERADO.exec(crua);
    const traco = numerado ? null : ITEM_DE_TRACO.exec(crua);
    if (numerado) {
      const item = { numero: Number(numerado[1]), trechos: trechosDaLinha(numerado[2]!.trim()) };
      if (atual?.tipo === 'numerada') atual.itens.push(item);
      else blocos.push((atual = { tipo: 'numerada', itens: [item] }));
    } else if (traco) {
      const item = trechosDaLinha(traco[1]!.trim());
      if (atual?.tipo === 'marcadores') atual.itens.push(item);
      else blocos.push((atual = { tipo: 'marcadores', itens: [item] }));
    } else if (atual?.tipo === 'paragrafo') {
      atual.linhas.push(trechosDaLinha(linha));
    } else {
      blocos.push((atual = { tipo: 'paragrafo', linhas: [trechosDaLinha(linha)] }));
    }
  }
  return blocos;
}

const Trechos = ({ trechos }: { trechos: Trecho[] }) => (
  <>
    {trechos.map((t, i) => (t.negrito ? <strong key={i}>{t.texto}</strong> : <Fragment key={i}>{t.texto}</Fragment>))}
  </>
);

/**
 * O texto da ajuda do botão "?" (6.309), montado com elementos do React a partir do texto: listas numeradas (`<ol>`), listas com traço (`<ul>`) e negrito (`<strong>`), e nada mais. HTML, links, títulos
 * e itálico aparecem como texto. Nunca `dangerouslySetInnerHTML`.
 */
export function TextoDeAjuda({ texto }: { texto: string }): JSX.Element {
  return (
    <div className="grid gap-2">
      {blocosDoTexto(texto).map((b, i) => {
        if (b.tipo === 'numerada') {
          return (
            <ol key={i} className="grid list-decimal gap-1 pl-5">
              {b.itens.map((item, j) => (
                <li key={j} value={item.numero}>
                  <Trechos trechos={item.trechos} />
                </li>
              ))}
            </ol>
          );
        }
        if (b.tipo === 'marcadores') {
          return (
            <ul key={i} className="grid list-disc gap-1 pl-5">
              {b.itens.map((item, j) => (
                <li key={j}>
                  <Trechos trechos={item} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i}>
            {b.linhas.map((linha, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Trechos trechos={linha} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
