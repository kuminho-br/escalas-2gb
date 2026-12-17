import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MODULOS_COM_BLOCO, type ImagemDoModulo, type ModuloComBloco } from 'contratos';
import { FlaskConical, type LucideIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaImagens, porFotoNoModulo, voltarAArte } from '@/api/modulos-da-inicial';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { ArteDoModulo } from '@/componentes/inicio/ArteDoModulo';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { enderecoDaFoto } from '@/lib/evidencia';
import { MODULOS } from '@/lib/modulos';
import { daUnidade, nomeDoModulo } from '@/lib/modulos-da-inicial';
import { useTemaDaConta } from '@/lib/tema-da-inicial';
import { cn } from '@/lib/utils';

const TIPOS = 'image/jpeg,image/png,image/webp';
const dataPorExtenso = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Recife' });

const iconeDe = (m: ModuloComBloco): LucideIcon => (m === 'laboratorio' ? FlaskConical : MODULOS.find((x) => x.id === m)!.icone);

/** Os módulos que têm bloco na tela inicial: o Quiz não tem mais (6.244.3), a API ainda o lista. */
const COM_BLOCO_NA_INICIAL = MODULOS_COM_BLOCO.filter((m) => m !== 'quiz');

/** A amostra do bloco do módulo na tela inicial: a arte do sistema ou a foto da unidade sob o véu, com a borda e o nome. Só para ver; não é um link. No tema Claro da conta ela se pinta como o bloco claro da tela inicial (`data-amostra`). */
function Amostra({ modulo, unidadeId, imagem, clara }: { modulo: ModuloComBloco; unidadeId: string; imagem: ImagemDoModulo; clara: boolean }) {
  const Icone = iconeDe(modulo);
  const foto = imagem.origem !== 'arte' && imagem.postaEm ? enderecoDaFoto(modulo, unidadeId, imagem.postaEm) : null;
  return (
    <div data-modulo={modulo} data-amostra={clara ? 'clara' : undefined} className="v5-carta relative h-24 text-white">
      <span aria-hidden className="fundo chanfrado absolute inset-0 isolate overflow-hidden bg-casco2">
        {foto ? (
          <>
            <img src={foto} alt="" />
            <span className="veu" />
          </>
        ) : (
          <ArteDoModulo modulo={modulo} />
        )}
      </span>
      <span className="txt relative flex h-full flex-col-reverse justify-between p-2.5">
        <b className="line-clamp-2 font-cond text-nome leading-5 font-semibold">{nomeDoModulo(modulo)}</b>
        <Icone aria-hidden className="size-5" />
      </span>
      <span aria-hidden className="anel" />
      <span aria-hidden className="luz" />
    </div>
  );
}

/** De onde vem a imagem: "Arte do sistema", "Foto da 1ª SB, posta por MAJ SILVA em 02/12/2026" ou "Foto do 2º GB, vem da unidade de cima". */
function Origem({ imagem }: { imagem: ImagemDoModulo }) {
  if (imagem.origem === 'arte' || !imagem.daUnidade) return <><b className="font-semibold text-tinta">Arte do sistema</b></>;
  const quem = `Foto ${daUnidade(imagem.daUnidade.sigla)}`;
  return imagem.origem === 'propria' ? (
    <>
      <b className="font-semibold text-tinta">{quem}</b>, posta por {imagem.postaPor} em {dataPorExtenso(imagem.postaEm!)}
    </>
  ) : (
    <>
      <b className="font-semibold text-tinta">{quem}</b>, vem da unidade de cima
    </>
  );
}

/**
 * "Imagens dos módulos" (6.183, só o gestor e o administrador): cada módulo do mosaico tem uma arte do sistema, e a unidade pode trocá-la pela foto dela. A foto da unidade de cima vale para as de baixo, até uma delas pôr a sua.
 * O arquivo (JPG, PNG ou WebP, até 4 MB) vai como está, e a API confere o tipo pelo conteúdo.
 */
export function ImagensDosModulos({ unidadeId, sigla }: { unidadeId: string; sigla: string }) {
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery(consultaImagens(unidadeId));
  const { salvando, travar } = useTrava();
  const clara = useTemaDaConta() === 'claro';
  const [erro, setErro] = useState<string | null>(null);
  const escolhendo = useRef<ModuloComBloco | null>(null);
  const campo = useRef<HTMLInputElement>(null);

  if (isPending) return <Espera className="py-6" />;
  if (error) return <p role="alert" className="py-6 text-alerta">{mensagemDe(error)}</p>;

  const escolher = (m: ModuloComBloco) => {
    escolhendo.current = m;
    campo.current?.click();
  };
  const enviar = travar(async (arquivo: File) => {
    const m = escolhendo.current;
    if (!m) return;
    setErro(null);
    try {
      await porFotoNoModulo(queryClient, unidadeId, m, arquivo);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });
  const voltar = travar(async (m: ModuloComBloco) => {
    setErro(null);
    try {
      await voltarAArte(queryClient, unidadeId, m);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });

  return (
    <section aria-labelledby="imagens-titulo" className="grid max-w-5xl gap-4 rounded-xl border border-linha bg-superficie p-4 md:p-5">
      <h3 id="imagens-titulo" className="font-cond text-nome font-semibold">Imagens dos módulos</h3>
      <p className="max-w-prose text-apagado">Troque a arte de um módulo pela foto da unidade. A foto vale para as unidades de baixo que não puseram a sua.</p>
      <input
        ref={campo}
        type="file"
        accept={TIPOS}
        aria-label="Foto do módulo"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = '';
          if (arquivo) void enviar(arquivo);
        }}
      />
      {erro && <p role="alert" className="text-alerta">{erro}</p>}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
        {COM_BLOCO_NA_INICIAL.map((m) => {
          const imagem = data.find((i) => i.modulo === m) ?? { modulo: m, origem: 'arte' as const, daUnidade: null, postaPor: null, postaEm: null };
          return (
            <li key={m} aria-label={nomeDoModulo(m)} className="grid content-start gap-2">
              <Amostra modulo={m} unidadeId={unidadeId} imagem={imagem} clara={clara} />
              <p className="text-apoio text-apagado"><Origem imagem={imagem} /></p>
              <div className={cn('flex flex-wrap gap-1.5')}>
                {imagem.origem === 'propria' ? (
                  <>
                    <Button type="button" variant="secundario" size="sm" disabled={salvando} onClick={() => escolher(m)}>Trocar a foto</Button>
                    <Button type="button" variant="discreto" size="sm" disabled={salvando} onClick={() => void voltar(m)}>Voltar à arte</Button>
                  </>
                ) : (
                  <Button type="button" variant="secundario" size="sm" disabled={salvando} onClick={() => escolher(m)}>Pôr a foto {daUnidade(sigla)}</Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
