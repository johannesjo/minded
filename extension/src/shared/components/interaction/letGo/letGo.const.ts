/**
 * What follows when the dashboard sun is flung *away* (up, off the screen):
 * nothing to do. The fling *is* the letting go, so it is also the ending - one
 * line over the empty sky, and then the sky clears by itself. It used to ask
 * "What do you want to let go of?" with a field and a "Not now", which turned
 * the one gesture that was already finished into another thing to answer.
 */

/**
 * Says only what was just seen, never what it should have felt like, and it
 * names neither sun nor moon - it is true under both.
 */
export const LET_GO_LINE = "There it goes.";

/** Fade in/out of the let-go moment itself. Matches the grounding fade. */
export const LET_GO_FADE_MS = 600;

/**
 * The line waits for the flung sun to fly off the top of the screen before it
 * appears - the flight *is* the release, so cutting to words mid-flight betrays
 * the gesture. But not every release clears the viewport promptly: a gentle
 * fling can stall on-screen and a slow drag-up only clears near the end of its
 * long completion. So the reveal is capped - once this long the line comes up
 * regardless, and the sun (by now high and rising) is soft-faded out rather than
 * snapped, so the hand-off stays soft. A brisk fling clears well before this and
 * reveals the moment it does (see Sun's onFlungOffscreen).
 */
export const LET_GO_REVEAL_MAX_MS = 800;

/**
 * From the moment opening to it starting to fade: the words are spoken in for
 * about the first half (voiceRevealTiming.ts), then simply stand.
 */
export const LET_GO_REST_MS = 2800;
