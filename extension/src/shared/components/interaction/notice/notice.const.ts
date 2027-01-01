/**
 * Cues for the "notice → tap" micro-action (the NOTICE interaction).
 *
 * Each cue invites one small, embodied or sensory anchor in the *present
 * moment* - something the user actually does, then confirms with a single tap.
 * That keeps it on the right side of the bar for what we say: we name an
 * observed action, never an inferred feeling; the here-and-now, never a stale
 * timestamp; and there is nothing to score, type, or get "right".
 *
 * This is also the pool the daily-questions card offers as its *quick pause* -
 * the read-and-do alternative for a morning (or evening) with no time to type
 * (see `getQuickPause.ts`; the card takes only the lines - the `done` tap
 * belongs to this NOTICE screen alone). That is why the pool grew past pure
 * sensory anchors into short complete practices: naming what is here, letting
 * one thought pass, open attention. Same shape, same bar; a second pool of
 * near-identical lines would only have split the content in two.
 *
 * Still deliberately no breath cue, and now for a sharper reason than before.
 * The old wording ("the sun already *is* the breath") described a collision that
 * does not exist on this screen - the sun breathes only in guided pauses, never
 * behind a NOTICE cue. The real objection is that a breath printed as text is a
 * *worse* version of something the app can actually do: "Take one slow breath."
 * with nothing moving is an instruction, while the same words over a swelling
 * disc are a practice you can follow. So the breath is not a cue here - it
 * stays where the sun already leads it, in the strong-friction intervention
 * pause (`StrongFrictionBreathPause`). It briefly had its own doorway off the
 * daily-questions card (`/quickBreath`); that was cut - see getQuickPause.ts.
 *
 * No decorative glyph, by design: platform emoji are the loudest, most chat-app
 * mark available - they render differently on every OS, sit at full saturation,
 * and clash with the hand-tuned serif/sky language around them. The serif cue
 * line carries the screen on its own, and the minimalism principle says the
 * glyph must earn its place; it doesn't. (See #168, follow-up to #129.)
 *
 * Now and then a cue the real sky answers takes the place of one of these
 * (sky/skyCues.ts). Those stay out of this pool: they are only true for minutes
 * at a time, and the widget shares this list.
 *
 * - `cue`  the invitation - gentle, never an order
 * - `done` the confirming tap's label - a quiet acknowledgement of the doing
 * - `isOutward` it points at something out there - a sound, a colour, the air -
 *   so there may be something to keep (NoticeInteraction's "keep this moment").
 *   Never on a cue about the body or a feeling: to someone naming what hurts,
 *   that offer would be tone-deaf.
 */
export interface NoticeCue {
  cue: string;
  done: string;
  isOutward?: true;
}

export const NOTICE_CUES: ReadonlyArray<NoticeCue> = [
  { cue: "Feel both feet on the floor.", done: "I can feel them" },
  { cue: "Let your jaw and shoulders soften.", done: "I let go" },
  { cue: "Let your hands fall open and rest.", done: "Resting" },
  {
    cue: "Find the farthest thing you can see, and rest your eyes on it.",
    done: "I’m back",
    isOutward: true,
  },
  {
    cue: "Listen for the most distant sound you can hear.",
    done: "I hear it",
    isOutward: true,
  },
  {
    cue: "Notice the texture under your fingertips.",
    done: "Noticed",
    isOutward: true,
  },
  { cue: "Feel the weight of your body, wherever you are.", done: "I feel it" },
  {
    cue: "Notice the temperature of the air on your skin.",
    done: "Noticed",
    isOutward: true,
  },
  {
    cue: "Find three colors around you.",
    done: "Found them",
    isOutward: true,
  },
  // Short complete practices - a little more than a single noticing, still done
  // in well under a minute and confirmed by the same one tap. Kept ASCII and
  // ≤70 chars like every other cue, so any of them can also ride the widget.
  // Everything here must stay doable in a breath or two: the moment a cue takes
  // long enough to plan around, it earns the "I don't have time for this"
  // dismissal that these exist to slip under.
  { cue: "Notice your next thought, and let it pass.", done: "It passed" },
  // Naming, not judging: the user supplies the word, the app never guesses it.
  // No gratitude cue here on purpose - the widget rotation already carries the
  // Gratitude questions verbatim, and an imperative restatement of one only put
  // the same invitation in the pool twice.
  { cue: "Name what you feel, without judging it.", done: "There it is" },
  {
    // No stated duration. A cue that names a minute is the one thing here that
    // looks like it needs planning around - and the widget already carries the
    // stretch and window suggestions as ACTION_ADVICE, so cues repeating them
    // only put two of each in the same rotation.
    cue: "Notice whatever is here: sounds, thoughts, feelings.",
    done: "I noticed",
  },
];
