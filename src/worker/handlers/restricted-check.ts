import { failure, json } from '../respond.ts';
import { reviewerFixture } from '../reviewer-fixture.ts';
import { isReviewer } from '../reviewer.ts';
import type { Handler } from '../router.ts';

export const restrictedCheck: Handler = ({ request, env }) =>
  isReviewer(request, env)
    ? json(reviewerFixture)
    : failure('Reviewer permission is required.', 403);
