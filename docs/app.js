import { localDay, savedResults } from './scores.js';

const tasks = ['Move', 'Read', 'Write', 'Floss', 'Schedule next day'];
const endpoint = 'https://api.github.com/repos/eitronic/winnerorloser/contents/docs/scores.json';
const $ = (id) => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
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
  $('tasks').disabled = !token || saving;
  $('edit').disabled = saving;
  $('owner-actions').hidden = !token;
  $('save').disabled = saving || draft() === scores.days[today];
}

function renderHistory() {
  const history = $('history');
  history.replaceChildren();
  const saved = savedResults(scores, today);
  history.hidden = saved.length === 0;
  for (const [key, mask] of saved) {
    const result = document.createElement('button');
    const time = document.createElement('time');
    const won = mask === 31;
    const date = dateFormat.format(new Date(key + 'T00:00:00Z'));
    result.type = 'button';
    result.className = 'result ' + (won ? 'won' : 'lost');
    result.setAttribute('aria-label', date + (won ? ', won' : ', lost'));
    result.setAttribute('aria-expanded', 'false');
    time.dateTime = key;
    time.textContent = date;
    time.setAttribute('aria-hidden', 'true');
    result.append(time);
    history.append(result);
  }
}

$('history').addEventListener('click', (event) => {
  const result = event.target.closest('.result');
  if (!result) return;
  const expanded = result.getAttribute('aria-expanded') === 'true';
  $('history').querySelector('[aria-expanded="true"]')?.setAttribute('aria-expanded', 'false');
  result.setAttribute('aria-expanded', String(!expanded));
});

function report(message, visible = false) {
  $('message').textContent = message;
  $('message').classList.toggle('sr-only', !visible);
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
  report('');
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
    report('');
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
  report('Saving…');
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
    report('Saved. The public page will update after deployment.');
  } catch (error) {
    if (error.status === 409 || error.status === 422) {
      try {
        const remote = await currentRemote(token);
        scores = remote.data;
        remoteSha = remote.sha;
        renderHistory();
        report('Scores changed elsewhere. Review your checklist, then save again.', true);
      } catch {
        report('Could not refresh scores. Exit owner mode and reconnect before retrying.', true);
      }
    } else {
      report('Save failed. Check your connection and the token’s Contents write access.', true);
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
  report(unsaved ? 'A new day started. The previous draft was unsaved.' : '', unsaved);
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
  report('The scorecard could not load. Refresh the page to try again.', true);
}
