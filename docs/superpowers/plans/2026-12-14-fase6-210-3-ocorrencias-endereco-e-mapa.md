# 6.210.3 Registro de ocorrências: o endereço e o mapa Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, and frontend-design:frontend-design for every screen task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A sugestão de endereço enquanto se digita, as coordenadas coladas, marcar no mapa, o Mapa de Ocorrências e o "Traçar rota", com o Google Maps e o limite diário de uso (decisões 18 e 19).

**Architecture:** O site carrega o Google Maps só quando alguém abre o mapa ou pede o local (a cota gratuita). A chave fica numa variável de ambiente pública do site, restrita ao domínio do sistema no Google Cloud; o limite diário é configurado no Google Cloud em cada serviço. Sem chave configurada, ou com o limite atingido, a tela mostra o estado "sem mapa" do mockup e segue com o endereço escrito e o "Traçar rota" (que abre o aplicativo de mapas do aparelho, sem gastar a cota). Sem migração (latitude e longitude já estão na ocorrência, 6.210.1).

**Tech Stack:** React, a API JavaScript do Google Maps (Places e Maps), Vitest.

**Spec:** `docs/ideias/ocorrencias.md` (decisões 18 e 19, "Para o plano": o Google Maps); o mockup da prancha 1 (os três estados do mapa: antes de abrir, aberto, limite atingido).

## Global Constraints

- **A conta do Google Cloud é da unidade e quem a cria é o usuário** (exige forma de pagamento cadastrada, mesmo na cota gratuita). Esta entrega funciona sem a chave: o estado "sem mapa" é o normal até ela existir. Nunca pôr chave no repositório; o nome da variável vai no `LEIAME` do site e em `docs/` com o passo a passo da configuração (a restrição por domínio e o limite diário por serviço, conferindo os números na página de preços na hora).
- Base: a 6.210.2 mesclada. Sem migração.
- Memória apertada: os testes afetados; a suíte completa fica com a CI.

## Review Focus

1. Sem a chave: nenhuma chamada ao Google; a ocorrência se registra com o endereço escrito; o "Traçar rota" abre o aplicativo de mapas com o endereço.
2. Com a chave: o mapa só carrega quando o despachante abre a tela do mapa ou pede o local, nunca ao abrir a tela do serviço.
3. As coordenadas coladas ("-8.05, -34.9" e "-8°03'…") são reconhecidas e marcam o local.
4. O limite atingido (o erro de cota do Google): o estado "limite do dia atingido" do mockup, e o resto segue.

---

### Task 1: O endereço e as coordenadas
**Files:** Create: `apps/web/src/lib/coordenadas.ts` (`lerCoordenadas(texto): { lat; lng } | null`), `apps/web/src/lib/google-maps.ts` (carrega o script uma vez, só quando pedido); Modify: o formulário da nova ocorrência e o da correção (a sugestão de endereço, o campo das coordenadas, "Marcar no mapa"); Test: `coordenadas.test.ts`, o teste do formulário
- [ ] Testes do Review Focus 1 e 3; ver falhar; implementar; ver passar; commit (`6.210.3: o endereço e as coordenadas`).

### Task 2: O Mapa de Ocorrências e o "Traçar rota"
**Files:** Create: `componentes/ocorrencias/MapaDeOcorrencias.tsx`; Modify: o detalhe da ocorrência (o "Traçar rota"); Test: o teste do mapa (com o Google simulado)
- [ ] Testes do Review Focus 2 e 4; ver falhar; implementar; ver passar; commit (`6.210.3: o Mapa de Ocorrências e o Traçar rota`).

### Fim
- [ ] O passo a passo da configuração do Google Cloud em `docs/` (para o usuário).
- [ ] Typecheck, build:vercel e os testes afetados; a suíte completa fica com a CI.
- [ ] Revisão do Opus medium; push e o resumo à PLANEJAMENTO.

**Roteiro da VALIDAÇÃO (6.210.3):**
1. Sem a chave configurada: a ocorrência se registra com o endereço escrito; "Traçar rota" abre o aplicativo de mapas do celular.
2. Cole coordenadas no campo: o local fica marcado.
3. Com a chave (depois de o usuário criar a conta): a sugestão de endereço, o mapa aberto e o limite do dia.
