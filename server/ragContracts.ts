// Diezd10 B2: server-side boundary. Not a route and never import into browser code.
// The caller must obtain these dependencies from the deployed server, not the request body.
export const RAG_MODEL = 'text-embedding-3-small' as const;
export const RAG_DIMENSIONS = 1536;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HASH = /^[0-9a-f]{64}$/;
export type Identity = Readonly<{ actorId: string; channel: 'web' | 'whatsapp' }>;
export type Requirement = { criterion_id:string; importance:'required'|'preferred'; comparison:'eq'|'gte'|'lte'; desired_value:string|number|boolean };
export type TrustedPreferences = Readonly<{
  placeId?: string; categoryId?: string; coordinates?: { lat: number; lon: number; radiusM?: number };
  requirements?: Requirement[]; strictAccessibility?: boolean; maxItemPriceMxn?: number;
}>;
export type HybridArgs = {
  p_query: string; p_limit: number; p_embedding?: string; p_model?: typeof RAG_MODEL;
  p_place?: string; p_category?: string; p_lat?: number; p_lon?: number; p_radius_m?: number;
  p_requirements?: Requirement[]; p_strict_accessibility?: boolean; p_max_item_price?: number;
};
export class RagBoundaryError extends Error {
  constructor(public readonly code: 'DENIED' | 'INVALID_INPUT' | 'UNAVAILABLE') { super(code); }
}
function invalid(): never { throw new RagBoundaryError('INVALID_INPUT'); }
function plainRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) invalid();
  return value as Record<string, unknown>;
}
function uuid(value: unknown): string {
  if (typeof value !== 'string' || !UUID.test(value)) invalid();
  return value.toLowerCase();
}
function bounded(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) invalid();
  return value;
}
export function parseSearchBody(body: unknown): { query: string } {
  const input = plainRecord(body);
  if (Object.keys(input).some(k => k !== 'query') || typeof input.query !== 'string') invalid();
  const query = input.query.trim();
  if (!query || Array.from(query).length > 500 || /\p{Cc}/u.test(query)) invalid();
  return { query };
}
export function parseEditorialActivation(body: unknown): { sourceId: string; documentId: string; contentHash: string } {
  const input = plainRecord(body);
  if (Object.keys(input).length !== 3 || Object.keys(input).some(k => !['sourceId','documentId','contentHash'].includes(k))) invalid();
  if (typeof input.contentHash !== 'string' || !HASH.test(input.contentHash)) invalid();
  return { sourceId: uuid(input.sourceId), documentId: uuid(input.documentId), contentHash: input.contentHash };
}
function vectorLiteral(value: unknown): string {
  if (!Array.isArray(value) || value.length !== RAG_DIMENSIONS) throw new RagBoundaryError('UNAVAILABLE');
  let nonzero = false;
  const vector = Array.from(value, component => {
    if (typeof component !== 'number' || !Number.isFinite(component) || !Number.isFinite(Math.fround(component))) throw new RagBoundaryError('UNAVAILABLE');
    const f32 = Math.fround(component); nonzero ||= f32 !== 0; return f32;
  });
  if (!nonzero) throw new RagBoundaryError('UNAVAILABLE');
  return JSON.stringify(vector);
}
function hybridArgs(query: string, filters: TrustedPreferences, limit: number): HybridArgs {
  const allowed = ['placeId','categoryId','coordinates','requirements','strictAccessibility','maxItemPriceMxn'];
  if (Object.keys(plainRecord(filters)).some(k => !allowed.includes(k))) invalid();
  const p_limit = bounded(limit, 1, 10);
  if (!Number.isInteger(p_limit)) invalid();
  const args: HybridArgs = { p_query: query, p_limit };
  if (filters.placeId !== undefined) args.p_place = uuid(filters.placeId);
  if (filters.categoryId !== undefined) args.p_category = uuid(filters.categoryId);
  if (filters.coordinates !== undefined) {
    args.p_lat = bounded(filters.coordinates.lat, -90, 90);
    args.p_lon = bounded(filters.coordinates.lon, -180, 180);
    if (filters.coordinates.radiusM !== undefined) {
      if (!Number.isInteger(filters.coordinates.radiusM)) invalid();
      args.p_radius_m = bounded(filters.coordinates.radiusM, 1, 20000);
    }
  }
  if (filters.requirements !== undefined) {
    const list=filters.requirements;
    if(!Array.isArray(list)||list.length>50) invalid();
    const seen=new Set<string>();
    args.p_requirements=list.map(item=>{
      const r=plainRecord(item);
      const criterion_id=uuid(r.criterion_id);
      const {importance,comparison,desired_value}=r;
      if(seen.has(criterion_id)||Object.keys(r).length!==4) invalid();
      seen.add(criterion_id);
      if(importance!=='required'&&importance!=='preferred') invalid();
      if(comparison!=='eq'&&comparison!=='gte'&&comparison!=='lte') invalid();
      if(typeof desired_value==='number') { if(!Number.isFinite(desired_value)) invalid(); }
      else if(comparison!=='eq'||(typeof desired_value!=='boolean'&&typeof desired_value!=='string')) invalid();
      return {criterion_id,importance,comparison,desired_value};
    });
    args.p_strict_accessibility=true;
  }
  if (filters.strictAccessibility !== undefined) {
    if (typeof filters.strictAccessibility !== 'boolean') invalid();
    args.p_strict_accessibility = filters.strictAccessibility;
  }
  if (filters.maxItemPriceMxn !== undefined) args.p_max_item_price = bounded(filters.maxItemPriceMxn, 0, 1000000);
  return args;
}
export type RetrievalPort<AuthorizedAnswer, RequestContext> = {
  resolveIdentity(request: RequestContext): Promise<Identity | null>;
  // Atomically checks eligibility/usage and returns server-resolved filters only.
  authorizeQuery(identity: Identity): Promise<{ filters: TrustedPreferences; limit: number; allowSemantic: boolean } | null>;
  embedQuery?: (query: string, model: typeof RAG_MODEL, dimensions: typeof RAG_DIMENSIONS) => Promise<unknown>;
  // The only retrieval call. Provide a private invoker, not a public webhook or a second RAG.
  invokeKnow04: (args: HybridArgs) => Promise<unknown>;
  // Must use the verified RPC output schema and allowlist safe fields. No raw result goes to a client.
  mapAuthorizedResults: (result: unknown) => AuthorizedAnswer;
};
export async function retrieveD10<Answer, Context>(port: RetrievalPort<Answer, Context>, context: Context, body: unknown): Promise<Answer> {
  const { query } = parseSearchBody(body);
  const actor = await port.resolveIdentity(context);
  if (!actor || !UUID.test(actor.actorId) || (actor.channel !== 'web' && actor.channel !== 'whatsapp')) throw new RagBoundaryError('DENIED');
  const grant = await port.authorizeQuery(actor);
  if (!grant) throw new RagBoundaryError('DENIED');
  const args = hybridArgs(query, grant.filters, grant.limit);
  if (grant.allowSemantic && port.embedQuery) {
    // Fallback is for a failed optional embedding only. Never retry the retrieval with broader filters.
    try {
      args.p_embedding = vectorLiteral(await port.embedQuery(query, RAG_MODEL, RAG_DIMENSIONS));
      args.p_model = RAG_MODEL;
    } catch { /* preserve an identical, bounded lexical query */ }
  }
  try { return port.mapAuthorizedResults(await port.invokeKnow04(args)); }
  catch { throw new RagBoundaryError('UNAVAILABLE'); }
}
