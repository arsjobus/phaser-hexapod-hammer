import type Phaser from 'phaser';

/**
 * `kb.on('keydown-X')` that fires once per physical key press. Phaser can hand the very same DOM event to a listener
 * more than once in a frame (seen with several presses queued in one frame: the same `timeStamp` arrived up to three
 * times), which made a menu move two rows or skip a button. Repeats from holding the key are ignored too.
 */
export function onKey(kb: Phaser.Input.Keyboard.KeyboardPlugin, code: string, fn: (e: KeyboardEvent) => void): void {
  let last = -1;
  kb.on(`keydown-${code}`, (e: KeyboardEvent) => {
    if (e.repeat || e.timeStamp === last) return;
    last = e.timeStamp;
    fn(e);
  });
}
