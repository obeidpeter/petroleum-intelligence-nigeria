// The units that the converter of the glossary offers, how they are called, and which results it
// reads out. The factors and the calculation are in src/shared/conversion.ts.
import { convertRounded, type Rounded, type Substance } from '../../../shared/conversion.ts';

interface Unit {
  /** What it measures. A unit is only converted into others of its kind. */
  kind: Substance;
  /** The name that src/shared/conversion.ts reads. */
  name: string;
  many: string;
  one: string;
}

const unit =
  (kind: Substance) =>
  (name: string, many = name, one = many): Unit => ({ kind, name, many, one });
const [liquid, gas] = [unit('liquid'), unit('gas')];

const table = {
  barrels: liquid('barrels', 'barrels', 'barrel'),
  'thousand-barrels': liquid('thousand barrels', 'thousand barrels (kb)'),
  litres: liquid('litres', 'litres', 'litre'),
  'cubic-metres': liquid('cubic metres', 'cubic metres', 'cubic metre'),
  'cubic-feet': liquid('cubic feet', 'cubic feet', 'cubic foot'),
  tonnes: liquid('tonnes', 'tonnes of crude oil', 'tonne of crude oil'),
  scf: gas('cubic feet', 'standard cubic feet (scf)', 'standard cubic foot (scf)'),
  mmscf: gas('MMSCF', 'million scf (MMSCF)'),
  bscf: gas('Bscf', 'billion scf (Bscf)'),
  'gas-cubic-metres': gas('cubic metres', 'cubic metres of gas', 'cubic metre of gas'),
  boe: gas('barrels of oil equivalent', 'barrels of oil equivalent', 'barrel of oil equivalent'),
};

export type UnitId = keyof typeof table;
export const units: Readonly<Record<UnitId, Unit>> = table;
const ids = Object.keys(table) as UnitId[];

/** The units of a kind, in the order in which they are shown. */
export const unitsFor = (kind: Substance): UnitId[] => ids.filter((id) => units[id].kind === kind);

/** The units that most readers know, in the order in which they are read out. */
const known: Record<Substance, readonly UnitId[]> = {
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

export interface Converted extends Rounded {
  unit: UnitId;
}

/** The same amount in every other unit of its kind. */
export function convert(amount: number, from: UnitId): Converted[] {
  const { kind, name } = units[from];
  return unitsFor(kind).flatMap((id) => {
    const result = id === from ? undefined : convertRounded(amount, kind, name, units[id].name);
    return result ? [{ unit: id, ...result }] : [];
  });
}

/** The two results that say most about an amount. */
export const mainResults = (amount: number, from: UnitId): Converted[] => {
  const results = convert(amount, from);
  return known[units[from].kind]
    .flatMap((id) => results.filter(({ unit }) => unit === id))
    .slice(0, 2);
};
