import { linkAddress } from '../../../shared/links.ts';
import { ButtonRow, Button } from '../button/button.tsx';
import { SelectField, type FieldOption } from '../field/field.tsx';

export interface ChangeField {
  name: string;
  label: string;
  value: string;
  options: readonly (FieldOption | { group: string; options: readonly FieldOption[] })[];
}

interface Props {
  /** Different for every answer on the page. */
  id: string;
  fields: readonly ChangeField[];
  /** Asks again as soon as something is chosen. Without a script the form has a button. */
  onPick?: ((name: string, value: string) => void) | undefined;
}

/** What a question was read as, as fields. Another choice asks again. */
export const ChangeForm = ({ id, fields, onPick }: Props) => (
  <form
    class="answer-fields"
    method="post"
    action={linkAddress('ask')}
    aria-label="Change how the question was read"
  >
    {fields.map(({ name, ...field }) => (
      <SelectField
        {...field}
        id={`${id}-${name}`}
        name={name}
        key={name}
        {...(onPick ? { onPick: (value: string) => onPick(name, value) } : {})}
      />
    ))}
    <div data-without-script>
      <ButtonRow>
        <Button type="submit">Ask again</Button>
      </ButtonRow>
    </div>
  </form>
);
