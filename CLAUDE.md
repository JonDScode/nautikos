@AGENTS.md

# NAUTIKOS — Maritime Intelligence Platform

> Fork de [simplifaisoul/osiris](https://github.com/simplifaisoul/osiris) via [JonDScode/osiris](https://github.com/JonDScode/osiris)
> Especialización: Rutas marítimas comerciales, tráfico de buques AIS, análisis de puertos y chokepoints.

## Stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **Lenguaje**: TypeScript 5
- **Mapa**: MapLibre GL JS (WebGL / GPU)
- **Animaciones**: Framer Motion

## Git — Estructura de remotes

```
origin    https://github.com/JonDScode/osiris.git     ← fork propio
upstream  https://github.com/simplifaisoul/osiris.git ← proyecto original
```

**Ramas:**
- `master` — rama limpia para recibir updates de upstream
- `nautikos/main` — rama de desarrollo propia (no mezclar con master)

### Integrar cambios futuros de osiris

```powershell
git fetch upstream
git checkout master
git merge upstream/master        # actualizar master con osiris
git checkout nautikos/main
git cherry-pick <commit>         # traer solo lo que interesa
```

## Rutas clave

| Archivo | Propósito |
|---|---|
| `src/app/api/maritime/route.ts` | API de datos marítimos (puertos estáticos + AIS) |
| `src/components/OsirisMap.tsx` | Mapa principal (internamente NautikosMap) |
| `src/app/page.tsx` | UI principal — HUD |
| `src/app/layout.tsx` | Metadata y SEO |
| `.env` | Variables de entorno (gitignored) |

## Variables .env importantes para nautikos

```env
AIS_API_KEY=          # aisstream.io — FREE tier en https://aisstream.io
SCANNER_URL=          # Opcional — backend RECON
SCANNER_KEY=          # Debe coincidir con OSIRIS_KEY del backend
```

## Plan de capas (roadmap marítimo)

- [ ] **AIS en vivo** — reemplazar datos estáticos en `maritime/route.ts` con WebSocket aisstream.io
- [ ] **Heatmap de densidad de tráfico** — por zona, tipo de buque
- [ ] **Panel de detalle de buque** — MMSI, flag, tipo, destino, velocidad, calado
- [ ] **Capa de rutas comerciales** — líneas OD (origen-destino) con volumen de carga
- [ ] **Análisis de chokepoints** — métricas de tráfico en tiempo real
- [ ] **Integración UN Comtrade** — estadísticas de comercio por corredor
- [ ] **Vessel sanctions cross-check** — OFAC SDN + IMO (ya parcialmente en osiris)

## Fuentes de datos abiertas

| Fuente | URL | Key |
|---|---|---|
| AIS en vivo | https://aisstream.io | Sí (gratis) |
| UN Comtrade API | https://comtradeplus.un.org | No (tier gratis) |
| OpenSanctions | https://opensanctions.org | No (CC-BY 4.0) |
| OpenSeaMap | https://openseamap.org | No |

## Comandos de desarrollo

```powershell
npm install
npm run dev       # http://localhost:3000
npm run build
```

## Docker (opcional)

```powershell
docker compose up -d
```

## Notas de rebranding aplicado

- `package.json` name: `osiris` → `nautikos`
- `layout.tsx`: SITE_NAME, title, metadata → NAUTIKOS
- `page.tsx`: título animado, tagline → NAUTIKOS MARITIME INTELLIGENCE
- `OsirisMap.tsx`: interface + función → NautikosMap (el archivo conserva nombre original para facilitar merges con upstream)
- `AiAnalyst.tsx`: etiqueta UI → "NAUTIKOS ANALYST"
- Las clases CSS `animate-osiris-pulse` y referencias internas se conservan para facilitar merges futuros

