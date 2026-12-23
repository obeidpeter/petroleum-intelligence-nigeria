const common = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'",
};
function pilotJson(data, status = 200, extra = {}) {
  return Response.json(data, {
    status,
    headers: { ...common, 'Cache-Control': 'no-store', ...extra },
  });
}
function reviewer(request, env) {
  const identity = request.headers.get('oai-authenticated-user-id');
  if (!identity || !env.REVIEWER_USER_IDS) return false;
  return env.REVIEWER_USER_IDS.split(',')
    .map((value) => value.trim())
    .includes(identity);
}
export default {
  async fetch(request, env = {}) {
    const path = new URL(request.url).pathname;
    const read = request.method === 'GET' || request.method === 'HEAD';
    if (read && path === '/data/public.json') return pilotJson(DATA);
    if (read && path === '/api/permissions')
      return pilotJson({ role: reviewer(request, env) ? 'reviewer' : 'public-data viewer' });
    if (read && path === '/api/restricted-check') {
      return reviewer(request, env)
        ? pilotJson(restrictedFixture())
        : pilotJson({ error: 'Reviewer permission is required.' }, 403);
    }
    if (path === '/api/ask' && request.method === 'POST') {
      if (!request.headers.get('content-type')?.includes('application/json'))
        return pilotJson({ error: 'Use JSON.' }, 415);
      const raw = await request.text();
      if (raw.length > 3000) return pilotJson({ error: 'The question is too long.' }, 413);
      let question;
      try {
        ({ question } = JSON.parse(raw));
      } catch {
        return pilotJson({ error: 'Use a valid JSON object.' }, 400);
      }
      if (typeof question !== 'string' || !question.trim() || question.length > 420)
        return pilotJson({ error: 'Enter a question between 1 and 420 characters.' }, 400);
      return pilotJson(answerQuestion(DATA, question, reviewer(request, env)));
    }
    const item = read && STATIC[path === '/index.html' ? '/' : path];
    if (item)
      return new Response(
        request.method === 'HEAD'
          ? null
          : Uint8Array.from(atob(item.base64), (letter) => letter.charCodeAt(0)),
        {
          headers: {
            ...common,
            'Content-Type': item.type,
            'Cache-Control': path === '/' ? 'no-store' : 'private, max-age=0, must-revalidate',
          },
        },
      );
    return pilotJson({ error: 'This page could not be found.' }, 404);
  },
};
