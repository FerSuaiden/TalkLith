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
    example: '“Yes, and here is a recent example. In my last role I [what you did], and as a result [what changed].”',
    framework: 'Point → Example → Result',
    nextId: 'your-question',
  },
];
/** Exercises shown in lists (practice page, suggestions, landing page). */
export const listedExercises = exercises.filter((e) => !e.hidden);
export const CUSTOM_EXERCISE_ID = 'your-question';
export const getExercise = (id: string) => exercises.find((e) => e.id === id);
