'use strict';
// This file deliberately makes no network requests and persists no user data.
const demo = window.TuekDemoData;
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

function createMessage(message, avatar = 'avatar-chat') {
  const element = document.createElement('article');
  element.className = 'message';
  const image = document.createElement('img');
  image.className = 'avatar'; image.src = `assets/${avatar}.svg`; image.alt = '';
  const copy = document.createElement('div');
  const name = document.createElement('p'); name.className = 'message-name'; name.textContent = message.name;
  const text = document.createElement('p'); text.className = 'message-text'; text.textContent = message.text;
  const time = document.createElement('time'); time.textContent = message.time;
  copy.append(name, text); element.append(image, copy, time);
  return element;
}
const chatMessages = document.querySelector('#chat-messages');
if (chatMessages) {
  demo.messages.forEach(message => chatMessages.append(createMessage(message)));
  document.querySelector('#chat-form').addEventListener('submit', handleChatSubmit);
}
function handleChatSubmit(event) {
  event.preventDefault();
  const input = event.currentTarget.elements.message;
  const text = input.value.trim();
  if (!text) { input.value = ''; input.reportValidity(); return; }
  // Backend handoff: send text and use the authenticated server identity.
  chatMessages.append(createMessage({ name: profile.name, text, time: 'just now' }));
  input.value = ''; chatMessages.scrollTop = chatMessages.scrollHeight; input.focus();
}
const pause = document.querySelector('#pause-preview');
if (pause) pause.addEventListener('click', () => {
  const pressed = pause.getAttribute('aria-pressed') !== 'true';
  pause.setAttribute('aria-pressed', String(pressed));
  pause.textContent = pressed ? '▷  Resume' : 'Ⅱ  Pause';
  document.querySelector('#game-status').textContent = 'Visual demo only. The playable game will be connected separately.';
});

let rankingPeriod = 'all';
const expandedPlayers = new Set(['userTime']);
const rankingList = document.querySelector('#ranking-list');
function renderRankings() {
  rankingList.replaceChildren();
  const entries = rankingPeriod === 'all' ? demo.rankings : demo.weeklyRankings.map(week => ({ ...demo.rankings.find(player => player.id === week.id), score: week.score }));
  entries.forEach((player, index) => {
    const row = document.createElement('article'); row.className = 'ranking-row';
    // Only numeric fixture values enter this template; user text is assigned with textContent below.
    row.innerHTML = `<span class="rank-number">${String(index + 1).padStart(2, '0')}</span><div class="builder"><img class="avatar" src="assets/avatar-ranking.svg" alt=""><div><h2 class="builder-name"></h2><button class="reply-toggle" type="button" aria-controls="thread-${player.id}"></button></div></div><div class="ranking-score"><strong>${String(player.score).padStart(3, '0')}</strong><small>${player.score} floors</small></div><div class="cheer"><button class="like-button" type="button"></button><p class="like-count"></p></div><section class="reply-thread" id="thread-${player.id}" aria-label="Replies"></section>`;
    row.querySelector('.builder-name').textContent = player.name;
    const replyToggle = row.querySelector('.reply-toggle');
    const thread = row.querySelector('.reply-thread');
    const updateReplyToggle = () => {
      const expanded = expandedPlayers.has(player.id);
      replyToggle.setAttribute('aria-expanded', String(expanded));
      replyToggle.textContent = expanded ? `⌃  Hide replies${player.replies.length ? ` · ${player.replies.length}` : ''}` : `⌄  Reply${player.replies.length ? ` · ${player.replies.length}` : ''}`;
      thread.hidden = !expanded;
    };
    updateReplyToggle();
    replyToggle.addEventListener('click', () => {
      if (expandedPlayers.has(player.id)) expandedPlayers.delete(player.id); else expandedPlayers.add(player.id);
      updateReplyToggle();
    });
    const likeButton = row.querySelector('.like-button');
    const updateLike = () => {
      likeButton.setAttribute('aria-pressed', String(player.liked));
      likeButton.setAttribute('aria-label', `${player.liked ? 'Unlike' : 'Like'} ${player.name}`);
      likeButton.textContent = player.liked ? '♥' : '♡';
      row.querySelector('.like-count').textContent = `${player.likes} likes`;
    };
    updateLike();
    likeButton.addEventListener('click', () => {
      const canonical = demo.rankings.find(entry => entry.id === player.id);
      canonical.liked = !canonical.liked; canonical.likes += canonical.liked ? 1 : -1;
      Object.assign(player, { liked: canonical.liked, likes: canonical.likes }); updateLike();
    });
    const messages = document.createElement('div');
    player.replies.forEach(reply => messages.append(createMessage(reply, 'avatar-ranking')));
    const form = document.createElement('form'); form.className = 'reply-form';
    form.innerHTML = `<label class="sr-only" for="reply-${player.id}">Write a reply</label><input id="reply-${player.id}" name="reply" placeholder="Write a reply…" maxlength="500" required autocomplete="off"><button aria-label="Send reply">→</button>`;
    form.addEventListener('submit', event => handleReplySubmit(event, player, messages, updateReplyToggle));
    thread.append(messages, form); rankingList.append(row);
  });
}
function handleReplySubmit(event, player, messages, updateToggle) {
  event.preventDefault(); const input = event.currentTarget.elements.reply;
  const text = input.value.trim();
  if (!text) { input.value = ''; input.reportValidity(); return; }
  const reply = { name: profile.name, text, time: 'just now' };
  player.replies.push(reply); messages.append(createMessage(reply, 'avatar-ranking'));
  input.value = ''; updateToggle(); input.focus();
  document.querySelector('#ranking-status').textContent = 'Reply added to this local demo.';
}
if (rankingList) {
  renderRankings();
  document.querySelectorAll('[data-period]').forEach(button => button.addEventListener('click', () => {
    rankingPeriod = button.dataset.period;
    document.querySelectorAll('[data-period]').forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)));
    renderRankings(); document.querySelector('#ranking-status').textContent = `${button.textContent} demo rankings shown.`;
  }));
}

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
  // Backend handoff: replace this handler with the team's authentication flow.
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
