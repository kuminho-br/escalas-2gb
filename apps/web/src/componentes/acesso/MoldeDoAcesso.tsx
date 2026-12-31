import { useEffect, type ReactNode } from 'react';
import { MarcaNexus } from '@/componentes/marca/Nexus';
import { preparar } from '@/lib/transicao-login/armazem';

/** No clique de "Entrar", com a cena: a marca e o formulário crescem um pouco, desfocam e somem (0,28 s); no erro, voltam. */
const DESFAZ = 'transition-[opacity,transform,filter] duration-300 in-data-[cena=tocando]:pointer-events-none in-data-[cena=tocando]:scale-105 in-data-[cena=tocando]:opacity-0 in-data-[cena=tocando]:blur-[7px]';

/**
 * O cenário da tela de entrar, o mesmo no login (`routes/entrar.tsx`) e nas telas de primeiro acesso e esqueci minha senha (6.67; desde a 9.3 o desenho está no `estilo.css`, em `.cenario-login`): a foto
 * do combate, o brasão do CBMPE com o Nexus e a frase do sistema, e o formulário direto sobre a coluna vinho profundo. `marcaEhTitulo` (o login): o Nexus é o título da página e o formulário leva o
 * segundo nível; nas outras telas o título da página é o do formulário. `cena`: a animação das mangueiras está tocando (a marca e o formulário se desfazem). `aviso` entra no cabeçalho do formulário.
 */
export function MoldeDoAcesso({ titulo, descricao, aviso, marcaEhTitulo = false, cena = false, children }: { titulo: string; descricao: string; aviso?: ReactNode; marcaEhTitulo?: boolean; cena?: boolean; children: ReactNode }) {
  // a imagem da cena é carregada quando a tela abre: quem chega pelo link do login e entra logo depois já a tem
  useEffect(() => preparar(), []);
  const Nome = marcaEhTitulo ? 'h1' : 'p';
  const Titulo = marcaEhTitulo ? 'h2' : 'h1';
  return (
    <main data-cena={cena ? 'tocando' : undefined} className="cenario-login">
      <figure className="cenario-login__fundo">
        <img src="/combate.jpg" alt="" />
      </figure>

      <div className={`${DESFAZ} cenario-login__marca`}>
        <div className="cenario-login__conjunta">
          <img src="/brasao-cbmpe.png" alt="Brasão do CBMPE" />
          <i data-traco aria-hidden />
          <Nome>
            {/* no celular a frase quebra em duas linhas, para não ficar miúda */}
            <MarcaNexus fundo="vinho" mostrarNome tamanho={56} descricao="Sistema Integrado de Gestão do CBMPE" classeDaDescricao="max-w-[11em] text-balance lg:max-w-none lg:whitespace-nowrap" />
          </Nome>
        </div>
      </div>

      <div className={`${DESFAZ} cenario-login__formulario`}>
        <header className="grid gap-0.5 pb-3.5">
          <Titulo className="font-cond text-titulo leading-8 font-semibold">{titulo}</Titulo>
          <p className="text-corpo text-apagado">{descricao}</p>
          {aviso}
        </header>
        {children}
      </div>
    </main>
  );
}
