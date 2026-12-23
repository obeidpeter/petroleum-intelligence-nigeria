# Checks on the web

Two commands make requests to other computers. Both use a neutral name in their requests, always check certificates, and never run as part of `npm test`.

## Links: `npm run check:links`

Visits every address in `data/` once and prints a table with the problems first. `--json` prints the same as JSON; add `--silent` after `npm run` to get nothing but JSON.

| Result      | Meaning                                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------------- |
| ok          | The page or file is there, possibly after redirects, which are listed                                                 |
| dead        | The site answers 404 or 410                                                                                           |
| unreachable | Any other failure, with the reason: a refusal, an error, no answer, a bad certificate. Open the link in a browser     |
| not checked | The site asks automated tools to stay out, in its robots.txt or in the list below. Open the link in a browser as well |

`--write` records the result, the day and a note in the `link` of each source in `data/sources/` and changes nothing else. It leaves a source that was not checked as it is. A note written by hand stays until the status changes or the check has something to say.

The command ends with 1 only when the link of a source was `ok` in `data/` and is dead now. It ends with 2 when it could not run. That includes a computer without a connection: when fewer than half of the visited addresses gave any answer, nothing is recorded.

`keepOut` in `scripts/check-links.config.ts` lists places that must never be requested automatically, whatever their robots.txt says. Do not remove an entry to get a link checked. Add one when a site's terms ask for it.

Behind a proxy, Node needs `NODE_USE_ENV_PROXY=1` to use the address in `HTTPS_PROXY`.

## A published copy: `npm run smoke -- https://site.example`

Checks the start page and its files, the addresses of the other pages, caching, compression, the published figures, one answer of the assistant, the answers to wrong requests, `/healthz`, that a made-up identity opens nothing, and that the security headers come with every one of these answers. It compares with `data/` and `src/worker/headers.ts` in your checkout, so check out the commit that was published first. `--expect-version x` also compares the version in `/healthz`.

Each check prints `pass`, `fail` or `check by hand`. A list of what only a person can check follows, for example that the hosting platform removes an identity that a visitor sends.

| Ends with | When                                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| 0         | No check failed                                                                                             |
| 1         | A check failed, the site did not answer, or another page is at the address                                  |
| 2         | The command could not run, for example without an address or with a damaged token                           |
| 3         | The site asks for sign-in, refuses the request or lets only browsers in, so nothing behind that was checked |

To check a site that asks for sign-in, let the hosting platform create an access token, and put it in the environment variable `SITE_ACCESS_TOKEN` for this one command. It is sent only to the address you give, in the header `OAI-Sites-Authorization`, and never printed. Never store it in a file. Withdraw it afterwards.

To try the command, run `npm run dev` and then `npm run smoke -- http://localhost:3000`.
