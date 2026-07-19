function verifyStripeSignature(payload, signatureHeader) {
  const parts = signatureHeader.split(',').reduce((acc, part) => {
    const [key, value] = part.split('=');
    acc[key.trim()] = value;
    return acc;
  }, {});

  const timestamp = parts['t'];
  const signature = parts['v1'];

  if (!timestamp || !signature) {
    return false;
  }

  const tolerance = 300;
  const currentTime = Math.floor(Date.now() / 1000);
  if (Math.abs(currentTime - parseInt(timestamp)) > tolerance) {
    Logger.log('Webhook timestamp outside tolerance window');
    return false;
  }

  const signedPayload = timestamp + '.' + payload;
  const expectedSignature = computeHmacSha256(signedPayload, CONFIG.STRIPE.WEBHOOK_SECRET);

  return secureCompare(signature, expectedSignature);
}

function computeHmacSha256(message, secret) {
  const signature = Utilities.computeHmacSha256Signature(message, secret);
  return signature.map(byte => {
    const hex = (byte < 0 ? byte + 256 : byte).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

function secureCompare(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

function handleNewMember(session) {
  const customerID = session.customer;
  const email = session.customer_details.email;
  const name = session.customer_details.name || '';
  const plan = extractPlanFromSession(session);

  const member = {
    memberID: generateMemberID(),
    stripeCustomerID: customerID,
    name: name,
    email: email,
    plan: plan,
    status: 'active',
    joinDate: new Date().toISOString(),
    industry: '',
    interests: '',
    skills: '',
    stage: 'onboarding'
  };

  addMemberToSheet(member);

  triggerAIMatching(member);

  sendSlackNewMemberNotification(member);
}

function handleSubscriptionUpdate(subscription) {
  const customerID = subscription.customer;
  const newPlan = subscription.items.data[0].price.id;
  const status = subscription.status;

  const memberRow = findMemberByStripeID(customerID);
  if (!memberRow) {
    Logger.log('Member not found for customer: ' + customerID);
    return;
  }

  updateMemberField(memberRow, 'Plan', newPlan);
  updateMemberField(memberRow, 'Status', mapStripeStatus(status));
}

function handleCancellation(subscription) {
  const customerID = subscription.customer;

  const memberRow = findMemberByStripeID(customerID);
  if (!memberRow) {
    Logger.log('Member not found for cancellation: ' + customerID);
    return;
  }

  updateMemberField(memberRow, 'Status', 'cancelled');
  updateMemberField(memberRow, 'Stage', 'churned');

  sendSlackCancellationNotice(memberRow);
}

function handlePaymentFailure(invoice) {
  const customerID = invoice.customer;
  const amount = invoice.amount_due / 100;
  const attemptCount = invoice.attempt_count;

  const memberRow = findMemberByStripeID(customerID);

  sendSlackPaymentFailureAlert({
    customerID: customerID,
    email: memberRow ? getMemberEmail(memberRow) : 'unknown',
    amount: amount,
    attemptCount: attemptCount,
    nextAttempt: invoice.next_payment_attempt
  });

  if (memberRow) {
    updateMemberField(memberRow, 'Stage', 'payment_issue');
  }
}

function extractPlanFromSession(session) {
  if (session.line_items && session.line_items.data && session.line_items.data.length > 0) {
    return session.line_items.data[0].price.id;
  }
  return session.metadata ? session.metadata.plan || 'unknown' : 'unknown';
}

function mapStripeStatus(stripeStatus) {
  const statusMap = {
    'active': 'active',
    'past_due': 'past_due',
    'canceled': 'cancelled',
    'unpaid': 'suspended',
    'trialing': 'trial'
  };
  return statusMap[stripeStatus] || stripeStatus;
}

function generateMemberID() {
  return 'MEM-' + Utilities.getUuid().substring(0, 8).toUpperCase();
}

function isEventProcessed(eventID) {
  const cache = CacheService.getScriptCache();
  return cache.get('processed_' + eventID) !== null;
}

function markEventProcessed(eventID) {
  const cache = CacheService.getScriptCache();
  cache.put('processed_' + eventID, 'true', 86400);
}
