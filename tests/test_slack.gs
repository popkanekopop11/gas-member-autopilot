function testBlockKitNewMember() {
  const member = {
    memberID: 'MEM-BLOCK01',
    name: 'Test User',
    email: 'block@example.com',
    plan: 'price_premium_monthly'
  };

  const blocks = buildNewMemberBlocks(member);
  const hasHeader = blocks[0].type === 'header';
  const hasFields = blocks[1].type === 'section' && blocks[1].fields.length === 4;

  Logger.log('New member Block Kit: ' + (hasHeader && hasFields ? 'PASS' : 'FAIL'));
  return hasHeader && hasFields;
}

function buildNewMemberBlocks(member) {
  return [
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
}

function testBlockKitPaymentFailure() {
  const details = {
    customerID: 'cus_test_123',
    email: 'fail@example.com',
    amount: 9800,
    attemptCount: 2,
    nextAttempt: Math.floor(Date.now() / 1000) + 3600
  };

  const blocks = buildPaymentFailureBlocks(details);
  const hasHeader = blocks[0].type === 'header' && blocks[0].text.text === 'Payment Failed';
  const hasAmount = JSON.stringify(blocks).indexOf('9800') > -1;

  Logger.log('Payment failure Block Kit: ' + (hasHeader && hasAmount ? 'PASS' : 'FAIL'));
  return hasHeader && hasAmount;
}

function buildPaymentFailureBlocks(details) {
  return [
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
        { type: 'mrkdwn', text: '*Next Retry:*\n' + new Date(details.nextAttempt * 1000).toLocaleString('ja-JP') }
      ]
    }
  ];
}

function testMRRTrendChart() {
  const history = [150000, 165000, 172000, 189000];
  const chart = buildMRRTrendChart(history);

  const hasWeeks = chart.indexOf('W1') > -1 && chart.indexOf('W4') > -1;
  const hasValues = chart.indexOf('150,000') > -1 || chart.indexOf('150000') > -1;
  const hasBar = chart.indexOf('█') > -1;

  Logger.log('MRR trend chart: ' + (hasWeeks && hasBar ? 'PASS' : 'FAIL'));
  return hasWeeks && hasBar;
}

function testKPIReportBlocks() {
  const kpi = {
    totalMembers: 127,
    newThisWeek: 8,
    mrr: 892400,
    churnRate: 3.2,
    ltv: 279500,
    churnedThisWeek: 4,
    mrrHistory: [820000, 845000, 867000, 892400]
  };

  const blocks = buildKPIReportBlocks(kpi);
  const hasHeader = blocks[0].type === 'header';
  const hasMRR = JSON.stringify(blocks).indexOf('892') > -1;

  Logger.log('KPI report blocks: ' + (hasHeader && hasMRR ? 'PASS' : 'FAIL'));
  return hasHeader && hasMRR;
}

function buildKPIReportBlocks(kpi) {
  return [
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
    }
  ];
}

function testEscalationBlocks() {
  const blocks = buildEscalationBlocks('evt_test_999', 'invoice.payment_failed', 'Timeout');
  const hasRotatingLight = JSON.stringify(blocks).indexOf('rotating_light') > -1;
  const hasEventID = JSON.stringify(blocks).indexOf('evt_test_999') > -1;

  Logger.log('Escalation blocks: ' + (hasRotatingLight && hasEventID ? 'PASS' : 'FAIL'));
  return hasRotatingLight && hasEventID;
}

function buildEscalationBlocks(eventID, eventType, error) {
  return [
    {
      type: 'header',
      text: { type: 'plain_text', text: 'Retry Exhausted - Manual Action Required' }
    },
    {
      type: 'section',
      fields: [
        { type: 'mrkdwn', text: '*Event ID:*\n' + eventID },
        { type: 'mrkdwn', text: '*Type:*\n' + eventType },
        { type: 'mrkdwn', text: '*Error:*\n' + error }
      ]
    },
    {
      type: 'context',
      elements: [
        { type: 'mrkdwn', text: ':rotating_light: This event requires manual intervention.' }
      ]
    }
  ];
}

function runAllSlackTests() {
  const results = {
    newMemberBlocks: testBlockKitNewMember(),
    paymentFailure: testBlockKitPaymentFailure(),
    mrrChart: testMRRTrendChart(),
    kpiReport: testKPIReportBlocks(),
    escalation: testEscalationBlocks()
  };

  const passed = Object.values(results).filter(v => v).length;
  const total = Object.keys(results).length;
  Logger.log('\n=== Slack Tests: ' + passed + '/' + total + ' passed ===');
  return results;
}
