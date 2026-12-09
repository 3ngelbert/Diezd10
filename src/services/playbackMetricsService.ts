export interface PlaybackTimingRecord {
  placeId: string;
  videoId?: string;
  loadStartAt: number;
  readyAt?: number;
  firstPlayAt?: number;
  loadStartToReadyMs?: number;
  readyToPlayMs?: number;
}

export interface PlaybackMetricsSnapshot {
  reusedInstanceTransitions: number;
  reinitCount: number;
  bufferCount: number;
  errorCount: number;
  duplicateTransitions: number;
  lastLoadStartToReadyMs: number | null;
  lastReadyToPlayMs: number | null;
  avgLoadStartToReadyMs: number | null;
  history: PlaybackTimingRecord[];
}

const MAX_HISTORY = 25;

class PlaybackMetricsTracker {
  private reusedInstanceTransitions = 0;
  private reinitCount = 0;
  private bufferCount = 0;
  private errorCount = 0;
  private duplicateTransitions = 0;
  private lastTransitionKey = '';
  private lastTransitionTime = 0;
  private currentRecord: PlaybackTimingRecord | null = null;
  private history: PlaybackTimingRecord[] = [];

  recordInit(): void {
    this.reinitCount += 1;
    this.exposeGlobal();
  }

  recordReuseTransition(placeId: string, videoId?: string): void {
    this.reusedInstanceTransitions += 1;
    this.recordLoadStart(placeId, videoId);
  }

  recordLoadStart(placeId: string, videoId?: string): void {
    const now = performance.now();
    const key = `${placeId}:${videoId || 'none'}`;
    if (key === this.lastTransitionKey && now - this.lastTransitionTime < 220) {
      this.duplicateTransitions += 1;
    }
    this.lastTransitionKey = key;
    this.lastTransitionTime = now;

    this.currentRecord = {
      placeId,
      videoId,
      loadStartAt: now,
    };
    this.exposeGlobal();
  }

  recordReady(videoId?: string): void {
    if (!this.currentRecord) return;
    if (videoId && this.currentRecord.videoId && this.currentRecord.videoId !== videoId) return;
    const now = performance.now();
    this.currentRecord.readyAt = now;
    this.currentRecord.loadStartToReadyMs = Math.round(now - this.currentRecord.loadStartAt);
    this.exposeGlobal();
  }

  recordFirstPlay(videoId?: string): void {
    if (!this.currentRecord) return;
    if (videoId && this.currentRecord.videoId && this.currentRecord.videoId !== videoId) return;
    if (this.currentRecord.firstPlayAt) return;
    const now = performance.now();
    this.currentRecord.firstPlayAt = now;
    const readyAt = this.currentRecord.readyAt ?? this.currentRecord.loadStartAt;
    this.currentRecord.readyToPlayMs = Math.round(now - readyAt);
    this.history = [this.currentRecord, ...this.history].slice(0, MAX_HISTORY);
    this.exposeGlobal();
  }

  recordBuffering(): void {
    this.bufferCount += 1;
    this.exposeGlobal();
  }

  recordError(): void {
    this.errorCount += 1;
    this.exposeGlobal();
  }

  getSnapshot(): PlaybackMetricsSnapshot {
    const readyDurations = this.history
      .map((item) => item.loadStartToReadyMs)
      .filter((v): v is number => typeof v === 'number');
    const avgReady =
      readyDurations.length > 0
        ? Math.round(readyDurations.reduce((a, b) => a + b, 0) / readyDurations.length)
        : null;

    return {
      reusedInstanceTransitions: this.reusedInstanceTransitions,
      reinitCount: this.reinitCount,
      bufferCount: this.bufferCount,
      errorCount: this.errorCount,
      duplicateTransitions: this.duplicateTransitions,
      lastLoadStartToReadyMs: this.history[0]?.loadStartToReadyMs ?? null,
      lastReadyToPlayMs: this.history[0]?.readyToPlayMs ?? null,
      avgLoadStartToReadyMs: avgReady,
      history: this.history,
    };
  }

  private exposeGlobal(): void {
    if (typeof window !== 'undefined' && import.meta.env?.DEV) {
      (window as unknown as Record<string, unknown>).__D10_PLAYBACK_METRICS__ = this.getSnapshot();
    }
  }
}

export const playbackMetricsService = new PlaybackMetricsTracker();
