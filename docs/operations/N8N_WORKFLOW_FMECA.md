# RAMSport n8n Workflow - FMECA Calculation

This n8n workflow automates FMECA (Failure Mode and Effects Criticality Analysis) calculations for the RAMSport application.

## Workflow Overview

The workflow triggers FMECA analysis via the RAMSport API endpoint `/api/calculate/fmeca` and processes the results for engineering review.

### Input

The workflow accepts the following parameters:

| Parameter | Type | Description |
|-----------|------|-------------|
| `items` | JSON Array | FMECA item records with modes, severities, frequencies, and other fields |
| `mode` | String | Analysis mode: `"fmea"` or `"fmeca"` |
| `missionTime` | Number | Mission time in hours (default: 1) |

### API Endpoint

The workflow POSTs to `https://YOUR_RAMSPORT_HOST/api/calculate/fmeca` (or
`http://localhost:3000/api/calculate/fmeca` for local development). The endpoint requires
the signed `ramsport_session` cookie from an authenticated account; pass it as a `Cookie`
header from n8n. The endpoint is rate-limited per account.

**Request body format:**
```json
{
  "items": [...],
  "options": {
    "mode": "fmeca",
    "missionTime": 1
  }
}
```

**Response:** FmecaAnalysis object containing:
- `items`: Array of item results with mode criticality, risk levels, and criticality sums
- `matrix`: Severity/frequency distribution matrix
- `riskCounts`: Count of each risk tier
- `worstSeverity`, `worstRisk`: Worst risk assessment
- `alphaSum`: Failure mode ratio sum validation

### Workflow Steps

1. **Trigger** - Manual or scheduled trigger to initiate FMECA calculation
2. **HTTP Request** - POST to `/api/calculate/fmeca` with the item data
3. **IF** - Check if calculation succeeded (`status` code 200)
4. **Set** - Extract and format key results:
   - Risk level per mode
   - Criticality numbers (Cr, Cm)
   - Worst severity and risk
   - Alpha sum validation
5. **Return** - Output formatted results for further processing or display

### Usage

This workflow can be used to:
- Automatically calculate FMECA risk assessments from item data
- Integrate with external systems that need EN 50126 risk analysis
- Schedule regular FMECA recalculations as item data changes
- Export results to reporting tools or dashboards

### Security

- The workflow must present the session cookie of an authorised RAMSport account
- API requests use the signed session cookie for authentication
- Only authorised users should have access to trigger FMECA calculations

### Notes

- The analysis engine is a pure TypeScript function (`analyzeFmeca` in `src/engine/fmeca.ts`)
- Results are deterministic given the same input items and options
- The endpoint validates items, mode and mission time on the server before calculation
- Mission time defaults to 1 hour if not specified or if invalid
