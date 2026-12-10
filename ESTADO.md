# ESTADO — nautikos

> Actualizado el 2026-12-11, al preparar el traslado al ordenador nuevo.

## Qué es
NAUTIKOS: plataforma de inteligencia geoespacial en tiempo real con especialización marítima. Fork de OSIRIS (remoto upstream: simplifaisoul/osiris). Next.js.

## Cómo arrancarlo
```bash
npm install
npm run dev        # http://localhost:3000
# o: docker compose up -d --build
```

## Dónde quedó
Rama activa feat/nucleo-maritimo-portwatch (9-dic): núcleo marítimo con IMF PortWatch, hardening de seguridad y limpieza del upstream. Subida a GitHub.

Rama actual: `feat/nucleo-maritimo-portwatch` · Remoto: `https://github.com/JonDScode/nautikos.git`

Últimos commits:
- 2026-12-09 feat: núcleo marítimo con IMF PortWatch, hardening de seguridad y limpieza del upstream
- 2026-07-30 docs: README propio de NAUTIKOS con credito a OSIRIS y roadmap maritimo
- 2026-07-30 feat: completa rebrand NAUTIKOS en metadatos SEO y JSON-LD
- 2026-06-15 chore: untrack tooling local del operador (.agent/, CLAUDE.md, DO_NOT_PUSH.md)
- 2026-06-15 feat: rebrand osiris -> nautikos, configure remotes and maritime focus

## Pendiente
Integrar la rama feat/nucleo-maritimo-portwatch en main.

## Al moverlo a otro ordenador
- Dependencias no copiadas (node_modules, .venv…): reinstalarlas con el comando de arriba.
- Variables de entorno: .env copiado del backup (claves de SCANNER, FIRMS, OpenSky, AIS). OJO: el repo es PÚBLICO; .env.template está versionado con valores vacíos.
