import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";

import { ConsolePrompt } from "../../../src/setup/prompts/consolePrompt.js";

/** A terminal that keeps what is shown on it, with a keyboard to type on. */
function openPrompt() {
  const keyboard = new PassThrough();
  let screen = "";
  const prompt = new ConsolePrompt(keyboard, {
    isTTY: true,
    columns: 80,
    write: (chunk, onWritten) => {
      screen += String(chunk);
      onWritten();
    },
  });
  return { prompt, keyboard, readScreen: () => screen };
}

describe("ConsolePrompt", () => {
  it("never shows a hidden answer, and shows what is typed after it again", async () => {
    const { prompt, keyboard, readScreen } = openPrompt();

    const hidden = prompt.askForHiddenLine("Overleaf git token");
    keyboard.write("olp_secret\r");
    expect(await hidden).toBe("olp_secret");
    expect(readScreen()).toBe("Overleaf git token: \n");

    const shown = prompt.askForLine("A short name for it", "paper");
    keyboard.write("thesis\r");
    expect(await shown).toBe("thesis");
    expect(readScreen()).toContain("thesis");
    expect(readScreen()).not.toContain("olp_secret");
    prompt.close();
  });
});
