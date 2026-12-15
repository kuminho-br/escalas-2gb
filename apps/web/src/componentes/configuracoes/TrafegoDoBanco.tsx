import { useQuery } from '@tanstack/react-query';
import type { TrafegoDoBanco as Trafego } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaTrafego } from '@/api/trafego';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Radio } from '@/componentes/ui/radio';
import { formatarBytes, formatarNumero } from '@/lib/trafego';
import { hoje, somarDias } from '@/lib/meses';

const PERIODOS = [
  { valor: 'hoje', nome: 'Hoje' },
  { valor: 'ontem', nome: 'Ontem' },
  { valor: 'semana', nome: '7 dias' },
] as const;
type Periodo = (typeof PERIODOS)[number]['valor'];

const LIMITE_DA_LISTA = 30;

/** O período escolhido vira o pedido: hoje e a semana terminam hoje (a API assume); ontem pede o dia. */
const pedidoDe = (p: Periodo): [1 | 7, string | undefined] => (p === 'semana' ? [7, undefined] : p === 'ontem' ? [1, somarDias(hoje(), -1)] : [1, undefined]);

/** "2026-12-15" -> "15/12". */
const diaCurto = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/**
 * "Tráfego do banco" (6.214, só o administrador): o que cada tela pede ao banco, por dia. A rota é o endereço da tela, sem os números (nunca guarda quem pediu). Serve para medir a economia
 * da 6.213 e achar a próxima rota a cortar: quem mais lê vem primeiro, com uma barra do tamanho relativo.
 */
export function TrafegoDoBanco() {
  const [periodo, setPeriodo] = useState<Periodo>('hoje');
  const [dias, ate] = pedidoDe(periodo);
  const { data, error, isPending } = useQuery(consultaTrafego(dias, ate));
  return (
    <section className="grid max-w-5xl gap-5">
      <p className="max-w-2xl text-sm text-apagado">
        O que cada tela pede ao banco. “Lido” é o que o banco devolveu; “enviado” é o que chegou ao navegador. A rota é o endereço da tela, sem os números, e nada aqui diz quem pediu.
      </p>
      <div role="radiogroup" aria-label="Período" className="flex flex-wrap gap-x-5 gap-y-2">
        {PERIODOS.map((p) => (
          <label key={p.valor} className="flex items-center gap-2 text-sm">
            <Radio name="periodo-do-trafego" checked={periodo === p.valor} onChange={() => setPeriodo(p.valor)} />
            {p.nome}
          </label>
        ))}
      </div>
      {isPending ? (
        <Espera className="py-6" />
      ) : error ? (
        <p role="alert" className="py-6 text-alerta">{mensagemDe(error)}</p>
      ) : (
        <Medicao dados={data} />
      )}
    </section>
  );
}

function Medicao({ dados }: { dados: Trafego }) {
  const [todas, setTodas] = useState(false);
  const { total, rotas, semana } = dados;
  const visiveis = todas ? rotas : rotas.slice(0, LIMITE_DA_LISTA);
  const maiorRota = Math.max(1, ...rotas.map((r) => r.bytesLidos));
  const maiorDia = Math.max(1, ...semana.map((d) => d.bytesLidos));
  return (
    <>
      <dl role="group" aria-label="Resumo do período" className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <Numero rotulo="Lido do banco" valor={formatarBytes(total.bytesLidos)} />
        <Numero rotulo="Enviado ao navegador" valor={formatarBytes(total.bytesEnviados)} />
        <Numero rotulo="Chamadas" valor={formatarNumero(total.chamadas)} />
        <Numero rotulo="Consultas ao banco" valor={formatarNumero(total.consultas)} />
      </dl>

      <div>
        <h3 className="text-sm font-medium">Lido do banco por dia, nos 7 dias até o fim do período</h3>
        <ul aria-label="Lido do banco por dia, nos 7 dias até o fim do período" className="mt-2 grid max-w-2xl grid-cols-7 items-end gap-2">
          {semana.map((d) => (
            <li key={d.dia} className="flex flex-col items-center gap-1 text-center text-apoio">
              <span className="tabular-nums">{formatarBytes(d.bytesLidos)}</span>
              <span className="flex h-16 w-full items-end rounded-controle bg-passa">
                <span aria-hidden className="w-full rounded-controle bg-vinho" style={{ height: `${Math.max(d.bytesLidos ? 4 : 0, (d.bytesLidos / maiorDia) * 100)}%` }} />
              </span>
              <span className="text-apagado">{diaCurto(d.dia)}</span>
            </li>
          ))}
        </ul>
      </div>

      {rotas.length === 0 ? (
        <p className="text-sm text-apagado">Ainda não há medição neste período.</p>
      ) : (
        <div>
          <div className="overflow-x-auto rounded-xl border border-linha bg-superficie">
            <table aria-label="Rotas que mais leram do banco" className="w-full text-sm">
              <thead>
                <tr className="border-b border-linha text-left">
                  <th scope="col" className="px-4 py-2.5 font-medium">Rota</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Chamadas</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Consultas</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Linhas</th>
                  <th scope="col" className="w-48 px-3 py-2.5 text-right font-medium">Lido</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Enviado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {visiveis.map((r) => (
                  <tr key={`${r.metodo} ${r.rota}`}>
                    <td className="px-4 py-2.5 font-mono text-apoio">{r.metodo === 'GET' ? r.rota : `${r.metodo} ${r.rota}`}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatarNumero(r.chamadas)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatarNumero(r.consultas)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatarNumero(r.linhas)}</td>
                    <td className="relative px-3 py-2.5 text-right tabular-nums">
                      <span aria-hidden className="absolute inset-y-1.5 right-0 rounded-controle bg-vinho/15" style={{ width: `${(r.bytesLidos / maiorRota) * 100}%` }} />
                      <span className="relative">{formatarBytes(r.bytesLidos)}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatarBytes(r.bytesEnviados)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rotas.length > LIMITE_DA_LISTA && !todas && (
            <Button type="button" variant="secundario" className="mt-3" onClick={() => setTodas(true)}>
              Mostrar as {rotas.length} rotas
            </Button>
          )}
        </div>
      )}
    </>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-apoio text-apagado">{rotulo}</dt>
      <dd className="text-lg font-medium tabular-nums">{valor}</dd>
    </div>
  );
}
