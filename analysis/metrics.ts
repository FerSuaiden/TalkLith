import type { AudioMetrics } from '@/lib/schemas';
export function lexicalMetrics(transcript: string, duration: number) {
  const words = transcript.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
  const fillers = ['um', 'uh', 'erm', 'hmm']
    .map((word) => ({ word, count: words.filter((w) => w === word).length }))
    .filter((f) => f.count > 0);
  // Context-dependent words such as “like” and “so” are deliberately not auto-classified.
  const repeated = new Map<string, number>();
  for (let i = 1; i < words.length; i++) {
    if (words[i] === words[i - 1]) repeated.set(words[i], (repeated.get(words[i]) || 0) + 1);
  }
  const fillerCount = fillers.reduce((n, f) => n + f.count, 0);
  return {
    wordCount: words.length,
    wordsPerMinute: duration > 0 ? Math.round((words.length / duration) * 60) : 0,
    fillers,
    fillerCount,
    fillersPer100Words: words.length ? Math.round((fillerCount / words.length) * 1000) / 10 : 0,
    repetitions: Array.from(repeated, ([phrase, count]) => ({ phrase, count })),
  };
}
export function parseAcoustics(
  log: string,
  duration: number,
): Pick<
  AudioMetrics,
  'lowEnergyIntervals' | 'lowEnergySeconds' | 'longLowEnergyCount' | 'meanVolumeDb' | 'peakVolumeDb'
> {
  const intervals: { start: number; end: number; duration: number }[] = [];
  let start: number | null = null;
  for (const line of log.split('\n')) {
    const s = /silence_start:\s*([\d.]+)/.exec(line);
    if (s) start = Number(s[1]);
    const e = /silence_end:\s*([\d.]+)/.exec(line);
    if (e && start !== null) {
      const end = Math.min(Number(e[1]), duration);
      if (end > start) intervals.push({ start, end, duration: end - start });
      start = null;
    }
  }
  if (start !== null && start < duration)
    intervals.push({ start, end: duration, duration: duration - start });
  const volume = (label: string) => {
    const match = new RegExp(label + ':\\s*(-?[\\d.]+) dB').exec(log);
    return match && Number.isFinite(Number(match[1])) ? Number(match[1]) : null;
  };
  return {
    lowEnergyIntervals: intervals,
    lowEnergySeconds: Math.round(intervals.reduce((n, i) => n + i.duration, 0) * 10) / 10,
    longLowEnergyCount: intervals.filter((i) => i.duration >= 2).length,
    meanVolumeDb: volume('mean_volume'),
    peakVolumeDb: volume('max_volume'),
  };
}
