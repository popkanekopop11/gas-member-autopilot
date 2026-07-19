# System Architecture

## Data Flow

```
Stripe Event
    |
    v
[doPost] ─── Signature Verify ─── REJECT (401)
    |
    | (valid)
    v
Idempotency Check ─── Already Processed ─── Return 200 (skip)
    |
    | (new event)
    v
Event Router
    |
    ├── checkout.session.completed
    |       |
    |       ├── Add to Members Sheet
    |       ├── Trigger AI Matching (Claude API)
    |       └── Slack: New Member + Matching Result
    |
    ├── customer.subscription.updated
    |       └── Update Members Sheet (plan/status)
    |
    ├── customer.subscription.deleted
    |       ├── Update Members Sheet (cancelled)
    |       └── Slack: Cancellation Notice
    |
    └── invoice.payment_failed
            ├── Update Members Sheet (payment_issue)
            └── Slack: Payment Alert
    |
    v
[On Error] ─── Enqueue to Retry Queue
                    |
                    v
            [5min Trigger] processRetryQueue
                    |
                    ├── Success → Mark Resolved
                    ├── Retry (< 3 attempts) → Exponential Backoff
                    └── Exhausted (3 attempts) → Slack Escalation
```

## Scheduled Triggers

| Trigger | Schedule | Function |
|---------|----------|----------|
| Daily KPI | Every day 01:00 | calculateDailyKPI |
| Weekly Report | Monday 09:00 | runWeeklyKPIReport |
| Retry Queue | Every 5 minutes | processRetryQueue |
| AI Matching | Wednesday 10:00 | generateWeeklyMatchingReport |

## Sheet Structure

### Members (Master DB)
| Column | Description |
|--------|-------------|
| MemberID | Internal unique ID (MEM-XXXXXXXX) |
| StripeCustomerID | Stripe customer reference |
| Name | Full name |
| Email | Primary email |
| Plan | Stripe price ID |
| Status | active / cancelled / past_due / suspended / trial |
| JoinDate | ISO 8601 timestamp |
| Industry | Self-reported industry |
| Interests | Comma-separated interests |
| Skills | Comma-separated skills |
| Stage | onboarding / active / payment_issue / churned |

### EventLog
All received Webhook events with full payload for audit and retry reconstruction.

### ErrorLog (Retry Queue)
Failed events with attempt count, next retry timestamp, and resolution status.

### KPI
Daily snapshot: total members, new, churned, MRR, churn rate, LTV.

### MatchingResults
AI-generated member matching recommendations with reasoning.

## Security

- Stripe Webhook signature verification (HMAC-SHA256, timing-safe comparison)
- Timestamp tolerance: 5 minutes (replay attack prevention)
- API keys stored in PropertiesService (never in source)
- Script-level lock prevents concurrent webhook processing
- CacheService for idempotency (24h TTL)

## Error Handling Strategy

1. Immediate: try/catch in doPost returns 500, enqueues retry
2. Retry: exponential backoff (1s, 2s, 4s) up to 3 attempts
3. Escalation: Slack alert to admin channel after max retries
4. Audit: all events logged regardless of processing outcome
