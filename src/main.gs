function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (err) {
    return buildResponse(503, { error: 'Service temporarily unavailable' });
  }

  try {
    const payload = e.postData.contents;
    const headers = e.parameter;

    const signature = headers['stripe-signature'] || e.parameter['Stripe-Signature'];
    if (!signature) {
      return buildResponse(401, { error: 'Missing Stripe-Signature header' });
    }

    if (!verifyStripeSignature(payload, signature)) {
      return buildResponse(401, { error: 'Invalid signature' });
    }

    const event = JSON.parse(payload);

    if (isEventProcessed(event.id)) {
      return buildResponse(200, { message: 'Event already processed', idempotent: true });
    }

    logEvent(event);
    routeEvent(event);
    markEventProcessed(event.id);

    return buildResponse(200, { received: true, event_id: event.id });
  } catch (error) {
    handleProcessingError(error, e);
    return buildResponse(500, { error: 'Internal processing error' });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  const action = e.parameter.action;

  switch (action) {
    case 'health':
      return buildResponse(200, {
        status: 'ok',
        timestamp: new Date().toISOString(),
        version: '1.0.0'
      });
    case 'kpi':
      return buildResponse(200, generateKPISummary());
    default:
      return buildResponse(200, { message: 'AI Member Management Auto-Pilot v1.0.0' });
  }
}

function routeEvent(event) {
  switch (event.type) {
    case 'checkout.session.completed':
      handleNewMember(event.data.object);
      break;
    case 'customer.subscription.updated':
      handleSubscriptionUpdate(event.data.object);
      break;
    case 'customer.subscription.deleted':
      handleCancellation(event.data.object);
      break;
    case 'invoice.payment_failed':
      handlePaymentFailure(event.data.object);
      break;
    default:
      Logger.log('Unhandled event type: ' + event.type);
  }
}

function buildResponse(statusCode, body) {
  return ContentService
    .createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
}

function handleProcessingError(error, originalEvent) {
  Logger.log('Processing error: ' + error.message);
  try {
    const payload = originalEvent.postData ? originalEvent.postData.contents : '';
    const event = payload ? JSON.parse(payload) : {};
    enqueueRetry(event.id || 'unknown', event.type || 'unknown', error.message);
  } catch (e) {
    Logger.log('Failed to enqueue retry: ' + e.message);
  }
}
