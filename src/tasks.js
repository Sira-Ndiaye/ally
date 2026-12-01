'use strict';
// The Tasks tab's list: Jira tickets and personal todos together.
// Shared by the renderer (as window.Tasks) and the unit tests (as a CommonJS module).
(function (root) {
  const CATS = ['todo', 'doing', 'done'];
  const RANK = { P1: 0, P2: 1, P3: 2 };

  // Todos saved before Ally only had done or not.
  const todoState = (t) => (CATS.includes(t.s) ? t.s : t.d ? 'done' : 'todo');

  // Moves a todo to a state, keeping `d` and `doneAt` (used to purge old done todos) in step.
  function setTodoState(t, s, now) {
    t.s = s;
    t.d = s === 'done';
    t.doneAt = t.d ? (t.doneAt || now) : null;
    return t;
  }

  // A todo has no Jira workflow: its three states have names of their own.
  const STATE_LABEL = { todo: 'To Do', doing: 'In Progress', done: 'Done' };
  const fromTodos = (todos) => todos.map((t, i) => ({
    kind: 'todo', i, summary: t.t, p: t.p, due: t.due || null, status: STATE_LABEL[todoState(t)], cat: todoState(t),
  }));

  // Mine: your Jira tickets (the search brings only those assigned to you). Personal: todos.
  const scopesOf = (item) => (item.kind === 'todo' ? ['personal'] : item.assignee?.me ? ['mine'] : []);

  // A status is its name and category, so a todo's Done and a Jira "Done" are one.
  const statusKey = (s) => `${s.cat}:${String(s.status ?? s.name).toLowerCase()}`;
  // sel.shown holds only what you chose, { statusKey: true | false }. Otherwise everything
  // but done shows, including statuses added to the workflow later.
  const inStatus = (s, sel) => sel.shown[statusKey(s)] ?? s.cat !== 'done';
  const inScope = (item, sel) => !sel.scope.size || scopesOf(item).some((s) => sel.scope.has(s));

  // The status chips, [{ key, name, cat, n, on }]: each workflow in its own order, then
  // statuses only a ticket has, then the todos'. n counts what it would show in this scope.
  function statuses(workflows, items, sel) {
    const out = new Map();
    const add = (s, name) => {
      const key = statusKey(s);
      if (!out.has(key)) out.set(key, { key, name, cat: s.cat, n: 0, on: inStatus(s, sel) });
      return out.get(key);
    };
    for (const w of workflows) for (const s of w.statuses) add(s, s.name);
    for (const it of items) if (it.kind === 'jira' && it.status) add(it, it.status);
    for (const cat of CATS) add({ cat, name: STATE_LABEL[cat] }, STATE_LABEL[cat]);
    for (const it of items) if (it.status && inScope(it, sel)) add(it, it.status).n++;
    return [...out.values()];
  }

  // Each scope chip counts what it would show with the statuses as they are.
  function counts(items, sel) {
    const scope = { mine: 0, personal: 0 };
    for (const it of items) if (inStatus(it, sel)) for (const s of scopesOf(it)) scope[s]++;
    return { scope };
  }

  const filter = (items, sel) => items.filter((it) => inStatus(it, sel) && inScope(it, sel));

  // Open before done, then by due date (none last), then priority, then key.
  function sort(items) {
    return [...items].sort((a, b) =>
      (a.cat === 'done') - (b.cat === 'done') ||
      (a.due || '9999').localeCompare(b.due || '9999') ||
      RANK[a.p] - RANK[b.p] ||
      String(a.key || '').localeCompare(String(b.key || ''), 'en', { numeric: true }));
  }

  const api = { CATS, STATE_LABEL, todoState, setTodoState, fromTodos, scopesOf, statusKey, inStatus, statuses, counts, filter, sort };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Tasks = api;
})(this);
