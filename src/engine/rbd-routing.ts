import type { DiagramEdge, DiagramNode } from "@/data/workspace";

export type PortSide = "left" | "right" | "top" | "bottom";

const BLOCK_WIDTH = 196;
const BLOCK_HEIGHT = 108;
const GATE_WIDTH = 54;
const GATE_HEIGHT = 48;

function nodeSize(node: DiagramNode) {
  return node.type.startsWith("gate ") ? { width: GATE_WIDTH, height: GATE_HEIGHT } : { width: BLOCK_WIDTH, height: BLOCK_HEIGHT };
}

export function lockedPortPoint(node: DiagramNode, side: PortSide) {
  const size = nodeSize(node);
  // The rendered RBD/FTA block has a 1px border and ports are offset -7px
  // outside its padding box (10px dot), so each dot centre sits 1px outside
  // the block's border box. Walls, routing and drag previews all share this
  // helper so a connector always ends exactly at the middle of its dot.
  if (side === "left") return { x: node.x - 1, y: node.y + size.height / 2 };
  if (side === "right") return { x: node.x + size.width + 1, y: node.y + size.height / 2 };
  if (side === "top") return { x: node.x + size.width / 2, y: node.y - 1 };
  return { x: node.x + size.width / 2, y: node.y + size.height + 1 };
}

export function resolveRbdConnectionSides(from: DiagramNode, to: DiagramNode): { fromSide: PortSide; toSide: PortSide } {
  const fromSize = nodeSize(from), toSize = nodeSize(to);
  const dx = (to.x + toSize.width / 2) - (from.x + fromSize.width / 2);
  // RBD success paths attach to the horizontal centreline, including parallel
  // branches that happen to be placed above or below one another.
  return dx >= 0 ? { fromSide: "right", toSide: "left" } : { fromSide: "left", toSide: "right" };
}

/** Normalise saved RBD edges too, so older top/bottom connectors are repaired. */
export function lockRbdConnectionPorts(nodes: DiagramNode[], edges: DiagramEdge[]): DiagramEdge[] {
  return edges.map(edge => {
    const from = nodes.find(node => node.id === edge.from), to = nodes.find(node => node.id === edge.to);
    if (!from || !to) return edge;
    const automatic = resolveRbdConnectionSides(from, to);
    // Preserve explicitly selected ports. Rewriting them to the automatic
    // left/right ports made a B→D connection render as B→C after reload.
    return {
      ...edge,
      fromSide: edge.fromSide ?? automatic.fromSide,
      toSide: edge.toSide ?? automatic.toSide,
    };
  });
}

type Point = { x: number; y: number };
type Rectangle = { left: number; right: number; top: number; bottom: number };
type Direction = "h" | "v" | "start";
const ROUTE_CLEARANCE = 12;
const ROUTE_PADDING = 20;
const LABEL_HEIGHT = 28;
/** Connectors stay orthogonal beyond this drafting cone; inside it a direct
 *  line reads more clearly than two L-shaped jogs. */
const STRAIGHT_RBD_OFFSET = 18;
const STRAIGHT_FTA_OFFSET = 12;
/** Distance from the destination port to the shared vertical trunk of an RBD
 *  elbow. Measuring from the target keeps every connector entering the same
 *  port on one neatly aligned trunk, like a presentation connector. */
const RBD_TRUNK_OFFSET = 48;

function pathFor(points: Point[]) {
  return points.map((point, index) => `${index ? "L" : "M"}${point.x} ${point.y}`).join(" ");
}

function outsidePort(point: Point, side: PortSide): Point {
  if (side === "left") return { x: point.x - ROUTE_CLEARANCE, y: point.y };
  if (side === "right") return { x: point.x + ROUTE_CLEARANCE, y: point.y };
  if (side === "top") return { x: point.x, y: point.y - ROUTE_CLEARANCE };
  return { x: point.x, y: point.y + ROUTE_CLEARANCE };
}

function blockBoundsForNode(node: DiagramNode): Rectangle {
  const size = nodeSize(node);
  const margin = 10;
  return {
    left: node.x - margin,
    right: node.x + size.width + margin,
    top: node.y - margin,
    bottom: node.y + size.height + margin,
  };
}

/**
 * Bounds for the two blocks an FTA connector starts and ends on. The routing
 * stubs sit farther out than this margin, so the stubs and the whole orthogonal
 * route stay outside the endpoint glyphs instead of collapsing the grid search
 * into the perimeter fallback. The margin also equals the visual gate-glyph
 * overhang plus the connector stroke, so a route beside a gate never grazes it.
 */
function endpointBoundsForNode(node: DiagramNode): Rectangle {
  const size = nodeSize(node);
  const margin = 10;
  return {
    left: node.x - margin,
    right: node.x + size.width + margin,
    top: node.y - margin,
    bottom: node.y + size.height + margin,
  };
}

function obstaclesForNode(node: DiagramNode): Rectangle[] {
  const size = nodeSize(node);
  const hasLabel = !node.type.startsWith("gate ");
  const obstacles: Rectangle[] = [blockBoundsForNode(node)];
  // Keep the label as a separate obstacle. If it is merged with the block
  // rectangle, the horizontal label overhang can swallow a valid side port
  // and make the router return no path at all.
  if (hasLabel) {
    obstacles.push({
      left: node.x - 18,
      right: node.x + size.width + 18,
      top: node.y + size.height + 4,
      bottom: node.y + size.height + 6 + LABEL_HEIGHT,
    });
  }
  return obstacles;
}

function visibleBoundsForNode(node: DiagramNode): Rectangle[] {
  const size = nodeSize(node);
  const bounds: Rectangle[] = [{
    left: node.x,
    right: node.x + size.width,
    top: node.y,
    bottom: node.y + size.height,
  }];
  if (!node.type.startsWith("gate ")) {
    bounds.push({
      left: node.x - 18,
      right: node.x + size.width + 18,
      top: node.y + size.height + 4,
      bottom: node.y + size.height + 6 + LABEL_HEIGHT,
    });
  }
  return bounds;
}

function inside(point: Point, rectangle: Rectangle) {
  return point.x > rectangle.left && point.x < rectangle.right && point.y > rectangle.top && point.y < rectangle.bottom;
}

function segmentClear(first: Point, second: Point, obstacles: Rectangle[]) {
  if (first.x !== second.x && first.y !== second.y) return false;
  return obstacles.every(rectangle => {
    if (first.y === second.y) {
      if (first.y <= rectangle.top || first.y >= rectangle.bottom) return true;
      return Math.max(Math.min(first.x, second.x), rectangle.left) >= Math.min(Math.max(first.x, second.x), rectangle.right);
    }
    if (first.x <= rectangle.left || first.x >= rectangle.right) return true;
    return Math.max(Math.min(first.y, second.y), rectangle.top) >= Math.min(Math.max(first.y, second.y), rectangle.bottom);
  });
}

/**
 * True when a (possibly diagonal) segment crosses a block's interior.
 * Liang–Barsky clipping keeps the direct-line test exact, so a straight
 * connector is only chosen when it genuinely clears every other block.
 */
function segmentCrossesRectangle(first: Point, second: Point, rectangle: Rectangle) {
  if (Math.max(first.x, second.x) <= rectangle.left || Math.min(first.x, second.x) >= rectangle.right) return false;
  if (Math.max(first.y, second.y) <= rectangle.top || Math.min(first.y, second.y) >= rectangle.bottom) return false;
  const dx = second.x - first.x, dy = second.y - first.y;
  let enter = 0;
  let exit = 1;
  for (const [origin, delta, minimum, maximum] of [
    [first.x, dx, rectangle.left, rectangle.right],
    [first.y, dy, rectangle.top, rectangle.bottom],
  ] as const) {
    if (delta === 0) continue;
    const near = (minimum - origin) / delta;
    const far = (maximum - origin) / delta;
    enter = Math.max(enter, Math.min(near, far));
    exit = Math.min(exit, Math.max(near, far));
    if (enter >= exit) return false;
  }
  return true;
}

function pathClear(points: Point[], obstacles: Rectangle[]) {
  return points.slice(1).every((point, index) => obstacles.every(rectangle => !segmentCrossesRectangle(points[index], point, rectangle)));
}

function simplify(points: Point[]) {
  const unique = points.filter((point, index) => !index || point.x !== points[index - 1].x || point.y !== points[index - 1].y);
  return unique.filter((point, index) => {
    if (!index || index === unique.length - 1) return true;
    const before = unique[index - 1], after = unique[index + 1];
    return !((before.x === point.x && point.x === after.x) || (before.y === point.y && point.y === after.y));
  });
}

function perimeterRoute(start: Point, end: Point, obstacles: Rectangle[], padding: number) {
  if (!obstacles.length) return simplify([start, { x: end.x, y: start.y }, end]);
  const left = Math.min(...obstacles.map(item => item.left)) - padding, right = Math.max(...obstacles.map(item => item.right)) + padding;
  const top = Math.min(...obstacles.map(item => item.top)) - padding, bottom = Math.max(...obstacles.map(item => item.bottom)) + padding;
  const candidates: Point[][] = [
    [start, { x: start.x, y: top }, { x: end.x, y: top }, end],
    [start, { x: start.x, y: bottom }, { x: end.x, y: bottom }, end],
    [start, { x: left, y: start.y }, { x: left, y: end.y }, end],
    [start, { x: right, y: start.y }, { x: right, y: end.y }, end],
    [start, { x: left, y: start.y }, { x: left, y: top }, { x: end.x, y: top }, end],
    [start, { x: right, y: start.y }, { x: right, y: bottom }, { x: end.x, y: bottom }, end],
  ];
  return candidates.map(simplify).find(candidate => candidate.slice(1).every((point, index) => segmentClear(candidate[index], point, obstacles))) ?? [];
}

function orthogonalRoute(start: Point, end: Point, obstacles: Rectangle[], waypoint?: Point): Point[] {
  if (waypoint && !obstacles.some(rectangle => inside(waypoint, rectangle))) {
    const first = orthogonalRoute(start, waypoint, obstacles);
    const second = orthogonalRoute(waypoint, end, obstacles);
    if (first.length && second.length) return simplify([...first, ...second.slice(1)]);
  }
  const padding = ROUTE_PADDING;
  const xs = new Set<number>([start.x, end.x, ...obstacles.flatMap(item => [item.left, item.right])]);
  const ys = new Set<number>([start.y, end.y, ...obstacles.flatMap(item => [item.top, item.bottom])]);
  if (obstacles.length) {
    xs.add(Math.min(...obstacles.map(item => item.left)) - padding); xs.add(Math.max(...obstacles.map(item => item.right)) + padding);
    ys.add(Math.min(...obstacles.map(item => item.top)) - padding); ys.add(Math.max(...obstacles.map(item => item.bottom)) + padding);
  }
  const points: Point[] = [];
  for (const x of xs) for (const y of ys) { const point = { x, y }; if (!obstacles.some(rectangle => inside(point, rectangle))) points.push(point); }
  const indexByPoint = new Map(points.map((point, index) => [`${point.x}:${point.y}`, index]));
  const startIndex = indexByPoint.get(`${start.x}:${start.y}`), endIndex = indexByPoint.get(`${end.x}:${end.y}`);
  if (startIndex === undefined || endIndex === undefined) return perimeterRoute(start, end, obstacles, padding);
  const neighbours = new Map<number, { index: number; direction: Exclude<Direction, "start">; distance: number }[]>();
  const addLink = (a: number, b: number, direction: Exclude<Direction, "start">) => {
    if (!segmentClear(points[a], points[b], obstacles)) return;
    const distance = Math.abs(points[a].x - points[b].x) + Math.abs(points[a].y - points[b].y);
    neighbours.set(a, [...(neighbours.get(a) ?? []), { index: b, direction, distance }]);
    neighbours.set(b, [...(neighbours.get(b) ?? []), { index: a, direction, distance }]);
  };
  for (const y of ys) {
    const row = points.map((point, index) => ({ point, index })).filter(item => item.point.y === y).sort((a, b) => a.point.x - b.point.x);
    for (let index = 1; index < row.length; index += 1) addLink(row[index - 1].index, row[index].index, "h");
  }
  for (const x of xs) {
    const column = points.map((point, index) => ({ point, index })).filter(item => item.point.x === x).sort((a, b) => a.point.y - b.point.y);
    for (let index = 1; index < column.length; index += 1) addLink(column[index - 1].index, column[index].index, "v");
  }
  type State = { point: number; direction: Direction; cost: number; previous?: string };
  const queue: State[] = [{ point: startIndex, direction: "start", cost: 0 }], best = new Map<string, State>();
  best.set(`${startIndex}:start`, queue[0]);
  let final: State | undefined;
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!, currentKey = `${current.point}:${current.direction}`;
    if (best.get(currentKey)?.cost !== current.cost) continue;
    if (current.point === endIndex) { final = current; break; }
    for (const next of neighbours.get(current.point) ?? []) {
      const cost = current.cost + next.distance + (current.direction !== "start" && current.direction !== next.direction ? 32 : 0);
      const key = `${next.index}:${next.direction}`;
      if (cost >= (best.get(key)?.cost ?? Infinity)) continue;
      const state = { point: next.index, direction: next.direction, cost, previous: currentKey };
      best.set(key, state); queue.push(state);
    }
  }
  if (!final) return perimeterRoute(start, end, obstacles, padding);
  const route: Point[] = [];
  let current: State | undefined = final;
  while (current) { route.push(points[current.point]); current = current.previous ? best.get(current.previous) : undefined; }
  return simplify(route.reverse());
}

export function routeRbdConnection(nodes: DiagramNode[], edge: DiagramEdge) {
  const from = nodes.find(node => node.id === edge.from), to = nodes.find(node => node.id === edge.to);
  if (!from || !to) return { path: "", points: [] as Point[] };
  const automatic = resolveRbdConnectionSides(from, to);
  const fromSide = edge.fromSide ?? automatic.fromSide;
  const toSide = edge.toSide ?? automatic.toSide;
  const start = lockedPortPoint(from, fromSide), end = lockedPortPoint(to, toSide);
  const startOutside = outsidePort(start, fromSide), endOutside = outsidePort(end, toSide);
  const others = nodes.filter(node => node.id !== from.id && node.id !== to.id).flatMap(obstaclesForNode);
  const allNodeBounds = nodes.flatMap(visibleBoundsForNode);
  // Keep straight RBD runs on the same horizontal centreline. Long diagonal
  // runs make the connector cross the visual block/label area and are harder
  // to read, so vertically separated blocks use an orthogonal elbow.
  const dx = end.x - start.x, dy = end.y - start.y;
  // Check the source and target rectangles too. This is important when a user
  // intentionally connects to the far-side port (for example B→D): a direct
  // line from the opposite side would otherwise pass through the target block.
  if (!edge.waypoint && Math.abs(dx) >= 48 && Math.abs(dy) <= STRAIGHT_RBD_OFFSET && pathClear([start, end], allNodeBounds)) {
    return { path: pathFor([start, end]), points: [start, end] };
  }
  // Facing side ports use a clean three-segment elbow. The vertical trunk is
  // measured from the destination port (or the dragged waypoint) so parallel
  // branches converge on the same vertical line instead of producing the
  // asymmetric zig-zags of a shortest-path grid search.
  const facingRight = fromSide === "right" && toSide === "left" && end.x > start.x;
  const facingLeft = fromSide === "left" && toSide === "right" && end.x < start.x;
  if (facingRight || facingLeft) {
    const direction = facingRight ? 1 : -1;
    const gap = Math.abs(end.x - start.x);
    const automaticTrunk = end.x - direction * Math.min(RBD_TRUNK_OFFSET, gap * 0.45);
    const midpoint = (start.x + end.x) / 2;
    const low = Math.min(start.x, end.x) + 1, high = Math.max(start.x, end.x) - 1;
    const trunkCandidates = edge.waypoint
      ? [Math.min(Math.max(edge.waypoint.x, low), high)]
      : [automaticTrunk, midpoint];
    for (const trunkX of trunkCandidates) {
      const candidate = simplify([start, { x: trunkX, y: start.y }, { x: trunkX, y: end.y }, end]);
      if (candidate.length >= 2 && pathClear(candidate, allNodeBounds)) {
        return { path: pathFor(candidate), points: candidate };
      }
    }
  }
  const obstacles = nodes.flatMap(obstaclesForNode);
  const middle = orthogonalRoute(startOutside, endOutside, obstacles, edge.waypoint);
  if (!middle.length) return { path: "", points: [] as Point[] };
  const points = simplify([start, startOutside, ...middle.slice(1, -1), endOutside, end]);
  return { path: pathFor(points), points };
}

/** Fault-tree gates are slightly taller than RBD gates; routing uses their real size. */
const FTA_GATE_HEIGHT = 60;

function ftaNodeSize(node: DiagramNode) {
  return node.type.startsWith("gate ") ? { width: GATE_WIDTH, height: FTA_GATE_HEIGHT } : { width: BLOCK_WIDTH, height: BLOCK_HEIGHT };
}

/**
 * Rendered centre of an FTA connection dot.
 *
 * The stylesheet places the 10px dots slightly outside the event border box
 * (top/bottom: -7px in a 1px-border box => centre 1px outside) and near the
 * visual top/bottom edges of the gate glyph (top: -7px / bottom: 5px in the
 * 54x60 borderless gate box => centre at y-2 and y+50).  Routing, drag previews
 * and bend handles all read these exact centres, so the path terminates under
 * the dot instead of stopping short of it.
 */
export function ftaPortPoint(node: DiagramNode, side: "top" | "bottom") {
  const gate = node.type.startsWith("gate ");
  const size = ftaNodeSize(node);
  const y = side === "top" ? node.y + (gate ? -2 : -1) : node.y + (gate ? 50 : size.height + 1);
  return { x: node.x + size.width / 2, y };
}

/**
 * FTA connectors leave a cause from its top dot and enter the parent's bottom
 * dot. When the two ports sit inside the drafting cone the connector is drawn
 * as a single straight line (as in the reference drawing); otherwise the
 * familiar two-corner elbow is used. Either way the path is tested against
 * every other block, and a collision falls back to obstacle-aware routing so
 * lines never cut through symbols.
 */
export function routeFtaConnection(nodes: DiagramNode[], edge: DiagramEdge) {
  const from = nodes.find(node => node.id === edge.from), to = nodes.find(node => node.id === edge.to);
  if (!from || !to) return { path: "", points: [] as Point[] };
  const start = ftaPortPoint(from, "top"), end = ftaPortPoint(to, "bottom");
  const dx = end.x - start.x;
  const others = nodes.filter(node => node.id !== from.id && node.id !== to.id).flatMap(obstaclesForNode);
  // A cause directly beneath its parent keeps one clean vertical connector.
  if (Math.abs(dx) < 1 && end.y < start.y && pathClear([start, end], others)) {
    return { path: pathFor([start, end]), points: [start, end] };
  }
  // Leave the cause from the top dot and approach the parent's bottom dot from
  // below its glyph. Both endpoint blocks join the obstacle set: the old elbow
  // was tested only against the *other* nodes, so a sideways parent made the
  // path drop through the cause block and run under/through the gate glyph to
  // reach the bottom dot from the side. The connector must stay outside both
  // symbols and enter the output/input dots along their own vertical axis.
  const FTA_STUB_CLEARANCE = 22;
  const startStub = { x: start.x, y: start.y - FTA_STUB_CLEARANCE };
  const endStub = { x: end.x, y: end.y + FTA_STUB_CLEARANCE };
  // Both endpoint glyphs join the obstacle set using tight bounds so the stubs
  // are strictly outside them. The description label under an event is not an
  // obstacle for an endpoint: it sits beside the bottom-port approach.
  const obstacles = [
    ...nodes.filter(node => node.id !== from.id && node.id !== to.id).flatMap(obstaclesForNode),
    endpointBoundsForNode(from),
    endpointBoundsForNode(to),
  ];
  const middle = orthogonalRoute(startStub, endStub, obstacles, edge.waypoint);
  if (middle.length) {
    const points = simplify([start, ...middle, end]);
    return { path: pathFor(points), points };
  }
  // Keep the connector attached even if no obstacle-free grid route exists.
  const middleY = (startStub.y + endStub.y) / 2;
  const fallback = simplify([start, startStub, { x: startStub.x, y: middleY }, { x: endStub.x, y: middleY }, endStub, end]);
  return { path: pathFor(fallback), points: fallback };
}
