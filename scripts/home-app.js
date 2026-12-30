import { MTROOPS } from "./constants.js";
import { formUpTroop } from "./troop-engine.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class TroopsHomeApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "mtroops-home",
    classes: ["mtroops", "mtroops-home", "mtroops-splash-app"],
    position: { width: 860, height: "auto" },
    tag: "section",
    window: {
      title: `${MTROOPS.NAME} v${MTROOPS.VERSION}`,
      resizable: true,
    },
  };

  static PARTS = {
    main: { template: `modules/${MTROOPS.ID}/templates/home.hbs` },
  };

  get title() {
    return `${MTROOPS.NAME} v${game.modules.get(MTROOPS.ID)?.version ?? MTROOPS.VERSION}`;
  }

  async _prepareContext() {
    return {
      version: game.modules.get(MTROOPS.ID)?.version ?? MTROOPS.VERSION,
      isGM: Boolean(game.user?.isGM),
      automaticThresholds: Boolean(game.settings.get(MTROOPS.ID, "automaticThresholds")),
      thresholdNotifications: Boolean(game.settings.get(MTROOPS.ID, "thresholdNotifications")),
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const root = this.element instanceof HTMLElement ? this.element : this.element?.[0];
    if (!root) return;

    root.querySelector("[data-action='form-up']")?.addEventListener("click", async (event) => {
      event.preventDefault();
      await formUpTroop(canvas.tokens.controlled[0]?.document);
    });
    root.querySelector("[data-action='open-settings']")?.addEventListener("click", (event) => {
      event.preventDefault();
      game.settings?.sheet?.render({ force: true });
    });
    root.querySelector("[data-action='close-splash']")?.addEventListener("click", (event) => {
      event.preventDefault();
      this.close();
    });
  }
}

export async function maybeShowHomeSplash() {
  if (!game.user?.isGM) return;
  const showEveryStartup = Boolean(game.settings.get(MTROOPS.ID, "showSplashOnStartup"));
  const version = game.modules.get(MTROOPS.ID)?.version ?? MTROOPS.VERSION;
  const last = game.settings.get(MTROOPS.ID, "lastSplashVersion") || "";
  if (!showEveryStartup && last === version) return;

  new TroopsHomeApp().render({ force: true });
  if (last !== version) await game.settings.set(MTROOPS.ID, "lastSplashVersion", version);
}
