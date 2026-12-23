<div align="center">

# ⚓ NAUTIKOS

### Maritime Intelligence Platform

**Plataforma de inteligencia geoespacial en tiempo real con especialización marítima:
tráfico de buques, chokepoints, riesgo país y cadena de suministro sobre un mapa
WebGL con miles de entidades en vivo.**

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://typescriptlang.org)
[![MapLibre](https://img.shields.io/badge/MapLibre_GL-GPU_Rendered-396CB2?style=for-the-badge)](https://maplibre.org)
[![License](https://img.shields.io/badge/License-MIT-D4AF37?style=for-the-badge)](LICENSE)

</div>

---

## ¿Qué es NAUTIKOS?

NAUTIKOS toma una base OSINT de propósito general y la especializa en el dominio
donde ocurre el 80% del comercio mundial: **el mar**. Sobre un dashboard que ya
agrega vuelos en vivo, sismos, sanciones OFAC, eventos geopolíticos (GDELT) y
análisis con IA, NAUTIKOS construye la capa marítima:

- **Chokepoints con tránsitos reales** — 28 cuellos de botella (Hormuz, Suez,
  Bab el-Mandeb, Malaca…) con tránsitos diarios de [IMF PortWatch](https://portwatch.imf.org):
  media de 7 días vs. el año previo y vs. 2023 (pre-crisis del Mar Rojo). Una
  caída fuerte eleva el riesgo sobre la línea base geopolítica.
- **AIS en vivo** — buques vía [aisstream.io](https://aisstream.io) con tipo,
  estado de navegación, destino, IMO, calado y eslora; congestión de puertos a
  partir de buques fondeados vs. atracados.
- **Comportamiento de buques** — heurísticas sobre AIS terrestre: apagones de
  AIS donde otros buques sí se reciben, merodeo lejos de puertos y posibles
  transbordos STS entre petroleros. Son pistas para revisar, no evidencia.
- **Sanciones** — cruce exacto por IMO/MMSI con la lista OFAC SDN
  (OpenSanctions); los buques sancionados se marcan con un anillo rojo.
- **Riesgo país compuesto** — base estática + actividad sísmica en vivo (USGS).
- **Riesgo de cadena de suministro** — intersección geográfica entre amenazas
  activas (sismos, incendios, eventos GDELT) y proveedores Tier 1/2, y alertas
  de mercados cuando un chokepoint clave se interrumpe.

### Roadmap marítimo

- [x] AIS en vivo vía WebSocket (aisstream.io) con reconexión y backoff
- [x] Chokepoints con tránsitos reales (IMF PortWatch) en vez de heurísticas
- [x] Detección de comportamiento: apagones de AIS (con control de cobertura), merodeo y posibles transbordos STS
- [x] Cruce exacto con sanciones OFAC SDN por IMO/MMSI y anillo rojo en el mapa
- [x] Heatmap de densidad de tráfico
- [ ] Bandera por MMSI (MID) · panel lateral con la lista de eventos
- [ ] Integración UN Comtrade · eventos de Global Fishing Watch (opcional)

## Stack

| Capa | Tecnología |
|------|-----------|
| Framework | Next.js 16 (App Router) · React 19 · TypeScript 5 |
| Mapa | MapLibre GL JS — render WebGL/GPU, 60fps con miles de entidades |
| Datos | ~60 API routes contra fuentes abiertas keyless (OpenSky, USGS, NASA, NOAA, OpenSanctions, GDELT…) |
| IA | Gemini (`@google/genai`, alias `gemini-flash-latest`) con rotación de claves |
| Infra | Docker Compose (web + caché nginx + ontology engine Express) |

[![CI](https://github.com/JonDScode/nautikos/actions/workflows/ci.yml/badge.svg)](https://github.com/JonDScode/nautikos/actions/workflows/ci.yml)

Requiere **Node.js 20.9+** (ver `.nvmrc`). Todas las keys son opcionales;
copia [.env.template](.env.template) a `.env.local` para activar AIS en vivo
(`AIS_API_KEY`) o el AI Analyst (`GEMINI_API_KEY_1`).

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # vitest
npm run lint       # ESLint (0 errores; CI falla con errores)
npm run typecheck  # tsc --noEmit
# o con Docker (ver DOCKER.md):
docker compose up -d --build
```

## Built on OSIRIS 🙏

NAUTIKOS es un fork con especialización marítima de
[**OSIRIS**](https://github.com/simplifaisoul/osiris), la plataforma OSINT open
source creada por [simplifaisoul](https://github.com/simplifaisoul) — todo el
mérito de la base (mapa, capas de inteligencia, RECON toolkit) es suyo. La rama
[`master`](../../tree/master) de este repositorio sigue el upstream sin
modificar; el trabajo propio vive en `main`. Licencia [MIT](LICENSE), como el
original.

## Seguridad

Plataforma de uso defensivo/autorizado únicamente. Todas las rutas que aceptan
hosts/IPs del usuario pasan por guard anti-SSRF y rate-limiting por IP.
Ver [SECURITY.md](SECURITY.md).

---

**Jonnathan Ospina** — [jonnathanospina.com](https://www.jonnathanospina.com) · [LinkedIn](https://www.linkedin.com/in/jonnathanospinam)
