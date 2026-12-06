import { dayKey, localDay, outcome, countWins } from './scores.js';

const tasks = ['Move', 'Read', 'Write', 'Floss', 'Schedule next day'];
const endpoint = 'https://api.github.com/repos/eitronic/winnerorloser/contents/docs/scores.json';
const $ = (id) => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortMonth = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const labels = { win: 'Won', loss: 'Lost', open: 'In progress', blank: 'Outside tracking period' };
const dialog = $('owner-dialog');
let today = localDay();
let selected = new Date(today + 'T00:00:00Z');
let view = 'month';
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
  const completed = checks.filter((input) => input.checked).length;
  $('today-date').textContent = dateFormat.format(new Date(today + 'T00:00:00Z'));
  $('verdict').textContent = completed === 5 ? 'Day won.' : 'Day in progress.';
  $('today-summary').textContent = completed + ' of 5 habits complete';
  $('tasks').disabled = !token || saving;
  $('edit').disabled = saving;
  $('save').hidden = !token;
  $('save').disabled = saving || draft() === (scores.days[today] ?? 0);
}

function renderMonth(year, month, compact) {
  const grid = document.createElement('div');
  grid.className = 'month';
  if (!compact) {
    for (const name of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) {
      const weekday = document.createElement('span');
      weekday.className = 'weekday';
      weekday.textContent = name;
      grid.append(weekday);
    }
  }
  const offset = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  for (let i = 0; i < offset; i++) grid.append(document.createElement('span'));
  for (let date = 1; date <= length; date++) {
    const key = dayKey(year, month, date);
    const status = outcome(scores, key, today);
    const cell = document.createElement('span');
    const description = labels[status];
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = ' ' + description;
    cell.className = 'day ' + status;
    cell.title = dateFormat.format(new Date(key + 'T00:00:00Z')) + ' · ' + description;
    cell.append(String(date), sr);
    if (key === today) cell.setAttribute('aria-current', 'date');
    grid.append(cell);
  }
  return grid;
}

function renderHistory() {
  const year = selected.getUTCFullYear();
  const month = selected.getUTCMonth();
  const yearly = view === 'year';
  const first = dayKey(year, yearly ? 0 : month, 1);
  const end = dayKey(year, yearly ? 12 : month + 1, 1);
  const record = countWins(scores, first, end, today);
  const finished = record.wins + record.losses;
  $('record').textContent = finished
    ? record.wins + ' won · ' + record.losses + ' lost · ' + Math.round(100 * record.wins / finished) + '% wins'
    : 'No results yet.';
  $('period-title').textContent = yearly ? String(year) : monthFormat.format(selected);
  $('calendar').className = yearly ? 'year' : '';
  const calendars = document.createDocumentFragment();
  if (yearly) {
    for (let index = 0; index < 12; index++) {
      const card = document.createElement('section');
      const heading = document.createElement('h4');
      card.className = 'year-month';
      heading.textContent = shortMonth.format(new Date(Date.UTC(year, index, 1)));
      card.append(heading, renderMonth(year, index, true));
      calendars.append(card);
    }
  } else {
    calendars.append(renderMonth(year, month, false));
  }
  $('calendar').replaceChildren(calendars);
  $('month-view').setAttribute('aria-pressed', String(!yearly));
  $('year-view').setAttribute('aria-pressed', String(yearly));
  $('prev').setAttribute('aria-label', 'Previous ' + view);
  $('next').setAttribute('aria-label', 'Next ' + view);
  $('prev').disabled = first <= scores.start;
  $('next').disabled = end > today;
}

function changePeriod(delta) {
  selected = new Date(Date.UTC(
    selected.getUTCFullYear() + (view === 'year' ? delta : 0),
    selected.getUTCMonth() + (view === 'month' ? delta : 0),
    1,
  ));
  renderHistory();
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
  if (!token) {
    dialog.showModal();
    return;
  }
  if (draft() !== (scores.days[today] ?? 0) && !confirm('Discard unsaved changes?')) return;
  token = undefined;
  remoteSha = undefined;
  $('edit').textContent = 'Owner mode';
  $('message').textContent = '';
  loadChecks();
  renderToday();
});

$('cancel').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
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
    $('edit').textContent = 'Exit owner mode';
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
  selected = new Date(today + 'T00:00:00Z');
  loadChecks();
  renderToday();
  renderHistory();
  $('message').textContent = unsaved ? 'A new day started. The previous draft was unsaved.' : '';
  return true;
}

$('prev').addEventListener('click', () => changePeriod(-1));
$('next').addEventListener('click', () => changePeriod(1));
for (const mode of ['month', 'year']) {
  $(mode + '-view').addEventListener('click', () => {
    view = mode;
    renderHistory();
  });
}

try {
  const response = await fetch('./scores.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Scores unavailable');
  scores = await response.json();
  loadChecks();
  renderToday();
  renderHistory();
  $('edit').hidden = false;
  setInterval(refreshDate, 15_000);
  document.addEventListener('visibilitychange', refreshDate);
} catch {
  $('message').textContent = 'The scorecard could not load. Refresh the page to try again.';
}
