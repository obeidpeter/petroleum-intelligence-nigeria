// Converts amounts of oil and gas. Every factor stands in the table of conversion factors of the
// U.S. Geological Survey, pages CF-4 and CF-5. It gives three digits, so a result has three as well.
// A conversion without such a factor is not offered.

/** What a unit measures. An amount of a liquid never turns into an amount of gas. */
export type Kind = 'liquid' | 'gas';

/** Units of one family are multiples of each other, so nothing is rounded between them. */
type Family = 'barrel' | 'metric' | 'foot' | 'crude weight' | 'energy';

interface Unit {
  kind: Kind;
  family: Family;
  /** The number of cubic metres in one of it. */
  size: number;
  many: string;
  one: string;
}

const barrel = 0.159;
const cubicFoot = 1 / 35.3;
/** For crude oil of average density. */
export const barrelsInTonne = 7.33;
/** By energy. The survey chose this factor for its assessment of the world. */
export const cubicFeetInBarrel = 6000;

const unit =
  (kind: Kind) =>
  (family: Family, size: number, many: string, one = many): Unit => ({
    kind,
    family,
    size,
    many,
    one,
  });
const [liquid, gas] = [unit('liquid'), unit('gas')];

const table = {
  barrels: liquid('barrel', barrel, 'barrels', 'barrel'),
  'thousand-barrels': liquid('barrel', 1e3 * barrel, 'thousand barrels (kb)'),
  litres: liquid('metric', 1e-3, 'litres', 'litre'),
  'cubic-metres': liquid('metric', 1, 'cubic metres', 'cubic metre'),
  'cubic-feet': liquid('foot', cubicFoot, 'cubic feet', 'cubic foot'),
  tonnes: liquid(
    'crude weight',
    barrelsInTonne * barrel,
    'tonnes of crude oil',
    'tonne of crude oil',
  ),
  scf: gas('foot', cubicFoot, 'standard cubic feet (scf)', 'standard cubic foot (scf)'),
  mmscf: gas('foot', 1e6 * cubicFoot, 'million scf (MMSCF)'),
  bscf: gas('foot', 1e9 * cubicFoot, 'billion scf (Bscf)'),
  'gas-cubic-metres': gas('metric', 1, 'cubic metres of gas', 'cubic metre of gas'),
  boe: gas(
    'energy',
    cubicFeetInBarrel * cubicFoot,
    'barrels of oil equivalent',
    'barrel of oil equivalent',
  ),
};

export type UnitId = keyof typeof table;
export const units: Readonly<Record<UnitId, Unit>> = table;
const ids = Object.keys(table) as UnitId[];

/** The units of a kind, in the order in which they are shown. */
export const unitsFor = (kind: Kind): UnitId[] => ids.filter((id) => units[id].kind === kind);

/** The units that most readers know, in the order in which they are read out. */
const known: Record<Kind, readonly UnitId[]> = {
  liquid: ['barrels', 'litres', 'cubic-metres'],
  gas: ['gas-cubic-metres', 'scf', 'mmscf'],
};

/** The unit that these words name, such as "tonne" or "cubic metres". */
export function unitNamed(words: string): UnitId | undefined {
  const asked = words.trim().toLowerCase();
  // The whole words at the start of a name, or an abbreviation in brackets.
  const isNamedBy = (name: string) =>
    asked !== '' && name.startsWith(asked) && !/[a-z]/.test(name.charAt(asked.length));
  return ids.find((id) =>
    [units[id].one, units[id].many]
      .flatMap((name) => name.toLowerCase().split('('))
      .some(isNamedBy),
  );
}

export interface Converted {
  unit: UnitId;
  value: number;
  /** False when the value is rounded to three digits. */
  exact: boolean;
}

/** The same amount in every other unit of its kind. */
export function convert(amount: number, from: UnitId): Converted[] {
  const { kind, family, size } = units[from];
  return unitsFor(kind)
    .filter((id) => id !== from)
    .map((id) => {
      const exact = units[id].family === family;
      // Twelve digits leave out the noise of a calculation with binary fractions.
      const value = Number(((amount * size) / units[id].size).toPrecision(12));
      return { unit: id, value: exact ? value : Number(value.toPrecision(3)), exact };
    });
}

/** The two results that say most about an amount. */
export const mainResults = (amount: number, from: UnitId): Converted[] => {
  const results = convert(amount, from);
  return known[units[from].kind]
    .flatMap((id) => results.filter(({ unit }) => unit === id))
    .slice(0, 2);
};

/** The largest amount that the converter takes. */
export const mostAmount = 1e12;

/** Reads "1716.74" or "1,716.74". Undefined for anything that is no number from 0 upwards. */
export function readAmount(text: string): number | undefined {
  const written = text.trim();
  // "1716,74" could be meant in two ways, so it is refused.
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(written)) return undefined;
  const amount = Number(written.replaceAll(',', ''));
  return amount <= mostAmount ? amount : undefined;
}
