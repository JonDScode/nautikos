# ESTADO — nautikos

> Actualizado el 2026-12-23 (Fase 4: calidad y CI).

## Qué es
NAUTIKOS: plataforma de inteligencia geoespacial en tiempo real con especialización marítima. Fork de OSIRIS (remoto upstream: simplifaisoul/osiris). Next.js.

## Cómo arrancarlo
Requiere Node.js 20.9+ (`.nvmrc` pide 22; el Node del sistema es 18 y no sirve para Next 16).

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # vitest (29 tests)
# o: docker compose up -d --build
```

## Dónde quedó
Dos PRs apilados en GitHub, ninguno fusionado:

1. [JonDScode/nautikos#1](https://github.com/JonDScode/nautikos/pull/1) — `feat/nucleo-maritimo-portwatch` → `main`: núcleo marítimo con IMF PortWatch, hardening de seguridad y limpieza del upstream.
2. `feat/comportamiento-buques` → `feat/nucleo-maritimo-portwatch`: detección de comportamiento (apagones AIS, merodeo, posibles STS), cruce OFAC por IMO/MMSI, heatmap, vitest y arreglo de los enlaces `?lat=&lon=`.

3. `chore/calidad-ci` → `feat/comportamiento-buques`: CI en GitHub Actions, lint a 0 errores, limpieza de código muerto y de `intel/node_modules`.

Fusionar en orden 1 → 2 → 3 (GitHub cambia la base del 2 a `main` al fusionar el 1).

## Pendiente
- Probar con una `AIS_API_KEY` real: buques en vivo, congestión y eventos solo se han probado con tests y datos de prueba en el navegador.
- Bajar los ~280 avisos de `any` (son avisos, no rompen el CI) y las variables sin usar.
- Decidir si `ScmPanel` (riesgo de proveedores) se muestra o se borra: está importado pero nunca se renderiza.
- Roadmap: bandera por MMSI (MID), panel con la lista de eventos, UN Comtrade / Global Fishing Watch.

## Al moverlo a otro ordenador
- Dependencias no copiadas (node_modules, .venv…): reinstalarlas con el comando de arriba.
- Variables de entorno: .env copiado del backup (claves de SCANNER, FIRMS, OpenSky, AIS). OJO: el repo es PÚBLICO; .env.template está versionado con valores vacíos.
