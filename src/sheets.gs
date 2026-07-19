function addMemberToSheet(member) {
  const sheet = getSheet(CONFIG.SHEETS.MEMBERS);
  sheet.appendRow([
    member.memberID,
    member.stripeCustomerID,
    member.name,
    member.email,
    member.plan,
    member.status,
    member.joinDate,
    member.industry,
    member.interests,
    member.skills,
    member.stage
  ]);
}

function findMemberByStripeID(stripeCustomerID) {
  const sheet = getSheet(CONFIG.SHEETS.MEMBERS);
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][1] === stripeCustomerID) {
      return data[i];
    }
  }
  return null;
}

function findMemberRowIndex(stripeCustomerID) {
  const sheet = getSheet(CONFIG.SHEETS.MEMBERS);
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][1] === stripeCustomerID) {
      return i + 1;
    }
  }
  return -1;
}

function updateMemberField(memberRow, fieldName, value) {
  const sheet = getSheet(CONFIG.SHEETS.MEMBERS);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const colIndex = headers.indexOf(fieldName);

  if (colIndex === -1) {
    Logger.log('Field not found: ' + fieldName);
    return;
  }

  const stripeID = memberRow[1];
  const rowIndex = findMemberRowIndex(stripeID);

  if (rowIndex === -1) {
    Logger.log('Member row not found for update');
    return;
  }

  sheet.getRange(rowIndex, colIndex + 1).setValue(value);
}

function getMemberEmail(memberRow) {
  return memberRow[3];
}

function getActiveMembers() {
  const sheet = getSheet(CONFIG.SHEETS.MEMBERS);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];

  return data.slice(1)
    .filter(row => row[5] === 'active')
    .map(row => {
      const member = {};
      headers.forEach((header, i) => {
        member[header.charAt(0).toLowerCase() + header.slice(1)] = row[i];
      });
      return member;
    });
}

function getAllMembers() {
  const sheet = getSheet(CONFIG.SHEETS.MEMBERS);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];

  return data.slice(1).map(row => {
    const member = {};
    headers.forEach((header, i) => {
      member[header.charAt(0).toLowerCase() + header.slice(1)] = row[i];
    });
    return member;
  });
}

function logEvent(event) {
  const sheet = getSheet(CONFIG.SHEETS.EVENT_LOG);
  sheet.appendRow([
    new Date().toISOString(),
    event.id,
    event.type,
    event.data.object.customer || '',
    JSON.stringify(event.data.object).substring(0, 5000),
    new Date().toISOString()
  ]);
}

function getMemberCountByStatus() {
  const sheet = getSheet(CONFIG.SHEETS.MEMBERS);
  const data = sheet.getDataRange().getValues();

  const counts = { active: 0, cancelled: 0, past_due: 0, suspended: 0, trial: 0 };
  for (let i = 1; i < data.length; i++) {
    const status = data[i][5];
    if (counts.hasOwnProperty(status)) {
      counts[status]++;
    }
  }
  return counts;
}

function getMembersJoinedAfter(date) {
  const sheet = getSheet(CONFIG.SHEETS.MEMBERS);
  const data = sheet.getDataRange().getValues();

  return data.slice(1).filter(row => {
    const joinDate = new Date(row[6]);
    return joinDate >= date;
  });
}

function getMembersCancelledAfter(date) {
  const sheet = getSheet(CONFIG.SHEETS.MEMBERS);
  const data = sheet.getDataRange().getValues();

  return data.slice(1).filter(row => {
    return row[5] === 'cancelled' && new Date(row[6]) >= date;
  });
}
