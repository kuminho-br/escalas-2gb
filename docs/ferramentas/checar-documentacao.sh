#!/usr/bin/env bash
# Checagem da documentação (régua em docs/LEIAME.md). Só chama o script em Node, que mede o mesmo em uns 20 segundos.
# Uso, da raiz do repositório: bash docs/ferramentas/checar-documentacao.sh > docs/relatorio-documentacao.md
exec node "$(dirname "$0")/checar-documentacao.mjs"
