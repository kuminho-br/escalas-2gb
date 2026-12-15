# Medidor de tráfego do banco

Mostra, por dia e por rota, quanto cada tela pediu ao banco. Serve para medir a economia da 6.213 e achar a próxima rota a cortar. Entrega 6.214, migração `0110_trafego_por_rota`.

## O que mede

Para cada pedido à API, depois da resposta: uma chamada, as consultas feitas ao banco, as linhas e os bytes que o banco devolveu (**lido**) e os bytes do corpo da resposta (**enviado**). Os números somam por dia (de Recife), rota e método em `trafego_por_rota`.

- A rota é o padrão (`/api/militares/:id`), nunca o caminho com números. Nada guarda quem pediu, qual militar ou qual parâmetro.
- A gravação vem depois da resposta e nunca a atrasa nem a derruba: se falhar, a API só registra um aviso. A leitura do próprio medidor não conta.
- O tamanho "lido" soma os campos do resultado (texto em UTF-8, arquivo pelos bytes, número e data por um tamanho fixo): é uma boa aproximação do que o banco mandou, não o número exato da rede. O "enviado" é antes da compressão.
- Ficam de fora as consultas do login (Better Auth) e as da própria gravação do medidor.

## Onde ver

Configurações › **Tráfego do banco**, só para o administrador: Hoje, Ontem ou 7 dias, o total, o gráfico dos últimos 7 dias e as rotas da que mais leu para a que menos leu.

## A mesma conta direto no banco

Para rodar no editor de SQL do Supabase (as 20 rotas que mais leram nos últimos 7 dias, em MB):

```sql
select rota, metodo,
       sum(chamadas) as chamadas,
       sum(consultas) as consultas,
       round(sum(bytes_lidos) / 1048576.0, 1) as mb_lidos,
       round(sum(bytes_enviados) / 1048576.0, 1) as mb_enviados
from trafego_por_rota
where dia >= current_date - 6
group by rota, metodo
order by sum(bytes_lidos) desc
limit 20;
```

O total por dia:

```sql
select dia, sum(chamadas) as chamadas, round(sum(bytes_lidos) / 1048576.0, 1) as mb_lidos
from trafego_por_rota group by dia order by dia desc;
```
