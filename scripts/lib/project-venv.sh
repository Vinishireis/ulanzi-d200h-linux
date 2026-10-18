# Funções compartilhadas pelos scripts que usam o .venv do checkout.
# Uso: source "$project_dir/scripts/lib/project-venv.sh"

# Verdadeiro se o .venv existe e o Python dele importa o DeckForge.
project_venv_ok() {
  local venv="$1/.venv"
  [[ -x "$venv/bin/python" && -x "$venv/bin/deckforge" ]] &&
    "$venv/bin/python" -c 'import deckforge.cli' >/dev/null 2>&1
}

# O .venv aponta para /usr/bin/python3; quando o sistema troca a versão do
# Python (por exemplo 3.13 -> 3.14), os pacotes ficam em lib/python3.13 e o
# novo interpretador não os encontra. Recria o ambiente nesse caso.
ensure_project_venv() {
  local project_dir="$1" venv="$1/.venv"
  project_venv_ok "$project_dir" && return 0
  if [[ -f "$venv/pyvenv.cfg" ]]; then
    local old
    old="$(sed -n 's/^version *= *//p' "$venv/pyvenv.cfg")"
    echo "O .venv (Python ${old:-?}) não funciona com o $(python3 -V 2>&1); recriando..." >&2
  else
    echo "Criando o .venv do projeto..." >&2
  fi
  python3 -m venv --clear "$venv"
  "$venv/bin/python" -m pip install --quiet --upgrade pip
  "$venv/bin/python" -m pip install --quiet -e "$project_dir"
  project_venv_ok "$project_dir"
}
