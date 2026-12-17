import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MODULOS_DA_INICIAL, type ModuloDaInicial, type ModuloEmEvidencia } from 'contratos';
import { Flame } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaEvidencias, porEmEvidencia, tirarDaEvidencia } from '@/api/modulos-da-inicial';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { Selecao } from '@/componentes/Selecao';
import { hoje } from '@/lib/meses';
import { nomeDoModulo } from '@/lib/modulos-da-inicial';

/** "2026-12-20" vira "20/12/2026". */
const dataPorExtenso = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/**
 * "Módulos em evidência" (6.183, só o gestor e o administrador): o gestor põe um módulo da tela inicial em evidência até uma data (inclusive); o bloco pega fogo e sobe para o alto da tela de quem está na unidade e nas de baixo.
 * Em Missões e Publicações pega fogo o alto da coluna. O que veio da unidade de cima aparece apagado e só se tira lá; a unidade pode pôr outros, só para ela e as de baixo. Sem limite de módulos.
 */
export function ModulosEmEvidencia({ unidadeId, sigla }: { unidadeId: string; sigla: string }) {
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery(consultaEvidencias(unidadeId));
  const { salvando, travar } = useTrava();
  const [abrindo, setAbrindo] = useState(false);
  const [modulo, setModulo] = useState<ModuloDaInicial | ''>('');
  const [ate, setAte] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  if (isPending) return <Espera className="py-6" />;
  if (error) return <p role="alert" className="py-6 text-alerta">{mensagemDe(error)}</p>;
  const emEvidencia = new Set(data.map((e) => e.modulo));
  // o Quiz não tem bloco desde a 6.244.3 (é do menu das Instruções): não se põe em evidência
  const livres = MODULOS_DA_INICIAL.filter((m) => m !== 'quiz' && !emEvidencia.has(m));

  const abrir = () => {
    setErro(null);
    setModulo(livres[0] ?? '');
    setAte('');
    setAbrindo(true);
  };
  const pôr = travar(async () => {
    if (!modulo || !ate) return;
    setErro(null);
    try {
      await porEmEvidencia(queryClient, unidadeId, { modulo, ate });
      setAbrindo(false);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });
  const tirar = travar(async (e: ModuloEmEvidencia) => {
    setErro(null);
    try {
      await tirarDaEvidencia(queryClient, unidadeId, e.id);
    } catch (err) {
      setErro(mensagemDe(err));
    }
  });
  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    void pôr();
  };

  return (
    <section aria-labelledby="evidencias-titulo" className="grid max-w-3xl gap-4 rounded-xl border border-linha bg-superficie p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h3 id="evidencias-titulo" className="mr-auto font-cond text-nome font-semibold">Módulos em evidência</h3>
        {!abrindo && <Button type="button" onClick={abrir} disabled={livres.length === 0}>Pôr em evidência</Button>}
      </div>
      <p className="max-w-prose text-apagado">
        O bloco do módulo pega fogo e sobe para o alto da tela inicial de quem está {sigla.includes('º') ? 'no' : 'na'} {sigla} e nas unidades de baixo, até a data escolhida. Em Missões e Publicações, pega fogo o alto da coluna.
      </p>
      {abrindo && (
        <form onSubmit={enviar} className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-encaixe bg-passa p-3.5">
          <div className="grid gap-1.5">
            <Label htmlFor="evidencia-modulo">Módulo</Label>
            <Selecao id="evidencia-modulo" value={modulo} onChange={(e) => setModulo(e.target.value as ModuloDaInicial)} className="w-56">
              {livres.map((m) => <option key={m} value={m}>{nomeDoModulo(m)}</option>)}
            </Selecao>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="evidencia-ate">Até</Label>
            <Input id="evidencia-ate" type="date" min={hoje()} value={ate} onChange={(e) => setAte(e.target.value)} required className="w-44" />
          </div>
          <Button type="submit" disabled={salvando || !modulo || !ate}>Pôr em evidência</Button>
          <Button type="button" variant="secundario" onClick={() => setAbrindo(false)}>Cancelar</Button>
        </form>
      )}
      {erro && <p role="alert" className="text-alerta">{erro}</p>}
      {data.length === 0 ? (
        <p className="py-2 text-apagado">Nenhum módulo em evidência.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-corpo">
            <thead>
              <tr>
                <th scope="col" className="border-b border-linha px-2.5 py-2 text-left text-apoio font-semibold text-apagado">Módulo</th>
                <th scope="col" className="border-b border-linha px-2.5 py-2 text-left text-apoio font-semibold text-apagado">Até</th>
                <th scope="col" className="border-b border-linha px-2.5 py-2 text-left text-apoio font-semibold text-apagado">Quem pôs</th>
                <th scope="col" className="border-b border-linha px-2.5 py-2"><span className="sr-only">Ação</span></th>
              </tr>
            </thead>
            <tbody>
              {data.map((e) => {
                const deCima = e.daUnidade.id !== unidadeId;
                return (
                  <tr key={e.id} className={deCima ? 'text-apagado' : undefined}>
                    <td className="border-b border-linha px-2.5 py-2.5 align-middle">
                      <span className="inline-flex items-center gap-1 rounded-xs bg-pendencia-fundo px-1.5 text-apoio font-semibold text-pendencia"><Flame aria-hidden className="size-3.5" />Em evidência</span>{' '}
                      {nomeDoModulo(e.modulo)}
                      {deCima && <small className="block text-apoio">Do {e.daUnidade.sigla}: só lá dá para tirar</small>}
                    </td>
                    <td className="border-b border-linha px-2.5 py-2.5 align-middle">{dataPorExtenso(e.ate)}</td>
                    <td className="border-b border-linha px-2.5 py-2.5 align-middle">{e.postoPor}</td>
                    <td className="border-b border-linha px-2.5 py-2.5 text-right align-middle">
                      {e.podeTirar && (
                        <Button type="button" variant="discreto" size="sm" disabled={salvando} onClick={() => void tirar(e)}>
                          Tirar da evidência
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
