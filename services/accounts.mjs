import { fail } from './common.mjs';

function account(user) {
  if (!user || !['string', 'number'].includes(typeof user.id) || !String(user.id).trim() || String(user.id).length > 191 || typeof user.name !== 'string' || !user.name.trim() || user.name.length > 191) {
    fail(503, 'The account service returned an invalid user.');
  }
  const result = { id: String(user.id), name: user.name.trim() };
  if (typeof user.avatarUrl === 'string' && user.avatarUrl.startsWith('/api/auth/avatar/')) result.avatarUrl = user.avatarUrl;
  return result;
}

function authUrl(path) {
  return (process.env.AUTH_URL || 'http://127.0.0.1:' + (process.env.AUTH_PORT || 3001)) + path;
}

export async function currentUser(request) {
  const local = request.session?.user || request.user;
  if (local) return account(local);
  if (!request.headers.cookie) return null;
  let response;
  try {
    response = await fetch(authUrl('/api/auth/me'), {
      headers: { cookie: request.headers.cookie },
      signal: AbortSignal.timeout(3000),
      redirect: 'manual'
    });
  } catch {
    fail(503, 'Account service unavailable. Please try again.');
  }
  if (response.status === 401) return null;
  if (!response.ok) fail(503, 'Account service unavailable. Please try again.');
  let user;
  try {
    user = await response.json();
  } catch {
    fail(503, 'The account service returned an invalid response.');
  }
  return account(user);
}

export async function requireUser(request) {
  const user = await currentUser(request);
  if (!user) fail(401, 'Please sign in first.');
  return user;
}

export async function publicViewer(request) {
  try {
    return { user: await currentUser(request), warning: null };
  } catch (error) {
    return { user: null, warning: error.message };
  }
}
