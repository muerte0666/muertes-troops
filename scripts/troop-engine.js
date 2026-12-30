import { MTROOPS } from "./constants.js";

const MODULE_ID = MTROOPS.ID;
const SYSTEM_ID = MTROOPS.SYSTEM_ID;
const FORMATION_SIZE = 4;
const FIGURES_PER_SEGMENT = 4;
const pendingExpansions = new Map();
const pendingThresholdSync = new Map();
const activeOperations = new Set();
// Muerte's Reactions ignores moves with this option: no creature moved, the module only rearranged the figures.
const NO_REACTIONS = { mrxSkip: true };
const EFFECT_SYNC_OPTION = `${MODULE_ID}.effectSync`;

// Every client elects the same connected GM for automatic document writes.
function isAutomationGM() {
  const gm = game.users.contents
    .filter((user) => user.active && user.isGM)
    .sort((a, b) => a.id.localeCompare(b.id))[0];
  return Boolean(game.user?.isGM && gm?.id === game.user.id);
}

function reportOperationError(label, error) {
  console.error(`[${MTROOPS.ABBR}] ${label} failed`, error);
  ui.notifications.error(`${MTROOPS.NAME}: ${label} failed. See the console for details.`);
}

function scheduleOperation(pending, scene, troopId, operation, label) {
  const key = operationKey(scene, troopId);
  clearTimeout(pending.get(key));
  pending.set(key, setTimeout(() => {
    pending.delete(key);
    if (!isAutomationGM()) return;
    if (activeOperations.has(key)) {
      scheduleOperation(pending, scene, troopId, operation, label);
      return;
    }
    operation(scene, troopId).catch((error) => reportOperationError(label, error));
  }, 100));
}

function localize(key, data = {}) {
  return game.i18n.format(`MUERTES_TROOPS.${key}`, data);
}

function troopFlag(token) {
  return token?.flags?.[SYSTEM_ID]?.troop ?? null;
}

function moduleFlag(token) {
  return token?.flags?.[MODULE_ID] ?? null;
}

function isNativeTroopToken(token) {
  return Boolean(
    token?.actor?.isOfType?.("npc") &&
    token.actor.system?.traits?.value?.includes("troop") &&
    troopFlag(token)?.id
  );
}

function operationKey(scene, troopId) {
  return `${scene.id}.${troopId}`;
}

// token.x and token.y change while a token slides across the map; _source holds where it really is.
function comparePosition(a, b) {
  return (a._source.y - b._source.y) || (a._source.x - b._source.x) || a.id.localeCompare(b.id);
}

function groupTokens(scene, troopId) {
  return scene.tokens
    .filter((token) => troopFlag(token)?.id === troopId)
    .sort(comparePosition);
}

function compareFigure(a, b) {
  const af = moduleFlag(a);
  const bf = moduleFlag(b);
  return (af.segment - bf.segment) || (af.figure - bf.figure) || a.id.localeCompare(b.id);
}

// If the primary figure was deleted by hand, the next one in line takes over.
function primaryToken(tokens) {
  return tokens.find((token) => moduleFlag(token)?.primary) ?? [...tokens].sort(compareFigure)[0];
}

// The figure that stands for the troop in the combat tracker. A troop's combatant names no token, and PF2e then
// takes the first one in the scene. Initiative rolled from a figure's sheet adds a combatant for that figure alone,
// which would leave the fight together with it.
function trackerToken(scene, tokens) {
  const ids = new Set(tokens.map((token) => token.id));
  for (const combat of game.combats ?? []) {
    for (const combatant of combat.combatants) {
      if (combatant.sceneId === scene.id && ids.has(combatant.tokenId)) return scene.tokens.get(combatant.tokenId);
    }
  }
  return scene.tokens.find((token) => ids.has(token.id));
}

function formationOrigin(tokens) {
  return {
    x: Math.min(...tokens.map((token) => token._source.x)),
    y: Math.min(...tokens.map((token) => token._source.y)),
  };
}

function scheduleExpansion(token) {
  if (!isAutomationGM() || !isNativeTroopToken(token) || moduleFlag(token)?.managed) return;
  const scene = token.parent;
  if (!scene) return;
  scheduleOperation(pendingExpansions, scene, troopFlag(token).id, expandNativeFormation, "Troop expansion");
}

export async function expandNativeFormation(scene, troopId) {
  if (!isAutomationGM()) {
    ui.notifications.warn(`${MTROOPS.NAME}: The coordinating GM must expand native troops.`);
    return;
  }
  const key = operationKey(scene, troopId);
  if (activeOperations.has(key)) {
    scheduleOperation(pendingExpansions, scene, troopId, expandNativeFormation, "Troop expansion");
    return;
  }

  const group = groupTokens(scene, troopId);
  const nativeSegments = group.filter((token) => !moduleFlag(token)?.managed);
  if (!nativeSegments.length) return;

  // PF2e sends the dragged token and the other segments separately, so some can arrive after the first
  // were expanded. They continue the numbering and are expanded where they stand.
  const expanded = group.filter((token) => moduleFlag(token)?.managed);
  const firstSegment = expanded.length
    ? Math.max(...expanded.map((token) => Number(moduleFlag(token).segment) || 0)) + 1
    : 0;

  activeOperations.add(key);
  try {
    const gridSize = scene.grid.size;
    const origin = formationOrigin(nativeSegments);
    const ordered = [...nativeSegments].sort(comparePosition);
    const tracked = trackerToken(scene, nativeSegments);
    // The tracker's figure is the primary one, wherever it stands: it is what remains at 0 HP.
    const numbered = expanded.length
      ? ordered
      : [...ordered].sort((a, b) => (b === tracked) - (a === tracked));
    const updates = [];
    const creates = [];

    for (const [index, token] of ordered.entries()) {
      const segment = firstSegment + numbered.indexOf(token);
      const segmentX = expanded.length ? token._source.x : origin.x + (index % 2) * 2 * gridSize;
      const segmentY = expanded.length ? token._source.y : origin.y + Math.floor(index / 2) * 2 * gridSize;
      const baseFlag = { managed: true, primary: segment === 0, segment, figure: 0 };

      updates.push({
        _id: token.id,
        x: segmentX,
        y: segmentY,
        width: 1,
        height: 1,
        [`flags.${SYSTEM_ID}.linkToActorSize`]: false,
        [`flags.${MODULE_ID}`]: baseFlag,
      });

      for (let figure = 1; figure < FIGURES_PER_SEGMENT; figure += 1) {
        const source = token.toObject();
        delete source._id;
        source.x = segmentX + (figure % 2) * gridSize;
        source.y = segmentY + Math.floor(figure / 2) * gridSize;
        source.width = 1;
        source.height = 1;
        source.flags ??= {};
        source.flags[SYSTEM_ID] ??= {};
        source.flags[SYSTEM_ID].linkToActorSize = false;
        source.flags[MODULE_ID] = { managed: true, primary: false, segment, figure };
        creates.push(source);
      }
    }

    // Both or neither: segments marked as managed without their figures would never be expanded again.
    await foundry.documents.modifyBatch([
      { action: "update", documentName: "Token", updates, parent: scene, ...NO_REACTIONS },
      { action: "create", documentName: "Token", data: creates, parent: scene },
    ]);
    ui.notifications.info(localize("Info.Expanded", {
      name: ordered[0].name,
      count: ordered.length * FIGURES_PER_SEGMENT,
    }));
  } finally {
    activeOperations.delete(key);
  }
}

function desiredSegmentCount(actor) {
  const hp = actor.system.attributes.hp;
  if (hp.value <= 0) return 0;
  return hp.thresholds?.findLast((threshold) => threshold.hp >= hp.value)?.segments ?? 1;
}

function scheduleThresholdSync(actor) {
  if (!isAutomationGM() || !actor?.isOfType?.("npc") || !actor.system.attributes.hp.thresholds) return;

  const actorTokens = [
    actor.token,
    ...(actor.getActiveTokens?.(undefined, true) ?? []),
  ].filter((token, index, all) => token && all.indexOf(token) === index);

  for (const document of actorTokens) {
    const scene = document.parent;
    const troopId = troopFlag(document)?.id;
    if (!scene || !troopId || !moduleFlag(document)?.managed) continue;

    scheduleOperation(pendingThresholdSync, scene, troopId, synchronizeThreshold, "Threshold synchronization");
  }
}

export async function synchronizeThreshold(scene, troopId) {
  if (!isAutomationGM()) return;
  const key = operationKey(scene, troopId);
  if (activeOperations.has(key)) {
    scheduleOperation(pendingThresholdSync, scene, troopId, synchronizeThreshold, "Threshold synchronization");
    return;
  }

  const tokens = groupTokens(scene, troopId).filter((token) => moduleFlag(token)?.managed);
  const tracked = trackerToken(scene, tokens);
  const actor = tracked?.actor;
  if (!actor) return;

  const desired = desiredSegmentCount(actor);
  const groups = new Map();
  for (const token of tokens) {
    const segment = Number(moduleFlag(token).segment);
    const group = groups.get(segment) ?? [];
    group.push(token);
    groups.set(segment, group);
  }
  const primary = primaryToken(tokens);
  const keepFirst = [tracked, primary].map((token) => Number(moduleFlag(token).segment));
  const presentSegments = [...new Set([...keepFirst, ...[...groups.keys()].sort((a, b) => a - b)])];
  if (presentSegments.length <= desired) return;

  const removeSegments = presentSegments.slice(desired);
  const removeIds = removeSegments
    .flatMap((segment) => groups.get(segment).map((token) => token.id))
    .filter((id) => id !== tracked.id);
  if (!removeIds.length) return;

  activeOperations.add(key);
  try {
    await scene.deleteEmbeddedDocuments("Token", removeIds);
    if (game.settings.get(MODULE_ID, "thresholdNotifications")) {
      ui.notifications.info(localize("Info.Removed", {
        name: actor.name,
        count: removeIds.length,
      }));
    }
    await formUpTroop(tracked, { notify: false, automatic: true });
  } finally {
    activeOperations.delete(key);
  }
}

function effectContext(item) {
  if (!(item?.isOfType?.("effect") || item?.type === "effect")) return null;
  const token = item.parent?.token;
  const scene = token?.parent;
  const troopId = troopFlag(token)?.id;
  if (!scene || !troopId || !moduleFlag(token)?.managed) return null;

  const figures = groupTokens(scene, troopId).filter((entry) => moduleFlag(entry)?.managed);
  if (primaryToken(figures) !== token) return null;
  const siblings = figures
    .filter((entry) => entry !== token)
    .map((entry) => entry.actor)
    .filter((actor, index, actors) => actor && actors.indexOf(actor) === index);
  return { siblings };
}

function grantingEffect(item) {
  const granter = item.parent.items.get(item.flags?.[SYSTEM_ID]?.grantedBy?.id);
  return granter?.type === "effect" ? granter : null;
}

// The copies of the primary figure's effect on another figure.
function findMirrors(actor, item) {
  // Figures split off from a segment have its effects under the same id.
  const copiesOf = (id) => actor.items.filter((candidate) =>
    candidate.id === id || moduleFlag(candidate)?.primaryEffectId === id
  );
  const copies = copiesOf(item.id);
  const granter = copies.length ? null : grantingEffect(item);
  if (granter) {
    const granterIds = findMirrors(actor, granter).map((candidate) => candidate.id);
    return actor.items.filter((candidate) =>
      granterIds.includes(candidate.flags?.[SYSTEM_ID]?.grantedBy?.id) &&
      candidate._stats?.compendiumSource === item._stats?.compendiumSource
    );
  }
  // An effect that was itself a copy, from a primary figure that is gone.
  const earlierId = moduleFlag(item)?.primaryEffectId;
  return !copies.length && earlierId ? copiesOf(earlierId) : copies;
}

async function mirrorCreatedEffect(item, options) {
  if (!isAutomationGM() || options?.[EFFECT_SYNC_OPTION]) return;
  // PF2e adds an aura's effect to every token inside the aura, and removes it again, by itself.
  if (item.flags?.[SYSTEM_ID]?.aura) return;
  // The copy of the granting effect grants this one again on each figure.
  if (grantingEffect(item)) return;
  const context = effectContext(item);
  if (!context) return;

  const source = item.toObject();
  delete source._id;
  source.flags ??= {};
  source.flags[MODULE_ID] = {
    ...(source.flags[MODULE_ID] ?? {}),
    primaryEffectId: item.id,
  };
  await Promise.all(context.siblings.map((actor) =>
    actor.createEmbeddedDocuments("Item", [foundry.utils.deepClone(source)], { [EFFECT_SYNC_OPTION]: true })
  ));
}

async function mirrorUpdatedEffect(item, changes, options) {
  if (!isAutomationGM() || options?.[EFFECT_SYNC_OPTION]) return;
  const context = effectContext(item);
  if (!context) return;

  await Promise.all(context.siblings.map(async (actor) => {
    for (const mirror of findMirrors(actor, item)) await mirror.update(foundry.utils.deepClone(changes), { [EFFECT_SYNC_OPTION]: true });
  }));
}

// PF2e's effect tracker removes expired effects from every figure; deleting them a second time is an error.
function removedByPF2e(effect) {
  return Boolean(
    effect.isExpired &&
    game.pf2e.settings.automation.removeEffects &&
    game.pf2e.effectTracker.effects.includes(effect)
  );
}

async function mirrorDeletedEffect(item, options) {
  if (!isAutomationGM() || options?.[EFFECT_SYNC_OPTION]) return;
  // Effects removed together are reported one by one: wait until all of them are gone.
  await Promise.resolve();
  const granterId = item.flags?.[SYSTEM_ID]?.grantedBy?.id;
  const removedWithGranter = Boolean(granterId) && !item.parent?.items.has(granterId);
  const context = effectContext(item);
  if (!context) return;

  await Promise.all(context.siblings.map(async (actor) => {
    const ids = findMirrors(actor, item)
      .filter((candidate) => !removedByPF2e(candidate))
      // Its granter on this figure goes too, and PF2e then removes both.
      .filter((candidate) => !(removedWithGranter && grantingEffect(candidate)))
      .map((candidate) => candidate.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids, { [EFFECT_SYNC_OPTION]: true });
  }));
}

export async function formUpTroop(token, { notify = true, automatic = false } = {}) {
  if (!game.user.isGM) {
    ui.notifications.warn(localize("Errors.GMOnly"));
    return;
  }
  if (!isNativeTroopToken(token)) {
    ui.notifications.warn(localize("Errors.SelectTroop"));
    return;
  }

  const scene = token.parent;
  const troopId = troopFlag(token).id;
  let tokens = groupTokens(scene, troopId);
  if (tokens.some((entry) => !moduleFlag(entry)?.managed)) {
    await expandNativeFormation(scene, troopId);
    tokens = groupTokens(scene, troopId);
    if (tokens.some((entry) => !moduleFlag(entry)?.managed)) return;
  }

  const origin = formationOrigin(tokens);
  const gridSize = scene.grid.size;
  const updates = tokens.sort(compareFigure).map((entry, index) => ({
    _id: entry.id,
    x: origin.x + (index % FORMATION_SIZE) * gridSize,
    y: origin.y + Math.floor(index / FORMATION_SIZE) * gridSize,
    width: 1,
    height: 1,
  }));

  await scene.updateEmbeddedDocuments("Token", updates, automatic ? { ...NO_REACTIONS } : {});
  if (notify) ui.notifications.info(localize("Info.Formed", { name: token.name }));
}

export function registerTroopHooks() {
  Hooks.on("createToken", (token) => scheduleExpansion(token));

  Hooks.on("canvasReady", () => {
    if (!isAutomationGM()) return;
    for (const token of canvas.scene?.tokens ?? []) scheduleExpansion(token);
  });

  Hooks.on("updateActor", (actor, changes) => {
    // The Assign Token button copies a figure's flags into the prototype token. New troops would then count as
    // expanded already. Foundry saves it with "noHook", so it can only be taken out afterwards.
    if (isAutomationGM() && changes.prototypeToken?.flags?.[MODULE_ID]?.managed) {
      actor.update({ prototypeToken: { flags: { [MODULE_ID]: globalThis._del } } })
        .catch((error) => reportOperationError("Prototype token cleanup", error));
    }
    if (
      game.settings.get(MODULE_ID, "automaticThresholds") &&
      (
        Object.hasOwn(changes, "system.attributes.hp.value") ||
        foundry.utils.hasProperty(changes, "system.attributes.hp.value")
      )
    ) {
      scheduleThresholdSync(actor);
    }
  });

  Hooks.on("createItem", (item, options) => mirrorCreatedEffect(item, options)
    .catch((error) => reportOperationError("Effect creation synchronization", error)));
  Hooks.on("updateItem", (item, changes, options) => mirrorUpdatedEffect(item, changes, options)
    .catch((error) => reportOperationError("Effect update synchronization", error)));
  Hooks.on("deleteItem", (item, options) => mirrorDeletedEffect(item, options)
    .catch((error) => reportOperationError("Effect removal synchronization", error)));
}

export function createTroopApi() {
  return {
    expand: (token = canvas.tokens.controlled[0]?.document) => {
      if (!token || !isNativeTroopToken(token)) {
        ui.notifications.warn(localize("Errors.SelectTroop"));
        return;
      }
      return expandNativeFormation(token.parent, troopFlag(token).id);
    },
    formUp: (token = canvas.tokens.controlled[0]?.document) => formUpTroop(token),
    sync: (token = canvas.tokens.controlled[0]?.document) => {
      if (token?.actor) scheduleThresholdSync(token.actor);
    },
  };
}
