// Words that several rows of the table look for, written as for `has`.
export const bidding = 'bid(s|ding|der|ders)?|compan(y|ies)|appl(y|icants?)|i|we|win|consortium';
export const silence =
  'silen(t|ce)|quiet|ignor(es?|ed|ing)|(not|never|no|without|has ?nt|did ?nt) (an? )?(answer(ed)?|repl(y|ied)|respon(d|ded|se)|heard|hear)|no (answer|reply|response)';
export const station = '(filling |petrol |fuel )?(stations?|outlets?)';
export const money =
  'how (much|big|large|high)|charges?|costs?|fees?|pay(s|ing)?|paid|price|amount|rates?';
export const length =
  'how (long|fast|soon|quick(ly)?|many (working )?(days|weeks|months|years))|when|time';
export const permit =
  '(nmdpra|nuprc) permits?|permits? (from|of|by) (nmdpra|nuprc)|service permits?|m?d?ogisp|(general|major|speciali[sz]ed) (service )?permits?';
/** Two lines of business that the regulations keep apart. */
export const upstream =
  '(oil|gas|marginal)? ?fields?|upstream|oil production|(oil|gas) wells?|drilling';
export const middle = 'pipelines?|depots?|refiner(y|ies)|midstream|terminals?';
export const retail = `${station}|downstream|retail|fuel distribution`;
export const licence = 'licen[cs]es?';
export const company = 'compan(y|ies)';
export const family =
  'father|mother|brother|sister|uncle|friend|boss|company|firm|partner|team|town|village|street|area';
export const months =
  'january|february|march|april|may|june|july|august|september|october|november|december';
