export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

export function text(value, max = 500) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    fail(400, `Enter between 1 and ${max} characters.`);
  }
  return value.trim();
}

export function uuid(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)) {
    fail(400, 'Invalid result or message ID.');
  }
  return value.toLowerCase();
}

export function errorResponse(error) {
  if (error.status) return { status: error.status, error: error.message };
  if (error.type === 'entity.parse.failed') return { status: 400, error: 'Invalid JSON.' };
  if (error.type === 'entity.too.large') return { status: 413, error: 'Request too large.' };
  return { status: 503, error: 'Database unavailable. Please try again.' };
}

export function sameOrigin(request) {
  if (request.headers['sec-fetch-site'] === 'cross-site') return false;
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return ['http:', 'https:'].includes(url.protocol) && url.host === request.headers.host;
  } catch {
    return false;
  }
}
