import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from '@react-pdf/renderer';
import type { Pause, Word } from '@/lib/report';
import { wordBeforePause } from '@/lib/disfluency';
import { wording, restartIndexes } from '@/lib/wording';
import type { ReportV2 } from '@/lib/report';
import type { DeliveryRow } from '@/lib/delivery-view';

/** Light, print-friendly palette (the app is dark; a PDF gets printed and shared). */
export const C = {
  ink: '#15201b',
  body: '#36443c',
  muted: '#6b7a71',
  line: '#dfe6e1',
  soft: '#f3f7f4',
  accent: '#2f6a4d',
  good: '#2e7d4f',
  bad: '#b5562b',
  warn: '#a0781f',
  filler: '#b5562b',
  restart: '#5a63b8',
};

/**
 * The PDF uses the built-in Helvetica (Windows-1252 characters only): typographic quotes and dashes are kept, arrows
 * and minus signs are spelled out, anything else outside the set becomes "?" instead of a broken glyph.
 */
const WIN1252_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
export function t(s: string | null | undefined) {
  if (!s) return '';
  return s
    .replace(/→/g, '->')
    .replace(/−/g, '-')
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/./gu, (c) => {
      const code = c.codePointAt(0)!;
      return (code >= 0x20 && code <= 0x7e) ||
        (code >= 0xa0 && code <= 0xff) ||
        WIN1252_EXTRA.has(c)
        ? c
        : '?';
    });
}

export const s = StyleSheet.create({
  page: {
    paddingTop: 44,
    paddingBottom: 56,
    paddingHorizontal: 46,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: C.body,
    lineHeight: 1.45,
  },
  brand: { fontFamily: 'Helvetica-Bold', fontSize: 11, color: C.accent, marginBottom: 14 },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 20, color: C.ink, lineHeight: 1.2 },
  meta: { fontSize: 9.5, color: C.muted, marginTop: 4, marginBottom: 16 },
  h2: { fontFamily: 'Helvetica-Bold', fontSize: 13, color: C.ink, marginTop: 18, marginBottom: 8 },
  h3: { fontFamily: 'Helvetica-Bold', fontSize: 10.5, color: C.ink, marginBottom: 4 },
  label: {
    fontSize: 8,
    color: C.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 3,
  },
  p: { marginBottom: 5 },
  quote: {
    borderLeftWidth: 2,
    borderLeftColor: C.line,
    paddingLeft: 8,
    color: C.body,
    fontFamily: 'Helvetica-Oblique',
    marginVertical: 3,
  },
  box: { backgroundColor: C.soft, borderRadius: 6, padding: 12, marginBottom: 10 },
  focusTitle: { fontFamily: 'Helvetica-Bold', fontSize: 14, color: C.ink, marginBottom: 4 },
  row: { flexDirection: 'row' },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 46,
    right: 46,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 8,
    color: C.muted,
  },
});

export function Footer() {
  return (
    <View style={s.footer} fixed>
      <Text>Talklith · talklith.com</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

export function Section({
  title,
  children,
  keep,
}: {
  title: string;
  children: ReactNode;
  keep?: boolean;
}) {
  return (
    <View wrap={!keep}>
      <Text style={s.h2} minPresenceAhead={60}>
        {t(title)}
      </Text>
      {children}
    </View>
  );
}

export const clock = (sec: number) =>
  `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/** This time / last time / change, the same rows as the report page. */
export function DeliveryTablePdf({ rows, compare }: { rows: DeliveryRow[]; compare: boolean }) {
  const col = compare ? ['24%', '40%', '20%', '16%'] : ['30%', '70%'];
  const head = compare ? ['Metric', 'This time', 'Last time', 'Change'] : ['Metric', 'This time'];
  return (
    <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 6 }}>
      <View
        style={[
          s.row,
          {
            borderBottomWidth: 1,
            borderBottomColor: C.line,
            paddingVertical: 5,
            paddingHorizontal: 8,
          },
        ]}
      >
        {head.map((h, i) => (
          <Text key={h} style={{ width: col[i], fontSize: 8.5, color: C.muted }}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((r, i) => (
        <View
          key={r.label}
          wrap={false}
          style={[
            s.row,
            {
              paddingVertical: 6,
              paddingHorizontal: 8,
              borderTopWidth: i ? 1 : 0,
              borderTopColor: C.line,
            },
          ]}
        >
          <Text style={{ width: col[0], fontFamily: 'Helvetica-Bold', color: C.ink }}>
            {t(r.label)}
          </Text>
          <View style={{ width: col[1] }}>
            <Text style={{ fontFamily: 'Helvetica-Bold', color: C.ink }}>{t(r.now)}</Text>
            {r.meaning && <Text style={{ fontSize: 9, color: C.muted }}>{t(r.meaning)}</Text>}
          </View>
          {compare && <Text style={{ width: col[2] }}>{t(r.was)}</Text>}
          {compare && (
            <Text
              style={{
                width: col[3],
                color: r.tone === 'better' ? C.good : r.tone === 'worse' ? C.bad : C.muted,
              }}
            >
              {t(r.change)}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

/** The verbatim transcript with the same marks as the report: fillers, restarts, weak words, repeated sentence starts, pauses. */
export function TranscriptPdf({
  words,
  pauses,
  restartCount,
}: {
  words: Word[];
  pauses?: Pause[];
  restartCount?: number;
}) {
  const report = { words, delivery: { restartCount, pauses: pauses ?? [] } } as unknown as ReportV2;
  const restart = restartIndexes(report);
  const w = wording(report);
  const pauseAfter = new Map<number, number>();
  for (const p of pauses ?? []) {
    if (!p.hesitation) continue;
    const i = wordBeforePause(words, p.start);
    if (i >= 0) pauseAfter.set(i, p.duration);
  }
  return (
    <View>
      <Text style={{ fontSize: 8, color: C.muted, marginBottom: 5 }}>
        <Text style={{ color: C.filler, fontFamily: 'Helvetica-Bold' }}>bold orange</Text>: “um” and
        “uh” ·{' '}
        <Text style={{ color: C.restart, textDecoration: 'line-through' }}>struck through</Text>:
        restarted phrase · <Text style={{ textDecoration: 'underline' }}>underlined</Text>: weak
        word · <Text style={{ color: C.accent }}>[0.7 s]</Text>: pause inside a sentence
        {w.starts.repetitive
          ? ` · green bold: repeated sentence start (“${t(w.starts.word)}”)`
          : ''}
      </Text>
      <Text>
        {words.flatMap((word, i) => {
          const style = word.filler
            ? { color: C.filler, fontFamily: 'Helvetica-Bold' }
            : restart.has(i)
              ? { color: C.restart, textDecoration: 'line-through' as const }
              : w.weak.idx.has(i)
                ? { textDecoration: 'underline' as const }
                : w.starts.idx.has(i)
                  ? { color: C.accent, fontFamily: 'Helvetica-Bold' }
                  : null;
          // plain words stay plain strings: one text run per styled word keeps the line height even
          const out: ReactNode[] = [
            style ? (
              <Text key={i} style={style}>
                {t(word.w)}
              </Text>
            ) : (
              t(word.w)
            ),
          ];
          if (pauseAfter.has(i))
            out.push(
              ' ',
              <Text key={'p' + i} style={{ color: C.accent }}>
                [{pauseAfter.get(i)!.toFixed(1)} s]
              </Text>,
            );
          out.push(' ');
          return out;
        })}
      </Text>
    </View>
  );
}

/** A small colored dot with a status label, instead of check marks the built-in font doesn't have. */
export function Status({
  tone,
  children,
}: {
  tone: 'good' | 'bad' | 'warn' | 'muted';
  children: string;
}) {
  const color =
    tone === 'good' ? C.good : tone === 'bad' ? C.bad : tone === 'warn' ? C.warn : C.muted;
  return (
    <View style={[s.row, { alignItems: 'center', marginRight: 8 }]}>
      <View
        style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color, marginRight: 4 }}
      />
      <Text style={{ fontSize: 8.5, color }}>{t(children)}</Text>
    </View>
  );
}

export const pdfDate = (d: Date) =>
  d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
export const fileName = (title: string, d: Date) =>
  `talklith-${
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50) || 'report'
  }-${d.toISOString().slice(0, 10)}.pdf`;
