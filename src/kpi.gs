function calculateDailyKPI() {
  const members = getAllMembers();
  const activeMembers = members.filter(m => m.status === 'active');
  const today = new Date();
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);

  const newThisWeek = getMembersJoinedAfter(weekAgo).length;
  const churnedThisWeek = getMembersCancelledAfter(weekAgo).length;

  const mrr = calculateMRR(activeMembers);
  const totalActive = activeMembers.length;
  const churnRate = totalActive > 0 ? (churnedThisWeek / totalActive) * 100 : 0;
  const ltv = churnRate > 0 ? (mrr / totalActive) / (churnRate / 100) : 0;

  const kpiRow = [
    today.toISOString().split('T')[0],
    totalActive,
    newThisWeek,
    churnedThisWeek,
    mrr,
    churnRate,
    ltv
  ];

  const sheet = getSheet(CONFIG.SHEETS.KPI);
  sheet.appendRow(kpiRow);

  return {
    date: kpiRow[0],
    totalMembers: totalActive,
    newThisWeek: newThisWeek,
    churnedThisWeek: churnedThisWeek,
    mrr: mrr,
    churnRate: churnRate,
    ltv: ltv
  };
}

function calculateMRR(activeMembers) {
  const planPrices = getPlanPrices();
  let mrr = 0;

  activeMembers.forEach(member => {
    const price = planPrices[member.plan];
    if (price) {
      mrr += price;
    }
  });

  return mrr;
}

function getPlanPrices() {
  return {
    'price_basic_monthly': 2980,
    'price_standard_monthly': 9800,
    'price_premium_monthly': 29800,
    'price_enterprise_monthly': 98000
  };
}

function generateKPISummary() {
  const sheet = getSheet(CONFIG.SHEETS.KPI);
  const data = sheet.getDataRange().getValues();

  if (data.length < 2) {
    return { message: 'No KPI data available yet' };
  }

  const latest = data[data.length - 1];
  const mrrHistory = data.slice(Math.max(1, data.length - 4)).map(row => row[4]);

  return {
    date: latest[0],
    totalMembers: latest[1],
    newThisWeek: latest[2],
    churnedThisWeek: latest[3],
    mrr: latest[4],
    churnRate: latest[5],
    ltv: latest[6],
    mrrHistory: mrrHistory
  };
}

function runWeeklyKPIReport() {
  const kpi = calculateDailyKPI();
  const summary = generateKPISummary();
  sendSlackKPIReport(summary);
}

function setupTriggers() {
  deleteExistingTriggers();

  ScriptApp.newTrigger('calculateDailyKPI')
    .timeBased()
    .everyDays(1)
    .atHour(1)
    .create();

  ScriptApp.newTrigger('runWeeklyKPIReport')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(9)
    .create();

  ScriptApp.newTrigger('processRetryQueue')
    .timeBased()
    .everyMinutes(5)
    .create();

  ScriptApp.newTrigger('generateWeeklyMatchingReport')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.WEDNESDAY)
    .atHour(10)
    .create();
}

function deleteExistingTriggers() {
  ScriptApp.getProjectTriggers().forEach(trigger => {
    ScriptApp.deleteTrigger(trigger);
  });
}
