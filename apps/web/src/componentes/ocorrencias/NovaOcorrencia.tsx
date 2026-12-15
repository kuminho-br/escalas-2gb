// A nova ocorrência e a correção do acionamento (6.210.2): o mesmo formulário. Na ligação bastam a natureza e a cidade; o resto entra depois.
import type { AlteracaoDaOcorrencia, CatalogosDeOcorrencias, NovaOcorrencia as Nova, Ocorrencia } from 'contratos';
import { useState } from 'react';
import { mensagemComCampo } from '@/api/cliente';
import type { Acoes } from '@/api/ocorrencias';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Textarea } from '@/componentes/ui/textarea';
import { classificacaoDe, EscolherClassificacao, paraApi } from './EscolherClassificacao';
import { horaDoCampo, instanteDaHora } from './formatos';
import { Janela } from './Janela';
import { CampoDoFormulario, Opcoes, SIM_NAO } from './Opcoes';

const ORIGENS = ['Telefone 193', 'CIODS', 'Presencial'];

export function NovaOcorrencia({ ocorrencia: o, catalogos, sbSugerida, quem, acoes, aoFechar, aoRegistrar }: {
  /** Com ela, o formulário corrige o acionamento. */
  ocorrencia?: Ocorrencia;
  catalogos: CatalogosDeOcorrencias;
  /** A SB em que o despachante está escalado. */
  sbSugerida: string | null;
  quem: string;
  acoes: Acoes;
  aoFechar: () => void;
  aoRegistrar?: (o: Ocorrencia) => void;
}) {
  const daLista = (id: string | null | undefined) => (catalogos.unidades.some((u) => u.id === id) ? id! : '');
  const [classe, setClasse] = useState(() => classificacaoDe(o));
  const [codigoIbge, setCidade] = useState(o?.municipio.codigoIbge ?? '');
  const [sb, setSb] = useState(o?.unidade.id ?? daLista(sbSugerida));
  // a SB que a pessoa escolheu não é trocada pela da cidade
  const [sbEscolhida, setSbEscolhida] = useState(!!o);
  const [endereco, setEndereco] = useState(o?.endereco ?? '');
  const [relato, setRelato] = useState(o?.relato ?? '');
  const [origem, setOrigem] = useState(o ? (o.origemDoChamado ?? '') : ORIGENS[0]!);
  // a hora só conta se a pessoa mexer: sem isso, vale a da gravação (na nova) ou a que já está (na correção)
  const [hora, setHora] = useState<string | null>(null);
  const [abertaEm] = useState(() => new Date());
  const [protocolo, setProtocolo] = useState(o?.protocoloExterno ?? '');
  const [vitimas, setVitimas] = useState(o?.numeroDeVitimas?.toString() ?? '');
  const [estadoDasVitimas, setEstadoDasVitimas] = useState(o?.estadoDasVitimas ?? '');
  const [oficial, setOficial] = useState(o?.oficialAcionado === true ? 'sim' : o?.oficialAcionado === false ? 'nao' : '');
  const [mais, setMais] = useState(!!(o && (o.protocoloExterno || o.numeroDeVitimas !== null || o.estadoDasVitimas || o.oficialAcionado !== null)));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const daCidade = catalogos.unidades.find((u) => u.id === catalogos.municipios.find((m) => m.codigoIbge === codigoIbge)?.unidadeId);

  function escolherCidade(codigo: string) {
    setCidade(codigo);
    if (sbEscolhida) return;
    setSb(daLista(catalogos.municipios.find((m) => m.codigoIbge === codigo)?.unidadeId) || daLista(sbSugerida));
  }

  function valores() {
    const texto = (t: string) => t.trim() || null;
    return {
      unidadeId: sb,
      codigoIbge,
      ...paraApi(classe),
      acionadaEm: hora === null ? null : instanteDaHora(hora, o ? new Date(o.acionadaEm) : new Date(), { ate: new Date() }),
      endereco: texto(endereco),
      relato: texto(relato),
      origemDoChamado: texto(origem),
      protocoloExterno: texto(protocolo),
      numeroDeVitimas: vitimas.trim() === '' ? null : Number(vitimas),
      estadoDasVitimas: texto(estadoDasVitimas),
      oficialAcionado: oficial === '' ? null : oficial === 'sim',
    };
  }

  async function salvar() {
    if (!classe.naturezaId) return setErro('Escolha a natureza.');
    if (classe.subgrupo === 'outro' && !classe.outro.trim()) return setErro('Escreva o que não achou na lista.');
    if (!codigoIbge) return setErro('Escolha o município.');
    if (!sb) return setErro('Escolha a SB.');
    const v = valores();
    if (hora !== null && v.acionadaEm === null) return setErro('Informe a hora do acionamento, que já passou.');
    if (v.numeroDeVitimas !== null && !(Number.isInteger(v.numeroDeVitimas) && v.numeroDeVitimas >= 0)) return setErro('O número de vítimas é um número inteiro.');
    setSalvando(true);
    setErro(null);
    try {
      if (o) {
        const antes: Record<string, unknown> = {
          unidadeId: o.unidade.id, codigoIbge: o.municipio.codigoIbge, naturezaId: o.natureza.id, grupoId: o.grupo?.id ?? null, subgrupoId: o.subgrupo?.id ?? null, outro: o.outro, endereco: o.endereco,
          relato: o.relato, origemDoChamado: o.origemDoChamado, protocoloExterno: o.protocoloExterno, numeroDeVitimas: o.numeroDeVitimas, estadoDasVitimas: o.estadoDasVitimas, oficialAcionado: o.oficialAcionado,
        };
        // vai só o que mudou: o que outra pessoa gravou no meio, em outro campo, fica
        const mudou = Object.fromEntries(Object.entries(v).filter(([k, valor]) => (k === 'acionadaEm' ? valor !== null && horaDoCampo(valor as string) !== horaDoCampo(o.acionadaEm) : valor !== antes[k])));
        if (Object.keys(mudou).length) await acoes.alterar(o.id, mudou as AlteracaoDaOcorrencia);
        aoFechar();
      } else {
        const preenchido = Object.fromEntries(Object.entries(v).filter(([, valor]) => valor !== null));
        aoRegistrar?.(await acoes.acionar(preenchido as Nova));
      }
    } catch (e) {
      setErro(mensagemComCampo(e));
      setSalvando(false);
    }
  }

  return (
    <Janela
      titulo={o ? 'Editar o acionamento' : 'Nova ocorrência'}
      descricao={o ? 'Corrija o que for preciso. A alteração fica registrada com o seu nome.' : 'Só a natureza e a cidade são obrigatórias. O resto pode entrar depois.'}
      aoFechar={aoFechar}
      aoEnviar={() => void salvar()}
      erro={erro}
      nota={o ? `Registrada por ${o.registradaPor}` : `Registrada por ${quem}, despachante`}
      rodape={
        <>
          <Button type="button" variant="secundario" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" ocupado={salvando ? 'Salvando…' : undefined}>
            {o ? 'Salvar' : 'Registrar e empenhar'}
          </Button>
        </>
      }
    >
      <EscolherClassificacao naturezas={catalogos.naturezas} valor={classe} aoMudar={setClasse} />
      <div className="grid gap-3.5 sm:grid-cols-2">
        <CampoDoFormulario rotulo="Cidade" para="oc-cidade" ajuda={daCidade && `Atendida pela ${daCidade.sigla}.`}>
          <Selecao id="oc-cidade" value={codigoIbge} onChange={(e) => escolherCidade(e.target.value)}>
            <option value="">Escolha a cidade</option>
            {catalogos.municipios.map((m) => (
              <option key={m.codigoIbge} value={m.codigoIbge}>
                {m.nome}
              </option>
            ))}
          </Selecao>
        </CampoDoFormulario>
        <CampoDoFormulario rotulo="SB da ocorrência" para="oc-sb" ajuda="Vem com a da cidade. Você pode trocar.">
          <Selecao
            id="oc-sb"
            value={sb}
            onChange={(e) => {
              setSb(e.target.value);
              setSbEscolhida(true);
            }}
          >
            {!sb && <option value="">Escolha a SB</option>}
            {catalogos.unidades.map((u) => (
              <option key={u.id} value={u.id}>
                {u.sigla}
              </option>
            ))}
          </Selecao>
        </CampoDoFormulario>
      </div>
      <CampoDoFormulario rotulo="Endereço (opcional)" para="oc-endereco">
        <Input id="oc-endereco" value={endereco} maxLength={300} onChange={(e) => setEndereco(e.target.value)} />
      </CampoDoFormulario>
      <CampoDoFormulario rotulo="Relato de quem ligou (opcional)" para="oc-relato">
        <Textarea id="oc-relato" rows={3} value={relato} maxLength={2000} placeholder="O que a pessoa contou" onChange={(e) => setRelato(e.target.value)} />
      </CampoDoFormulario>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <CampoDoFormulario rotulo="Origem do chamado" para="oc-origem">
          <Selecao id="oc-origem" value={origem} onChange={(e) => setOrigem(e.target.value)}>
            <option value="">Não informada</option>
            {[...ORIGENS, ...(origem && !ORIGENS.includes(origem) ? [origem] : [])].map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </Selecao>
        </CampoDoFormulario>
        <CampoDoFormulario rotulo="Acionada às" para="oc-acionada" ajuda={o ? undefined : 'A hora de agora. Ajuste se registrar depois.'}>
          <Input id="oc-acionada" type="time" value={hora ?? horaDoCampo(o?.acionadaEm ?? abertaEm)} onChange={(e) => setHora(e.target.value)} />
        </CampoDoFormulario>
      </div>
      <Button type="button" variant="discreto" className="justify-self-start" aria-expanded={mais} onClick={() => setMais(!mais)}>
        Mais dados (opcional)
      </Button>
      {mais && (
        <div className="grid gap-3.5 sm:grid-cols-2">
          <CampoDoFormulario rotulo="Número de vítimas" para="oc-vitimas">
            <Input id="oc-vitimas" type="number" inputMode="numeric" min={0} value={vitimas} onChange={(e) => setVitimas(e.target.value)} />
          </CampoDoFormulario>
          <CampoDoFormulario rotulo="Estado das vítimas" para="oc-estado-vitimas">
            <Input id="oc-estado-vitimas" value={estadoDasVitimas} maxLength={2000} onChange={(e) => setEstadoDasVitimas(e.target.value)} />
          </CampoDoFormulario>
          <CampoDoFormulario rotulo="Protocolo externo" para="oc-protocolo">
            <Input id="oc-protocolo" value={protocolo} maxLength={100} onChange={(e) => setProtocolo(e.target.value)} />
          </CampoDoFormulario>
          <Opcoes legenda="Oficial de operações acionado?" opcoes={SIM_NAO} valor={oficial} aoEscolher={setOficial} />
        </div>
      )}
    </Janela>
  );
}
