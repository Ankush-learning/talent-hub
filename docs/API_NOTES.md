# TalentHub API Extensions & Operational Notes

## Request Tracing & Cache Hygiene
- Every response includes `X-Request-ID` (echoing safe client-provided correlation IDs or generating a UUIDv4).
- All `/api/*` responses set `Cache-Control: no-store` to avoid caching authenticated recruitment or PII payloads in shared proxies.

## Discovery, Pagination & Summary Endpoints
| Method | Path | Role | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Database connectivity, package `version`, and `uptimeSeconds` |
| `GET` | `/api/jobs?q=&type=&category=&location=&limit=&offset=` | Public | Active job listings with SQL-safe search and pagination |
| `GET` | `/api/jobs/categories` | Public | Active job opening counts grouped by category |
| `GET` | `/api/applications?status=&limit=&offset=` | Authenticated | Filterable paginated applications for current user |
| `GET` | `/api/applications/summary` | Authenticated | Total applications and per-status breakdown |
| `GET` | `/api/saved/count` | Authenticated | Count of active shortlisted jobs |
| `DELETE` | `/api/events/:id/register` | `student` | Cancel a student's event registration |
| `GET` | `/api/messages?direction=sent\|received` | Authenticated | Participant-scoped inbox/sent filtering |
| `GET` | `/api/notifications?unreadOnly=true` | Authenticated | Filter unread notifications |
| `PATCH` | `/api/notifications/:id/read` | Authenticated | Mark a single owned notification as read |
| `GET` | `/api/profile` | Authenticated | Includes computed `completenessPercent` |
| `GET` | `/api/recruiter/candidates?status=` | `recruiter`, `admin` | Filter tenant-scoped candidates by pipeline status |
| `GET` | `/api/recruiter/stats` | `recruiter`, `admin` | Owner-scoped job and applicant pipeline metrics |
| `GET` | `/api/security-reviews?severity=` | `admin` | Filter Lab 7 findings by severity |
| `PATCH` | `/api/security-reviews/:id` | `admin` | Update verification status or correction notes |
