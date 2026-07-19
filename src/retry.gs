function enqueueRetry(eventID, eventType, errorMessage) {
  const sheet = getSheet(CONFIG.SHEETS.ERROR_LOG);
  const nextRetryAt = new Date(Date.now() + CONFIG.RETRY.BASE_DELAY_MS);

  sheet.appendRow([
    new Date().toISOString(),
    eventID,
    eventType,
    errorMessage,
    1,
    nextRetryAt.toISOString(),
    'pending'
  ]);
}

function processRetryQueue() {
  const sheet = getSheet(CONFIG.SHEETS.ERROR_LOG);
  const data = sheet.getDataRange().getValues();
  const now = new Date();

  for (let i = 1; i < data.length; i++) {
    const status = data[i][6];
    if (status !== 'pending') continue;

    const nextRetryAt = new Date(data[i][5]);
    if (now < nextRetryAt) continue;

    const eventID = data[i][1];
    const eventType = data[i][2];
    const attempts = data[i][4];

    if (attempts >= CONFIG.RETRY.MAX_ATTEMPTS) {
      sheet.getRange(i + 1, 7).setValue('exhausted');
      escalateToSlack(eventID, eventType, data[i][3]);
      continue;
    }

    try {
      const event = reconstructEvent(eventID);
      if (event) {
        routeEvent(event);
        sheet.getRange(i + 1, 7).setValue('resolved');
      } else {
        markRetryFailed(sheet, i + 1, attempts);
      }
    } catch (e) {
      markRetryFailed(sheet, i + 1, attempts);
      Logger.log('Retry failed for ' + eventID + ': ' + e.message);
    }
  }
}

function markRetryFailed(sheet, rowIndex, currentAttempts) {
  const newAttempts = currentAttempts + 1;
  const delay = CONFIG.RETRY.BASE_DELAY_MS * Math.pow(CONFIG.RETRY.BACKOFF_MULTIPLIER, newAttempts - 1);
  const nextRetryAt = new Date(Date.now() + delay);

  sheet.getRange(rowIndex, 5).setValue(newAttempts);
  sheet.getRange(rowIndex, 6).setValue(nextRetryAt.toISOString());

  if (newAttempts >= CONFIG.RETRY.MAX_ATTEMPTS) {
    sheet.getRange(rowIndex, 7).setValue('exhausted');
  }
}

function reconstructEvent(eventID) {
  const logSheet = getSheet(CONFIG.SHEETS.EVENT_LOG);
  const data = logSheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][1] === eventID) {
      const payload = data[i][4];
      try {
        return {
          id: eventID,
          type: data[i][2],
          data: { object: JSON.parse(payload) }
        };
      } catch (e) {
        return null;
      }
    }
  }
  return null;
}

function escalateToSlack(eventID, eventType, errorMessage) {
  const blocks = [
    {
      type: 'header',
      text: { type: 'plain_text', text: 'Retry Exhausted - Manual Action Required' }
    },
    {
      type: 'section',
      fields: [
        { type: 'mrkdwn', text: '*Event ID:*\n' + eventID },
        { type: 'mrkdwn', text: '*Type:*\n' + eventType },
        { type: 'mrkdwn', text: '*Error:*\n' + errorMessage },
        { type: 'mrkdwn', text: '*Attempts:*\n' + CONFIG.RETRY.MAX_ATTEMPTS + ' (max reached)' }
      ]
    },
    {
      type: 'context',
      elements: [
        { type: 'mrkdwn', text: ':rotating_light: This event requires manual intervention in the Stripe Dashboard.' }
      ]
    }
  ];

  sendSlackMessage(
    CONFIG.SLACK.CHANNELS.ALERTS,
    blocks,
    'ESCALATION: Event ' + eventID + ' failed after ' + CONFIG.RETRY.MAX_ATTEMPTS + ' retries'
  );
}

function getRetryQueueStatus() {
  const sheet = getSheet(CONFIG.SHEETS.ERROR_LOG);
  const data = sheet.getDataRange().getValues();

  const stats = { pending: 0, resolved: 0, exhausted: 0 };
  for (let i = 1; i < data.length; i++) {
    const status = data[i][6];
    if (stats.hasOwnProperty(status)) {
      stats[status]++;
    }
  }
  return stats;
}
