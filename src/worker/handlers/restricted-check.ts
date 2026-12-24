import { json, Refusal } from '../respond.ts';
import { reviewerFixture } from '../reviewer-fixture.ts';
import { isReviewer } from '../reviewer.ts';
import type { Handler } from '../router.ts';

export const restrictedCheck: Handler = ({ request, env }) => {
  if (!isReviewer(request, env)) throw new Refusal('Reviewer permission is required.', 403);
  return json(reviewerFixture);
};
