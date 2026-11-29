/* Kawe — landing page interactions */
(function () {
  'use strict';
  const { h, qs, qsa, icon } = window.Kawe;

  /* seamless marquees */
  qsa('.marquee').forEach((row) => {
    row.innerHTML += row.innerHTML;
  });

  /* how-it-works steps */
  const steps = [
    {
      label: 'Step 01',
      title: 'Upload or describe anything.',
      copy: 'Drag in lecture notes, a PDF, or just paste a topic. Kawe reads it in your browser and keeps the source on your device.',
      points: ['No account or credit card', 'Images too — Kawe can read them', 'Study in your native language'],
      visual: `<div class="vis-upload"><span class="up-icon">${icon('cloud-arrow-up')}</span><b>Drop anything</b><small>Txt · MD · PDF · DOCX · paste · describe</small></div>`
    },
    {
      label: 'Step 02',
      title: 'A complete kit appears.',
      copy: 'Concepts, key terms, questions, flashcards, a study guide and an audio script — generated from your material, all in one place.',
      points: ['Questions matched to your course', 'Editable study guide', 'Reviews scheduled automatically'],
      visual: `<div><div class="vis-file"><span class="f-ico">PDF</span> Lecture 04 — Respiration.pdf</div>
        <div class="vis-file"><span class="f-ico">TXT</span> My class notes.txt</div>
        <div class="vis-tool-grid"><div class="vis-tool"><span>${icon('brain')}</span>Smart Study</div><div class="vis-tool"><span>${icon('layer-group')}</span>Flashcards</div><div class="vis-tool"><span>${icon('book-open')}</span>Study guide</div><div class="vis-tool"><span>${icon('stopwatch')}</span>Practice test</div></div></div>`
    },
    {
      label: 'Step 03',
      title: 'Think your way to mastery.',
      copy: 'Kawe asks questions instead of giving answers. Struggle is welcome — hints nudge your reasoning without giving the game away.',
      points: ['Multiple choice, short answer, true/false', 'Adaptive difficulty and focus', 'Instant explanations after each answer'],
      visual: `<div class="vis-quiz">Which statement best explains the main idea?
        <div class="opt">A detail copied from the wrong topic.</div>
        <div class="opt on">${icon('check')} The idea that connects the key concepts.</div>
        <div class="opt">An unrelated but plausible claim.</div></div>`
    },
    {
      label: 'Step 04',
      title: 'Walk in knowing what you know.',
      copy: 'Mastery is tracked per topic and updated after every answer. Your weak spots stay in rotation until they are genuinely strong.',
      points: ['Per-topic mastery bars', 'Streaks and study history', 'Review exactly what you missed'],
      visual: `<div class="vis-mastery"><div><span>Mitochondria <b>82%</b></span><div class="bar"><i style="width:82%"></i></div></div>
        <div><span>DNA replication <b>61%</b></span><div class="bar"><i style="width:61%"></i></div></div>
        <div><span>Cell division <b>44%</b></span><div class="bar"><i style="width:44%"></i></div></div></div>`
    }
  ];

  let activeStep = 0;
  let stepTimer = null;
  function renderStep(index) {
    activeStep = index;
    const step = steps[index];
    qsa('.step-tab').forEach((tab) => tab.classList.toggle('on', Number(tab.dataset.step) === index));
    const visual = qs('#stepVisual');
    const copy = qs('#stepCopy');
    if (!visual || !copy) return;
    visual.style.opacity = '0';
    copy.style.opacity = '0';
    setTimeout(() => {
      visual.innerHTML = step.visual;
      copy.innerHTML = `<span class="eyebrow">${h(step.label)}</span><h3>${h(step.title)}</h3><p>${h(step.copy)}</p>
        <ul>${step.points.map((p) => `<li>${h(p)}</li>`).join('')}</ul>`;
      visual.style.opacity = '1';
      copy.style.opacity = '1';
    }, 140);
  }
  qsa('.step-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      renderStep(Number(tab.dataset.step));
      restartStepTimer();
    });
  });
  function restartStepTimer() {
    clearInterval(stepTimer);
    stepTimer = setInterval(() => renderStep((activeStep + 1) % steps.length), 7000);
  }
  if (qs('#steps')) restartStepTimer();

  /* tools reel */
  const tools = {
    smart: { icon: icon('brain'), title: 'Smart Study', text: 'Kawe asks questions about your material instead of handing you answers. Get a hint, think it through, then see the reasoning.', demo: `<div class="demo-card">“Which statement best explains the main idea?”<br><br>${icon('lightbulb')} Hint: look at the sentence where the key term is defined.</div>` },
    guide: { icon: icon('book-open'), title: 'Study Guide', text: 'A clean, organised summary of everything you need to know — generated from your own notes and editable before you use it.', demo: `<div class="demo-line"></div><div class="demo-line mid"></div><div class="demo-card" style="margin-top:14px">1. Overview &nbsp; 2. Key terms &nbsp; 3. Mechanisms &nbsp; 4. Exam focus</div>` },
    cards: { icon: icon('layer-group'), title: 'Flashcards', text: 'Key terms and concepts pulled from your content, scheduled with spaced repetition so you review at exactly the right time.', demo: `<div class="demo-cards"><div class="demo-card"><b>What is ATP?</b><br><span class="muted">The cell's energy currency.</span></div><div class="demo-card"><b>Where is it made?</b><br><span class="muted">Mostly in mitochondria.</span></div></div>` },
    summary: { icon: icon('scissors'), title: 'Summaries', text: 'Concise, structured key points from any material — focused on what matters for your exam, not on filler.', demo: `<div class="demo-card">• Mitochondria produce most cellular ATP.<br>• The inner membrane's folds increase surface area.<br>• Mutations in mitochondrial DNA affect energy-demanding tissues.</div>` },
    test: { icon: icon('stopwatch'), title: 'Practice Tests', text: 'Simulate the real exam with timed tests generated from your own material. Know before you go.', demo: `<div class="row gap-8" style="justify-content:space-between"><span class="chip">10 questions</span><span class="test-timer" style="font-size:20px;font-weight:850">09:42</span></div><div class="demo-line" style="margin-top:16px"></div><div class="demo-line short"></div>` },
    games: { icon: icon('dice'), title: 'Games', text: 'Matching and guess-the-term games turn review into something you actually want to do. Still active recall — just more fun.', demo: `<div class="demo-cards"><div class="demo-card">Mitochondria</div><div class="demo-card">Produces most ATP</div><div class="demo-card">Ribosome</div><div class="demo-card">Assembles proteins</div></div>` },
    audio: { icon: icon('headphones'), title: 'Audio session', text: 'Turn your notes into a guided listening session. Kawe asks, pauses, and recaps — perfect on a commute or a walk.', demo: `<div class="demo-card">${icon('headphones')} “Pause here. Can you explain the role of the inner membrane in your own words?”</div><div class="bar" style="margin-top:16px"><i style="width:38%"></i></div>` },
    progress: { icon: icon('chart-line'), title: 'Progress', text: 'Real-time visibility into what you know and what you do not. Mastery, streaks, accuracy and question history in one view.', demo: `<div class="row gap-16"><div class="demo-card" style="text-align:center"><b style="font-size:24px;color:var(--brand)">68%</b><br><span class="muted">mastered</span></div><div class="demo-card" style="text-align:center"><b style="font-size:24px;color:var(--brand)">7</b><br><span class="muted">day streak</span></div></div>` }
  };
  const toolKeys = Object.keys(tools);
  let activeTool = 0;
  let toolTimer = null;
  function renderTool(key) {
    activeTool = toolKeys.indexOf(key);
    const tool = tools[key];
    qsa('.tool-btn').forEach((btn) => btn.classList.toggle('on', btn.dataset.tool === key));
    qsa('.tool-btn .fill').forEach((fill) => { fill.style.animation = 'none'; void fill.offsetWidth; fill.style.animation = ''; });
    const stage = qs('#toolStage');
    if (!stage) return;
    stage.innerHTML = `<span class="stage-ico">${tool.icon}</span><h3>${h(tool.title)}</h3><p>${h(tool.text)}</p><div class="tool-demo">${tool.demo}</div>`;
  }
  qsa('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => { renderTool(btn.dataset.tool); restartToolTimer(); });
  });
  const reel = qs('#reel');
  function restartToolTimer() {
    clearInterval(toolTimer);
    toolTimer = setInterval(() => renderTool(toolKeys[(activeTool + 1) % toolKeys.length]), 6000);
  }
  if (reel) {
    restartToolTimer();
    reel.addEventListener('mouseenter', () => reel.classList.add('is-paused'));
    reel.addEventListener('mouseleave', () => reel.classList.remove('is-paused'));
  }

  /* 28-day heat preview */
  const heat = qs('#heatPreview');
  if (heat) {
    heat.innerHTML = Array.from({ length: 28 }, (_, i) => {
      const level = (i * 7 + (i % 5) * 3) % 7;
      const cls = level > 4 ? 'l3' : level > 2 ? 'l2' : level > 1 ? 'l1' : '';
      return `<i class="${cls}" title="Day ${28 - i}"></i>`;
    }).join('');
  }

  /* hero recall card — a flip that answers a person's action */
  const recall = qs('#recallCard');
  const recallFront = recall ? qs('.recall-front', recall) : null;
  const recallBack = recall ? qs('.recall-back', recall) : null;
  qsa('.recall-flip').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!recall) return;
      const flipped = recall.classList.toggle('flipped');
      if (recallFront) {
        recallFront.inert = flipped;
        recallFront.setAttribute('aria-hidden', String(flipped));
      }
      if (recallBack) {
        recallBack.inert = !flipped;
        recallBack.setAttribute('aria-hidden', String(!flipped));
      }
    });
  });

  /* faq chevrons are icons, not glyphs */
  qsa('.faq summary').forEach((summary) => {
    summary.insertAdjacentHTML('beforeend', '<i class="fa-solid fa-chevron-down faq-chevron" aria-hidden="true"></i>');
  });

  /* subtle typing effect in hero, then settle on full question */
  const typed = qs('#typedQuestion');
  if (typed) {
    const full = typed.textContent.trim();
    typed.textContent = '';
    typed.classList.add('typing');
    let i = 0;
    const timer = setInterval(() => {
      typed.textContent = full.slice(0, i += 2);
      if (i >= full.length) {
        clearInterval(timer);
        typed.textContent = full;
        typed.classList.remove('typing');
      }
    }, 18);
  }
})();
