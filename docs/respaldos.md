# Respaldos de la base de datos

Cada noche a las 03:00 (hora de Paraguay) GitHub Actions corre
[`.github/workflows/respaldo-db.yml`](../.github/workflows/respaldo-db.yml), que
ejecuta [`scripts/backup/backup-db.sh`](../scripts/backup/backup-db.sh):

1. `pg_dump` de los esquemas `public` (datos del sistema) y `auth` (cuentas de
   usuario). El padrón `ruc_dnit` (≈200 MB, público) se guarda sin filas: se
   recarga con `scripts/actualizar-ruc-dnit.mjs`.
2. Comprueba que el archivo trae `workspace_items`, `workspace_versiones` y
   `estudio_miembros`.
3. **Lo restaura en un Postgres vacío** y exige que vuelvan las filas de
   `workspace_items`. Si falla, el workflow queda en rojo y GitHub manda un
   correo al dueño del repositorio.
4. Lo cifra con AES-256 (`gpg`) usando `BACKUP_PASSPHRASE`.
5. Lo sube al bucket (Cloudflare R2 o Backblaze B2):

| Carpeta    | Cuándo                    | Se guarda |
|------------|---------------------------|-----------|
| `diario/`  | todas las noches          | 30 días   |
| `mensual/` | el día 1 de cada mes      | 12 meses  |
| `anual/`   | el 1 de enero             | 7 años    |

La poda nunca vacía una carpeta entera: si todo figura vencido no borra nada.

> **No entra en el respaldo:** archivos de Supabase Storage (fotos de perfil),
> configuración de Auth (SMTP, URLs, políticas) y Edge Functions (están en
> `supabase/functions`).

## Puesta en marcha (una sola vez)

### 1. Bucket
Cloudflare → R2 → *Create bucket* `quadra-respaldos` (ubicación automática).
Después: *Manage R2 API Tokens* → *Create API token* → permiso **Object Read &
Write**, sólo ese bucket. Anotá *Access Key ID*, *Secret Access Key* y el
endpoint `https://<account-id>.r2.cloudflarestorage.com`.

### 2. Conexión a Supabase
Supabase → proyecto *taxmatch* → **Connect** → **Session pooler** (no la
"Direct connection": GitHub no tiene IPv6). Copiá la URI y reemplazá
`[YOUR-PASSWORD]` por la contraseña de la base.

### 3. Clave de cifrado
Generá una frase larga y **guardala en tu gestor de contraseñas**.
Sin ella los respaldos no se pueden abrir: ni GitHub ni Cloudflare la tienen.

```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }) -as [byte[]])
```

### 4. Secrets en GitHub
Repositorio → *Settings* → *Secrets and variables* → *Actions* → *New repository secret*:

| Secret                 | Valor                                        |
|------------------------|----------------------------------------------|
| `SUPABASE_DB_URL`      | URI del Session pooler (paso 2)              |
| `BACKUP_PASSPHRASE`    | frase del paso 3                             |
| `S3_ENDPOINT`          | `https://<account-id>.r2.cloudflarestorage.com` |
| `S3_BUCKET`            | `quadra-respaldos`                           |
| `S3_ACCESS_KEY_ID`     | Access Key ID del token                      |
| `S3_SECRET_ACCESS_KEY` | Secret Access Key del token                  |

### 5. Primera corrida
*Actions* → *Respaldo nocturno de la base* → *Run workflow*. Debe terminar en
verde y aparecer `diario/quadra_AAAA-MM-DD.dump.gpg` en el bucket.

## Restaurar

1. Bajá el archivo del bucket (panel de R2 → *Download*).
2. Descifralo:
   ```bash
   gpg --decrypt --output quadra.dump quadra_2026-12-05.dump.gpg
   ```
3. **Para mirar o recuperar algo puntual** (lo normal): restauralo en un
   Postgres local o en una rama de Supabase y copiá desde ahí lo que haga falta.
   Para un registro borrado o pisado, primero probá la **Papelera** y el
   **historial de versiones** de la app: no hace falta tocar respaldos.
   ```bash
   pg_restore --no-owner --no-privileges --dbname "postgresql://…/postgres" quadra.dump
   ```
4. **Desastre total (proyecto perdido):** crear un proyecto Supabase nuevo,
   aplicar las migraciones de `supabase/migrations`, y cargar sólo los datos:
   ```bash
   pg_restore --data-only --no-owner --no-privileges \
     --schema=auth --schema=public --file datos.sql quadra.dump
   psql "<URI del proyecto nuevo>" -v ON_ERROR_STOP=1 \
     -c "set session_replication_role = replica" -f datos.sql
   ```
   (`replica` evita que las claves foráneas y los triggers frenen la carga.)
   Después: volver a configurar Auth (SMTP Resend, Site URL, Redirect URLs,
   política de contraseñas), desplegar las Edge Functions, cargar
   `ruc_dnit` con el script y apuntar `VITE_SUPABASE_URL`/claves en Vercel y
   Render al proyecto nuevo.

Conviene hacer el paso 3 una vez cada tres meses, para saber que funciona y
cuánto tarda.
