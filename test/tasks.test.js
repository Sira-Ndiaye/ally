'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../src/tasks');

const ticket = (key, o = {}) => ({ kind: 'jira', key, summary: key, cat: 'todo', p: 'P2', due: null, assignee: null, labels: [], watching: false, ...o });
const me = { name: 'Me', initials: 'ME', me: true };
const other = { name: 'Awa Kane', initials: 'AK', me: false };
const sel = (shown = {}, scope = []) => ({ shown, scope: new Set(scope) });

test('todos saved before Ally become To Do or Done; states keep done and doneAt in step', () => {
  assert.equal(T.todoState({ d: false }), 'todo');
  assert.equal(T.todoState({ d: true }), 'done');
  assert.equal(T.todoState({ s: 'doing', d: false }), 'doing');
  const t = { t: 'x', d: false, doneAt: null };
  T.setTodoState(t, 'done', 5);
  assert.deepStrictEqual([t.s, t.d, t.doneAt], ['done', true, 5]);
  T.setTodoState(t, 'todo', 9);
  assert.deepStrictEqual([t.s, t.d, t.doneAt], ['todo', false, null]);
});

test('scopes: mine (your Jira tickets) and personal (your todos)', () => {
  assert.deepStrictEqual(T.scopesOf(ticket('A-1', { assignee: me, watching: true, labels: ['mvp2'] })), ['mine']);
  assert.deepStrictEqual(T.scopesOf(ticket('A-2', { assignee: other, watching: true })), []);
  assert.deepStrictEqual(T.scopesOf({ kind: 'todo', cat: 'todo' }), ['personal']);
});

const FLOW = [{ key: 'A', at: 0, statuses: [{ name: 'À faire', cat: 'todo' }, { name: 'En cours', cat: 'doing' }, { name: 'Dev testing', cat: 'doing' }, { name: 'Terminé', cat: 'done' }] }];
const work = [
  ticket('A-1', { assignee: me, status: 'À faire' }),
  ticket('A-2', { assignee: me, status: 'Dev testing', cat: 'doing' }),
  ticket('A-3', { assignee: me, status: 'Terminé', cat: 'done' }),
  ...T.fromTodos([{ t: 'dentist', p: 'P2', d: false, due: '2026-11-17' }]),
];

test('every status but done shows, until you hide it; a status with no choice follows that rule', () => {
  const keys = (s) => T.filter(work, s).map((i) => i.key || i.summary);
  assert.deepStrictEqual(keys(sel()), ['A-1', 'A-2', 'dentist']);
  assert.deepStrictEqual(keys(sel({ 'doing:dev testing': false })), ['A-1', 'dentist']);
  assert.deepStrictEqual(keys(sel({ 'done:terminé': true })), ['A-1', 'A-2', 'A-3', 'dentist']);
  assert.deepStrictEqual(keys(sel({}, ['mine'])), ['A-1', 'A-2']);
  assert.deepStrictEqual(keys(sel({ 'done:terminé': true, 'doing:dev testing': false }, ['mine'])), ['A-1', 'A-3']);
});

test('chips: the workflow in its order, then other statuses, then the todos\'', () => {
  const c = T.statuses(FLOW, [...work, ticket('B-1', { status: 'Waiting', cat: 'doing' })], sel({ 'doing:dev testing': false }, ['mine']));
  assert.deepStrictEqual(c.map((x) => [x.name, x.n, x.on]), [
    ['À faire', 1, true], ['En cours', 0, true], ['Dev testing', 1, false], ['Terminé', 1, false],
    ['Waiting', 0, true], ['To Do', 0, true], ['In Progress', 0, true], ['Done', 0, false],
  ]);
  assert.deepStrictEqual(T.statuses([], [], sel()).map((x) => x.name), ['To Do', 'In Progress', 'Done']);
  // The todos' states keep their order whatever the todos are in.
  assert.deepStrictEqual(T.statuses([], T.fromTodos([{ t: 'a', d: true }, { t: 'b', s: 'doing' }]), sel()).map((x) => x.name), ['To Do', 'In Progress', 'Done']);
  // A Jira status named like a todo's state is the same chip.
  assert.equal(T.statuses([{ statuses: [{ name: 'DONE', cat: 'done' }] }], [], sel()).filter((x) => x.cat === 'done').length, 1);
});

test('scope chips count what the statuses let through', () => {
  assert.deepStrictEqual(T.counts(work, sel({ 'doing:dev testing': false })).scope, { mine: 1, personal: 1 });
});

test('sort: open first, then due date (none last), priority, key', () => {
  const items = [
    ticket('A-10', { due: null, p: 'P1' }),
    ticket('A-2', { due: '2026-11-20', p: 'P3' }),
    ticket('A-9', { due: '2026-11-20', p: 'P1' }),
    ticket('A-1', { due: '2026-11-01', cat: 'done' }),
    ticket('A-3', { due: null, p: 'P1' }),
  ];
  assert.deepStrictEqual(T.sort(items).map((i) => i.key), ['A-9', 'A-2', 'A-3', 'A-10', 'A-1']);
});
