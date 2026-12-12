# RAMSport Tracker

The Tracker is an administrator-only monitoring area at `/tracker`.

It reports application uptime, storage status, login/logout events, best-effort device and IP information, file activity, activity totals by user, recent activity, and subscription-monitoring reminders.

Audit records are server-side and bounded. The tracker is an operational audit view, not a keystroke monitor. Precise time spent actively editing a file requires a future browser heartbeat with user notice and retention limits.

## Optional deeper monitoring

- **Uptime Kuma**: external uptime checks, API checks, response times, and downtime alerts.
- **GlitchTip**: self-hosted Sentry-compatible application errors and performance events.
- **Prometheus + Grafana**: deeper time-series metrics and dashboards for request latency, error rates, resource use, database health, and service trends.

Prometheus and Grafana should run on a separate monitoring server or VPS, not only on the same machine as RAMSport. Otherwise a host failure can take down both the application and its monitoring dashboard.
