// Turns uneven frames into whole simulation ticks, so that the game runs at
// the same speed on a 30 Hz phone and a 144 Hz screen.
export function createClock(rate, maxFrame = 0.1) {
  let owed = 0
  return {
    /** @returns {number} ticks to run for a frame of `seconds` */
    advance(seconds) {
      // The epsilon absorbs rounding, so that 1/60 s is always worth two ticks.
      owed += Math.min(Math.max(seconds, 0), maxFrame) * rate
      const ticks = Math.floor(owed + 1e-6)
      owed = Math.max(0, owed - ticks)
      return ticks
    },
    /** Part of the next tick already elapsed: lets the view interpolate. */
    get alpha() {
      return owed
    },
    reset() {
      owed = 0
    },
  }
}
