/**
 * ffmpeg silencedetect/volumedetect parsing. Since report 2.0 this is only a cheap pre-check that rejects nearly
 * empty recordings before transcription: a fixed -35 dB threshold is not a reliable pause measure (research/REPORT.md, Exp 2).
 */
export type Acoustics = {
  lowEnergyIntervals: { start: number; end: number; duration: number }[];
  lowEnergySeconds: number;
  longLowEnergyCount: number;
  meanVolumeDb: number | null;
  peakVolumeDb: number | null;
};
export function parseAcoustics(
  log: string,
  duration: number,
): Acoustics {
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
