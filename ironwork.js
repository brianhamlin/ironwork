export const STORAGE_KEY = 'ironwork.v1';
export const PREP_MS = 5_000;
export const INTERVAL_MS = 60_000;
export const STATIONS = {
  swings: 'Kettlebell swings', press: 'Shoulder press', squats: 'Goblet squats',
  pushups: 'Push-ups', chinups: 'Chin-ups',
};
export const ORDER = Object.keys(STATIONS);
export const KETTLEBELL = ORDER.slice(0, 3);
export const EXERCISES = [
  { id: 'swings', name: STATIONS.swings, weight: 16, min: 15, max: 20, reps: [15, 15, 15, 15] },
  { id: 'right', name: 'Right shoulder press', weight: 12, min: 5, max: 8, reps: [5, 5, 5, 5] },
  { id: 'left', name: 'Left shoulder press', weight: 12, min: 5, max: 8, reps: [5, 5, 5, 5] },
  { id: 'squats', name: STATIONS.squats, weight: 16, min: 8, max: 12, reps: [8, 8, 8, 8] },
  { id: 'pushups', name: STATIONS.pushups, weight: null, min: 5, max: 15, reps: [5, 5, 5, 5] },
  { id: 'chinups', name: STATIONS.chinups, weight: null, min: 2, max: 8, reps: [2, 2, 3, 2] },
];
export const MAX_REPS = 999;
export const MAX_WEIGHT = 999;
export const DIFFICULTY_LENGTH = 48;

export function defaults() {
  return {
    version: 1,
    exercises: Object.fromEntries(EXERCISES.map(({ id, weight, min, max, reps }) =>
      [id, { weight, min, max, reps: [...reps], difficulty: '' }])),
    preferences: { sound: true, layout: 'rounds', order: [...ORDER] },
  };
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value, min = 0) => Number.isInteger(value) && value >= min && value <= MAX_REPS;

export function validExercise(exercise, weighted) {
  return record(exercise)
    && (weighted ? Number.isFinite(exercise.weight) && exercise.weight > 0 && exercise.weight <= MAX_WEIGHT : exercise.weight === null)
    && count(exercise.min, 1) && count(exercise.max, exercise.min)
    && Array.isArray(exercise.reps) && exercise.reps.length === 4 && exercise.reps.every(rep => count(rep))
    && typeof exercise.difficulty === 'string' && exercise.difficulty.length <= DIFFICULTY_LENGTH
    && (!weighted || exercise.difficulty === '');
}

export function parseBackup(text) {
  const data = JSON.parse(text);
  if (!record(data) || data.version !== 1 || !record(data.exercises) || !record(data.preferences)) {
    throw new Error('Expected an Ironwork version 1 backup.');
  }
  const { sound, layout, order } = data.preferences;
  if (typeof sound !== 'boolean' || !['rounds', 'blocks'].includes(layout)
    || !Array.isArray(order) || order.length !== ORDER.length
    || !ORDER.every(id => order.includes(id))) {
    throw new Error('Invalid workout preferences.');
  }
  const exercises = Object.fromEntries(EXERCISES.map(({ id, name, weight: initialWeight }) => {
    const exercise = data.exercises[id];
    if (!validExercise(exercise, initialWeight !== null)) throw new Error(`Invalid settings for ${name}.`);
    const { weight, min, max, reps, difficulty } = exercise;
    return [id, { weight, min, max, reps, difficulty: difficulty.trim() }];
  }));
  return { version: 1, exercises, preferences: { sound, layout, order } };
}

export function ready(exercise) {
  return exercise.reps.every(rep => rep >= exercise.max);
}

export function adjustRep(exercise, index, delta) {
  const value = exercise.reps[index];
  exercise.reps[index] = delta > 0 ? Math.max(value, Math.min(exercise.max, value + 1)) : Math.max(0, value - 1);
}

export function advance(exercise, next) {
  if (!ready(exercise)) return null;
  const weighted = exercise.weight !== null;
  if (weighted ? !(Number.isFinite(next) && next > exercise.weight && next <= MAX_WEIGHT)
    : !(typeof next === 'string' && next.trim() && next.trim().length <= DIFFICULTY_LENGTH
      && next.trim().toLowerCase() !== exercise.difficulty.toLowerCase())) return null;
  return {
    ...exercise,
    weight: weighted ? next : null,
    difficulty: weighted ? '' : next.trim(),
    reps: Array(4).fill(exercise.min),
  };
}

export function stationGroups({ layout, order }) {
  return layout === 'blocks'
    ? [order.filter(id => KETTLEBELL.includes(id)), order.filter(id => !KETTLEBELL.includes(id))]
    : [order];
}

export function makePlan(preferences) {
  const plan = [];
  for (const group of stationGroups(preferences)) {
    for (let set = 0; set < 4; set++) {
      for (const id of group) plan.push({ id, set });
    }
  }
  return plan;
}

export function workoutFrame(elapsed, intervals) {
  const duration = intervals * INTERVAL_MS;
  const work = Math.min(duration, Math.max(0, elapsed - PREP_MS));
  if (elapsed < PREP_MS) return { phase: 'prep', index: 0, seconds: Math.ceil((PREP_MS - elapsed) / 1_000), work };
  if (work >= duration) return { phase: 'complete', index: intervals, seconds: 0, work };
  return { phase: 'work', index: Math.floor(work / INTERVAL_MS), seconds: 60 - Math.floor(work % INTERVAL_MS / 1_000), work };
}

export function elapsedAt(session, now) {
  return session.accumulated + (session.startedAt === null ? 0 : Math.max(0, now - session.startedAt));
}
