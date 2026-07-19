# Setup Guide

## Prerequisites

- Google account with access to Google Apps Script
- Stripe account with Webhook endpoint configured
- Anthropic API key (Claude)
- Slack workspace with Bot token

## Step 1: Create Google Apps Script Project

1. Open Google Sheets (create new spreadsheet)
2. Extensions > Apps Script
3. Copy each `.gs` file from `src/` into the script editor

## Step 2: Configure Script Properties

In Apps Script: Project Settings > Script Properties

| Key | Value |
|-----|-------|
| STRIPE_WEBHOOK_SECRET | `whsec_...` (from Stripe Dashboard > Webhooks) |
| STRIPE_API_KEY | `sk_live_...` or `sk_test_...` |
| CLAUDE_API_KEY | `sk-ant-...` (from console.anthropic.com) |
| SLACK_WEBHOOK_URL | `https://hooks.slack.com/services/...` |
| SLACK_BOT_TOKEN | `xoxb-...` (from Slack App settings) |

## Step 3: Deploy as Web App

1. Deploy > New deployment
2. Type: Web app
3. Execute as: Me
4. Who has access: Anyone
5. Copy the deployment URL

## Step 4: Configure Stripe Webhook

1. Stripe Dashboard > Developers > Webhooks
2. Add endpoint: paste the GAS deployment URL
3. Select events:
   - `checkout.session.completed`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_failed`
4. Copy the signing secret to Script Properties

## Step 5: Configure Slack App

1. Create Slack App at api.slack.com/apps
2. Add Bot Token Scopes: `chat:write`, `chat:write.public`
3. Install to workspace
4. Copy Bot User OAuth Token to Script Properties
5. Invite bot to channels: #member-notifications, #admin-alerts, #weekly-kpi

## Step 6: Set Up Triggers

Run `setupTriggers()` once from the script editor to create:
- Daily KPI calculation (01:00)
- Weekly KPI Slack report (Monday 09:00)
- Retry queue processing (every 5 minutes)
- Weekly AI matching (Wednesday 10:00)

## Step 7: Verify

1. Run `runAllStripeTests()` - verify all pass
2. Run `runAllClaudeTests()` - verify all pass
3. Run `runAllSlackTests()` - verify all pass
4. Send a test webhook from Stripe Dashboard
5. Confirm Slack notification arrives

## GAS Limitations to Note

| Constraint | Limit | Mitigation |
|-----------|-------|------------|
| Execution time | 6 minutes | Batch processing, no large loops |
| UrlFetch calls | 20,000/day | Exponential backoff, retry queue |
| UrlFetch payload | 50MB | Payload truncation in event log |
| Triggers | 20 per project | Consolidated trigger functions |
| Cache TTL | 6 hours max | 24h idempotency via CacheService (re-cached) |
| Script Lock | 10 second wait | Returns 503 if lock unavailable |

## Troubleshooting

### Webhook returns 401
- Verify STRIPE_WEBHOOK_SECRET matches your endpoint's signing secret
- Check if the endpoint URL is the latest deployment version

### Slack notifications not arriving
- Verify SLACK_BOT_TOKEN is correct
- Ensure bot is invited to target channels
- Check Apps Script execution log for errors

### Claude API errors
- Verify CLAUDE_API_KEY is valid
- Check rate limits (tier-based)
- Review execution log for specific error messages
