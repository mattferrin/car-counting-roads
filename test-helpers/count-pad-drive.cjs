'use strict';
/* The Count suites' ONE pad drive (extracted when the
 * settled-taps suite's copy of the entry-package suite's
 * drive tripped the duplication ratchet — copies removed,
 * never baselined): the CountPad factory over stub state,
 * in a bare jsdom whose only scripts are the ledger and
 * the pad itself. Speech is counted at the pad's own
 * door (deps), so hearing is pinned on the calls
 * themselves; the completion is counted at its stub. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');

function padDrive(cur, lock) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="digit-pad"></div></body>',
    { runScripts: 'dangerously' });
  const doc = dom.window.document;
  dom.window.eval(fs.readFileSync(path.join(ROOT, 'solve-submit-ledger.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(ROOT, 'count-pad.js'), 'utf8'));
  const spoken = [];
  let completed = 0;
  const pad = dom.window.CountPad.create({
    $: (id) => doc.getElementById(id),
    el: (tag, cls) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      return n;
    },
    Bank: { digitsOf: (v) => String(v).split('') },
    Ledger: dom.window.SolveSubmitLedger,
    getCur: () => cur,
    getResultLock: () => lock || null,
    cutFeedback: () => {},
    speakWrongName: (v) => spoken.push(v),
    renderEquation: () => {},
    completeEncounter: () => { completed++; },
  });
  pad.buildPad();
  const key = (d) => doc.querySelector(`#digit-pad [data-digit="${d}"]`);
  const act = (a) => doc.querySelector(`#digit-pad [data-action="${a}"]`);
  return { dom, pad, key, act, spoken,
    completed: () => completed };
}

module.exports = { padDrive };
