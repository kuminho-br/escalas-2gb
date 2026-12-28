import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { OficialExterno } from 'contratos';
import { ehOficialPeloQuadro } from 'dominio';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaParaTrazer } from '@/api/consulta';
import { consultaOficiaisExternos, mudarOficialExterno, tirarOficialExterno, trazerOficialExterno } from '@/api/oficiais';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { dataBr } from '@/componentes/militares/Secao';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { hoje } from '@/lib/meses';

const periodo = (v: OficialExterno) => `desde ${dataBr(v.desde)}${v.ate ? ` até ${dataBr(v.ate)}` : ', sem data de fim'}`;

/** 6.313.2 (spec 2.4): oficiais de outras unidades que o gestor traz para esta escala, com início e, se quiser, fim. Aparecem só aqui; a lotação deles não muda. */
export function OficiaisDeOutrasUnidades({ unidadeId, escalaId }: { unidadeId: string; escalaId: string }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const { salvando, travar } = useTrava();
  const lista = useQuery(consultaOficiaisExternos(escalaId));
  const [campo, setCampo] = useState('');
  const [texto, setTexto] = useState('');
  const [desde, setDesde] = useState('');
  const [ate, setAte] = useState('');
  const [mudando, setMudando] = useState<{ id: string; fim: string } | null>(null);
  const busca = useQuery({ ...consultaParaTrazer(texto, unidadeId), enabled: texto.length >= 3 });
  // só oficial de fora da unidade se traz: a API confere o quadro no período; aqui a lista já vem sem quem não pode
  const achados = (busca.data?.militares ?? []).filter((m) => ehOficialPeloQuadro(m.quadro) && !m.daUnidade);
  const fazer = travar(async (acao: () => Promise<unknown>, aviso: string, depois?: () => void) => {
    try {
      await acao();
      avisar({ texto: aviso });
      depois?.();
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    }
  });
  const quem = (v: OficialExterno) => `${v.posto} ${v.nomeGuerra}`;
  const tirar = async (v: OficialExterno) => {
    if (await confirmar({ titulo: `Tirar ${quem(v)} da escala?`, texto: 'Os serviços já lançados ficam.', verbo: 'Tirar' })) await fazer(() => tirarOficialExterno(queryClient, escalaId, v.vinculoId), `${quem(v)} saiu da escala.`);
  };
  return (
    <details className="mb-3 rounded-lg border border-linha px-4 py-3">
      <summary className="cursor-pointer font-cond text-base font-semibold">Oficiais de outras unidades{lista.data?.length ? ` (${lista.data.length})` : ''}</summary>
      <p className="mt-2 text-sm text-apagado">Quem for trazido entra só nesta escala, no período escolhido. A lotação dele não muda.</p>
      {lista.error && <p role="alert" className="text-alerta">{mensagemDe(lista.error)}</p>}
      <ul aria-label="Oficiais de outras unidades" className="divide-y divide-linha">
        {(lista.data ?? []).map((v) => (
          <li key={v.vinculoId} className="grid gap-2 py-2">
            <span>{`${quem(v)} · ${v.lotacao} · ${periodo(v)}`}</span>
            <div className="flex flex-wrap items-end gap-2">
              <Button type="button" variant="secundario" size="sm" aria-label={`Mudar o fim de ${quem(v)}`} onClick={() => setMudando({ id: v.vinculoId, fim: v.ate ?? '' })}>Mudar o fim</Button>
              <Button type="button" variant="secundario" size="sm" disabled={salvando} aria-label={`Tirar ${quem(v)}`} onClick={() => void tirar(v)}>Tirar</Button>
              {mudando?.id === v.vinculoId && (
                <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void fazer(() => mudarOficialExterno(queryClient, escalaId, v.vinculoId, { ate: mudando.fim || null }), mudando.fim && mudando.fim < hoje() ? `Fim do período salvo. O período já terminou: ${quem(v)} saiu desta lista.` : 'Fim do período salvo.', () => setMudando(null)); }}>
                  <Input type="date" autoFocus aria-label={`Fim do período de ${quem(v)}`} value={mudando.fim} onChange={(e) => setMudando({ ...mudando, fim: e.target.value })} />
                  <Button type="submit" size="sm" disabled={salvando}>Salvar</Button>
                </form>
              )}
            </div>
          </li>
        ))}
      </ul>
      <form className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_9rem_9rem_auto]" role="search" onSubmit={(e) => { e.preventDefault(); setTexto(campo.trim()); }}>
        <div className="grid gap-1.5"><Label htmlFor="oficial-externo-busca">Buscar oficial por nome ou matrícula</Label><Input id="oficial-externo-busca" value={campo} onChange={(e) => setCampo(e.target.value)} autoComplete="off" /></div>
        <div className="grid gap-1.5"><Label htmlFor="oficial-externo-desde">Início</Label><Input id="oficial-externo-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></div>
        <div className="grid gap-1.5"><Label htmlFor="oficial-externo-ate">Fim (opcional)</Label><Input id="oficial-externo-ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></div>
        <Button type="submit" variant="secundario">Buscar</Button>
      </form>
      {busca.error && <p role="alert" className="mt-2 text-alerta">{mensagemDe(busca.error)}</p>}
      {busca.data?.haMais && <p role="status" className="mt-2 text-sm text-pendencia">Há mais militares. Refine a busca.</p>}
      {busca.data && !busca.data.haMais && achados.length === 0 && <p className="mt-2 text-apagado">Nenhum oficial de outra unidade encontrado. Confira o nome ou a matrícula.</p>}
      <ul aria-label="Resultado da busca" className="mt-2 divide-y divide-linha">
        {achados.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 py-2">
            <span>{`${m.postoGrad} ${m.nomeGuerra} · ${m.lotacao ? `lotado em ${m.lotacao}` : 'sem lotação hoje'}`}</span>
            <Button type="button" variant="secundario" size="sm" disabled={salvando || !desde} aria-label={`Trazer oficial ${m.postoGrad} ${m.nomeGuerra}`} onClick={() => void fazer(() => trazerOficialExterno(queryClient, escalaId, { militarId: m.id, desde, ate: ate || null }), `${m.nomeGuerra} agora está nesta escala.`)}>Trazer oficial</Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
