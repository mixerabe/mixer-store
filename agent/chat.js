// The Agent: the space's agents' chats, each never an object, the same chat wherever it's shown, what's open beside it
// offered as what a message is about. Its views: a chat (what was said, streamed as it comes; each turn's steps, folded;
// what the turn asks of the user, as cards; and the composer), the chats, and the agents. The chats run in the engine
// (agent/), which tells the shell everything as it comes, and the shell tells this page (`mixer.agents.listen`): the page
// only shows them and sends what the user says (`mixer.agents.call`, `upload`). The chat shown, and what's typed and not
// sent, are kept for the browser's tab (sessionStorage), so every copy of it (another panel, the bar's window) shows the
// same, and follows it.
import { markdown } from './markdown.js';

const EFFORT_NAMES = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max' };
const EFFORTS = Object.keys(EFFORT_NAMES);
/** How a chat works, each its label and what it says of it. */
const MODES = [
  ['ask', 'Ask', 'Ask: it asks before it changes anything'],
  ['act', 'Act', 'Act: it changes things as it goes; only what can’t be undone asks first'],
  ['plan', 'Plan', 'Plan: it changes nothing till you approve its plan'],
];
const MODE_NAMES = Object.fromEntries(MODES.map(([value, label]) => [value, label]));
/** Where the chat is, for the tab (sessionStorage): a chat's id, `new`, `chats`, `agents`, or `agent:<id>` (`agent:new`). */
const WHERE = 'mixer.agent.chat';
/** What's typed in a chat's composer and not sent, for the tab, after its id (`new`, the new chat's). */
const DRAFT = 'mixer.agent.draft.';

const el = (tag, className = '', text) => {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (text !== undefined) made.textContent = text;
  return made;
};
const btn = (label, act, className = '', title = '') => {
  const made = el('button', className, label);
  made.type = 'button';
  if (title) {
    made.title = title;
    made.setAttribute('aria-label', title);
  }
  made.addEventListener('click', (event) => {
    event.stopPropagation();
    act(event);
  });
  return made;
};
/** When, briefly: now, minutes, hours, the day this week, or the date. */
function when(at) {
  const then = new Date(at);
  const ago = (Date.now() - then.getTime()) / 1000;
  if (ago < 60) return 'now';
  if (ago < 3600) return `${Math.floor(ago / 60)}m`;
  if (ago < 86_400) return `${Math.floor(ago / 3600)}h`;
  if (ago < 6 * 86_400) return then.toLocaleDateString('en-US', { weekday: 'short' });
  return then.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
const bytes = (n) => (n < 1024 ? `${n} B` : n < 1 << 20 ? `${Math.round(n / 1024)} KB` : `${(n / (1 << 20)).toFixed(1)} MB`);
const enc = encodeURIComponent;
/** Says what failed: the shell shows it (the runtime tells it of what's left unhandled). */
const say = (error) => void Promise.reject(error instanceof Error ? error : new Error(String(error)));
/** What sessionStorage holds by a key, or keeps there: nothing, where it can't. */
const stored = (key) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};
const store = (key, value) => {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Kept here alone, then.
  }
};
/** The objects a query finds, as first found: followed no longer once they are. */
const found = (query) =>
  new Promise((resolve) => {
    let done = false;
    let stop = () => {};
    stop = mixer.find(query, (objects) => {
      if (done) return;
      done = true;
      stop();
      resolve(objects);
    });
  });

const panel = document.getElementById('chat');
const head = el('div', 'chat-head');
const body = el('div', 'chat-body');
panel.append(head, body);

if (!mixer.agents) {
  body.append(el('div', 'chat-none', 'Your agents aren’t given to this page.'));
} else {
  chat(mixer.agents);
}

function chat(agentsOf) {
  const call = (method, path, data) => agentsOf.call(method, path, data);
  /** The view shown: a chat (none, the new one), the chats, the agents, or an agent (none, a new one). */
  let view = viewOf(stored(WHERE)) ?? { kind: 'chat', id: null };
  let chats = [];
  let agents = [];
  let models = null;
  let thread = null;
  /** The new chat's agent and how it'll work, chosen before its first message. */
  let fresh = { agent: null };
  /** What's typed in each chat's composer and not sent, by its id (`new`): its text, its files, and the objects it mentions, by name. */
  const drafts = new Map();
  /** The objects named in what's shown, as they were found. */
  const known = new Map();
  /** Folds opened (a turn's steps, a thought), by their first item's id. */
  const opened = new Set();
  let sending = false;
  let filter = '';
  /** What this page draws, as the shell last gave it: on an object, its block, with its object; on none, what's open beside it. */
  let seen = null;
  /** What's open beside it that the user took out of what a message is about, till something else is open. */
  let away = null;

  // ---- Where it is ----

  function addressOf(one) {
    if (one.kind === 'chat') return one.id ?? 'new';
    if (one.kind === 'list') return 'chats';
    if (one.kind === 'agents') return 'agents';
    return `agent:${one.id ?? 'new'}`;
  }
  function viewOf(address) {
    if (!address) return null;
    if (address === 'new') return { kind: 'chat', id: null };
    if (address === 'chats') return { kind: 'list' };
    if (address === 'agents') return { kind: 'agents' };
    if (address.startsWith('agent:')) return { kind: 'agent', id: address.slice(6) === 'new' ? null : address.slice(6) };
    return { kind: 'chat', id: address };
  }
  /** Keeps where it is, for every copy of it in the tab to follow. */
  const keep = () => store(WHERE, addressOf(view));
  /** Goes to another view, every copy following, and draws it. */
  function go(next, focus = true) {
    view = next;
    keep();
    void draw(focus).catch(say);
  }

  /** What's open beside it, an object: what a message is about, unless it's taken out. */
  function context() {
    const one = seen?.object ?? (seen?.open?.kind === 'object' ? seen.open : null);
    return one ? { id: one.id, name: one.name, icon: one.icon, typeName: one.typeName } : null;
  }
  const visible = () => document.visibilityState === 'visible';

  // ---- What the engine tells ----

  let listing;
  function relist() {
    clearTimeout(listing);
    listing = setTimeout(() => void readList().catch(() => undefined), 120);
  }
  async function readList() {
    chats = await call('GET', '/chats');
    if (view.kind === 'list') drawList();
    if (view.kind === 'chat') drawHead();
  }
  /** What's heard of each chat being read (`openChat`), by its id: applied once it's read. */
  const readingOf = new Map();
  function heard(said) {
    // Mixer's reached again (restarted), or the shell's following it anew: the chats, and the chat shown, read again, as they are now.
    if (said.kind === 'open') {
      relist();
      const id = thread?.id;
      if (id) void openChat(id, false).then(() => view.kind === 'chat' && view.id === id && drawChat(), () => undefined);
      return;
    }
    // The shell asks it to show a chat (Sort with, from the Inbox).
    if (said.kind === 'show') {
      if (typeof said.chat === 'string') go({ kind: 'chat', id: said.chat });
      return;
    }
    if (said.kind === 'list') return relist();
    // Said of a chat being read: its items and how it is are kept, to apply once it's read (what it's written meanwhile
    // comes whole as its item).
    const reading = readingOf.get(said.chat);
    if (reading && (said.kind === 'item' || said.kind === 'status')) reading.push(said);
    if (!thread || said.chat !== thread.id) return;
    if (said.kind === 'delta') {
      const now = thread.streaming.get(said.delta.id) ?? { kind: said.delta.kind, text: '' };
      now.text += said.delta.add;
      thread.streaming.set(said.delta.id, now);
    } else if (said.kind === 'item') {
      thread.streaming.delete(said.item.id);
      const at = thread.items.findIndex((one) => one.id === said.item.id);
      if (at >= 0) thread.items[at] = said.item;
      else thread.items.push(said.item);
    } else if (said.kind === 'status') {
      thread.status = said.status;
      // A turn ended (stopped, failed), what was still streaming of it is gone with it; seen as it ended, it's seen.
      if (!said.status.running) {
        thread.streaming.clear();
        if (view.kind === 'chat' && view.id === said.chat && visible()) void call('POST', `/chats/${enc(said.chat)}`, { seen: true }).catch(() => undefined);
      }
      if (said.context !== undefined) thread.context = said.context;
      drawFoot();
    }
    later();
  }
  let drawing = 0;
  /** Draws the chat again, once by the next frame, however much was told meanwhile. */
  function later() {
    if (drawing) return;
    drawing = requestAnimationFrame(() => {
      drawing = 0;
      if (view.kind === 'chat') drawThread();
    });
  }

  // ---- Drawing ----

  async function draw(focus = false) {
    if (view.kind === 'chat') {
      // A chat gone (deleted elsewhere), the chats are shown instead.
      if (view.id && thread?.id !== view.id) {
        try {
          await openChat(view.id, false);
        } catch {
          view = { kind: 'list' };
          keep();
          return draw(focus);
        }
      }
      if (!view.id) thread = null;
      drawChat(focus);
    } else if (view.kind === 'list') {
      chats = await call('GET', '/chats');
      drawList(focus);
    } else {
      agents = await call('GET', '/agents');
      if (view.kind === 'agents') drawAgents(focus);
      else drawAgent(focus);
    }
  }

  async function openChat(id, redraw = true) {
    const heardMeanwhile = [];
    readingOf.set(id, heardMeanwhile);
    let read;
    try {
      read = await call('GET', `/chats/${enc(id)}`);
    } finally {
      if (readingOf.get(id) === heardMeanwhile) readingOf.delete(id);
    }
    thread = { id, items: read.items, streaming: new Map(read.streaming.map(({ id: one, ...rest }) => [one, rest])), status: read.status, context: read.context };
    for (const said of heardMeanwhile) {
      if (said.kind === 'item') {
        thread.streaming.delete(said.item.id);
        const at = thread.items.findIndex((one) => one.id === said.item.id);
        if (at >= 0) thread.items[at] = said.item;
        else thread.items.push(said.item);
      } else {
        thread.status = said.status;
        if (said.context !== undefined) thread.context = said.context;
      }
    }
    const at = chats.findIndex((one) => one.id === id);
    if (at >= 0) chats[at] = read.chat;
    else chats.unshift(read.chat);
    view = { kind: 'chat', id };
    keep();
    if (redraw) drawChat(true);
  }

  function headButton(label, title, act) {
    return btn(label, act, 'chat-icon', title);
  }

  function drawHead() {
    if (view.kind !== 'chat') return;
    const id = view.id;
    const chat = id ? chats.find((one) => one.id === id) : undefined;
    const list = headButton('☰', 'Chats', () => go({ kind: 'list' }));
    const title = el('div', 'chat-title');
    if (chat) {
      const name = btn(chat.title, () => rename(name, chat), 'chat-name', 'Rename');
      name.textContent = chat.title;
      title.append(name, el('span', 'chat-agent', chat.agentName));
    } else {
      title.append(el('span', 'chat-name static', 'New chat'));
      const agent = agentOf(fresh.agent);
      const pick = btn(`${agent?.name ?? 'Claude'} ▾`, (event) => pickAgent(event.currentTarget, event.detail === 0), 'chat-agent pick', 'Choose the agent');
      if (agents.length < 2) pick.disabled = true;
      title.append(pick);
    }
    const make = headButton('＋', 'New chat', (event) => startNew(event.currentTarget, event.detail === 0));
    const parts = [list, title, make];
    if (chat) parts.push(headButton('⋯', 'More', (event) => chatMenu(event.currentTarget, chat, event.detail === 0)));
    head.replaceChildren(...parts);
  }

  function rename(name, chat) {
    const input = el('input', 'chat-rename');
    input.value = chat.title;
    input.setAttribute('aria-label', "The chat's title");
    let done = false;
    const keepIt = (save) => {
      if (done) return;
      done = true;
      const title = input.value.trim();
      if (save && title !== '' && title !== chat.title) void call('POST', `/chats/${enc(chat.id)}`, { title }).then(() => relist(), say);
      chat.title = save && title ? title : chat.title;
      drawHead();
    };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') keepIt(true);
      if (event.key === 'Escape') {
        event.preventDefault();
        keepIt(false);
      }
    });
    input.addEventListener('blur', () => keepIt(true));
    name.replaceWith(input);
    input.focus();
    input.select();
  }

  function chatMenu(from, chat, keyboard) {
    menu(
      from,
      [
        ['Rename…', () => rename(head.querySelector('.chat-name') ?? from, chat)],
        null,
        ['Delete…', () => confirm(from, `Delete “${chat.title}” for good? It can’t be put back.`, 'Delete', () => void forget(chat.id).catch(say), keyboard)],
      ],
      keyboard,
      'Chat',
    );
  }

  async function forget(id) {
    await call('DELETE', `/chats/${enc(id)}`);
    drafts.delete(id);
    store(DRAFT + id, null);
    chats = chats.filter((one) => one.id !== id);
    if (view.kind === 'chat' && view.id === id) {
      thread = null;
      view = { kind: 'list' };
      keep();
    }
    await draw();
  }

  function agentOf(id) {
    return agents.find((one) => one.id === id) ?? agents[0];
  }

  function pickAgent(from, keyboard) {
    menu(
      from,
      agents.map((agent) => [
        agent.name,
        () => {
          fresh = { agent: agent.id };
          drawChat(true);
        },
      ]),
      keyboard,
      'Agent',
    );
  }

  /** ＋: a new chat, with the agent chosen in a menu when there's more than one. */
  function startNew(from, keyboard) {
    const begin = (agent) => {
      fresh = { agent };
      thread = null;
      go({ kind: 'chat', id: null });
    };
    if (agents.length < 2) return begin(agents[0]?.id ?? null);
    menu(from, agents.map((agent) => [agent.name, () => begin(agent.id)]), keyboard, 'New chat with');
  }

  // The chat: its thread, what it asks, what's waiting, and the composer.
  const scroll = el('div', 'chat-scroll');
  const threadBox = el('div', 'chat-thread');
  scroll.append(threadBox);
  const asksBox = el('div', 'chat-asks');
  const waitingBox = el('div', 'chat-waiting');
  const composer = el('div', 'chat-composer');
  const chipsBox = el('div', 'chat-chips');
  const field = el('textarea', 'chat-field');
  field.rows = 1;
  field.setAttribute('aria-label', 'Message');
  const picker = el('input');
  picker.type = 'file';
  picker.multiple = true;
  picker.hidden = true;
  const foot = el('div', 'chat-foot');
  composer.append(chipsBox, field, picker, foot);
  const items = new Map();

  const draftKey = () => (view.kind === 'chat' && view.id ? view.id : 'new');
  /** What's typed in a chat's composer and not sent: its files this page's alone, its text and mentions the tab's. */
  function draftOf(key = draftKey()) {
    let draft = drafts.get(key);
    if (!draft) {
      const kept = readDraft(stored(DRAFT + key));
      drafts.set(key, (draft = { text: kept.text, files: [], mentions: kept.mentions }));
    }
    return draft;
  }
  function readDraft(said) {
    try {
      const kept = JSON.parse(said ?? 'null');
      if (kept && typeof kept.text === 'string') return { text: kept.text, mentions: new Map(Array.isArray(kept.mentions) ? kept.mentions : []) };
    } catch {
      // Unreadable, it's nothing.
    }
    return { text: '', mentions: new Map() };
  }
  /** Keeps what's typed of a chat for the tab, every copy following it: none, nothing. */
  function keepDraft(key, draft) {
    store(DRAFT + key, draft.text === '' ? null : JSON.stringify({ text: draft.text, mentions: [...draft.mentions] }));
  }

  function drawChat(focus = false) {
    drawHead();
    body.replaceChildren(scroll, asksBox, waitingBox, composer);
    const draft = draftOf();
    field.value = draft.text;
    field.placeholder = view.kind === 'chat' && view.id ? 'Reply…' : `Ask ${agentOf(fresh.agent)?.name ?? 'Claude'} anything; @ to mention an object`;
    items.clear();
    drawThread(true);
    drawFoot();
    drawChips();
    if (focus) field.focus({ preventScroll: true });
  }

  function drawThread(bottom = false) {
    const near = bottom || scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 80;
    const nodes = [];
    if (!thread) {
      const agent = agentOf(fresh.agent);
      const hello = el('div', 'chat-hello');
      hello.append(el('div', 'chat-hello-name', agent?.name ?? 'Claude'), el('div', 'chat-hello-hint', 'Ask anything about your Mixer, or have it done. Type @ to mention an object; drop files to send them.'));
      threadBox.replaceChildren(hello);
      drawAsks();
      return;
    }
    const all = [...thread.items];
    for (const [id, one] of thread.streaming) if (!all.some((item) => item.id === id)) all.push({ kind: one.kind, id, text: one.text });
    // Turns: each from what the user said to what's next said.
    const turns = [];
    for (const item of all) {
      if (item.kind === 'user' || turns.length === 0) turns.push([]);
      turns.at(-1).push(item);
    }
    turns.forEach((turn, n) => {
      const last = n === turns.length - 1;
      const running = last && thread.status.running;
      let steps = [];
      const flush = () => {
        if (steps.length > 0) nodes.push(stepsNode(steps, running));
        steps = [];
      };
      const todos = turn.filter((item) => item.kind === 'todo');
      for (const item of turn) {
        if (item.kind === 'step') {
          steps.push(item);
          continue;
        }
        if (item.kind === 'thinking' && steps.length > 0) continue;
        flush();
        if (item.kind === 'todo' && item !== todos.at(-1)) continue;
        nodes.push(itemNode(item, thread.streaming.has(item.id)));
      }
      flush();
      if (!running) {
        const changed = [...new Set(turn.flatMap((item) => (item.kind === 'step' && item.state === 'done' ? item.changed : [])))];
        if (changed.length > 0) nodes.push(changedNode(changed));
      }
    });
    if (thread.status.running && !thread.streaming.size && thread.status.asks.length === 0) {
      const dots = el('div', 'chat-working');
      dots.append(el('span'), el('span'), el('span'));
      dots.setAttribute('aria-label', 'Working');
      nodes.push(dots);
    }
    if (!same(threadBox, nodes)) threadBox.replaceChildren(...nodes);
    if (near) scroll.scrollTop = scroll.scrollHeight;
    drawAsks();
  }

  function same(box, nodes) {
    return box.children.length === nodes.length && nodes.every((node, n) => box.children[n] === node);
  }

  function cached(id, sign, make) {
    const had = items.get(id);
    if (had && had.sign === sign) return had.node;
    const node = make();
    items.set(id, { sign, node });
    return node;
  }

  function itemNode(item, streaming) {
    const sign = JSON.stringify(item) + String(streaming) + String(opened.has(item.id));
    return cached(item.id, sign, () => {
      switch (item.kind) {
        case 'user': {
          const node = el('div', 'chat-user');
          const text = el('div', 'chat-bubble');
          text.innerHTML = markdown(item.text);
          node.append(text);
          if (item.files.length > 0) {
            const files = el('div', 'chat-files');
            for (const path of item.files) files.append(fileChip(path));
            node.append(files);
          }
          return node;
        }
        case 'text': {
          const node = el('div', `chat-answer${streaming ? ' streaming' : ''}`);
          node.innerHTML = markdown(item.text);
          if (!streaming && item.text.trim()) {
            const copy = btn('Copy', () => {
              void navigator.clipboard.writeText(item.text).then(() => {
                copy.textContent = 'Copied';
                setTimeout(() => (copy.textContent = 'Copy'), 1200);
              }, say);
            }, 'chat-copy');
            node.append(copy);
          }
          return node;
        }
        case 'thinking':
          return fold(item.id, streaming ? 'Thinking…' : 'Thought it through', () => {
            const text = el('div', 'chat-thought');
            text.innerHTML = markdown(item.text);
            return [text];
          });
        case 'todo': {
          const node = el('div', 'chat-todo');
          for (const todo of item.todos) {
            const row = el('div', `todo ${todo.status}`);
            row.append(el('span', 'mark', todo.status === 'completed' ? '☑' : todo.status === 'in_progress' ? '◐' : '☐'), el('span', 'what', todo.content));
            node.append(row);
          }
          return node;
        }
        case 'notice':
          return el('div', `chat-notice ${item.tone}`, item.text);
        default:
          return el('div');
      }
    });
  }

  /** A fold: its summary, a click opening what's under it. */
  function fold(id, summary, inside, className = '') {
    const node = el('div', `chat-fold ${className}${opened.has(id) ? ' open' : ''}`);
    const toggle = btn(`${opened.has(id) ? '▾' : '▸'} ${summary}`, () => {
      if (opened.has(id)) opened.delete(id);
      else opened.add(id);
      items.delete(id);
      drawThread();
    }, 'chat-fold-head');
    toggle.setAttribute('aria-expanded', String(opened.has(id)));
    node.append(toggle);
    if (opened.has(id)) {
      const under = el('div', 'chat-fold-body');
      under.append(...inside());
      node.append(under);
    }
    return node;
  }

  function stepsNode(steps, running) {
    const id = `steps:${steps[0].id}`;
    const failed = steps.filter((one) => one.state === 'failed').length;
    const now = steps.find((one) => one.state === 'running');
    const summary = now && running ? now.says : `${steps.length === 1 ? steps[0].says : `${steps.length} steps`}${failed > 0 ? ` · ${failed} failed` : ''}`;
    const sign = JSON.stringify(steps) + String(running) + String(opened.has(id)) + [...opened].filter((one) => one.startsWith('step:')).join();
    return cached(id, sign, () => fold(id, summary, () => steps.map(stepNode), `steps${now && running ? ' running' : ''}${failed ? ' failed' : ''}`));
  }

  function stepNode(step) {
    const id = `step:${step.id}`;
    const row = el('div', `chat-step ${step.state}`);
    const mark = step.state === 'running' ? '◌' : step.state === 'failed' ? '✗' : '✓';
    const toggle = btn(`${mark} ${step.says}`, () => {
      if (opened.has(id)) opened.delete(id);
      else opened.add(id);
      drawThread();
    }, 'chat-step-head');
    row.append(toggle);
    if (opened.has(id)) row.append(el('pre', 'chat-step-detail', `${step.input}${step.result !== undefined ? `\n\n→ ${step.result}` : ''}`));
    return row;
  }

  function changedNode(ids) {
    const node = el('div', 'chat-changed');
    node.append(el('span', 'label', 'Changed'));
    const missing = ids.filter((id) => !known.has(id));
    for (const id of ids) node.append(objectChip(id));
    if (missing.length > 0) {
      void found({ ids: missing, values: [] }).then((objects) => {
        for (const one of objects) known.set(one.id, one);
        for (const chip of node.querySelectorAll('[data-object]')) {
          const one = known.get(chip.dataset.object);
          if (one) chip.textContent = `${one.icon} ${one.name}`;
          // One found nowhere is in the Trash, or gone for good.
          else if (missing.includes(chip.dataset.object)) {
            chip.textContent = 'In the Trash, or deleted';
            chip.disabled = true;
          }
        }
      }, () => undefined);
    }
    return node;
  }

  function objectChip(id) {
    const one = known.get(id);
    const chip = btn(one ? `${one.icon} ${one.name}` : '…', () => mixer.open(id), 'chat-object');
    chip.dataset.object = id;
    return chip;
  }

  function fileChip(path) {
    const name = path.split('/').pop() ?? path;
    const chip = el('a', 'chat-file', `📎 ${name}`);
    if (thread) chip.href = `/api/agent/chats/${enc(thread.id)}/files/${enc(name)}`;
    chip.target = '_blank';
    chip.rel = 'noopener';
    return chip;
  }

  // Links in what's said: an object's opens it; a page's opens in a tab of its own, as the link says.
  panel.addEventListener('click', (event) => {
    const link = event.target?.closest?.('a.mention[data-object]');
    if (!link) return;
    event.preventDefault();
    mixer.open(link.dataset.object);
  });

  // ---- What a turn asks ----

  function drawAsks() {
    const asks = thread?.status.asks ?? [];
    const nodes = asks.map((ask) => cached(`ask:${ask.id}`, JSON.stringify(ask), () => askNode(ask)));
    if (!same(asksBox, nodes)) asksBox.replaceChildren(...nodes);
    asksBox.hidden = nodes.length === 0;
  }

  async function answer(ask, given) {
    if (!thread) return;
    await call('POST', `/chats/${enc(thread.id)}/answer/${enc(ask.id)}`, given);
  }

  function askNode(ask) {
    const card = el('div', `chat-card ${ask.kind}`);
    const agent = chats.find((one) => one.id === thread?.id)?.agentName ?? 'Claude';
    if (ask.kind === 'permission') {
      card.append(el('div', 'chat-card-why', `${agent} asks first`), el('div', 'chat-card-title', `${ask.says}?`));
      // What can't be undone says so; in Ask, everything that changes something asks, and only that does.
      const forGood = typeof ask.forGood === 'boolean' ? ask.forGood : settings().mode !== 'ask';
      if (forGood) card.append(el('div', 'chat-card-why', 'It can’t be undone: nothing of it is kept in the Trash.'));
      card.append(el('pre', 'chat-step-detail', JSON.stringify(ask.input, null, 1)));
      const why = el('input', 'chat-card-field');
      why.placeholder = 'Why not (optional)';
      const choices = el('div', 'chat-card-choices');
      choices.append(
        why,
        btn('Deny', () => void answer(ask, { allow: false, why: why.value }).catch(say)),
        btn('Allow', () => void answer(ask, { allow: true }).catch(say), 'sure'),
      );
      card.append(choices);
      card.classList.toggle('safe', !forGood);
      return card;
    }
    if (ask.kind === 'question') {
      const questions = Array.isArray(ask.input.questions) ? ask.input.questions : [];
      const picked = new Map();
      const others = new Map();
      const submit = btn('Answer', () => {
        const answers = {};
        for (const one of questions) {
          const chosen = [...(picked.get(one.question) ?? [])];
          const other = others.get(one.question)?.value.trim();
          if (other) chosen.push(other);
          answers[one.question] = chosen.join(', ');
        }
        void answer(ask, { answers }).catch(say);
      }, 'sure');
      const ready = () => (submit.disabled = questions.some((one) => (picked.get(one.question)?.size ?? 0) === 0 && !others.get(one.question)?.value.trim()));
      for (const one of questions) {
        const block = el('div', 'chat-question');
        if (one.header) block.append(el('div', 'chat-card-why', one.header));
        block.append(el('div', 'chat-card-title', one.question));
        const options = el('div', 'chat-options');
        for (const option of one.options ?? []) {
          const choice = btn('', () => {
            const set = picked.get(one.question) ?? new Set();
            if (!one.multiSelect) {
              set.clear();
              for (const other of options.querySelectorAll('.chosen')) other.classList.remove('chosen');
            }
            if (set.has(option.label)) {
              set.delete(option.label);
              choice.classList.remove('chosen');
            } else {
              set.add(option.label);
              choice.classList.add('chosen');
            }
            picked.set(one.question, set);
            ready();
          }, 'chat-option');
          choice.append(el('span', 'label', option.label));
          if (option.description) choice.append(el('span', 'about', option.description));
          options.append(choice);
        }
        const other = el('input', 'chat-card-field');
        other.placeholder = 'Or say…';
        other.addEventListener('input', ready);
        others.set(one.question, other);
        block.append(options, other);
        card.append(block);
      }
      const choices = el('div', 'chat-card-choices');
      choices.append(el('span', 'mixer-spacer'), submit);
      card.append(choices);
      ready();
      return card;
    }
    // A plan, to approve or have changed.
    card.append(el('div', 'chat-card-title', `${agent}’s plan`));
    const plan = el('div', 'chat-plan');
    plan.innerHTML = markdown(typeof ask.input.plan === 'string' ? ask.input.plan : '');
    const why = el('textarea', 'chat-card-field');
    why.placeholder = 'What to change (for Keep planning)';
    why.rows = 2;
    const choices = el('div', 'chat-card-choices');
    choices.append(
      el('span', 'mixer-spacer'),
      btn('Keep planning', () => void answer(ask, { approve: false, why: why.value }).catch(say)),
      btn('Approve', () => void answer(ask, { approve: true }).catch(say), 'sure'),
    );
    card.append(plan, why, choices);
    return card;
  }

  // ---- The composer ----

  /** What's open beside it, unless it's taken out: what a message is about. */
  function about() {
    const open = context();
    if (open?.id !== away) away = null;
    return open && open.id !== away ? open : null;
  }

  /** What's open beside it as its chips were drawn. */
  let chipsFor = null;
  function drawChips() {
    const draft = draftOf();
    const open = about();
    chipsFor = context()?.id ?? null;
    const chips = [];
    if (open) {
      const chip = el('span', 'chat-chip context');
      chip.title = `About ${open.name}, open beside the chat`;
      chip.append(el('span', 'icon', open.icon), el('span', 'name', open.name));
      chip.append(btn('✕', () => {
        away = open.id;
        drawChips();
        field.focus();
      }, '', `Take out ${open.name}`));
      chips.push(chip);
    }
    chipsBox.replaceChildren(
      ...chips,
      ...draft.files.map((file, at) => {
        const chip = el('span', 'chat-chip');
        chip.append(el('span', 'name', file.name), el('span', 'size', bytes(file.size)));
        chip.append(btn('✕', () => {
          draft.files.splice(at, 1);
          drawChips();
          field.focus();
        }, '', `Take out ${file.name}`));
        return chip;
      }),
    );
    chipsBox.hidden = draft.files.length === 0 && chips.length === 0;
  }

  function chatNow() {
    const id = view.kind === 'chat' ? view.id : null;
    return id ? chats.find((one) => one.id === id) : undefined;
  }

  /** How the chat shown works, or the new one will: its mode, model, and effort. */
  function settings() {
    const chat = chatNow();
    if (chat) return { mode: chat.mode, model: chat.model, effort: chat.effort };
    const agent = agentOf(fresh.agent);
    return { mode: fresh.mode ?? agent?.mode ?? 'act', model: fresh.model ?? agent?.model ?? 'claude-opus-5-5', effort: fresh.effort ?? agent?.effort ?? 'high' };
  }

  async function setting(said) {
    const chat = chatNow();
    if (!chat) {
      fresh = { ...fresh, ...said };
      return drawFoot();
    }
    Object.assign(chat, said);
    drawFoot();
    await call('POST', `/chats/${enc(chat.id)}`, said);
  }

  function drawFoot() {
    if (view.kind !== 'chat') return;
    const now = settings();
    const attach = btn('📎', () => picker.click(), 'chat-icon', 'Attach files');
    const mode = el('div', 'chat-mode');
    mode.setAttribute('role', 'group');
    mode.setAttribute('aria-label', 'Mode');
    for (const [value, label, title] of MODES) {
      const one = btn(label, () => void setting({ mode: value }).catch(say), now.mode === value ? 'chosen' : '', title);
      one.textContent = label;
      one.setAttribute('aria-pressed', String(now.mode === value));
      mode.append(one);
    }
    const model = el('select', 'chat-select');
    model.setAttribute('aria-label', 'Model');
    const list = models ?? [{ value: now.model, displayName: now.model, description: '' }];
    const match = list.find((one) => one.value === now.model || one.resolvedModel === now.model);
    for (const one of list.filter((m) => m.value !== 'default')) model.append(new Option(one.displayName, one.value, false, one === match));
    if (!match) model.append(new Option(now.model, now.model, false, true));
    model.addEventListener('change', () => void setting({ model: model.value }).catch(say));
    const effort = el('select', 'chat-select');
    effort.setAttribute('aria-label', 'Effort');
    for (const one of EFFORTS) effort.append(new Option(EFFORT_NAMES[one], one, false, one === now.effort));
    effort.addEventListener('change', () => void setting({ effort: effort.value }).catch(say));
    const parts = [attach, mode, model, effort];
    if (thread?.context !== undefined) {
      const used = el('span', 'chat-context', `${thread.context}%`);
      used.title = `${thread.context}% of what it can keep in mind is used`;
      parts.push(used);
    }
    parts.push(el('span', 'mixer-spacer'));
    const running = thread?.status.running ?? false;
    if (running) parts.push(btn('■', () => void stop().catch(say), 'chat-stop', 'Stop'));
    const send = btn('↑', () => void sendNow().catch(say), `chat-send${running ? ' queue' : ''}`, running ? 'Queue it: sent once this turn ends (↩)' : 'Send (↩)');
    send.disabled = sending;
    parts.push(send);
    foot.replaceChildren(...parts);
    // What's waiting its turn, to take back.
    const waiting = thread?.status.waiting ?? [];
    waitingBox.replaceChildren(
      ...waiting.map((one) => {
        const row = el('div', 'chat-wait');
        row.append(el('span', 'label', 'Waiting'), el('span', 'text', one.text || one.files.join(', ')));
        row.append(btn('✕', () => void call('DELETE', `/chats/${enc(thread.id)}/messages/${enc(one.id)}`).catch(say), '', 'Take it back'));
        return row;
      }),
    );
    waitingBox.hidden = waiting.length === 0;
    if (!models) void readModels();
  }

  let askingModels = false;
  async function readModels() {
    if (askingModels) return;
    askingModels = true;
    try {
      models = await call('GET', '/models');
      drawFoot();
    } catch {
      askingModels = false;
    }
  }

  async function stop() {
    if (thread) await call('POST', `/chats/${enc(thread.id)}/stop`);
  }

  /**
   * What's typed, each object mentioned as @its name, sent as a link to it; and what's open beside it, unless it's taken
   * out or the message names it already, said after it.
   */
  function said(draft, open) {
    let text = draft.text;
    for (const [name, id] of [...draft.mentions].sort((a, b) => b[0].length - a[0].length)) {
      text = text.split(`@${name}`).join(`[${name.replace(/[[\]]/g, '')}](mixer://${id})`);
    }
    if (open && text.trim() !== '' && !text.includes(`mixer://${open.id})`)) text = `${text}\n\n(Open: [${open.name.replace(/[[\]\n]/g, '')}](mixer://${open.id}))`;
    return text;
  }

  /** Sends what's in the composer, starting the chat if it's new. */
  async function sendNow() {
    if (sending) return;
    const draft = draftOf();
    const text = said(draft, about());
    const files = [...draft.files];
    if (text.trim() === '' && files.length === 0) return;
    sending = true;
    drawFoot();
    try {
      let id = view.kind === 'chat' ? view.id : null;
      if (!id) {
        const made = await call('POST', '/chats', { agent: fresh.agent ?? undefined, text, files: files.map((one) => one.name), ...settings() });
        id = made.id;
        drafts.set(id, draft);
        drafts.delete('new');
        store(DRAFT + 'new', null);
        keepDraft(id, draft);
        view = { kind: 'chat', id };
        keep();
        thread = { id, items: [], streaming: new Map(), status: { running: false, queued: false, waiting: [], asks: [] } };
        await readList();
      }
      const names = [];
      for (const file of files) {
        let sent;
        try {
          sent = await agentsOf.upload(id, file, file.name);
        } catch (error) {
          throw new Error(`${file.name} wasn’t sent (${error instanceof Error ? error.message : String(error)}): it’s still here, to send again`);
        }
        if (typeof sent !== 'string' || sent === '') throw new Error(`${file.name} wasn’t sent: it’s still here, to send again`);
        names.push(sent);
        draft.files.splice(draft.files.indexOf(file), 1);
      }
      await call('POST', `/chats/${enc(id)}/messages`, { text, files: names });
      draft.text = '';
      draft.mentions.clear();
      keepDraft(id, draft);
      if (view.kind === 'chat' && view.id === id) field.value = '';
    } finally {
      sending = false;
      if (view.kind === 'chat') drawChat(true);
    }
  }

  field.addEventListener('input', () => {
    const draft = draftOf();
    draft.text = field.value;
    keepDraft(draftKey(), draft);
    typeahead.check();
  });
  field.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (typeahead.key(event)) return;
    if (event.key === 'Enter' && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      void sendNow().catch(say);
    }
  });
  field.addEventListener('paste', (event) => {
    const pasted = [...(event.clipboardData?.files ?? [])];
    if (pasted.length === 0) return;
    event.preventDefault();
    draftOf().files.push(...pasted);
    drawChips();
  });
  field.addEventListener('blur', () => setTimeout(() => typeahead.hide(), 150));
  picker.addEventListener('change', () => {
    draftOf().files.push(...(picker.files ?? []));
    picker.value = '';
    drawChips();
    field.focus();
  });
  // Files dropped on it are sent in the chat's next message; anywhere else in it, they're nothing (the page never
  // becomes the file).
  addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = view.kind === 'chat' ? 'copy' : 'none';
    panel.classList.toggle('dropping', view.kind === 'chat');
  });
  addEventListener('dragleave', (event) => !event.relatedTarget && panel.classList.remove('dropping'));
  addEventListener('drop', (event) => {
    panel.classList.remove('dropping');
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    if (!event.dataTransfer.files.length || view.kind !== 'chat') return;
    draftOf().files.push(...event.dataTransfer.files);
    drawChips();
    field.focus();
  });
  panel.addEventListener('keydown', (event) => {
    // Escape used here (the typeahead closed) is its own: the shell's only when nothing here used it.
    if (event.key !== 'Escape' || !typeahead.open()) return;
    event.preventDefault();
    typeahead.hide();
  });

  /** @: objects found by what's typed after it, to mention. */
  const typeahead = (() => {
    const box = el('div', 'chat-typeahead');
    box.setAttribute('role', 'listbox');
    box.hidden = true;
    composer.append(box);
    let shown = [];
    let chosen = 0;
    let asked = 0;
    const word = () => {
      const before = field.value.slice(0, field.selectionStart ?? field.value.length);
      return /(?:^|\s)@([^@\n]{0,40})$/.exec(before)?.[1] ?? null;
    };
    const drawn = () => {
      box.replaceChildren(
        ...shown.map((one, n) => {
          const row = btn('', () => pick(one), n === chosen ? 'chosen' : '');
          row.setAttribute('role', 'option');
          row.append(el('span', 'icon', one.icon), el('span', 'name', one.name), el('span', 'kind', one.typeName));
          row.addEventListener('mousedown', (event) => event.preventDefault());
          return row;
        }),
      );
      box.hidden = shown.length === 0;
    };
    const pick = (one) => {
      const typed = word();
      if (typed === null) return hide();
      const at = (field.selectionStart ?? field.value.length) - typed.length - 1;
      const name = one.name.replace(/\n/g, ' ');
      field.value = `${field.value.slice(0, at)}@${name} ${field.value.slice(at + typed.length + 1)}`;
      const caret = at + name.length + 2;
      field.setSelectionRange(caret, caret);
      const draft = draftOf();
      draft.text = field.value;
      draft.mentions.set(name, one.id);
      keepDraft(draftKey(), draft);
      known.set(one.id, one);
      hide();
      field.focus();
    };
    const hide = () => {
      shown = [];
      box.hidden = true;
    };
    const check = () => {
      const typed = word();
      if (typed === null) return hide();
      const mine = ++asked;
      const name = typed.trim();
      void found(name ? { name, values: [] } : { values: [] }).then((objects) => {
        if (mine !== asked) return;
        shown = objects.slice(0, 8);
        chosen = 0;
        drawn();
      }, () => undefined);
    };
    const key = (event) => {
      if (box.hidden) return false;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        chosen = (chosen + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
        drawn();
        return true;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        pick(shown[chosen]);
        return true;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        hide();
        return true;
      }
      return false;
    };
    return { check, key, hide, open: () => !box.hidden };
  })();

  // ---- The chats ----

  function drawList(focus = false) {
    const title = el('div', 'chat-title');
    title.append(el('span', 'chat-name static', 'Chats'));
    head.replaceChildren(
      headButton('‹', 'Back to the chat', () => go({ kind: 'chat', id: thread?.id ?? null })),
      title,
      headButton('＋', 'New chat', (event) => startNew(event.currentTarget, event.detail === 0)),
    );
    const search = el('input', 'chat-filter');
    search.placeholder = 'Filter chats';
    search.value = filter;
    search.setAttribute('aria-label', 'Filter chats');
    const rows = el('div', 'chat-list');
    const fill = () => {
      const typed = filter.trim().toLowerCase();
      const shownChats = chats.filter((one) => !typed || one.title.toLowerCase().includes(typed) || one.agentName.toLowerCase().includes(typed));
      rows.replaceChildren(
        ...(shownChats.length === 0
          ? [el('div', 'chat-none', chats.length === 0 ? 'No chats yet.' : 'None of the chats is called that.')]
          : shownChats.map((chat) => {
              const row = btn('', () => void openChat(chat.id).catch(say), 'chat-row');
              const state = chat.asking ? 'asking' : chat.running ? 'running' : chat.state === 'stopped' ? 'stopped' : chat.seen && chat.changed > chat.seen ? 'fresh' : '';
              const dot = el('span', `dot ${state}`);
              dot.title = { asking: 'Asks you something', running: 'Working', stopped: 'Stopped before it finished', fresh: 'New since you looked', '': '' }[state];
              const text = el('span', 'text');
              text.append(el('span', 'name', chat.title), el('span', 'meta', `${chat.agentName} · ${when(chat.changed)}`));
              row.append(dot, text);
              return row;
            })),
      );
    };
    search.addEventListener('input', () => {
      filter = search.value;
      fill();
    });
    fill();
    const bottom = el('div', 'chat-list-foot');
    bottom.append(btn('Agents…', () => go({ kind: 'agents' }), 'chat-link'));
    body.replaceChildren(search, rows, bottom);
    if (focus) search.focus({ preventScroll: true });
  }

  // ---- The agents ----

  function drawAgents(focus = false) {
    const title = el('div', 'chat-title');
    title.append(el('span', 'chat-name static', 'Agents'));
    head.replaceChildren(headButton('‹', 'Back to the chats', () => go({ kind: 'list' })), title);
    const rows = el('div', 'chat-list');
    for (const agent of agents) {
      const row = btn('', () => go({ kind: 'agent', id: agent.id }), 'chat-row');
      const text = el('span', 'text');
      const model = models?.filter((one) => one.value !== 'default').find((one) => one.value === agent.model || one.resolvedModel === agent.model)?.displayName ?? agent.model;
      text.append(el('span', 'name', agent.name), el('span', 'meta', `${model} · ${EFFORT_NAMES[agent.effort] ?? agent.effort} · starts in ${MODE_NAMES[agent.mode] ?? agent.mode}`));
      row.append(el('span', 'dot'), text);
      rows.append(row);
    }
    const bottom = el('div', 'chat-list-foot');
    bottom.append(btn('New agent', () => go({ kind: 'agent', id: null }), 'chat-link'));
    body.replaceChildren(rows, bottom);
    if (focus) rows.querySelector('button')?.focus({ preventScroll: true });
    if (!models) void readModels().then(() => view.kind === 'agents' && drawAgents());
  }

  function drawAgent(focus = false) {
    if (view.kind !== 'agent') return;
    const id = view.id;
    const agent = id ? agents.find((one) => one.id === id) : undefined;
    const title = el('div', 'chat-title');
    title.append(el('span', 'chat-name static', agent ? agent.name : 'New agent'));
    head.replaceChildren(headButton('‹', 'Back to the agents', () => go({ kind: 'agents' })), title);
    const form = el('div', 'chat-agent-form');
    const labeled = (label, control, hint = '') => {
      const row = el('label', 'chat-field-row');
      row.append(el('span', 'label', label), control);
      if (hint) row.append(el('span', 'hint', hint));
      return row;
    };
    const name = el('input', 'chat-input');
    name.value = agent?.name ?? '';
    name.placeholder = 'Researcher';
    const instructions = el('textarea', 'chat-input tall');
    instructions.value = agent?.instructions ?? '';
    instructions.placeholder = 'What it should know and do, beside what Mixer tells every agent.';
    const model = el('select', 'chat-input');
    for (const one of (models ?? []).filter((m) => m.value !== 'default')) model.append(new Option(one.displayName, one.value, false, one.value === agent?.model || one.resolvedModel === agent?.model));
    if (!models) model.append(new Option(agent?.model ?? 'claude-opus-5-5', agent?.model ?? 'claude-opus-5-5', false, true));
    const effort = el('select', 'chat-input');
    for (const one of EFFORTS) effort.append(new Option(EFFORT_NAMES[one], one, false, one === (agent?.effort ?? 'high')));
    const mode = el('select', 'chat-input');
    for (const [value, label] of MODES) mode.append(new Option(label, value, false, value === (agent?.mode ?? 'act')));
    const saved = el('span', 'chat-saved');
    const values = () => ({ name: name.value, instructions: instructions.value, model: model.value, effort: effort.value, mode: mode.value });
    const save = async () => {
      if (name.value.trim() === '') return void (saved.textContent = 'Name it first.');
      if (agent) {
        await call('POST', `/agents/${enc(agent.id)}`, values());
        Object.assign(agent, values());
        saved.textContent = 'Saved';
      } else {
        const made = await call('POST', '/agents', values());
        agents.push(made);
        view = { kind: 'agent', id: made.id };
        keep();
        drawAgent();
      }
    };
    for (const control of [name, instructions, model, effort, mode]) control.addEventListener('change', () => agent && void save().catch(say));
    form.append(
      labeled('Name', name),
      labeled('Instructions', instructions, 'Its chats are told these, beside how Mixer works and what you’ve said of your mixes and types.'),
      labeled('Model', model),
      labeled('Effort', effort),
      labeled('Its chats start in', mode),
    );
    const actions = el('div', 'chat-card-choices');
    if (agent) {
      actions.append(saved, el('span', 'mixer-spacer'));
      const remove = btn('Delete…', (event) =>
        confirm(event.currentTarget, `Delete the agent “${agent.name}”? Its chats are kept.`, 'Delete', () =>
          void call('DELETE', `/agents/${enc(agent.id)}`).then(() => go({ kind: 'agents' }), say),
        event.detail === 0),
      'chat-delete');
      remove.disabled = agents.length < 2;
      if (remove.disabled) remove.title = 'A space keeps one agent at least';
      actions.append(remove);
    } else {
      actions.append(saved, el('span', 'mixer-spacer'), btn('Make', () => void save().catch(say), 'sure'));
    }
    form.append(actions);
    body.replaceChildren(form);
    if (focus) name.focus({ preventScroll: true });
    if (!models) void readModels().then(() => view.kind === 'agent' && drawAgent());
  }

  // ---- Menus, and asking once more, drawn in the page ----

  /** The menu, or the question, open: its box, what opened it, and when. */
  let popup = null;
  function closePopup(refocus = true) {
    if (!popup) return;
    const { box, from } = popup;
    popup = null;
    box.remove();
    if (refocus && from.isConnected) from.focus({ preventScroll: true });
  }
  /** Shows a box by `from`, below it, or above it where there's no room below. */
  function place(box, from) {
    box.style.visibility = 'hidden';
    document.body.append(box);
    const at = from.getBoundingClientRect();
    const width = box.offsetWidth;
    const height = box.offsetHeight;
    const left = Math.max(8, Math.min(at.left, innerWidth - width - 8));
    const below = at.bottom + 4;
    const top = below + height <= innerHeight - 8 ? below : Math.max(8, at.top - height - 4);
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    box.style.visibility = '';
  }
  function opening(from, box, label) {
    const again = popup?.from === from;
    closePopup(false);
    if (again) return false;
    box.setAttribute('aria-label', label);
    popup = { box, from, at: performance.now() };
    place(box, from);
    return true;
  }
  /** A menu by `from`: each item its label and what it does; null, a line between them. */
  function menu(from, entries, keyboard, label) {
    const box = el('div', 'menu');
    box.setAttribute('role', 'menu');
    box.tabIndex = -1;
    for (const entry of entries) {
      if (entry === null) {
        box.append(el('div', 'line'));
        continue;
      }
      const item = btn(entry[0], () => {
        closePopup(false);
        entry[1]();
      });
      item.setAttribute('role', 'menuitem');
      box.append(item);
    }
    if (!opening(from, box, label)) return;
    if (keyboard) box.querySelector('button')?.focus({ preventScroll: true });
    else box.focus({ preventScroll: true });
  }
  /** Asks once more, by `from`, before what can't be undone. */
  function confirm(from, question, sure, act, keyboard) {
    const box = el('div', 'menu asking');
    box.setAttribute('role', 'alertdialog');
    box.tabIndex = -1;
    const hasty = () => performance.now() - (popup?.at ?? 0) < 300;
    const cancel = btn('Cancel', () => !hasty() && closePopup());
    const yes = btn(sure, () => {
      if (hasty()) return;
      closePopup(false);
      act();
    }, 'sure');
    const choices = el('div', 'choices');
    choices.append(cancel, yes);
    box.append(el('div', 'question', question), choices);
    if (!opening(from, box, question)) return;
    (keyboard ? yes : cancel).focus({ preventScroll: true });
  }
  addEventListener('pointerdown', (event) => {
    if (popup && !popup.box.contains(event.target) && !popup.from.contains(event.target)) closePopup(false);
  }, true);
  addEventListener('blur', (event) => event.target === window && closePopup(false));
  addEventListener('keydown', (event) => {
    if (!popup || event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      return closePopup();
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = [...popup.box.querySelectorAll('button')];
    if (buttons.length === 0) return;
    event.preventDefault();
    const at = buttons.indexOf(document.activeElement);
    const next = at < 0 ? (event.key === 'ArrowDown' ? 0 : buttons.length - 1) : (at + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next].focus({ preventScroll: true });
  }, true);

  // ---- Shown ----

  // What's open beside it, changed: what a message is about is drawn again.
  mixer.onChange((given) => {
    seen = given;
    const open = context()?.id ?? null;
    if (open !== chipsFor && view.kind === 'chat') drawChips();
  });

  // Every copy of it in the tab shows the chat, and what's typed in it, as the last one changed it.
  addEventListener('storage', (event) => {
    if (event.storageArea !== sessionStorage || event.key === null) return;
    if (event.key === WHERE) {
      const next = viewOf(event.newValue);
      if (!next || addressOf(next) === addressOf(view)) return;
      view = next;
      typeahead.hide();
      closePopup(false);
      void draw(false).catch(say);
    } else if (event.key.startsWith(DRAFT)) {
      const key = event.key.slice(DRAFT.length);
      const draft = drafts.get(key);
      if (!draft) return;
      const kept = readDraft(event.newValue);
      draft.text = kept.text;
      draft.mentions = kept.mentions;
      if (view.kind === 'chat' && key === draftKey() && document.activeElement !== field) field.value = draft.text;
    }
  });

  // Seen as it's looked at: the chat shown, changed since it was, is seen.
  document.addEventListener('visibilitychange', () => {
    const chat = chatNow();
    if (!visible() || !chat || chat.running || !(chat.seen && chat.changed > chat.seen)) return;
    void call('POST', `/chats/${enc(chat.id)}`, { seen: true }).catch(() => undefined);
  });

  // The page given the keyboard (⌘J, the panel opened on it), the composer has it, unless it was clicked, or something
  // else of the page has it.
  let pointed = -Infinity;
  addEventListener('pointerdown', () => (pointed = performance.now()), true);
  addEventListener('focus', (event) => {
    if (event.target !== window) return;
    setTimeout(() => {
      if (view.kind !== 'chat' || performance.now() - pointed < 500) return;
      if (document.activeElement && document.activeElement !== document.body) return;
      field.focus({ preventScroll: true });
    });
  });

  agentsOf.listen(heard);
  void call('GET', '/agents').then((all) => {
    agents = all;
    if (view.kind === 'chat' && !view.id) drawChat();
  }, () => undefined);
  void call('GET', '/chats').then((all) => {
    chats = all;
    if (view.kind === 'chat') drawHead();
  }, () => undefined);
  void draw(document.hasFocus()).catch(say);
}
