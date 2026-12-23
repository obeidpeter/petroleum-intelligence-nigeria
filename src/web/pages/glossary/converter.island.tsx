import { useState } from 'preact/hooks';
import { formatAnySize } from '../../../shared/format.ts';
import { linkAddress } from '../../../shared/links.ts';
import { Button } from '../../components/button/button.tsx';
import { SelectField, TextField } from '../../components/field/field.tsx';
import { Notice } from '../../components/notice/notice.tsx';
import { SourceLink, type CitedSource } from '../../components/source/source.tsx';
import { useAddress } from '../../lib/address.ts';
import {
  barrelsInTonne,
  convert,
  cubicFeetInBarrel,
  mostAmount,
  readAmount,
  units,
  unitsFor,
  type Kind,
  type UnitId,
} from './conversion.ts';
import { conversion } from './parameters.ts';

export interface ConverterProps {
  /** As the reader typed it. Empty for the usual amount. */
  amount: string;
  unit: UnitId;
  /** The filters of the list, for a reader without scripts. */
  filters: Readonly<Record<string, string>>;
  /** What the factors and the notes below the results rest on. */
  sources: { factors: CitedSource; standardFoot: CitedSource; densities: CitedSource };
}

const toOptions = (kind: Kind) =>
  unitsFor(kind).map((id) => ({ value: id, label: units[id].many }));
const options = [
  { group: 'Oil and other liquids', options: toOptions('liquid') },
  { group: 'Natural gas', options: toOptions('gas') },
];

/**
 * An amount in every other unit of its kind. The worker writes the results for the values in the
 * address, so it also works as a plain form.
 */
export default function Converter({ sources, filters, ...start }: ConverterProps) {
  const [amount, setAmount] = useState(start.amount);
  const [unit, setUnit] = useState(start.unit);
  useAddress({ amount, unit }, conversion);

  const number = amount.trim() ? readAmount(amount) : 1;
  const { kind, one, many } = units[unit];
  return (
    <form
      class="glossary-converter"
      method="get"
      action={linkAddress('glossary', {}, 'converter')}
      aria-label="Convert units"
      autocomplete="off"
      onSubmit={(event) => event.preventDefault()}
    >
      {Object.entries(filters).map(([name, value]) => (
        <input type="hidden" name={name} value={value} key={name} />
      ))}
      <TextField
        id="converter-amount"
        name="amount"
        label="Amount"
        value={amount}
        placeholder="1"
        number
        onType={setAmount}
        problem={
          number === undefined
            ? `Type a number from 0 to ${formatAnySize(mostAmount)}, such as 1,716.74.`
            : undefined
        }
      />
      <SelectField
        id="converter-unit"
        name="unit"
        label="Unit"
        options={options}
        value={unit}
        onPick={(value) => setUnit(value as UnitId)}
      />
      <Button type="submit" data-without-script>
        Convert
      </Button>

      <p class="glossary-converted" role="status">
        {number !== undefined && (
          <>
            <b>
              {formatAnySize(number)} {number === 1 ? one : many}
            </b>{' '}
            in other units:
          </>
        )}
      </p>
      {number !== undefined && (
        <dl class="glossary-results">
          {convert(number, unit).map(({ unit: id, value, exact }) => (
            <div key={id}>
              <dt>{units[id].many}</dt>
              <dd>
                {!exact && value > 0 && 'about '}
                {formatAnySize(value)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {kind === 'liquid' ? <LiquidNotes {...sources} /> : <GasNotes {...sources} />}
    </form>
  );
}

type Sources = ConverterProps['sources'];

const LiquidNotes = ({ factors, densities }: Sources) => (
  <>
    <Notice>
      <p>
        <b>Tonnes are only a rule of thumb.</b> The weight of a barrel depends on the oil. The
        converter takes {barrelsInTonne} barrels to the tonne, for crude oil of average density. A
        tonne of a lighter crude fills more barrels.
      </p>
      <p>
        Petrol, diesel and cooking gas have densities of their own, so their tonnes are not
        converted here. A table of them is in the <SourceLink {...densities} />.
      </p>
    </Notice>
    <p>
      One barrel is 159 litres, and one cubic metre is 6.29 barrels or 35.3 cubic feet. These
      factors have three digits, so the results have three as well. Source:{' '}
      <SourceLink {...factors} />.
    </p>
  </>
);

const GasNotes = ({ factors, standardFoot }: Sources) => (
  <>
    <Notice>
      <p>
        <b>Barrels of oil equivalent are only a rule of thumb.</b> They compare energy, and how much
        energy a cubic foot holds depends on the gas. The converter takes{' '}
        {formatAnySize(cubicFeetInBarrel)} cubic feet to the barrel, which is a common factor and
        not the only one.
      </p>
    </Notice>
    <p>
      One cubic metre is 35.3 cubic feet when both are measured at the same temperature and
      pressure. The law sets 60 degrees Fahrenheit and 14.696 pounds per square inch for the
      standard cubic foot (<SourceLink {...standardFoot} />
      ). The factors have three digits, so the results have three as well. Source:{' '}
      <SourceLink {...factors} />.
    </p>
  </>
);
