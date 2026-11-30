import { formUpTroop } from "./troop-engine.js";

export function registerSceneControls() {
  Hooks.on("getSceneControlButtons", (controls) => {
    if (!game.user.isGM) return;
    const tokenControls = controls.tokens ?? controls.find?.((control) => control.name === "token");
    if (!tokenControls) return;

    const tool = {
      name: "muertesTroopsFormUp",
      title: "MUERTES_TROOPS.Controls.FormUp",
      icon: "fa-solid fa-people-group",
      order: Object.keys(tokenControls.tools).length,
      visible: true,
      button: true,
      onChange: () => formUpTroop(canvas.tokens.controlled[0]?.document),
      onClick: () => formUpTroop(canvas.tokens.controlled[0]?.document),
    };

    if (Array.isArray(tokenControls.tools)) tokenControls.tools.push(tool);
    else tokenControls.tools.muertesTroopsFormUp = tool;
  });
}
