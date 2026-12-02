# Reading material for Read & explain

`briefings.json` holds verbatim excerpts of English Wikipedia articles, cut at section boundaries to about five minutes of
reading (550–850 words). Built by `scripts/build-briefings.mts`.

- **License:** the article text is © Wikipedia contributors and licensed under
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Each briefing stores the article URL, revision id and
  retrieval date, and the reading page shows the attribution and license. The excerpts are not modified except for omitting
  later sections; any redistribution of this file must keep the same license.
- **What AI generates:** only the one-sentence main idea, 3–5 key points and a teaser line. Every key point carries an exact
  quote from the excerpt, verified by the build script; topics whose points could not be verified are skipped. The article
  text itself is never rewritten.
- **Review before release:** read new briefings once for suitability (sensitive topics, outdated content) before shipping.
