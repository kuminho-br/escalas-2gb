// "Atualizar andamento" (6.210.2): cada registro entra na linha do tempo, com a hora e quem registrou, e não se edita depois.
import type { NovoAndamento, Ocorrencia } from 'contratos';
import { useState } from 'react';
import { mensagemComCampo } from '@/api/cliente';
import type { Acoes } from '@/api/ocorrencias';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Textarea } from '@/componentes/ui/textarea';
import { hora, tituloDe, useAgora } from './formatos';
import { Janela } from './Janela';
import { CampoDoFormulario, Opcoes, SIM_NAO } from './Opcoes';

export function Andamento({ ocorrencia: o, acoes, aoFechar }: { ocorrencia: Ocorrencia; acoes: Acoes; aoFechar: () => void }) {
  const avisar = useAviso();
  const agora = useAgora();
  const [campos, setCampos] = useState({ situacao: '', acoes: '', riscos: '', apoio: '', previsao: '' });
  const [reforco, setReforco] = useState('nao');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const de = (nome: keyof typeof campos) => ({ value: campos[nome], onChange: (e: { target: { value: string } }) => setCampos((c) => ({ ...c, [nome]: e.target.value })) });

  async function salvar() {
    const preenchidos = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
    if (!Object.keys(preenchidos).length && reforco !== 'sim') return setErro('Escreva o andamento.');
    setSalvando(true);
    setErro(null);
    const quando = new Date().toISOString();
    try {
      await acoes.andamento(o.id, { quando, ...preenchidos, precisaReforco: reforco === 'sim' } as NovoAndamento);
      avisar({ texto: `Andamento registrado às ${hora(quando)}.` });
      aoFechar();
    } catch (e) {
      setErro(mensagemComCampo(e));
      setSalvando(false);
    }
  }

  return (
    <Janela
      titulo="Atualizar andamento"
      descricao={`${tituloDe(o)}, ${o.municipio.nome}. Cada registro fica na linha do tempo, com a hora e o seu nome.`}
      aoFechar={aoFechar}
      aoEnviar={() => void salvar()}
      erro={erro}
      nota={hora(agora)}
      rodape={
        <>
          <Button type="button" variant="secundario" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" ocupado={salvando ? 'Registrando…' : undefined}>
            Registrar andamento
          </Button>
        </>
      }
    >
      <CampoDoFormulario rotulo="Situação constatada no local" para="oc-situacao">
        <Textarea id="oc-situacao" rows={3} maxLength={2000} placeholder="O que a guarnição encontrou" {...de('situacao')} />
      </CampoDoFormulario>
      <CampoDoFormulario rotulo="Ações realizadas (opcional)" para="oc-acoes">
        <Textarea id="oc-acoes" rows={2} maxLength={2000} {...de('acoes')} />
      </CampoDoFormulario>
      <CampoDoFormulario rotulo="Riscos que continuam (opcional)" para="oc-riscos">
        <Textarea id="oc-riscos" rows={2} maxLength={2000} {...de('riscos')} />
      </CampoDoFormulario>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Opcoes legenda="Precisa de reforço?" opcoes={SIM_NAO} valor={reforco} aoEscolher={setReforco} />
        <CampoDoFormulario rotulo="Apoio de outras instituições (opcional)" para="oc-apoio">
          <Input id="oc-apoio" maxLength={500} placeholder="PM, SAMU, Neoenergia…" {...de('apoio')} />
        </CampoDoFormulario>
      </div>
      <CampoDoFormulario rotulo="Previsão (opcional)" para="oc-previsao">
        <Input id="oc-previsao" maxLength={500} placeholder="Como deve evoluir" {...de('previsao')} />
      </CampoDoFormulario>
      <p className="text-apoio text-apagado">Um registro não se edita depois. Errou? Faça outro corrigindo.</p>
    </Janela>
  );
}
