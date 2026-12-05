#!/usr/bin/env bash
# Respaldo nocturno de la base de Quadra (Supabase) a un bucket S3 compatible
# (Cloudflare R2 o Backblaze B2). Lo corre .github/workflows/respaldo-db.yml.
#
# Pasos: pg_dump -> verificación del archivo -> prueba de restauración en un
# Postgres descartable -> cifrado AES-256 -> subida -> poda por antigüedad.
#
# Variables:
#   SUPABASE_DB_URL     conexión "Session pooler" de Supabase (obligatoria)
#   BACKUP_PASSPHRASE   clave de cifrado (obligatoria; sin ella no se puede restaurar)
#   S3_ENDPOINT, S3_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY  (si SUBIR=1)
#   RESTORE_TEST_URL    Postgres vacío donde probar la restauración (opcional)
#   SUBIR=0             no sube ni poda (para probar localmente)
set -euo pipefail

: "${SUPABASE_DB_URL:?falta SUPABASE_DB_URL}"
: "${BACKUP_PASSPHRASE:?falta BACKUP_PASSPHRASE}"
SUBIR="${SUBIR:-1}"
FECHA="${FECHA:-$(TZ=America/Asuncion date +%Y-%m-%d)}"
DIR="${BACKUP_DIR:-$(mktemp -d)}"
DUMP="$DIR/quadra_${FECHA}.dump"
CIFRADO="$DUMP.gpg"

# Retención (días) por carpeta del bucket.
DIAS_DIARIO=30
DIAS_MENSUAL=365
DIAS_ANUAL=2557   # 7 años: los libros se conservan 6

log() { echo "[$(date -u +%H:%M:%S)] $*"; }

# ── 1. Volcado ──────────────────────────────────────────────────────────────
# public = datos del sistema; auth = cuentas de usuario (sin ellas nadie puede
# entrar tras restaurar). ruc_dnit es el padrón público de la DNIT: se guarda su
# estructura pero no sus filas (se recarga con scripts/actualizar-ruc-dnit.mjs).
FILAS_ORIGEN=$(psql "$SUPABASE_DB_URL" -Atc "select count(*) from public.workspace_items")
log "workspace_items en origen: $FILAS_ORIGEN filas"

log "pg_dump…"
pg_dump "$SUPABASE_DB_URL" \
  --format=custom --compress=9 \
  --no-owner --no-privileges \
  --schema=public --schema=auth \
  --exclude-table-data=public.ruc_dnit \
  --file="$DUMP"
log "volcado: $(du -h "$DUMP" | cut -f1)"

# ── 2. Verificación del archivo ─────────────────────────────────────────────
pg_restore --list "$DUMP" > "$DIR/indice.txt"
for tabla in workspace_items workspace_versiones estudio_miembros; do
  if ! grep -q "TABLE DATA public $tabla " "$DIR/indice.txt"; then
    echo "ERROR: el volcado no trae los datos de public.$tabla" >&2
    exit 1
  fi
done
log "índice del volcado OK ($(wc -l < "$DIR/indice.txt") entradas)"

# ── 3. Prueba de restauración ───────────────────────────────────────────────
# Un respaldo que no se puede restaurar no es un respaldo. Se restaura en un
# Postgres limpio (sin las extensiones de Supabase, por eso se toleran errores
# de objetos accesorios) y se exige que vuelvan las filas de workspace_items.
if [[ -n "${RESTORE_TEST_URL:-}" ]]; then
  log "prueba de restauración…"
  psql "$RESTORE_TEST_URL" -q -v ON_ERROR_STOP=1 <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;
create schema if not exists extensions;
create extension if not exists "uuid-ossp" schema extensions;
create extension if not exists pgcrypto schema extensions;
SQL
  pg_restore --dbname="$RESTORE_TEST_URL" --no-owner --no-privileges "$DUMP" \
    2> "$DIR/restauracion.log" || true
  ERRORES=$(grep -c '^pg_restore: error' "$DIR/restauracion.log" || true)
  FILAS_RESTAURADAS=$(psql "$RESTORE_TEST_URL" -Atc "select count(*) from public.workspace_items" 2>/dev/null || echo 0)
  log "restauradas $FILAS_RESTAURADAS de $FILAS_ORIGEN filas de workspace_items ($ERRORES avisos de objetos accesorios)"
  if [[ "$FILAS_ORIGEN" -gt 0 && "$FILAS_RESTAURADAS" -eq 0 ]]; then
    echo "ERROR: la restauración de prueba no recuperó datos" >&2
    sed -n '1,40p' "$DIR/restauracion.log" >&2
    exit 1
  fi
fi

# ── 4. Cifrado ──────────────────────────────────────────────────────────────
log "cifrando…"
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 0 \
  --symmetric --cipher-algo AES256 --compress-algo none \
  --output "$CIFRADO" "$DUMP" <<< "$BACKUP_PASSPHRASE"
rm -f "$DUMP"
log "cifrado: $(du -h "$CIFRADO" | cut -f1)"

if [[ "$SUBIR" != "1" ]]; then
  log "SUBIR=$SUBIR: queda en $CIFRADO, no se sube"
  exit 0
fi

# ── 5. Subida ───────────────────────────────────────────────────────────────
: "${S3_ENDPOINT:?falta S3_ENDPOINT}"
: "${S3_BUCKET:?falta S3_BUCKET}"
export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-auto}"
s3() { aws --endpoint-url "$S3_ENDPOINT" "$@"; }

NOMBRE=$(basename "$CIFRADO")
s3 s3 cp "$CIFRADO" "s3://$S3_BUCKET/diario/$NOMBRE" --only-show-errors
log "subido diario/$NOMBRE"
if [[ "${FECHA:8:2}" == "01" ]]; then
  s3 s3 cp "s3://$S3_BUCKET/diario/$NOMBRE" "s3://$S3_BUCKET/mensual/$NOMBRE" --only-show-errors
  log "copia mensual/$NOMBRE"
fi
if [[ "${FECHA:5:5}" == "01-01" ]]; then
  s3 s3 cp "s3://$S3_BUCKET/diario/$NOMBRE" "s3://$S3_BUCKET/anual/$NOMBRE" --only-show-errors
  log "copia anual/$NOMBRE"
fi

# ── 6. Poda ─────────────────────────────────────────────────────────────────
# Borra lo que pasó su plazo. Nunca vacía una carpeta entera: si todo lo que hay
# está vencido (p. ej. el reloj o el listado vienen mal) no borra nada.
podar() {
  local carpeta=$1 dias=$2 limite total vencidos
  limite=$(date -u -d "-$dias days" +%Y-%m-%dT%H:%M:%S)
  total=$(s3 s3api list-objects-v2 --bucket "$S3_BUCKET" --prefix "$carpeta/" \
    --query 'length(Contents || `[]`)' --output text)
  mapfile -t vencidos < <(s3 s3api list-objects-v2 --bucket "$S3_BUCKET" --prefix "$carpeta/" \
    --query "Contents[?LastModified<'$limite'].Key" --output text | tr '\t' '\n' | grep -v '^None$' | grep -v '^$' || true)
  if (( ${#vencidos[@]} == 0 )); then return; fi
  if (( ${#vencidos[@]} >= total )); then
    echo "AVISO: en $carpeta/ todo figura vencido ($total archivos); no se borra nada" >&2
    return
  fi
  for clave in "${vencidos[@]}"; do
    s3 s3 rm "s3://$S3_BUCKET/$clave" --only-show-errors
    log "podado $clave"
  done
}
podar diario  "$DIAS_DIARIO"
podar mensual "$DIAS_MENSUAL"
podar anual   "$DIAS_ANUAL"

log "listo"
