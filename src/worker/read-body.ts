import { Refusal } from './respond.ts';

/**
 * Reads a request body that must be a JSON object of at most `maxBytes`. Throws a Refusal that
 * says what is wrong with anything else. `tooLong` is what it says about a longer one.
 */
export async function readJsonObject(
  request: Request,
  maxBytes: number,
  tooLong?: string,
): Promise<Record<string, unknown>> {
  if (mediaType(request) !== 'application/json')
    throw new Refusal('Send the request as JSON, with the content type application/json.', 415);

  const text = await readText(request, maxBytes, tooLong);
  if (!text.trim()) throw new Refusal('The request is empty. Send a JSON object.', 400);
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Refusal('The request is not valid JSON.', 400);
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Refusal('The request must be a JSON object.', 400);
  return value as Record<string, unknown>;
}

/** Reads the fields of a form that a page of this site has sent, in the same way. */
export async function readForm(
  request: Request,
  maxBytes: number,
  tooLong?: string,
): Promise<URLSearchParams> {
  if (mediaType(request) !== 'application/x-www-form-urlencoded')
    throw new Refusal('This address accepts only the form on its page.', 415);
  return new URLSearchParams(await readText(request, maxBytes, tooLong));
}

/** "application/json; charset=utf-8" is JSON; "text/plain; note=application/json" is not. */
const mediaType = (request: Request) =>
  request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();

async function readText(
  request: Request,
  maxBytes: number,
  tooLong = `The request is too long. It may have ${maxBytes} bytes at most.`,
): Promise<string> {
  const tooLarge = () => new Refusal(tooLong, 413);
  if (Number(request.headers.get('content-length')) > maxBytes) throw tooLarge();

  // The length may be missing or wrong, so the bytes are counted as well.
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > maxBytes) throw tooLarge();
      text += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    reader.cancel().catch(() => {}); // Nothing more will be read. A failure here does not matter.
    // Anything else means that the connection broke or the bytes are not UTF-8.
    throw error instanceof Refusal
      ? error
      : new Refusal('The request could not be read as UTF-8 text.', 400);
  }
}
