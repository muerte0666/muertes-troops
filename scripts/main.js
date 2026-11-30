import { MTROOPS } from "./constants.js";
import { registerSettings } from "./settings.js";
import { registerSceneControls } from "./controls.js";
import { createTroopApi, registerTroopHooks } from "./troop-engine.js";
import { maybeShowHomeSplash, TroopsHomeApp } from "./home-app.js";

Hooks.once("init", () => {
  console.info(`[${MTROOPS.ABBR}] init starting`);
  registerSettings();
  registerTroopHooks();
  registerSceneControls();
  console.info(`[${MTROOPS.ABBR}] init complete`);
});

Hooks.once("ready", async () => {
  const api = createTroopApi();
  game[MTROOPS.NS] = {
    ...api,
    HomeApp: TroopsHomeApp,
    openHome: () => new TroopsHomeApp().render({ force: true }),
  };

  try {
    await maybeShowHomeSplash();
  } catch (error) {
    console.warn(`[${MTROOPS.ABBR}] startup splash failed`, error);
    ui.notifications.info(`${MTROOPS.ABBR}: Open ${MTROOPS.NAME}: Home / Splash from Configure Settings.`);
  }
  console.info(`[${MTROOPS.ABBR}] ready complete`);
});
