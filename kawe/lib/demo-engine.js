/**
 * Kawe offline generator.
 * Produces genuinely usable study material from pasted/uploaded text without any API.
 * Also used as a graceful fallback whenever Groq is unavailable.
 */
'use strict';

const STOP = new Set(`a an and are as at be been but by can did do does for from had has have how i if in into is it its its may more most must not of on or our out over so than that the their them then there these they this those to under upon us was we were what when where which who why will with would you your`.split(/\s+/));

function clean(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}
function sentences(text) {
  return clean(text)
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(-])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 28 && s.length <= 320);
}
function words(text) {
  return (String(text || '').toLowerCase().match(/[a-z][a-z'-]{2,}/g) || []).filter((w) => !STOP.has(w));
}
function titleCase(text) {
  return clean(text).replace(/\b[a-z]/g, (c) => c.toUpperCase());
}
function shuffle(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function unique(list) {
  return [...new Set(list.map((x) => clean(x)).filter(Boolean))];
}
function pickKeywords(text, count = 8) {
  const freq = new Map();
  for (const w of words(text)) freq.set(w, (freq.get(w) || 0) + 1);
  return [...freq.entries()]
    .filter(([w, n]) => n >= 2 || w.length > 7)
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, count)
    .map(([w]) => w);
}
function scoreSentences(sents, keywords) {
  const set = new Set(keywords);
  return sents
    .map((sentence, index) => {
      const hits = words(sentence).filter((w) => set.has(w)).length;
      const position = index < 3 ? 1.2 : index > sents.length - 3 ? 0.6 : 0;
      return { sentence, index, score: hits + position };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.sentence);
}
function fallbackSentence(text, keyword) {
  const found = sentences(text).find((s) => s.toLowerCase().includes(keyword.toLowerCase()));
  return found || `${titleCase(keyword)} is an important concept in this material.`;
}
function clip(text, max = 240) {
  const t = clean(text);
  return t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, '') + '…';
}
function normalize(text) {
  return clean(text).toLowerCase().replace(/[^a-z0-9 ]/g, '');
}
function overlap(a, b) {
  const aa = new Set(words(a));
  const bb = new Set(words(b));
  if (!bb.size) return 0;
  let hits = 0;
  for (const w of bb) if (aa.has(w)) hits += 1;
  return hits / bb.size;
}

/* --------------------------------------------------------------- builders */
function buildTopics(text, keywords) {
  return keywords.slice(0, 7).map((kw) => ({
    name: titleCase(kw),
    summary: clip(fallbackSentence(text, kw), 200)
  }));
}

function buildTerms(text, keywords) {
  const terms = [];
  for (const kw of keywords.slice(0, 14)) {
    const sentence = fallbackSentence(text, kw);
    const match = sentence.match(new RegExp(`^(.{0,160}?(${kw}[^.]{0,160}))`, 'i'));
    const definition = clip(match ? match[2] : sentence, 220);
    terms.push({ term: titleCase(kw), definition });
  }
  return terms.length ? terms : [{ term: 'Key idea', definition: clip(sentences(text)[0] || text, 220) || 'Add more material to generate key terms.' }];
}

function buildFlashcards(text, keywords, topics) {
  const cards = [];
  for (const term of buildTerms(text, keywords)) {
    cards.push({
      front: `What is ${term.term}?`,
      back: term.definition,
      topic: term.term
    });
  }
  for (const topic of topics.slice(0, 5)) {
    cards.push({
      front: `Explain the main idea of ${topic.name}.`,
      back: topic.summary,
      topic: topic.name
    });
  }
  return shuffle(cards).slice(0, 18);
}

function buildQuestions(text, keywords, topics) {
  const sents = sentences(text);
  const best = scoreSentences(sents, keywords);
  const pool = best.length >= 4 ? best : [clean(text).slice(0, 280)];
  const questions = [];
  const topicNames = topics.length ? topics.map((t) => t.name) : ['Core concepts'];

  // Retrieval questions: choose the supported statement.
  for (let i = 0; i < Math.min(7, pool.length); i += 1) {
    const correct = pool[i];
    const distractors = shuffle(pool.filter((s) => normalize(s) !== normalize(correct))).slice(0, 3);
    if (distractors.length < 2) break;
    questions.push({
      id: `q${questions.length + 1}`,
      type: 'multiple-choice',
      topic: topicNames[i % topicNames.length],
      difficulty: i < 3 ? 'easy' : i < 6 ? 'medium' : 'hard',
      prompt: 'Which statement is supported by your study material?',
      options: shuffle([correct, ...distractors]).map((s) => clip(s, 200)),
      answer: clip(correct, 200),
      explanation: `This restates a key idea from your material: “${clip(correct, 150)}”`
    });
  }

  // Fill-in questions using a keyword removed from a sentence.
  for (let i = 0; i < Math.min(5, keywords.length); i += 1) {
    const kw = keywords[i];
    const sentence = fallbackSentence(text, kw);
    const pattern = new RegExp(`\\b${kw}\\b`, 'i');
    if (!pattern.test(sentence)) continue;
    const cloze = sentence.replace(pattern, '_____');
    questions.push({
      id: `q${questions.length + 1}`,
      type: 'short-answer',
      topic: titleCase(kw),
      difficulty: i % 2 ? 'medium' : 'easy',
      prompt: `Complete the idea from your notes: “${clip(cloze, 200)}”`,
      options: null,
      answer: kw,
      explanation: `The missing term is ${kw}. Re-read the original sentence in your notes to see it in context.`
    });
  }

  // True / false with one swapped keyword.
  for (let i = 0; i < Math.min(4, keywords.length); i += 1) {
    const sentence = pool[i % pool.length];
    let altered = sentence;
    const swapFrom = keywords[(i + 3) % keywords.length];
    const swapTo = keywords[(i + 5) % keywords.length];
    if (swapFrom && swapTo && swapFrom !== swapTo && new RegExp(`\\b${swapFrom}\\b`, 'i').test(sentence)) {
      altered = sentence.replace(new RegExp(`\\b${swapFrom}\\b`, 'i'), swapTo);
    } else {
      altered = sentence.replace(/\b(is|are)\b/i, (m) => (m.toLowerCase() === 'is' ? 'is not' : 'are not'));
    }
    questions.push({
      id: `q${questions.length + 1}`,
      type: 'true-false',
      topic: topicNames[i % topicNames.length],
      difficulty: 'medium',
      prompt: `True or false: ${clip(altered, 220)}`,
      options: ['True', 'False'],
      answer: normalize(altered) === normalize(sentence) ? 'True' : 'False',
      explanation: normalize(altered) === normalize(sentence)
        ? 'This matches your material exactly.'
        : `The correct idea from your notes is: “${clip(sentence, 150)}”`
    });
  }

  return shuffle(questions).slice(0, 18).map((q, i) => ({ ...q, id: `q${i + 1}` }));
}

function buildGuide(text, topics, terms, keywords) {
  const sections = topics.slice(0, 6).map((topic) => ({
    heading: topic.name,
    body: `${topic.summary} Key vocabulary: ${terms.filter((t) => t.term.toLowerCase().includes(topic.name.toLowerCase().split(' ')[0])).slice(0, 3).map((t) => t.term).join(', ') || topic.name}.`
  }));
  if (!sections.length) {
    sections.push({ heading: 'Overview', body: clip(text, 500) || 'Add study material to build a guide.' });
  }
  return sections;
}

function buildPodcast(topics, terms) {
  const segments = [
    { speaker: 'Host', text: `Welcome to your Kawe audio session. Today we are covering ${topics.slice(0, 3).map((t) => t.name).join(', ') || 'your material'}. Try to answer aloud before we continue.` },
    { speaker: 'Host', text: `First question: ${topics[0] ? `what do you already know about ${topics[0].name}?` : 'what is the main idea of your notes?'} Pause the audio and think it through.` },
    { speaker: 'Co-host', text: `Here is a clue from your material: ${clip(topics[0]?.summary || '', 180)}` }
  ];
  for (const term of terms.slice(0, 3)) {
    segments.push({ speaker: 'Host', text: `Key term: ${term.term}. ${clip(term.definition, 180)} Can you explain that back in your own words?` });
  }
  segments.push({ speaker: 'Co-host', text: 'Quick recap time. Name the three most important ideas without looking at your notes.' });
  segments.push({ speaker: 'Host', text: 'Nice work. Anything you could not recall is exactly what to review next in Smart Study.' });
  return segments;
}

/* ------------------------------------------------------------------ tasks */
function generateKit(payload) {
  const text = clean(payload.material || payload.text || payload.sourceText || '');
  const keywords = pickKeywords(text, 10);
  const topics = buildTopics(text, keywords);
  const terms = buildTerms(text, keywords);
  const questions = buildQuestions(text, keywords, topics);
  const guide = buildGuide(text, topics, terms, keywords);
  const summary = topics.length
    ? topics.slice(0, 5).map((t) => `${t.name}: ${t.summary}`).join(' ')
    : clip(text, 600) || 'Add study material to build a summary.';

  return {
    title: titleCase(payload.focus || payload.title || topics[0]?.name || 'My Study Kit'),
    subject: titleCase(payload.subject || topics[0]?.name || 'General studies'),
    topics: topics.length ? topics : [{ name: 'Core concepts', summary: clip(text, 200) || 'Describe your topic to get started.' }],
    keyTerms: terms,
    studyGuide: guide,
    flashcards: buildFlashcards(text, keywords, topics),
    questions: questions.length ? questions : [{
      id: 'q1', type: 'short-answer', topic: 'Core concepts', difficulty: 'easy',
      prompt: 'What is the main idea of your study material?', options: null,
      answer: clip(text, 160) || 'Describe your topic.', explanation: 'Use your own notes to explain the central idea.'
    }],
    summary,
    podcastScript: buildPodcast(topics, terms)
  };
}

function generateQuestion(payload) {
  const questions = payload.questions || [];
  if (!questions.length) return generateKit(payload).questions[0];
  const weak = new Set(payload.weakTopics || []);
  const mastery = payload.mastery || {};
  const recent = new Set((payload.recentQuestions || []).map((q) => normalize(q)));
  const scored = questions
    .filter((q) => !recent.has(normalize(q.prompt)))
    .map((q, i) => ({
      q,
      weight: (weak.has(q.topic) ? 4 : 0) + (1 - (mastery[q.topic] ?? 0.5)) * 3 + Math.random() + i * 0.001
    }));
  const list = scored.length ? scored : questions.map((q) => ({ q, weight: 1 }));
  list.sort((a, b) => b.weight - a.weight);
  return list[0].q;
}

function generateFeedback(payload) {
  const expected = clean(payload.expected || '');
  const answer = clean(payload.answer || '');
  const type = payload.type || 'short-answer';
  let correct = false;
  let score = 0;

  if (type === 'multiple-choice' || type === 'true-false') {
    const a = normalize(answer);
    const e = normalize(expected);
    correct = Boolean(a) && (a === e || e.includes(a) && a.length > 1 || /^[abcd]$/.test(a) && e.startsWith(a));
    score = correct ? 1 : 0;
  } else {
    const ratio = overlap(answer, expected);
    score = Math.max(0, Math.min(1, ratio));
    correct = score >= 0.45 || (answer.length > 12 && expected.toLowerCase().includes(answer.toLowerCase()));
  }

  return {
    correct,
    score: Number(score.toFixed(2)),
    feedback: correct
      ? 'Yes — that captures the idea well.'
      : 'Not quite. Use the explanation as a nudge, then try saying it in your own words.',
    explanation: payload.explanation
      ? clean(payload.explanation)
      : `The key idea is: ${clip(expected, 220) || 'review this section of your notes.'}`
  };
}

function generateHint(payload) {
  const topic = payload.topic || 'this topic';
  const n = Number(payload.hintNumber || 1);
  const hints = [
    `Look back at your notes on ${topic}. Which sentence states the relationship directly?`,
    `Break the question into two parts: what is being asked, and which detail from ${topic} answers it?`,
    `Try explaining ${topic} to a friend in one sentence without using the key term.`
  ];
  return { hint: hints[(n - 1) % hints.length], followUp: `What part are you least sure about: the term, the mechanism, or the example?` };
}

function generateTest(payload) {
  const pool = payload.questions || generateKit(payload).questions;
  const count = Math.min(Number(payload.count || 10), pool.length);
  return { questions: shuffle(pool).slice(0, count).map((q, i) => ({ ...q, id: `t${i + 1}` })) };
}

function generateGame(payload) {
  const cards = payload.flashcards && payload.flashcards.length
    ? payload.flashcards
    : generateKit(payload).flashcards;
  const pairs = shuffle(cards).slice(0, 8).map((c) => ({ term: c.front, definition: c.back }));
  const clues = shuffle(cards).slice(0, 6).map((c) => ({
    clue: c.back.length > 110 ? clip(c.back, 100) + '…' : c.back,
    answer: c.front.replace(/^What is /i, '').replace(/\?$/, '')
  }));
  return { pairs, clues };
}

function generatePodcast(payload) {
  if (payload.podcastScript?.length) return { segments: payload.podcastScript };
  const kit = generateKit(payload);
  return { segments: buildPodcast(kit.topics, kit.keyTerms) };
}

function generateSocratic(payload) {
  const topic = String(payload.focus || payload.topic || 'this topic').trim();
  const message = String(payload.message || '').trim();
  const material = String(payload.material || '').replace(/\s+/g, ' ').trim();
  const first = material ? material.split(/[.!?]\s+/)[0].replace(/[.\s]+$/, '').slice(0, 200) : '';
  const evidence = first ? `Your material puts it this way: "${first}."` : `Start from the definition of ${topic} in your notes.`;
  const seed = (message + topic + first).split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const replies = [
    `Let's break this down. The question is really asking what ${topic} is and what it does. ${evidence} Read that as three pieces: the name, the job, and the result. Put together, the idea is simpler than it looks. Can you say the "job" part in your own words?`,
    `That question is asking you to connect a term to its role. ${evidence} So the short version is: the term names the idea, and the rest of the sentence tells you why it matters. Try linking that to one example from your notes — which part of the example shows the role?`,
    `Here's the idea in plain language. ${evidence} In other words, the detail is there to explain the main job, not to be memorised on its own. Once you see the job, the rest follows. Does that make the purpose clearer?`,
    `You are not meant to guess here — the material gives you the answer in pieces. ${evidence} First comes the definition, then the explanation of how it works. Put those two together and you have the main idea. Which piece would you lead with if you had to teach it?`,
    `Think of it like this: ${topic} has one core job, and every detail in your notes supports that job. ${evidence} That is the part worth holding onto. If that job were removed, which detail in your notes would stop making sense?`
  ];
  return { reply: replies[seed % replies.length] };
}

function generateOCR() {
  return {
    text: '',
    notice: 'Image transcription is unavailable right now. Paste the text instead.'
  };
}

function generate(task, payload = {}) {
  switch (task) {
    case 'kit': return generateKit(payload);
    case 'question': return generateQuestion(payload);
    case 'feedback': return generateFeedback(payload);
    case 'hint': return generateHint(payload);
    case 'test': return generateTest(payload);
    case 'game': return generateGame(payload);
    case 'podcast': return generatePodcast(payload);
    case 'socratic': return generateSocratic(payload);
    case 'ocr': return generateOCR();
    default: return { notice: 'Unknown task.' };
  }
}

module.exports = { generate, sentences, pickKeywords };
