#!/usr/bin/env bash
# Smart Myslowice v2 — CD: wdrazanie wydan na VPS jako deploy-smart.
#
# Uruchamiany przez GitHub Actions (workflow .github/workflows/deploy.yml)
# jako uzytkownik deploy-smart. NIGDY jako root. Jedyne uzycie sudo to:
#   /usr/bin/sudo -n /usr/bin/systemctl restart smart-myslowice.service
# zgodnie z ograniczonym wpisem sudoers z etapu 3B.
#
# Uzycie:
#   deploy-release.sh preflight
#   deploy-release.sh deploy <release_id> <backend_sha256> <frontend_sha256>
#   deploy-release.sh rollback <release_id>
#   deploy-release.sh status
#
# Kody wyjscia:
#   0  sukces
#   1  blad przed przelaczeniem wydania (produkcja bez zmian)
#   2  przelaczenie/weryfikacja nieudane, automatyczny rollback zakonczony sukcesem
#   3  KRYTYCZNY: przelaczenie/rollback nieudany lub nieznany stan produkcji (wymagana interwencja)
#
# Zasady:
# - katalogi wydan (releases, incoming, manifests) sa wylacznie w strukturze
#   utworzonej w etapie 3B; skrypt nie dotyka /opt, /var/www, Nginx, systemd,
#   /etc/smart-myslowice/backend.env ani innych uslug;
# - istniejace wydania sa niezmienialne; nowe wydanie powstaje w katalogu
#   roboczym w incoming/ i jest przenoszone atomowo do releases/<id>;
# - manifesty SHA-256 maja format i uprawnienia zgodne z etapem 3B
#   (<64 hex><2 spacje><sciezka wzgledna>, plik deploy-smart:deploy-smart 640);
# - nowe wydanie frontendu przejmuje pliki assets/ ze starszych wydan
#   (nazwy zahashowane przez Vite), zeby klienci ze starszym index.html / PWA
#   nie dostali 404; kolizja nazwy o roznej tresci przerywa wdrozenie;
# - retencja: 5 najnowszych wydan, nigdy aktywnego ani poprzedniego.
set -Eeuo pipefail
umask 022

# --- Konfiguracja (zgodna z etapem 3B) ---
DEPLOY_USER="deploy-smart"
DEPLOY_HOME="/home/deploy-smart"
SERVICE="smart-myslowice.service"
SYSTEMCTL="/usr/bin/systemctl"
SUDO_BIN="/usr/bin/sudo"

BACKEND_ROOT="/opt/smart-myslowice"
BACKEND_RELEASES="$BACKEND_ROOT/releases"
BACKEND_INCOMING="$BACKEND_ROOT/incoming"
BACKEND_MANIFESTS="$BACKEND_ROOT/manifests"
BACKEND_CURRENT="$BACKEND_RELEASES/current"

FRONTEND_ROOT="/var/www/smart-myslowice-releases"
FRONTEND_RELEASES="$FRONTEND_ROOT/releases"
FRONTEND_INCOMING="$FRONTEND_ROOT/incoming"
FRONTEND_MANIFESTS="$FRONTEND_ROOT/manifests"
FRONTEND_CURRENT="$FRONTEND_RELEASES/current"

BACKEND_HEALTH_URL="http://127.0.0.1:5274/health"
NGINX_HOST="smart-myslowice.pl"
NGINX_BASE_URL="https://$NGINX_HOST"
NGINX_PROBE_RESOLVE="$NGINX_HOST:443:127.0.0.1"

LOCK_FILE="$DEPLOY_HOME/.smart-myslowice-deploy.lock"
RELEASE_RE='^[0-9]{8}-[0-9]{6}-[A-Za-z0-9][A-Za-z0-9._-]*$'
SHA_RE='^[0-9a-f]{64}$'
RETENTION_KEEP=5
MIN_FREE_KIB=262144
HEALTH_TRIES=30

TMP_DIR=""
STAGING_PATHS=()
TEMP_MANIFEST_PATHS=()
NEW_RELEASE_PATHS=()
NEW_MANIFEST_PATHS=()
KEEP_NEW_RELEASE=0

# --- Pomocnicze ---
log() { printf '[deploy] %s\n' "$*"; }
err() { printf 'BLAD: %s\n' "$*" >&2; }
die() { err "$*"; exit 1; }

cleanup() {
  local rc=$?
  trap - EXIT
  set +e
  local p
  if [[ -n "${TMP_DIR:-}" && -d "$TMP_DIR" ]]; then
    rm -rf -- "$TMP_DIR"
  fi
  if ((${#STAGING_PATHS[@]} > 0)); then
    for p in "${STAGING_PATHS[@]}"; do
      if [[ -n "$p" && -d "$p" && ! -L "$p" ]]; then rm -rf -- "$p"; fi
    done
  fi
  if ((${#TEMP_MANIFEST_PATHS[@]} > 0)); then
    for p in "${TEMP_MANIFEST_PATHS[@]}"; do
      if [[ -n "$p" && -f "$p" && ! -L "$p" ]]; then rm -f -- "$p"; fi
    done
  fi
  if [[ "${KEEP_NEW_RELEASE:-0}" == 1 ]]; then
    if ((${#NEW_RELEASE_PATHS[@]} > 0)); then
      for p in "${NEW_RELEASE_PATHS[@]}"; do
        if [[ -n "$p" && -d "$p" && ! -L "$p" ]]; then rm -rf -- "$p"; fi
      done
    fi
    if ((${#NEW_MANIFEST_PATHS[@]} > 0)); then
      for p in "${NEW_MANIFEST_PATHS[@]}"; do
        if [[ -n "$p" && -f "$p" && ! -L "$p" ]]; then rm -f -- "$p"; fi
      done
    fi
  fi
  exit "$rc"
}
trap cleanup EXIT
trap 'err "nieoczekiwany blad w linii $LINENO (kod $?)"' ERR

init_tmp() {
  TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/smart-myslowice-deploy.XXXXXX")"
  chmod 700 "$TMP_DIR"
}

require_deploy_user() {
  [[ $EUID -ne 0 ]] || die "skrypt nie moze byc uruchamiany jako root (wymagany uzytkownik $DEPLOY_USER)."
  [[ "$(id -un)" == "$DEPLOY_USER" ]] || die "skrypt musi byc uruchomiony jako $DEPLOY_USER (jest: $(id -un))."
}

require_tools() {
  local c
  for c in flock curl sha256sum tar gzip stat readlink find chmod mv cp rm mktemp \
           dirname basename awk sed grep diff cmp install xargs sort df sleep; do
    command -v "$c" >/dev/null 2>&1 || die "brak narzedzia: $c"
  done
  [[ -x "$SYSTEMCTL" ]] || die "brak $SYSTEMCTL"
  [[ -x "$SUDO_BIN" ]] || die "brak $SUDO_BIN"
}

is_valid_release_id() {
  local id="${1:-}"
  [[ -n "$id" ]] || return 1
  [[ "$id" != *".."* && "$id" != *"/"* && "$id" != *"\\"* ]] || return 1
  [[ "$id" =~ $RELEASE_RE ]]
}

validate_release_id() {
  is_valid_release_id "${1:-}" || die "niedozwolony identyfikator wydania: ${1:-}"
}

validate_sha256() {
  local value="${1:-}" label="$2"
  [[ "$value" =~ $SHA_RE ]] || die "nieprawidlowy SHA-256 ($label)."
}

acquire_lock() {
  [[ -d "$DEPLOY_HOME" && ! -L "$DEPLOY_HOME" && -w "$DEPLOY_HOME" ]] \
    || die "katalog domowy $DEPLOY_HOME niedostepny lub niedozwolony."
  umask 077
  exec 9>"$LOCK_FILE" || die "nie udalo sie otworzyc pliku blokady: $LOCK_FILE"
  chmod 600 -- "$LOCK_FILE" 2>/dev/null || true
  if ! flock -n 9; then
    die "inny proces wdrozeniowy jest w toku (blokada $LOCK_FILE)."
  fi
  umask 022
}

check_lock_available() {
  [[ -d "$DEPLOY_HOME" && ! -L "$DEPLOY_HOME" && -w "$DEPLOY_HOME" ]] \
    || { err "katalog domowy $DEPLOY_HOME niedostepny."; return 1; }
  local umask_saved
  umask_saved="$(umask)"
  umask 077
  exec 8>"$LOCK_FILE" || { umask "$umask_saved"; return 1; }
  chmod 600 -- "$LOCK_FILE" 2>/dev/null || true
  if ! flock -n 8; then
    exec 8>&-
    umask "$umask_saved"
    err "inny proces wdrozeniowy trzyma blokade $LOCK_FILE."
    return 1
  fi
  flock -u 8 || true
  exec 8>&-
  umask "$umask_saved"
  return 0
}

check_layout() {
  local d b f
  for d in "$BACKEND_RELEASES" "$BACKEND_INCOMING" "$BACKEND_MANIFESTS" \
           "$FRONTEND_RELEASES" "$FRONTEND_INCOMING" "$FRONTEND_MANIFESTS"; do
    [[ -d "$d" && ! -L "$d" ]] || { err "brak katalogu (lub jest dowiazaniem): $d"; return 1; }
    [[ -w "$d" ]] || { err "brak prawa zapisu: $d"; return 1; }
  done
  [[ -d "$BACKEND_ROOT" && ! -L "$BACKEND_ROOT" ]] || { err "brak katalogu $BACKEND_ROOT"; return 1; }
  [[ -d "$FRONTEND_ROOT" && ! -L "$FRONTEND_ROOT" ]] || { err "brak katalogu $FRONTEND_ROOT"; return 1; }
  [[ -L "$BACKEND_CURRENT" ]] || { err "brak dowiazania $BACKEND_CURRENT"; return 1; }
  [[ -L "$FRONTEND_CURRENT" ]] || { err "brak dowiazania $FRONTEND_CURRENT"; return 1; }
  b="$(readlink -- "$BACKEND_CURRENT" 2>/dev/null || true)"
  f="$(readlink -- "$FRONTEND_CURRENT" 2>/dev/null || true)"
  is_valid_release_id "$b" || { err "nieprawidlowy cel $BACKEND_CURRENT: $b"; return 1; }
  is_valid_release_id "$f" || { err "nieprawidlowy cel $FRONTEND_CURRENT: $f"; return 1; }
  [[ "$b" == "$f" ]] || { err "niespojne wydania current: backend=$b, frontend=$f"; return 1; }
  return 0
}

check_sudo_rule() {
  local rules
  rules="$("$SUDO_BIN" -n -l 2>&1 || true)"
  if [[ "$rules" != *"$SYSTEMCTL restart $SERVICE"* ]]; then
    err "brak ograniczonego wpisu sudo (oczekiwano: $SYSTEMCTL restart $SERVICE)."
    return 1
  fi
  return 0
}

check_disk_space() {
  local free
  free="$(df -Pk -- "$BACKEND_RELEASES" | awk 'NR==2 { print $4 }')"
  [[ "$free" =~ ^[0-9]+$ ]] || { err "nie udalo sie odczytac wolnego miejsca."; return 1; }
  if (( free < MIN_FREE_KIB )); then
    err "za malo wolnego miejsca: $free KiB (wymagane min. $MIN_FREE_KIB KiB)."
    return 1
  fi
  return 0
}

# --- Archiwa ---
verify_archive_file() {
  local archive="$1" expected="$2" label="$3"
  [[ "$expected" =~ $SHA_RE ]] || { err "nieprawidlowy SHA-256 ($label)."; return 1; }
  [[ -f "$archive" && ! -L "$archive" ]] || { err "brak archiwum $label: $archive"; return 1; }
  local actual
  actual="$(sha256sum -- "$archive" | awk '{ print $1 }')" || return 1
  if [[ "$actual" != "$expected" ]]; then
    err "SHA-256 ($label) niezgodny: oczekiwano $expected, jest $actual."
    return 1
  fi
  return 0
}

validate_archive() {
  local archive="$1" label="$2"
  local names="$TMP_DIR/archive.$label.names"
  local verbose="$TMP_DIR/archive.$label.verbose"
  local tar_err="$TMP_DIR/archive.$label.tarerr"

  if ! LC_ALL=C tar --gzip --list --file "$archive" > "$names" 2>"$tar_err"; then
    err "nie mozna odczytac archiwum $label:"
    cat "$tar_err" >&2 || true
    return 1
  fi
  if ! LC_ALL=C tar --gzip --list --verbose --numeric-owner --file "$archive" > "$verbose" 2>>"$tar_err"; then
    err "nie mozna wylistowac archiwum $label."
    return 1
  fi
  if ! awk 'BEGIN { ok=1; count=0 }
    { count++; c=substr($0,1,1); if (c != "-" && c != "d") { ok=0; exit } }
    END { if (!ok || count == 0) exit 1 }' "$verbose"; then
    err "archiwum $label zawiera niedozwolone typy wpisow (symlinki, hardlinki lub urzadzenia)."
    return 1
  fi
  local n_names n_verbose
  n_names="$(wc -l < "$names")"
  n_verbose="$(wc -l < "$verbose")"
  if [[ "$n_names" -ne "$n_verbose" ]]; then
    err "archiwum $label: niespojna lista wpisow."
    return 1
  fi
  if ! awk '
    BEGIN { ok=1; count=0 }
    {
      line=$0
      if (line == "") { ok=0; exit }
      if (line ~ /[[:cntrl:]]/ || line ~ /\\/) { ok=0; exit }
      name=line
      sub(/^\.\//, "", name)
      sub(/\/+$/, "", name)
      if (name == "" || name == ".") { count++; next }
      if (name ~ /^\//) { ok=0; exit }
      n=split(name, parts, "/")
      for (i=1; i<=n; i++) {
        if (parts[i] == "" || parts[i] == "." || parts[i] == "..") { ok=0; exit }
      }
      if (seen[name]++) { ok=0; exit }
      count++
    }
    END { if (!ok || count == 0) exit 1 }
  ' "$names"; then
    err "archiwum $label zawiera niedozwolone sciezki lub duplikaty."
    return 1
  fi
  return 0
}

extract_archive() {
  local archive="$1" dest="$2" label="$3"
  LC_ALL=C tar --gzip --extract --file "$archive" --directory "$dest" \
    --no-same-owner --no-same-permissions --no-overwrite-dir --numeric-owner \
    || { err "nie udalo sie rozpakowac archiwum $label."; return 1; }
  return 0
}

# --- Drzewo wydania i manifesty ---
normalize_release_tree() {
  local dir="$1" label="$2" bad
  [[ -d "$dir" && ! -L "$dir" ]] || { err "brak katalogu wydania $label: $dir"; return 1; }
  bad="$(find "$dir" -mindepth 1 ! -type d ! -type f -print -quit)"
  [[ -z "$bad" ]] || { err "wydanie $label zawiera niedozwolone wpisy: $bad"; return 1; }
  find "$dir" -type d -exec chmod 755 {} +
  find "$dir" -type f -exec chmod 644 {} +
  chmod 755 "$dir"
  return 0
}

check_no_secrets() {
  local dir="$1" label="$2" hit
  hit="$(find "$dir" -type f \
    \( -name 'backend.env' -o -name '.env' -o -name '*.env' -o -name 'secrets.json' \) \
    -print -quit)"
  if [[ -n "$hit" ]]; then
    err "wydanie $label zawiera plik potencjalnie z sekretami: $hit"
    return 1
  fi
  return 0
}

validate_manifest_format() {
  local manifest="$1" label="$2"
  awk '
    BEGIN { ok=1; count=0 }
    {
      line=$0
      if (length(line) < 67) { ok=0; exit }
      hash=substr(line,1,64)
      if (hash !~ /^[0-9a-f]+$/) { ok=0; exit }
      if (substr(line,65,2) != "  ") { ok=0; exit }
      path=substr(line,67)
      if (path == "" || path ~ /^\// || path ~ /\\/ || path ~ /[[:cntrl:]]/) { ok=0; exit }
      n=split(path, parts, "/")
      for (i=1; i<=n; i++) {
        if (parts[i] == "" || parts[i] == "." || parts[i] == "..") { ok=0; exit }
      }
      if (seen[path]++) { ok=0; exit }
      count++
    }
    END { if (!ok || count == 0) exit 1 }
  ' "$manifest" || { err "manifest $label ma niepoprawny format lub niedozwolone sciezki."; return 1; }
  return 0
}

check_manifest_file() {
  local dir="$1" manifest="$2" label="$3" meta
  [[ -f "$manifest" && ! -L "$manifest" ]] || { err "manifest $label nie jest zwyklym plikiem: $manifest"; return 1; }
  meta="$(stat -c '%U:%G %a' -- "$manifest")" || return 1
  if [[ "$meta" != "$DEPLOY_USER:$DEPLOY_USER 640" ]]; then
    err "manifest $label ma nieoczekiwanego wlasciciela/uprawnienia: '$meta' (oczekiwano '$DEPLOY_USER:$DEPLOY_USER 640')."
    return 1
  fi
  validate_manifest_format "$manifest" "$label" || return 1

  local listing="$TMP_DIR/tree.$label.list" man_list="$TMP_DIR/manifest.$label.list"
  (cd "$dir" && find . -type f -print | LC_ALL=C sort | sed 's#^\./##') > "$listing" \
    || { err "nie udalo sie wylistowac wydania $label."; return 1; }
  awk '{ print substr($0, 67) }' "$manifest" | LC_ALL=C sort > "$man_list" \
    || { err "nie udalo sie odczytac manifestu $label."; return 1; }
  if ! cmp -s "$listing" "$man_list"; then
    err "manifest $label nie odpowiada dokladnie plikom wydania (niezatwierdzone lub brakujace pliki)."
    diff -u "$listing" "$man_list" >&2 || true
    return 1
  fi
  (cd "$dir" && sha256sum -c --quiet -- "$manifest") \
    || { err "manifest SHA-256 nie zgadza sie: $label"; return 1; }
  return 0
}

generate_manifest() {
  local dir="$1" manifest="$2" label="$3" manifests_dir tmp
  manifests_dir="$(dirname -- "$manifest")"
  [[ -d "$manifests_dir" && ! -L "$manifests_dir" && -w "$manifests_dir" ]] \
    || { err "katalog manifestow niedostepny: $manifests_dir"; return 1; }
  [[ ! -e "$manifest" && ! -L "$manifest" ]] || { err "manifest juz istnieje: $manifest"; return 1; }

  tmp="$(mktemp "$manifests_dir/.tmp-$label.XXXXXX")" || { err "nie udalo sie utworzyc pliku tymczasowego manifestu."; return 1; }
  TEMP_MANIFEST_PATHS+=("$tmp")
  chmod 600 "$tmp" || return 1

  (cd "$dir" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum | sed 's#  \./#  #') > "$tmp" \
    || { err "nie udalo sie wygenerowac manifestu $label."; return 1; }
  chmod 640 "$tmp" || return 1
  validate_manifest_format "$tmp" "$label" || return 1
  check_manifest_file "$dir" "$tmp" "$label" || return 1

  ln -- "$tmp" "$manifest" || { err "nie udalo sie opublikowac manifestu $label."; return 1; }
  rm -f -- "$tmp"
  check_manifest_file "$dir" "$manifest" "$label" || return 1
  log "Zapisano manifest SHA-256: $manifest"
  return 0
}

verify_frontend_assets() {
  local id="$1" dir refs_file ref rel count=0
  is_valid_release_id "$id" || { err "niedozwolony identyfikator wydania: $id"; return 1; }
  dir="$FRONTEND_RELEASES/$id"
  [[ -d "$dir" && ! -L "$dir" ]] || { err "brak katalogu wydania frontendu: $dir"; return 1; }
  [[ -f "$dir/index.html" && ! -L "$dir/index.html" ]] || { err "brak index.html w wydaniu $id."; return 1; }

  refs_file="$TMP_DIR/assets.$id.refs"
  { grep -oE '(src|href)="/assets/[^"]+"' -- "$dir/index.html" || true; } \
    | sed -E 's/^(src|href)="//; s/"$//' > "$refs_file" \
    || { err "nie udalo sie odczytac odwolan do zasobow Vite w wydaniu $id."; return 1; }
  while IFS= read -r ref; do
    [[ -n "$ref" ]] || continue
    rel="${ref#/}"
    if [[ "$rel" == *".."* || "$rel" == *\\* ]]; then
      err "niedozwolone odwolanie do zasobu Vite w index.html wydania $id: $ref"
      return 1
    fi
    if [[ ! -f "$dir/$rel" || -L "$dir/$rel" ]]; then
      err "brak zasobu Vite wskazanego przez index.html w wydaniu $id: $ref"
      return 1
    fi
    count=$((count + 1))
  done < "$refs_file"
  if ((count == 0)); then
    err "index.html wydania $id nie zawiera zadnych odwolan do /assets/."
    return 1
  fi
  log "Zasoby Vite w wydaniu $id dostepne ($count odwolan z index.html)."
  return 0
}

validate_release_dir() {
  local id="$1" be fe bm fm bad
  is_valid_release_id "$id" || { err "nieprawidlowy identyfikator wydania: $id"; return 1; }
  be="$BACKEND_RELEASES/$id"
  fe="$FRONTEND_RELEASES/$id"
  bm="$BACKEND_MANIFESTS/$id.sha256"
  fm="$FRONTEND_MANIFESTS/$id.sha256"
  [[ -d "$BACKEND_MANIFESTS" && ! -L "$BACKEND_MANIFESTS" ]] || { err "brak katalogu manifestow backendu."; return 1; }
  [[ -d "$FRONTEND_MANIFESTS" && ! -L "$FRONTEND_MANIFESTS" ]] || { err "brak katalogu manifestow frontendu."; return 1; }
  [[ -d "$be" && ! -L "$be" ]] || { err "brak katalogu wydania backendu: $be"; return 1; }
  [[ -d "$fe" && ! -L "$fe" ]] || { err "brak katalogu wydania frontendu: $fe"; return 1; }

  bad="$(find "$be" -mindepth 1 ! -type d ! -type f -print -quit)"
  [[ -z "$bad" ]] || { err "wydanie backendu $id zawiera niedozwolone wpisy: $bad"; return 1; }
  bad="$(find "$fe" -mindepth 1 ! -type d ! -type f -print -quit)"
  [[ -z "$bad" ]] || { err "wydanie frontendu $id zawiera niedozwolone wpisy: $bad"; return 1; }

  check_manifest_file "$be" "$bm" "release-$id-api" || return 1
  check_manifest_file "$fe" "$fm" "release-$id-frontend" || return 1

  bad="$(find "$be" "$fe" \( -type d ! -perm 755 -o -type f ! -perm 644 \) -print -quit)"
  [[ -z "$bad" ]] || { err "nieprawidlowe uprawnienia w wydaniu $id: $bad (oczekiwano 755/644)."; return 1; }
  check_no_secrets "$be" "release-$id-api" || return 1
  check_no_secrets "$fe" "release-$id-frontend" || return 1
  verify_frontend_assets "$id" || return 1
  return 0
}

# --- Frontend: zachowanie zasobow Vite ---
merge_frontend_assets() {
  local staging_fe="$1" d base src_root f rel src target src_hash target_hash
  local dirs=() copied=0

  install -d -m 755 "$staging_fe/assets" || { err "nie udalo sie przygotowac katalogu assets."; return 1; }

  shopt -s nullglob
  dirs=("$FRONTEND_RELEASES"/*)
  shopt -u nullglob
  ((${#dirs[@]} > 0)) || { log "Scalanie zasobow Vite: brak starszych wydan."; return 0; }

  for d in "${dirs[@]}"; do
    [[ -d "$d" && ! -L "$d" ]] || continue
    base="$(basename -- "$d")"
    is_valid_release_id "$base" || continue
    src_root="$d/assets"
    [[ -d "$src_root" && ! -L "$src_root" ]] || continue
    if [[ -n "$(find "$src_root" -mindepth 1 ! -type d ! -type f -print -quit)" ]]; then
      err "stare wydanie $base zawiera niebezpieczne wpisy w assets/."
      return 1
    fi
    while IFS= read -r -d '' f; do
      rel="${f#./}"
      [[ -n "$rel" ]] || continue
      src="$src_root/$rel"
      target="$staging_fe/assets/$rel"
      if [[ ! -f "$src" || -L "$src" ]]; then
        err "niebezpieczny plik w starym wydaniu $base: $src"
        return 1
      fi
      if [[ -e "$target" || -L "$target" ]]; then
        [[ -f "$target" && ! -L "$target" ]] || { err "niebezpieczny cel scalania: $target"; return 1; }
        src_hash="$(sha256sum -- "$src" | awk '{ print $1 }')" || return 1
        target_hash="$(sha256sum -- "$target" | awk '{ print $1 }')" || return 1
        if [[ "$src_hash" != "$target_hash" ]]; then
          err "kolizja nazwy zasobu Vite 'assets/$rel' (wydanie $base vs nowy build) — rozna tresc; przerwano."
          return 1
        fi
      else
        install -d -m 755 "$(dirname -- "$target")" || return 1
        install -m 644 -- "$src" "$target" || return 1
        copied=$((copied + 1))
      fi
    done < <(cd "$src_root" && find . -type f -print0 | LC_ALL=C sort -z)
  done
  log "Scalono zasoby Vite ze starszych wydan: dodano $copied plikow."
  return 0
}

# --- Przelaczanie i weryfikacja ---
atomic_switch_symlink() {
  local link="$1" target="$2" dir tmp
  is_valid_release_id "$target" || { err "niedozwolony cel dowiazania: $target"; return 1; }
  [[ -L "$link" ]] || { err "$link nie jest dowiazaniem symbolicznym."; return 1; }
  dir="$(dirname -- "$link")"
  [[ -d "$dir" && ! -L "$dir" && -w "$dir" ]] || { err "katalog dowiazania niedostepny: $dir"; return 1; }
  tmp="$(mktemp -u "${link}.tmp.XXXXXX")" || return 1
  ln -s -- "$target" "$tmp" || return 1
  if [[ "$(readlink -- "$tmp")" != "$target" ]]; then
    rm -f -- "$tmp"
    return 1
  fi
  if ! mv -Tf -- "$tmp" "$link"; then
    rm -f -- "$tmp"
    return 1
  fi
  [[ -L "$link" && "$(readlink -- "$link")" == "$target" ]] || return 1
  return 0
}

verify_current_is() {
  local expected="$1" b f
  b="$(readlink -- "$BACKEND_CURRENT" 2>/dev/null || true)"
  f="$(readlink -- "$FRONTEND_CURRENT" 2>/dev/null || true)"
  [[ "$b" == "$expected" && "$f" == "$expected" ]]
}

wait_health() {
  local i body
  for ((i = 1; i <= HEALTH_TRIES; i++)); do
    if body="$(curl -fsS --max-time 2 --noproxy '*' "$BACKEND_HEALTH_URL" 2>/dev/null)" \
      && [[ "$body" == "Healthy" ]]; then
      return 0
    fi
    sleep 1
  done
  err "health check Kestrela nie powiodl sie w ${HEALTH_TRIES} s ($BACKEND_HEALTH_URL)."
  return 1
}

http_get() {
  local url="$1" out="$2"
  shift 2
  curl --silent --show-error --max-time 10 --noproxy '*' "$@" \
    --output "$out" --write-out '%{http_code} %{content_type}' "$url"
}

verify_http_endpoints() {
  local out="$TMP_DIR/http.out" meta code ctype body ep
  out="$TMP_DIR/http-root.html"
  if ! meta="$(http_get "$NGINX_BASE_URL/" "$out" --resolve "$NGINX_PROBE_RESOLVE")"; then
    err "frontend przez Nginx niedostepny ($NGINX_BASE_URL/)."
    return 1
  fi
  code="${meta%% *}"
  ctype="${meta#* }"
  [[ "$code" == "200" ]] || { err "frontend przez Nginx: HTTP $code (oczekiwano 200)."; return 1; }
  [[ "$ctype" == text/html* ]] || { err "frontend przez Nginx: Content-Type '$ctype' (oczekiwano text/html)."; return 1; }
  [[ -s "$out" ]] || { err "frontend przez Nginx: pusta odpowiedz."; return 1; }
  grep -Fq 'id="root"' "$out" || { err "frontend przez Nginx nie zwrocil index.html SPA (brak id=\"root\")."; return 1; }

  out="$TMP_DIR/http-health.txt"
  if ! meta="$(http_get "$NGINX_BASE_URL/health" "$out" --resolve "$NGINX_PROBE_RESOLVE")"; then
    err "Nginx /health niedostepny."
    return 1
  fi
  code="${meta%% *}"
  [[ "$code" == "200" ]] || { err "Nginx /health: HTTP $code."; return 1; }
  body="$(cat -- "$out")"
  [[ "$body" == "Healthy" ]] || { err "Nginx /health nie zwrocil Healthy."; return 1; }

  for ep in /api/aed /api/toilets /api/eco; do
    out="$TMP_DIR/http-${ep//\//-}.json"
    if ! meta="$(http_get "$NGINX_BASE_URL$ep" "$out" --resolve "$NGINX_PROBE_RESOLVE")"; then
      err "API przez Nginx niedostepne: $ep."
      return 1
    fi
    code="${meta%% *}"
    ctype="${meta#* }"
    [[ "$code" == "200" ]] || { err "$ep przez Nginx: HTTP $code (oczekiwano 200)."; return 1; }
    [[ "$ctype" == application/json* ]] || { err "$ep przez Nginx: Content-Type '$ctype' (oczekiwano application/json)."; return 1; }
    body="$(tr -d '[:space:]' < "$out")"
    [[ "$body" == \[*\] && "$body" != "[]" ]] \
      || { err "$ep przez Nginx: oczekiwano niepustej tablicy JSON."; return 1; }
  done
  return 0
}

restart_service() {
  "$SUDO_BIN" -n "$SYSTEMCTL" restart "$SERVICE"
}

restart_and_verify() {
  restart_service || { err "restart $SERVICE nie powiodl sie."; return 1; }
  wait_health || return 1
  verify_http_endpoints || return 1
  return 0
}

rollback_switch_links() {
  local target="$1" attempt rc
  is_valid_release_id "$target" || { err "niedozwolony cel dowiazan: $target"; return 1; }
  for attempt in 1 2; do
    rc=0
    atomic_switch_symlink "$BACKEND_CURRENT" "$target" || rc=1
    atomic_switch_symlink "$FRONTEND_CURRENT" "$target" || rc=1
    if verify_current_is "$target"; then
      return 0
    fi
  done
  err "nie udalo sie przywrocic obu dowiazan current na wydanie $target."
  return 1
}

rollback_to_release() {
  local target="$1"
  is_valid_release_id "$target" || { err "nieprawidlowy cel rollbacku: $target"; return 1; }
  log "Rollback: przelaczam oba dowiazania na wydanie $target..."
  rollback_switch_links "$target" || return 1
  restart_service || { err "restart $SERVICE podczas rollbacku nie powiodl sie."; return 1; }
  wait_health || return 1
  verify_http_endpoints || return 1
  verify_current_is "$target" || { err "current nie wskazuje $target na obu drzewach po rollbacku."; return 1; }
  validate_release_dir "$target" || { err "integralnosc wydania $target po rollbacku naruszona."; return 1; }
  return 0
}

rollback_or_critical() {
  local prev="$1" reason="$2"
  err "$reason"
  log "Automatyczny rollback do poprzedniego wydania $prev."
  if rollback_to_release "$prev"; then
    log "ROLLBACK_OK: przywrocono poprzednie wydanie $prev."
    exit 2
  fi
  echo "CRITICAL: ROLLBACK FAILED — $reason; automatyczny powrot do wydania $prev nie powiodl sie. Stan produkcji nieznany; wymagana interwencja na VPS." >&2
  exit 3
}

# --- Retencja ---
prune_releases() {
  local active="$1" previous="$2"
  local candidates=() id d base index=0 removed=0 be fe cb cf

  shopt -s nullglob
  for d in "$BACKEND_RELEASES"/*; do
    [[ -d "$d" && ! -L "$d" ]] || continue
    base="$(basename -- "$d")"
    is_valid_release_id "$base" || continue
    if [[ -d "$FRONTEND_RELEASES/$base" && ! -L "$FRONTEND_RELEASES/$base" ]]; then
      candidates+=("$base")
    fi
  done
  shopt -u nullglob

  if ((${#candidates[@]} == 0)); then
    log "Retencja: brak wydan do analizy."
    return 0
  fi

  local sorted=()
  mapfile -t sorted < <(printf '%s\n' "${candidates[@]}" | LC_ALL=C sort -r)
  cb="$(readlink -- "$BACKEND_CURRENT" 2>/dev/null || true)"
  cf="$(readlink -- "$FRONTEND_CURRENT" 2>/dev/null || true)"

  for id in "${sorted[@]}"; do
    index=$((index + 1))
    if ((index <= RETENTION_KEEP)); then continue; fi
    if [[ "$id" == "$active" || "$id" == "$previous" || "$id" == "$cb" || "$id" == "$cf" ]]; then
      log "Retencja: zachowuje $id (aktywne/poprzednie)."
      continue
    fi
    is_valid_release_id "$id" || continue
    be="$BACKEND_RELEASES/$id"
    fe="$FRONTEND_RELEASES/$id"
    if [[ ! -d "$be" || -L "$be" || ! -d "$fe" || -L "$fe" ]]; then
      log "Retencja: pomijam nietypowy wpis $id."
      continue
    fi
    rm -rf -- "$be" "$fe" || { err "nie udalo sie usunac starego wydania $id."; return 1; }
    rm -f -- "$BACKEND_MANIFESTS/$id.sha256" "$FRONTEND_MANIFESTS/$id.sha256" || return 1
    log "Retencja: usunieto stare wydanie $id."
    removed=$((removed + 1))
  done
  log "Retencja: zachowano max $RETENTION_KEEP najnowszych wydan (aktywne $active, poprzednie $previous); usunieto $removed."
  return 0
}

# --- Tryby ---
run_preflight() {
  require_deploy_user
  require_tools
  check_layout || die "struktura katalogow niezgodna z etapem 3B."
  check_sudo_rule || die "ograniczony wpis sudo niedostepny."
  check_disk_space || die "za malo miejsca na wdrozenie."
  check_lock_available || die "blokada wdrozen niedostepna."

  local body
  if body="$(curl -fsS --max-time 5 --noproxy '*' "$BACKEND_HEALTH_URL" 2>/dev/null)" \
    && [[ "$body" == "Healthy" ]]; then
    log "Kestrel /health: Healthy"
  else
    die "Kestrel /health nie zwrocil Healthy ($BACKEND_HEALTH_URL)."
  fi
  if body="$(curl -fsS --max-time 10 --noproxy '*' --resolve "$NGINX_PROBE_RESOLVE" "$NGINX_BASE_URL/health" 2>/dev/null)" \
    && [[ "$body" == "Healthy" ]]; then
    log "Nginx /health: Healthy"
  else
    die "Nginx /health nie zwrocil Healthy ($NGINX_BASE_URL/health)."
  fi
  log "Preflight OK: konto=$(id -un), katalogi 3B, ograniczony sudo i blokada dostepne."
  log "Aktywne wydanie: $(readlink -- "$BACKEND_CURRENT" 2>/dev/null || echo '?')"
  return 0
}

run_deploy() {
  local id="${1:-}" be_sha="${2:-}" fe_sha="${3:-}"
  [[ -n "$id" && -n "$be_sha" && -n "$fe_sha" ]] \
    || die "uzycie: $0 deploy <release_id> <backend_sha256> <frontend_sha256>"
  validate_release_id "$id"
  validate_sha256 "$be_sha" backend
  validate_sha256 "$fe_sha" frontend

  require_deploy_user
  require_tools
  init_tmp
  acquire_lock
  check_layout || die "struktura katalogow niezgodna z etapem 3B."
  check_sudo_rule || die "ograniczony wpis sudo niedostepny."
  check_disk_space || die "za malo miejsca na wdrozenie."

  if [[ -e "$BACKEND_RELEASES/$id" || -L "$BACKEND_RELEASES/$id" \
     || -e "$FRONTEND_RELEASES/$id" || -L "$FRONTEND_RELEASES/$id" ]]; then
    die "wydanie $id juz istnieje — identyfikatory wydan musza byc unikalne."
  fi
  if [[ -e "$BACKEND_MANIFESTS/$id.sha256" || -e "$FRONTEND_MANIFESTS/$id.sha256" ]]; then
    die "manifest dla wydania $id juz istnieje."
  fi

  local be_archive="$BACKEND_INCOMING/backend-$id.tar.gz"
  local fe_archive="$FRONTEND_INCOMING/frontend-$id.tar.gz"
  verify_archive_file "$be_archive" "$be_sha" backend || die "archiwum backendu nie przeszlo weryfikacji SHA-256."
  verify_archive_file "$fe_archive" "$fe_sha" frontend || die "archiwum frontendu nie przeszlo weryfikacji SHA-256."
  validate_archive "$be_archive" backend || die "archiwum backendu jest niebezpieczne lub uszkodzone."
  validate_archive "$fe_archive" frontend || die "archiwum frontendu jest niebezpieczne lub uszkodzone."

  local staging_be staging_fe
  staging_be="$(mktemp -d "$BACKEND_INCOMING/.staging-$id.XXXXXX")"
  STAGING_PATHS+=("$staging_be")
  staging_fe="$(mktemp -d "$FRONTEND_INCOMING/.staging-$id.XXXXXX")"
  STAGING_PATHS+=("$staging_fe")

  install -d -m 755 "$staging_be/api"
  extract_archive "$be_archive" "$staging_be/api" backend || die "nie udalo sie rozpakowac backendu."
  extract_archive "$fe_archive" "$staging_fe" frontend || die "nie udalo sie rozpakowac frontendu."

  [[ -f "$staging_be/api/SmartMyslowice.Api.dll" && ! -L "$staging_be/api/SmartMyslowice.Api.dll" ]] \
    || die "archiwum backendu nie zawiera SmartMyslowice.Api.dll."
  [[ -f "$staging_be/api/SmartMyslowice.Api.runtimeconfig.json" \
     && ! -L "$staging_be/api/SmartMyslowice.Api.runtimeconfig.json" ]] \
    || die "archiwum backendu nie zawiera SmartMyslowice.Api.runtimeconfig.json."
  [[ -f "$staging_fe/index.html" && ! -L "$staging_fe/index.html" ]] \
    || die "archiwum frontendu nie zawiera index.html."

  log "Wydanie $id: scalanie zasobow Vite ze starszych wydan..."
  merge_frontend_assets "$staging_fe" || die "scalanie zasobow Vite nie powiodlo sie."
  normalize_release_tree "$staging_be" "release-$id-api" || die "drzewo backendu niepoprawne."
  normalize_release_tree "$staging_fe" "release-$id-frontend" || die "drzewo frontendu niepoprawne."
  check_no_secrets "$staging_be" "release-$id-api" || die "w wydaniu wykryto plik sekretow."
  check_no_secrets "$staging_fe" "release-$id-frontend" || die "w wydaniu wykryto plik sekretow."

  NEW_RELEASE_PATHS=("$BACKEND_RELEASES/$id" "$FRONTEND_RELEASES/$id")
  KEEP_NEW_RELEASE=1
  mv -- "$staging_be" "$BACKEND_RELEASES/$id"
  mv -- "$staging_fe" "$FRONTEND_RELEASES/$id"
  STAGING_PATHS=()

  NEW_MANIFEST_PATHS=("$BACKEND_MANIFESTS/$id.sha256" "$FRONTEND_MANIFESTS/$id.sha256")
  generate_manifest "$BACKEND_RELEASES/$id" "$BACKEND_MANIFESTS/$id.sha256" "release-$id-api" \
    || die "nie udalo sie wygenerowac manifestu backendu."
  generate_manifest "$FRONTEND_RELEASES/$id" "$FRONTEND_MANIFESTS/$id.sha256" "release-$id-frontend" \
    || die "nie udalo sie wygenerowac manifestu frontendu."
  validate_release_dir "$id" || die "nowe wydanie $id nie przeszlo weryfikacji."

  local prev_be prev_fe
  prev_be="$(readlink -- "$BACKEND_CURRENT" 2>/dev/null || true)"
  prev_fe="$(readlink -- "$FRONTEND_CURRENT" 2>/dev/null || true)"
  is_valid_release_id "$prev_be" && [[ "$prev_be" == "$prev_fe" ]] \
    || die "nieprawidlowe lub niespojne dowiazania current (back=$prev_be, front=$prev_fe)."
  validate_release_dir "$prev_be" || die "poprzednie wydanie $prev_be nie jest poprawne — brak mozliwosci rollbacku, przerwano."

  # Od tego miejsca nie usuwamy nowego wydania przy bledzie (zostaje do audytu).
  KEEP_NEW_RELEASE=0
  log "Przelaczam wydanie: $prev_be -> $id"
  if ! atomic_switch_symlink "$BACKEND_CURRENT" "$id"; then
    rollback_or_critical "$prev_be" "nie udalo sie przelaczyc dowiazania backendu na $id."
  fi
  if ! atomic_switch_symlink "$FRONTEND_CURRENT" "$id"; then
    rollback_or_critical "$prev_be" "nie udalo sie przelaczyc dowiazania frontendu na $id."
  fi

  if ! restart_and_verify; then
    rollback_or_critical "$prev_be" "weryfikacja po przelaczeniu na $id nieudana."
  fi

  if ! verify_current_is "$id"; then
    rollback_or_critical "$prev_be" "weryfikacja koncowa nieudana: current nie wskazuje $id na obu drzewach."
  fi

  prune_releases "$id" "$prev_be" || log "UWAGA: retencja wydan nie zakonczyla sie w pelni."

  rm -f -- "$be_archive" "$fe_archive" || log "UWAGA: nie udalo sie usunac archiwow z incoming."

  log "Wdrozenie zakonczone sukcesem. Aktywne wydanie: $id (poprzednie: $prev_be)."
  return 0
}

run_rollback() {
  local target="${1:-}" prev prev_fe
  [[ -n "$target" ]] || die "uzycie: $0 rollback <release_id>"
  is_valid_release_id "$target" || die "niedozwolony identyfikator wydania: $target"

  require_deploy_user
  require_tools
  init_tmp
  acquire_lock
  check_layout || die "struktura katalogow niezgodna z etapem 3B."
  check_sudo_rule || die "ograniczony wpis sudo niedostepny."

  validate_release_dir "$target" || die "wydanie $target nie jest kompletne lub niepoprawne — przerwano."
  prev="$(readlink -- "$BACKEND_CURRENT" 2>/dev/null || true)"
  prev_fe="$(readlink -- "$FRONTEND_CURRENT" 2>/dev/null || true)"
  validate_release_dir "$prev" || die "biezace wydanie $prev nie jest poprawne — przerwano."
  if [[ "$prev" == "$target" ]]; then
    log "Wydanie $target jest juz aktywne."
    return 0
  fi

  log "Reczny rollback: $prev -> $target"
  if ! atomic_switch_symlink "$BACKEND_CURRENT" "$target"; then
    rollback_or_critical "$prev" "nie udalo sie przelaczyc dowiazania backendu na $target."
  fi
  if ! atomic_switch_symlink "$FRONTEND_CURRENT" "$target"; then
    rollback_or_critical "$prev" "nie udalo sie przelaczyc dowiazania frontendu na $target."
  fi
  if ! restart_and_verify; then
    rollback_or_critical "$prev" "weryfikacja po przelaczeniu na $target nieudana."
  fi
  if ! verify_current_is "$target"; then
    rollback_or_critical "$prev" "weryfikacja koncowa nieudana: current nie wskazuje $target na obu drzewach."
  fi
  log "Reczny rollback zakonczony sukcesem. Aktywne wydanie: $target."
  return 0
}

run_status() {
  require_deploy_user
  local b f body
  b="$(readlink -- "$BACKEND_CURRENT" 2>/dev/null || true)"
  f="$(readlink -- "$FRONTEND_CURRENT" 2>/dev/null || true)"
  log "Aktywne wydanie backendu:  $b"
  log "Aktywne wydanie frontendu: $f"
  if body="$(curl -fsS --max-time 5 --noproxy '*' "$BACKEND_HEALTH_URL" 2>/dev/null)"; then
    log "Kestrel /health: HTTP 200, body=$body"
  else
    log "Kestrel /health: niedostepny"
  fi
  if body="$(curl -fsS --max-time 10 --noproxy '*' --resolve "$NGINX_PROBE_RESOLVE" "$NGINX_BASE_URL/health" 2>/dev/null)"; then
    log "Nginx /health: HTTP 200, body=$body"
  else
    log "Nginx /health: niedostepny"
  fi
  [[ -n "$b" && "$b" == "$f" ]]
}

usage() {
  cat <<EOF
Uzycie: $0 <tryb>

Tryby:
  preflight                                                 sprawdza konto, katalogi 3B, wpis sudo, blokade, miejsce i stan uslugi (bez zmian)
  deploy <id> <backend_sha256> <frontend_sha256>            wdraza nowe wydanie z archiwow w incoming/, weryfikuje i ewentualnie robi rollback
  rollback <id>                                             reczny rollback na istniejace wydanie (z przywroceniem poprzedniego przy bledzie)
  status                                                    pokazuje aktywne wydania i stan /health (tylko odczyt)

Kody wyjscia: 0 OK, 1 blad przed przelaczeniem, 2 wdrozenie nieudane + rollback OK, 3 KRYTYCZNY blad rollbacku lub nieznany stan produkcji.
EOF
}

main() {
  local mode="${1:-}"
  case "$mode" in
    preflight)
      shift
      [[ $# -eq 0 ]] || die "preflight nie przyjmuje argumentow."
      run_preflight
      ;;
    deploy)
      shift
      [[ $# -eq 3 ]] || die "uzycie: $0 deploy <release_id> <backend_sha256> <frontend_sha256>"
      run_deploy "$1" "$2" "$3"
      ;;
    rollback)
      shift
      [[ $# -eq 1 ]] || die "uzycie: $0 rollback <release_id>"
      run_rollback "$1"
      ;;
    status)
      shift
      [[ $# -eq 0 ]] || die "status nie przyjmuje argumentow."
      run_status
      ;;
    -h|--help|help)
      usage
      ;;
    *)
      usage >&2
      exit 1
      ;;
  esac
}

main "$@"
