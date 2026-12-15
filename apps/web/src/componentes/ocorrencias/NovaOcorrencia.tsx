// A nova ocorrência e a correção do acionamento (6.210.2): o mesmo formulário. Na ligação bastam a natureza e a cidade; o resto entra depois.
import type { AlteracaoDaOcorrencia, CatalogosDeOcorrencias, NovaOcorrencia as Nova, Ocorrencia } from 'contratos';
import { useState } from 'react';
import { mensagemComCampo } from '@/api/cliente';
import type { Acoes } from '@/api/ocorrencias';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Textarea } from '@/componentes/ui/textarea';
import { formatarCoordenadas, lerCoordenadas } from '@/lib/coordenadas';
import { CampoDoEndereco } from './CampoDoEndereco';
import { classificacaoDe, EscolherClassificacao, paraApi } from './EscolherClassificacao';
import { horaDoCampo, horaQueJaPassou } from './formatos';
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
  aoRegistrar?: (o: { id: string }) => void;
}) {
  // as SBs que se escolhem (as que atendem ocorrências), com a mãe de cada uma, que vem da árvore do grupamento
  const dasSbs = catalogos.unidades.map((u) => ({ id: u.id, sigla: u.sigla, maeId: catalogos.arvore.find((x) => x.id === u.id)?.maeId ?? null }));
  const daLista = (id: string | null | undefined) => (catalogos.unidades.some((u) => u.id === id) ? id! : '');
  const [classe, setClasse] = useState(() => classificacaoDe(o));
  const [codigoIbge, setCidade] = useState(o?.municipio.codigoIbge ?? '');
  const [sb, setSb] = useState(o?.unidade.id ?? daLista(sbSugerida));
  // a SB que a pessoa escolheu não é trocada pela da cidade
  const [sbEscolhida, setSbEscolhida] = useState(!!o);
  const [endereco, setEndereco] = useState(o?.endereco ?? '');
  // as coordenadas do local, coladas ou marcadas no mapa (6.210.3): o texto do campo; vale o que ele diz
  const [coordenadas, setCoordenadas] = useState(o && o.latitude !== null && o.longitude !== null ? formatarCoordenadas({ lat: o.latitude, lng: o.longitude }) : '');
  const [relato, setRelato] = useState(o?.relato ?? '');
  const [origem, setOrigem] = useState(o ? (o.origemDoChamado ?? '') : ORIGENS[0]!);
  // sem mexer, vale a hora que o campo mostra: a de quando o formulário abriu (na nova, a da ligação) ou a que já está (na correção)
  const [hora, setHora] = useState<string | null>(null);
  const [abertaEm] = useState(() => new Date());
  const [acionadaAoAbrir] = useState(() => o?.acionadaEm);
  const [protocolo, setProtocolo] = useState(o?.protocoloExterno ?? '');
  const [vitimas, setVitimas] = useState(o?.numeroDeVitimas?.toString() ?? '');
  const [estadoDasVitimas, setEstadoDasVitimas] = useState(o?.estadoDasVitimas ?? '');
  const [oficial, setOficial] = useState(o?.oficialAcionado === true ? 'sim' : o?.oficialAcionado === false ? 'nao' : '');
  const [mais, setMais] = useState(!!(o && (o.protocoloExterno || o.numeroDeVitimas !== null || o.estadoDasVitimas || o.oficialAcionado !== null)));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  // o que o formulário trazia ao abrir: a correção compara com isto, e não com a ocorrência relida no meio
  const [aoAbrir] = useState<Record<string, unknown>>(campos);

  const daCidade = catalogos.unidades.find((u) => u.id === catalogos.municipios.find((m) => m.codigoIbge === codigoIbge)?.unidadeId);

  function escolherCidade(codigo: string) {
    setCidade(codigo);
    if (sbEscolhida) return;
    setSb(daLista(catalogos.municipios.find((m) => m.codigoIbge === codigo)?.unidadeId) || daLista(sbSugerida));
  }

  function campos() {
    const texto = (t: string) => t.trim() || null;
    const local = coordenadas.trim() ? lerCoordenadas(coordenadas) : null;
    return {
      unidadeId: sb,
      codigoIbge,
      ...paraApi(classe),
      endereco: texto(endereco),
      latitude: local?.lat ?? null,
      longitude: local?.lng ?? null,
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
    if (coordenadas.trim() && !lerCoordenadas(coordenadas)) return setErro('Confira as coordenadas: cole como -8.05, -34.9 ou apague o campo.');
    const v = campos();
    const lida = hora === null ? null : horaQueJaPassou(hora, 'Informe a hora do acionamento, que já passou.', acionadaAoAbrir);
    if (lida && lida.recusa !== undefined) return setErro(lida.recusa);
    if (v.numeroDeVitimas !== null && !(Number.isInteger(v.numeroDeVitimas) && v.numeroDeVitimas >= 0)) return setErro('O número de vítimas é um número inteiro.');
    setSalvando(true);
    setErro(null);
    try {
      if (o) {
        // vai só o que a pessoa mudou: o que outra pessoa gravou no meio, em outro campo, fica
        const mudou: Record<string, unknown> = Object.fromEntries(Object.entries(v).filter(([k, valor]) => valor !== aoAbrir[k]));
        // a classificação é uma coisa só: mexendo num nível, vão os quatro, para não se misturar com a de outra pessoa
        const classificacao = paraApi(classe);
        if (Object.keys(classificacao).some((k) => k in mudou)) Object.assign(mudou, classificacao);
        if (lida && horaDoCampo(lida.em) !== horaDoCampo(acionadaAoAbrir!)) mudou.acionadaEm = lida.em;
        if (Object.keys(mudou).length) await acoes.alterar(o.id, mudou as AlteracaoDaOcorrencia);
        aoFechar();
      } else {
        const preenchido = Object.fromEntries(Object.entries(v).filter(([, valor]) => valor !== null));
        aoRegistrar?.(await acoes.acionar({ ...preenchido, acionadaEm: lida?.em ?? abertaEm.toISOString() } as Nova));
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
          <EscolherUnidade
            id="oc-sb"
            rotulo="SB da ocorrência"
            unidades={dasSbs}
            todas={catalogos.arvore}
            valor={sb}
            textoVazio="Escolha a SB"
            aoEscolher={(id) => {
              setSb(id);
              setSbEscolhida(true);
            }}
          />
        </CampoDoFormulario>
      </div>
      <CampoDoEndereco valor={endereco} aoMudar={setEndereco} coordenadas={coordenadas} aoMudarCoordenadas={setCoordenadas} />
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
          <Input id="oc-acionada" type="time" value={hora ?? horaDoCampo(acionadaAoAbrir ?? abertaEm)} onChange={(e) => setHora(e.target.value)} />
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
