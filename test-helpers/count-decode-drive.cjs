'use strict';
/* The Count suites' ONE decoding drive (extracted when
 * the settled-taps suite's copy of the entry-package
 * suite's drive tripped the duplication ratchet —
 * copies removed, never baselined): the CountingDecode
 * module over stub state, in a bare jsdom whose scripts
 * are the ledger, the bank and the module itself. The
 * stub door speaks the bank's counted steps for the
 * requested value and records them; the bare-name door
 * is not stubbed at all, so a call to it would throw —
 * which is itself a pin. The default trio is 5 the
 * target, 6 its rival, 3 the other. */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');

function decodeDom() {
  const dom = new JSDOM('<!DOCTYPE html><body>' +
    '<button id="cq-submit" type="button"></button>' +
    '<div id="cq-submit-home"></div>' +
    '<button id="decode-replay" type="button"></button>' +
    '<div id="digit-zone"></div><div id="quantity-zone"></div>' +
    '<div id="question-box"></div><div id="eq-prompt"></div>' +
    '<div id="count-equation"></div><div id="decode-choices"></div>' +
    '<div id="decode-zone"></div></body>',
    { runScripts: 'dangerously' });
  const doc = dom.window.document;
  dom.window.eval(fs.readFileSync(path.join(ROOT, 'solve-submit-ledger.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(ROOT, 'counting-bank.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(ROOT, 'counting-decode.js'), 'utf8'));
  const Ledger = dom.window.SolveSubmitLedger;
  const Bank = dom.window.CountingBank;
  return { dom, doc, Ledger, Bank };
}

function decodeStub(doc, Bank, Ledger, opts, rec) {
  let state = null;
  let parties = 0;
  const S = {
    $: (id) => doc.getElementById(id),
    el: (tag, cls, text) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    },
    Bank: {
      trioFor: () => opts.trio || [
        { value: 6, role: 'rival' },
        { value: 5, role: 'target' },
        { value: 3, role: 'other' }],
      chantText: () => '',
    },
    span: () => 10,
    theme: () => 'cars',
    carGroup: (value) => {
      const g = doc.createElement('span');
      for (let r = 1; r <= value; r++) {
        const c = doc.createElement('span');
        c.className = 'cq-car';
        c.dataset.count = String(r);
        g.appendChild(c);
      }
      return g;
    },
    cur: () => state,
    setCur: (c) => { state = c; },
    ledger: () => Ledger.forCur(state),
    resultLocked: () => false,
    questionDeferred: () => false,
    speakPromptName: (v) => rec.promptNames.push(v),
    countAloud: (v, onStep) => {
      rec.counts.push(v);
      Bank.countSteps(v).forEach((s) => {
        rec.spoken.push(s);
        if (onStep) onStep(s);
        rec.litSteps.push(doc.querySelectorAll('#decode-choices .cq-car-lit').length);
      });
    },
    show: () => {}, hideCelebration: () => {}, noteChant: () => {},
    rotation: { record: () => [] },
    stats: { encounters: 0, firstTaps: 0 },
    beginResult: () => {}, endResult: () => {},
    playCorrectFor: (v, done) => done(),
    showParty: () => { parties++; },
  };
  return { S, cur: () => state, parties: () => parties };
}

function decodeDrive(opts) {
  opts = opts || {};
  const env = decodeDom();
  const rec = { counts: [], spoken: [], litSteps: [], promptNames: [] };
  const stub = decodeStub(env.doc, env.Bank, env.Ledger, opts, rec);
  env.dom.window.CountingDecode.start(stub.S,
    { id: opts.id || '5', stage: opts.stage || 3 });
  const chip = (v) => env.doc.querySelector(`.cq-chip[data-value="${v}"]`);
  const submit = () => env.doc.getElementById('cq-submit');
  return { dom: env.dom, chip, submit, counts: rec.counts,
    spoken: rec.spoken, litSteps: rec.litSteps,
    promptNames: rec.promptNames,
    litOn: (v) => chip(v).querySelectorAll('.cq-car-lit').length,
    cur: stub.cur, parties: stub.parties };
}

module.exports = { decodeDom, decodeStub, decodeDrive };
