// How troops behave: expanding, thresholds, forming up, effects, several GMs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ID, GRID, flag, flags, effect, engine, gm1, gm2, hook, log, names, native, notes, placed, player, reset, segments, setHp, setting, settle, spots, troop, writes, TroopsHomeApp } from './foundry.mjs';

const square = (w, h, x = 5, y = 5) => Array.from({ length: w * h }, (_, i) => `${x + i % w},${y + Math.floor(i / w)}`).sort();
const primaryOf = tokens => tokens.find(t => flag(t).primary);
const errors = () => notes.filter(n => n[0] === 'error');

test('a new troop becomes sixteen 1x1 figures in a 4x4 block, four per segment', async () => {
  const tokens = await placed(reset());
  assert.deepEqual(spots(tokens), square(4, 4));
  assert.deepEqual(segments(tokens), { 0: 4, 1: 4, 2: 4, 3: 4 });
  assert.ok(tokens.every(t => t.width === 1 && t.height === 1 && t.flags.pf2e.linkToActorSize === false && flag(t).managed));
  assert.equal(tokens.filter(t => flag(t).primary).length, 1);
});

test('a wounded troop that pf2e places with fewer segments gets four figures for each', async () => {
  assert.deepEqual(segments(await placed(reset(), { n: 2 })), { 0: 4, 1: 4 });
});

test('expanding happens once, also when the scene is opened again', async () => {
  const scene = reset(); await placed(scene);
  hook('canvasReady'); await settle();
  assert.equal(troop(scene).length, 16); assert.equal(writes.length, 0);
});

test('a troop that is already on the map is expanded when its scene is opened', async () => {
  const scene = reset(); gm1.active = gm2.active = false;
  scene.actorData.guards = { type: 'npc', traits: ['troop'], hp: 90 };
  await scene.createEmbeddedDocuments('Token', native(4)); await settle();
  assert.equal(troop(scene).length, 4);
  gm1.active = true; hook('canvasReady'); await settle();
  assert.equal(troop(scene).length, 16);
});

test('ordinary creatures are left alone', async () => {
  const scene = reset(); scene.actorData.guards = { type: 'npc', traits: ['humanoid'], hp: 90 };
  await scene.createEmbeddedDocuments('Token', [{ ...native(1)[0], flags: {} }]); await settle();
  assert.equal(scene.tokens.size, 1);
});

test('two troops of the same creature stay apart', async () => {
  const scene = reset(); const a = await placed(scene), b = await placed(scene, { id: 'T2', x: 20 });
  await setHp(a[0], 30);
  assert.equal(troop(scene, 'T1').length, 8); assert.equal(troop(scene, 'T2').length, 16);
  assert.equal(b[0].actor.hpValue, 90);
});

for (const [hp, left] of [[61, 16], [60, 12], [31, 12], [30, 8], [1, 8], [0, 1]])
  test(`a troop with 90 HP that drops to ${hp} has ${left} figures`, async () => {
    const scene = reset(); const [first] = await placed(scene);
    await setHp(first, hp);
    assert.equal(troop(scene).length, left);
    assert.ok(primaryOf(troop(scene)));
    assert.deepEqual(errors(), []);
  });

test('thresholds of odd HP round like pf2e', async () => {
  const scene = reset(); const [first] = await placed(scene, { hp: 50 });
  await setHp(first, 34); assert.equal(troop(scene).length, 16);
  await setHp(first, 33); assert.equal(troop(scene).length, 12);
  await setHp(first, 17); assert.equal(troop(scene).length, 12);
  await setHp(first, 16); assert.equal(troop(scene).length, 8);
});

test('a hit on any figure reaches all once, and removes one segment with one deletion', async () => {
  const scene = reset(); const tokens = await placed(scene);
  await setHp(tokens[13], 55);
  assert.ok(troop(scene).every(t => t.actor.hpValue === 55));
  assert.equal(writes.filter(w => w === 'updateActor').length, 16);
  assert.equal(log.filter(o => o.action === 'delete').length, 1);
  assert.equal(notes.length, 1);
});

test('the figures that are left close ranks', async () => {
  const scene = reset(); const [first] = await placed(scene); await setHp(first, 60);
  assert.deepEqual(spots(troop(scene)), square(4, 3));
});

test('healing brings no figures back and removes none', async () => {
  const scene = reset(); const [first] = await placed(scene); await setHp(first, 30); await setHp(first, 90);
  assert.equal(troop(scene).length, 8); assert.ok(troop(scene).every(t => t.actor.hpValue === 90));
});

test('nothing is removed while the setting is off; the console command still works', async () => {
  const scene = reset(); setting('automaticThresholds', false); const [first] = await placed(scene);
  await setHp(first, 30); assert.equal(troop(scene).length, 16);
  engine.createTroopApi().sync(first); await settle(); assert.equal(troop(scene).length, 8);
});

test('a troop in a scene nobody looks at loses its figures too', async () => {
  const scene = reset(); const [first] = await placed(scene); scene.viewed = false;
  await setHp(first, 60); assert.equal(troop(scene).length, 12);
});

test('a second hit while figures are being removed is not lost', async () => {
  const scene = reset(); const [first] = await placed(scene);
  await first.actor.update({ 'system.attributes.hp.value': 60 });
  await new Promise(r => setTimeout(r, 101)); void first.actor.update({ 'system.attributes.hp.value': 20 });
  await settle(); assert.equal(troop(scene).length, 8); assert.deepEqual(errors(), []);
});

test('with two GMs only the one with the lowest id writes', async () => {
  const scene = reset(); game.user = gm2; scene.actorData.guards = { type: 'npc', traits: ['troop'], hp: 90 };
  await scene.createEmbeddedDocuments('Token', native(4)); await settle(); assert.equal(troop(scene).length, 4);
  gm1.active = false; hook('canvasReady'); await settle(); assert.equal(troop(scene).length, 16);
});

test('a player writes nothing and cannot form up', async () => {
  const scene = reset(); const [first] = await placed(scene); game.user = player;
  hook('canvasReady'); hook('updateActor', first.actor, { system: { attributes: { hp: { value: 0 } } } }); hook('createItem', { type: 'effect', parent: first.actor }, {});
  await engine.formUpTroop(first); await settle();
  assert.deepEqual(writes, []); assert.equal(notes[0][0], 'warn');
});

test('form up packs a scattered troop, also when another GM asks', async () => {
  const scene = reset(); const tokens = await placed(scene);
  tokens.forEach((t, i) => { t._source.x += (i % 5) * 300; }); game.user = gm2;
  await engine.formUpTroop(tokens[7]); assert.deepEqual(spots(tokens), square(4, 4));
});

test('form up on nothing or on an ordinary creature only says what to select', async () => {
  reset(); await engine.formUpTroop(undefined); assert.match(notes[0][1], /SelectTroop/); assert.deepEqual(writes, []);
});

test('the token button is there for the GM only', () => {
  reset(); const tools = {}; hook('getSceneControlButtons', { tokens: { tools } });
  assert.equal(tools.muertesTroopsFormUp.name, 'muertesTroopsFormUp'); assert.equal(typeof tools.muertesTroopsFormUp.onChange, 'function');
  assert.equal(tools.muertesTroopsFormUp.onClick, undefined, 'Foundry 14 runs onChange and onClick for one click');
  game.user = player; const none = {}; hook('getSceneControlButtons', { tokens: { tools: none } }); assert.deepEqual(none, {});
});

test('an effect on the primary figure is copied to all, follows changes and is removed with it', async () => {
  const tokens = await placed(reset()); const primary = primaryOf(tokens);
  const [bane] = await primary.actor.createEmbeddedDocuments('Item', [effect('Bane')]); await settle();
  assert.ok(tokens.every(t => names(t).join() === 'Bane'));
  await bane.update({ 'system.badge.value': 3 }); await settle();
  assert.ok(tokens.every(t => t.actor.items.contents[0].system.badge.value === 3));
  await bane.delete(); await settle();
  assert.ok(tokens.every(t => names(t).length === 0)); assert.deepEqual(errors(), []);
});

test('an effect on another figure, and a condition, stay where they are', async () => {
  const tokens = await placed(reset()); const other = tokens.find(t => !flag(t).primary);
  await other.actor.createEmbeddedDocuments('Item', [effect('Bane')]);
  await primaryOf(tokens).actor.createEmbeddedDocuments('Item', [{ name: 'Frightened', type: 'condition' }]); await settle();
  assert.equal(tokens.filter(t => names(t).length).length, 2);
});

test('segments that arrive late, on a slow connection, get their own numbers', async () => {
  const scene = reset(); scene.actorData.guards = { type: 'npc', traits: ['troop'], hp: 90 }; const [first, ...others] = native(4);
  await scene.createEmbeddedDocuments('Token', [first]); await settle();
  await scene.createEmbeddedDocuments('Token', others); await settle();
  assert.deepEqual(segments(troop(scene)), { 0: 4, 1: 4, 2: 4, 3: 4 });
  assert.deepEqual(spots(troop(scene)), square(4, 4)); assert.equal(troop(scene).filter(t => flag(t).primary).length, 1);
  await setHp(troop(scene)[0], 60); assert.equal(troop(scene).length, 12);
});

test('a failed expansion leaves the troop as it was, and it can be repeated', async () => {
  const scene = reset(); scene.actorData.guards = { type: 'npc', traits: ['troop'], hp: 90 }; flags.failCreate = false;
  gm1.active = gm2.active = false; await scene.createEmbeddedDocuments('Token', native(4)); gm1.active = true;
  flags.failCreate = true; hook('canvasReady'); await settle();
  assert.equal(errors().length, 1); assert.ok(troop(scene).every(t => !flag(t) && t.width === 2));
  writes.length = 0; hook('canvasReady'); await settle();
  assert.equal(troop(scene).length, 16); assert.deepEqual(writes, ['updateToken+createToken']);
});

test('form up while the figures are still sliding ends on the grid', async () => {
  const scene = reset(); const tokens = await placed(scene);
  for (const t of tokens) { t.shown = { x: t._source.x - 137, y: t._source.y - 61 }; }
  await engine.formUpTroop(tokens[0]); for (const t of tokens) t.shown = null;
  assert.deepEqual(spots(tokens), square(4, 4));
});

test('the primary figure is the one pf2e uses in the combat tracker', async () => {
  const scene = reset(); scene.actorData.guards = { type: 'npc', traits: ['troop'], hp: 90 };
  await scene.createEmbeddedDocuments('Token', native(4).reverse()); await settle();
  const [first] = troop(scene); assert.equal(primaryOf(troop(scene)), first); assert.equal(flag(first).segment, 0);
  assert.deepEqual(spots(troop(scene)), square(4, 4)); await setHp(first, 0); assert.deepEqual(troop(scene), [first]);
});

test('a troop expanded by an older version keeps that figure too', async () => {
  const scene = reset(); const tokens = await placed(scene); const first = tokens[0];
  // Older versions numbered by position only: the first token could be in the last segment.
  for (const t of tokens) t._source.flags[ID] = { ...flag(t), segment: 3 - flag(t).segment, primary: flag(t).segment === 3 && flag(t).figure === 0 };
  await setHp(first, 60); assert.equal(troop(scene).length, 12); assert.ok(scene.tokens.has(first.id));
  await setHp(first, 30); assert.equal(troop(scene).length, 8); assert.ok(scene.tokens.has(first.id));
  await setHp(first, 0); assert.deepEqual(troop(scene), [first]);
});

test('a figure that has its own tracker entry stays at every threshold', async () => {
  // Rolling initiative from a figure's sheet makes pf2e add that one token to the fight.
  const scene = reset(); const tokens = await placed(scene); const last = tokens.find(t => flag(t).segment === 3 && flag(t).figure === 2);
  game.combats = [{ combatants: [{ sceneId: 'other', tokenId: tokens[5].id }, { sceneId: scene.id, tokenId: last.id }] }];
  for (const [hp, left] of [[60, 12], [30, 8], [0, 1]]) { await setHp(last, hp); assert.equal(troop(scene).length, left); assert.ok(scene.tokens.has(last.id)); }
  game.combats = [];
});

test('after the primary figure was deleted by hand, effects are still copied and segments removed whole', async () => {
  const scene = reset(); const tokens = await placed(scene); const primary = primaryOf(tokens);
  await scene.deleteEmbeddedDocuments('Token', [primary.id]);
  const next = troop(scene).find(t => flag(t).segment === 0 && flag(t).figure === 1);
  await next.actor.createEmbeddedDocuments('Item', [effect('Bane')]); await settle();
  assert.equal(troop(scene).filter(t => names(t).length === 1).length, 15);
  await setHp(next, 60); assert.deepEqual(segments(troop(scene)), { 0: 3, 1: 4, 2: 4 });
});

test('effects of the deleted primary figure can still be removed through the new one', async () => {
  const scene = reset(); const tokens = await placed(scene); const primary = primaryOf(tokens);
  await primary.actor.createEmbeddedDocuments('Item', [effect('Bane')]); await settle();
  await scene.deleteEmbeddedDocuments('Token', [primary.id]);
  const next = troop(scene).find(t => flag(t).segment === 0 && flag(t).figure === 1);
  await next.actor.items.contents[0].delete(); await settle();
  assert.ok(troop(scene).every(t => names(t).length === 0)); assert.deepEqual(errors(), []);
});

test('an aura effect on the primary figure is not copied to figures outside the aura', async () => {
  const tokens = await placed(reset()); const inAura = tokens.filter(t => flag(t).segment === 0);
  // pf2e gives every token inside the aura the effect by itself.
  for (const t of inAura) await t.actor.createEmbeddedDocuments('Item', [effect('Bane', { flags: { pf2e: { aura: { slug: 'bane', origin: 'Actor.x', removeOnExit: true } } } })]);
  await settle();
  assert.deepEqual(tokens.filter(t => names(t).length).length, 4); assert.ok(inAura.every(t => names(t).length === 1));
});

test('an effect that grants another effect gives every figure one of each, and both go again', async () => {
  const tokens = await placed(reset()); const primary = primaryOf(tokens).actor;
  const items = await primary.createEmbeddedDocuments('Item', [effect('Rally', { system: { grants: ['Rallied'] } })]); await settle();
  for (const t of tokens) assert.deepEqual(names(t), ['Rallied', 'Rally']);
  await items.find(i => i.name === 'Rallied').update({ 'system.badge.value': 2 }); await settle();
  for (const t of tokens) assert.equal(t.actor.items.find(i => i.name === 'Rallied').system.badge?.value, 2);
  await items.find(i => i.name === 'Rally').delete(); await settle();
  for (const t of tokens) assert.deepEqual(names(t), []);
  assert.deepEqual(errors(), []);
});

test('removing only the granted effect removes it from every figure', async () => {
  const tokens = await placed(reset()); const primary = primaryOf(tokens).actor;
  const items = await primary.createEmbeddedDocuments('Item', [effect('Rally', { system: { grants: ['Rallied'] } })]); await settle();
  await items.find(i => i.name === 'Rallied').delete(); await settle();
  for (const t of tokens) assert.deepEqual(names(t), ['Rally']);
});

test('an effect from before the expansion is changed and removed on all figures that got it', async () => {
  const scene = reset(); const tokens = await placed(scene, { n: 1, delta: { items: [{ _id: 'old', ...effect('Bane') }] } });
  assert.ok(tokens.every(t => names(t).join() === 'Bane'));
  const bane = primaryOf(tokens).actor.items.get('old');
  await bane.update({ 'system.badge.value': 2 }); await settle();
  assert.ok(tokens.every(t => t.actor.items.contents[0].system.badge?.value === 2));
  await bane.delete(); await settle(); assert.ok(tokens.every(t => names(t).length === 0));
});

test('an effect that runs out is removed from every figure without errors', async () => {
  const tokens = await placed(reset());
  await primaryOf(tokens).actor.createEmbeddedDocuments('Item', [effect('Bane')]); await settle();
  // pf2e's effect tracker removes expired effects from one actor after the other.
  const all = tokens.map(t => t.actor.items.contents[0]); for (const e of all) e._source.expired = true;
  game.pf2e.effectTracker.effects = all;
  for (const t of tokens) await t.actor.deleteEmbeddedDocuments('Item', t.actor.items.filter(i => i.isExpired).map(i => i.id));
  await settle(); assert.ok(tokens.every(t => names(t).length === 0)); assert.deepEqual(errors(), []);
});

test('an expired effect that pf2e does not remove by itself goes with the primary one', async () => {
  const tokens = await placed(reset()); game.pf2e.settings.automation.removeEffects = false;
  try {
    const [bane] = await primaryOf(tokens).actor.createEmbeddedDocuments('Item', [effect('Bane')]); await settle();
    const all = tokens.map(t => t.actor.items.contents[0]); for (const e of all) e._source.expired = true; game.pf2e.effectTracker.effects = all;
    await bane.delete(); await settle(); assert.ok(tokens.every(t => names(t).length === 0));
  } finally { game.pf2e.settings.automation.removeEffects = true; }
});

test('Assign Token on a figure does not leave its place in the troop in the prototype', async () => {
  const tokens = await placed(reset()); const source = tokens[5].toObject(); const updates = [];
  globalThis._del = Symbol('delete');
  const actor = { update: async changes => { updates.push(changes); hook('updateActor', actor, changes, {}, 'gm1'); } };
  // Foundry saves the prototype with "noHook": there is no preUpdateActor.
  hook('updateActor', actor, { prototypeToken: { name: 'Guards', flags: { ...source.flags, other: { keep: true } } } }, {}, 'gm1');
  assert.deepEqual(updates, [{ prototypeToken: { flags: { [ID]: _del } } }]);
  hook('updateActor', actor, { prototypeToken: { name: 'Guards', flags: { other: {} } } }, {}, 'gm1');
  hook('updateActor', actor, { name: 'x' }, {}, 'gm1');
  assert.equal(updates.length, 1);
});

test('moves made by expanding and by closing ranks are marked for Muerte\'s Reactions, Form Up by hand is not', async () => {
  const scene = reset(); scene.actorData.guards = { type: 'npc', traits: ['troop'], hp: 90 }; log.length = 0;
  await scene.createEmbeddedDocuments('Token', native(4)); await settle();
  await setHp(troop(scene)[0], 60);
  const moves = log.filter(o => o.action === 'update'); assert.equal(moves.length, 2); assert.ok(moves.every(o => o.mrxSkip === true));
  await engine.formUpTroop(troop(scene)[0]); assert.ok(!log.at(-1).mrxSkip);
});

test('the title of the Home window shows the installed version', () => {
  reset(); assert.equal(new TroopsHomeApp().title, "Muerte's Troops v14.0.4");
});

test('an effect granted by an ability of the creature is removed from every figure again', async () => {
  const tokens = await placed(reset()); const primary = primaryOf(tokens).actor;
  const [stance] = await primary.createEmbeddedDocuments('Item', [{ name: 'Stance', type: 'action', system: {} }]);
  const [guard] = await primary.createEmbeddedDocuments('Item', [effect('Guard')]); guard.flags.pf2e = { grantedBy: { id: stance.id } }; await settle();
  assert.ok(tokens.every(t => names(t).includes('Guard')));
  await guard.delete(); await settle(); assert.ok(tokens.every(t => !names(t).includes('Guard')));
});

test('a granting effect from before the expansion takes its granted one along, without errors', async () => {
  const items = [{ _id: 'a', ...effect('Rally') }, { _id: 'b', ...effect('Rallied', { flags: { pf2e: { grantedBy: { id: 'a' } } } }) }];
  const tokens = await placed(reset(), { n: 1, delta: { items } });
  await primaryOf(tokens).actor.items.get('a').delete(); await settle();
  assert.ok(tokens.every(t => names(t).length === 0)); assert.deepEqual(errors(), []);
});

test('the buttons of the settings window use the colour of that window, not the light one of the dark Home window', async () => {
  const { readFileSync } = await import('node:fs'); const css = readFileSync(new URL('../styles/muertes-troops.css', import.meta.url), 'utf8');
  assert.match(css, /\.mtroops-settingsLauncher \.mtroops-homeBtn \{[^}]*color: inherit;/);
});
