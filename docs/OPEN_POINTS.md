# RAMSport Open Points

This list records deferred work, integrations, and decisions that should be reviewed before adding or changing functionality. It is the working checklist for future updates.

## Current open points

| Status | Area | Open point | Expected follow-up |
| --- | --- | --- | --- |
| Deferred | Dashboard | Application health, cloud-storage, monitoring, and subscription status are not currently linked to the dashboard. | Revisit when operational monitoring is required; decide which checks belong in the product and load them on demand. |
| Review | Dashboard | Confirm whether a separate analytics dashboard is needed in addition to the Files workspace. | Define required KPIs, users, data sources, and refresh behaviour before implementation. |
| Review | Cloud storage | Confirm which cloud providers and connection states must be supported in production. | Validate provider credentials, failure handling, and user-facing recovery flows. |
| Review | Monitoring | Decide whether admin monitoring should remain an internal tool or become an in-app feature. | Define retention, permissions, and acceptable request latency. |
| Review | Notifications | Confirm which failures should create user notifications versus remaining in logs. | Add a notification policy and escalation rules. |

## Working rule

Before implementing a related feature, review this file, update the relevant row, and verify the requirement against the current application behaviour and available data. Completed items should be marked `Done` with a short implementation note rather than deleted.
