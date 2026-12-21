export type MappingStrength = 'FULL' | 'PARTIAL' | 'RELATED';
export type MappingLifecycle = 'DRAFT' | 'APPROVED' | 'RETIRED';
export type ApplicabilityDecision = 'APPLICABLE' | 'NOT_APPLICABLE' | 'PARTIAL';

export type CoverageMapping = {
  id: string;
  targetControlId: string;
  strength: MappingStrength;
  status: MappingLifecycle;
  applicability: ApplicabilityDecision;
  inferredFromMappingId?: string | null;
};

export function mappingClosesGap(mapping: CoverageMapping, now = new Date(), validUntil?: Date | null, validFrom?: Date | null) {
  if (mapping.status !== 'APPROVED') return false;
  if (mapping.strength !== 'FULL') return false;
  if (mapping.applicability !== 'APPLICABLE') return false;
  if (validFrom && validFrom > now) return false;
  if (validUntil && validUntil < now) return false;
  return true;
}

export function inheritedControlIds(mappings: CoverageMapping[], now = new Date()) {
  const ids = new Set<string>();
  for (const mapping of mappings) {
    if (mappingClosesGap(mapping, now)) ids.add(mapping.targetControlId);
  }
  return ids;
}

export function detectCycle(edges: Array<{ from: string; to: string }>, start: string, next: string) {
  const graph = new Map<string, string[]>();
  for (const edge of edges) {
    const list = graph.get(edge.from) ?? [];
    list.push(edge.to);
    graph.set(edge.from, list);
  }
  const pending = [next];
  const seen = new Set<string>();
  while (pending.length) {
    const current = pending.pop()!;
    if (current === start) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    pending.push(...(graph.get(current) ?? []));
  }
  return false;
}

export function distinctCovered(nativeIds: Iterable<string>, inheritedIds: Iterable<string>) {
  return new Set([...nativeIds, ...inheritedIds]);
}

export function digestPayload(value: unknown) {
  const json = JSON.stringify(value);
  let hash = 0;
  for (let i = 0; i < json.length; i += 1) hash = (hash * 31 + json.charCodeAt(i)) >>> 0;
  return hash.toString(16).padStart(8, '0');
}
