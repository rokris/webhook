# Webhook Debug Server

En enkel webhook-server som tar imot `POST`-requests og viser innholdet som debug-logg i nettleseren.

## Hva den gjør

- Tar imot `POST` til `/webhook`
- Logger request body, headers, query-parametere og IP
- Viser loggene live på forsiden via Server-Sent Events
- Kan kjøres direkte med Node.js eller i Docker-container

## Kjør lokalt

```bash
npm start
```

Åpne:

- `http://localhost:3000/`
- `http://localhost:3000/health`

Test webhook:

```bash
curl -X POST http://localhost:3000/webhook \
  -H "Content-Type: application/json" \
  -d '{"message":"Hei webhook","status":"ok"}'
```

## Kjør i container

```bash
docker compose up --build
```

Åpne `http://localhost:3000/` for å se debug-loggen.

Alternativt med `docker run`:

```bash
docker build -t webhook-debug-server .
docker run -p 3000:3000 webhook-debug-server
```
