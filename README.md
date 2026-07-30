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

- **Puertos y chokepoints** — 39 puertos globales y 10 cuellos de botella
  (Hormuz, Suez, Malaca…) con contexto de riesgo.
- **Riesgo país compuesto** — scoring que cruza base estática con señales en vivo
  (actividad sísmica, eventos GDELT, estado de bolsas).
- **Riesgo de cadena de suministro** — intersección geográfica entre amenazas
  activas y ubicaciones de proveedores Tier 1/2.

### Roadmap marítimo (en desarrollo)

- [ ] AIS en vivo vía WebSocket ([aisstream.io](https://aisstream.io)) reemplazando datos estáticos
- [ ] Heatmap de densidad de tráfico y panel de detalle de buque (MMSI, flag, destino, calado)
- [ ] Capa de rutas comerciales origen-destino · análisis de chokepoints en tiempo real
- [ ] Integración UN Comtrade · cross-check de sanciones a buques (OFAC SDN + IMO)

## Stack

| Capa | Tecnología |
|------|-----------|
| Framework | Next.js 16 (App Router) · React 19 · TypeScript 5 |
| Mapa | MapLibre GL JS — render WebGL/GPU, 60fps con miles de entidades |
| Datos | ~60 API routes contra fuentes abiertas keyless (OpenSky, USGS, NASA, NOAA, OpenSanctions, GDELT…) |
| IA | Gemini con rotación de claves round-robin |
| Infra | Docker Compose (web + caché nginx + ontology engine Express) |

```bash
npm install
npm run dev        # http://localhost:3000
# o con Docker:
docker compose up -d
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
