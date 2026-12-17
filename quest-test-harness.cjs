'use strict';
/* Shared jsdom seeding for Quest suites.
 *
 * URLs no longer carry a specific problem, level, or reward draw:
 * parent configuration comes from localStorage and a specific
 * exercise is an already-committed journey exercise in
 * sessionStorage. Suites seed those real surfaces instead of
 * relying on retired URL overrides. */
const PV = require('./pattern-victories.js');
const { freshSession } = require('./quest-progression.js');

function envProfile(pathname) {
  const path = pathname || '/test/';
  if (path.includes('/aliya/')) return { env: '/aliya/', profile: 'aliya' };
  if (path.includes('/ayan/')) return { env: '/ayan/', profile: 'ayan' };
  if (path.includes('/test/')) return { env: '/test/', profile: 'default' };
  return { env: '/', profile: 'default' };
}

function seedParentConfig(w, options = {}) {
  const { env, profile } = envProfile(options.path);
  const operations = options.operations || (options.quest
    ? { addition: options.quest === 'addition', cancellation: options.quest === 'cancellation' }
    : { addition: true, cancellation: true });
  const config = {
    version: 2,
    operations,
    modes: options.modes || { guided: true, free: true },
    independentAnswers: options.independentAnswers !== false && profile !== 'aliya',
    range: options.range || { lower: 0, upper: 100 }
  };
  if (options.needsResolution) config.needsResolution = options.needsResolution;
  w.localStorage.setItem(`quest-config:${env}:${profile}`, JSON.stringify(config));
  return config;
}

function sessionKey(pathname) {
  const { env, profile } = envProfile(pathname);
  return `counting-worlds:quest-profile:${env}:${profile}`;
}

function seedSession(w, options = {}) {
  const key = options.sessionKey || sessionKey(options.path);
  let session = options.session;
  if (!session) {
    session = freshSession();
    session.pattern = PV.createState();
    session.dueIn = options.dueIn === undefined ? 99 : options.dueIn;
    session.sincePower = 99;
  }
  if (options.pattern) session.pattern = options.pattern;
  if (options.dueIn !== undefined) session.dueIn = options.dueIn;
  if (options.active) {
    const active = options.active;
    session.journey = session.journey || {};
    session.journey.sessionId = session.journey.sessionId || 'test-session';
    session.journey.nextId = Math.max(session.journey.nextId || 1, 2);
    session.journey.active = {
      id: `${session.journey.sessionId}:1`,
      kind: active.kind || 'ordinary',
      operation: active.operation,
      a: active.a,
      b: active.b,
      mode: active.mode === undefined ? null : active.mode,
      range: active.range || options.range || { lower: 0, upper: 100 },
      choice: active.choice || null,
      assisted: !!active.assisted
    };
    session.journey.obligation = active.obligation || null;
    session.journey.reservation = active.reservation || null;
    session.journey.presentation = active.presentation || null;
    session.journey.reservationOperation = active.reservationOperation || null;
    session.nextOrdinaryOperation = active.operation;
    session.operationRun = { operation: active.operation, count: 1 };
  }
  w.sessionStorage.setItem(key, JSON.stringify(session));
  return session;
}

function seedQuest(w, options = {}) {
  seedParentConfig(w, options);
  if (options.session || options.active || options.pattern || options.dueIn !== undefined) {
    return seedSession(w, options);
  }
  return null;
}

module.exports = { envProfile, seedParentConfig, seedSession, seedQuest, sessionKey };
