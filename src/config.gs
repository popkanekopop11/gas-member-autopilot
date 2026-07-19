const CONFIG = {
  STRIPE: {
    WEBHOOK_SECRET: PropertiesService.getScriptProperties().getProperty('STRIPE_WEBHOOK_SECRET'),
    API_KEY: PropertiesService.getScriptProperties().getProperty('STRIPE_API_KEY'),
    API_BASE: 'https://api.stripe.com/v1'
  },
  CLAUDE: {
    API_KEY: PropertiesService.getScriptProperties().getProperty('CLAUDE_API_KEY'),
    API_BASE: 'https://api.anthropic.com/v1/messages',
    MODEL: 'claude-sonnet-4-20250514',
    MAX_TOKENS: 2048
  },
  SLACK: {
    WEBHOOK_URL: PropertiesService.getScriptProperties().getProperty('SLACK_WEBHOOK_URL'),
    BOT_TOKEN: PropertiesService.getScriptProperties().getProperty('SLACK_BOT_TOKEN'),
    CHANNELS: {
      NOTIFICATIONS: '#member-notifications',
      ALERTS: '#admin-alerts',
      KPI: '#weekly-kpi'
    }
  },
  SHEETS: {
    MEMBERS: 'Members',
    EVENT_LOG: 'EventLog',
    ERROR_LOG: 'ErrorLog',
    KPI: 'KPI',
    MATCHING: 'MatchingResults'
  },
  RETRY: {
    MAX_ATTEMPTS: 3,
    BASE_DELAY_MS: 1000,
    BACKOFF_MULTIPLIER: 2
  }
};

function getSpreadsheet() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet(name) {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    initializeSheetHeaders(sheet, name);
  }
  return sheet;
}

function initializeSheetHeaders(sheet, name) {
  const headers = {
    [CONFIG.SHEETS.MEMBERS]: [
      'MemberID', 'StripeCustomerID', 'Name', 'Email', 'Plan',
      'Status', 'JoinDate', 'Industry', 'Interests', 'Skills', 'Stage'
    ],
    [CONFIG.SHEETS.EVENT_LOG]: [
      'Timestamp', 'EventID', 'EventType', 'CustomerID', 'Payload', 'ProcessedAt'
    ],
    [CONFIG.SHEETS.ERROR_LOG]: [
      'Timestamp', 'EventID', 'EventType', 'Error', 'Attempts', 'NextRetryAt', 'Status'
    ],
    [CONFIG.SHEETS.KPI]: [
      'Date', 'TotalMembers', 'NewMembers', 'Churned', 'MRR', 'ChurnRate', 'LTV'
    ],
    [CONFIG.SHEETS.MATCHING]: [
      'Timestamp', 'MemberID', 'MemberName', 'RecommendedMembers', 'Reasoning', 'NotifiedAt'
    ]
  };

  if (headers[name]) {
    sheet.getRange(1, 1, 1, headers[name].length).setValues([headers[name]]);
    sheet.setFrozenRows(1);
  }
}
