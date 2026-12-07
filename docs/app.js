import { localDay, savedHistory } from './scores.js';

const tasks = ['Move', 'Read', 'Write', 'Floss', 'Schedule next day'];
const endpoint = 'https://api.github.com/repos/eitronic/winnerorloser/contents/docs/scores.json';
const $ = (id) => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dialog = $('owner-dialog');
let today = localDay();
let scores;
let token;
let remoteSha;
let saving = false;
const checks = tasks.map((task) => {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'checkbox';
  label.className = 'task';
  label.append(input, task);
  $('tasks').append(label);
  input.addEventListener('change', renderToday);
  return input;
});

function draft() {
  return checks.reduce((mask, input, i) => mask | (Number(input.checked) << i), 0);
}

function loadChecks() {
  const mask = scores.days[today] ?? 0;
  checks.forEach((input, i) => { input.checked = Boolean(mask & (1 << i)); });
}

function renderToday() {
  $('today-date').dateTime = today;
  $('today-date').textContent = dateFormat.format(new Date(today + 'T00:00:00Z'));
  $('tasks').disabled = !token || saving;
  $('edit').disabled = saving;
  $('owner-actions').hidden = !token;
  $('save').disabled = saving || draft() === scores.days[today];
}

function renderHistory() {
  const history = $('history');
  history.replaceChildren();
  const saved = savedHistory(scores, today);
  history.hidden = saved.length === 0;
  let monthKey;
  let month;
  for (const [key, mask] of saved) {
    const date = new Date(key + 'T00:00:00Z');
    if (key.slice(0, 7) !== monthKey) {
      monthKey = key.slice(0, 7);
      month = document.createElement('details');
      month.open = history.childElementCount === 0;
      const title = document.createElement('summary');
      title.textContent = monthFormat.format(date);
      month.append(title);
      history.append(month);
    }
    const day = document.createElement('details');
    day.className = 'saved-day';
    const summary = document.createElement('summary');
    const time = document.createElement('time');
    const status = document.createElement('span');
    time.dateTime = key;
    time.textContent = dateFormat.format(date);
    status.textContent = mask === 31 ? 'Won' : 'Lost';
    status.className = mask === 31 ? 'won' : 'lost';
    summary.append(time, status);
    const list = document.createElement('ul');
    for (const [index, task] of tasks.entries()) {
      const item = document.createElement('li');
      const checked = Boolean(mask & (1 << index));
      const symbol = document.createElement('span');
      symbol.className = 'historical-check';
      symbol.setAttribute('aria-hidden', 'true');
      symbol.textContent = checked ? '✓' : '○';
      const completion = document.createElement('span');
      completion.className = 'sr-only';
      completion.textContent = checked ? ' complete' : ' incomplete';
      item.append(symbol, task, completion);
      list.append(item);
    }
    day.append(summary, list);
    month.append(day);
  }
}

function showOwnerDialog() {
  if (scores && location.hash === '#owner' && !token && !dialog.open) dialog.showModal();
}

async function github(url, credential, options = {}) {
  const response = await fetch(url, {
    ...options,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + credential,
      'X-GitHub-Api-Version': '2022-11-28',
      ...options.headers,
    },
  });
  if (!response.ok) {
    const error = new Error('GitHub returned ' + response.status);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function currentRemote(credential) {
  const file = await github(endpoint, credential);
  return { data: JSON.parse(atob(file.content)), sha: file.sha };
}

$('token-link').href = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({
  name: 'winnerorloser checklist',
  target_name: 'eitronic',
  contents: 'write',
});

$('edit').addEventListener('click', () => {
  if (draft() !== (scores.days[today] ?? 0) && !confirm('Discard unsaved changes?')) return;
  token = undefined;
  remoteSha = undefined;
  history.replaceState(null, '', location.pathname + location.search);
  $('message').textContent = '';
  loadChecks();
  renderToday();
});

$('cancel').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  if (!token) history.replaceState(null, '', location.pathname + location.search);
  $('owner-form').reset();
  $('auth-message').textContent = '';
});

$('owner-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const credential = $('token').value.trim();
  $('token').value = '';
  $('unlock').disabled = true;
  $('auth-message').textContent = 'Checking access…';
  try {
    const user = await github('https://api.github.com/user', credential);
    if (user.login.toLowerCase() !== 'eitronic') {
      $('auth-message').textContent = 'Use a token from the eitronic GitHub account.';
      return;
    }
    const remote = await currentRemote(credential);
    if (!dialog.open) return;
    token = credential;
    remoteSha = remote.sha;
    scores = remote.data;
    $('message').textContent = '';
    loadChecks();
    renderToday();
    renderHistory();
    dialog.close();
    checks[0].focus();
  } catch {
    if (dialog.open) $('auth-message').textContent = 'Could not connect. Check the token and its repository access.';
  } finally {
    $('unlock').disabled = false;
  }
});

$('save').addEventListener('click', async () => {
  if (refreshDate() || saving || !token) return;
  const day = today;
  const mask = draft();
  const nextScores = { ...scores, days: { ...scores.days, [day]: mask } };
  saving = true;
  $('message').textContent = 'Saving…';
  renderToday();
  try {
    const update = await github(endpoint, token, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Record habits for ' + day,
        content: btoa(JSON.stringify(nextScores, null, 2) + '\n'),
        sha: remoteSha,
        branch: 'main',
      }),
    });
    scores = nextScores;
    remoteSha = update.content.sha;
    renderHistory();
    $('message').textContent = 'Saved. The public page will update after deployment.';
  } catch (error) {
    if (error.status === 409 || error.status === 422) {
      try {
        const remote = await currentRemote(token);
        scores = remote.data;
        remoteSha = remote.sha;
        renderHistory();
        $('message').textContent = 'Scores changed elsewhere. Review your checklist, then save again.';
      } catch {
        $('message').textContent = 'Could not refresh scores. Exit owner mode and reconnect before retrying.';
      }
    } else {
      $('message').textContent = 'Save failed. Check your connection and the token’s Contents write access.';
    }
  } finally {
    saving = false;
    if (!refreshDate()) renderToday();
  }
});

function refreshDate() {
  const current = localDay();
  if (!scores || current === today || saving) return false;
  const unsaved = draft() !== (scores.days[today] ?? 0);
  today = current;
  loadChecks();
  renderToday();
  renderHistory();
  $('message').textContent = unsaved ? 'A new day started. The previous draft was unsaved.' : '';
  return true;
}

window.addEventListener('hashchange', showOwnerDialog);

try {
  const response = await fetch('./scores.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Scores unavailable');
  scores = await response.json();
  loadChecks();
  renderToday();
  renderHistory();
  showOwnerDialog();
  setInterval(refreshDate, 15_000);
  document.addEventListener('visibilitychange', refreshDate);
} catch {
  $('message').textContent = 'The scorecard could not load. Refresh the page to try again.';
}
