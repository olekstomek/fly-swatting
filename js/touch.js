// Touch has no hover, so in the dark a strike on every touch would punish looking around.
// There a single touch only moves the torch, and a quick second tap in the same spot strikes.
const MAX_GAP = 350; // ms between the two taps
const MAX_DISTANCE = 48; // CSS px, about the size of a fingertip

export class DoubleTap {
  constructor() { this.last = null; }

  /** Registers a tap; true when it completes a double tap. */
  tap(x, y, time) {
    const { last } = this;
    const second = last !== null && time - last.time <= MAX_GAP && Math.hypot(x - last.x, y - last.y) <= MAX_DISTANCE;
    this.last = second ? null : { x, y, time };
    return second;
  }
}
