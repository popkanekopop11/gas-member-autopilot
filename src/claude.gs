function triggerAIMatching(newMember) {
  const allMembers = getActiveMembers();
  if (allMembers.length < 2) {
    Logger.log('Not enough members for matching');
    return;
  }

  const prompt = buildMatchingPrompt(newMember, allMembers);
  const response = callClaudeAPI(prompt);
  const parsed = parseMatchingResponse(response);

  saveMatchingResult(newMember, parsed);

  return parsed;
}

function callClaudeAPI(prompt, options) {
  const defaults = {
    model: CONFIG.CLAUDE.MODEL,
    maxTokens: CONFIG.CLAUDE.MAX_TOKENS,
    temperature: 0.3
  };
  const settings = Object.assign({}, defaults, options || {});

  const payload = {
    model: settings.model,
    max_tokens: settings.maxTokens,
    temperature: settings.temperature,
    messages: [
      { role: 'user', content: prompt }
    ]
  };

  const requestOptions = {
    method: 'post',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': CONFIG.CLAUDE.API_KEY,
      'anthropic-version': '2023-06-01'
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  const response = fetchWithBackoff(CONFIG.CLAUDE.API_BASE, requestOptions);
  const json = JSON.parse(response.getContentText());

  if (response.getResponseCode() !== 200) {
    throw new Error('Claude API error: ' + (json.error ? json.error.message : 'Unknown'));
  }

  return json.content[0].text;
}

function buildMatchingPrompt(targetMember, allMembers) {
  const otherMembers = allMembers.filter(m => m.memberID !== targetMember.memberID);

  const memberProfiles = otherMembers.map(m => {
    return [
      'ID: ' + m.memberID,
      'Name: ' + m.name,
      'Industry: ' + (m.industry || 'Not specified'),
      'Interests: ' + (m.interests || 'Not specified'),
      'Skills: ' + (m.skills || 'Not specified'),
      'Plan: ' + m.plan
    ].join('\n');
  }).join('\n---\n');

  return [
    'You are a community matching advisor. Analyze member profiles and recommend the best connections.',
    '',
    '## New Member Profile',
    'Name: ' + targetMember.name,
    'Industry: ' + (targetMember.industry || 'Not specified'),
    'Interests: ' + (targetMember.interests || 'Not specified'),
    'Skills: ' + (targetMember.skills || 'Not specified'),
    '',
    '## Existing Members',
    memberProfiles,
    '',
    '## Task',
    'Recommend up to 5 members who would benefit from connecting with the new member.',
    'For each recommendation, explain the potential synergy in one sentence.',
    '',
    '## Output Format (JSON)',
    '{',
    '  "recommendations": [',
    '    { "memberID": "...", "name": "...", "reason": "..." }',
    '  ]',
    '}'
  ].join('\n');
}

function parseMatchingResponse(responseText) {
  const jsonMatch = responseText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Failed to parse matching response as JSON');
  }

  const parsed = JSON.parse(jsonMatch[0]);
  if (!parsed.recommendations || !Array.isArray(parsed.recommendations)) {
    throw new Error('Invalid matching response structure');
  }

  return parsed;
}

function saveMatchingResult(member, matchingResult) {
  const sheet = getSheet(CONFIG.SHEETS.MATCHING);
  const recommendedSummary = matchingResult.recommendations
    .map(r => r.name + ' (' + r.reason + ')')
    .join(' | ');

  sheet.appendRow([
    new Date().toISOString(),
    member.memberID,
    member.name,
    recommendedSummary,
    JSON.stringify(matchingResult),
    ''
  ]);
}

function generateWeeklyMatchingReport() {
  const members = getActiveMembers();
  const recentMembers = members.filter(m => {
    const joinDate = new Date(m.joinDate);
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    return joinDate >= weekAgo;
  });

  recentMembers.forEach(member => {
    try {
      triggerAIMatching(member);
    } catch (e) {
      Logger.log('Matching failed for ' + member.memberID + ': ' + e.message);
    }
  });
}

function fetchWithBackoff(url, options, attempt) {
  attempt = attempt || 1;
  const maxAttempts = CONFIG.RETRY.MAX_ATTEMPTS;

  try {
    const response = UrlFetchApp.fetch(url, options);
    const code = response.getResponseCode();

    if (code === 429 || code >= 500) {
      if (attempt >= maxAttempts) return response;
      const delay = CONFIG.RETRY.BASE_DELAY_MS * Math.pow(CONFIG.RETRY.BACKOFF_MULTIPLIER, attempt - 1);
      Utilities.sleep(delay);
      return fetchWithBackoff(url, options, attempt + 1);
    }

    return response;
  } catch (e) {
    if (attempt >= maxAttempts) throw e;
    const delay = CONFIG.RETRY.BASE_DELAY_MS * Math.pow(CONFIG.RETRY.BACKOFF_MULTIPLIER, attempt - 1);
    Utilities.sleep(delay);
    return fetchWithBackoff(url, options, attempt + 1);
  }
}
