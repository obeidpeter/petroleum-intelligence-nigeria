import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Button } from '../button/button.tsx';
import { LayerMark } from '../layer-shape/layer-shape.tsx';
import { isApproximate, shapeState, statusNames } from '../layer-shape/shapes.ts';
import { ProblemLine } from '../message/message.tsx';
import type { Placed } from './cluster.ts';
import type { MapContent } from './files.ts';
import { stackTitle } from './words.ts';

interface MessageProps {
  children: ComponentChildren;
  /** What the button does, in words. */
  action?: string | undefined;
  onAction?: (() => void) | undefined;
  /** Something did not work. */
  isProblem?: boolean;
}

/** Says on the map what the map cannot show. It is read out when it appears. */
export const MapMessage = ({ children, action, onAction, isProblem }: MessageProps) => (
  <div class="map-view-message" role={isProblem ? 'alert' : 'status'}>
    {isProblem ? <ProblemLine>{children}</ProblemLine> : <p>{children}</p>}
    {action && onAction && <Button onClick={onAction}>{action}</Button>}
  </div>
);

/** The chosen record is on this map, and the filters hide it. */
export const HiddenChoice = ({
  name,
  onClear,
}: {
  name: string;
  onClear?: (() => void) | undefined;
}) => (
  <MapMessage action="Clear the filters" onAction={onClear}>
    {name} is chosen, but the filters hide it.
  </MapMessage>
);

export const NothingShown = ({
  words = 'No facility on the map fits the filters.',
  onClear,
}: {
  words?: string | undefined;
  onClear?: (() => void) | undefined;
}) => (
  <MapMessage action="Clear the filters" onAction={onClear}>
    {words}
  </MapMessage>
);

interface StackProps {
  members: readonly Placed[];
  layers: MapContent['layers'];
  onChoose: (id: string) => void;
  onClose: () => void;
}

/** The facilities at one point, which no zoom can part. The keyboard goes into the list. */
export function MapStack({ members, layers, onChoose, onClose }: StackProps) {
  const list = useRef<HTMLUListElement>(null);
  // Before the list is drawn, so that Escape works from the first moment.
  useLayoutEffect(() => list.current?.querySelector('button')?.focus(), [members]);
  const title = stackTitle(members);
  return (
    <div
      class="map-view-stack"
      role="dialog"
      aria-label={title}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onClose();
      }}
    >
      <div class="map-view-stack-top">
        <p>{title}</p>
        <Button onClick={onClose}>Close</Button>
      </div>
      <ul role="list" ref={list}>
        {members.map(({ record }) => {
          const layer = layers.find(({ id }) => id === record.layer);
          return (
            <li key={record.id}>
              <button type="button" onClick={() => onChoose(record.id)}>
                <svg viewBox="-12 -12 24 24" aria-hidden="true">
                  {layer && (
                    <LayerMark
                      shape={layer.shape}
                      group={layer.group}
                      state={shapeState(record.status)}
                      approximate={isApproximate(record.precision)}
                    />
                  )}
                </svg>
                <span>{record.name}</span>
                <small>
                  {[layer?.singular, statusNames[record.status]].filter(Boolean).join('. ')}
                </small>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
