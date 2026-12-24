// The only part of the browser code that uses Preact outside of an island. It is loaded with the
// first island of a page.
import {
  Component,
  hydrate,
  render,
  type ComponentChildren,
  type ComponentType,
  type RenderableProps,
} from 'preact';

interface GuardProps {
  onFailure: (error: unknown) => void;
  children: ComponentChildren;
}

/** Notices an error anywhere below it, also a long time after the first drawing. */
class Guard extends Component<GuardProps, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override componentDidCatch(error: unknown) {
    this.props.onFailure(error);
  }
  override render({ children }: RenderableProps<GuardProps>) {
    return this.state.failed ? null : children;
  }
}

/** Takes over the HTML that the worker has written into the host. */
export function draw(
  host: HTMLElement,
  Part: ComponentType<object>,
  props: object,
  onFailure: (error: unknown) => void,
): void {
  hydrate(
    <Guard onFailure={onFailure}>
      <Part {...props} />
    </Guard>,
    host,
  );
}

/** Ends the part, with its effects, and empties the host. */
export const clear = (host: HTMLElement): void => render(null, host);
