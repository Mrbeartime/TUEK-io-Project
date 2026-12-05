'use strict';

window.TuekAPI = async function (path, options = {}) {
  const headers = { ...(options.headers || {}) };
  let body = options.body;
  const isBinary = body instanceof Blob || body instanceof ArrayBuffer || ArrayBuffer.isView(body) || body instanceof FormData;
  if (body !== undefined && !isBinary) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
    body = JSON.stringify(body);
  }
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers,
    body
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('The server returned an invalid response. Please try again.');
  }
  if (!response.ok) throw Object.assign(new Error(data.error || 'Request failed.'), { status: response.status });
  return data;
};

window.TuekAccountError = null;
window.TuekAccount = window.TuekAPI('/api/auth/me').catch(error => {
  window.TuekAccountError = error.status === 401 ? null : error.message;
  return null;
});

window.TuekUpdateAccount = function (user) {
  if (!user) return;
  document.querySelectorAll('[data-profile-name]').forEach(element => { element.textContent = user.name; });
  document.querySelectorAll('.account-nav').forEach(navigation => {
    navigation.querySelectorAll('a[href="sign-in.html"], a[href="sign-up.html"]').forEach(link => link.remove());
    let account = navigation.querySelector('.account-name');
    if (!account) {
      account = document.createElement('a');
      account.className = 'account-name';
      account.href = 'profile.html';
      navigation.prepend(account);
    }
    account.textContent = user.name;
    account.href = 'profile.html';
    account.setAttribute('aria-label', 'My profile: ' + user.name);
    const online = navigation.querySelector('.online');
    if (online) online.remove();
    let signOut = navigation.querySelector('[data-sign-out]');
    if (!signOut) {
      signOut = document.createElement('button');
      signOut.className = 'pill';
      signOut.type = 'button';
      signOut.dataset.signOut = '';
      signOut.textContent = 'Sign out';
      navigation.append(signOut);
      signOut.addEventListener('click', async () => {
        signOut.disabled = true;
        try {
          await window.TuekAPI('/api/auth/logout', { method: 'POST' });
          window.location.href = 'index.html';
        } catch (error) {
          signOut.disabled = false;
          const status = document.querySelector('.profile-status, .form-status');
          if (status) {
            status.hidden = false;
            status.textContent = error.message;
          }
        }
      });
    }
  });
  document.querySelectorAll('.account-nav .profile-link img, .profile-avatar, .edit-avatar, .chat-composer > .avatar').forEach(image => {
    if (user.avatarUrl) {
      image.onerror = () => {
        if (image.classList.contains('profile-avatar')) image.src = 'assets/avatar-profile.svg';
        else if (image.classList.contains('edit-avatar')) image.src = 'assets/avatar-edit.svg';
        else if (image.closest('.chat-composer')) image.src = 'assets/avatar-chat.svg';
        else image.src = 'assets/nav-profile.svg';
      };
      image.src = user.avatarUrl + (user.avatarUrl.includes('?') ? '&' : '?') + 'v=' + Date.now();
    }
  });
};

window.TuekAccount.then(user => {
  if (user) window.TuekUpdateAccount(user);
  if (!document.body.classList.contains('page-profile')) return;
  if (!user) {
    if (window.TuekAccountError) {
      const status = document.querySelector('.profile-status');
      if (status) status.textContent = window.TuekAccountError;
      return;
    }
    window.location.replace('sign-in.html?next=profile.html');
    return;
  }
  window.TuekAPI('/api/runs').then(result => {
    const values = document.querySelectorAll('.statistics article strong');
    if (values[0]) values[0].textContent = String(result.best).padStart(3, '0');
    if (values[1]) values[1].textContent = String(result.games);
    if (values[2]) values[2].textContent = String(result.floors);
  }).catch(error => {
    const status = document.querySelector('.profile-status');
    if (status) status.textContent = error.message;
  });
});
