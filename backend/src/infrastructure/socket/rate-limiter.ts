export type SocketRateLimitOptions = {
  maxEvents: number;
  windowMilliseconds: number;
  now?: () => number;
};

export class SocketEventRateLimiter {
  private readonly timestamps: number[] = [];
  private readonly maxEvents: number;
  private readonly windowMilliseconds: number;
  private readonly now: () => number;

  constructor(options: SocketRateLimitOptions) {
    this.maxEvents = options.maxEvents;
    this.windowMilliseconds = options.windowMilliseconds;
    this.now = options.now ?? Date.now;
  }

  consume(): boolean {
    const currentTime = this.now();
    const cutoff = currentTime - this.windowMilliseconds;

    while (this.timestamps.length > 0 && this.timestamps[0]! <= cutoff) {
      this.timestamps.shift();
    }

    if (this.timestamps.length >= this.maxEvents) {
      return false;
    }

    this.timestamps.push(currentTime);
    return true;
  }
}
