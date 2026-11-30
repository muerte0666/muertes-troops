import { MTROOPS } from "./constants.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

class TroopsHomeSettingsLauncher extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "mtroops-home-settings-launcher",
    tag: "section",
    window: {
      title: `${MTROOPS.NAME}: Home / Splash`,
      resizable: true,
    },
    position: {
      width: 380,
      height: "auto",
    },
  };

  static PARTS = {
    main: { template: `modules/${MTROOPS.ID}/templates/settings-launcher.hbs` },
  };

  _onRender(context, options) {
    super._onRender?.(context, options);
    const root = this.element instanceof HTMLElement ? this.element : this.element?.[0];
    root?.querySelector("[data-action='open-home']")?.addEventListener("click", (event) => {
      event.preventDefault();
      game[MTROOPS.NS]?.openHome?.();
      this.close();
    });
    root?.querySelector("[data-action='form-up']")?.addEventListener("click", async (event) => {
      event.preventDefault();
      await game[MTROOPS.NS]?.formUp?.();
      this.close();
    });
  }
}

export function registerSettings() {
  game.settings.registerMenu(MTROOPS.ID, "home", {
    name: `${MTROOPS.NAME}: Home / Splash`,
    label: "Open Home",
    hint: "Open the module home, usage guide, and release information.",
    icon: "fa-solid fa-people-group",
    type: TroopsHomeSettingsLauncher,
    restricted: false,
  });

  game.settings.register(MTROOPS.ID, "automaticThresholds", {
    name: "MUERTES_TROOPS.Settings.AutomaticThresholds.Name",
    hint: "MUERTES_TROOPS.Settings.AutomaticThresholds.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  game.settings.register(MTROOPS.ID, "thresholdNotifications", {
    name: "MUERTES_TROOPS.Settings.Notifications.Name",
    hint: "MUERTES_TROOPS.Settings.Notifications.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  game.settings.register(MTROOPS.ID, "showSplashOnStartup", {
    name: "Home/Splash: Show every startup",
    hint: "Show the Home/Splash window every time Foundry starts. When disabled, it appears once per module version.",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
  });

  game.settings.register(MTROOPS.ID, "lastSplashVersion", {
    name: "Home/Splash: Last shown version",
    scope: "client",
    config: false,
    type: String,
    default: "",
  });
}
