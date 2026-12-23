/** The steps for Score.score, so that intents written by different people can be compared. */
export const confidence = {
  /** The question names everything that this intent needs, in its own words. */
  certain: 0.9,
  /** The question fits, and one part of it was filled in, such as the latest month. */
  likely: 0.7,
  /** The question could be meant like this. */
  possible: 0.5,
  /** Only if nobody else wants it, such as a question back. */
  weak: 0.3,
} as const;

/** Scores below this are ignored. */
export const floor = 0.2;

/**
 * When the best intent was stopped, a refusal of another one may take its place if it fits about as
 * well: "the site does not have the production of single companies".
 */
export const reach = 0.25;
