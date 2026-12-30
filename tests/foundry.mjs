// A small stand-in for Foundry and pf2e's troops: one scene, tokens with their own (synthetic) actors, writes that take a moment.
// Written after pf2e 8.7.2: npc/document.ts (thresholds, shared HP), token-document/document.ts (segments), item/base/document.ts (grants).
export const ID = 'muertes-troops';
export const GRID = 100;
const hooks = new Map(), defs = new Map(), settings = new Map();
export const notes = [], writes = [];
export const flags = { failCreate: false, failUpdate: false };
let seq = 0;
const newId = () => `id${String(++seq).padStart(5, '0')}`;
const tick = () => new Promise(r => setImmediate(r));

// The module waits 100 ms before it acts. Ten times faster here.
const realTimeout = globalThis.setTimeout;
let waiting = 0;
globalThis.setTimeout = (f, ms = 0) => { waiting++; let done = false; const end = () => { if (!done) { done = true; waiting--; } };
  return { t: realTimeout(() => { end(); f(); }, ms / 10), end }; };
const realClear = globalThis.clearTimeout;
globalThis.clearTimeout = h => { if (h?.end) { h.end(); realClear(h.t); } else realClear(h); };
let running = 0;
/** Wait until no timer and no write is left. */
export async function settle() { for (let quiet = 0; quiet < 5;) { await new Promise(r => realTimeout(r, 1)); quiet = waiting || running ? 0 : quiet + 1; } }

class Collection extends Map {
  *[Symbol.iterator]() { yield* this.values(); }
  get contents() { return [...this.values()]; }
  filter(f) { return this.contents.filter(f); }
  find(f) { return this.contents.find(f); }
  some(f) { return this.contents.some(f); }
}
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const expand = o => { const out = {}; for (const [k, v] of Object.entries(o)) { const p = k.split('.'), l = p.pop(); let t = out; for (const s of p) t = t[s] ??= {}; t[l] = isObject(v) && isObject(t[l]) ? merge(t[l], expand(v)) : isObject(v) ? expand(v) : v; } return out; };
// Foundry merges updates into what is stored: a key that is missing in the update stays.
const merge = (a, b) => { for (const [k, v] of Object.entries(b)) { if (isObject(v) && isObject(a[k])) merge(a[k], v); else a[k] = isObject(v) ? structuredClone(v) : v; } return a; };
const hook = (name, ...args) => { for (const f of hooks.get(name) ?? []) f(...args); };
export { hook };

async function send(what, change) { running++; writes.push(what); try { await tick(); return change(); } finally { running--; } }

class Item {
  constructor(source, parent) { this._source = source; this.parent = parent; }
  get id() { return this._source._id; } get name() { return this._source.name; } get type() { return this._source.type; }
  get flags() { return this._source.flags ??= {}; } get system() { return this._source.system; } get _stats() { return this._source._stats; }
  get isExpired() { return !!this._source.expired; }
  isOfType(...t) { return t.includes(this.type); }
  toObject() { return structuredClone(this._source); }
  update(data, options = {}) { const changes = { ...expand(data), _id: this.id };
    return send('updateItem', () => { if (!this.parent.items.has(this.id)) throw new Error(`Item ${this.id} does not exist`); merge(this._source, changes); hook('updateItem', this, changes, options); return this; }); }
  delete(options) { return this.parent.deleteEmbeddedDocuments('Item', [this.id], options); }
}

class Actor {
  constructor(token, data) { this.token = token; this.data = data; this.items = new Collection(); for (const i of token._source.delta?.items ?? []) this.items.set(i._id, new Item(i, this)); }
  get name() { return this.token.name; }
  isOfType(...t) { return t.includes(this.data.type); }
  get hpValue() { return this.token._source.delta?.hp ?? this.data.hp; }
  get system() { const max = this.data.hp, troop = this.data.traits.includes('troop');
    return { traits: { value: this.data.traits }, attributes: { hp: { value: this.hpValue, max, thresholds: troop && max >= 3 ? [{ hp: max, segments: 4 }, { hp: Math.floor(max * 2 / 3), segments: 3 }, { hp: Math.floor(max / 3), segments: 2 }] : null } } }; }
  getActiveTokens(_linked, document) { return this.token.parent.viewed ? [document ? this.token : { document: this.token }] : []; }
  /** pf2e copies the HP to every other segment, one write each. */
  async update(data, options = {}) { const changes = expand(data), hp = changes.system?.attributes?.hp;
    if (hp && !options.fromTroop) for (const t of this.token.segments) void t.actor.update({ 'system.attributes.hp': { ...hp } }, { fromTroop: true });
    return send('updateActor', () => { if (!this.token.parent.tokens.has(this.token.id)) return; if (hp && 'value' in hp) (this.token._source.delta ??= {}).hp = hp.value; hook('updateActor', this, changes, options, 'gm1'); return this; }); }
  async createEmbeddedDocuments(_type, sources, options = {}) {
    const all = []; const prepare = s => { s = structuredClone(s); s._id = newId(); s.flags ??= {}; all.push(s);
      // GrantItem runs for every new item, also for a copy, and adds the granted item again.
      for (const g of s.system?.grants ?? []) { const y = prepare({ name: g, type: 'effect', _stats: { compendiumSource: g } }); y.flags.pf2e = { grantedBy: { id: s._id } }; }
      return s; };
    sources.forEach(prepare);
    return send('createItem', () => { const items = all.map(s => new Item(s, this)); for (const i of items) { this.items.set(i.id, i); ((this.token._source.delta ??= {}).items ??= []).push(i._source); } for (const i of items) hook('createItem', i, options, 'gm1'); return items; });
  }
  async deleteEmbeddedDocuments(_type, ids, options = {}) {
    ids = [...new Set(ids.flatMap(id => [id, ...this.items.filter(i => i.flags.pf2e?.grantedBy?.id === id).map(i => i.id)]))];
    return send('deleteItem', () => { const items = ids.map(id => { const i = this.items.get(id); if (!i) throw new Error(`Item ${id} does not exist`); return i; });
      // The least helpful order: the granted item goes first, and is announced while its granter is still there.
      for (const i of items.reverse()) { this.items.delete(i.id); this.token._source.delta.items = this.token._source.delta.items.filter(s => s._id !== i.id); hook('deleteItem', i, options, 'gm1'); } return items; });
  }
}

class Token {
  constructor(source, parent) { this._source = source; this.parent = parent; }
  get id() { return this._source._id; } get name() { return this._source.name; } get flags() { return this._source.flags; }
  // While a token slides across the map its x and y change; the real position is in _source.
  get x() { return this.shown?.x ?? this._source.x; } get y() { return this.shown?.y ?? this._source.y; }
  get width() { return this._source.width; } get height() { return this._source.height; }
  get actor() { return this._actor ??= new Actor(this, this.parent.actorData[this._source.actorId]); }
  get segments() { const id = this.flags.pf2e?.troop?.id; return id ? this.parent.tokens.filter(t => t !== this && t.flags.pf2e?.troop?.id === id) : []; }
  toObject() { return structuredClone(this._source); }
}

export class Scene {
  constructor(id = 'scene') { this.id = id; this.grid = { size: GRID }; this.tokens = new Collection(); this.actorData = {}; this.viewed = true; }
  #apply(op) {
    if (op.action === 'update') { const docs = op.updates.map(u => { const t = this.tokens.get(u._id); if (!t) throw new Error(`Token ${u._id} does not exist`); return [t, expand(u)]; }); return () => docs.map(([t, u]) => { merge(t._source, u); hook('updateToken', t, u, op); return t; }); }
    if (op.action === 'create') return () => op.data.map(d => { const t = new Token({ ...structuredClone(d), _id: newId(), flags: structuredClone(d.flags ?? {}) }, this); this.tokens.set(t.id, t); return t; }).map(t => { hook('createToken', t, op, 'gm1'); return t; });
    const docs = op.ids.map(id => { const t = this.tokens.get(id); if (!t) throw new Error(`Token ${id} does not exist`); return t; }); return () => docs.map(t => { this.tokens.delete(t.id); hook('deleteToken', t, op, 'gm1'); return t; });
  }
  run(ops) { ops = ops.map(o => structuredClone({ ...o, parent: null })); return send(ops.map(o => `${o.action}Token`).join('+'), () => {
    if (flags.failCreate && ops.some(o => o.action === 'create')) { flags.failCreate = false; throw new Error('create failed'); }
    if (flags.failUpdate && ops.some(o => o.action === 'update')) { flags.failUpdate = false; throw new Error('update failed'); }
    const todo = ops.map(o => this.#apply(o)); log.push(...ops); return todo.map(f => f()); }); }
  updateEmbeddedDocuments(_t, updates, options = {}) { return this.run([{ ...options, action: 'update', updates }]).then(r => r[0]); }
  createEmbeddedDocuments(_t, data, options = {}) { return this.run([{ ...options, action: 'create', data }]).then(r => r[0]); }
  deleteEmbeddedDocuments(_t, ids, options = {}) { return this.run([{ ...options, action: 'delete', ids }]).then(r => r[0]); }
}
export const log = [];

const user = (id, isGM) => ({ id, isGM, active: true });
export const gm1 = user('gm1', true), gm2 = user('gm2', true), player = user('a-player', false);
class ApplicationV2 { static DEFAULT_OPTIONS = {}; render() { return this; } close() {} get title() { return this.constructor.DEFAULT_OPTIONS.window.title; } }
globalThis.game = {
  user: gm1, users: { contents: [gm2, player, gm1] }, i18n: { format: (k, d) => `${k} ${JSON.stringify(d)}` },
  modules: new Map([[ID, { version: '14.0.4' }]]),
  settings: { registerMenu() {}, register: (_m, k, d) => defs.set(k, d), get: (_m, k) => (settings.has(k) ? settings.get(k) : defs.get(k).default), set: async (_m, k, v) => { settings.set(k, v); } },
  pf2e: { settings: { automation: { removeEffects: true } }, effectTracker: { effects: [] } }
};
globalThis.Hooks = { on: (k, f) => hooks.set(k, [...(hooks.get(k) ?? []), f]), once: (k, f) => hooks.set(k, [...(hooks.get(k) ?? []), f]) };
globalThis.ui = { notifications: { info: m => notes.push(['info', m]), warn: m => notes.push(['warn', m]), error: m => notes.push(['error', m]) } };
globalThis.canvas = { scene: null, tokens: { controlled: [] } };
globalThis.foundry = {
  utils: { deepClone: structuredClone, hasProperty: (o, p) => { for (const k of p.split('.')) { if (!isObject(o) || !(k in o)) return false; o = o[k]; } return true; } },
  documents: { async modifyBatch(ops) { return ops[0].parent.run(ops); } },
  applications: { api: { ApplicationV2, HandlebarsApplicationMixin: B => B } }
};
console.info = () => {}; console.error = () => {};

await import('../scripts/main.js');
hook('init');
export const engine = await import('../scripts/troop-engine.js');
export const { TroopsHomeApp } = await import('../scripts/home-app.js');

export function reset() {
  game.user = gm1; for (const u of [gm1, gm2, player]) u.active = true;
  notes.length = writes.length = log.length = 0; settings.clear(); flags.failCreate = flags.failUpdate = false; game.pf2e.effectTracker.effects = [];
  const scene = new Scene(); canvas.scene = scene; canvas.tokens.controlled = []; return scene;
}
export const setting = (k, v) => settings.set(k, v);
export const flag = t => t.flags[ID];
export const troop = (scene, id = 'T1') => scene.tokens.filter(t => t.flags.pf2e?.troop?.id === id);
export const spots = tokens => tokens.map(t => `${t._source.x / GRID},${t._source.y / GRID}`).sort();
export const segments = tokens => { const out = {}; for (const t of tokens) out[flag(t)?.segment] = (out[flag(t)?.segment] ?? 0) + 1; return out; };
/** What pf2e puts on the map when a troop is dragged in: up to four 2x2 segments. */
export const native = (n, { id = 'T1', x = 5, y = 5, extra = {}, delta } = {}) => [[0, 0], [2, 0], [0, 2], [2, 2]].slice(0, n).map(([dx, dy]) =>
  ({ name: 'Guards', actorId: 'guards', x: (x + dx) * GRID, y: (y + dy) * GRID, width: 2, height: 2, delta: structuredClone(delta ?? {}), flags: { pf2e: { troop: { id, linked: false }, linkToActorSize: true }, ...structuredClone(extra) } }));
export async function placed(scene, { hp = 90, n = 4, ...rest } = {}) {
  scene.actorData.guards = { type: 'npc', traits: ['troop', 'humanoid'], hp };
  await scene.createEmbeddedDocuments('Token', native(n, rest)); await settle(); writes.length = log.length = notes.length = 0;
  return troop(scene, rest.id);
}
export const setHp = async (token, value) => { await token.actor.update({ 'system.attributes.hp.value': value }); await settle(); };
export const effect = (name, more = {}) => ({ name, type: 'effect', system: {}, _stats: { compendiumSource: name }, ...more });
export const names = token => token.actor.items.contents.map(i => i.name).sort();
