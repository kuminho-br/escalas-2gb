// A linha do toque (6.210.2): o que acabou de ser gravado, com "Desfazer" e "Ajustar hora". Some quando outra pessoa mexe no horário.
import type { EmpenhoDaOcorrencia } from 'contratos';
import { useState } from 'react';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { Button } from '@/componentes/ui/button';
import { cn } from '@/lib/utils';
import { usePendentes } from '@/api/ocorrencias';
import { hora, horaDoCampo, instanteDaHora, ROTULO_DO_HORARIO } from './formatos';
import { Janela } from './Janela';
import { SeloNaoEnviado } from './SemSinal';
import { toqueAindaVale, type Horarios } from './useHorarios';

export function LinhaDoToque({ empenho, horarios, className }: { empenho: EmpenhoDaOcorrencia; horarios: Horarios; className?: string }) {
  const [ajustando, setAjustando] = useState(false);
  const { toque } = horarios;
  const naoEnviado = usePendentes().horarios;
  if (!toque || toque.empenhoId !== empenho.id) return null;
  // a janela aberta fica mesmo sem a linha: o próprio ajuste tira o horário por um instante, e a recusa precisa aparecer nela
  const vale = toqueAindaVale(empenho, toque);
  const botao = 'min-h-8 font-semibold text-tinta underline underline-offset-3 max-md:min-h-11 disabled:opacity-50';
  return (
    <>
      {vale && (
        <p role="status" className={cn('flex flex-wrap items-center gap-x-4 text-apoio font-semibold', className)}>
          <span className="mr-auto">
            {ROTULO_DO_HORARIO[toque.horario]} às {hora(toque.em)}.
          </span>
          {naoEnviado.has(`${empenho.id}:${toque.horario}`) && <SeloNaoEnviado />}
          <button type="button" className={botao} disabled={horarios.gravando} onClick={() => void horarios.desfazer()}>
            Desfazer
          </button>
          <button type="button" className={botao} disabled={horarios.gravando} onClick={() => setAjustando(true)}>
            Ajustar hora
          </button>
        </p>
      )}
      {ajustando && <AjustarHora empenho={empenho} horarios={horarios} aoFechar={() => setAjustando(false)} />}
    </>
  );
}

function AjustarHora({ empenho, horarios, aoFechar }: { empenho: EmpenhoDaOcorrencia; horarios: Horarios; aoFechar: () => void }) {
  const toque = horarios.toque!;
  const [valor, setValor] = useState(() => horaDoCampo(toque.em));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    const em = instanteDaHora(valor, new Date(toque.em), { ate: new Date(Date.now() + 60_000) });
    if (!em) return setErro('Informe uma hora que já passou.');
    setSalvando(true);
    const recusa = await horarios.ajustar(empenho, em);
    setSalvando(false);
    if (recusa) return setErro(recusa);
    aoFechar();
  }
  return (
    <Janela
      titulo="Ajustar hora"
      descricao={`${empenho.guarnicao.viatura ?? empenho.guarnicao.nome}: ${ROTULO_DO_HORARIO[toque.horario].toLowerCase()}.`}
      aoFechar={aoFechar}
      aoEnviar={salvar}
      erro={erro}
      rodape={
        <>
          <Button type="button" variant="secundario" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" ocupado={salvando ? 'Salvando…' : undefined}>
            Salvar hora
          </Button>
        </>
      }
    >
      <div className="grid gap-1.5">
        <Label htmlFor="oc-ajuste">Hora</Label>
        <Input id="oc-ajuste" type="time" value={valor} onChange={(e) => setValor(e.target.value)} />
      </div>
    </Janela>
  );
}
