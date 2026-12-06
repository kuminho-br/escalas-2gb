import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { SecaoDoPedido } from 'contratos';
import { useEffect, useRef, type ReactNode } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaMinhaFicha } from '@/api/minha-ficha';
import { consultaMeuPedido, marcarPedidoVisto } from '@/api/pedidos-da-ficha';
import { TrocarSenha } from '@/componentes/acesso/TrocarSenha';
import { EditorDeContato, EditorDeDadosPessoais, EditorDeHabilitacoes, EditorDeIdentificacao, type Pendentes } from '@/componentes/minha-ficha/Editores';
import { PedidoDaMinhaFicha } from '@/componentes/minha-ficha/PedidoDaMinhaFicha';
import { Secao } from '@/componentes/militares/Secao';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { mascararCep, mascararCpf } from '@/lib/militares';

export const Route = createFileRoute('/_app/minha-ficha')({
  component: MinhaFichaTela,
});

const SEXO = { M: 'Masculino', F: 'Feminino' } as const;
const JORNADA = { pronto: 'Pronto', adm: 'Administrativo' } as const;
const dois = (n: number) => String(n).padStart(2, '0');

function Dado({ rotulo, valor }: { rotulo: string; valor: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-apagado">{rotulo}</dt>
      <dd>{valor || <span className="text-apagado">—</span>}</dd>
    </div>
  );
}
const Dados = ({ children }: { children: ReactNode }) => <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{children}</dl>;

/**
 * Os dados do próprio militar. As seções que a unidade libera (Identificação, Contato, Dados pessoais e Habilitações, por padrão; 6.116) são formulários, com o botão "Pedir atualização":
 * o pedido vai para quem cuida do Pecúlio, que aprova ou recusa campo a campo, e o resultado aparece no alto da ficha. As outras seções, e o que o Pecúlio não deixa pedir, ficam só para leitura.
 */
function MinhaFichaTela() {
  const queryClient = useQueryClient();
  const { data: f, error, isPending } = useQuery(consultaMinhaFicha);
  const pedido = useQuery(consultaMeuPedido).data;
  // abriu a ficha: o resultado analisado passa a visto (o aviso da tela inicial some)
  const jaMarcou = useRef(false);
  useEffect(() => {
    if (!pedido?.analisadoNaoVisto || jaMarcou.current) return;
    jaMarcou.current = true;
    void marcarPedidoVisto().then(() => queryClient.invalidateQueries({ queryKey: consultaMeuPedido.queryKey })).catch(() => undefined);
  }, [pedido?.analisadoNaoVisto, queryClient]);
  if (isPending) return <Espera />;
  if (error) return <p role="alert" className="text-alerta">{mensagemDe(error)}</p>;

  const liberada = (s: SecaoDoPedido) => Boolean(pedido?.secoesEditaveis.includes(s));
  // os valores que já esperam análise, por campo: a tela os mostra no lugar dos da ficha
  const pendentes: Pendentes = Object.fromEntries((pedido?.aguardando?.campos ?? []).filter((c) => c.situacao === 'pendente').map((c) => [c.campo, c.pedido]));
  const nascimento = f.nascimento && `${dois(f.nascimento.dia)}/${dois(f.nascimento.mes)}${f.nascimento.ano ? `/${f.nascimento.ano}` : ''}`;
  const doPecuilo = (
    <Dados>
      <Dado rotulo="Posto-graduação" valor={f.postoGrad} />
      <Dado rotulo="Matrícula" valor={f.matricula} />
      <Dado rotulo="Função" valor={f.funcao} />
      <Dado rotulo="Abono de permanência" valor={f.abonoPermanencia ? 'Sim' : 'Não'} />
    </Dados>
  );
  const voluntario = <Dados><Dado rotulo="Voluntário PJES" valor={f.voluntarioPjes ? 'Sim' : 'Não'} /></Dados>;

  return (
    <Moldura titulo="Minha ficha" leitura>
      <div className="divide-y divide-linha rounded-lg border border-linha bg-superficie">
        {pedido && <PedidoDaMinhaFicha pedido={pedido} />}
        {liberada('identificacao') ? (
          <EditorDeIdentificacao ficha={f} pendentes={pendentes} lerSo={doPecuilo} />
        ) : (
          <Secao titulo="Identificação">
            <Dados>
              <Dado rotulo="Posto-graduação" valor={f.postoGrad} />
              <Dado rotulo="Nome de guerra" valor={f.nomeGuerra} />
              <Dado rotulo="Nome completo" valor={f.nomeCompleto} />
              <Dado rotulo="Matrícula" valor={f.matricula} />
              <Dado rotulo="Função" valor={f.funcao} />
              <Dado rotulo="Abono de permanência" valor={f.abonoPermanencia ? 'Sim' : 'Não'} />
              <Dado rotulo="Sexo" valor={f.sexo && SEXO[f.sexo]} />
            </Dados>
          </Secao>
        )}
        {liberada('contato') ? (
          <EditorDeContato ficha={f} pendentes={pendentes} />
        ) : (
          <Secao titulo="Contato">
            <Dados>
              <Dado rotulo="Telefone" valor={f.telefone} />
              <Dado rotulo="E-mail institucional" valor={f.email} />
              <Dado rotulo="E-mail pessoal" valor={f.emailPessoal ?? null} />
            </Dados>
          </Secao>
        )}
        {liberada('dados_pessoais') ? (
          <EditorDeDadosPessoais ficha={f} pendentes={pendentes} />
        ) : (
          <>
            <Secao titulo="Dados pessoais">
              <Dados>
                <Dado rotulo="Aniversário" valor={nascimento} />
                <Dado rotulo="CPF" valor={f.cpf && mascararCpf(f.cpf)} />
                <Dado rotulo="RG funcional" valor={f.rgFuncional} />
              </Dados>
            </Secao>
            <Secao titulo="Endereço">
              <Dados>
                <Dado rotulo="CEP" valor={f.endereco.cep && mascararCep(f.endereco.cep)} />
                <Dado rotulo="Logradouro" valor={[f.endereco.logradouro, f.endereco.numero].filter(Boolean).join(', ')} />
                <Dado rotulo="Complemento" valor={f.endereco.complemento} />
                <Dado rotulo="Bairro" valor={f.endereco.bairro} />
                <Dado rotulo="Cidade" valor={[f.endereco.cidade, f.endereco.uf].filter(Boolean).join(' / ')} />
              </Dados>
            </Secao>
          </>
        )}
        <Secao titulo="Comportamento">
          <Dados>
            <Dado rotulo="Comportamento" valor={f.comportamento} />
            <Dado rotulo="Boletim" valor={f.comportamentoBoletim} />
          </Dados>
        </Secao>
        <Secao titulo="Situação de hoje">
          {f.situacao ? (
            <Dados>
              <Dado rotulo="Lotação" valor={f.situacao.lotacao} />
              <Dado rotulo="Equipe" valor={f.situacao.equipe} />
              <Dado rotulo="Jornada" valor={JORNADA[f.situacao.jornada]} />
              <Dado rotulo="Quadro" valor={f.situacao.quadro} />
              <Dado rotulo="Situação" valor={f.situacao.situacaoDoMilitar} />
            </Dados>
          ) : (
            <p className="text-sm text-apagado">Sem lotação neste momento.</p>
          )}
        </Secao>
        {liberada('habilitacoes') ? (
          <EditorDeHabilitacoes ficha={f} pendentes={pendentes} lerSo={voluntario} />
        ) : (
          <Secao titulo="Motorista e voluntariado">
            <Dados>
              <Dado rotulo="No quadro de motoristas" valor={f.motorista ? 'Sim' : 'Não'} />
              <Dado rotulo="CNH" valor={[...f.cnh, ...f.cnhPorHierarquia.map((c) => `${c} (pela hierarquia)`)].join(', ')} />
              <Dado rotulo="Voluntário PJES" valor={f.voluntarioPjes ? 'Sim' : 'Não'} />
            </Dados>
          </Secao>
        )}
        <Secao titulo="Senha">
          <TrocarSenha />
        </Secao>
      </div>
    </Moldura>
  );
}
