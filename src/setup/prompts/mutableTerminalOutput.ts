import { Writable } from "node:stream";

/** What a prompt needs of process.stdout. */
export interface PromptTerminal {
  readonly isTTY?: boolean;
  readonly columns?: number;
  write(chunk: string | Uint8Array, onWritten: () => void): unknown;
}

/**
 * The terminal, with a switch that drops what is written to it. Readline echoes every key it reads
 * to its output, and its promise version offers no other way to stop that.
 */
export class MutableTerminalOutput extends Writable {
  muted = false;

  constructor(private readonly terminal: PromptTerminal) {
    super({ decodeStrings: false });
  }

  /** Readline wraps long lines by it. */
  get columns(): number | undefined {
    return this.terminal.columns;
  }

  override _write(chunk: string | Uint8Array, _encoding: BufferEncoding, onWritten: () => void): void {
    if (this.muted) {
      onWritten();
      return;
    }
    this.terminal.write(chunk, () => onWritten());
  }
}
