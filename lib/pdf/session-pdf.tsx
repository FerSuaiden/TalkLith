import { Document, Page, Text, View, renderToBuffer } from '@react-pdf/renderer';
import type { ReportV2 } from '@/lib/report';
import type { AttemptComparison } from '@/lib/progress';
import { deliveryRows, explainDelivery } from '@/lib/delivery-view';
import {
  C,
  DeliveryTablePdf,
  Footer,
  Section,
  Status,
  TranscriptPdf,
  clock,
  pdfDate,
  s,
  t,
} from './shared';

type Props = {
  title: string;
  category: string;
  createdAt: Date;
  report: ReportV2;
  partial: boolean;
  previous: ReportV2 | null;
  delta: AttemptComparison | null;
};

const CHECK: Record<string, { tone: 'good' | 'bad' | 'warn' | 'muted'; label: string }> = {
  pass: { tone: 'good', label: 'Passed' },
  partial: { tone: 'warn', label: 'Could be stronger' },
  fail: { tone: 'bad', label: 'Missing' },
};

function SessionPdf({ title, category, createdAt, report, partial, previous, delta }: Props) {
  const c = report.content;
  const f = report.focus;
  const contentIsFocus =
    !!c && !report.explain && f.source === 'content' && f.key === c.topFix.check;
  const flips = new Map((delta?.changes ?? []).map((x) => [x.label, x.better]));
  const rows = deliveryRows(report, delta ? previous : null, delta?.metrics ?? null);
  const checks = c?.checks.filter((k) => k.status !== 'not_applicable') ?? [];
  const passed = checks.filter((k) => k.status === 'pass' || k.status === 'partial').length;
  return (
    <Document title={`${title} · Talklith`} author="Talklith" subject="Practice report">
      <Page size="LETTER" style={s.page}>
        <Text style={s.brand}>talklith.</Text>
        <Text style={s.title}>{t(title)}</Text>
        <Text style={s.meta}>
          {t(category)} · {pdfDate(createdAt)} · {clock(report.delivery.duration)} · Practice report
        </Text>

        <View style={[s.box, { borderLeftWidth: 3, borderLeftColor: C.accent }]} wrap={false}>
          {delta && (
            <Text style={{ fontSize: 9, color: C.muted, marginBottom: 6 }}>
              Last time’s focus: {t(delta.previousFocus.title)}
              {delta.resolved === true
                ? ' · Improved'
                : delta.resolved === false
                  ? ' · Not yet'
                  : ''}
            </Text>
          )}
          <Text style={s.label}>Your one thing to work on</Text>
          <Text style={s.focusTitle}>{t(f.title)}</Text>
          {contentIsFocus && c?.topFix.whatToChange && (
            <Text style={[s.p, { color: C.ink }]}>{t(c.topFix.whatToChange)}</Text>
          )}
          <Text style={s.p}>{t(f.why)}</Text>
          <Text>
            <Text style={{ fontFamily: 'Helvetica-Bold' }}>Try this: </Text>
            {t(f.drill)}
          </Text>
        </View>

        {partial && report.contentError && (
          <Text style={[s.p, { color: C.warn }]}>{t(report.contentError)}</Text>
        )}

        <Section title={delta ? 'Delivery compared with last time' : 'Delivery in numbers'}>
          <DeliveryTablePdf rows={rows} compare={!!delta} />
        </Section>

        {report.moments.length > 0 && (
          <Section title="Moments to listen to">
            {report.moments.map((m) => (
              <View key={m.kind + m.start} style={[s.row, { marginBottom: 5 }]} wrap={false}>
                <Text style={{ width: 36, color: C.muted }}>{clock(m.start)}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: 'Helvetica-Bold', color: C.ink }}>{t(m.title)}</Text>
                  <Text>{t(m.detail)}</Text>
                </View>
              </View>
            ))}
          </Section>
        )}

        <Section title="Your words">
          <TranscriptPdf
            words={report.words}
            pauses={report.delivery.pauses}
            restartCount={report.delivery.restartCount}
          />
        </Section>

        {report.explain && report.briefing ? (
          <Section title="What you got from the reading">
            <Text style={s.h3}>Main idea: {t(report.explain.mainIdea.status)}</Text>
            <Text style={s.p}>{t(report.explain.mainIdea.note)}</Text>
            {report.explain.mainIdea.evidence && (
              <Text style={s.quote}>“{t(report.explain.mainIdea.evidence)}”</Text>
            )}
            <Text style={[s.h3, { marginTop: 8 }]}>
              Key ideas covered:{' '}
              {report.explain.keyPoints.filter((k) => k.status === 'covered').length} of{' '}
              {report.explain.keyPoints.length}
            </Text>
            {report.explain.keyPoints.map((k) => (
              <View key={k.id} style={[s.row, { marginBottom: 3 }]} wrap={false}>
                <Status
                  tone={k.status === 'covered' ? 'good' : k.status === 'partial' ? 'warn' : 'bad'}
                >
                  {k.status}
                </Status>
                <Text style={{ flex: 1 }}>{t(k.point)}</Text>
              </View>
            ))}
            {report.explain.inaccuracies.length > 0 && (
              <>
                <Text style={[s.h3, { marginTop: 8 }]}>Check these against the article</Text>
                {report.explain.inaccuracies.map((i) => (
                  <View key={i.said} style={{ marginBottom: 5 }} wrap={false}>
                    <Text style={s.quote}>“{t(i.said)}”</Text>
                    <Text>{t(i.issue)}</Text>
                  </View>
                ))}
              </>
            )}
            <Text style={[s.h3, { marginTop: 8 }]}>Your explanation</Text>
            {report.explain.checks.map((k) => (
              <View key={k.check} style={{ marginBottom: 5 }} wrap={false}>
                <View style={[s.row, { alignItems: 'center' }]}>
                  <Status tone={k.status === 'pass' ? 'good' : 'bad'}>
                    {k.status === 'pass' ? 'Passed' : 'Missing'}
                  </Status>
                  <Text style={{ fontFamily: 'Helvetica-Bold', color: C.ink }}>{t(k.label)}</Text>
                </View>
                <Text>{t(k.note)}</Text>
              </View>
            ))}
          </Section>
        ) : c ? (
          <>
            <Section title="What you said">
              <Text style={[s.p, { color: C.ink }]}>{t(c.summary)}</Text>
              <Text style={[s.h3, { marginTop: 6 }]}>
                Content checklist: {passed} of {checks.length} passed
                {delta?.checksPassed
                  ? delta.checksPassed.previous === passed
                    ? ' (same as last time)'
                    : ` (${passed > delta.checksPassed.previous ? 'up' : 'down'} from ${delta.checksPassed.previous})`
                  : ''}
              </Text>
              {checks.map((k) => (
                <View key={k.check} style={{ marginBottom: 6 }} wrap={false}>
                  <View style={[s.row, { alignItems: 'center' }]}>
                    <Status tone={CHECK[k.status].tone}>{CHECK[k.status].label}</Status>
                    <Text style={{ fontFamily: 'Helvetica-Bold', color: C.ink }}>
                      {t(k.label)}
                      {flips.get(k.label) === true
                        ? '  (new)'
                        : flips.get(k.label) === false
                          ? '  (slipped)'
                          : ''}
                    </Text>
                  </View>
                  <Text>{t(k.note)}</Text>
                  {k.evidence && <Text style={s.quote}>“{t(k.evidence)}”</Text>}
                </View>
              ))}
            </Section>
            {!contentIsFocus && (
              <Section
                title={
                  c.topFix.check === 'polish'
                    ? 'A content refinement'
                    : 'The most important content fix'
                }
                keep
              >
                <Text style={s.h3}>{t(c.topFix.title)}</Text>
                <Text style={s.p}>{t(c.topFix.whatToChange)}</Text>
                <Text style={[s.p, { color: C.muted }]}>{t(c.topFix.whyItMatters)}</Text>
                <Text>
                  <Text style={{ fontFamily: 'Helvetica-Bold' }}>30-second drill: </Text>
                  {t(c.topFix.drill)}
                </Text>
              </Section>
            )}
            {(c.personalRewrite || c.topFix.rewrite) && (
              <Section
                title={
                  c.personalRewrite
                    ? 'Your answer, improved with your facts'
                    : c.topFix.rewriteKind === 'your_answer_improved'
                      ? 'Your answer, improved'
                      : 'Example structure: fill it with your real story'
                }
                keep
              >
                <View style={s.box}>
                  <Text>{t(c.personalRewrite?.rewrite ?? c.topFix.rewrite)}</Text>
                </View>
                {!c.personalRewrite && c.topFix.rewriteKind === 'example_structure' && (
                  <Text style={{ fontSize: 9, color: C.muted }}>
                    This version includes details you didn’t say, so treat it as a template. Never
                    claim something you didn’t do.
                  </Text>
                )}
              </Section>
            )}
            {c.strengths.length > 0 && (
              <Section title="Keep doing this">
                {c.strengths.map((x) => (
                  <View key={x.title} style={{ marginBottom: 6 }} wrap={false}>
                    <Text style={s.h3}>{t(x.title)}</Text>
                    <Text style={s.quote}>“{t(x.evidence)}”</Text>
                  </View>
                ))}
              </Section>
            )}
            {report.followUp && (
              <Section title="What an interviewer might ask next" keep>
                <Text style={[s.p, { fontFamily: 'Helvetica-Bold', color: C.ink }]}>
                  “{t(report.followUp.question)}”
                </Text>
                <Text style={{ color: C.muted }}>
                  Because you said: “{t(report.followUp.basis)}”
                </Text>
              </Section>
            )}
          </>
        ) : null}

        <Section title="How it’s measured">
          {explainDelivery(report).map(([label, text]) => (
            <Text key={label} style={[s.p, { fontSize: 9 }]}>
              <Text style={{ fontFamily: 'Helvetica-Bold' }}>{t(label)}: </Text>
              {t(text)}
            </Text>
          ))}
          {report.limitations.map((l) => (
            <Text key={l} style={{ fontSize: 8.5, color: C.muted, marginBottom: 3 }}>
              • {t(l)}
            </Text>
          ))}
          <Text style={{ fontSize: 8.5, color: C.muted, marginTop: 4 }}>
            Analysis version {report.version}. No overall communication score is calculated.
          </Text>
        </Section>
        <Footer />
      </Page>
    </Document>
  );
}

export const renderSessionPdf = (p: Props) => renderToBuffer(<SessionPdf {...p} />);
