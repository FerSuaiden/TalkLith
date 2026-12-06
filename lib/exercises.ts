export type Exercise = {
  id: string;
  title: string;
  category: string;
  level: 'Foundation' | 'Intermediate' | 'Advanced';
  seconds: number;
  free: boolean;
  prompt: string;
  intro: string;
  concepts: string[];
  example: string;
  framework: string;
  nextId: string;
  /** Not listed on its own: Read & explain (practiced at /explain) and the user's own questions. */
  hidden?: boolean;
};
export const categories = [
  'All exercises',
  'Job Interviews',
  'Public Speaking',
  'Presentations',
  'Leadership Communication',
  'Sales Pitches',
  'Explaining Complex Topics',
  'Everyday Communication',
];
export const exercises: Exercise[] = [
  {
    id: 'tell-your-story',
    title: 'Tell your story',
    category: 'Job Interviews',
    level: 'Foundation',
    seconds: 90,
    free: true,
    prompt: 'Tell me about yourself and what makes this next step the right one for you.',
    intro:
      'A good introduction connects where you are, what you have contributed, and where you want to go. Choose the details that matter for the opportunity.',
    concepts: [
      'Start with your current role or area of expertise.',
      'Choose one concrete accomplishment.',
      'Connect your next step to the role you want.',
    ],
    example:
      '“I’m a product designer who helps small teams turn complicated workflows into simple tools. Recently, I redesigned our onboarding flow. Now I’m looking for a role where I can bring that same focus to a larger product.”',
    framework: 'Present → Proof → Next step',
    nextId: 'a-challenge-you-solved',
  },
  {
    id: 'a-challenge-you-solved',
    title: 'A challenge you solved',
    category: 'Job Interviews',
    level: 'Intermediate',
    seconds: 120,
    free: true,
    prompt:
      'Tell me about a time you faced a difficult problem at work. What did you do, and what happened?',
    intro:
      'The STAR framework makes experience easier to follow. Keep the situation brief, make your own actions clear, and end with the outcome and what you learned.',
    concepts: [
      'Situation: give just enough context.',
      'Task and action: explain your responsibility and choices.',
      'Result: share the outcome without inventing numbers.',
    ],
    example:
      '“Our launch was at risk because two teams had different requirements. I organized a joint review, documented the decisions, and helped us agree on a smaller first release. We shipped the core experience on time.”',
    framework: 'Situation → Task → Action → Result',
    nextId: 'why-this-role',
  },
  {
    id: 'why-this-role',
    title: 'Why this role?',
    category: 'Job Interviews',
    level: 'Intermediate',
    seconds: 90,
    free: false,
    prompt: 'Why are you interested in this role, and what would you bring to the team?',
    intro:
      'Make a clear connection between the work, your experience, and what you want to contribute. Specific reasons help the interviewer understand your fit.',
    concepts: [
      'Name a real part of the role that interests you.',
      'Connect it to relevant experience.',
      'Close with the contribution you want to make.',
    ],
    example:
      '“The role combines customer research with product strategy, which is where I do my best work. My experience leading discovery would help your team test ideas earlier.”',
    framework: 'Motivation → Experience → Contribution',
    nextId: 'a-challenge-you-solved',
  },
  {
    id: 'a-mistake-you-made',
    title: 'A mistake you made',
    category: 'Job Interviews',
    level: 'Intermediate',
    seconds: 120,
    free: false,
    prompt:
      'Tell me about a time you made a mistake at work. What happened, and what did you change afterwards?',
    intro:
      'Interviewers ask this to see how you handle being wrong. Pick a real mistake with real consequences, take responsibility without drama, and spend most of the answer on what you fixed and what you do differently now.',
    concepts: [
      'Choose a real mistake, not a strength in disguise.',
      'Say plainly what went wrong and that it was yours.',
      'Spend most of the time on the fix and what changed.',
    ],
    example:
      '“I sent a pricing update to a client before finance had approved it. I called them that afternoon, corrected it, and set up a two-person check for anything with prices. We haven’t had a repeat since.”',
    framework: 'Mistake → Fix → What changed',
    nextId: 'your-greatest-weakness',
  },
  {
    id: 'your-greatest-weakness',
    title: 'Your greatest weakness',
    category: 'Job Interviews',
    level: 'Intermediate',
    seconds: 90,
    free: false,
    prompt: 'What would you say is your greatest weakness, and what are you doing about it?',
    intro:
      'A good answer names a real weakness that won’t sink you for this role, shows you understand its effect on your work, and describes what you are actively doing about it.',
    concepts: [
      'Name a real weakness, not “I work too hard.”',
      'Say how it has affected your work.',
      'Describe what you do about it now, with one example.',
    ],
    example:
      '“I used to say yes to every request, which meant my own projects slipped. Now I ask what the deadline really is and block time for my main work. Last quarter I shipped both of my projects on time.”',
    framework: 'Weakness → Effect → What you’re doing',
    nextId: 'a-disagreement',
  },
  {
    id: 'a-disagreement',
    title: 'A disagreement at work',
    category: 'Job Interviews',
    level: 'Intermediate',
    seconds: 120,
    free: false,
    prompt:
      'Tell me about a time you disagreed with a coworker. How did you handle it, and what was the outcome?',
    intro:
      'This question tests whether you can disagree and still work well with people. Describe the disagreement fairly, show how you looked for a solution, and end with what happened.',
    concepts: [
      'Describe the other person’s view fairly.',
      'Explain what you did to resolve it.',
      'Close with the outcome and how you work together now.',
    ],
    example:
      '“A designer and I disagreed on whether to cut a feature for launch. I suggested we look at the usage data together, and we agreed to ship a simpler version first. It launched on time and we added the rest a month later.”',
    framework: 'Situation → Your approach → Outcome',
    nextId: 'leading-without-authority',
  },
  {
    id: 'leading-without-authority',
    title: 'Leading without authority',
    category: 'Job Interviews',
    level: 'Advanced',
    seconds: 120,
    free: false,
    prompt:
      'Tell me about a time you got people to act on something when you weren’t their manager.',
    intro:
      'Influence is how most work gets done. Show why it mattered, how you persuaded people who didn’t have to listen to you, and what changed because of it.',
    concepts: [
      'Explain the goal and why it mattered.',
      'Say what you did to bring people along: data, a pilot, a conversation.',
      'End with what changed, ideally with a number.',
    ],
    example:
      '“Support kept getting the same bug reports, but it wasn’t my team’s code. I collected a week of tickets, showed the cost to the engineering lead, and offered to write the test cases. The fix shipped in two weeks and those tickets dropped by half.”',
    framework: 'Goal → How you persuaded → Result',
    nextId: 'competing-priorities',
  },
  {
    id: 'competing-priorities',
    title: 'Too much to do',
    category: 'Job Interviews',
    level: 'Intermediate',
    seconds: 120,
    free: false,
    prompt:
      'Tell me about a time you had more work than time. How did you decide what to do first?',
    intro:
      'Everyone gets overloaded. What interviewers want to hear is your judgment: how you decided what mattered most, who you told, and what happened to the things you didn’t do first.',
    concepts: [
      'Set up the competing demands in one or two sentences.',
      'Explain how you chose, and who you talked to.',
      'Say what got done and what you moved or dropped.',
    ],
    example:
      '“I had a client report and an internal migration due the same week. I asked my manager which mattered more, moved the migration by four days and told the team why. The report went out on time and the migration finished the next Tuesday.”',
    framework: 'Situation → How you chose → Result',
    nextId: 'why-are-you-leaving',
  },
  {
    id: 'why-are-you-leaving',
    title: 'Why are you leaving?',
    category: 'Job Interviews',
    level: 'Intermediate',
    seconds: 90,
    free: false,
    prompt: 'Why are you looking to leave your current role, and why now?',
    intro:
      'Keep it forward-looking. Acknowledge what you’ve gained where you are, then explain what you want next and how this role offers it. Avoid criticizing your current employer.',
    concepts: [
      'Start with what you’ve done and learned in your current role.',
      'Say what you want next, in concrete terms.',
      'Connect that to this role, without complaining about the old one.',
    ],
    example:
      '“I’ve spent three years building our reporting from scratch, and it’s in good shape now. I want to work closer to product decisions, and this role puts analysis right next to the product team.”',
    framework: 'What you’ve done → What you want → Why this role',
    nextId: 'tell-your-story',
  },
  {
    id: 'open-with-purpose',
    title: 'Open with purpose',
    category: 'Public Speaking',
    level: 'Foundation',
    seconds: 90,
    free: true,
    prompt:
      'Open a short talk about why teams need time for focused work. Give your audience a reason to listen.',
    intro:
      'Your opening helps the audience decide why the topic matters. Start with a recognizable situation, state your main idea, and preview where the talk will go.',
    concepts: [
      'Use a concrete situation instead of a grand claim.',
      'Make one central point.',
      'Tell the audience what they will take away.',
    ],
    example:
      '“You finish a day full of meetings and realize your most important task hasn’t moved. Today, I’ll share two ways a team can protect time for focused work.”',
    framework: 'Connection → Main idea → Preview',
    nextId: 'make-your-case',
  },
  {
    id: 'the-project-update',
    title: 'The project update',
    category: 'Presentations',
    level: 'Foundation',
    seconds: 120,
    free: false,
    prompt:
      'Give your team a concise update on a project. Explain what changed, what is at risk, and what you need next.',
    intro:
      'A useful update makes the next decision easier. Lead with the current state and separate progress, risks, and requests.',
    concepts: [
      'State the current status first.',
      'Explain one relevant risk and its impact.',
      'Make the next step or request specific.',
    ],
    example:
      '“The prototype is ready for testing. We’re waiting on access to customer accounts, which could delay feedback by a week. I need an owner for that access request today.”',
    framework: 'Status → Risk → Request',
    nextId: 'make-your-case',
  },
  {
    id: 'make-your-case',
    title: 'Make your case',
    category: 'Leadership Communication',
    level: 'Advanced',
    seconds: 120,
    free: false,
    prompt:
      'Your team is considering a four-day workweek pilot. Recommend a course of action and address a reasonable objection.',
    intro:
      'A recommendation becomes easier to evaluate when the reasoning and tradeoffs are explicit. Acknowledge uncertainty and make a practical next step.',
    concepts: [
      'Lead with your recommendation.',
      'Explain your reasoning with a relevant example.',
      'Address a tradeoff and propose a test.',
    ],
    example:
      '“I recommend a six-week pilot with one team. We can measure response times and delivery before deciding whether to expand. Customer coverage is a risk, so I’d keep a rotating support schedule.”',
    framework: 'Recommendation → Reason → Tradeoff → Next step',
    nextId: 'the-project-update',
  },
  {
    id: 'the-one-minute-pitch',
    title: 'The one-minute pitch',
    category: 'Sales Pitches',
    level: 'Intermediate',
    seconds: 60,
    free: false,
    prompt:
      'Pitch a service that helps small businesses organize customer appointments. Focus on one customer problem and a clear next step.',
    intro:
      'A pitch should help the listener recognize a problem and understand your proposed value. Use plain language and avoid unsupported claims.',
    concepts: [
      'Name one specific customer problem.',
      'Explain the useful change your service offers.',
      'End with a low-friction next step.',
    ],
    example:
      '“If you spend your evenings confirming appointments, our scheduling service puts bookings and reminders in one place. Would a short walkthrough help you see whether it fits your business?”',
    framework: 'Problem → Value → Next step',
    nextId: 'explain-ai',
  },
  {
    id: 'explain-ai',
    title: 'Make the complex simple',
    category: 'Explaining Complex Topics',
    level: 'Intermediate',
    seconds: 120,
    free: true,
    prompt:
      'Explain how an AI language model works to a colleague without a technical background. Include an example and one limitation.',
    intro:
      'Language models learn statistical patterns from large collections of text. They generate text by predicting what comes next in a sequence. This can produce useful answers, but plausible text can still be incorrect.',
    concepts: [
      'Training adjusts model parameters using examples.',
      'Generation predicts tokens based on context.',
      'Models can produce confident-sounding errors; important claims need checking.',
    ],
    example:
      '“Think of a language model as a system trained to continue text using patterns it has learned. It can draft an email from a few instructions, but it can also invent details, so you still need to review it.”',
    framework: 'Plain-language idea → Example → Limitation',
    nextId: 'open-with-purpose',
  },
  {
    id: 'a-clear-request',
    title: 'A clearer everyday request',
    category: 'Everyday Communication',
    level: 'Foundation',
    seconds: 60,
    free: true,
    prompt:
      'Ask a colleague to review a document. Explain the context, what feedback you need, and when you need it.',
    intro:
      'A clear request reduces the work someone has to do to understand how to help. Be specific about the task, timing, and reason.',
    concepts: [
      'Give one sentence of context.',
      'Say exactly what you need.',
      'Offer a reasonable deadline and a way to clarify.',
    ],
    example:
      '“I’m preparing our proposal for Friday. Could you review the pricing section for accuracy by Thursday afternoon? Let me know if you need more context.”',
    framework: 'Context → Request → Timing',
    nextId: 'tell-your-story',
  },
  {
    id: 'close-with-impact',
    title: 'Close with impact',
    category: 'Public Speaking',
    level: 'Foundation',
    seconds: 60,
    free: false,
    prompt:
      'Close a short talk about why teams should write their decisions down. Leave the audience with one thing to do tomorrow.',
    intro:
      'People remember the last thing you say. A strong close brings the talk back to its main idea in one sentence and gives the audience one small, specific action.',
    concepts: [
      'Restate the main idea in one sentence.',
      'Give one concrete action the audience can take tomorrow.',
      'Stop when you’re done; don’t trail off.',
    ],
    example:
      '“Decisions we don’t write down get made twice. Tomorrow, after your first meeting, write three lines: what you decided, why, and who owns it. That’s all it takes.”',
    framework: 'Main idea → One action → Stop',
    nextId: 'present-a-number',
  },
  {
    id: 'present-a-number',
    title: 'Present one number',
    category: 'Presentations',
    level: 'Intermediate',
    seconds: 90,
    free: false,
    prompt:
      'Present one number from your work to leadership: what it is, why it changed, and what you recommend doing about it.',
    intro:
      'Leaders want the point first. Lead with the number and what it means, give the one reason behind it, and end with a recommendation they can approve or reject.',
    concepts: [
      'Say the number and what it means in the first sentence.',
      'Give the main reason it moved, with one piece of evidence.',
      'End with a clear recommendation.',
    ],
    example:
      '“Trial sign-ups fell 18% this month. Most of the drop came from mobile, where the new sign-up form takes twice as long. I recommend we roll the mobile form back this week and test the new one with a small group first.”',
    framework: 'Number → Reason → Recommendation',
    nextId: 'deliver-bad-news',
  },
  {
    id: 'deliver-bad-news',
    title: 'Deliver bad news',
    category: 'Leadership Communication',
    level: 'Intermediate',
    seconds: 90,
    free: false,
    prompt:
      'Tell your team that a project they care about will be delayed by two weeks. Explain why, what it means for them, and what happens next.',
    intro:
      'Bad news lands better when it is direct. Say it first, explain the reason honestly, be clear about what it means for each person, and give the next step so people know where they stand.',
    concepts: [
      'Say the news in the first sentence.',
      'Give the real reason, without blame.',
      'Explain what changes for them and what happens next.',
    ],
    example:
      '“The launch is moving two weeks, to the 24th. The payments partner needs more time for their security review. Your work doesn’t change; we’ll use the extra time for testing, and I’ll confirm the new date on Friday.”',
    framework: 'News → Reason → What it means → Next step',
    nextId: 'give-feedback',
  },
  {
    id: 'give-feedback',
    title: 'Give hard feedback',
    category: 'Leadership Communication',
    level: 'Advanced',
    seconds: 90,
    free: false,
    prompt:
      'A teammate’s weekly reports keep arriving late. Give them the feedback in a way that fixes the problem and keeps the relationship strong.',
    intro:
      'Useful feedback describes what you saw, explains why it matters, and asks for a specific change. Keep it about the work, not the person, and leave room for their side.',
    concepts: [
      'Describe what happened, with a specific example.',
      'Explain the impact on the team or the work.',
      'Ask for a specific change and invite their view.',
    ],
    example:
      '“The last three reports came in Tuesday instead of Monday, so the team planned the week without them. I’d like them by Monday noon. Is something getting in the way that I can help with?”',
    framework: 'What you saw → Impact → Request',
    nextId: 'close-with-impact',
  },
  {
    id: 'handle-an-objection',
    title: '“It’s too expensive”',
    category: 'Sales Pitches',
    level: 'Advanced',
    seconds: 60,
    free: false,
    prompt:
      'A prospect says your scheduling service is too expensive. Respond without dropping the price right away, and move the conversation forward.',
    intro:
      'An objection is a question in disguise. Acknowledge it, find out what the price is being compared with, connect the cost to a result they care about, and suggest a next step.',
    concepts: [
      'Acknowledge the concern instead of arguing.',
      'Tie the price to a result the customer cares about.',
      'Propose a low-risk next step.',
    ],
    example:
      '“That’s fair, it’s not the cheapest option. If it saves your front desk an hour of confirmation calls a day, it pays for itself in about two weeks. Would a two-week trial help you check that?”',
    framework: 'Acknowledge → Value → Next step',
    nextId: 'the-one-minute-pitch',
  },
  {
    id: 'explain-your-job',
    title: 'Explain your job',
    category: 'Explaining Complex Topics',
    level: 'Foundation',
    seconds: 90,
    free: false,
    prompt:
      'Explain what you do at work to someone outside your field, in a way they could repeat to a friend.',
    intro:
      'Most people describe their job with titles and jargon. Instead, describe the problem you solve, give one concrete example, and say who it helps.',
    concepts: [
      'Start with the problem you solve, not your title.',
      'Give one concrete example from a normal week.',
      'Say who is better off because of your work.',
    ],
    example:
      '“Online stores lose sales when their website is slow. I find what slows it down and fix it. Last month I made our checkout page load twice as fast, and more people finished their orders.”',
    framework: 'Problem → Example → Who it helps',
    nextId: 'explain-a-tradeoff',
  },
  {
    id: 'explain-a-tradeoff',
    title: 'Explain a trade-off',
    category: 'Explaining Complex Topics',
    level: 'Intermediate',
    seconds: 120,
    free: false,
    prompt:
      'Explain to a non-technical manager why fixing an old system first will slow down new features this quarter, and why it is still worth it.',
    intro:
      'A trade-off is easier to accept when the cost and the benefit are both concrete. Use plain language, an everyday comparison, and end with what you recommend.',
    concepts: [
      'Describe the problem in plain language, with one comparison.',
      'Be honest about the cost: what will be slower.',
      'Say what it gains and what you recommend.',
    ],
    example:
      '“Our order system is like an old road full of potholes: every new feature we build on it breaks something. If we spend six weeks repairing it, new features slow down this quarter, but after that each one takes about half the time.”',
    framework: 'Problem → Cost → Benefit → Recommendation',
    nextId: 'explain-ai',
  },
  {
    id: 'ask-for-help',
    title: 'Ask for help',
    category: 'Everyday Communication',
    level: 'Foundation',
    seconds: 60,
    free: false,
    prompt:
      'Ask your manager for help with a task you’re stuck on. Say what you tried and exactly what you need.',
    intro:
      'Asking early saves everyone time. Show where you are, what you already tried, and ask for something specific, so the other person can help in minutes rather than an hour.',
    concepts: [
      'Say where you are and what’s blocking you.',
      'Mention what you already tried.',
      'Ask for one specific thing, with timing.',
    ],
    example:
      '“I’m stuck on the vendor contract: legal and finance gave me different deadlines. I’ve emailed both and haven’t heard back. Could you tell me which date to use, ideally by tomorrow?”',
    framework: 'Where you are → What you tried → The ask',
    nextId: 'own-a-mistake',
  },
  {
    id: 'own-a-mistake',
    title: 'Own a mistake',
    category: 'Everyday Communication',
    level: 'Intermediate',
    seconds: 60,
    free: false,
    prompt:
      'You sent a client the wrong file. Call them to apologize, fix it, and keep their trust.',
    intro:
      'A good apology is short and specific: say what happened, take responsibility, explain the fix, and say what you’re doing so it doesn’t happen again. Skip long excuses.',
    concepts: [
      'Say what went wrong and that it was your mistake.',
      'Explain how it’s fixed.',
      'Say what you’ll do so it doesn’t happen again.',
    ],
    example:
      '“I sent you last month’s report instead of this month’s, that was my mistake. The right file is in your inbox now. From now on I’ll check the date on every report before it goes out.”',
    framework: 'Own it → Fix → Prevent',
    nextId: 'networking-intro',
  },
  {
    id: 'networking-intro',
    title: 'The networking intro',
    category: 'Everyday Communication',
    level: 'Foundation',
    seconds: 60,
    free: false,
    prompt:
      'Introduce yourself to someone at a networking event in about 30 seconds, and give them a reason to keep the conversation going.',
    intro:
      'A good introduction is short, specific and ends with an opening. Say who you are in plain words, mention what you’re working on, and finish with a question or a hook.',
    concepts: [
      'Say who you are in one plain sentence.',
      'Mention one thing you’re working on or curious about.',
      'End with a question that invites them to talk.',
    ],
    example:
      '“Hi, I’m Sam. I help small clinics cut no-shows with better reminders. I’m here to learn how other people handle scheduling. What brings you here tonight?”',
    framework: 'Who you are → What you’re working on → A question',
    nextId: 'a-clear-request',
  },
  {
    // Read & explain: the prompt is built from a real reading (lib/briefings.ts); practiced at /explain
    id: 'read-and-explain',
    hidden: true,
    title: 'Read & explain',
    category: 'Explaining Complex Topics',
    level: 'Intermediate',
    seconds: 120,
    free: true,
    prompt: 'Explain the topic you just read, without notes, to the listener you were given.',
    intro:
      'Read a real article for five minutes, then explain it from memory. It trains you to understand fast, find the main idea, and make it clear under time pressure.',
    concepts: [
      'Open with what it is, in one sentence.',
      'Give the two or three ideas that matter most, in a logical order.',
      'Use one example or analogy, and end with why it matters.',
    ],
    example:
      '“Survivorship bias is when we only look at the winners and forget the ones that failed. For example…”',
    framework: 'What it is → How it works → Why it matters',
    nextId: 'read-and-explain',
  },
  {
    // The user's own questions (typed in, from a job posting, or a follow-up); the prompt comes from CustomQuestion
    id: 'your-question',
    hidden: true,
    title: 'Your question',
    category: 'Job Interviews',
    level: 'Intermediate',
    seconds: 120,
    free: false,
    prompt: 'Answer the question you added.',
    intro:
      'Answer it the way you would in the interview: lead with your point, back it with one real example, and say what happened.',
    concepts: [
      'Answer the question in your first sentence.',
      'Use one real example and say what you did, not only what the team did.',
      'End with the result and why it matters for this role.',
    ],
    example:
      '“Yes, and here is a recent example. In my last role I [what you did], and as a result [what changed].”',
    framework: 'Point → Example → Result',
    nextId: 'your-question',
  },
];
/** Exercises shown in lists (practice page, suggestions, landing page). */
export const listedExercises = exercises.filter((e) => !e.hidden);
export const CUSTOM_EXERCISE_ID = 'your-question';
export const getExercise = (id: string) => exercises.find((e) => e.id === id);
