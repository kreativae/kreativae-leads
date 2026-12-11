#!/usr/bin/env bash
# Aplica no banco de preview do PR as migrações SQL que o PR acrescenta em
# relação ao branch padrão, na ordem do nome. Idempotente: anota cada
# arquivo aplicado em preview_ci.migrations (schema à parte, que o
# drizzle-kit push não gerencia), então um push novo no PR só roda o que
# for novo. Uma migração renumerada (0012_x virou 0013_x ao entrar outra
# antes dela no main) conta como a mesma: compara o nome sem o número.
#
# Uso: DATABASE_URL=... aplicar-migracoes.sh <ref-do-branch-padrão>
set -euo pipefail
# Sem os avisos "já existe, ignorando" no log.
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"
base="${1:?informe o ref base, ex.: origin/main}"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
create schema if not exists preview_ci;
create table if not exists preview_ci.migrations (file text primary key, applied_at timestamptz default now());
SQL

novas=$(git diff --name-only --diff-filter=A "$base...HEAD" -- 'drizzle/*.sql' | sort)
if [ -z "$novas" ]; then
  echo "Nenhuma migração nova neste PR."
  exit 0
fi

for f in $novas; do
  ja=$(printf "select file from preview_ci.migrations where file = :'f' or regexp_replace(file, '^drizzle/[0-9]+_', '') = regexp_replace(:'f', '^drizzle/[0-9]+_', '') order by (file = :'f') desc limit 1;\n" | psql "$DATABASE_URL" -tAq -v f="$f")
  if [ -n "$ja" ]; then
    if [ "$ja" != "$f" ]; then
      echo "Já aplicada como $ja (renumerada): $f"
      printf "insert into preview_ci.migrations (file) values (:'f') on conflict do nothing;\n" | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -v f="$f"
    else
      echo "Já aplicada: $f"
    fi
    continue
  fi
  echo "Aplicando $f"
  # -1: a migração inteira numa transação (falhou, não fica pela metade).
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -1 -f "$f"
  printf "insert into preview_ci.migrations (file) values (:'f');\n" | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -v f="$f"
done
