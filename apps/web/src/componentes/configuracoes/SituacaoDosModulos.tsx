import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { IdDoModuloComSituacao, ModuloNaConfiguracao, SituacaoDoModulo } from 'contratos';
import { useState, type FormEvent } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaModulos, liberarMatricula, mudarSituacao, tirarLiberacao } from '@/api/modulos';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Espera } from '@/componentes/resposta/Espera';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { MODULOS } from '@/lib/modulos';

/** O nome do módulo como a tela inicial o mostra; o Laboratório não está em `MODULOS`. */
const nomeDe = (id: IdDoModuloComSituacao) => (id === 'laboratorio' ? 'Laboratório' : MODULOS.find((m) => m.id === id)?.nome ?? id);
const SITUACOES: { valor: SituacaoDoModulo; nome: string }[] = [
  { valor: 'publicado', nome: 'Publicado' },
  { valor: 'em_desenvolvimento', nome: 'Em desenvolvimento' },
];
const celula = 'border-b border-linha px-2.5 py-2.5 align-middle';
const cabeca = 'border-b border-linha px-2.5 py-2 text-left text-apoio font-semibold text-apagado';

/**
 * "Módulos" (6.244.1, só o administrador): cada módulo é publicado ou está em desenvolvimento. O publicado aparece para todos. O em desenvolvimento aparece só para os administradores e para as matrículas de "Quem testa",
 * e lá dentro usa os dados de teste. O Laboratório fica sempre em desenvolvimento. Mudar a situação não apaga nada do que o módulo gravou.
 */
export function SituacaoDosModulos() {
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery(consultaModulos);
  const { salvando, travar } = useTrava();
  const [erro, setErro] = useState<string | null>(null);

  if (isPending) return <Espera className="py-6" />;
  if (error) return <p role="alert" className="py-6 text-alerta">{mensagemDe(error)}</p>;

  const mudar = travar(async (modulo: IdDoModuloComSituacao, situacao: SituacaoDoModulo) => {
    setErro(null);
    try {
      await mudarSituacao(queryClient, modulo, { situacao });
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });

  return (
    <section aria-labelledby="modulos-titulo" className="grid max-w-3xl gap-4 rounded-xl border border-linha bg-superficie p-4 md:p-5">
      <h3 id="modulos-titulo" className="font-cond text-nome font-semibold">Módulos</h3>
      <p className="max-w-prose text-apagado">
        O módulo em desenvolvimento aparece só para os administradores e para as matrículas de &ldquo;Quem testa&rdquo;, e lá dentro usa os dados de teste. O que já foi gravado de verdade fica guardado e volta a aparecer quando o módulo é publicado.
      </p>
      {erro && <p role="alert" className="text-alerta">{erro}</p>}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-corpo">
          <thead>
            <tr>
              <th scope="col" className={cabeca}>Módulo</th>
              <th scope="col" className={cabeca}>Situação</th>
            </tr>
          </thead>
          <tbody>
            {data.map((m) => (
              <tr key={m.modulo}>
                <td className={celula}>{nomeDe(m.modulo)}</td>
                <td className={celula}>
                  <Selecao aria-label={`Situação de ${nomeDe(m.modulo)}`} value={m.situacao} disabled={salvando} onChange={(e) => void mudar(m.modulo, e.target.value as SituacaoDoModulo)} className="w-52">
                    {(m.modulo === 'laboratorio' ? SITUACOES.slice(1) : SITUACOES).map((s) => <option key={s.valor} value={s.valor}>{s.nome}</option>)}
                  </Selecao>
                  {m.modulo === 'laboratorio' && <small className="mt-1 block text-apoio text-apagado">Fica sempre em desenvolvimento.</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <QuemTesta modulos={data} />
    </section>
  );
}

/** Quem testa o módulo em desenvolvimento: as matrículas liberadas, módulo a módulo. A liberação de um módulo publicado fica guardada, sem valer. */
function QuemTesta({ modulos }: { modulos: ModuloNaConfiguracao[] }) {
  const queryClient = useQueryClient();
  const { salvando, travar } = useTrava();
  // o primeiro em desenvolvimento (ou, sem nenhum, o primeiro da lista) vem escolhido uma vez só: depois a escolha só muda pelo seletor, mesmo que o administrador publique o módulo mostrado
  const [escolhido, setEscolhido] = useState<IdDoModuloComSituacao>(() => (modulos.find((m) => m.situacao === 'em_desenvolvimento') ?? modulos[0]!).modulo);
  const [matricula, setMatricula] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  // a matrícula liberada ainda sem conta ativa (6.244.2): a liberação foi aceita e vale quando ela entrar no sistema
  const [semConta, setSemConta] = useState(false);
  const modulo = modulos.find((m) => m.modulo === escolhido) ?? modulos[0]!;

  const liberar = travar(async () => {
    if (!matricula.trim()) return;
    setErro(null);
    setSemConta(false);
    try {
      const liberada = await liberarMatricula(queryClient, modulo.modulo, { matricula: matricula.trim() });
      setSemConta(liberada.contaAtiva === false);
      setMatricula('');
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });
  const tirar = travar(async (militarId: string) => {
    setErro(null);
    setSemConta(false);
    try {
      await tirarLiberacao(queryClient, modulo.modulo, militarId);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });
  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    void liberar();
  };

  return (
    <fieldset className="grid gap-3 rounded-xl border border-dashed border-encaixe bg-passa p-3.5">
      <legend className="px-1.5 font-cond text-nome font-semibold">Quem testa</legend>
      <div className="grid gap-1.5">
        <Label htmlFor="quem-testa-modulo">Módulo</Label>
        <Selecao id="quem-testa-modulo" value={modulo.modulo} onChange={(e) => { setEscolhido(e.target.value as IdDoModuloComSituacao); setErro(null); setSemConta(false); }} className="w-56">
          {modulos.map((m) => <option key={m.modulo} value={m.modulo}>{nomeDe(m.modulo)}</option>)}
        </Selecao>
      </div>
      {modulo.situacao === 'publicado' && <p className="max-w-prose text-apagado">Publicado: todos veem este módulo. A lista abaixo fica guardada, sem valer, até ele voltar a ficar em desenvolvimento.</p>}
      {modulo.liberados.length === 0 ? (
        <p className="text-apagado">Ninguém liberado.</p>
      ) : (
        <ul className="grid gap-1.5">
          {modulo.liberados.map((l) => (
            <li key={l.militarId} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold">{l.posto} {l.nomeGuerra}</span>
              <span className="text-apagado">{l.matricula}</span>
              <Button type="button" variant="discreto" size="sm" disabled={salvando} aria-label={`Tirar ${l.posto} ${l.nomeGuerra}`} onClick={() => void tirar(l.militarId)}>Tirar</Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={enviar} className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="quem-testa-matricula">Matrícula</Label>
          <Input id="quem-testa-matricula" value={matricula} onChange={(e) => setMatricula(e.target.value)} autoComplete="off" className="w-44" />
        </div>
        <Button type="submit" disabled={salvando || !matricula.trim()}>Liberar</Button>
      </form>
      {semConta && <p role="status" className="max-w-prose text-pendencia">Esta matrícula ainda não tem conta ativa: a liberação vale quando ela entrar no sistema.</p>}
      {erro && <p role="alert" className="text-alerta">{erro}</p>}
    </fieldset>
  );
}
