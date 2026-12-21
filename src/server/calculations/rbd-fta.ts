import { analyzeRbd, kOutOfNEquivalentMetrics, type RbdComponent, type RbdLink } from "@/lib/rbd-core";
import { basicEventProbability, evaluateGate, gateFormula, type FtaGateType } from "@/engine/fta";
import { componentAvailability } from "@/engine/reliability";

export const CALCULATION_BODY_LIMIT = 1_000_000;

type FtaNode = { id: number; type: string; title: string; failureRate?: number; mttr?: number; mission?: number; assetId?: number | string };
type FtaEdge = { from: number; to: number };
type FtaAsset = { id: number | string; lambda?: number; mttr?: number; mission?: number };

function finite(value: unknown): value is number { return typeof value === "number" && Number.isFinite(value); }
function finiteOptional(value: unknown, label: string) {
  if (value !== undefined && !finite(value)) throw new Error(`${label} must be a finite number.`);
}
function boundedArray(value: unknown, label: string, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw new Error(`${label} is invalid or too large.`);
  return value;
}

export function validateRbdPayload(payload: unknown): { components: RbdComponent[]; links: RbdLink[] } {
  if (!payload || typeof payload !== "object") throw new Error("A JSON object is required.");
  const body = payload as Record<string, unknown>;
  const components = boundedArray(body.components, "components", 500).map((item, index) => {
    if (!item || typeof item !== "object") throw new Error(`Component ${index + 1} is invalid.`);
    const value = item as Record<string, unknown>;
    if (!Number.isInteger(value.id) || !finite(value.x) || !finite(value.availability)) throw new Error(`Component ${index + 1} contains invalid numeric values.`);
    if (value.availability < 0 || value.availability > 1) throw new Error(`Component ${index + 1} availability must be between 0 and 1.`);
    finiteOptional(value.failureRate, `Component ${index + 1} failureRate`);
    finiteOptional(value.mttr, `Component ${index + 1} mttr`);
    if (value.failureRate !== undefined && (value.failureRate as number) < 0) throw new Error(`Component ${index + 1} failureRate cannot be negative.`);
    if (value.mttr !== undefined && (value.mttr as number) < 0) throw new Error(`Component ${index + 1} mttr cannot be negative.`);
    const base: RbdComponent = { id: value.id as number, x: value.x as number, availability: value.availability as number, failureRate: value.failureRate as number | undefined, mttr: value.mttr as number | undefined };
    // Redundant blocks carry their installed/required channel counts and the
    // K-out-of-N reduction is applied here so the formula never ships to clients.
    if (value.n !== undefined || value.r !== undefined) {
      const n = value.n;
      const r = value.r;
      if (!Number.isInteger(n) || !Number.isInteger(r) || (n as number) < 1 || (n as number) > 100 || (r as number) < 1 || (r as number) > (n as number)) {
        throw new Error(`Component ${index + 1} redundancy configuration is invalid.`);
      }
      if ((n as number) > 1) {
        const channels: RbdComponent[] = Array.from({ length: n as number }, (_, channel) => ({
          id: channel,
          x: channel,
          availability: base.availability,
          failureRate: base.failureRate,
          mttr: base.mttr,
        }));
        const equivalent = kOutOfNEquivalentMetrics(channels, r as number);
        return { ...base, availability: equivalent.availability, failureRate: equivalent.failureRate, mttr: equivalent.mttr };
      }
    }
    return base;
  });
  const ids = new Set(components.map(item => item.id));
  if (ids.size !== components.length) throw new Error("Component ids must be unique.");
  const links = boundedArray(body.links, "links", 1_000).map((item, index) => {
    if (!item || typeof item !== "object") throw new Error(`Link ${index + 1} is invalid.`);
    const value = item as Record<string, unknown>;
    if (!Number.isInteger(value.from) || !Number.isInteger(value.to) || !ids.has(value.from as number) || !ids.has(value.to as number) || value.from === value.to) throw new Error(`Link ${index + 1} references an invalid component.`);
    return { from: value.from as number, to: value.to as number };
  });
  const linkKeys = new Set(links.map(link => `${link.from}:${link.to}`));
  if (linkKeys.size !== links.length) throw new Error("Links must be unique.");
  return { components, links };
}

export function calculateRbd(payload: unknown) {
  const validated = validateRbdPayload(payload);
  return analyzeRbd(validated.components, validated.links);
}

export function validateFtaPayload(payload: unknown): { nodes: FtaNode[]; edges: FtaEdge[]; assets: FtaAsset[] } {
  if (!payload || typeof payload !== "object") throw new Error("A JSON object is required.");
  const body = payload as Record<string, unknown>;
  const nodes = boundedArray(body.nodes, "nodes", 500).map((item, index) => {
    if (!item || typeof item !== "object") throw new Error(`Node ${index + 1} is invalid.`);
    const value = item as Record<string, unknown>;
    if (!Number.isInteger(value.id) || typeof value.type !== "string" || typeof value.title !== "string") throw new Error(`Node ${index + 1} is invalid.`);
    const allowedTypes = new Set(["event top", "event intermediate", "event basic", "gate and", "gate or", "gate xor", "gate not"]);
    if (!allowedTypes.has(value.type)) throw new Error(`Node ${index + 1} has an invalid type.`);
    for (const key of ["failureRate", "mttr", "mission"]) {
      finiteOptional(value[key], `Node ${index + 1} ${key}`);
      if (value[key] !== undefined && (value[key] as number) < 0) throw new Error(`Node ${index + 1} ${key} cannot be negative.`);
    }
    return value as unknown as FtaNode;
  });
  const ids = new Set(nodes.map(node => node.id));
  if (ids.size !== nodes.length) throw new Error("Node ids must be unique.");
  const edges = boundedArray(body.edges, "edges", 1_000).map((item, index) => {
    if (!item || typeof item !== "object") throw new Error(`Edge ${index + 1} is invalid.`);
    const value = item as Record<string, unknown>;
    if (!Number.isInteger(value.from) || !Number.isInteger(value.to) || !ids.has(value.from as number) || !ids.has(value.to as number) || value.from === value.to) throw new Error(`Edge ${index + 1} references an invalid node.`);
    return { from: value.from as number, to: value.to as number };
  });
  const edgeKeys = new Set(edges.map(edge => `${edge.from}:${edge.to}`));
  if (edgeKeys.size !== edges.length) throw new Error("Edges must be unique.");
  const assets = boundedArray(body.assets ?? [], "assets", 500).map((item, index) => {
    if (!item || typeof item !== "object") throw new Error(`Asset ${index + 1} is invalid.`);
    const value = item as Record<string, unknown>;
    for (const key of ["lambda", "mttr", "mission"]) {
      finiteOptional(value[key], `Asset ${index + 1} ${key}`);
      if (value[key] !== undefined && (value[key] as number) < 0) throw new Error(`Asset ${index + 1} ${key} cannot be negative.`);
    }
    return value as unknown as FtaAsset;
  });
  const assetKeys = new Set(assets.map(asset => String(asset.id)));
  if (assetKeys.size !== assets.length) throw new Error("Asset ids must be unique.");
  return { nodes, edges, assets };
}

export function calculateFta(payload: unknown) {
  const { nodes, edges, assets } = validateFtaPayload(payload);
  const byId = new Map(nodes.map(node => [node.id, node]));
  const assetById = new Map(assets.map(asset => [String(asset.id), asset]));
  const isGate = (node?: FtaNode) => Boolean(node?.type.startsWith("gate "));
  const evaluate = (id: number, visiting = new Set<number>()): number => {
    if (visiting.has(id)) return 0;
    const node = byId.get(id); if (!node) return 0;
    const inputs = edges.filter(edge => edge.to === id).map(edge => evaluate(edge.from, new Set(visiting).add(id)));
    if (isGate(node)) return evaluateGate(node.type as FtaGateType, inputs);
    if (inputs.length) return inputs.length === 1 ? inputs[0] : evaluateGate("gate or", inputs);
    const asset = node.assetId === undefined ? undefined : assetById.get(String(node.assetId));
    return basicEventProbability(asset?.lambda ?? node.failureRate ?? 0, asset?.mission ?? node.mission ?? 1);
  };
  const minimalCutSets = (id: number, visiting = new Set<number>()): string[][] => {
    if (visiting.has(id)) return [];
    const node = byId.get(id); if (!node) return [];
    const inputIds = edges.filter(edge => edge.to === id).map(edge => edge.from);
    if (!inputIds.length) return isGate(node) ? [] : [[node.title]];
    const inputs = inputIds.map(input => minimalCutSets(input, new Set(visiting).add(id))).filter(sets => sets.length);
    if (!inputs.length) return isGate(node) ? [] : [[node.title]];
    const combined = isGate(node) && node.type === "gate and" ? inputs.reduce<string[][]>((products, sets) => products.flatMap(product => sets.map(set => [...new Set([...product, ...set])])), [[]]) : inputs.flat();
    const unique = [...new Map(combined.map(set => [set.slice().sort().join("|"), set.slice().sort()])).values()];
    return unique.filter(set => !unique.some(other => other.length < set.length && other.every(event => set.includes(event))));
  };
  const roots = nodes.filter(node => !edges.some(edge => edge.from === node.id));
  const top = roots.length === 1 ? roots[0] : undefined;
  if (!top || isGate(top)) throw new Error("The fault tree must have exactly one event top node.");
  const eventNodes = nodes.filter(node => !isGate(node));
  const quantified = eventNodes.map(node => { const asset = node.assetId === undefined ? undefined : assetById.get(String(node.assetId)); return { lambda: asset?.lambda ?? node.failureRate ?? 0, mttr: asset?.mttr ?? node.mttr ?? 0, mission: asset?.mission ?? node.mission ?? 1 }; });
  const probability = evaluate(top.id);
  const mission = Math.max(1, ...quantified.map(item => item.mission));
  const failureRate = probability >= 1 ? Number.POSITIVE_INFINITY : -Math.log(Math.max(1 - probability, Number.EPSILON)) / mission;
  const lambdaTotal = quantified.reduce((sum, item) => sum + item.lambda, 0);
  const mttr = lambdaTotal ? quantified.reduce((sum, item) => sum + item.lambda * item.mttr, 0) / lambdaTotal : 0;
  const availability = Number.isFinite(failureRate) ? componentAvailability({ lambda: failureRate, mttr }) : 0;
  const topLogic = edges.map(edge => byId.get(edge.from)).find(node => node && isGate(node));
  const cutSetsSupported = nodes.filter(isGate).every(node => node.type === "gate and" || node.type === "gate or");
  return { probability, formula: gateFormula(topLogic?.type), topEvent: top.title, failureRate, mtbf: failureRate ? 1 / failureRate : Number.POSITIVE_INFINITY, mttr, availability, cutSets: cutSetsSupported ? minimalCutSets(top.id) : [], cutSetsSupported };
}
