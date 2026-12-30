// Vibration patterns in ms: on, off, on... A new vibration cancels the previous one,
// so one strike should ask for only one pattern.
export const PATTERNS = {
  single: 20,
  multi: 45,
  hurt: [15, 35, 15],
  blocked: [10, 25, 10],
  parcel: [20, 30, 45],
  penalty: [70, 50, 70],
  combo: [30, 40, 30, 40, 90],
  lostTime: 140,
};

export class Haptics {
  /** `device` is the browser's navigator; browsers without vibration simply do nothing. */
  constructor(device) { this.device = device; this.on = true; }

  get supported() { return typeof this.device.vibrate === 'function'; }

  play(name) {
    if (this.on && this.supported && name in PATTERNS) this.device.vibrate(PATTERNS[name]);
  }
}
