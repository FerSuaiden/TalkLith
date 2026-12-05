'use client';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartNoAxesCombined } from 'lucide-react';
import { listedExercises as exercises, getExercise } from '@/lib/exercises';
import { EmptyState } from './ui';
type Point = {
  id: string;
  exerciseId: string;
  title: string;
  href: string;
  date: string;
  pace: number;
  fillers: number;
  pitch: number | null;
  checks: number | null;
  version: string;
};
export function ProgressCharts({ points }: { points: Point[] }) {
  // only questions the user has actually practiced, most-practiced first (that one has a trend to show)
  const practiced = [...new Set(points.map((p) => p.exerciseId))]
    .map((id) => ({ id, title: points.find((p) => p.exerciseId === id)?.title ?? getExercise(id)?.title ?? id, count: points.filter((p) => p.exerciseId === id).length }))
    .sort((a, b) => b.count - a.count);
  const [exerciseId, setExerciseId] = useState(practiced[0]?.id || exercises[0].id);
  const [metric, setMetric] = useState('pace');
  const filtered = points.filter((p) => p.exerciseId === exerciseId && p.version === '2.0');
  const chartData = filtered.map((p, i) => ({
    ...p,
    attempt: 'Attempt ' + (i + 1),
    dateLabel: new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  }));
  return (
    <>
      <div className="progress-filters">
        <label>
          Question
          <select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)}>
            {(practiced.length ? practiced : [{ id: exercises[0].id, title: exercises[0].title, count: 0 }]).map((e) => (
              <option key={e.id} value={e.id}>
                {e.title} ({e.count} {e.count === 1 ? 'attempt' : 'attempts'})
              </option>
            ))}
          </select>
        </label>
      </div>
      <section className="panel trend-panel">
        <div className="panel-heading">
          <h2>{practiced.find((p) => p.id === exerciseId)?.title ?? getExercise(exerciseId)?.title}</h2>
          <span className="quiet-note">
            {filtered.length} {filtered.length === 1 ? 'attempt' : 'attempts'}
          </span>
        </div>
        <div className="chart-tabs">
          {[
            { id: 'pace', label: 'Speaking pace' },
            { id: 'fillers', label: 'Filler words per minute' },
            { id: 'pitch', label: 'Voice variety' },
            { id: 'checks', label: 'Content checks passed' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => setMetric(m.id)}
              className={metric === m.id ? 'active' : ''}
            >
              {m.label}
            </button>
          ))}
        </div>
        {filtered.length >= 2 ? (
          <>
            <div className="chart-container">
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={chartData} margin={{ left: 0, right: 24, top: 15, bottom: 10 }}>
                  <CartesianGrid stroke="#252c33" strokeDasharray="3 5" vertical={false} />
                  <XAxis
                    dataKey="attempt"
                    stroke="#7e8894"
                    axisLine={false}
                    tickLine={false}
                    fontSize={11}
                    dy={10}
                  />
                  <YAxis
                    stroke="#7e8894"
                    axisLine={false}
                    tickLine={false}
                    fontSize={11}
                    domain={metric === 'checks' ? [0, 100] : ['auto', 'auto']}
                    allowDecimals={metric !== 'checks'}
                    width={45}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#181d23',
                      border: '1px solid #343d46',
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                    labelStyle={{ color: '#f2f3f5' }}
                  />
                  <Line
                    type="linear"
                    dataKey={metric}
                    name={
                      metric === 'pace'
                        ? 'Words per minute'
                        : metric === 'fillers'
                          ? 'Filler words per minute'
                          : metric === 'pitch'
                            ? 'Voice variety (semitones)'
                            : 'Checks passed (%)'
                    }
                    stroke="#a4c3b2"
                    strokeWidth={2}
                    dot={{ r: 4, fill: '#a4c3b2', stroke: '#11151a', strokeWidth: 2 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="chart-note">
              {metric === 'pace'
                ? 'There is no universal ideal speaking rate. Consider your audience, context, and whether your ideas were easy to follow.'
                : metric === 'fillers'
                  ? 'Counted from a verbatim transcript that keeps "um" and "uh". A few may still be missed or misheard.'
                  : metric === 'pitch'
                    ? 'How much your voice moves around its own middle, in semitones. Compare it with your own attempts, not with other people.'
                    : 'Share of applicable content checks that passed. Checks are coaching indicators with quoted evidence, not scores of you.'}
            </p>
          </>
        ) : (
          <EmptyState
            title="Answer this question once more to see a trend."
            description="Trends compare attempts at the same question, so you need at least two."
            href={points.find((p) => p.exerciseId === exerciseId)?.href ?? '/practice/' + exerciseId}
            label="Practice it again"
            icon={ChartNoAxesCombined}
          />
        )}
      </section>
      <section className="panel activity-chart">
        <div className="panel-heading">
          <h2>Practice activity</h2>
          <span className="quiet-note">Analyses per day, last 14 days</span>
        </div>
        {points.length ? (
          <Activity points={points} />
        ) : (
          <EmptyState
            title="A habit starts with one session."
            description="This chart will show how often you practice. Frequency alone does not demonstrate improved performance."
          />
        )}
      </section>
    </>
  );
}
function Activity({ points }: { points: Point[] }) {
  const counts = new Map<string, number>();
  for (const p of points) {
    const date = p.date.slice(0, 10);
    counts.set(date, (counts.get(date) || 0) + 1);
  }
  const data = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - (13 - i));
    const date = d.toISOString().slice(0, 10);
    return {
      date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      sessions: counts.get(date) || 0,
    };
  });
  return (
    <div className="chart-container">
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ right: 24, top: 20 }}>
          <CartesianGrid stroke="#252c33" strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="date" stroke="#7e8894" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis
            allowDecimals={false}
            stroke="#7e8894"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            width={35}
          />
          <Tooltip
            cursor={{ fill: '#ffffff08' }}
            contentStyle={{
              background: '#181d23',
              border: '1px solid #343d46',
              borderRadius: 6,
              fontSize: 12,
            }}
          />
          <Bar dataKey="sessions" name="Analyses" fill="#a4c3b2" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
