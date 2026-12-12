# HexaXotics Supabase and EC2 setup

## Backend architecture

The React/Vite frontend sends requests through Nginx. Each Express process uses the shared server-side Supabase client to query the `hexa` schema through the Data API. PostgreSQL stores catalog records, accounts, wishlists, orders, sessions, and uploaded avatars across application restarts.

| Service | Port | Data operations |
| --- | --- | --- |
| User | 4001 | Signup, login, logout, profile edits, avatar upload, account deletion, and wishlist reads and writes |
| Catalog | 4002 | Public inventory reads and administrator-only inventory create, update, and delete |
| Search | 4003 | Inventory search, price and model filters, sorting, and filter statistics |
| Payment | 4004 | Guest and account reservations, owner-only order lookup, totals from inventory, and optional order-confirmation email |

The original service URLs remain available. Login now returns a bearer session token. Existing users sign in again after the update. Account and wishlist operations verify ownership in the backend. For inventory administration, sign up and have a database administrator assign the intended account by its verified numeric ID.

```sql
UPDATE hexa.users SET is_admin = true WHERE id = 123;
```

Guest order lookups use the `orderReceipt` returned by checkout as the `X-Order-Receipt` header. Send a fresh UUID as `Idempotency-Key` for each new checkout and reuse it if the request is retried. The email endpoint accepts `orderId` and reads the recipient from the signed-in account. Checkout records a reservation and the preferred payment method. A live payment gateway is a separate integration.

## 1. Prepare Supabase

1. Back up the target project. In its **SQL Editor**, run the [migration](../supabase/migrations/20261212000000_integrate_hexa_services.sql) once. Use the table editor's schema selector to view `hexa`.
2. Open the project's **Data API** settings, enable the Data API, and add `hexa` to **Exposed schemas**. Keep the grants from the migration. The `anon` and `authenticated` roles have no access to these tables or functions, and RLS denies their access if table grants are later added. The backend secret uses `service_role`. Authorization checks for app accounts run in Express. The migration retains access to the four legacy tables for the established `hexa_runtime` role if present.
3. From **Connect**, copy the **Project URL**. In **Settings → API Keys**, copy the **Publishable key** and the **Secret key**. Use the project URL and API keys from the same project. The secret belongs in the backend runtime only.

The existing Supabase project already had 16 cars, 2 accounts, and 2 orders in `hexa` during the read-only check. Use the migration in place for those rows. Both committed SQLite databases are historical snapshots with different account and order counts.

### Importing from SQLite into an empty target

Choose the authoritative snapshot with your team. If EC2 still runs SQLite, stop writes for the cutover and back up its actual database before exporting. For a new project that only needs inventory, export the catalog alone.

```bash
mkdir -p "$HOME/.config/hexaxotics"
umask 077
python3 backend/scripts/export-sqlite.py /path/to/authoritative-hexaxotics.db \
  --out "$HOME/.config/hexaxotics/legacy-import.sql"
```

Pass `--catalog-only` for an inventory-only import. Apply the generated SQL after the migration. The export preserves IDs, rehashes legacy passwords, and keeps historical orders even when the original account or car is missing. The import stops if any selected destination table already contains rows. Reconcile the differences separately if both databases have live records. Keep the generated SQL private because it contains application data and password hashes.

## 2. Set environment variables on EC2

From the repository root on EC2, create a private configuration directory. Use the three key names in [.env.example](../.env.example) with the real project values on EC2. Save only the three Supabase settings in `supabase.env`.

```bash
mkdir -p "$HOME/.config/hexaxotics"
chmod 700 "$HOME/.config/hexaxotics"
(umask 077 && touch "$HOME/.config/hexaxotics/supabase.env")
chmod 600 "$HOME/.config/hexaxotics/supabase.env"
nano "$HOME/.config/hexaxotics/supabase.env"
```

```dotenv
SUPABASE_URL=https://replace_project_ref.supabase.co
SUPABASE_PUBLISHABLE_KEY=replace_with_publishable_key
SUPABASE_SECRET_KEY=replace_with_backend_secret_key
```

For local development, place the same variables in the repository-root `.env`. Install dependencies with `npm --prefix backend ci` and `npm --prefix frontend ci`. Run `npm --prefix backend start` and `npm --prefix frontend run dev` in separate terminals. The backend loads the root `.env` or `backend/.env` and gives precedence to environment variables already injected by the runtime.

If you use order emails, put `EMAIL_USER` and `EMAIL_PASS` in a separate private file called `email.env` in the same directory. Set its file permissions to `600`. Use a newly issued SMTP credential if the old bundled credential was active.

## 3. Deploy to the existing k3s cluster

Run these steps when the deployment is approved and the migration has been applied. The manifests use the existing `hexaxotics` namespace and Docker Hub image names. Make the built images available with the approved Jenkins build. The Jenkins `DEPLOY_TO_EC2` parameter defaults to false. A normal build only builds the images. An approved run publishes them and deploys to EC2.

Before the first approved Jenkins deploy, create the backend secret on EC2.

```bash
sudo kubectl apply -f k8s/01-namespace.yaml
sudo kubectl -n hexaxotics create secret generic hexa-supabase \
  --from-env-file="$HOME/.config/hexaxotics/supabase.env" \
  --dry-run=client -o yaml | sudo kubectl apply -f -
```

If using email, create its optional secret. Only the payment service receives it.

```bash
sudo kubectl -n hexaxotics create secret generic hexa-email \
  --from-env-file="$HOME/.config/hexaxotics/email.env" \
  --dry-run=client -o yaml | sudo kubectl apply -f -
```

For a manual rollout after the matching images are in the registry, use the commands below. The existing Nginx deployment expects an `nginx-tls` secret. On a new cluster create it first with `sudo kubectl -n hexaxotics create secret tls nginx-tls --cert=/secure/path/fullchain.pem --key=/secure/path/privkey.pem`. Use a certificate trusted for your hostname.

```bash
sudo kubectl -n hexaxotics create configmap nginx-config \
  --from-file=default.conf=nginx/nginx.conf --dry-run=client -o yaml | sudo kubectl apply -f -
sudo kubectl apply -R -f k8s/
sudo kubectl -n hexaxotics rollout restart deployment
sudo kubectl -n hexaxotics rollout status deployment --timeout=180s
```

After changing the credentials file, recreate its Kubernetes secret using the same command, then restart the backend pods so they read the new values.

```bash
sudo kubectl -n hexaxotics rollout restart deployment/user-service deployment/catalog-service deployment/search-service deployment/payment-service
sudo kubectl -n hexaxotics rollout status deployment --timeout=180s
```

Only Nginx needs inbound application traffic. The four backend services need outbound HTTPS access to Supabase. A readiness probe checks Supabase and takes a pod out of service if its database connection fails. The liveness probe checks the Express process.

## Alternative deployment with Docker Compose

Use Compose instead of k3s on an EC2 host that runs the Compose stack. Ensure the Nginx proxy has a trusted certificate before serving public traffic. The default Compose configuration generates a self-signed certificate for development. To use a trusted certificate, mount the directory containing `tls.crt` and `tls.key` at `/etc/nginx/certs` through a local Compose override.

```bash
docker compose --env-file "$HOME/.config/hexaxotics/supabase.env" config --quiet
docker compose --env-file "$HOME/.config/hexaxotics/supabase.env" up --build -d
docker compose --env-file "$HOME/.config/hexaxotics/supabase.env" ps
```

With optional email, add `--env-file "$HOME/.config/hexaxotics/email.env"` before the Compose subcommand. To restart the backend, use the following command. Its container recreation also takes updated environment variables into account.

```bash
docker compose --env-file "$HOME/.config/hexaxotics/supabase.env" up -d --force-recreate \
  user-service catalog-service search-service payment-service
```

## Verify after rollout

Set `HEXA_URL` to the public HTTPS URL. Check all four readiness endpoints.

```bash
for service in user catalog search payment; do
  curl --fail --silent --show-error "$HEXA_URL/api/${service}-service/health"
  printf '\n'
done
```

On a workstation with the matching `.env`, run the smoke script. It checks the privileged connection, anonymous denial, and API health without writes by default. Omit `--base-url` when the backend runs directly on ports 4001–4004. To test CRUD from the public routes, run it against a disposable staging project and staging website.

```bash
npm --prefix backend run verify:supabase -- --base-url "$HEXA_URL"
npm --prefix backend run verify:supabase -- --base-url "$STAGING_URL" --staging-project "$STAGING_PROJECT_REF"
```

The staging option creates and removes uniquely tagged fixtures. To verify durability in the hosted environment, create a reservation in staging, restart the backend deployments, then load the same reservation using its account session or guest receipt.

## Verification performed

| Check | Result |
| --- | --- |
| Existing hosted project | Read-only SQL confirmed 16 cars, 2 users, and 2 orders. Existing records passed the checked validity and relationship prerequisites. |
| PostgreSQL migration and data | Passed against fresh and legacy schemas in embedded PostgreSQL. Checked RLS, legacy role access, CRUD, relationships, avatar and session persistence, order idempotency, and persistence after reopening the database. |
| SQLite export | Imported a local snapshot into a fresh test database. Imported 16 cars, 3 hashed accounts, and 3 orders with their original IDs. |
| Express APIs in production mode | Passed end to end against embedded PostgreSQL through a local Data API adapter. Covered auth, user and inventory CRUD, wishlists, search, guest and signed-in checkout, order access, and multipart avatars. |
| Frontend production build | Passed. |
| Docker Compose and k3s | Parsed manifests and checked production env wiring, secret scoping, image build contexts, and health probes. |
| Hosted Data API, Docker runtime, EC2 rollout, and email | Pending. Hosted write testing needs staging keys and a migrated staging database. Container and cluster testing need a Docker/k3s host. No EC2 deployment was performed. |
