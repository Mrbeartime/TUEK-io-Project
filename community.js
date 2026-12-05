'use strict';

window.TuekAPI = async function (path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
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

window.TuekAccount = window.TuekAPI('/api/auth/me').catch(error => {
  window.TuekAccountError = error.status === 401 ? null : error.message;
  return null;
});

window.TuekAccount.then(user => {
  if (!user) return;
  const navigation = document.querySelector('.account-nav');
  if (navigation) {
    navigation.querySelectorAll('a[href="sign-in.html"], a[href="sign-up.html"]').forEach(link => link.remove());
    const account = document.createElement('a');
    account.className = 'account-name';
    account.href = 'profile.html';
    account.textContent = user.name;
    navigation.prepend(account);
  }
  const prompt = document.querySelector('.ranking-cta');
  if (prompt) {
    prompt.querySelector('div > p:last-child').textContent = 'Finish a game to save your score and climb the leaderboard.';
    prompt.querySelector('a').href = 'index.html';
    prompt.querySelector('a').textContent = 'Play game →';
  }
});

function createCommunityMessage(message, avatar = 'avatar-chat') {
  const article = document.createElement('article');
  article.className = 'message';
  const image = document.createElement('img');
  image.className = 'avatar';
  image.src = `assets/${avatar}.svg`;
  image.alt = '';
  const copy = document.createElement('div');
  const name = document.createElement('p');
  name.className = 'message-name';
  name.textContent = message.name;
  const text = document.createElement('p');
  text.className = 'message-text';
  text.textContent = message.text;
  const time = document.createElement('time');
  const date = new Date(Number(message.created));
  time.dateTime = date.toISOString();
  time.textContent = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  time.title = date.toLocaleString();
  copy.append(name, text);
  article.append(image, copy, time);
  return article;
}

function addRetry(container, message, retry) {
  container.replaceChildren(document.createTextNode(message + ' '));
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'text-action';
  button.textContent = 'Retry';
  button.addEventListener('click', retry);
  container.append(button);
}

const communityRankingList = document.querySelector('#ranking-list');
const threadStates = new Map();
let communityPeriod = 'all';
let rankingsRequest = 0;

function threadState(id) {
  if (!threadStates.has(id)) threadStates.set(id, { open: false, loaded: false, comments: [], nextBefore: null, draft: '' });
  return threadStates.get(id);
}

window.TuekLoadRankings = async function (period = communityPeriod) {
  if (!communityRankingList) return;
  communityPeriod = period;
  const requestId = ++rankingsRequest;
  const status = document.querySelector('#ranking-status');
  status.classList.remove('sr-only');
  status.classList.add('community-status');
  status.textContent = 'Loading rankings…';
  communityRankingList.setAttribute('aria-busy', 'true');
  try {
    const players = await window.TuekAPI('/api/leaderboard?period=' + encodeURIComponent(period));
    if (requestId !== rankingsRequest) return;
    renderCommunityRankings(players);
    status.textContent = window.TuekAccountError || '';
  } catch (error) {
    if (requestId === rankingsRequest) addRetry(status, error.message, () => window.TuekLoadRankings());
  } finally {
    if (requestId === rankingsRequest) communityRankingList.setAttribute('aria-busy', 'false');
  }
};

function renderCommunityRankings(players) {
  communityRankingList.replaceChildren();
  if (!players.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = communityPeriod === 'week' ? 'No scores this week yet.' : 'No scores yet. Be the first builder!';
    communityRankingList.append(empty);
  }
  players.forEach((player, index) => {
    const row = document.createElement('article');
    row.className = 'ranking-row';
    row.innerHTML = '<span class="rank-number"></span><div class="builder"><img class="avatar" src="assets/avatar-ranking.svg" alt=""><div><h2 class="builder-name"></h2><button class="reply-toggle" type="button"></button></div></div><div class="ranking-score"><strong></strong><small></small></div><div class="cheer"><button class="like-button" type="button"></button><p class="like-count"></p></div><section class="reply-thread" aria-label="Replies" hidden><div class="thread-messages"></div><p class="community-status" role="status"></p><button type="button" class="older-comments text-action" hidden>Load older comments</button><form class="reply-form"><label class="sr-only">Write a reply</label><input name="reply" placeholder="Write a reply…" maxlength="500" required autocomplete="off"><button aria-label="Send reply">→</button></form></section>';
    row.querySelector('.rank-number').textContent = String(index + 1).padStart(2, '0');
    row.querySelector('.builder-name').textContent = player.name;
    row.querySelector('.ranking-score strong').textContent = String(player.score).padStart(3, '0');
    row.querySelector('.ranking-score small').textContent = `${player.floors} floors`;
    const state = threadState(player.id);
    const thread = row.querySelector('.reply-thread');
    const toggle = row.querySelector('.reply-toggle');
    thread.id = `thread-${index}`;
    toggle.setAttribute('aria-controls', thread.id);
    const form = row.querySelector('.reply-form');
    const input = form.elements.reply;
    input.id = `reply-${index}`;
    form.querySelector('label').htmlFor = input.id;
    input.value = state.draft;
    input.addEventListener('input', () => { state.draft = input.value; input.setCustomValidity(''); });
    const output = thread.querySelector('[role="status"]');
    const messages = thread.querySelector('.thread-messages');
    const older = thread.querySelector('.older-comments');
    const endpoint = '/api/leaderboard/' + encodeURIComponent(player.id);

    function updateToggle() {
      toggle.setAttribute('aria-expanded', String(state.open));
      toggle.textContent = `${state.open ? '⌃  Hide replies' : '⌄  Reply'}${player.commentCount ? ` · ${player.commentCount}` : ''}`;
      thread.hidden = !state.open;
    }
    function renderComments() {
      messages.replaceChildren(...state.comments.map(comment => createCommunityMessage(comment, 'avatar-ranking')));
      older.hidden = state.nextBefore === null;
    }
    let loadingComments = false;
    async function loadComments(olderPage = false) {
      if (loadingComments) return;
      loadingComments = true;
      output.textContent = 'Loading comments…';
      older.disabled = true;
      try {
        const cursor = olderPage && state.nextBefore ? '?before=' + state.nextBefore : '';
        const result = await window.TuekAPI(endpoint + '/comments' + cursor);
        const merged = new Map(state.comments.map(comment => [comment.id, comment]));
        result.comments.forEach(comment => merged.set(comment.id, comment));
        state.comments = [...merged.values()].sort((a, b) => a.id - b.id);
        if (olderPage || !state.loaded) state.nextBefore = result.nextBefore;
        state.loaded = true;
        renderComments();
        output.textContent = state.comments.length ? '' : 'No comments yet.';
      } catch (error) {
        addRetry(output, error.message, () => loadComments(olderPage));
      } finally {
        loadingComments = false;
        older.disabled = false;
      }
    }
    toggle.addEventListener('click', () => {
      state.open = !state.open;
      updateToggle();
      if (state.open) void loadComments();
    });
    older.addEventListener('click', () => void loadComments(true));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text) { input.setCustomValidity('Enter a reply.'); input.reportValidity(); return; }
      const button = form.querySelector('button');
      if (button.disabled) return;
      button.disabled = true;
      output.textContent = 'Sending reply…';
      try {
        const comment = await window.TuekAPI(endpoint + '/comments', { method: 'POST', body: { text } });
        state.comments.push(comment);
        player.commentCount += 1;
        if (input.value.trim() === text) { input.value = ''; state.draft = ''; }
        renderComments();
        updateToggle();
        output.textContent = 'Reply saved.';
      } catch (error) {
        output.textContent = error.message + ' Your reply is still here; send again to retry.';
      } finally {
        button.disabled = false;
      }
    });
    const like = row.querySelector('.like-button');
    function updateLike() {
      like.setAttribute('aria-pressed', String(player.liked));
      like.setAttribute('aria-label', `${player.liked ? 'Unlike' : 'Like'} ${player.name}`);
      like.textContent = player.liked ? '♥' : '♡';
      row.querySelector('.like-count').textContent = `${player.likes} likes`;
    }
    like.addEventListener('click', async () => {
      like.disabled = true;
      const status = document.querySelector('#ranking-status');
      try {
        const result = await window.TuekAPI(endpoint + '/like', { method: player.liked ? 'DELETE' : 'PUT' });
        Object.assign(player, result);
        updateLike();
        status.textContent = '';
      } catch (error) {
        status.textContent = error.message + ' Press the heart again to retry.';
      } finally {
        like.disabled = false;
      }
    });
    updateLike();
    renderComments();
    updateToggle();
    communityRankingList.append(row);
    if (state.open && !state.loaded) void loadComments();
  });
}

if (communityRankingList) {
  document.querySelectorAll('[data-period]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-period]').forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)));
    void window.TuekLoadRankings(button.dataset.period);
  }));
  window.TuekAccount.then(() => window.TuekLoadRankings());
}

const liveChat = document.querySelector('#chat-messages');
const liveChatStatus = document.querySelector('#chat-status');
const liveMessages = new Map();
let chatSocket;
let pendingMessage = null;
let chatSync = 0;

function renderLiveMessages() {
  if (!liveChat) return;
  const messages = [...liveMessages.values()].sort((a, b) => a.id - b.id).slice(-50);
  liveMessages.clear();
  messages.forEach(message => liveMessages.set(message.id, message));
  liveChat.replaceChildren(...messages.map(message => createCommunityMessage(message)));
  if (!messages.length) liveChat.textContent = 'No messages yet. Start the conversation!';
  liveChat.scrollTop = liveChat.scrollHeight;
}

async function syncChat() {
  if (!liveChat) return;
  const requestId = ++chatSync;
  liveChatStatus.textContent = 'Loading chat…';
  try {
    const messages = await window.TuekAPI('/api/messages');
    if (requestId !== chatSync) return;
    messages.forEach(message => liveMessages.set(message.id, message));
    renderLiveMessages();
    liveChatStatus.textContent = window.TuekAccountError || '';
  } catch (error) {
    if (requestId === chatSync) addRetry(liveChatStatus, error.message, syncChat);
  }
}

if (typeof window.io === 'function') {
  chatSocket = window.io();
  chatSocket.on('connect', () => {
    document.querySelectorAll('[data-chat-connection]').forEach(element => { element.textContent = 'Connected'; });
    void syncChat();
  });
  chatSocket.on('chat:online', ({ count }) => {
    document.querySelectorAll('[data-online-builders]').forEach(element => { element.textContent = `●  ${count} connected`; });
    document.querySelectorAll('[data-chat-connection]').forEach(element => { element.textContent = `●  ${count} online`; });
  });
  function showDisconnected() {
    document.querySelectorAll('[data-online-builders], [data-chat-connection]').forEach(element => { element.textContent = 'Reconnecting…'; });
    if (liveChatStatus) liveChatStatus.textContent = 'Chat disconnected. Your message will stay here while we reconnect.';
  }
  chatSocket.on('disconnect', showDisconnected);
  chatSocket.on('connect_error', showDisconnected);
  chatSocket.on('chat:message', message => {
    liveMessages.set(message.id, message);
    renderLiveMessages();
  });
} else if (liveChatStatus) {
  liveChatStatus.textContent = 'Chat could not connect. Reload this page to retry.';
}

if (liveChat) {
  const form = document.querySelector('#chat-form');
  const input = form.elements.message;
  input.addEventListener('input', () => input.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) { input.setCustomValidity('Enter a message.'); input.reportValidity(); return; }
    if (!chatSocket?.connected) { liveChatStatus.textContent = 'Chat is disconnected. Wait for reconnection, then send again.'; return; }
    const button = form.querySelector('button');
    if (button.disabled) return;
    if (!pendingMessage || pendingMessage.text !== text) pendingMessage = { id: crypto.randomUUID(), text };
    const message = pendingMessage;
    button.disabled = true;
    liveChatStatus.textContent = 'Sending message…';
    chatSocket.timeout(6000).emit('chat:send', message, (error, result) => {
      button.disabled = false;
      if (error || result?.error) {
        liveChatStatus.textContent = (result?.error || 'Message confirmation timed out.') + ' Your message is still here; send again to retry.';
        return;
      }
      liveMessages.set(result.message.id, result.message);
      renderLiveMessages();
      if (input.value.trim() === text) input.value = '';
      pendingMessage = null;
      liveChatStatus.textContent = 'Message saved.';
    });
  });
}
