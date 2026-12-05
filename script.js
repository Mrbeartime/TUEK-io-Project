'use strict';
let profileUser = null;
let pendingAvatarFile = null;
let pendingAvatarUrl = null;
window.TuekAccount.then(user => { profileUser = user; });
const menuToggle = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#site-nav');
function closeMenu() {
  menuToggle.setAttribute('aria-expanded', 'false');
  navigation.classList.remove('is-open');
}
menuToggle.addEventListener('click', () => {
  const open = menuToggle.getAttribute('aria-expanded') !== 'true';
  menuToggle.setAttribute('aria-expanded', String(open));
  navigation.classList.toggle('is-open', open);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    closeMenu(); menuToggle.focus();
  }
});
matchMedia('(min-width: 640px)').addEventListener('change', closeMenu);

document.querySelectorAll('.password-toggle').forEach(button => button.addEventListener('click', () => {
  const input = document.getElementById(button.getAttribute('aria-controls'));
  const visible = input.type === 'password'; input.type = visible ? 'text' : 'password';
  button.setAttribute('aria-pressed', String(visible)); button.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
}));
const authForm = document.querySelector('#auth-form');
if (authForm) {
  const confirm = authForm.elements['confirm-password'];
  if (confirm) {
    const validateConfirmation = () => confirm.setCustomValidity(confirm.value && confirm.value !== authForm.elements.password.value ? 'Passwords must match.' : '');
    confirm.addEventListener('input', validateConfirmation);
    authForm.elements.password.addEventListener('input', validateConfirmation);
    authForm.elements.password.setAttribute('aria-describedby', 'password-help');
  }
  authForm.addEventListener('submit', handleAuthSubmit);
}
async function handleAuthSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const status = form.querySelector('.form-status');
  const submit = form.querySelector('[type="submit"]');
  status.hidden = false;
  status.textContent = 'Please wait…';
  submit.disabled = true;
  try {
    let result;
    if (form.dataset.mode === 'signup') {
      result = await window.TuekAPI('/api/auth/register', {
        method: 'POST',
        body: {
          nickname: form.elements.username.value.trim(),
          email: form.elements.email.value.trim(),
          password: form.elements.password.value
        }
      });
    } else {
      result = await window.TuekAPI('/api/auth/login', {
        method: 'POST',
        body: {
          identity: form.elements.identity.value.trim(),
          password: form.elements.password.value,
          remember: form.elements.remember.checked
        }
      });
    }
    window.TuekAccount = Promise.resolve(result.user);
    window.TuekUpdateAccount(result.user);
    const requested = new URLSearchParams(location.search).get('next');
    const destination = ['index.html', 'profile.html', 'leaderboard.html'].includes(requested)
      ? requested
      : (form.dataset.mode === 'signup' ? 'profile.html' : 'index.html');
    location.href = destination;
  } catch (error) {
    status.textContent = error.message;
    form.querySelectorAll('input[type="password"]').forEach(input => { input.value = ''; });
    if (form.elements.password) form.elements.password.focus();
  } finally {
    submit.disabled = false;
  }
}

const profileDialog = document.querySelector('#profile-dialog');
if (profileDialog) {
  const nickname = document.querySelector('#nickname');
  const fileInput = document.querySelector('#avatar-upload');
  const preview = profileDialog.querySelector('.edit-avatar');
  document.querySelector('#open-profile').addEventListener('click', () => {
    if (!profileUser) return;
    nickname.value = profileUser.name; nickname.setCustomValidity(''); fileInput.value = '';
    pendingAvatarFile = null;
    preview.src = profileUser.avatarUrl || 'assets/avatar-edit.svg';
    preview.classList.toggle('custom-avatar', !!profileUser.avatarUrl);
    document.querySelector('.upload-status').textContent = '';
    profileDialog.showModal(); nickname.focus();
  });
  document.querySelector('.dialog-close').addEventListener('click', () => profileDialog.close());
  profileDialog.addEventListener('click', event => { if (event.target === profileDialog) {
    const rect = profileDialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) profileDialog.close();
  }});
  profileDialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const controls = [...profileDialog.querySelectorAll('button, input, [href], [tabindex]')]
      .filter(element => !element.disabled && element.tabIndex >= 0);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  });
  profileDialog.addEventListener('close', () => {
    if (pendingAvatarUrl) URL.revokeObjectURL(pendingAvatarUrl);
    pendingAvatarUrl = null; pendingAvatarFile = null; document.querySelector('#open-profile').focus();
  });
  nickname.addEventListener('input', () => nickname.setCustomValidity(''));
  fileInput.addEventListener('change', handleAvatarPreview);
  document.querySelector('#profile-form').addEventListener('submit', handleProfileSubmit);
}
function handleAvatarPreview(event) {
  const file = event.target.files[0]; if (!file) return;
  const status = document.querySelector('.upload-status');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    if (pendingAvatarUrl) URL.revokeObjectURL(pendingAvatarUrl);
    pendingAvatarUrl = null;
    pendingAvatarFile = null;
    const preview = profileDialog.querySelector('.edit-avatar');
    preview.src = profileUser?.avatarUrl || 'assets/avatar-edit.svg';
    preview.classList.toggle('custom-avatar', !!profileUser?.avatarUrl);
    status.textContent = 'Choose a PNG, JPG, or WebP image smaller than 5 MB.'; event.target.value = ''; return;
  }
  if (pendingAvatarUrl) URL.revokeObjectURL(pendingAvatarUrl);
  pendingAvatarUrl = URL.createObjectURL(file);
  pendingAvatarFile = file;
  const preview = profileDialog.querySelector('.edit-avatar');
  preview.onerror = () => {
    URL.revokeObjectURL(pendingAvatarUrl); pendingAvatarUrl = null;
    pendingAvatarFile = null;
    preview.src = profileUser?.avatarUrl || 'assets/avatar-edit.svg';
    preview.classList.toggle('custom-avatar', !!profileUser?.avatarUrl);
    status.textContent = 'This image could not be opened. Choose another image.';
  };
  preview.src = pendingAvatarUrl; preview.classList.add('custom-avatar');
  status.textContent = 'Image ready to upload when you save.';
}
async function handleProfileSubmit(event) {
  event.preventDefault();
  const nickname = document.querySelector('#nickname');
  const status = document.querySelector('.upload-status');
  const submit = event.currentTarget.querySelector('[type="submit"]');
  submit.disabled = true;
  status.textContent = 'Saving profile…';
  try {
    const result = await window.TuekAPI('/api/auth/profile', {
      method: 'PATCH',
      body: { nickname: nickname.value.trim() }
    });
    profileUser = result.user;
    window.TuekAccount = Promise.resolve(profileUser);
    window.TuekUpdateAccount(profileUser);
    if (pendingAvatarFile) {
      await window.TuekAPI('/api/auth/avatar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: pendingAvatarFile
      });
      profileUser.avatarUrl += '?v=' + Date.now();
      window.TuekAccount = Promise.resolve(profileUser);
      window.TuekUpdateAccount(profileUser);
    }
    document.querySelector('.profile-status').textContent = 'Profile updated.';
    status.textContent = '';
    profileDialog.close();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
}
