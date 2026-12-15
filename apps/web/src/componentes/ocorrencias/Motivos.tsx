import { useQuery } from '@tanstack/react-query';
import type { ContaNoMapa, MotivoCadastrado } from 'contratos';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaMotivos } from '@/api/ocorrencias-cadastros';
import { Recusa, useGravarCadastro } from '@/componentes/ocorrencias/comum';
import { Espera } from '@/componentes/resposta/Espera';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';

const COMO_CONTA: [ContaNoMapa, string][] = [['pela_natureza', 'Pela natureza'], ['linha_propria', 'Linha própria'], ['nao_conta', 'Não conta']];

function Linha({ m, gravando, gravar }: { m: MotivoCadastrado; gravando: boolean; gravar: ReturnType<typeof useGravarCadastro>['gravar'] }) {
  const [linha, setLinha] = useState(m.linhaNoMapa ?? '');
  const [vista, setVista] = useState(m.linhaNoMapa);
  if (vista !== m.linhaNoMapa) {
    setVista(m.linhaNoMapa);
    setLinha(m.linhaNoMapa ?? '');
  }
  const mudar = (parte: Partial<MotivoCadastrado>) => {
    const novo = { ...m, ...parte };
    // o nome da linha só existe na linha própria: ao passar para ela, nasce com o nome do motivo
    const linhaNoMapa = novo.contaNoMapa === 'linha_propria' ? (novo.linhaNoMapa?.trim() || novo.nome) : null;
    void gravar('PATCH', `motivos/${m.id}`, { nome: novo.nome, contaNoMapa: novo.contaNoMapa, linhaNoMapa, exigeClassificacao: novo.exigeClassificacao });
  };
  return (
    <tr className="border-t border-linha align-top">
      <th scope="row" className="px-3 py-2.5 text-left font-semibold">{m.nome}</th>
      <td className="px-3 py-2">
        <Selecao aria-label={`Como conta, ${m.nome}`} className="min-w-40" disabled={gravando} value={m.contaNoMapa} onChange={(e) => mudar({ contaNoMapa: e.target.value as ContaNoMapa })}>
          {COMO_CONTA.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </Selecao>
      </td>
      <td className="px-3 py-2">
        {m.contaNoMapa === 'linha_propria' ? (
          <Input aria-label={`Nome da linha, ${m.nome}`} className="min-w-36" maxLength={60} value={linha} onChange={(e) => setLinha(e.target.value)} onBlur={() => linha.trim() !== (m.linhaNoMapa ?? '') && mudar({ linhaNoMapa: linha })} />
        ) : (
          <span className="inline-block py-1.5 text-apagado">{m.contaNoMapa === 'nao_conta' ? 'Não aparece' : 'A da natureza'}</span>
        )}
      </td>
      <td className="px-3 py-2">
        <label className="flex min-h-9 items-center gap-2">
          <Checkbox checked={m.exigeClassificacao} disabled={gravando} aria-label={`Exige a classificação completa, ${m.nome}`} onChange={(e) => mudar({ exigeClassificacao: e.target.checked })} />
          Natureza, grupo e subgrupo
        </label>
      </td>
      <td className="px-2 py-2 text-right">
        <Button type="button" variant="discreto" size="icon-sm" className="max-sm:size-11" disabled={gravando} aria-label={`Apagar ${m.nome}`} onClick={() => void gravar('DELETE', `motivos/${m.id}`)}>
          <Trash2 aria-hidden />
        </Button>
      </td>
    </tr>
  );
}

/** "Motivos de finalização" (6.210.1): cada um diz como a ocorrência conta no Mapa. A mudança grava na hora. */
export function Motivos() {
  const dados = useQuery(consultaMotivos());
  const { gravar, erro, gravando } = useGravarCadastro();
  const [novo, setNovo] = useState<string | null>(null);
  if (dados.isPending) return <Espera />;
  if (dados.error) return <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>;

  const criar = async (e: FormEvent) => {
    e.preventDefault();
    const nome = novo?.trim();
    if (nome && (await gravar('POST', 'motivos', { nome, contaNoMapa: 'linha_propria', linhaNoMapa: nome, exigeClassificacao: false }))) setNovo(null);
  };
  return (
    <div className="grid grid-cols-1 gap-3">
      <Recusa texto={erro} />
      {novo === null ? (
        <Button type="button" variant="secundario" className="justify-self-end max-sm:min-h-11" onClick={() => setNovo('')}><Plus aria-hidden />Novo motivo</Button>
      ) : (
        <form noValidate onSubmit={(e) => void criar(e)} className="flex flex-wrap items-end gap-2 rounded-xl border border-linha bg-superficie p-3">
          <div className="grid gap-1">
            <Label htmlFor="motivo-nome">Nome do motivo</Label>
            <Input id="motivo-nome" autoFocus maxLength={60} value={novo} onChange={(e) => setNovo(e.target.value)} />
          </div>
          <Button type="submit" size="sm" disabled={gravando || !novo.trim()}>Criar</Button>
          <Button type="button" size="sm" variant="discreto" onClick={() => setNovo(null)}>Cancelar</Button>
        </form>
      )}
      <div className="relative overflow-x-auto rounded-xl border border-linha bg-superficie">
        <table className="w-full min-w-190 border-collapse text-corpo">
          <thead>
            <tr className="text-left text-apoio text-apagado">
              {['Motivo', 'Como conta no Mapa', 'Nome da linha', 'Exige a classificação completa'].map((t) => <th key={t} scope="col" className="px-3 py-2 font-semibold">{t}</th>)}
              <th scope="col" className="px-2 py-2"><span className="sr-only">Apagar</span></th>
            </tr>
          </thead>
          <tbody>
            {dados.data.map((m) => <Linha key={m.id} m={m} gravando={gravando} gravar={gravar} />)}
          </tbody>
        </table>
      </div>
    </div>
  );
}
