import { Document, Page, Text, View, renderToBuffer } from '@react-pdf/renderer';
import type { MockReport } from '@/lib/mock-interview';
import { C, Footer, Section, TranscriptPdf, clock, pdfDate, s, t } from './shared';

type Props = { title: string; interviewer: string; createdAt: Date; report: MockReport };

function MockPdf({ title, interviewer, createdAt, report }: Props) {
  const d = report.debrief;
  return (
    <Document
      title={`${title} · Mock interview · Talklith`}
      author="Talklith"
      subject="Mock interview debrief"
    >
      <Page size="LETTER" style={s.page}>
        <Text style={s.brand}>talklith.</Text>
        <Text style={s.title}>{t(title)}</Text>
        <Text style={s.meta}>
          Mock interview with {t(interviewer)} · {pdfDate(createdAt)} · {report.turns.length}{' '}
          {report.turns.length === 1 ? 'question' : 'questions'}
        </Text>
        {d ? (
          <>
            <View style={[s.box, { borderLeftWidth: 3, borderLeftColor: C.accent }]} wrap={false}>
              <Text style={s.label}>Your one thing to work on</Text>
              <Text style={s.focusTitle}>{t(d.focus.title)}</Text>
              <Text style={s.p}>{t(d.focus.why)}</Text>
              <Text>
                <Text style={{ fontFamily: 'Helvetica-Bold' }}>Try this: </Text>
                {t(d.focus.drill)}
              </Text>
            </View>
            <Text style={[s.p, { color: C.ink }]}>{t(d.summary)}</Text>
            <Text style={s.p}>
              <Text style={{ fontFamily: 'Helvetica-Bold' }}>Follow-ups: </Text>
              {t(d.followUps)}
            </Text>
          </>
        ) : (
          <Text style={[s.p, { color: C.warn }]}>{t(report.debriefError)}</Text>
        )}
        {report.turns.map((turn) => {
          const a = d?.answers.find((x) => x.index === turn.index);
          const n = turn.numbers;
          return (
            <Section
              key={turn.index}
              title={turn.index === 0 ? 'Opening question' : `Follow-up ${turn.index}`}
            >
              {turn.basis && (
                <Text style={{ color: C.muted, marginBottom: 3 }}>
                  Because you said: “{t(turn.basis)}”
                </Text>
              )}
              <Text style={[s.p, { fontFamily: 'Helvetica-Bold', color: C.ink, fontSize: 11 }]}>
                “{t(turn.question)}”
              </Text>
              {n && (
                <Text style={{ fontSize: 9, color: C.muted, marginBottom: 6 }}>
                  {clock(n.duration)} · {n.wpm} wpm · {n.fillersPerMin} fillers/min ·{' '}
                  {n.hesitationCount} mid-sentence {n.hesitationCount === 1 ? 'pause' : 'pauses'}
                </Text>
              )}
              {a && (
                <View style={{ marginBottom: 6 }} wrap={false}>
                  <Text style={s.p}>
                    <Text style={{ fontFamily: 'Helvetica-Bold', color: C.good }}>Went well: </Text>
                    {t(a.wentWell)}
                  </Text>
                  <Text style={s.p}>
                    <Text style={{ fontFamily: 'Helvetica-Bold', color: C.bad }}>To improve: </Text>
                    {t(a.toImprove)}
                  </Text>
                  {a.quote && <Text style={s.quote}>“{t(a.quote)}”</Text>}
                </View>
              )}
              {turn.words.length > 0 ? (
                <TranscriptPdf
                  words={turn.words}
                  pauses={turn.pauses}
                  restartCount={turn.restartCount}
                />
              ) : (
                <Text>{t(turn.transcript)}</Text>
              )}
            </Section>
          );
        })}
        <Text style={{ fontSize: 8.5, color: C.muted, marginTop: 16 }}>
          Feedback on content comes from a language model and is a coaching aid, not a hiring
          prediction. Numbers are measured from your recording; speech recognition can mishear a few
          words.
        </Text>
        <Footer />
      </Page>
    </Document>
  );
}

export const renderMockPdf = (p: Props) => renderToBuffer(<MockPdf {...p} />);
