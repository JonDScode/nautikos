# Self-hosting NAUTIKOS con Docker

NAUTIKOS se distribuye como build standalone de Next.js. Funciona **sin
ninguna API key**: puertos, chokepoints (IMF PortWatch), sismos, clima,
noticias y CVEs usan fuentes públicas. Las keys solo activan extras (AIS en
vivo, IA, scanner RECON).

## Docker Compose (recomendado)

```bash
git clone https://github.com/JonDScode/nautikos.git
cd nautikos
cp .env.template .env        # opcional: edita las keys que quieras
docker compose up -d --build
```

Abre <http://localhost:3000>. El compose levanta tres servicios:

| Servicio | Puerto | Qué hace |
|----------|--------|----------|
| `nautikos` | `${NAUTIKOS_PORT:-3000}` | La app web (Next.js standalone, usuario no-root) |
| `nautikos-cache` | `8080` | nginx que cachea tiles de CARTO |
| `nautikos-intel` | `4000` | Ontology engine (Express) para el grafo de entidades |

`.env` es opcional (`required: false`): si no existe, la app arranca con las
fuentes keyless. Para cambiar el puerto publicado usa `NAUTIKOS_PORT=3005`
en `.env`.

```bash
docker compose logs -f          # seguir logs
docker compose up -d --build    # reconstruir tras actualizar el código
docker compose down             # parar y eliminar
```

### `docker run` sin compose

```bash
docker build -t nautikos:local .
docker run -d --name nautikos -p 3000:3000 --env-file .env --restart unless-stopped nautikos:local
```

Imagen multi-stage sobre `node:22-alpine`; corre como `nextjs` (uid 1001) y
sirve `node server.js` en el puerto 3000.

## CasaOS

El bloque `x-casaos` de `docker-compose.yml` contiene los metadatos de la app
store; importa el compose desde la UI de CasaOS (**App Store → Custom
Install → Import**). Construye antes la imagen `nautikos:local` en el host.

## Variables de entorno

Todas opcionales. Ver [.env.template](.env.template) para el detalle.

| Variable | Activa |
|----------|--------|
| `AIS_API_KEY` | Buques AIS en vivo vía [aisstream.io](https://aisstream.io) (gratis) |
| `GEMINI_API_KEY_1` … `_8` | AI Analyst / briefings (rotación round-robin) |
| `GEMINI_MODEL` | Modelo Gemini (por defecto el alias `gemini-flash-latest`) |
| `SITE_URL` | URL pública para canonical, Open Graph, robots y sitemap |
| `SCANNER_URL` / `SCANNER_KEY` | Toolkit RECON (backend externo) |
| `SDK_INGEST_KEY` | Habilita `POST /api/sdk/ingest` (deshabilitado si está vacío) |
| `UMAMI_URL` / `UMAMI_WEBSITE_ID` | Analítica server-side opt-in con tu propio Umami |
| `NAUTIKOS_PORT` | Puerto del host que publica el compose |

Mantén `.env` fuera de git (ya está en `.gitignore`); solo `.env.template`
se versiona.

### Fuentes keyless

Chokepoints → [IMF PortWatch](https://portwatch.imf.org) (CC BY 4.0) ·
Sismos → USGS · Clima → NASA EONET · Incendios → NASA FIRMS CSV · Clima
espacial → NOAA SWPC · CVEs → NVD · Sanciones → OFAC SDN vía
[OpenSanctions](https://www.opensanctions.org) (CC BY 4.0) · Aviación →
adsb.lol · Satélites → CelesTrak.
