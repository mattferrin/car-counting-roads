/* The rotation's durable record: per-item stage and
 * retirement, per rotation subject, kept across sessions
 * (the age-presets audit, 2026-12-31).
 *
 * What this remembers is exactly the rotation's own
 * snapshot — which items are in the working trio, at which
 * stage each stands, which have graduated (retired) and
 * which rest — and nothing else: no scores, no error
 * counts, no timings, no model of the child. The rotation
 * (reading-rotation.js) remains the one judge of stage and
 * graduation; this module only carries its verdicts from
 * one day to the next, so Tuesday starts where Monday
 * ended instead of at the shallow end of the bank.
 *
 * The record is keyed per environment (the profiles' own
 * rule: '/test/' in the path means the test environment) and
 * per PROFILE — the app's own scoping for everything a child
 * earns, so siblings on one device never overwrite each
 * other's progress — and held per subject-and-operation,
 * each entry carrying the SIGNATURE of the session that
 * wrote it: the subject's eligible bank plus its working
 * band. A changed age, span or band changes the signature,
 * and a stale entry is then ignored, never merged:
 * yesterday's progress under yesterday's settings must not
 * leak into today's.
 *
 * Only ORDINARY sessions read or write the record. A
 * scenario session (a state link, a pinned preview) is a
 * look, not a day of play: it neither restores progress nor
 * records any — the callers decide ordinariness and say so.
 *
 * Storage is lazy and defensive throughout: the record is
 * read and written through localStorage at call time, and
 * any failure (no storage, a corrupt value, a full quota)
 * reads as "no record" and writes as a no-op — play is
 * never gated on memory working. */
(function (root) {
  'use strict';

  var KEY_PREFIX = 'mathachoo:rotation-progress:';

  /* The environment segment of the key — the profiles' own
   * rule (profiles.js environmentFor), so this record lives
   * and dies with the same environment split as the parent
   * configuration it complements. */
  function environmentFor(pathname) {
    return String(pathname || '').indexOf('/test/') !== -1 ? '/test/' : '/';
  }

  /* The profile segment of the key: the resolved profile's
   * name (profiles.js's own resolution, 'default' when no
   * profile store answers), kept to key-safe characters. */
  function profileSegment(profile) {
    return String(profile || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  }

  function profileFor(pathname) {
    try {
      var QP = root.QuestProfiles;
      if (QP && QP.loadConfig) {
        return profileSegment(QP.loadConfig(pathname).profileName);
      }
    } catch (e) { /* no profile store: the default profile */ }
    return 'default';
  }

  function keyFor(pathname, profile) {
    return KEY_PREFIX + environmentFor(pathname) + ':' +
      profileSegment(profile);
  }

  /* The record's validator, named in the storage registry:
   * the whole record stands or falls as one value — version
   * 1, a subjects map whose entries each carry a string
   * signature and a rotation snapshot with its two id lists.
   * Anything else reads as no record at all. */
  function validRecord(value) {
    if (!value || typeof value !== 'object' || value.v !== 1) return null;
    var subjects = value.subjects;
    if (!subjects || typeof subjects !== 'object') return null;
    var keys = Object.keys(subjects);
    for (var i = 0; i < keys.length; i++) {
      var entry = subjects[keys[i]];
      if (!entry || typeof entry !== 'object') return null;
      if (typeof entry.sig !== 'string') return null;
      var snap = entry.snap;
      if (!snap || typeof snap !== 'object') return null;
      if (!Array.isArray(snap.active) || !Array.isArray(snap.retired)) return null;
    }
    return value;
  }

  function read(pathname, profile) {
    try {
      var raw = root.localStorage.getItem(keyFor(pathname, profile));
      if (!raw) return null;
      return validRecord(JSON.parse(raw));
    } catch (e) { return null; }
  }

  function write(pathname, profile, record) {
    try {
      root.localStorage.setItem(keyFor(pathname, profile),
        JSON.stringify(record));
    } catch (e) { /* memory is a courtesy, never a gate */ }
  }

  /* The signature a session's progress is filed under: the
   * eligible bank it dealt from and the working band in
   * force (null when no band steered it). Any change to
   * either starts a fresh entry. */
  function signature(bank, band) {
    return JSON.stringify({ bank: bank, band: band || null });
  }

  /* Begin a session's durable life. `rotation` is the fresh
   * rotation the session creator just built; `options.subject`
   * names the record's slot ('words:encoding', …),
   * `options.sig` its signature, `options.ordinary` whether
   * this session is a day of play at all.
   *
   * When an entry under the same signature exists, the
   * rotation is restored from it — the caller then deals
   * from the rotation as it stands (its working trio, its
   * stages, its retirements) instead of seeding an opening.
   * Either way, on an ordinary session every completion the
   * rotation records from here on is persisted the moment it
   * lands, so even a session closed mid-exercise loses
   * nothing already earned. Returns { restored, enabled }:
   * enabled says the record is being kept for this session. */
  function begin(rotation, options) {
    var out = { restored: false, enabled: false };
    if (!rotation || !options || !options.ordinary) return out;
    var pathname = options.pathname;
    var profile = options.profile || profileFor(pathname);
    var record = read(pathname, profile);
    var entry = record && record.subjects[options.subject];
    if (entry && entry.sig === options.sig) {
      try {
        rotation.restore(entry.snap);
        out.restored = true;
      } catch (e) { /* a snapshot the rotation refuses is no record */ }
    }
    var recordCompletion = rotation.record;
    rotation.record = function (id, opts) {
      var result = recordCompletion.call(rotation, id, opts);
      var current = read(pathname, profile) || { v: 1, subjects: {} };
      current.subjects[options.subject] = {
        sig: options.sig, snap: rotation.snapshot()
      };
      write(pathname, profile, current);
      return result;
    };
    out.enabled = true;
    return out;
  }

  var api = {
    KEY_PREFIX: KEY_PREFIX,
    environmentFor: environmentFor,
    keyFor: keyFor,
    validRecord: validRecord,
    read: read,
    signature: signature,
    begin: begin
  };
  root.RotationProgress = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
