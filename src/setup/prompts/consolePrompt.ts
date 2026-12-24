import { createInterface, type Interface } from "node:readline/promises";
import { MutableTerminalOutput, type PromptTerminal } from "./mutableTerminalOutput.js";

export function writeLine(text = ""): void {
  process.stdout.write(`${text}\n`);
}

export class ConsolePrompt {
  private readonly output: MutableTerminalOutput;
  private readonly readline: Interface;

  constructor(input: NodeJS.ReadableStream = process.stdin, terminal: PromptTerminal = process.stdout) {
    this.output = new MutableTerminalOutput(terminal);
    this.readline = createInterface({ input, output: this.output, terminal: Boolean(terminal.isTTY) });
  }

  close(): void {
    this.readline.close();
  }

  async askForLine(question: string, defaultValue?: string): Promise<string> {
    const suffix = defaultValue === undefined ? "" : ` [${defaultValue}]`;
    const answer = (await this.readline.question(`${question}${suffix}: `)).trim();
    return answer || defaultValue || "";
  }

  /**
   * Readline hides nothing by itself, so a pasted Overleaf token would sit in the terminal
   * scrollback of whoever ran this, and in anything they later copy or screenshot.
   */
  async askForHiddenLine(question: string): Promise<string> {
    this.output.write(`${question}: `);
    this.output.muted = true;
    try {
      return (await this.readline.question("")).trim();
    } finally {
      this.output.muted = false;
      this.output.write("\n");
    }
  }

  async askToConfirm(question: string, defaultAnswer: boolean): Promise<boolean> {
    const answer = (await this.readline.question(`${question} ${defaultAnswer ? "[Y/n]" : "[y/N]"}: `))
      .trim()
      .toLowerCase();
    if (!answer) return defaultAnswer;
    return answer === "y" || answer === "yes";
  }
}
