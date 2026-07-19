# AI-Powered Member Management Auto-Pilot

Google Apps Script backend that automates membership community operations: Stripe payment handling, AI-driven member matching, Slack notifications, and KPI tracking.

## Architecture

```
┌─────────────┐     ┌──────────────────────────────────────────────┐
│   Stripe    │────▶│  Google Apps Script (Web App)                 │
│  Webhooks   │     │                                              │
└─────────────┘     │  ┌─────────┐  ┌──────────┐  ┌───────────┐  │
                    │  │ main.gs │─▶│stripe.gs │─▶│ sheets.gs │  │
                    │  └─────────┘  └──────────┘  └───────────┘  │
                    │       │                           │          │
                    │       ▼                           ▼          │
                    │  ┌──────────┐            ┌────────────┐     │
                    │  │ retry.gs │            │  kpi.gs    │     │
                    │  └──────────┘            └────────────┘     │
                    │       │                                      │
                    └───────┼──────────────────────────────────────┘
                            │
              ┌─────────────┼─────────────┐
              ▼             ▼             ▼
      ┌─────────────┐ ┌─────────┐ ┌────────────────┐
      │ Claude API  │ │  Slack  │ │ Google Sheets  │
      │ (Matching)  │ │  (Bot)  │ │ (Member DB)    │
      └─────────────┘ └─────────┘ └────────────────┘
```

## Features

### Stripe Webhook Processing
- Signature verification (HMAC-SHA256 with timing-safe comparison)
- Replay attack prevention (5-minute timestamp tolerance)
- Idempotency via CacheService (no duplicate event processing)
- Event routing: new member, plan change, cancellation, payment failure

### AI Member Matching (Claude API)
- Analyzes member profiles (industry, interests, skills)
- Recommends top 5 compatible members with reasoning
- Structured JSON output with error-resilient parsing
- Weekly batch matching for recent joiners

### Slack Notifications (Block Kit UI)
- New member announcements with profile details
- AI matching results with action buttons
- Payment failure alerts with retry status
- Weekly KPI reports with ASCII MRR trend chart
- Retry exhaustion escalation

### KPI Dashboard
- Daily automated calculation via time trigger
- Metrics: MRR, churn rate, LTV, new/churned members
- Plan-based revenue attribution
- Historical trend data for reporting

### Error Handling & Retry
- Exponential backoff (1s → 2s → 4s)
- Max 3 retry attempts per failed event
- Event reconstruction from audit log
- Automatic Slack escalation on exhaustion

## Technical Highlights

| Feature | Implementation |
|---------|---------------|
| Webhook Security | HMAC-SHA256 signature + timestamp tolerance + timing-safe compare |
| Idempotency | CacheService key per Stripe event ID (24h TTL) |
| Concurrency | LockService prevents parallel webhook processing |
| API Resilience | Exponential backoff with jitter for Claude/Slack calls |
| Key Management | PropertiesService (zero hardcoded secrets) |
| GAS Constraints | Payload truncation, batch processing, trigger consolidation |
| Testability | Isolated test functions per module, no external dependencies |

## File Structure

```
src/
  main.gs      Entry points (doPost/doGet), event routing
  stripe.gs    Signature verification, event handlers, idempotency
  claude.gs    API calls, prompt engineering, response parsing
  slack.gs     Block Kit message builders, channel routing
  sheets.gs    CRUD operations on member/log sheets
  kpi.gs       Metrics calculation, trigger setup
  retry.gs     Queue management, backoff logic, escalation
  config.gs    Constants, PropertiesService wrappers

tests/
  test_stripe.gs   Signature, idempotency, member flow tests
  test_claude.gs   Prompt building, response parsing tests
  test_slack.gs    Block Kit structure validation tests

docs/
  architecture.md  System diagram, data flow, sheet schema
  setup_guide.md   Step-by-step deployment instructions
```

## Quick Start

1. Create a Google Spreadsheet
2. Open Apps Script (Extensions > Apps Script)
3. Paste each `src/*.gs` file into the editor
4. Set Script Properties (see docs/setup_guide.md)
5. Deploy as Web App
6. Configure Stripe Webhook endpoint
7. Run `setupTriggers()` to initialize scheduled jobs
8. Run `runAllStripeTests()` to verify

## Running Tests

```javascript
// In Apps Script editor:
runAllStripeTests()   // Signature, idempotency, member CRUD
runAllClaudeTests()   // Prompt building, response parsing
runAllSlackTests()    // Block Kit structure validation
```

## Environment Variables (Script Properties)

| Key | Source |
|-----|--------|
| STRIPE_WEBHOOK_SECRET | Stripe Dashboard > Webhooks > Signing secret |
| STRIPE_API_KEY | Stripe Dashboard > API Keys |
| CLAUDE_API_KEY | console.anthropic.com > API Keys |
| SLACK_WEBHOOK_URL | Slack App > Incoming Webhooks |
| SLACK_BOT_TOKEN | Slack App > OAuth & Permissions |

## Design Decisions

- **Why GAS over a dedicated server?** Zero infrastructure cost, native Sheets integration, built-in triggers. For a membership community of < 10,000 members, GAS handles the load within its daily quotas.
- **Why CacheService for idempotency?** Faster than sheet lookups, 6h max TTL is sufficient for Stripe's retry window (up to 3 days, but events are logged to sheet as backup).
- **Why structured JSON in Claude prompts?** Reliable parsing, deterministic output format, easy to validate and store.
- **Why LockService?** Stripe may send concurrent webhooks. Without a lock, two events for the same customer could race on sheet writes.
