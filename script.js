'use strict';
const profile = { name: 'user1', avatarUrl: null };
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
function handleAuthSubmit(event) {
  event.preventDefault();
  const status = event.currentTarget.querySelector('.form-status');
  status.hidden = false;
  status.textContent = event.currentTarget.dataset.mode === 'signup'
    ? 'Demo only: your form is valid. No account has been created or information sent.'
    : 'Demo only: your form is valid. No sign-in request has been sent.';
  event.currentTarget.querySelectorAll('input[type="password"], input[autocomplete="new-password"], input[autocomplete="current-password"]').forEach(input => { input.value = ''; });
}

const profileDialog = document.querySelector('#profile-dialog');
let pendingAvatarUrl = null;
if (profileDialog) {
  const nickname = document.querySelector('#nickname');
  const fileInput = document.querySelector('#avatar-upload');
  const preview = profileDialog.querySelector('.edit-avatar');
  document.querySelector('#open-profile').addEventListener('click', () => {
    nickname.value = profile.name; nickname.setCustomValidity(''); fileInput.value = '';
    preview.src = profile.avatarUrl || 'assets/avatar-edit.svg';
    preview.classList.toggle('custom-avatar', !!profile.avatarUrl);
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
    pendingAvatarUrl = null; document.querySelector('#open-profile').focus();
  });
  nickname.addEventListener('input', () => nickname.setCustomValidity(''));
  fileInput.addEventListener('change', handleAvatarPreview);
  document.querySelector('#profile-form').addEventListener('submit', handleProfileSubmit);
}
function handleAvatarPreview(event) {
  const file = event.target.files[0]; if (!file) return;
  const status = document.querySelector('.upload-status');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    status.textContent = 'Choose a PNG, JPG, or WebP image smaller than 5 MB.'; event.target.value = ''; return;
  }
  if (pendingAvatarUrl) URL.revokeObjectURL(pendingAvatarUrl);
  pendingAvatarUrl = URL.createObjectURL(file);
  const preview = profileDialog.querySelector('.edit-avatar');
  preview.onerror = () => {
    URL.revokeObjectURL(pendingAvatarUrl); pendingAvatarUrl = null;
    preview.src = profile.avatarUrl || 'assets/avatar-edit.svg';
    preview.classList.toggle('custom-avatar', !!profile.avatarUrl);
    status.textContent = 'This image could not be opened. Choose another image.';
  };
  preview.src = pendingAvatarUrl; preview.classList.add('custom-avatar');
  status.textContent = 'Preview only. Save to apply it to this demo.';
}
function handleProfileSubmit(event) {
  event.preventDefault(); const nickname = document.querySelector('#nickname'); const name = nickname.value.trim();
  if (!name) { nickname.setCustomValidity('Enter a nickname.'); nickname.reportValidity(); return; }
  profile.name = name;
  if (pendingAvatarUrl) {
    if (profile.avatarUrl) URL.revokeObjectURL(profile.avatarUrl);
    profile.avatarUrl = pendingAvatarUrl; pendingAvatarUrl = null;
    const avatar = document.querySelector('.profile-avatar'); avatar.src = profile.avatarUrl; avatar.classList.add('custom-avatar');
  }
  document.querySelectorAll('[data-profile-name]').forEach(element => { element.textContent = profile.name; });
  profileDialog.close(); document.querySelector('.profile-status').textContent = 'Profile updated for this demo. Changes reset when you reload.';
}
