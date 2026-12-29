import {
  STORAGE_KEY, PREP_MS, INTERVAL_MS, STATIONS, EXERCISES, MAX_REPS, MAX_WEIGHT,
  DIFFICULTY_LENGTH, defaults, parseBackup, validExercise, ready, adjustRep, advance,
  stationGroups, makePlan, workoutFrame, elapsedAt,
} from './ironwork.js';

const $ = id => document.getElementById(id);
const text = (element, value) => { if (element.textContent !== value) element.textContent = value; };
const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const loadLabel = exercise => exercise.weight === null
  ? exercise.difficulty || 'Bodyweight' : `${exercise.weight} kg`;

let data = defaults();
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved !== null) data = parseBackup(saved);
} catch {
  storageWarning('Saved data could not be loaded. Showing the starting settings.');
}

function storageWarning(message) {
  $('storage-error').hidden = !message;
  text($('storage-error'), message);
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    storageWarning('');
  } catch {
    storageWarning('Changes could not be saved on this device. Export a backup before closing Ironwork.');
  }
}

const cards = new Map();
for (const { id, name } of EXERCISES) {
  const card = document.createElement('article');
  card.className = 'exercise-card';
  card.innerHTML = `<header class="card-head"><div><h2></h2><p class="load"></p></div>
    <button class="edit" type="button">Edit</button></header>
    <div class="sets">${[1, 2, 3, 4].map(set => `<div class="set" role="group" aria-label="Set ${set}">
      <span class="set-label">Set ${set}</span><div class="stepper"><button type="button" data-delta="-1">−</button>
      <span class="rep"></span><button type="button" data-delta="1">+</button></div></div>`).join('')}</div>
    <div class="rep-meter"><div><span class="total"></span><span class="range"></span></div><progress></progress></div>
    <div class="advance" hidden><span>All sets at target</span><button type="button"></button></div>`;
  text(card.querySelector('h2'), name);
  const editButton = card.querySelector('.edit');
  editButton.setAttribute('aria-label', `Edit ${name}`);
  editButton.addEventListener('click', () => openExercise(id, false));
  const sets = [...card.querySelectorAll('.stepper')].map((stepper, index) => {
    const rep = stepper.querySelector('.rep');
    const [minus, plus] = stepper.querySelectorAll('button');
    for (const [button, verb] of [[minus, 'Remove'], [plus, 'Add']]) {
      button.setAttribute('aria-label', `${verb} a rep for ${name}, set ${index + 1}`);
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-disabled') === 'true') return;
        adjustRep(data.exercises[id], index, Number(button.dataset.delta));
        save();
        paintCard(id);
        paintWorkout();
      });
    }
    return { rep, minus, plus };
  });
  const progress = card.querySelector('progress');
  progress.setAttribute('aria-label', `${name} rep target progress`);
  const advanceRow = card.querySelector('.advance');
  text(advanceRow.querySelector('button'), data.exercises[id].weight === null ? 'Increase difficulty' : 'Increase weight');
  advanceRow.querySelector('button').addEventListener('click', () => openExercise(id, true));
  cards.set(id, { card, sets, progress, advanceRow, load: card.querySelector('.load'), total: card.querySelector('.total'), range: card.querySelector('.range') });
  $('exercise-list').append(card);
  paintCard(id);
}

function paintCard(id) {
  const exercise = data.exercises[id];
  const { sets, progress, advanceRow, load, total, range } = cards.get(id);
  text(load, loadLabel(exercise));
  text(total, `${exercise.reps.reduce((sum, rep) => sum + rep, 0)} total reps`);
  text(range, `Target ${exercise.min}–${exercise.max} / set`);
  progress.max = exercise.max * 4;
  progress.value = exercise.reps.reduce((sum, rep) => sum + Math.min(rep, exercise.max), 0);
  advanceRow.hidden = !ready(exercise);
  sets.forEach(({ rep, minus, plus }, index) => {
    const value = exercise.reps[index];
    text(rep, String(value));
    minus.setAttribute('aria-disabled', String(value === 0));
    plus.setAttribute('aria-disabled', String(value >= exercise.max));
  });
}

const exerciseDialog = $('exercise-dialog');
const editForm = $('exercise-form');
const weightInput = $('weight');
const difficultyInput = $('difficulty');
const minInput = $('minimum');
const maxInput = $('maximum');
weightInput.max = MAX_WEIGHT;
minInput.max = maxInput.max = MAX_REPS;
difficultyInput.maxLength = DIFFICULTY_LENGTH;
let editedId;
let advancing;

function openExercise(id, progression) {
  editedId = id;
  advancing = progression;
  const exercise = data.exercises[id];
  const weighted = exercise.weight !== null;
  const name = EXERCISES.find(entry => entry.id === id).name;
  text($('edit-title'), progression ? `Progress ${name.toLowerCase()}` : name);
  $('weight-field').hidden = weightInput.disabled = !weighted;
  $('difficulty-field').hidden = difficultyInput.disabled = weighted;
  $('target-fields').hidden = minInput.disabled = maxInput.disabled = progression;
  $('edit-hint').hidden = !progression;
  text($('edit-hint'), `Current: ${loadLabel(exercise)}. All four sets will reset to ${exercise.min} reps.`);
  weightInput.value = weighted ? exercise.weight : '';
  difficultyInput.value = exercise.difficulty;
  difficultyInput.placeholder = id === 'chinups' ? 'e.g. Paused chin-ups' : 'e.g. Feet-elevated push-ups';
  minInput.value = exercise.min;
  maxInput.value = exercise.max;
  $('edit-error').hidden = true;
  text($('edit-submit'), progression ? 'Progress and reset sets' : 'Save exercise');
  exerciseDialog.showModal();
}

editForm.addEventListener('submit', event => {
  event.preventDefault();
  const exercise = data.exercises[editedId];
  const weighted = exercise.weight !== null;
  const weight = weighted ? weightInput.valueAsNumber : null;
  const difficulty = weighted ? '' : difficultyInput.value.trim();
  const error = message => { text($('edit-error'), message); $('edit-error').hidden = false; };
  let next;
  if (advancing) {
    next = advance(exercise, weighted ? weight : difficulty);
    if (!next) {
      error(weighted ? 'Enter a weight higher than the current load.' : 'Enter a different, harder bodyweight variation.');
      return;
    }
    if (!window.confirm(`Reset all four sets to ${exercise.min} reps?`)) return;
  } else {
    next = { ...exercise, weight, difficulty, min: minInput.valueAsNumber, max: maxInput.valueAsNumber };
    if (!validExercise(next, weighted)) {
      error('Enter a positive weight (if applicable) and a maximum rep target at least as high as the minimum.');
      return;
    }
  }
  const returnFocus = cards.get(editedId).card.querySelector('.edit');
  data.exercises[editedId] = next;
  save();
  paintCard(editedId);
  paintWorkout();
  exerciseDialog.close();
  if (advancing) returnFocus.focus();
});

const settings = $('settings');
$('settings-open').addEventListener('click', () => {
  $('backup-status').hidden = true;
  paintSettings();
  settings.showModal();
});
for (const dialog of [settings, exerciseDialog]) {
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
}

function paintSettings() {
  const { sound, layout } = data.preferences;
  $('sound').checked = sound;
  $('layout').value = layout;
  text($('order-hint'), layout === 'blocks'
    ? 'Set the order within each block. Changes apply to the next workout.'
    : 'Set the exercise order for every round. Changes apply to the next workout.');
  const rows = stationGroups(data.preferences).flatMap((group, block) => group.map((id, index) => {
    const row = document.createElement('li');
    if (block && index === 0) row.className = 'block-start';
    const name = document.createElement('span');
    text(name, STATIONS[id]);
    row.append(name);
    for (const direction of [-1, 1]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.move = `${id}:${direction}`;
      text(button, direction < 0 ? '↑' : '↓');
      button.setAttribute('aria-label', `Move ${STATIONS[id]} ${direction < 0 ? 'up' : 'down'}`);
      button.setAttribute('aria-disabled', String(!group[index + direction]));
      row.append(button);
    }
    return row;
  }));
  $('order-list').replaceChildren(...rows);
}

$('order-list').addEventListener('click', event => {
  const button = event.target.closest('button[data-move]');
  if (!button || button.getAttribute('aria-disabled') === 'true') return;
  const [id, direction] = button.dataset.move.split(':');
  const group = stationGroups(data.preferences).find(ids => ids.includes(id));
  const neighbor = group[group.indexOf(id) + Number(direction)];
  const { order } = data.preferences;
  const from = order.indexOf(id);
  const to = order.indexOf(neighbor);
  [order[from], order[to]] = [order[to], order[from]];
  save();
  paintSettings();
  $('order-list').querySelector(`[data-move="${button.dataset.move}"]`).focus();
  if (!session) resetPreview();
});

$('layout').addEventListener('change', event => {
  data.preferences.layout = event.target.value;
  save();
  paintSettings();
  if (!session) resetPreview();
});
$('sound').addEventListener('change', event => {
  data.preferences.sound = event.target.checked;
  if (data.preferences.sound) unlockAudio();
  else if (audio?.state === 'running') audio.suspend().catch(() => {});
  save();
});

$('export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const download = document.createElement('a');
  download.href = url;
  download.download = 'ironwork-backup.json';
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
});
$('import').addEventListener('click', () => $('backup-file').click());
$('backup-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const status = $('backup-status');
  status.hidden = false;
  let replacement;
  try {
    if (file.size > 65_536) throw new Error('Backup files must be under 64 KiB.');
    replacement = parseBackup(await file.text());
  } catch (error) {
    text(status, `Backup not imported. ${error instanceof SyntaxError ? 'The file is not valid JSON.' : error.message}`);
    return;
  }
  if (!window.confirm('Replace all working sets and preferences with this backup?')) {
    text(status, 'Import canceled. Nothing was changed.');
    return;
  }
  data = replacement;
  if (data.preferences.sound) unlockAudio();
  else if (audio?.state === 'running') audio.suspend().catch(() => {});
  save();
  for (const { id } of EXERCISES) paintCard(id);
  paintSettings();
  if (!session) resetPreview();
  else paintWorkout();
  text(status, 'Backup imported.');
});

for (const tab of document.querySelectorAll('[data-tab]')) {
  tab.addEventListener('click', () => {
    for (const button of document.querySelectorAll('[data-tab]')) {
      const selected = button === tab;
      $(button.dataset.tab).hidden = !selected;
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    if (tab.dataset.tab === 'workout') paintWorkout();
  });
}

let plan = makePlan(data.preferences);
let session = null;
let ticking;
let previousElapsed = null;
let audio;
let wakeLock;
let wakePending = false;
const running = () => session !== null && session.startedAt !== null && !session.complete;
const timerAction = $('timer-action');
const endButton = $('end-workout');
const countdown = $('countdown');
const phaseLabel = $('timer-phase');
const minuteLabel = $('timer-minute');
const workProgress = $('work-progress');
const elapsedLabel = $('elapsed');
const currentExercise = $('current-exercise');
const currentTarget = $('current-target');
const nextExercise = $('next-exercise');

function resetPreview() {
  plan = makePlan(data.preferences);
  paintWorkout();
}

function paintWorkout(frame = session ? workoutFrame(elapsedAt(session, Date.now()), plan.length) : null) {
  if ($('workout').hidden) return;
  const phase = frame?.phase ?? 'idle';
  const slot = plan[frame?.index ?? 0];
  const complete = phase === 'complete';
  const paused = session && !running() && !complete;
  text(phaseLabel, paused ? 'Paused' : { idle: 'Ready to train', prep: 'Get ready', work: 'Work interval', complete: 'Finished' }[phase]);
  text(minuteLabel, `Minute ${Math.min((frame?.index ?? 0) + 1, plan.length)} / ${plan.length}`);
  text(countdown, clock(frame?.seconds ?? 60));
  countdown.classList.toggle('final-seconds', phase === 'work' && frame.seconds <= 3);
  text(currentExercise, complete ? 'Workout complete' : `${STATIONS[slot.id]}${slot.id === 'press' ? ' · both sides' : ''}`);
  const prescription = (id, side = '') => {
    const exercise = data.exercises[id];
    return `${side}${exercise.reps[slot.set]} reps · ${loadLabel(exercise)}`;
  };
  const targets = complete ? 'Working sets were not changed.' : slot.id === 'press'
    ? `${prescription('right', 'Right: ')}\n${prescription('left', 'Left: ')}\nSet ${slot.set + 1} / 4`
    : `${prescription(slot.id)}\nSet ${slot.set + 1} / 4`;
  text(currentTarget, targets);
  const total = plan.length * INTERVAL_MS / 1_000;
  const seconds = Math.floor((frame?.work ?? 0) / 1_000);
  workProgress.max = total;
  if (workProgress.value !== seconds) workProgress.value = seconds;
  text(elapsedLabel, `${clock(seconds)} / ${clock(total)}`);
  const next = plan[(frame?.index ?? 0) + (phase === 'prep' ? 0 : 1)];
  text(nextExercise, complete ? '—' : next ? `${STATIONS[next.id]} · Set ${next.set + 1}` : 'Workout finish');
  text(timerAction, complete ? 'Start again' : paused ? 'Resume workout' : running() ? 'Pause workout' : 'Start workout');
  endButton.hidden = !session || complete;
}

function unlockAudio() {
  if (!data.preferences.sound || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch {
    // The visual timer does not depend on audio availability.
  }
}

function cue(kind) {
  if (!data.preferences.sound || document.hidden || audio?.state !== 'running') return;
  const notes = kind === 'complete' ? [440, 554, 659] : kind === 'transition' ? [660, 880] : [520];
  const start = audio.currentTime;
  notes.forEach((frequency, index) => {
    const at = start + index * 0.13;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.exponentialRampToValueAtTime(0.23, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.11);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.12);
  });
}

async function syncWakeLock() {
  if (!running() || document.hidden) {
    const lock = wakeLock;
    wakeLock = null;
    if (lock) lock.release().catch(() => {});
    return;
  }
  if (!navigator.wakeLock || wakeLock || wakePending) return;
  wakePending = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!running() || document.hidden) {
      await lock.release();
    } else if (!lock.released) {
      wakeLock = lock;
      lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; }, { once: true });
    }
  } catch {
    // Permission, power, or platform policy can deny the lock.
  } finally {
    wakePending = false;
  }
}

function stopTicking() {
  clearInterval(ticking);
  previousElapsed = null;
  syncWakeLock();
}

function tick(now = Date.now()) {
  if (!running()) return;
  const elapsed = elapsedAt(session, now);
  const frame = workoutFrame(elapsed, plan.length);
  if (!document.hidden && previousElapsed !== null) {
    const work = elapsed - PREP_MS;
    const boundary = frame.phase === 'complete' ? plan.length * INTERVAL_MS
      : frame.phase === 'work' ? Math.floor(work / INTERVAL_MS) * INTERVAL_MS : null;
    if (boundary !== null && previousElapsed < PREP_MS + boundary && work - boundary < 500) {
      cue(frame.phase === 'complete' ? 'complete' : 'transition');
    } else if (frame.phase === 'work' && frame.seconds <= 3) {
      const mark = boundary + (60 - frame.seconds) * 1_000;
      if (previousElapsed < PREP_MS + mark && work - mark < 500) cue('countdown');
    }
  }
  previousElapsed = document.hidden ? null : elapsed;
  if (frame.phase === 'complete') {
    session = { accumulated: PREP_MS + plan.length * INTERVAL_MS, startedAt: null, complete: true };
    stopTicking();
  }
  paintWorkout(frame);
}

function startTicking() {
  previousElapsed = elapsedAt(session, Date.now());
  tick();
  if (running()) {
    ticking = setInterval(tick, 100);
    syncWakeLock();
  }
}

timerAction.addEventListener('click', () => {
  unlockAudio();
  const now = Date.now();
  if (running()) {
    tick(now);
    if (!running()) return;
    session.accumulated = elapsedAt(session, now);
    session.startedAt = null;
    stopTicking();
    paintWorkout();
  } else {
    if (!session || session.complete) {
      plan = makePlan(data.preferences);
      session = { accumulated: 0, startedAt: now, complete: false };
    } else {
      session.startedAt = now;
    }
    startTicking();
  }
});
endButton.addEventListener('click', () => {
  if (!window.confirm('End this workout? Working sets will stay unchanged.')) return;
  session = null;
  stopTicking();
  resetPreview();
  timerAction.focus();
});

function reconcile() {
  previousElapsed = null;
  tick();
  syncWakeLock();
}
document.addEventListener('visibilitychange', reconcile);
window.addEventListener('pageshow', reconcile);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Offline setup failed:', error));
}
