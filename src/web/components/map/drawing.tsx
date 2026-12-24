import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isApproximate, shapeState } from '../layer-shape/shapes.ts';
import { gather, nextTowards, viewOfMembers, type Group, type Placed } from './cluster.ts';
import type { MapContent } from './files.ts';
import { filterRecords, type MapFilter } from './filter.ts';
import type { Frame } from './frame.ts';
import { useGestures } from './gestures.ts';
import type { Ground } from './ground.ts';
import { freeDegrees, placeNames } from './labels.ts';
import type { LiveMapProps } from './live-map.tsx';
import { Mark, Ring } from './marks.tsx';
import { HiddenChoice, MapStack, NothingShown } from './messages.tsx';
import { beyondView, useMovingView } from './moving.ts';
import { ringParts, routePath } from './still.ts';
import {
  boxOfState,
  bringIn,
  clamp,
  drawEdge,
  edgeWidth,
  fit,
  readPlace,
  round,
  scaleBar,
  toMap,
  toScreen,
  viewBox,
  viewOfRecord,
  writePlace,
  zoomAt,
  type Box,
  type Point,
  type Size,
  type View,
  type ViewName,
} from './view.ts';
import { countWhere, groupLabel, keyboardHelp } from './words.ts';

interface Props extends LiveMapProps {
  content: MapContent;
  frame: Frame;
  /** Tells which states have no name on the map now. */
  onNames: (missing: readonly string[]) => void;
}

/** The screens for which the styles show the arrangement for phones. */
const phoneScreen = 'not all and (min-width: 62.5em)';
/** A press counts for the nearest mark within this many pixels, which makes it 44 wide. */
const reach = 22;
const nobody: MapFilter = {};

/** The map with its files loaded and its size known. */
export function Drawing(props: Props) {
  const { id, still, home, homeLabel, filter = nobody, chosen, content, frame, onNames } = props;
  const { ground, places, layers } = content;
  const { width, height, text, gap, measure, zoom } = frame;
  const size = useMemo((): Size => ({ width, height }), [width, height]);

  // ---------- What is shown ----------

  const { state, status, q } = filter;
  const wanted = filter.layers?.join();
  const shown = useMemo(() => {
    const fitting = new Set(
      filterRecords(
        places.map(({ record }) => record),
        { state, status, q, layers: wanted?.split(',').filter(Boolean) },
        { layers, states: ground.states },
      ),
    );
    return places.filter(({ record }) => fitting.has(record));
  }, [places, layers, ground, state, status, q, wanted]);
  const choice = places.find(({ record }) => record.id === chosen);
  const isHidden = choice !== undefined && !shown.includes(choice);

  // ---------- The view ----------

  const land = useRef<SVGGElement>(null);
  const marks = useRef<SVGGElement>(null);
  const blocks = useRef<SVGPathElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const viewOf = (part: ViewName | Box) =>
    clamp(fit(typeof part === 'string' ? viewBox(part) : part, size, edgeWidth), size);
  /** What the map shows when nobody has moved it, and so what needs no words in the address. */
  const usualView = (): View => {
    if (choice) return clamp(viewOfRecord(choice.record, size), size);
    const shape = ground.states.find((item) => item.id === state);
    if (shape) return viewOf(boxOfState(shape));
    return viewOf(props.onPhone && matchMedia(phoneScreen).matches ? props.onPhone : home);
  };
  const isUsual = useRef(false);
  const { now, drawn, glide, jump, stay } = useMovingView({
    size,
    zoom,
    start: () => readPlace(props.place ?? '') ?? usualView(),
    usual: () => (isUsual.current ? usualView() : undefined),
    paint(view, base, isMoving) {
      const [x, y] = toScreen(view, size, [0, 0]);
      land.current?.setAttribute(
        'transform',
        `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${view.scale / ground.units})`,
      );
      const factor = view.scale / base.scale;
      const [left, top] = toScreen(view, size, toMap(base, size, [0, 0]));
      marks.current?.setAttribute(
        'transform',
        `translate(${left.toFixed(2)} ${top.toFixed(2)}) scale(${factor})`,
      );
      blocks.current?.setAttribute('d', edgePath(view, size));
      svg.current?.toggleAttribute('data-moving', isMoving);
    },
  });

  // ---------- Marks and names ----------

  const marked = isHidden ? undefined : chosen;
  const gathering = useMemo(() => ({ gap, text, chosen: marked }), [gap, text, marked]);
  const groups = useMemo(
    () => gather(shown, drawn.scale, gathering),
    [shown, drawn.scale, gathering],
  );
  const labels = useMemo(
    () =>
      new Map(
        groups.map((group) => [
          group,
          groupLabel(
            group,
            content.names,
            group.members.length > 1 && !viewOfMembers(group, drawn, size, gathering),
          ),
        ]),
      ),
    [groups],
  );
  const inReach = groups.filter((group) => {
    const [x, y] = toScreen(drawn, size, [group.x, group.y]);
    return (
      x > -width * beyondView &&
      x < width * (1 + beyondView) &&
      y > -height * beyondView &&
      y < height * (1 + beyondView)
    );
  });
  const bar = scaleBar(drawn.scale, Math.min(130, width * 0.3));
  const tools = toolsBox(size, text);
  // With large text the buttons need the width of a small map, and the bar stands above them.
  const barBottom =
    tools[0] < edgeWidth + bar.length + 24 + 40 * text ? tools[1] - 14 : height - edgeWidth - 14;
  const names = useMemo(() => {
    const placed = placeNames({
      ground,
      view: drawn,
      size,
      groups: inReach,
      measure,
      text,
      state,
      edge: edgeWidth,
      withPlate: true,
      withLeads: true,
      keepFree: [tools, [0, barBottom - 18 * text, edgeWidth + bar.length + 18, barBottom + 14]],
    });
    return {
      ...placed,
      degrees: freeDegrees(drawEdge(drawn, size).labels, placed.taken, size, measure, text),
    };
  }, [ground, drawn, size, groups, measure, text, state]);
  const missing = names.missing.join();
  useEffect(() => onNames(missing ? missing.split(',') : []), [missing]);

  // ---------- What the reader does ----------

  /** A record in the group that the keyboard is at. */
  const [active, setActive] = useState<string>();
  const [stack, setStack] = useState<readonly Placed[]>();
  const [said, say] = useState('');
  /** Chosen on this map, which stays where it is then. */
  const pressed = useRef<string | undefined>(undefined);
  const activeGroup = groups.find(({ members }) =>
    members.some(({ record }) => record.id === active),
  );

  const choose = (record: string) => {
    pressed.current = record;
    props.onChoose?.(record);
  };
  const open = (group: Group, byKeyboard: boolean) => {
    const { members } = group;
    const [first] = [...members].sort((a, b) => a.y - b.y || a.x - b.x);
    if (!first) return;
    if (members.length === 1) {
      choose(first.record.id);
      return;
    }
    const next = viewOfMembers(group, now(), size, gathering);
    if (!next) {
      setStack(members);
      return;
    }
    jump(next);
    setActive(byKeyboard ? first.record.id : undefined);
    say(`Zoomed in. ${countWhere(members, content.names)}.`);
  };
  const goTo = (group: Group | undefined) => {
    const first = group?.members[0];
    if (!group || !first) return;
    setActive(first.record.id);
    const view = now();
    const next = bringIn(view, size, [group.x, group.y]);
    if (next.x !== view.x || next.y !== view.y) jump(next);
  };

  /** What a key or a button did to the view, which is said together with what is in it then. */
  const done = useRef('');
  const move = (words: string, view: View) => {
    if (isSame(now(), clamp(view, size))) return;
    done.current = words;
    jump(view);
  };
  const inside = ({ x, y }: Group, view: View): Point | undefined => {
    const [px, py] = toScreen(view, size, [x, y]);
    return px >= 0 && px <= width && py >= 0 && py <= height ? [px, py] : undefined;
  };
  /** The mark that the keyboard is at stays where it is, and what is round it moves. */
  const zoomBy = (factor: number) => {
    const at = activeGroup && inside(activeGroup, now());
    move(factor > 1 ? 'Zoomed in' : 'Zoomed out', zoomAt(now(), size, factor, at));
  };
  const goHome = () => move('The first view', viewOf(home));
  useEffect(() => {
    if (!done.current) return;
    const inView = groups.filter((group) => inside(group, drawn));
    // Arrow keys go on from the middle when they would start from a mark that nobody sees.
    if (activeGroup && !inView.includes(activeGroup)) setActive(undefined);
    const members = inView.flatMap((group) => group.members);
    say(
      `${done.current}. ${members.length ? countWhere(members, content.names) : 'No facility'} in view.`,
    );
    done.current = '';
  }, [drawn]);

  useGestures(svg, {
    takesAll: props.isPage ?? false,
    onPan: (dx, dy) => {
      const { x, y, scale } = now();
      glide({ x: x - dx / scale, y: y - dy / scale, scale });
    },
    onZoom: (factor, at) => glide(zoomAt(now(), size, factor, at)),
    onPress(at, target) {
      setActive(undefined);
      const name = target.closest('[data-mark]')?.getAttribute('data-mark');
      const group = name ? groups.find((item) => keyOf(item) === name) : nearest(groups, at);
      if (group) {
        open(group, false);
        return;
      }
      const place = target.closest('[data-state]')?.getAttribute('data-state');
      if (place && place !== state) props.onState?.(place);
    },
  });
  const nearest = (all: readonly Group[], [x, y]: Point): Group | undefined => {
    const view = now();
    let best: Group | undefined;
    let least = reach;
    for (const group of all) {
      const [groupX, groupY] = toScreen(view, size, [group.x, group.y]);
      const away = Math.hypot(groupX - x, groupY - y);
      if (away <= least) [best, least] = [group, away];
    }
    return best;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const view = now();
    const direction = directions[event.key];
    const index = activeGroup ? groups.indexOf(activeGroup) : -1;
    if (direction && event.shiftKey) {
      const [dx, dy] = direction;
      move(movedTo[event.key] ?? '', {
        ...view,
        x: view.x + (dx * 80) / view.scale,
        y: view.y + (dy * 80) / view.scale,
      });
    } else if (direction) {
      const from: Point = activeGroup ? [activeGroup.x, activeGroup.y] : [view.x, view.y];
      goTo(
        nextTowards(groups, from, direction, view.scale) ?? (activeGroup ? undefined : groups[0]),
      );
    } else if (event.key === 'PageDown') goTo(groups[(index + 1) % groups.length]);
    else if (event.key === 'PageUp')
      goTo(groups[(Math.max(index, 0) - 1 + groups.length) % groups.length]);
    else if (event.key === 'Enter' || event.key === ' ') {
      if (activeGroup) open(activeGroup, true);
    } else if (event.key === '+' || event.key === '=') zoomBy(1.6);
    else if (event.key === '-') zoomBy(1 / 1.6);
    else if (event.key === '0') goHome();
    else return;
    event.preventDefault();
  };

  // ---------- What the page does ----------

  const showRecord = (record: string) => {
    const place = places.find((item) => item.record.id === record);
    if (place) jump(viewOfRecord(place.record, size));
  };
  const { controls } = props;
  useEffect(() => {
    if (!controls) return;
    controls.current = {
      show: (what) => jump(viewOf(what === 'home' ? home : what)),
      showRecord,
      focus: () => svg.current?.focus(),
    };
  });
  const isFirst = useRef(true);
  useLayoutEffect(() => {
    if (!isFirst.current && chosen) {
      if (chosen === pressed.current) stay();
      else showRecord(chosen);
    }
    pressed.current = undefined;
  }, [chosen]);
  useLayoutEffect(() => {
    const shape = ground.states.find((item) => item.id === state);
    if (!isFirst.current && (shape || !chosen))
      jump(shape ? viewOf(boxOfState(shape)) : viewOf(home));
  }, [state]);
  // Not for a new size: that has another usual view, and this says whether the last one was shown.
  useLayoutEffect(() => {
    isUsual.current = isSame(drawn, usualView());
  }, [drawn, chosen, state]);
  // The page keeps the place in the address, together with what is chosen.
  useEffect(() => {
    if (!isFirst.current) props.onMove?.(isSame(drawn, usualView()) ? '' : writePlace(drawn));
    isFirst.current = false;
  }, [drawn, chosen, state]);
  // A list of marks that the filters or a zoom have changed says nothing true any more.
  useEffect(() => setStack(undefined), [shown, drawn]);

  // ---------- The picture ----------

  const groundLayer = useMemo(
    () => <GroundLayer ground={ground} canPress={props.onState !== undefined} />,
    [ground, props.onState !== undefined],
  );
  const layerOf = useMemo(() => new Map(layers.map((layer) => [layer.id, layer])), [layers]);
  const here = ground.states.find((item) => item.id === state);
  const lines = useMemo(
    () => shown.filter(({ record }) => record.route).map(({ record }) => record),
    [shown],
  );
  return (
    <>
      <svg
        ref={svg}
        class="map-view-drawing"
        viewBox={`0 0 ${width} ${height}`}
        role="application"
        aria-label={`${still.label}. ${keyboardHelp}`}
        aria-activedescendant={activeGroup && `${id}-${keyOf(activeGroup)}`}
        tabindex={0}
        onKeyDown={onKeyDown}
      >
        <g ref={land}>
          {groundLayer}
          {here && <path class="map-view-here" d={here.path} />}
          {lines.map((record) => (
            <path
              class={
                record.id === chosen ? 'map-view-route map-view-route-chosen' : 'map-view-route'
              }
              d={routePath(record.route ?? [], ground.units)}
              key={record.id}
            />
          ))}
        </g>
        <g ref={marks}>
          <g aria-hidden="true">
            {names.leads.map(({ from, to }) => (
              <g class="map-view-lead" key={from.join()}>
                <path d={`M${from.map(round).join(' ')}L${to.map(round).join(' ')}`} />
                <circle cx={round(from[0])} cy={round(from[1])} r="2" />
              </g>
            ))}
            {names.names.map(({ kind, x, y, lines: [first, second] }) => (
              <text class={`map-view-name-${kind}`} x={round(x)} y={round(y)} key={first}>
                {first}
                {second && (
                  <tspan x={round(x)} dy="1.17em">
                    {second}
                  </tspan>
                )}
              </text>
            ))}
          </g>
          {inReach.map((group) => {
            const [x, y] = toScreen(drawn, size, [group.x, group.y]);
            const key = keyOf(group);
            return (
              <g
                class={group === activeGroup ? 'map-view-mark map-view-active' : 'map-view-mark'}
                id={`${id}-${key}`}
                data-mark={key}
                role="button"
                aria-label={labels.get(group)}
                transform={`translate(${round(x)} ${round(y)})`}
                key={key}
              >
                <circle class="map-view-focus" r={round(group.radius + 5)} />
                <GroupMark group={group} layers={layerOf} />
              </g>
            );
          })}
          {names.plate && (
            <g class="map-view-name-plate" aria-hidden="true">
              <rect
                x={round(names.plate.x)}
                y={round(names.plate.y)}
                width={round(names.plate.width)}
                height={round(names.plate.height)}
              />
              {names.plate.lines.map((line, index) => (
                <text
                  x={round((names.plate?.x ?? 0) + (names.plate?.width ?? 0) / 2)}
                  y={round((names.plate?.y ?? 0) + 4 + (12.5 + index * 17) * text)}
                  key={line}
                >
                  {line}
                </text>
              ))}
            </g>
          )}
        </g>
        <g aria-hidden="true" class="map-view-over">
          <path
            class="map-view-edge"
            fill-rule="evenodd"
            d={`M0 0H${width}V${height}H0zM${edgeWidth} ${edgeWidth}V${height - edgeWidth}H${width - edgeWidth}V${edgeWidth}z`}
          />
          <path class="map-view-block" ref={blocks} />
          <rect class="map-view-line" width={width} height={height} />
          {names.degrees.map(({ side, x, y, text: words }) => (
            <text
              class={side === 'top' ? 'map-view-degree' : 'map-view-degree map-view-from'}
              x={round(x)}
              y={round(y)}
              key={words}
            >
              {words}
            </text>
          ))}
          <g transform={`translate(${edgeWidth + 12} ${barBottom})`}>
            <rect
              class="map-view-plate"
              x="-6"
              y={round(-6 - 14 * text)}
              width={round(Math.max(bar.length, 40 * text) + 12)}
              height={round(17 + 14 * text)}
            />
            <text class="map-view-from" y="-5">
              {bar.km} km
            </text>
            <rect class="map-view-block" width={round(bar.length / 2)} height="5" />
            <rect class="map-view-bar" width={round(bar.length)} height="5" />
          </g>
        </g>
      </svg>
      <Tools isFlat={height < 250 * text} homeLabel={homeLabel} onZoom={zoomBy} onHome={goHome} />
      {stack ? (
        <MapStack
          members={stack}
          layers={layers}
          onChoose={(record) => {
            setStack(undefined);
            setActive(record);
            // The page may take the focus further, to what it shows about the record.
            svg.current?.focus();
            choose(record);
          }}
          onClose={() => {
            setStack(undefined);
            svg.current?.focus();
          }}
        />
      ) : isHidden ? (
        <HiddenChoice name={choice.record.name} onClear={props.onClear} />
      ) : (
        !shown.length && <NothingShown onClear={props.onClear} />
      )}
      <p class="sr" role="status">
        {said}
      </p>
    </>
  );
}

const directions: Record<string, Point | undefined> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const movedTo: Record<string, string | undefined> = {
  ArrowLeft: 'Moved to the west',
  ArrowRight: 'Moved to the east',
  ArrowUp: 'Moved to the north',
  ArrowDown: 'Moved to the south',
};

/** True when the address would be the same for both. */
const isSame = (a: View, b: View): boolean => writePlace(a) === writePlace(b);

/** A record is in one group only, so its first member names it. */
const keyOf = ({ members }: Group): string => members[0]?.record.id ?? '';

/** Where the three buttons stand. */
const toolsBox = ({ width, height }: Size, text: number): Box =>
  height < 250 * text
    ? [width - 132 * text - 18, height - 44 * text - 18, width, height]
    : [width - 44 * text - 18, height - 132 * text - 18, width, height];

/** The filled blocks on all four sides. */
function edgePath(view: View, size: Size): string {
  const { across, down } = drawEdge(view, size);
  const { width, height } = size;
  return [
    ...across.flatMap(([start, end]) =>
      [0, height - edgeWidth].map((y) => `M${start} ${y}H${end}v${edgeWidth}H${start}z`),
    ),
    ...down.flatMap(([start, end]) =>
      [0, width - edgeWidth].map((x) => `M${x} ${start}V${end}h${edgeWidth}V${start}z`),
    ),
  ].join('');
}

/** Drawn once. Everything that moves is an attribute of the element round it. */
const GroundLayer = ({ ground, canPress }: { ground: Ground; canPress: boolean }) => (
  <>
    {ground.sea.map(({ km, path }) => (
      <path class={`map-view-sea-${km}`} d={path} key={km} />
    ))}
    <path class="map-view-beyond" d={ground.beyond} />
    <path class="map-view-border" d={ground.borders} />
    {ground.states.map(({ id, path }) => (
      <path
        class={canPress ? 'map-view-state map-view-press' : 'map-view-state'}
        d={path}
        data-state={id}
        key={id}
      />
    ))}
  </>
);

function GroupMark({
  group,
  layers,
}: {
  group: Group;
  layers: ReadonlyMap<string, MapContent['layers'][number]>;
}) {
  const [first] = group.members;
  if (group.members.length > 1 || !first)
    return <Ring radius={group.radius} parts={ringParts(group.members, layers)} />;
  const { record } = first;
  const layer = layers.get(record.layer);
  if (!layer) return null;
  return (
    <>
      {group.isChosen && <circle class="map-view-chosen" r="13" />}
      <Mark
        shape={layer.shape}
        group={layer.group}
        state={shapeState(record.status)}
        approximate={isApproximate(record.precision)}
      />
    </>
  );
}

interface ToolsProps {
  /** Side by side on a low map. */
  isFlat: boolean;
  homeLabel: string;
  onZoom: (factor: number) => void;
  onHome: () => void;
}

const Tools = ({ isFlat, homeLabel, onZoom, onHome }: ToolsProps) => (
  <div class={isFlat ? 'map-view-tools map-view-tools-flat' : 'map-view-tools'}>
    <Tool label="Zoom in" icon="M9 3v12M3 9h12" onClick={() => onZoom(1.6)} />
    <Tool label="Zoom out" icon="M3 9h12" onClick={() => onZoom(1 / 1.6)} />
    <Tool label={homeLabel} icon="M2 6V2h4M12 2h4v4M16 12v4h-4M6 16H2v-4" onClick={onHome} />
  </div>
);

const Tool = ({ label, icon, onClick }: { label: string; icon: string; onClick: () => void }) => (
  <button type="button" aria-label={label} title={label} onClick={onClick}>
    <svg viewBox="0 0 18 18" aria-hidden="true">
      <path d={icon} />
    </svg>
  </button>
);
