# RAMSport Monitoring Stack

This folder contains the local monitoring tools for RAMSport. It is separate from the Next.js application and is managed independently through Docker Compose.

## Services

- Uptime Kuma: http://localhost:3001
- GlitchTip: http://localhost:8000
- Prometheus: http://localhost:9090
- Grafana: http://localhost:3002

## Start

From this folder:

```powershell
docker compose up -d
```

## Check status

```powershell
docker compose ps
```

## Stop

```powershell
docker compose down
```

The monitoring data is stored in Docker-managed volumes and is not mixed into the application source folders. Configure Uptime Kuma monitors and Grafana dashboards after opening their local URLs.

