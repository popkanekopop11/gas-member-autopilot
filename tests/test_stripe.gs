function testVerifyStripeSignature() {
  const payload = '{"id":"evt_test_123","type":"checkout.session.completed"}';
  const secret = 'whsec_test_secret';
  const timestamp = Math.floor(Date.now() / 1000).toString();

  const signedPayload = timestamp + '.' + payload;
  const expectedSig = computeHmacSha256(signedPayload, secret);
  const header = 't=' + timestamp + ',v1=' + expectedSig;

  PropertiesService.getScriptProperties().setProperty('STRIPE_WEBHOOK_SECRET', secret);

  const result = verifyStripeSignature(payload, header);
  Logger.log('Signature verification: ' + (result ? 'PASS' : 'FAIL'));
  return result;
}

function testExpiredSignature() {
  const payload = '{"id":"evt_test_456"}';
  const secret = 'whsec_test_secret';
  const expiredTimestamp = (Math.floor(Date.now() / 1000) - 600).toString();

  const signedPayload = expiredTimestamp + '.' + payload;
  const sig = computeHmacSha256(signedPayload, secret);
  const header = 't=' + expiredTimestamp + ',v1=' + sig;

  PropertiesService.getScriptProperties().setProperty('STRIPE_WEBHOOK_SECRET', secret);

  const result = verifyStripeSignature(payload, header);
  Logger.log('Expired signature rejected: ' + (!result ? 'PASS' : 'FAIL'));
  return !result;
}

function testIdempotency() {
  const eventID = 'evt_idempotency_test_' + Date.now();

  const firstCheck = isEventProcessed(eventID);
  Logger.log('First check (should be false): ' + (!firstCheck ? 'PASS' : 'FAIL'));

  markEventProcessed(eventID);

  const secondCheck = isEventProcessed(eventID);
  Logger.log('Second check (should be true): ' + (secondCheck ? 'PASS' : 'FAIL'));

  return !firstCheck && secondCheck;
}

function testNewMemberFlow() {
  const mockSession = {
    customer: 'cus_test_' + Date.now(),
    customer_details: {
      email: 'test@example.com',
      name: 'Test Member'
    },
    metadata: { plan: 'price_standard_monthly' }
  };

  handleNewMember(mockSession);

  const found = findMemberByStripeID(mockSession.customer);
  const success = found !== null && found[3] === 'test@example.com';
  Logger.log('New member flow: ' + (success ? 'PASS' : 'FAIL'));
  return success;
}

function testSubscriptionUpdate() {
  const customerID = 'cus_update_test_' + Date.now();

  const member = {
    memberID: generateMemberID(),
    stripeCustomerID: customerID,
    name: 'Update Test',
    email: 'update@example.com',
    plan: 'price_basic_monthly',
    status: 'active',
    joinDate: new Date().toISOString(),
    industry: 'Tech',
    interests: 'AI',
    skills: 'Engineering',
    stage: 'active'
  };
  addMemberToSheet(member);

  const mockSubscription = {
    customer: customerID,
    status: 'active',
    items: { data: [{ price: { id: 'price_premium_monthly' } }] }
  };
  handleSubscriptionUpdate(mockSubscription);

  const updated = findMemberByStripeID(customerID);
  const success = updated[4] === 'price_premium_monthly';
  Logger.log('Subscription update: ' + (success ? 'PASS' : 'FAIL'));
  return success;
}

function testCancellationFlow() {
  const customerID = 'cus_cancel_test_' + Date.now();

  const member = {
    memberID: generateMemberID(),
    stripeCustomerID: customerID,
    name: 'Cancel Test',
    email: 'cancel@example.com',
    plan: 'price_standard_monthly',
    status: 'active',
    joinDate: new Date().toISOString(),
    industry: '',
    interests: '',
    skills: '',
    stage: 'active'
  };
  addMemberToSheet(member);

  handleCancellation({ customer: customerID });

  const updated = findMemberByStripeID(customerID);
  const success = updated[5] === 'cancelled' && updated[10] === 'churned';
  Logger.log('Cancellation flow: ' + (success ? 'PASS' : 'FAIL'));
  return success;
}

function runAllStripeTests() {
  const results = {
    signatureVerification: testVerifyStripeSignature(),
    expiredSignature: testExpiredSignature(),
    idempotency: testIdempotency(),
    newMemberFlow: testNewMemberFlow(),
    subscriptionUpdate: testSubscriptionUpdate(),
    cancellationFlow: testCancellationFlow()
  };

  const passed = Object.values(results).filter(v => v).length;
  const total = Object.keys(results).length;
  Logger.log('\n=== Stripe Tests: ' + passed + '/' + total + ' passed ===');
  return results;
}
