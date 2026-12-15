# Ligar o mapa do Google: passo a passo

O mapa das Ocorrências (entrega 6.210.3) usa o Google Maps. Ele **só funciona com uma chave** criada numa conta do Google Cloud da unidade. Sem a chave, o sistema segue normal e mostra "O mapa ainda não está ligado": o serviço continua pelo endereço escrito e pelo "Traçar rota". Este guia leva do zero até o mapa no ar. Leva uns 20 minutos.

**A chave nunca entra no repositório, nem em mensagem, nem em print.** Ela mora só no Google Cloud e nas variáveis do site na Vercel.

## 1. Conta e projeto

1. Entre em [console.cloud.google.com](https://console.cloud.google.com) com a conta do Google da unidade.
2. No seletor de projetos (no alto), **Novo projeto**. Nome sugerido: `escalas-mapa`.
3. Ative o **faturamento** do projeto (pede um cartão). O Google dá um uso gratuito por mês em cada serviço; os passos 4 e 5 fazem o gasto parar antes de sair dele. Confira os valores e a cota gratuita na página de preços do Google Maps Platform no dia em que criar, porque eles mudam.

## 2. Ligar os dois serviços

Em **APIs e serviços › Biblioteca**, procure e ative:

- **Maps JavaScript API** (o mapa);
- **Places API (New)** (as sugestões de endereço ao digitar).

Não ative outros: o sistema não usa.

## 3. Criar a chave

1. **APIs e serviços › Credenciais › Criar credenciais › Chave de API**.
2. Abra a chave criada e, antes de qualquer outra coisa, **restrinja**:
   - **Restrições de aplicativo: Sites (referenciadores HTTP).** Acrescente o endereço do sistema com `/*` no fim (por exemplo `https://endereco-do-sistema.vercel.app/*`). **Nunca** use um curinga como `*.vercel.app/*`: ele libera a chave para qualquer site da Vercel. Para testar prévias ou a sua máquina (`http://localhost:5173/*`), crie uma **segunda chave**, só de testes, com as mesmas restrições de API e os endereços de teste, e use essa nas prévias e no `.env.local`.
   - **Restrições de API: Restringir chave**, marcando só as duas do passo 2.
3. Salve. A chave fica visível no navegador de quem abre o mapa, é assim que o Google funciona; é a restrição por endereço que a protege.

## 4. Limite diário de uso

Em **APIs e serviços › Maps JavaScript API › Cotas e limites do sistema** (e o mesmo na Places API (New)), reduza as **solicitações por dia** (no Maps JavaScript API, os carregamentos de mapa; na Places API (New), as sugestões de endereço; confira os nomes no console, que o Google muda) para um número que caiba no uso gratuito do mês dividido por 30. Quando o limite do dia chega, o Google recusa a chave, o sistema mostra "O mapa volta amanhã" e o serviço segue pelo endereço escrito. Amanhã volta sozinho. O mesmo aviso aparece quando o Google recusa a chave por outro motivo (veja o passo 8).

## 5. Alerta de gasto

Em **Faturamento › Orçamentos e alertas**, crie um orçamento mensal baixo e avisos a 50%, 90% e 100%, para o e-mail de quem cuida. Isso avisa, não corta: quem corta é o limite do passo 4.

## 6. Estilo do mapa (opcional)

Em **Google Maps Platform › Gerenciamento de mapas**, crie um **ID de mapa** (tipo JavaScript). Sem ele, o sistema usa o código de demonstração do Google, que funciona para marcar as ocorrências.

## 7. Colocar na Vercel

No projeto do sistema, **Settings › Environment Variables**, crie (marcando Production e, se quiser, Preview):

| Nome | Valor |
|---|---|
| `VITE_GOOGLE_MAPS_KEY` | a chave do passo 3 |
| `VITE_GOOGLE_MAPS_MAP_ID` | o ID do passo 6 (pode deixar de fora) |

Depois, **refaça o deploy** (Deployments › Redeploy): as variáveis que começam com `VITE_` entram no site na hora de construí-lo, então só valem no deploy seguinte.

## 8. Conferir

Abra Ocorrências › **Mapa**. Se o mapa aparece com os pontos, está ligado. Se aparecer "O mapa ainda não está ligado", a variável não chegou ao deploy (confira o nome e refaça o deploy). Se aparecer "Não deu para carregar o mapa", é a conexão ou o script que não chegou: tente de novo. Se já na primeira vez aparecer **"O mapa volta amanhã"**, o Google recusou a chave: confira se o endereço do sistema está nos referenciadores do passo 3, se as duas APIs do passo 2 estão ativas e se o faturamento está ligado. Depois de corrigir, toque em **Tentar de novo** (ele esquece a recusa guardada no aparelho).

## Desligar ou trocar a chave

- **Desligar:** apague `VITE_GOOGLE_MAPS_KEY` na Vercel e refaça o deploy.
- **Chave vazou ou apareceu onde não devia:** no Google Cloud, apague a chave (Credenciais) e crie outra com as mesmas restrições; troque o valor na Vercel e refaça o deploy.
- **Para testar na sua máquina:** ponha as variáveis, com a chave de testes do passo 3, num arquivo `.env.local` em `apps/web` (ele não vai para o repositório) e reinicie o site local.
