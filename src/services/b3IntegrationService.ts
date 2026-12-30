import { buildGatewayUrl } from './gatewayClient';
// Same-origin capability negotiation. UI feature flags are not authorization.
export type B3Capabilities = Readonly<{
  contractVersion: 1;
  publish: boolean;
  speech: boolean;
  voiceover: boolean;
  render: boolean;
  commercialText: boolean;
}>;
export const B3_DISABLED: B3Capabilities = Object.freeze({
  contractVersion: 1, publish: false, speech: false, voiceover: false, render: false, commercialText: false,
});
export type B3Language = 'es' | 'en';
export type B3Variant = {
  language: B3Language; subtitles: boolean; voiceover: boolean; burnIn: boolean;
  logo: boolean; cover: boolean; endScreen: boolean; audioMode: 'original' | 'replace' | 'duck';
};
// Proposed write DTO only. Do not create a browser route until the private worker is ready.
export type B3PublishIntent = {
  organizationId: string; contentId: string; originalAssetId: string; requestId: string;
  variants: B3Variant[]; voiceSource: 'transcript' | 'speech' | 'custom' | null;
  narration?: { id: string; version: number };
  commercial: { description: boolean; hashtags: boolean; cta: boolean };
};
export type B3Stage = Readonly<{
  stage: 'stt' | 'translation' | 'speech' | 'voice' | 'alignment' | 'render';
  state: 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled' | 'blocked' | 'review_required';
  language?: B3Language; reason?: string;
}>;
export type B3JobStatus = Readonly<{
  jobId: string;
  state: 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled';
  stages: readonly B3Stage[];
  artifacts: readonly { id: string; kind: 'video' | 'thumbnail' | 'captions' | 'audio'; language: B3Language }[];
}>;
export async function getB3Capabilities(signal?: AbortSignal): Promise<B3Capabilities> {
  try {
    const response = await fetch(buildGatewayUrl('/api/publish/capabilities'), { signal, cache: 'no-store', redirect: 'error' });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('application/json')) return B3_DISABLED;
    const result = await response.json();
    const v = result?.data;
    if (result?.ok !== true || v?.contractVersion !== 1) return B3_DISABLED;
    const publish = v.publish === true;
    return { contractVersion: 1, publish, speech: v.speech === true,
      voiceover: publish && v.voiceover === true, render: publish && v.render === true,
      commercialText: publish && v.commercialText === true };
  } catch { return B3_DISABLED; }
}
