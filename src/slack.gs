function sendSlackMessage(channel, blocks, text) {
  const payload = {
    channel: channel,
    text: text || '',
    blocks: blocks
  };

  const options = {
    method: 'post',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + CONFIG.SLACK.BOT_TOKEN
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  const response = fetchWithBackoff('https://slack.com/api/chat.postMessage', options);
  const result = JSON.parse(response.getContentText());

  if (!result.ok) {
    Logger.log('Slack API error: ' + result.error);
    throw new Error('Slack notification failed: ' + result.error);
  }

  return result;
}

function sendSlackNewMemberNotification(member) {
  const blocks = [
    {
      type: 'header',
      text: { type: 'plain_text', text: 'New Member Joined' }
    },
    {
      type: 'section',
      fields: [
        { type: 'mrkdwn', text: '*Name:*\n' + member.name },
        { type: 'mrkdwn', text: '*Email:*\n' + member.email },
        { type: 'mrkdwn', text: '*Plan:*\n' + member.plan },
        { type: 'mrkdwn', text: '*Member ID:*\n' + member.memberID }
      ]
    },
    { type: 'divider' },
    {
      type: 'context',
      elements: [
        { type: 'mrkdwn', text: 'Joined at ' + new Date().toLocaleString('ja-JP') }
      ]
    }
  ];

  sendSlackMessage(
    CONFIG.SLACK.CHANNELS.NOTIFICATIONS,
    blocks,
    'New member: ' + member.name + ' (' + member.plan + ')'
  );
}

function sendSlackMatchingResult(member, matchingResult) {
  const recommendationText = matchingResult.recommendations
    .map((r, i) => (i + 1) + '. ' + r.name + ' - ' + r.reason)
    .join('\n');

  const blocks = [
    {
      type: 'header',
      text: { type: 'plain_text', text: 'AI Matching Report' }
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: '*' + member.name + '* has been matched with potential connections:'
      }
    },
    {
      type: 'section',
      text: { type: 'mrkdwn', text: recommendationText }
    },
    {
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: { type: 'plain_text', text: 'View Member Profile' },
          action_id: 'view_member_' + member.memberID,
          style: 'primary'
        },
        {
          type: 'button',
          text: { type: 'plain_text', text: 'Send Intro Email' },
          action_id: 'send_intro_' + member.memberID
        }
      ]
    }
  ];

  sendSlackMessage(
    CONFIG.SLACK.CHANNELS.NOTIFICATIONS,
    blocks,
    'Matching result for ' + member.name
  );
}

function sendSlackPaymentFailureAlert(details) {
  const blocks = [
    {
      type: 'header',
      text: { type: 'plain_text', text: 'Payment Failed' }
    },
    {
      type: 'section',
      fields: [
        { type: 'mrkdwn', text: '*Customer:*\n' + details.email },
        { type: 'mrkdwn', text: '*Amount:*\n$' + details.amount.toFixed(2) },
        { type: 'mrkdwn', text: '*Attempt:*\n' + details.attemptCount + ' / 3' },
        { type: 'mrkdwn', text: '*Next Retry:*\n' + (details.nextAttempt ? new Date(details.nextAttempt * 1000).toLocaleString('ja-JP') : 'None') }
      ]
    },
    {
      type: 'context',
      elements: [
        { type: 'mrkdwn', text: ':warning: Stripe Customer ID: ' + details.customerID }
      ]
    }
  ];

  sendSlackMessage(
    CONFIG.SLACK.CHANNELS.ALERTS,
    blocks,
    'Payment failed for ' + details.email
  );
}

function sendSlackCancellationNotice(memberRow) {
  const name = memberRow[2];
  const email = memberRow[3];
  const plan = memberRow[4];
  const joinDate = memberRow[6];

  const daysSinceJoin = Math.floor((new Date() - new Date(joinDate)) / (1000 * 60 * 60 * 24));

  const blocks = [
    {
      type: 'header',
      text: { type: 'plain_text', text: 'Member Cancelled' }
    },
    {
      type: 'section',
      fields: [
        { type: 'mrkdwn', text: '*Name:*\n' + name },
        { type: 'mrkdwn', text: '*Plan:*\n' + plan },
        { type: 'mrkdwn', text: '*Member For:*\n' + daysSinceJoin + ' days' },
        { type: 'mrkdwn', text: '*Email:*\n' + email }
      ]
    }
  ];

  sendSlackMessage(
    CONFIG.SLACK.CHANNELS.ALERTS,
    blocks,
    'Cancellation: ' + name + ' (' + plan + ', ' + daysSinceJoin + ' days)'
  );
}

function sendSlackKPIReport(kpi) {
  const blocks = [
    {
      type: 'header',
      text: { type: 'plain_text', text: 'Weekly KPI Summary' }
    },
    {
      type: 'section',
      fields: [
        { type: 'mrkdwn', text: '*Total Members:*\n' + kpi.totalMembers },
        { type: 'mrkdwn', text: '*New This Week:*\n+' + kpi.newThisWeek },
        { type: 'mrkdwn', text: '*MRR:*\n$' + kpi.mrr.toLocaleString() },
        { type: 'mrkdwn', text: '*Churn Rate:*\n' + kpi.churnRate.toFixed(1) + '%' }
      ]
    },
    { type: 'divider' },
    {
      type: 'section',
      fields: [
        { type: 'mrkdwn', text: '*LTV:*\n$' + kpi.ltv.toFixed(0) },
        { type: 'mrkdwn', text: '*Churned This Week:*\n' + kpi.churnedThisWeek }
      ]
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: buildMRRTrendChart(kpi.mrrHistory)
      }
    }
  ];

  sendSlackMessage(CONFIG.SLACK.CHANNELS.KPI, blocks, 'Weekly KPI: MRR $' + kpi.mrr.toLocaleString());
}

function buildMRRTrendChart(history) {
  if (!history || history.length === 0) return '_No historical data available_';

  const max = Math.max.apply(null, history);
  const barLength = 20;

  return '*MRR Trend (Last 4 Weeks):*\n' + history.map((val, i) => {
    const filled = Math.round((val / max) * barLength);
    const bar = '█'.repeat(filled) + '░'.repeat(barLength - filled);
    return 'W' + (i + 1) + ' ' + bar + ' $' + val.toLocaleString();
  }).join('\n');
}
