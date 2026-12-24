# firlix

## Deploy to Coolify

1. Create a Git-based **Docker Compose** application in Coolify for `main` and select `/compose.coolify.yaml` as the Compose file. Disable Git-based auto-deploy so that only the GitHub Actions webhook triggers deployments after both images have been pushed.
2. Assign HTTPS domains on the same site to `web` (port `80`) and `api` (port `8000`). For example, enter `https://firlix.example.com` for `web` and `https://api.example.com:8000` for `api` in Coolify. Set `PUBLIC_FRONTEND_URL` and `PUBLIC_API_URL` to the browser-facing origins, without the internal port suffix. Do not assign a domain to `db`.
3. Set the production environment variables in Coolify using [`.env.example`](.env.example) as a reference, not as credentials. Use a URL-safe PostgreSQL password and set `TRUSTED_PROXY_CIDRS` to the IP address or network of the Coolify proxy.
4. If the GHCR packages are private, configure GHCR credentials with `read:packages` access on the Coolify deployment server.
5. Add `COOLIFY_WEBHOOK` (the deploy webhook URL) and `COOLIFY_TOKEN` (a Coolify API token with **Deploy** permission) as GitHub Actions repository secrets.

On pushes to `main`, the workflow publishes Linux/AMD64 images to `ghcr.io/nikolai-killer/firlix-api` and `ghcr.io/nikolai-killer/firlix-web` with both `latest` and the version from `frontend/package.json`. It then requests a deployment; Coolify pulls `latest` for each service. The local `compose.yaml` still builds from source.