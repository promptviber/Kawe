/* Kawe — study application */
(function () {
  'use strict';

  const K = window.Kawe;
  const { h, qs, qsa, uid, clamp, icon, toast, api, health, openModal, confirmDialog,
    timeAgo, todayKey, download, copy, speak, stopSpeaking, isSpeaking } = K;

  const STORE = 'kawe:state:v1';
  const KIT_VIEWS = ['overview', 'study', 'flashcards', 'guide', 'summary', 'test', 'games', 'sources'];
  const VIEWS = ['dashboard', 'create', 'library', 'history', 'progress', 'settings', ...KIT_VIEWS];

  let state = loadState();
  let ui = {
    view: 'dashboard', kitId: state.activeKitId, tool: 'guide',
    uploads: [], draft: { pasteText: '', focus: '', language: state.settings.language, difficulty: state.settings.difficulty },
    generating: false, session: null, flash: null,
    test: null, game: null, historyFilter: 'all', timer: null
  };

  /* ------------------------------------------------------------ samples */
  function q(id, type, topic, difficulty, prompt, options, answer, explanation) {
    return { id, type, topic, difficulty, prompt, options, answer, explanation };
  }
  function fc(front, back, topic) { return { front, back, topic }; }

  const SAMPLES = {
    bio: {
      title: 'Cell Biology Fundamentals', subject: 'Biology',
      material: `Cells are the basic units of life. Mitochondria are organelles that produce most of the cell's ATP through oxidative phosphorylation, which is why they are called the powerhouse of the cell. The inner mitochondrial membrane is folded into cristae, increasing the surface area available for energy production. DNA replication is semiconservative: each new DNA molecule contains one original strand and one newly synthesised strand. The enzyme helicase unwinds the double helix, while DNA polymerase adds complementary nucleotides. The cell membrane is a phospholipid bilayer with embedded proteins that regulate what enters and leaves the cell. Mitosis produces two genetically identical daughter cells through prophase, metaphase, anaphase and telophase. Ribosomes translate messenger RNA into proteins by reading codons and assembling amino acids in the correct order.`,
      topics: [
        ['Mitochondria', 'Organelles that produce most cellular ATP using their folded inner membrane.'],
        ['DNA replication', 'Semiconservative copying of DNA using helicase and DNA polymerase.'],
        ['Cell membrane', 'A phospholipid bilayer with proteins that controls transport.'],
        ['Cell division', 'Mitosis creates two genetically identical daughter cells.'],
        ['Protein synthesis', 'Ribosomes translate mRNA codons into amino acid chains.']
      ],
      terms: [
        ['ATP', 'The main energy currency used by cells.'],
        ['Cristae', 'Folds of the inner mitochondrial membrane that increase surface area.'],
        ['Oxidative phosphorylation', 'The process in mitochondria that produces most ATP.'],
        ['Semiconservative replication', 'Each new DNA molecule keeps one original strand.'],
        ['Helicase', 'The enzyme that unwinds the DNA double helix.'],
        ['DNA polymerase', 'The enzyme that adds complementary nucleotides to a new strand.'],
        ['Phospholipid bilayer', 'The two-layered structure that forms the basis of the cell membrane.'],
        ['Mitosis', 'Division that produces two genetically identical daughter cells.'],
        ['Ribosome', 'The structure that translates mRNA into a chain of amino acids.'],
        ['Codon', 'A three-base sequence of mRNA that specifies an amino acid.']
      ],
      cards: [
        fc('What molecule is the cell’s main energy currency?', 'ATP.', 'Mitochondria'),
        fc('Why are mitochondria called the powerhouse of the cell?', 'They produce most of the cell’s ATP by oxidative phosphorylation.', 'Mitochondria'),
        fc('What are cristae?', 'Folds in the inner mitochondrial membrane that increase surface area.', 'Mitochondria'),
        fc('What does helicase do?', 'It unwinds the DNA double helix during replication.', 'DNA replication'),
        fc('What does DNA polymerase do?', 'It adds complementary nucleotides to the growing DNA strand.', 'DNA replication'),
        fc('What does semiconservative mean?', 'Each new DNA molecule has one original and one new strand.', 'DNA replication'),
        fc('What forms the basis of the cell membrane?', 'A phospholipid bilayer with embedded proteins.', 'Cell membrane'),
        fc('Which membrane proteins help control transport?', 'Embedded transport proteins that regulate what enters and leaves.', 'Cell membrane'),
        fc('How many daughter cells does mitosis produce?', 'Two genetically identical daughter cells.', 'Cell division'),
        fc('List the four stages of mitosis in order.', 'Prophase, metaphase, anaphase, telophase.', 'Cell division'),
        fc('What does a ribosome do?', 'It translates mRNA codons into a chain of amino acids.', 'Protein synthesis'),
        fc('What is a codon?', 'A three-base mRNA sequence coding for one amino acid.', 'Protein synthesis')
      ],
      questions: [
        q('q1', 'multiple-choice', 'Mitochondria', 'easy', 'Why are mitochondria called the powerhouse of the cell?', ['They store the cell’s genetic information', 'They produce most of the cell’s ATP', 'They control what enters the cell', 'They assemble proteins'], 'They produce most of the cell’s ATP', 'Most ATP is made in mitochondria by oxidative phosphorylation.'),
        q('q2', 'short-answer', 'Mitochondria', 'medium', 'How does the structure of the inner mitochondrial membrane help its function?', null, 'Cristae increase surface area for ATP production', 'Folds called cristae increase the membrane area available for the reactions that make ATP.'),
        q('q3', 'true-false', 'DNA replication', 'easy', 'DNA replication is conservative: the original double helix stays completely intact.', ['True', 'False'], 'False', 'Replication is semiconservative — each new molecule contains one old and one new strand.'),
        q('q4', 'short-answer', 'DNA replication', 'medium', 'What is the role of helicase in DNA replication?', null, 'It unwinds the double helix', 'Helicase separates the two strands so each can serve as a template.'),
        q('q5', 'multiple-choice', 'DNA replication', 'medium', 'Which enzyme adds complementary nucleotides to a new DNA strand?', ['Helicase', 'DNA polymerase', 'Ribosome', 'ATP synthase'], 'DNA polymerase', 'DNA polymerase builds the new strand by matching complementary bases.'),
        q('q6', 'multiple-choice', 'Cell membrane', 'easy', 'What is the basic structure of the cell membrane?', ['A single protein layer', 'A phospholipid bilayer', 'A cellulose wall', 'A double DNA helix'], 'A phospholipid bilayer', 'Two layers of phospholipids with embedded proteins form the membrane.'),
        q('q7', 'short-answer', 'Cell membrane', 'hard', 'Why is the phospholipid bilayer selectively permeable?', null, 'Hydrophobic core blocks polar molecules while proteins allow specific passage', 'The hydrophobic interior blocks many polar substances, while transport proteins permit selected molecules to cross.'),
        q('q8', 'true-false', 'Cell division', 'easy', 'Mitosis produces two genetically identical daughter cells.', ['True', 'False'], 'True', 'Mitosis creates two genetically identical daughter cells.'),
        q('q9', 'short-answer', 'Cell division', 'medium', 'Put these stages in order: anaphase, prophase, telophase, metaphase.', null, 'Prophase, metaphase, anaphase, telophase', 'The correct sequence is prophase, metaphase, anaphase, then telophase.'),
        q('q10', 'multiple-choice', 'Protein synthesis', 'medium', 'What does a ribosome read during translation?', ['DNA codons', 'mRNA codons', 'Lipids', 'ATP molecules'], 'mRNA codons', 'Ribosomes read mRNA codons and assemble the matching amino acids.'),
        q('q11', 'short-answer', 'Protein synthesis', 'hard', 'Explain how a codon relates to an amino acid.', null, 'A three-base mRNA sequence specifies one amino acid', 'Each codon is a three-base mRNA sequence that corresponds to a particular amino acid.'),
        q('q12', 'true-false', 'Mitochondria', 'medium', 'Cristae reduce the surface area of the inner mitochondrial membrane.', ['True', 'False'], 'False', 'Cristae increase surface area, allowing more ATP-producing reactions.'),
      ]
    },
    anatomy: {
      title: 'Human Anatomy Essentials', subject: 'Anatomy',
      material: `Bone is a living tissue. Compact bone forms the dense outer shell, while spongy bone inside is lighter and houses marrow. The periosteum is a fibrous membrane that covers bone and supplies blood and nerves. Osteoblasts build new bone matrix and osteoclasts resorb it, so bone is constantly remodelled. Skeletal muscle contracts when actin and myosin filaments slide past each other inside the sarcomere. A nerve signal releases acetylcholine at the neuromuscular junction, calcium binds troponin to expose binding sites on actin, and ATP lets myosin heads detach and reset. The heart has four chambers. Blood returns to the right atrium, passes the tricuspid valve to the right ventricle, goes through the pulmonary valve to the lungs, returns to the left atrium, crosses the mitral valve to the left ventricle and leaves through the aortic valve. The SA node in the right atrium is the natural pacemaker. The nervous system is split into the central nervous system, the brain and spinal cord, and the peripheral nervous system. In a neuron, dendrites receive signals and the axon carries them away from the cell body. The sympathetic division prepares the body for fight or flight, while the parasympathetic division supports rest and digestion.`,
      topics: [
        ['Bone structure', 'Compact and spongy bone, the periosteum, and the osteoblasts and osteoclasts that remodel bone.'],
        ['Muscle contraction', 'Sliding filaments in the sarcomere, triggered by acetylcholine and calcium and powered by ATP.'],
        ['Heart and circulation', 'Four chambers, four valves, the path of blood and the SA node pacemaker.'],
        ['Nervous system', 'CNS and PNS, neuron structure, and sympathetic versus parasympathetic control.']
      ],
      terms: [
        ['Periosteum', 'The fibrous membrane covering bone that supplies blood and nerves.'],
        ['Osteoblast', 'A cell that builds new bone matrix.'],
        ['Osteoclast', 'A cell that breaks down (resorbs) bone tissue.'],
        ['Sarcomere', 'The functional contractile unit of skeletal muscle.'],
        ['Neuromuscular junction', 'The synapse where a motor neuron signals a muscle fibre using acetylcholine.'],
        ['Mitral valve', 'The valve between the left atrium and left ventricle.'],
        ['SA node', 'The natural pacemaker of the heart, in the right atrium.'],
        ['Axon', 'The neuron fibre that carries signals away from the cell body.'],
        ['Sympathetic division', 'The autonomic branch that drives the fight-or-flight response.'],
        ['Parasympathetic division', 'The autonomic branch that supports rest and digestion.']
      ],
      cards: [
        fc('What do osteoblasts do?', 'They build new bone matrix.', 'Bone structure'),
        fc('What do osteoclasts do?', 'They break down (resorb) bone tissue.', 'Bone structure'),
        fc('Which bone tissue forms the dense outer shell?', 'Compact (cortical) bone.', 'Bone structure'),
        fc('What is the functional unit of muscle contraction?', 'The sarcomere.', 'Muscle contraction'),
        fc('Which ion binds troponin to start contraction?', 'Calcium (Ca²⁺).', 'Muscle contraction'),
        fc('Which neurotransmitter is released at the neuromuscular junction?', 'Acetylcholine.', 'Muscle contraction'),
        fc('Trace blood from the right atrium to the aorta.', 'Right atrium → tricuspid valve → right ventricle → pulmonary valve → lungs → left atrium → mitral valve → left ventricle → aortic valve → aorta.', 'Heart and circulation'),
        fc('What is the natural pacemaker of the heart?', 'The SA node, in the right atrium.', 'Heart and circulation'),
        fc('Which neuron part receives incoming signals?', 'Dendrites.', 'Nervous system'),
        fc('Which autonomic division prepares the body for fight or flight?', 'The sympathetic division.', 'Nervous system')
      ],
      questions: [
        q('q1', 'multiple-choice', 'Bone structure', 'easy', 'Which cells break down bone tissue?', ['Osteoblasts', 'Osteoclasts', 'Osteocytes', 'Chondrocytes'], 'Osteoclasts', 'Osteoclasts resorb bone, while osteoblasts build it.'),
        q('q2', 'true-false', 'Bone structure', 'easy', 'Spongy bone forms the dense outer shell of long bones.', ['True', 'False'], 'False', 'Compact bone forms the dense outer shell. Spongy bone is the lighter inner tissue that houses marrow.'),
        q('q3', 'short-answer', 'Bone structure', 'medium', 'What is the role of the periosteum?', null, 'A fibrous membrane covering bone that supplies blood and nerves', 'The periosteum covers the bone surface and provides blood vessels and nerves.'),
        q('q4', 'multiple-choice', 'Muscle contraction', 'medium', 'What causes the sarcomere to shorten during contraction?', ['The thick filaments shorten', 'Actin and myosin filaments slide past each other', 'The Z-discs dissolve', 'Myosin turns into actin'], 'Actin and myosin filaments slide past each other', 'In the sliding filament model the filaments keep their length and overlap more.'),
        q('q5', 'short-answer', 'Muscle contraction', 'medium', 'What role does calcium play in muscle contraction?', null, 'It binds troponin, exposing the myosin-binding sites on actin', 'Calcium binds troponin, which moves tropomyosin and exposes the binding sites on actin.'),
        q('q6', 'true-false', 'Muscle contraction', 'easy', 'ATP is needed for myosin heads to detach from actin.', ['True', 'False'], 'True', 'ATP binding releases the myosin head from actin and then resets it for the next cycle.'),
        q('q7', 'multiple-choice', 'Heart and circulation', 'easy', 'Which valve lies between the left atrium and left ventricle?', ['Tricuspid', 'Mitral', 'Pulmonary', 'Aortic'], 'Mitral', 'The mitral (bicuspid) valve separates the left atrium from the left ventricle.'),
        q('q8', 'short-answer', 'Heart and circulation', 'medium', 'Where does the normal heartbeat start?', null, 'The SA node in the right atrium', 'The sinoatrial node is the natural pacemaker and starts each normal heartbeat.'),
        q('q9', 'multiple-choice', 'Nervous system', 'easy', 'Which division slows the heart rate and promotes digestion?', ['Sympathetic', 'Parasympathetic', 'Somatic', 'Central'], 'Parasympathetic', 'The parasympathetic division supports rest and digestion.'),
        q('q10', 'true-false', 'Nervous system', 'medium', 'Dendrites carry signals away from the neuron cell body.', ['True', 'False'], 'False', 'Dendrites receive signals. The axon carries them away from the cell body.')
      ]
    },
    algebra: {
      title: 'Algebra Foundations', subject: 'Mathematics',
      material: `A linear equation has the form ax plus b equals c and graphs as a straight line. To solve it, isolate the variable using inverse operations while keeping both sides balanced. A function assigns exactly one output to each input; the set of inputs is the domain and the set of outputs is the range. Linear functions have a constant rate of change called the slope, calculated as rise over run. Inequalities compare expressions using signs such as less than or greater than; multiplying or dividing by a negative number reverses the inequality sign. A quadratic equation has the form ax squared plus bx plus c equals zero and may be solved by factoring, completing the square, or the quadratic formula. Its graph is a parabola whose vertex is the maximum or minimum point.`,
      topics: [
        ['Linear equations', 'Equations of the form ax + b = c solved with inverse operations.'],
        ['Functions', 'Each input has exactly one output; domain and range describe the sets.'],
        ['Slope', 'Constant rate of change, calculated as rise over run.'],
        ['Inequalities', 'Comparisons that reverse direction when multiplied by a negative.'],
        ['Quadratics', 'Parabolas described by ax² + bx + c = 0.']
      ],
      terms: [
        ['Variable', 'A symbol representing an unknown value.'],
        ['Coefficient', 'The number multiplying a variable.'],
        ['Slope', 'The rate of change of a line, rise over run.'],
        ['Domain', 'The set of allowed input values.'],
        ['Range', 'The set of possible output values.'],
        ['Inverse operation', 'An operation that undoes another, such as subtraction undoing addition.'],
        ['Inequality', 'A statement comparing expressions with <, >, ≤ or ≥.'],
        ['Quadratic', 'A polynomial of degree two whose graph is a parabola.'],
        ['Vertex', 'The maximum or minimum point of a parabola.'],
        ['Factoring', 'Rewriting an expression as a product of simpler factors.']
      ],
      cards: [
        fc('What is the form of a linear equation?', 'ax + b = c.', 'Linear equations'),
        fc('How do you solve a linear equation?', 'Use inverse operations to isolate the variable on one side.', 'Linear equations'),
        fc('What is a function?', 'A rule assigning exactly one output to each input.', 'Functions'),
        fc('Difference between domain and range?', 'Domain is the set of inputs; range is the set of outputs.', 'Functions'),
        fc('How is slope calculated?', 'Rise divided by run.', 'Slope'),
        fc('What happens when you multiply an inequality by a negative number?', 'The inequality sign reverses direction.', 'Inequalities'),
        fc('What is the graph of a quadratic called?', 'A parabola.', 'Quadratics'),
        fc('What is the vertex?', 'The maximum or minimum point of a parabola.', 'Quadratics'),
        fc('Name one way to solve a quadratic equation.', 'Factoring, completing the square, or the quadratic formula.', 'Quadratics'),
        fc('What is a coefficient?', 'The number multiplying a variable.', 'Linear equations')
      ],
      questions: [
        q('q1', 'multiple-choice', 'Linear equations', 'easy', 'Solve: 3x + 6 = 21. What is x?', ['3', '5', '7', '9'], '5', 'Subtract 6 to get 3x = 15, then divide by 3 to get x = 5.'),
        q('q2', 'short-answer', 'Linear equations', 'medium', 'What principle keeps both sides of an equation valid while you solve it?', null, 'Whatever you do to one side you must do to the other', 'Any operation applied to one side must also be applied to the other side.'),
        q('q3', 'true-false', 'Functions', 'easy', 'A relation can be a function even if one input has two different outputs.', ['True', 'False'], 'False', 'A function assigns exactly one output to every input.'),
        q('q4', 'multiple-choice', 'Functions', 'medium', 'Which set describes the possible inputs of a function?', ['Range', 'Domain', 'Vertex', 'Coefficient'], 'Domain', 'The domain is the set of input values.'),
        q('q5', 'short-answer', 'Slope', 'medium', 'How do you calculate the slope of a straight line?', null, 'Rise over run', 'Slope is the change in y divided by the change in x, often called rise over run.'),
        q('q6', 'true-false', 'Inequalities', 'medium', 'Multiplying an inequality by a negative number keeps the inequality sign the same.', ['True', 'False'], 'False', 'The sign must be reversed when multiplying or dividing by a negative number.'),
        q('q7', 'multiple-choice', 'Quadratics', 'easy', 'What shape is the graph of a quadratic function?', ['Line', 'Circle', 'Parabola', 'Hyperbola'], 'Parabola', 'A quadratic function graphs as a parabola.'),
        q('q8', 'short-answer', 'Quadratics', 'hard', 'Name two methods for solving a quadratic equation.', null, 'Factoring and the quadratic formula', 'Common methods include factoring, completing the square, and using the quadratic formula.'),
        q('q9', 'short-answer', 'Quadratics', 'medium', 'What is the vertex of a parabola?', null, 'The maximum or minimum point', 'The vertex is the turning point — the highest or lowest point of the parabola.'),
        q('q10', 'true-false', 'Linear equations', 'easy', 'A linear equation graphs as a straight line.', ['True', 'False'], 'True', 'Linear equations of degree one graph as straight lines.')
      ]
    },
    wwii: {
      title: 'World War II: Turning Points', subject: 'History',
      material: `World War II began in 1939 when Germany invaded Poland, following years of territorial expansion and failing diplomatic appeasement. The war involved the Allies, including the United Kingdom, the Soviet Union and the United States, against the Axis powers of Germany, Italy and Japan. The Battle of Britain in 1940 prevented a German invasion of the United Kingdom. Operation Barbarossa in 1941 opened the Eastern Front, where the Battle of Stalingrad in 1942 to 1943 became a decisive turning point. The attack on Pearl Harbor in December 1941 brought the United States into the war. D-Day in June 1944 opened a second front in Western Europe. The Holocaust was the systematic genocide of six million Jews and millions of others by Nazi Germany. The war ended in Europe in May 1945 and in the Pacific in September 1945, reshaping the global order and leading to the United Nations.`,
      topics: [
        ['Causes and outbreak', 'Expansionism, appeasement and the invasion of Poland in 1939.'],
        ['Allies and Axis', 'The two opposing alliances and their major members.'],
        ['Eastern Front', 'Barbarossa and Stalingrad as decisive turning points.'],
        ['D-Day and the West', 'The 1944 landings that opened a second front.'],
        ['The Holocaust', 'Systematic genocide carried out by Nazi Germany.'],
        ['Aftermath', 'The end of the war and the creation of the United Nations.']
      ],
      terms: [
        ['Appeasement', 'The policy of conceding to aggressive powers to avoid conflict.'],
        ['Axis powers', 'Germany, Italy and Japan.'],
        ['Allies', 'The coalition including the UK, USSR and USA.'],
        ['Operation Barbarossa', 'Germany’s 1941 invasion of the Soviet Union.'],
        ['Stalingrad', 'A decisive Soviet victory that turned the Eastern Front.'],
        ['Pearl Harbor', 'The 1941 attack that brought the USA into the war.'],
        ['D-Day', 'The Allied landings in Normandy in June 1944.'],
        ['Holocaust', 'The Nazi genocide of six million Jews and millions of others.'],
        ['United Nations', 'The international organisation founded after the war.']
      ],
      cards: [
        fc('What event began World War II in 1939?', 'Germany’s invasion of Poland.', 'Causes and outbreak'),
        fc('What was appeasement?', 'Conceding to aggressive powers to avoid war.', 'Causes and outbreak'),
        fc('Name the main Axis powers.', 'Germany, Italy and Japan.', 'Allies and Axis'),
        fc('Which attack brought the USA into the war?', 'Pearl Harbor, December 1941.', 'Allies and Axis'),
        fc('What was Operation Barbarossa?', 'Germany’s invasion of the Soviet Union in 1941.', 'Eastern Front'),
        fc('Why was Stalingrad a turning point?', 'It stopped German advances and began a Soviet push westward.', 'Eastern Front'),
        fc('What happened on D-Day?', 'Allied forces landed in Normandy, opening a second front.', 'D-Day and the West'),
        fc('What was the Holocaust?', 'Systematic Nazi genocide of six million Jews and millions of others.', 'The Holocaust'),
        fc('When did the war end in Europe?', 'May 1945.', 'Aftermath'),
        fc('Which organisation was founded after the war?', 'The United Nations.', 'Aftermath')
      ],
      questions: [
        q('q1', 'multiple-choice', 'Causes and outbreak', 'easy', 'Which event is generally treated as the start of World War II in Europe?', ['The Battle of Britain', 'Germany’s invasion of Poland', 'D-Day', 'Pearl Harbor'], 'Germany’s invasion of Poland', 'Germany invaded Poland in September 1939 after years of expansion.'),
        q('q2', 'short-answer', 'Causes and outbreak', 'medium', 'What was the policy of appeasement?', null, 'Conceding to aggressive powers to avoid war', 'Appeasement meant making concessions to Germany in the hope of avoiding another war.'),
        q('q3', 'multiple-choice', 'Allies and Axis', 'easy', 'Which group was NOT one of the main Axis powers?', ['Germany', 'Italy', 'Japan', 'United Kingdom'], 'United Kingdom', 'The UK was a leading Allied power, not part of the Axis.'),
        q('q4', 'true-false', 'Allies and Axis', 'medium', 'The attack on Pearl Harbor brought the United States into the war.', ['True', 'False'], 'True', 'The USA entered the war after Japan attacked Pearl Harbor in December 1941.'),
        q('q5', 'short-answer', 'Eastern Front', 'hard', 'Why is Stalingrad considered a turning point?', null, 'It halted German expansion and shifted the initiative to the Soviets', 'The Soviet victory at Stalingrad stopped the German advance and began a sustained push westward.'),
        q('q6', 'multiple-choice', 'D-Day and the West', 'medium', 'What did D-Day achieve?', ['Ended the war in the Pacific', 'Opened a second front in Western Europe', 'Captured Stalingrad', 'Created the United Nations'], 'Opened a second front in Western Europe', 'The Normandy landings of June 1944 opened a Western front against Germany.'),
        q('q7', 'true-false', 'The Holocaust', 'easy', 'The Holocaust was the systematic genocide of six million Jews and millions of others.', ['True', 'False'], 'True', 'This describes the Nazi genocide during World War II.'),
        q('q8', 'short-answer', 'Aftermath', 'medium', 'Name one major consequence of the war’s aftermath.', null, 'The United Nations was founded', 'The war reshaped the global order and led to the founding of the United Nations.'),
        q('q9', 'multiple-choice', 'Eastern Front', 'medium', 'What was Operation Barbarossa?', ['The invasion of Poland', 'The invasion of the Soviet Union', 'The Normandy landings', 'The Battle of Britain'], 'The invasion of the Soviet Union', 'Barbarossa was Germany’s 1941 invasion of the Soviet Union.'),
        q('q10', 'short-answer', 'D-Day and the West', 'hard', 'Why was a second front important for the Allies?', null, 'It forced Germany to fight on two fronts at once', 'A second front split German resources between east and west, accelerating the end of the war in Europe.')
      ]
    }
  };

  function makeSample(key) {
    const s = SAMPLES[key];
    if (!s) return null;
    const guide = s.topics.map(([name, summary]) => ({
      heading: name,
      body: `${summary} Use this as a prompt: can you explain ${name.toLowerCase()} without looking at your notes?`
    }));
    const podcast = [
      { speaker: 'Host', text: `Welcome to your Kawe audio session on ${s.title}. Try to answer aloud before we continue.` },
      { speaker: 'Host', text: `First: what do you already know about ${s.topics[0][0]}?` },
      { speaker: 'Co-host', text: `Clue from your material: ${s.topics[0][1]}` },
      { speaker: 'Host', text: `Key term: ${s.terms[0][0]}. ${s.terms[0][1]}` },
      { speaker: 'Co-host', text: `Another one: ${s.terms[1][0]}. ${s.terms[1][1]}` },
      { speaker: 'Host', text: 'Recap time. Name the three most important ideas without looking.' },
      { speaker: 'Co-host', text: 'Anything you could not recall is what to review next in Smart Study.' }
    ];
    return {
      id: `sample-${key}`, title: s.title, subject: s.subject,
      sourceType: 'sample', sourceNames: [`${s.title} (built-in sample)`], material: s.material,
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      topics: s.topics.map(([name, summary]) => ({ name, summary })),
      keyTerms: s.terms.map(([term, definition]) => ({ term, definition })),
      studyGuide: guide, flashcards: s.cards, questions: s.questions,
      summary: s.topics.map(([name, sum]) => `${name}: ${sum}`).join(' '),
      podcastScript: podcast,
      mastery: {}, reviews: {}, settings: null
    };
  }

  /* ------------------------------------------------------------- state */
  function defaultState() {
    return {
      version: 1,
      user: { name: 'Learner', streak: 0, days: {}, joined: new Date().toISOString() },
      kits: [], activeKitId: null, sessions: [], history: [],
      settings: {
        language: 'English', dailyGoal: 10,
        types: ['multiple-choice', 'short-answer', 'true-false'],
        difficulty: 'mixed', focus: ''
      },
      achievements: []
    };
  }
  function loadState() {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        ...base, ...parsed,
        user: { ...base.user, ...(parsed.user || {}) },
        settings: { ...base.settings, ...(parsed.settings || {}) },
        kits: Array.isArray(parsed.kits) ? parsed.kits : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        history: Array.isArray(parsed.history) ? parsed.history : [],
        achievements: Array.isArray(parsed.achievements) ? parsed.achievements : []
      };
    } catch {
      return defaultState();
    }
  }
  let cloudReady = false;
  function saveState() {
    state.updatedAt = new Date().toISOString();
    try { localStorage.setItem(STORE, JSON.stringify(state)); }
    catch { toast('Storage is full — export your data from Settings to keep a copy.', 'warn'); }
    if (cloudReady && window.KaweAuth && KaweAuth.session()) KaweAuth.scheduleSync(state);
  }
  async function initCloud() {
    if (!window.KaweAuth || !window.KaweAuth.configured() || !KaweAuth.session()) { cloudReady = true; return; }
    try {
      const remote = await KaweAuth.syncPull();
      if (remote && remote.data && remote.updated_at) {
        const localAt = new Date(state.updatedAt || 0).getTime();
        if (new Date(remote.updated_at).getTime() > localAt) {
          state = { ...state, ...remote.data, updatedAt: remote.updated_at };
          localStorage.setItem(STORE, JSON.stringify(state));
        }
      }
    } catch { /* keep local data if the cloud is unreachable */ }
    cloudReady = true;
  }
  function seedSamples() {
    const params = new URLSearchParams(location.search);
    const wanted = params.get('kit');
    if (wanted && SAMPLES[wanted]) {
      let kit = state.kits.find((k) => k.id === `sample-${wanted}`);
      if (!kit) { kit = makeSample(wanted); state.kits.unshift(kit); }
      state.activeKitId = kit.id;
      saveState();
      return true;
    }
    if (!state.kits.length) {
      state.kits = [makeSample('bio')];
      state.activeKitId = state.kits[0].id;
      saveState();
    }
    return false;
  }

  /* ------------------------------------------------------------ helpers */
  const arr = (value) => Array.isArray(value) ? value : [];
  const pct = (n) => Math.round(clamp(Number(n) || 0, 0, 1) * 100);
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
  const kit = () => state.kits.find((k) => k.id === ui.kitId) || state.kits[0] || null;
  function iconFor(k) {
    const key = `${k?.subject || ''} ${k?.title || ''}`.toLowerCase();
    if (key.includes('anatom') || key.includes('physio') || key.includes('medic')) return 'heart-pulse';
    if (key.includes('bio') || key.includes('cell') || key.includes('dna')) return 'dna';
    if (key.includes('math') || key.includes('algebra')) return 'square-root-variable';
    if (key.includes('history') || key.includes('war') || key.includes('social')) return 'landmark';
    if (key.includes('chem') || key.includes('physics')) return 'flask';
    if (k?.sourceType === 'upload') return 'file-lines';
    return 'book-open';
  }
  const kitIcon = (k) => icon(iconFor(k));
  function kitSettings(k) { return { ...state.settings, ...(k && k.settings ? k.settings : {}) }; }
  function mastery(k, topic) { return k?.mastery?.[topic] ?? 0; }
  function overall(k) {
    if (!k || !k.topics.length) return 0;
    return k.topics.reduce((sum, t) => sum + mastery(k, t.name), 0) / k.topics.length;
  }
  function weakTopics(k) {
    return arr(k?.topics).slice().sort((a, b) => mastery(k, a.name) - mastery(k, b.name)).map((t) => t.name);
  }
  function dueCards(k) {
    if (!k) return [];
    const now = Date.now();
    return arr(k.flashcards).filter((c) => {
      const r = k.reviews?.[c.front];
      return !r || r.due <= now;
    });
  }
  function computeStreak() {
    const days = state.user.days || {};
    let streak = 0;
    const cursor = new Date();
    if (!days[todayKey(cursor)]) cursor.setDate(cursor.getDate() - 1);
    while (days[todayKey(cursor)]) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }
  function recordActivity() {
    const key = todayKey();
    state.user.days[key] = (state.user.days[key] || 0) + 1;
    state.user.streak = computeStreak();
  }
  function unlock(id, iconName, name, detail) {
    if (state.achievements.some((a) => a.id === id)) return;
    state.achievements.push({ id, icon: iconName, name, detail, at: new Date().toISOString() });
    toast(`${icon(iconName)} Badge unlocked: <b>${h(name)}</b>`, 'info', 5000);
  }
  function checkAchievements() {
    if (state.kits.length >= 1) unlock('first-kit', 'seedling', 'First kit', 'Created your first study kit');
    if (state.history.length >= 10) unlock('ten-questions', 'bullseye', 'Getting warm', 'Answered 10 questions');
    if (state.user.streak >= 7) unlock('streak7', 'fire', 'On a roll', 'Studied 7 days in a row');
    if (state.history.length >= 100) unlock('century', 'medal', 'Century', 'Answered 100 questions');
  }
  function normalizeKit(data, payload) {
    const questions = arr(data.questions).map((item, i) => ({
      id: item.id || `q${i + 1}`,
      type: ['multiple-choice', 'short-answer', 'true-false'].includes(item.type) ? item.type : 'short-answer',
      topic: String(item.topic || payload.focus || 'Core concepts'),
      difficulty: ['easy', 'medium', 'hard'].includes(item.difficulty) ? item.difficulty : 'medium',
      prompt: String(item.prompt || `Question ${i + 1}`),
      options: Array.isArray(item.options) && item.options.length ? item.options.map(String) : null,
      answer: String(item.answer || ''),
      explanation: String(item.explanation || '')
    }));
    const flashcards = arr(data.flashcards).map((c) => ({
      front: String(c.front || ''), back: String(c.back || ''), topic: String(c.topic || 'Core concepts')
    })).filter((c) => c.front && c.back);
    return {
      id: uid('kit'),
      title: String(data.title || payload.focus || 'My study kit'),
      subject: String(data.subject || payload.focus || 'General studies'),
      sourceType: payload.sourceType || 'text',
      sourceNames: arr(payload.sourceNames),
      material: String(payload.material || '').slice(0, 60000),
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      topics: arr(data.topics).map((t) => ({ name: String(t.name || 'Topic'), summary: String(t.summary || '') })),
      keyTerms: arr(data.keyTerms).map((t) => ({ term: String(t.term || ''), definition: String(t.definition || '') })).filter((t) => t.term),
      studyGuide: arr(data.studyGuide).map((s) => ({ heading: String(s.heading || 'Section'), body: String(s.body || '') })),
      flashcards, questions,
      summary: String(data.summary || ''),
      podcastScript: arr(data.podcastScript).map((s) => ({ speaker: String(s.speaker || 'Host'), text: String(s.text || '') })),
      mastery: {}, reviews: {}, settings: null
    };
  }
  function ensureUsableKit(k) {
    if (!k) return;
    if (!k.questions.length) {
      k.questions.push({ id: 'q1', type: 'short-answer', topic: 'Core concepts', difficulty: 'easy', prompt: 'What is the main idea of your material?', options: null, answer: k.summary || 'Review your notes', explanation: 'Explain the central idea in your own words.' });
    }
    if (!k.flashcards.length) {
      k.flashcards = arr(k.keyTerms).slice(0, 10).map((t) => ({ front: `What is ${t.term}?`, back: t.definition, topic: t.term }));
    }
    if (!k.topics.length) k.topics = [{ name: 'Core concepts', summary: k.summary || 'Your material' }];
    if (!k.studyGuide.length) k.studyGuide = [{ heading: 'Overview', body: k.summary || 'Add notes to build a guide.' }];
    if (!k.podcastScript.length) k.podcastScript = [{ speaker: 'Host', text: k.summary || 'Listen and recall the main ideas.' }];
  }

  /* ----------------------------------------------------------- routing */
  function go(view, options = {}) {
    if (!VIEWS.includes(view)) view = 'dashboard';
    stopSpeaking();
    if (ui.timer) { clearInterval(ui.timer); ui.timer = null; }
    ui.view = view;
    if (options.kitId) ui.kitId = options.kitId;
    if (options.resetSession && view !== 'study') ui.session = null;
    if (options.resetTest && view !== 'test') ui.test = null;
    if (options.resetGame && view !== 'games') ui.game = null;
    if (['study', 'flashcards', 'guide', 'summary', 'test', 'games', 'sources'].includes(view) && !kit()) {
      view = ui.kitId ? 'library' : 'create';
      ui.view = view;
    }
    if (view !== 'settings' && history.state !== null) history.replaceState(null, '');
    const hash = `#${view}`;
    if (location.hash !== hash) history.replaceState(null, '', hash);
    render();
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }
  function routeFromHash() {
    const view = location.hash.replace('#', '').split('?')[0];
    if (VIEWS.includes(view)) {
      ui.view = view;
      render();
    }
  }

  /* ---------------------------------------------------------- rendering */
  function render() {
    const root = qs('#view');
    if (!root) return;
    const k = kit();
    const renderers = {
      dashboard: renderDashboard, create: renderCreate, library: renderLibrary,
      overview: renderOverview, study: renderStudy, flashcards: renderFlashcards,
      guide: renderGuide, summary: renderSummary, test: renderTest, games: renderGames,
      sources: renderSources, history: renderHistory, progress: renderProgress, settings: renderSettings
    };
    root.innerHTML = (renderers[ui.view] || renderDashboard)();
    qsa('.side-link').forEach((link) => link.classList.toggle('on', link.dataset.view === ui.view));
    qsa('.mobile-nav a').forEach((link) => link.classList.toggle('on', link.dataset.view === ui.view));
    const due = k ? dueCards(k).length : 0;
    const badge = qs('#dueBadge');
    if (badge) badge.textContent = String(due);
    const streak = qs('#streakChip');
    if (streak) streak.innerHTML = `${icon('fire')} ${computeStreak()}`;
    const avatar = qs('#avatar');
    if (avatar) avatar.textContent = (state.user.name || 'K').trim().charAt(0).toUpperCase();
    mountView();
  }

  function kitHeader(k, active) {
    if (!k) return '';
    const tabs = [
      ['overview', 'Overview'], ['study', 'Smart Study'], ['flashcards', 'Flashcards'],
      ['guide', 'Guide'], ['summary', 'Summaries'], ['test', 'Practice test'],
      ['games', 'Games'], ['sources', 'Sources']
    ];
    return `<div class="kit-hero">
      <span class="em">${kitIcon(k)}</span>
      <div><h1>${h(k.title)}</h1><p>${h(k.subject)} · ${arr(k.questions).length} questions · ${arr(k.flashcards).length} cards</p></div>
      <div class="right"><b>${pct(overall(k))}%</b><small>mastered</small></div>
    </div>
    <div class="tool-tabs">${tabs.map(([view, label]) => `<button class="tool-tab ${view === active ? 'on' : ''}" data-action="go" data-view="${view}">${label}</button>`).join('')}</div>`;
  }

  function renderDashboard() {
    const k = kit();
    const answered = state.history.length;
    const correct = state.history.filter((x) => x.correct).length;
    const accuracy = answered ? Math.round((correct / answered) * 100) : 0;
    const due = k ? dueCards(k).length : 0;
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const sessions = state.sessions.slice(-4).reverse();

    return `<div class="view-head">
      <div><h1>${greeting}, ${h(state.user.name || 'Learner')}</h1><p>Small sessions, real mastery. Here is where you left off.</p></div>
      <a href="#create" class="btn btn-primary btn-sm" data-action="go" data-view="create">${icon('plus')} New study kit</a>
    </div>
    ${k ? `<div class="hero-dash">
      <div class="continue-card"><span class="label">Continue studying</span><h2>${h(k.title)}</h2>
        <p>${pct(overall(k))}% mastered · ${due} cards due · ${arr(k.questions).length} questions ready.</p>
        <a href="#study" class="btn" data-action="go" data-view="study">Start Smart Study ${icon('arrow-right')}</a></div>
      <div class="streak-card"><div><span class="eyebrow">Current streak</span><div class="big">${computeStreak()} ${icon('fire')}</div><p class="small muted">Study today to keep it alive.</p></div>
        <div class="bar mint"><i style="width:${Math.min(100, (state.user.days[todayKey()] || 0) * 10)}%"></i></div>
        <span class="tiny muted">${state.user.days[todayKey()] || 0} answers today · goal ${state.settings.dailyGoal}</span></div>
    </div>` : `<div class="panel center" style="margin-bottom:22px"><div style="font-size:30px;margin-bottom:8px;color:var(--brand)">${icon('wand-magic-sparkles')}</div><h3 style="font-size:19px">Create your first study kit</h3><p class="small muted" style="margin:8px 0 16px">Upload notes or describe a topic. Kawe does the busywork.</p><a href="#create" class="btn btn-primary" data-action="go" data-view="create">Get started ${icon('arrow-right')}</a></div>`}
    <div class="stat-grid">
      <div class="mini-stat"><b>${answered}</b><span>questions answered</span></div>
      <div class="mini-stat"><b>${accuracy}%</b><span>accuracy</span></div>
      <div class="mini-stat"><b>${due}</b><span>cards due</span></div>
      <div class="mini-stat"><b>${state.kits.length}</b><span>study kits</span></div>
    </div>
    <div class="dash-cols">
      <div class="panel"><div class="panel-head"><h3>Your study kits</h3><a href="#library" data-action="go" data-view="library">View all ${icon('arrow-right')}</a></div>
        <div class="kit-list">${state.kits.slice(0, 5).map((item) => `<a class="kit-row" href="#overview" data-action="open-kit" data-id="${h(item.id)}">
          <span class="em">${kitIcon(item)}</span><span class="meta"><b>${h(item.title)}</b><small>${h(item.subject)} · ${pct(overall(item))}% mastered</small>
          <div class="bar"><i style="width:${pct(overall(item))}%"></i></div></span><span class="muted">${icon('arrow-right')}</span></a>`).join('')}
          <button class="create-tile" data-action="go" data-view="create"><span class="plus">${icon('plus')}</span><b>Create another kit</b></button>
        </div></div>
      <div class="panel"><div class="panel-head"><h3>Recent activity</h3></div>
        <div class="activity">${sessions.length ? sessions.map((s) => {
          const kk = state.kits.find((x) => x.id === s.kitId);
          return `<div class="activity-item"><span class="dot"></span><span>${s.correct}/${s.total} correct · ${h(kk?.title || 'Study kit')}<small>${timeAgo(s.date)} · ${s.mode || 'Smart Study'}</small></span></div>`;
        }).join('') : '<p class="small muted">Your study sessions will appear here. Start with one question.</p>'}</div>
      </div>
    </div>`;
  }

  function renderCreate() {
    if (ui.generating) {
      const labels = ['Reading your material', 'Finding the key concepts', 'Writing questions and cards', 'Scheduling your reviews'];
      return `<div class="view-head"><div><h1>Building your study kit…</h1><p>This usually takes a few seconds.</p></div></div>
        <div class="panel" style="max-width:680px;margin:0 auto">
          <div class="gen-steps">${labels.map((l, i) => `<div class="gen-step" data-gen-step="${i}"><span class="dot">${i + 1}</span>${l}</div>`).join('')}</div>
          <p class="small muted center" style="margin-top:24px">Kawe is grounded in your material — it will not invent facts or write your assignments.</p>
        </div>`;
    }
    const h2 = healthCacheInfo();
    return `<div class="view-head"><div><h1>Create a study kit</h1><p>Drop in your material, or just describe what you want to study.</p></div></div>
    <div class="create-grid">
      <form class="panel" id="createForm">
        <div class="dropzone" id="dropzone" role="button" tabindex="0"><span class="up">${icon('cloud-arrow-up')}</span><b>Drop files here or click to browse</b><small>TXT · MD · CSV · JSON · PDF · DOCX · images</small></div>
        <input type="file" id="fileInput" multiple accept=".txt,.md,.csv,.json,.pdf,.docx,image/*" class="hidden">
        <div id="fileList" class="file-list">${ui.uploads.map((f, i) => `<div class="file-item">${icon('file-lines')} ${h(f.name)} <span class="tiny muted">${Math.round(f.text.length / 1000)}k chars</span><button type="button" class="x" data-action="remove-file" data-index="${i}" aria-label="Remove file">${icon('xmark')}</button></div>`).join('')}</div>
        <div class="field" style="margin-top:18px"><label for="pasteText">Or paste your notes</label>
          <textarea id="pasteText" name="pasteText" rows="7" placeholder="Paste lecture notes, a summary, or any text you want to study…">${h(ui.draft.pasteText || '')}</textarea></div>
        <div class="field"><label for="focus">What should the kit focus on?</label><input id="focus" name="focus" value="${h(ui.draft.focus || '')}" placeholder="e.g. AP Biology — cellular respiration" maxlength="120"></div>
        <div class="row gap-12" style="align-items:flex-end">
          <div class="field" style="flex:1"><label for="language">Study language</label><select id="language" name="language">
            ${['English', 'Spanish', 'French', 'German', 'Portuguese', 'Italian', 'Hindi', 'Arabic', 'Mandarin', 'Japanese', 'Korean', 'Turkish', 'Vietnamese', 'Indonesian'].map((l) => `<option ${l === (ui.draft.language || state.settings.language) ? 'selected' : ''}>${l}</option>`).join('')}
          </select></div>
          <div class="field" style="flex:1"><label for="difficulty">Starting difficulty</label><select id="difficulty" name="difficulty">
            ${['mixed', 'easy', 'medium', 'hard'].map((d) => `<option value="${d}" ${d === (ui.draft.difficulty || state.settings.difficulty) ? 'selected' : ''}>${d === 'mixed' ? 'Mixed' : d[0].toUpperCase() + d.slice(1)}</option>`).join('')}
          </select></div>
        </div>
        <button class="btn btn-primary btn-block btn-lg" type="submit" id="generateBtn">Generate my study kit ${icon('arrow-right')}</button>
        <p class="tiny muted center" style="margin-top:12px">${h2}</p>
      </form>
      <div class="stack gap-16">
        <div class="panel"><span class="eyebrow">What you get</span><h3 style="font-size:18px;margin-bottom:12px">A complete kit, instantly.</h3>
          ${[['brain', 'Smart Study', 'Adaptive questions that target weak spots'], ['layer-group', 'Flashcards', 'Spaced repetition, no manual scheduling'], ['book-open', 'Study guide', 'Editable notes built from your material'], ['stopwatch', 'Practice test', 'Timed exam simulation'], ['dice', 'Games', 'Match terms and guess the concept']].map(([iconName, name, desc]) => `<div class="row gap-12" style="padding:10px 0;border-bottom:1px solid var(--line)"><span style="font-size:18px;color:var(--brand);width:22px;text-align:center">${icon(iconName)}</span><span><b class="small">${name}</b><small class="muted" style="display:block">${desc}</small></span></div>`).join('')}
        </div>
        <div class="panel"><span class="eyebrow">Privacy</span><p class="small muted">Your material is stored in this browser and is only sent for processing when you generate a kit. Kawe never trains models on your notes.</p></div>
      </div>
    </div>`;
  }
  function healthCacheInfo() {
    const engine = document.querySelector('#engineChip');
    if (engine && engine.classList.contains('demo')) return 'Offline generation active — your kit is ready.';
    return 'Smart AI is connected and ready.';
  }

  function renderLibrary() {
    return `<div class="view-head"><div><h1>My study kits</h1><p>Everything you have created, in one place.</p></div>
      <a href="#create" class="btn btn-primary btn-sm" data-action="go" data-view="create">${icon('plus')} New kit</a></div>
      ${state.kits.length ? `<div class="kit-grid">${state.kits.map((k) => `<div class="kit-card" style="cursor:default">
        <span class="kit-emoji">${kitIcon(k)}</span><span class="subject">${h(k.subject)}</span><h3>${h(k.title)}</h3>
        <p>${arr(k.questions).length} questions · ${arr(k.flashcards).length} cards · ${pct(overall(k))}% mastered</p>
        <div class="bar" style="margin:12px 0"><i style="width:${pct(overall(k))}%"></i></div>
        <div class="row gap-8"><a href="#overview" class="btn btn-primary btn-sm" data-action="open-kit" data-id="${h(k.id)}">Open</a>
        <button class="btn btn-danger btn-sm" data-action="delete-kit" data-id="${h(k.id)}">Delete</button></div>
      </div>`).join('')}</div>` : `<div class="empty"><div class="big">${icon('folder-open')}</div><p>No kits yet. Create one to get started.</p></div>`}`;
  }

  function renderOverview() {
    const k = kit();
    if (!k) return renderLibrary();
    const tools = [
      ['study', 'brain', 'Smart Study', 'Adaptive questions'], ['flashcards', 'layer-group', 'Flashcards', `${dueCards(k).length} due`],
      ['guide', 'book-open', 'Study guide', 'Editable'], ['summary', 'scissors', 'Summaries', 'Read & listen'],
      ['test', 'stopwatch', 'Practice test', 'Timed'], ['games', 'dice', 'Games', 'Match & guess']
    ];
    return `${kitHeader(k, 'overview')}
      <div class="dash-cols">
        <div class="panel"><div class="panel-head"><h3>Mastery by topic</h3><span class="chip mint">${pct(overall(k))}% overall</span></div>
          ${arr(k.topics).map((t) => `<div class="topic-row"><b title="${h(t.name)}">${h(t.name)}</b><div class="bar"><i style="width:${pct(mastery(k, t.name))}%"></i></div><span>${pct(mastery(k, t.name))}%</span></div>`).join('')}
        </div>
        <div class="panel"><div class="panel-head"><h3>Pick a tool</h3></div>
          <div class="stack gap-8">${tools.map(([view, iconName, name, desc]) => `<a href="#${view}" class="kit-row" data-action="go" data-view="${view}"><span class="em">${icon(iconName)}</span><span class="meta"><b>${name}</b><small>${desc}</small></span><span class="muted">${icon('arrow-right')}</span></a>`).join('')}</div>
        </div>
      </div>`;
  }

  function buildQueue(k, count) {
    const all = arr(k.questions).slice();
    all.sort((a, b) => (mastery(k, a.topic) - mastery(k, b.topic)) + (Math.random() - 0.5) * 0.18);
    return all.slice(0, count);
  }

  function renderStudy() {
    const k = kit();
    if (!k) return renderLibrary();
    if (!ui.session || ui.session.done) {
      if (ui.session && ui.session.done) return renderStudySummary(k);
      const settings = kitSettings(k);
      return `${kitHeader(k, 'study')}
        <div class="panel" style="max-width:720px;margin:0 auto;text-align:center;padding:36px">
          <div style="font-size:36px;margin-bottom:10px;color:var(--brand)">${icon('brain')}</div><h3 style="font-size:22px">Ready for a focused session?</h3>
          <p class="small muted" style="margin:10px auto 22px;max-width:460px">Kawe picks questions from your weaker topics first. Hints guide your thinking — answers come after you try.</p>
          <div class="row gap-8" style="justify-content:center;flex-wrap:wrap;margin-bottom:22px">
            <span class="chip">${settings.types.length} question types</span><span class="chip mint">${h(settings.difficulty)}</span>
            ${settings.focus ? `<span class="chip amber">Focus: ${h(settings.focus)}</span>` : ''}
          </div>
          <button class="btn btn-primary btn-lg" data-action="start-study">Start Smart Study ${icon('arrow-right')}</button>
          <div style="margin-top:14px"><button class="btn btn-ghost btn-sm" data-action="study-settings">${icon('gear')} Adjust question settings</button></div>
        </div>`;
    }
    const s = ui.session;
    const question = s.queue[s.index];
    if (!question) return renderStudySummary(k);
    const selected = s.selected;
    const feedback = s.feedback;
    const options = arr(question.options);
    const typeLabel = question.type === 'multiple-choice' ? 'Multiple choice' : question.type === 'true-false' ? 'True / false' : 'Short answer';
    return `${kitHeader(k, 'study')}
      <div class="study-head"><div class="bar"><i style="width:${((s.index) / s.queue.length) * 100}%"></i></div><span class="count">${s.index + 1} / ${s.queue.length}</span>
        <button class="icon-btn" data-action="study-settings" title="Settings">${icon('gear')}</button></div>
      <div class="q-card">
        <div class="q-top"><span class="chip">${h(question.topic)}</span><span class="row gap-8"><span class="chip neutral">${typeLabel}</span><span class="chip amber">${h(question.difficulty)}</span></span></div>
        <div class="q-prompt">${h(question.prompt)}</div>
        ${options.length ? `<div class="q-options">${options.map((opt, i) => {
          const letter = String.fromCharCode(65 + i);
          const isCorrect = feedback && norm(opt) === norm(question.answer);
          const isWrong = feedback && selected === i && !feedback.correct;
          return `<button class="q-opt ${selected === i ? 'sel' : ''} ${isCorrect ? 'correct' : ''} ${isWrong ? 'wrong' : ''}" data-action="study-opt" data-index="${i}" ${feedback ? 'disabled' : ''}>
            <span class="key">${letter}</span><span>${h(opt)}</span></button>`;
        }).join('')}</div>` : `<div class="field"><textarea id="studyAnswer" rows="4" placeholder="Explain your answer in your own words…" ${feedback ? 'disabled' : ''}>${h(s.answerText || '')}</textarea></div>`}
        ${s.hintText ? `<div class="hint-box"><b>Hint:</b> ${h(s.hintText)}<br><span class="muted">${h(s.hintFollow || '')}</span></div>` : ''}
        ${feedback ? `<div class="feedback-box ${feedback.correct ? '' : 'wrong'}"><b>${feedback.correct ? `${icon('circle-check')} Nice work` : `${icon('rotate-left')} Almost there`}</b><p>${h(feedback.feedback || '')} ${h(feedback.explanation || '')}</p></div>` : ''}
        <div class="q-actions">
          ${!feedback ? `<button class="btn btn-ghost btn-sm" data-action="study-hint" ${s.checking ? 'disabled' : ''}>${icon('lightbulb')} Hint</button>` : ''}
          <span class="spacer"></span>
          ${!feedback ? `<button class="btn btn-primary" data-action="study-check" id="checkBtn" ${s.checking ? 'disabled' : ''}>${s.checking ? '<span class="spinner"></span> Checking…' : `Check answer ${icon('arrow-right')}`}</button>`
            : `<button class="btn btn-primary" data-action="study-next">${s.index + 1 >= s.queue.length ? `See results ${icon('arrow-right')}` : `Next question ${icon('arrow-right')}`}</button>`}
        </div>
      </div>
      <div class="center" style="margin-top:18px"><a href="chat.html" class="btn btn-ghost btn-sm">${icon('comments')} Ask Kawe in chat</a></div>`;
  }

  function renderStudySummary(k) {
    const s = ui.session;
    const correct = s.answers.filter((a) => a.correct).length;
    const total = s.answers.length || 1;
    const p = Math.round((correct / total) * 100);
    const weak = weakTopics(k).slice(0, 3);
    return `${kitHeader(k, 'study')}
      <div class="panel" style="max-width:680px;margin:0 auto;text-align:center;padding:36px">
        <div class="summary-ring" style="--pct:${p}%"><b>${p}%</b></div>
        <h3 style="font-size:23px">Session complete</h3>
        <p class="small muted" style="margin:10px auto 22px">${correct} of ${s.answers.length} correct · ${Math.round((Date.now() - s.startedAt) / 1000)}s spent on active recall.</p>
        <div class="row gap-8" style="justify-content:center;flex-wrap:wrap;margin-bottom:20px">${weak.map((t) => `<span class="chip amber">${h(t)}</span>`).join('')}</div>
        <div class="row gap-8" style="justify-content:center;flex-wrap:wrap">
          <button class="btn btn-primary" data-action="start-study">Study again ${icon('rotate-right')}</button>
          <a href="#flashcards" class="btn btn-ghost" data-action="go" data-view="flashcards">Review cards</a>
          <a href="#history" class="btn btn-ghost" data-action="go" data-view="history">See question history</a>
        </div>
      </div>`;
  }

  function renderFlashcards() {
    const k = kit();
    if (!k) return renderLibrary();
    const due = dueCards(k);
    if (!due.length && !ui.flash) {
      return `${kitHeader(k, 'flashcards')}<div class="empty panel"><div class="big" style="color:var(--mint)">${icon('circle-check')}</div><h3 style="font-size:19px">All caught up!</h3><p class="small">No cards are due right now. Come back later, or review the full deck anyway.</p>
        <button class="btn btn-primary" style="margin-top:16px" data-action="review-all">Review all cards</button></div>`;
    }
    if (!ui.flash || ui.flash.kitId !== k.id) {
      ui.flash = { kitId: k.id, list: due.slice(), index: 0, flipped: false };
    }
    const f = ui.flash;
    const card = f.list[f.index];
    if (!card) {
      return `${kitHeader(k, 'flashcards')}<div class="empty panel"><div class="big" style="color:var(--brand)">${icon('champagne-glasses')}</div><h3 style="font-size:19px">Deck finished</h3><p class="small">You reviewed ${f.list.length} cards. Nice work.</p><button class="btn btn-primary" style="margin-top:16px" data-action="restart-cards">Study again</button></div>`;
    }
    return `${kitHeader(k, 'flashcards')}
      <div class="flash-wrap"><div class="study-head"><div class="bar"><i style="width:${(f.index / f.list.length) * 100}%"></i></div><span class="count">${f.index + 1} / ${f.list.length}</span></div>
        <div class="flash-card" data-action="flip"><span class="tag">${f.flipped ? 'Answer' : 'Question'} · ${h(card.topic)}</span>
          <div class="face">${h(f.flipped ? card.back : card.front)}</div></div>
        ${f.flipped ? `<div class="flash-ratings"><button data-action="rate" data-rating="0">Again &lt;1m</button><button data-action="rate" data-rating="1">Hard 1d</button><button data-action="rate" data-rating="2">Good</button><button data-action="rate" data-rating="3">Easy</button></div>`
          : `<p class="small muted center" style="margin-top:16px">Click the card to reveal the answer.</p>`}
      </div>`;
  }

  function renderGuide() {
    const k = kit();
    if (!k) return renderLibrary();
    return `${kitHeader(k, 'guide')}
      <div class="row gap-8" style="justify-content:flex-end;margin-bottom:14px">
        <button class="btn btn-ghost btn-sm" data-action="copy-guide">${icon('copy')} Copy</button>
        <button class="btn btn-ghost btn-sm" data-action="download-guide">${icon('download')} Download .md</button>
      </div>
      <div class="panel">${arr(k.studyGuide).map((section, i) => `<div class="guide-section"><h3>${h(section.heading)}</h3>
        <p contenteditable="true" data-guide-index="${i}" spellcheck="true">${h(section.body)}</p></div>`).join('')}
        <p class="tiny muted" style="margin-top:12px">Click any paragraph to edit. Changes save automatically and stay with this kit.</p>
      </div>
      <div class="panel" style="margin-top:18px"><div class="panel-head"><h3>Key terms</h3><span class="chip">${arr(k.keyTerms).length}</span></div>
        <div class="term-grid">${arr(k.keyTerms).map((t) => `<div class="term-item"><b>${h(t.term)}</b><span>${h(t.definition)}</span></div>`).join('')}</div></div>`;
  }

  function renderSummary() {
    const k = kit();
    if (!k) return renderLibrary();
    const segments = arr(k.podcastScript);
    return `${kitHeader(k, 'summary')}
      <div class="panel"><div class="panel-head"><h3>Quick summary</h3><button class="btn btn-soft btn-sm" data-action="speak-summary">${isSpeaking() ? `${icon('stop')} Stop` : `${icon('volume-high')} Listen`}</button></div>
        <p style="font-size:14px;line-height:1.75">${h(k.summary || 'No summary available.')}</p></div>
      <div class="panel" style="margin-top:18px"><div class="panel-head"><h3>Audio study session</h3><button class="btn btn-soft btn-sm" data-action="speak-podcast">${isSpeaking() ? `${icon('stop')} Stop` : `${icon('play')} Play script`}</button></div>
        <p class="small muted" style="margin-bottom:14px">Kawe asks, pauses, and recaps. Uses your device's free built-in voice.</p>
        ${segments.map((s) => `<div class="review-item"><b class="small">${h(s.speaker)}:</b> <span class="small">${h(s.text)}</span></div>`).join('')}
      </div>
      <div class="panel" style="margin-top:18px"><div class="panel-head"><h3>Ask Kawe a question</h3><a href="chat.html" class="btn btn-ghost btn-sm">${icon('comments')} Full chat</a></div>
        <p class="small muted" style="margin-bottom:12px">Kawe breaks down the idea, explains it in plain steps, then checks your understanding.</p>
        <form id="socraticForm" class="row gap-8"><input class="input" name="message" placeholder="e.g. I don't understand how cristae help..." required style="flex:1"><button class="btn btn-primary btn-sm" type="submit">Ask</button></form>
        <div id="socraticReply" class="hint-box hidden"></div>
      </div>`;
  }

  function renderTest() {
    const k = kit();
    if (!k) return renderLibrary();
    if (!ui.test) {
      return `${kitHeader(k, 'test')}<div class="panel" style="max-width:560px;margin:0 auto;padding:30px">
        <span class="eyebrow">Exam simulation</span><h3 style="font-size:21px;margin-bottom:8px">Build a timed practice test</h3>
        <p class="small muted" style="margin-bottom:20px">Questions come from your kit. You will see feedback only after you submit.</p>
        <form id="testConfigForm">
          <div class="field"><label for="testCount">Number of questions</label><select id="testCount" name="count"><option>5</option><option selected>10</option><option>15</option><option>20</option></select></div>
          <div class="field"><label for="testMinutes">Time limit</label><select id="testMinutes" name="minutes"><option>5</option><option selected>10</option><option>20</option><option>30</option></select></div>
          <button class="btn btn-primary btn-block" type="submit">Start test ${icon('arrow-right')}</button>
        </form></div>`;
    }
    const t = ui.test;
    if (t.results) {
      const p = Math.round((t.results.correct / t.results.total) * 100);
      return `${kitHeader(k, 'test')}<div class="result-hero"><b>${p}%</b><h3 style="font-size:20px">${t.results.correct} of ${t.results.total} correct</h3>
        <p class="small muted">${p >= 80 ? 'Strong work. Keep this topic in rotation.' : 'Review the missed questions below, then retry.'}</p></div>
        <div class="panel">${t.results.review.map((r) => `<div class="review-item ${r.correct ? 'ok' : 'no'}"><b>${r.correct ? icon('circle-check') : icon('circle-xmark')} ${h(r.prompt)}</b>
          <p class="small muted" style="margin-top:5px">Your answer: ${h(r.given || '—')}<br>Expected: ${h(r.answer)}</p>
          <p class="small">${h(r.explanation)}</p></div>`).join('')}</div>
        <div class="row gap-8" style="justify-content:center;margin-top:18px"><button class="btn btn-primary" data-action="retest">Try again</button><a href="#study" class="btn btn-ghost" data-action="go" data-view="study">Back to Smart Study</a></div>`;
    }
    return `${kitHeader(k, 'test')}
      <div class="panel"><div class="panel-head"><h3>Practice test</h3><span class="test-timer" id="testTimer">${formatTime(t.remaining)}</span></div>
        <form id="testForm">${t.questions.map((question, i) => `<div class="test-q"><h4>${i + 1}. ${h(question.prompt)} <span class="chip neutral">${h(question.topic)}</span></h4>
          ${arr(question.options).length ? arr(question.options).map((opt, j) => `<label class="check-row" style="margin-bottom:7px"><input type="radio" name="q${i}" value="${h(opt)}"> ${h(opt)}</label>`).join('')
            : `<textarea name="q${i}" rows="2" placeholder="Your answer…"></textarea>`}
        </div>`).join('')}
        <button class="btn btn-primary btn-block" type="submit" style="margin-top:18px">Submit test</button></form>
      </div>`;
  }
  function formatTime(seconds) {
    const m = Math.floor(Math.max(0, seconds) / 60);
    const s = Math.max(0, seconds) % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function renderGames() {
    const k = kit();
    if (!k) return renderLibrary();
    if (!ui.game) {
      return `${kitHeader(k, 'games')}<div class="panel" style="max-width:620px;margin:0 auto;text-align:center;padding:34px">
        <span class="eyebrow">Make it stick</span><h3 style="font-size:22px;margin-bottom:10px">Two ways to play</h3>
        <p class="small muted" style="margin-bottom:22px">Both games are still active recall — just with a bit more energy.</p>
        <div class="row gap-12" style="justify-content:center;flex-wrap:wrap">
          <button class="btn btn-primary btn-lg" data-action="game-start" data-game="match">${icon('dice')} Matching pairs</button>
          <button class="btn btn-ghost btn-lg" data-action="game-start" data-game="guess">${icon('bullseye')} Guess the term</button>
        </div></div>`;
    }
    if (ui.game.type === 'match') {
      const g = ui.game;
      if (!g.left.length) {
        return `${kitHeader(k, 'games')}<div class="empty panel"><div class="big" style="color:var(--amber)">${icon('trophy')}</div><h3 style="font-size:20px">All pairs matched!</h3><p class="small">${g.moves} moves · ${formatTime(Math.round((Date.now() - g.started) / 1000))}</p>
          <button class="btn btn-primary" style="margin-top:16px" data-action="game-start" data-game="match">Play again</button></div>`;
      }
      return `${kitHeader(k, 'games')}<div class="panel" style="max-width:760px;margin:0 auto">
        <div class="game-stat"><span>Moves: <b>${g.moves}</b></span><span>Pairs left: <b>${g.left.length}</b></span><button class="btn btn-ghost btn-sm" style="margin-left:auto" data-action="game-start" data-game="match">Restart</button></div>
        <div class="match-board">
          <div class="stack gap-8">${g.left.map((p) => `<button class="match-tile ${g.selected?.id === p.id && g.selected.side === 'left' ? 'sel' : ''}" data-action="match-pick" data-side="left" data-id="${h(p.id)}">${h(p.term)}</button>`).join('')}</div>
          <div class="stack gap-8">${g.right.map((p) => `<button class="match-tile ${g.selected?.id === p.id && g.selected.side === 'right' ? 'sel' : ''}" data-action="match-pick" data-side="right" data-id="${h(p.id)}">${h(p.definition)}</button>`).join('')}</div>
        </div><p class="small muted center" style="margin-top:16px">Click a term, then its matching definition.</p></div>`;
    }
    const g = ui.game;
    const clue = g.clues[g.index];
    if (!clue) {
      return `${kitHeader(k, 'games')}<div class="empty panel"><div class="big" style="color:var(--brand)">${icon('champagne-glasses')}</div><h3 style="font-size:20px">Clues finished</h3><p class="small">You got ${g.score} of ${g.clues.length}.</p><button class="btn btn-primary" style="margin-top:16px" data-action="game-start" data-game="guess">Play again</button></div>`;
    }
    return `${kitHeader(k, 'games')}<div class="panel" style="max-width:620px;margin:0 auto;text-align:center;padding:34px">
      <span class="eyebrow">Clue ${g.index + 1} of ${g.clues.length}</span><h3 style="font-size:21px;margin:12px 0 18px">${h(clue.clue)}</h3>
      <form id="clueForm" class="row gap-8"><input class="input" name="answer" placeholder="Name the term…" autocomplete="off" style="flex:1"><button class="btn btn-primary" type="submit">Check</button></form>
      ${g.result ? `<div class="hint-box" style="margin-top:16px">${g.result.correct ? `${icon('circle-check')} Correct!` : `Not quite — the answer is <b>${h(clue.answer)}</b>.`}</div><button class="btn btn-primary btn-sm" style="margin-top:14px" data-action="clue-next">Next clue ${icon('arrow-right')}</button>` : ''}
    </div>`;
  }

  function renderSources() {
    const k = kit();
    if (!k) return renderLibrary();
    return `${kitHeader(k, 'sources')}<div class="panel" style="max-width:760px">
      <div class="panel-head"><h3>Material behind this kit</h3><span class="chip">${arr(k.sourceNames).length} sources</span></div>
      ${arr(k.sourceNames).map((name) => `<div class="source-item"><span class="em">${icon('file-lines')}</span><span><b>${h(name)}</b><small>Used to generate this kit</small></span></div>`).join('') || '<p class="small muted">No source files — this kit was built from pasted text or a topic description.</p>'}
      <div class="divider"></div><p class="small muted">${k.material?.length ? `${k.material.length.toLocaleString()} characters of source material stored locally.` : 'No raw material stored.'}</p>
      <button class="btn btn-danger btn-sm" data-action="delete-kit" data-id="${h(k.id)}">Delete this kit</button>
    </div>`;
  }

  function renderHistory() {
    const items = state.history.filter((x) => ui.historyFilter === 'all' || (ui.historyFilter === 'correct' ? x.correct : !x.correct)).slice(-60).reverse();
    return `<div class="view-head"><div><h1>Question history</h1><p>Every answer is a data point. Review the ones that slipped.</p></div></div>
      <div class="filter-row">${['all', 'correct', 'wrong'].map((f) => `<button class="toggle-pill ${ui.historyFilter === f ? 'on' : ''}" data-action="filter-history" data-filter="${f}">${f === 'all' ? 'All' : f === 'correct' ? 'Correct' : 'Missed'}</button>`).join('')}
        <button class="btn btn-danger btn-sm" style="margin-left:auto" data-action="clear-history">Clear history</button></div>
      <div class="panel">${items.length ? items.map((item) => `<div class="history-item"><span class="mark ${item.correct ? 'ok' : 'no'}">${item.correct ? icon('check') : icon('xmark')}</span>
        <div><p>${h(item.prompt)}</p><small>${h(item.topic)} · ${h(item.type)} · ${timeAgo(item.at)}</small></div>
        <span class="small muted" style="text-align:right">${h(item.given || '—')}</span></div>`).join('') : '<div class="empty">No answers in this filter yet.</div>'}</div>`;
  }

  function renderProgress() {
    const k = kit();
    const answered = state.history.length;
    const correct = state.history.filter((x) => x.correct).length;
    const accuracy = answered ? Math.round((correct / answered) * 100) : 0;
    const days = Array.from({ length: 28 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (27 - i));
      const count = state.user.days[todayKey(d)] || 0;
      return `<i class="${count > 6 ? 'l3' : count > 3 ? 'l2' : count > 0 ? 'l1' : ''}" title="${todayKey(d)}: ${count} answers"></i>`;
    }).join('');
    const badges = [
      ['first-kit', 'seedling', 'First kit', 'Create a kit'],
      ['ten-questions', 'bullseye', 'Getting warm', '10 answers'],
      ['streak7', 'fire', 'On a roll', '7-day streak'],
      ['century', 'medal', 'Century', '100 answers']
    ];
    return `<div class="view-head"><div><h1>Your progress</h1><p>Mastery is built one answer at a time.</p></div></div>
      <div class="stat-grid"><div class="mini-stat"><b>${computeStreak()} ${icon('fire')}</b><span>day streak</span></div><div class="mini-stat"><b>${answered}</b><span>answers</span></div>
        <div class="mini-stat"><b>${accuracy}%</b><span>accuracy</span></div><div class="mini-stat"><b>${state.sessions.length}</b><span>sessions</span></div></div>
      <div class="dash-cols"><div class="panel"><div class="panel-head"><h3>Mastery by topic</h3></div>
        ${k ? arr(k.topics).map((t) => `<div class="topic-row"><b>${h(t.name)}</b><div class="bar"><i style="width:${pct(mastery(k, t.name))}%"></i></div><span>${pct(mastery(k, t.name))}%</span></div>`).join('') : '<p class="small muted">Create a kit to see topic mastery.</p>'}
      </div><div class="panel"><div class="panel-head"><h3>Last 28 days</h3></div><div class="heat">${days}</div>
        <p class="small muted" style="margin-top:14px">Each square is a day you answered questions. Darker means more practice.</p></div></div>
      <div class="panel" style="margin-top:20px"><div class="panel-head"><h3>Badges</h3></div><div class="badge-grid">
        ${badges.map(([id, iconName, name, detail]) => `<div class="badge-item ${state.achievements.some((a) => a.id === id) ? 'earned' : ''}"><span class="em">${icon(iconName)}</span><b>${name}</b><small>${detail}</small></div>`).join('')}</div></div>`;
  }

  function renderSettings() {
    const cfg = healthCache;
    return `<div class="view-head"><div><h1>Settings</h1><p>Make Kawe feel like yours.</p></div></div>
      <div class="dash-cols"><form class="panel" id="settingsForm"><div class="panel-head"><h3>Preferences</h3></div>
        <div class="field"><label for="displayName">Display name</label><input id="displayName" name="name" value="${h(state.user.name || '')}" maxlength="40"></div>
        <div class="field"><label for="languageSetting">Study language</label><select id="languageSetting" name="language">
          ${['English', 'Spanish', 'French', 'German', 'Portuguese', 'Italian', 'Hindi', 'Arabic', 'Mandarin', 'Japanese', 'Korean', 'Turkish', 'Vietnamese', 'Indonesian'].map((l) => `<option ${l === state.settings.language ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label for="dailyGoal">Daily answer goal</label><input id="dailyGoal" name="dailyGoal" type="number" min="1" max="100" value="${state.settings.dailyGoal}"></div>
        <div class="field"><label for="difficultySetting">Default difficulty</label><select id="difficultySetting" name="difficulty">
          ${['mixed', 'easy', 'medium', 'hard'].map((d) => `<option value="${d}" ${d === state.settings.difficulty ? 'selected' : ''}>${d[0].toUpperCase() + d.slice(1)}</option>`).join('')}</select></div>
        <button class="btn btn-primary" type="submit">Save preferences</button>
      </form>
      <div class="stack gap-16"><div class="panel"><div class="panel-head"><h3>AI generation</h3></div>
        <p class="small"><b>${cfg?.aiReady ? 'Online generation active' : 'Offline generation active'}</b></p>
        <p class="small muted">${cfg?.aiReady ? 'Your kits are generated with online AI and understand context better.' : 'Kawe uses its built-in generator. Everything works without a connection too.'}</p>
      </div>
      <div class="panel"><div class="panel-head"><h3>Your data</h3></div>
        <p class="small muted" style="margin-bottom:14px">Kits and progress live in this browser only. Export a backup before clearing site data.</p>
        <div class="row gap-8" style="flex-wrap:wrap"><button class="btn btn-ghost btn-sm" data-action="export">Download backup</button>
          <button class="btn btn-ghost btn-sm" data-action="import">Import backup</button>
          <button class="btn btn-danger btn-sm" data-action="reset">Reset everything</button></div>
        <input type="file" id="importInput" accept="application/json" class="hidden">
      </div></div></div>`;
  }

  let healthCache = { aiReady: false, model: null };
  async function refreshHealth() {
    const info = await health(true);
    healthCache = { aiReady: Boolean(info.aiReady), model: info.model || null };
    const chip = qs('#engineChip');
    if (chip) {
      const live = healthCache.aiReady;
      chip.classList.toggle('demo', !live);
      chip.innerHTML = `<i></i><span>${live ? 'AI ready' : 'Offline mode'}</span>`;
      chip.title = live ? 'AI generation is active' : 'Using the built-in generator';
    }
  }

  /* ------------------------------------------------------------- mounts */
  function mountView() {
    const k = kit();
    if (ui.view === 'create') mountCreate();
    if (ui.view === 'study' && ui.session && !ui.session.done) {
      const area = qs('#studyAnswer');
      if (area && !ui.session.feedback) area.focus();
    }
    if (ui.view === 'test' && ui.test && !ui.test.results) {
      ui.timer = setInterval(() => {
        ui.test.remaining -= 1;
        const el = qs('#testTimer');
        if (el) el.textContent = formatTime(ui.test.remaining);
        if (ui.test.remaining <= 0) {
          clearInterval(ui.timer); ui.timer = null;
          toast('Time is up — submitting your test.', 'warn');
          submitTest();
        }
      }, 1000);
    }
    if (k) checkAchievements();
  }
  function mountCreate() {
    const zone = qs('#dropzone');
    const input = qs('#fileInput');
    if (!zone || !input) return;
    zone.addEventListener('click', () => input.click());
    zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    ['dragenter', 'dragover'].forEach((evt) => zone.addEventListener(evt, (e) => { e.preventDefault(); zone.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((evt) => zone.addEventListener(evt, (e) => { e.preventDefault(); zone.classList.remove('over'); }));
    zone.addEventListener('drop', async (e) => {
      const files = Array.from(e.dataTransfer?.files || []);
      if (!files.length) return;
      toast(`Reading ${files.length} file${files.length > 1 ? 's' : ''}…`, 'info', 2000);
      const extracted = await extractFiles(files);
      ui.uploads.push(...extracted);
      render();
    });
    input.addEventListener('change', async (e) => {
      const extracted = await extractFiles(Array.from(e.target.files || []));
      ui.uploads.push(...extracted);
      e.target.value = '';
      render();
    });
    if (ui.generating) {
      let step = 0;
      const timer = setInterval(() => {
        const node = qs(`[data-gen-step="${step}"]`);
        if (node) node.classList.add('done');
        step += 1;
        const next = qs(`[data-gen-step="${step}"]`);
        if (next) next.classList.add('active');
        if (step >= 4) clearInterval(timer);
      }, 700);
      const first = qs('[data-gen-step="0"]');
      if (first) first.classList.add('active');
    }
  }

  /* -------------------------------------------------------- file parsing */
  async function extractFiles(files) {
    const out = [];
    for (const file of files) {
      const ext = file.name.split('.').pop().toLowerCase();
      let text = '';
      try {
        if (['txt', 'md', 'csv', 'json', 'text'].includes(ext)) text = await file.text();
        else if (ext === 'pdf') text = await extractPdf(file);
        else if (ext === 'docx') text = await extractDocx(file);
        else if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
          const dataUrl = await imageToDataUrl(file);
          const result = await api('ocr', { image: dataUrl });
          text = result.text || '';
          if (result.notice) toast(result.notice, 'warn', 6000);
        } else text = await file.text();
      } catch (error) {
        toast(`Could not read ${file.name}: ${error.message}`, 'warn', 6000);
        text = '';
      }
      out.push({ name: file.name, size: file.size, text: text.slice(0, 60000) });
    }
    return out;
  }
  async function extractPdf(file) {
    const pdfjs = await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const chunks = [];
    for (let i = 1; i <= Math.min(doc.numPages, 60); i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      chunks.push(content.items.map((item) => item.str || '').join(' '));
    }
    return chunks.join('\n');
  }
  async function extractDocx(file) {
    const module = await import('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/+esm');
    const JSZip = module.default;
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const entry = zip.file('word/document.xml');
    if (!entry) throw new Error('not a valid docx');
    const xml = await entry.async('string');
    return xml
      .replace(/<w:tab[^>]*>/g, ' ')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/\n{3,}/g, '\n\n').trim();
  }
  function imageToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('image read failed'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('image decode failed'));
        img.onload = () => {
          const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ------------------------------------------------------------ actions */
  async function generateKit(form) {
    const data = new FormData(form);
    const pasted = String(data.get('pasteText') || '').trim();
    const focus = String(data.get('focus') || '').trim();
    const material = [ui.uploads.map((f) => f.text).filter(Boolean).join('\n\n'), pasted].filter(Boolean).join('\n\n');
    if (!material && !focus) { toast('Add some notes, a file, or a topic to study.', 'warn'); return; }
    const language = String(data.get('language') || 'English');
    const difficulty = String(data.get('difficulty') || 'mixed');
    state.settings.language = language;
    state.settings.difficulty = difficulty;
    state.settings.focus = focus;
    saveState();
    ui.generating = true;
    render();
    try {
      const result = await api('kit', {
        material, focus, language, difficulty,
        subject: focus, sourceType: ui.uploads.length ? 'upload' : pasted ? 'paste' : 'topic',
        sourceNames: ui.uploads.map((f) => f.name)
      });
      ensureUsableKit(result);
      const newKit = normalizeKit(result, {
        material, focus, language,
        sourceType: ui.uploads.length ? 'upload' : pasted ? 'paste' : 'topic',
        sourceNames: ui.uploads.map((f) => f.name)
      });
      newKit.settings = { ...state.settings };
      ensureUsableKit(newKit);
      state.kits.unshift(newKit);
      state.activeKitId = newKit.id;
      ui.kitId = newKit.id;
      ui.uploads = [];
      ui.draft = { pasteText: '', focus: '', language, difficulty };
      ui.generating = false;
      saveState();
      toast('✨ Study kit ready. Start with a question.', 'info', 3500);
      go('overview');
    } catch (error) {
      ui.generating = false;
      render();
      toast(`Could not generate the kit: ${h(error.message)}`, 'error', 7000);
    }
  }

  function startStudy() {
    const k = kit();
    if (!k) { go('library'); return; }
    const settings = kitSettings(k);
    let pool = arr(k.questions).filter((q) => settings.types.includes(q.type));
    if (!pool.length) pool = arr(k.questions);
    const count = Math.min(Math.max(5, state.settings.dailyGoal), pool.length);
    pool = buildQueue({ ...k, questions: pool }, count);
    ui.session = {
      kitId: k.id, queue: pool, index: 0, answers: [], selected: null,
      answerText: '', feedback: null, hints: 0, hintText: '', hintFollow: '',
      checking: false, startedAt: Date.now(), done: false
    };
    render();
  }

  async function checkAnswer() {
    const k = kit();
    const s = ui.session;
    if (!k || !s || s.feedback || s.checking) return;
    const question = s.queue[s.index];
    const given = question.options ? (s.selected !== null ? arr(question.options)[s.selected] : '') : (qs('#studyAnswer')?.value || '');
    if (!given.trim()) { toast('Choose or type an answer first.', 'warn'); return; }
    s.checking = true;
    render();
    let feedback;
    if (question.type === 'multiple-choice' || question.type === 'true-false' || !healthCache.aiReady) {
      const correct = norm(given) === norm(question.answer) || norm(given).length === 1 && norm(question.answer).startsWith(norm(given));
      feedback = {
        correct,
        feedback: correct ? 'That is the idea.' : 'Close — compare your answer with the explanation.',
        explanation: question.explanation || `The key idea is: ${question.answer}`
      };
    } else {
      try {
        feedback = await api('feedback', {
          material: k.material, question: question.prompt, expected: question.answer,
          answer: given, type: question.type, explanation: question.explanation,
          language: kitSettings(k).language
        });
      } catch (error) {
        feedback = { correct: false, feedback: 'Could not evaluate that answer.', explanation: question.explanation };
      }
    }
    s.feedback = feedback;
    s.checking = false;
    s.answerText = given;
    s.answers.push({ questionId: question.id, prompt: question.prompt, topic: question.topic, given, correct: Boolean(feedback.correct), at: new Date().toISOString() });
    state.history.push({ kitId: k.id, questionId: question.id, prompt: question.prompt, topic: question.topic, type: question.type, given, expected: question.answer, correct: Boolean(feedback.correct), explanation: question.explanation, at: new Date().toISOString() });
    const delta = feedback.correct ? 0.12 : -0.16;
    k.mastery[question.topic] = clamp((k.mastery[question.topic] ?? 0) + delta, 0, 1);
    recordActivity();
    saveState();
    render();
  }

  function nextQuestion() {
    const s = ui.session;
    if (!s) return;
    s.index += 1;
    s.selected = null; s.answerText = ''; s.feedback = null; s.hintText = ''; s.hintFollow = '';
    if (s.index >= s.queue.length) {
      s.done = true;
      const k = kit();
      const correct = s.answers.filter((a) => a.correct).length;
      state.sessions.push({ id: uid('session'), kitId: s.kitId, date: new Date().toISOString(), total: s.answers.length, correct, mode: 'Smart Study' });
      if (k) {
        k.mastery = k.mastery || {};
        k.updatedAt = new Date().toISOString();
      }
      saveState();
    }
    render();
  }

  async function getHint() {
    const k = kit();
    const s = ui.session;
    if (!k || !s) return;
    const question = s.queue[s.index];
    s.hints += 1;
    try {
      const result = await api('hint', {
        material: k.material, question: question.prompt, topic: question.topic,
        hintNumber: s.hints, language: kitSettings(k).language
      });
      s.hintText = result.hint || 'Look again at the sentence that defines the key term.';
      s.hintFollow = result.followUp || '';
    } catch {
      s.hintText = 'Break the question down. Which detail from your notes answers the first part?';
    }
    render();
  }

  function rateCard(rating) {
    const k = kit();
    const f = ui.flash;
    if (!k || !f) return;
    const card = f.list[f.index];
    if (!card) return;
    const id = card.front;
    const previous = k.reviews[id] || { ef: 2.5, interval: 1, due: 0 };
    const r = Number(rating);
    const priorInterval = Number(previous.interval) > 0 ? Number(previous.interval) : 1;
    const ef = clamp((Number(previous.ef) || 2.5) + (0.1 - (2 - r) * 0.09), 1.3, 2.85);
    let interval;
    if (r === 0) interval = 0;
    else if (r === 1) interval = 1;
    else if (r === 2) interval = Math.max(1, Math.round(priorInterval * ef));
    else interval = Math.max(3, Math.round(priorInterval * ef * 1.35));
    const delay = r === 0 ? 60_000 : interval * 86_400_000;
    k.reviews[id] = { ef, interval, due: Date.now() + delay };
    recordActivity();
    saveState();
    toast(r === 0 ? 'Back in the pile shortly.' : r === 1 ? 'See you tomorrow.' : r === 2 ? 'Nice — spaced out.' : 'Great, long interval set.', 'info', 1600);
    f.index += 1; f.flipped = false;
    render();
  }

  function startTest(config) {
    const k = kit();
    if (!k) return;
    const count = Math.min(Number(config.count || 10), arr(k.questions).length);
    const questions = arr(k.questions).slice().sort(() => Math.random() - 0.5).slice(0, count);
    ui.test = { questions, remaining: Number(config.minutes || 10) * 60, answers: {}, results: null, started: Date.now() };
    render();
  }
  function submitTest(auto = false) {
    const k = kit();
    const t = ui.test;
    if (!k || !t || t.results) return;
    if (ui.timer) { clearInterval(ui.timer); ui.timer = null; }
    const review = t.questions.map((question, i) => {
      const checked = qs(`[name="q${i}"]:checked`);
      const field = checked || qs(`textarea[name="q${i}"]`);
      const given = field ? String(field.value || '').trim() : '';
      const correct = Boolean(given) && (norm(given) === norm(question.answer) || (question.type === 'short-answer' && tokenOverlap(given, question.answer) >= 0.45));
      state.history.push({ kitId: k.id, questionId: question.id, prompt: question.prompt, topic: question.topic, type: question.type, given, expected: question.answer, correct, explanation: question.explanation, at: new Date().toISOString() });
      k.mastery[question.topic] = clamp((k.mastery[question.topic] ?? 0) + (correct ? 0.08 : -0.1), 0, 1);
      return { prompt: question.prompt, given, answer: question.answer, explanation: question.explanation, correct };
    });
    const correct = review.filter((r) => r.correct).length;
    t.results = { correct, total: review.length, review };
    state.sessions.push({ id: uid('session'), kitId: k.id, date: new Date().toISOString(), total: review.length, correct, mode: auto ? 'Timed test (auto)' : 'Practice test' });
    recordActivity(); saveState(); render();
  }
  function tokenOverlap(a, b) {
    const aa = new Set(norm(a).split(/\s+/).filter((w) => w.length > 3));
    const bb = new Set(norm(b).split(/\s+/).filter((w) => w.length > 3));
    if (!bb.size) return 0;
    let hits = 0; bb.forEach((w) => { if (aa.has(w)) hits += 1; });
    return hits / bb.size;
  }

  function startGame(type) {
    const k = kit();
    if (!k) return;
    const cards = arr(k.flashcards).slice().sort(() => Math.random() - 0.5).slice(0, 8);
    if (type === 'match') {
      const pairs = cards.map((c, i) => ({ id: `p${i}`, term: c.front, definition: c.back }));
      ui.game = {
        type: 'match', left: pairs.slice().sort(() => Math.random() - 0.5),
        right: pairs.slice().sort(() => Math.random() - 0.5),
        selected: null, moves: 0, started: Date.now()
      };
    } else {
      ui.game = {
        type: 'guess', index: 0, score: 0, result: null,
        clues: cards.slice(0, 6).map((c) => ({ clue: c.back.length > 120 ? c.back.slice(0, 117) + '…' : c.back, answer: c.front.replace(/^What is /i, '').replace(/\?$/, '') }))
      };
    }
    render();
  }

  function openStudySettings() {
    const k = kit();
    if (!k) return;
    const settings = kitSettings(k);
    const types = [['multiple-choice', 'Multiple choice'], ['short-answer', 'Short answer'], ['true-false', 'True / false']];
    openModal({
      title: 'Smart Study settings',
      body: `<div class="q-settings"><div><b class="small">Question types</b><div class="row" style="margin-top:8px">
          ${types.map(([id, label]) => `<button class="toggle-pill ${settings.types.includes(id) ? 'on' : ''}" data-action="toggle-type" data-type="${id}">${label}</button>`).join('')}</div></div>
        <div class="field"><label for="modalDifficulty">Difficulty</label><select id="modalDifficulty">${['mixed', 'easy', 'medium', 'hard'].map((d) => `<option ${d === settings.difficulty ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
        <div class="field"><label for="modalFocus">Focus instruction</label><input id="modalFocus" value="${h(settings.focus || '')}" placeholder="e.g. only test me on mitochondria"></div>
        <div class="field"><label for="modalLanguage">Language</label><input id="modalLanguage" value="${h(settings.language || 'English')}"></div>
        <button class="btn btn-primary btn-block" id="saveStudySettings">Save settings</button></div>`,
      onMount(root, close) {
        qs('#saveStudySettings', root).addEventListener('click', () => {
          k.settings = {
            types: arr(k.settings?.types).length ? k.settings.types : [...state.settings.types],
            difficulty: qs('#modalDifficulty', root).value,
            focus: qs('#modalFocus', root).value.trim(),
            language: qs('#modalLanguage', root).value.trim() || 'English'
          };
          const active = qsa('[data-action="toggle-type"].on', root).map((b) => b.dataset.type);
          if (active.length) k.settings.types = active;
          saveState();
          close();
          toast('Study settings saved for this kit.', 'info', 2200);
          if (ui.view === 'study' && !ui.session) render();
        });
      }
    });
  }

  function askSocratic(message) {
    const k = kit();
    if (!k) return;
    const box = qs('#socraticReply');
    if (box) { box.classList.remove('hidden'); box.innerHTML = '<span class="spinner"></span> Thinking…'; }
    api('socratic', { material: k.material, focus: message, message, language: kitSettings(k).language })
      .then((result) => {
        const target = qs('#socraticReply');
        if (target) target.innerHTML = `<b>Kawe:</b> ${h(result.reply || 'Try explaining the idea in your own words first.')}`;
      })
      .catch(() => {
        const target = qs('#socraticReply');
        if (target) target.innerHTML = '<b>Kawe:</b> Start with what you already know about this idea, then name the part that feels uncertain.';
      });
  }

  /* ------------------------------------------------------------- events */
  document.addEventListener('click', async (event) => {
    const nav = event.target.closest('[data-view]');
    if (nav && !nav.dataset.action) {
      event.preventDefault();
      go(nav.dataset.view, { resetSession: true, resetTest: true, resetGame: true });
      return;
    }
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;

    if (action === 'go') { event.preventDefault(); go(target.dataset.view, { resetSession: true, resetTest: true, resetGame: true }); }
    else if (action === 'open-kit') { event.preventDefault(); go('overview', { kitId: target.dataset.id, resetSession: true, resetTest: true, resetGame: true }); }
    else if (action === 'delete-kit') {
      const id = target.dataset.id;
      confirmDialog('Delete this kit?', 'This removes the kit and its progress from this browser. This cannot be undone.', () => {
        state.kits = state.kits.filter((k) => k.id !== id);
        state.activeKitId = state.kits[0]?.id || null;
        ui.kitId = state.activeKitId; ui.session = null; ui.flash = null; ui.test = null; ui.game = null;
        saveState(); go(state.kits.length ? 'library' : 'create');
      }, 'Delete kit');
    }
    else if (action === 'pick-kit') { go('overview', { kitId: target.dataset.id }); }
    else if (action === 'start-study') startStudy();
    else if (action === 'study-settings') openStudySettings();
    else if (action === 'toggle-type') target.classList.toggle('on');
    else if (action === 'study-opt') {
      if (ui.session && !ui.session.feedback) { ui.session.selected = Number(target.dataset.index); render(); }
    }
    else if (action === 'study-check') checkAnswer();
    else if (action === 'study-next') nextQuestion();
    else if (action === 'study-hint') getHint();
    else if (action === 'socratic-open') {
      openModal({ title: 'Ask Kawe', body: `<form id="socraticModalForm" class="row gap-8"><input class="input" name="message" placeholder="What are you stuck on?" style="flex:1" required><button class="btn btn-primary btn-sm" type="submit">Ask</button></form><div id="socraticModalReply" class="hint-box hidden"></div>`,
        onMount(root) {
          qs('#socraticModalForm', root).addEventListener('submit', (e) => {
            e.preventDefault();
            const message = new FormData(e.target).get('message');
            const box = qs('#socraticModalReply', root);
            box.classList.remove('hidden'); box.innerHTML = '<span class="spinner"></span> Thinking…';
            const k = kit();
            api('socratic', { material: k?.material, focus: message, message, language: kitSettings(k).language })
              .then((result) => { box.innerHTML = `<b>Kawe:</b> ${h(result.reply || 'Try explaining it in your own words.')}`; })
              .catch(() => { box.innerHTML = '<b>Kawe:</b> Start with what you know, then name the uncertain part.'; });
          });
        }
      });
    }
    else if (action === 'flip') { if (ui.flash) { ui.flash.flipped = !ui.flash.flipped; render(); } }
    else if (action === 'rate') rateCard(target.dataset.rating);
    else if (action === 'review-all') { ui.flash = { kitId: kit()?.id, list: arr(kit()?.flashcards).slice(), index: 0, flipped: false }; render(); }
    else if (action === 'restart-cards') { ui.flash = null; render(); }
    else if (action === 'copy-guide') { const k = kit(); if (k) copy(guideAsMarkdown(k)); }
    else if (action === 'download-guide') { const k = kit(); if (k) download(`${safeName(k.title)}-study-guide.md`, guideAsMarkdown(k), 'text/markdown'); }
    else if (action === 'speak-summary') { if (isSpeaking()) { stopSpeaking(); render(); } else { speak(kit()?.summary || '', () => render()); render(); } }
    else if (action === 'speak-podcast') {
      if (isSpeaking()) { stopSpeaking(); render(); }
      else {
        const k = kit();
        const text = arr(k?.podcastScript).map((s) => `${s.speaker}: ${s.text}`).join('\n');
        speak(text, () => render()); render();
      }
    }
    else if (action === 'retest') { ui.test = null; render(); }
    else if (action === 'game-start') startGame(target.dataset.game);
    else if (action === 'match-pick') {
      const g = ui.game;
      if (!g || g.type !== 'match') return;
      const id = target.dataset.id;
      const side = target.dataset.side;
      if (g.selected && g.selected.id === id && g.selected.side !== side) {
        g.left = g.left.filter((p) => p.id !== id);
        g.right = g.right.filter((p) => p.id !== id);
        g.selected = null; g.moves += 1; render();
      } else { g.selected = { id, side }; render(); }
    }
    else if (action === 'clue-next') { ui.game.index += 1; ui.game.result = null; render(); }
    else if (action === 'filter-history') { ui.historyFilter = target.dataset.filter; render(); }
    else if (action === 'clear-history') confirmDialog('Clear history?', 'This removes all recorded answers but keeps your kits.', () => { state.history = []; saveState(); render(); }, 'Clear');
    else if (action === 'remove-file') { ui.uploads.splice(Number(target.dataset.index), 1); render(); }
    else if (action === 'export') download(`kawe-backup-${todayKey()}.json`, JSON.stringify(state, null, 2), 'application/json');
    else if (action === 'import') qs('#importInput')?.click();
    else if (action === 'reset') confirmDialog('Reset everything?', 'All kits, progress and settings in this browser will be erased.', () => { localStorage.removeItem(STORE); state = defaultState(); ui = { ...ui, kitId: null, session: null, flash: null, test: null, game: null, draft: { pasteText: '', focus: '', language: 'English', difficulty: 'mixed' } }; saveState(); go('create'); }, 'Reset');
    else if (action === 'open-settings') go('settings');
    else if (action === 'go-home') go('dashboard');
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (form.id === 'createForm') { event.preventDefault(); generateKit(form); }
    else if (form.id === 'testConfigForm') {
      event.preventDefault();
      const data = new FormData(form);
      startTest({ count: data.get('count'), minutes: data.get('minutes') });
    }
    else if (form.id === 'testForm') { event.preventDefault(); submitTest(); }
    else if (form.id === 'clueForm') {
      event.preventDefault();
      const g = ui.game;
      if (!g || g.type !== 'guess') return;
      const clue = g.clues[g.index];
      const given = String(new FormData(form).get('answer') || '');
      g.result = { correct: norm(given) === norm(clue.answer) || tokenOverlap(given, clue.answer) >= 0.5 };
      if (g.result.correct) g.score += 1;
      render();
    }
    else if (form.id === 'socraticForm') { event.preventDefault(); askSocratic(String(new FormData(form).get('message') || '')); }
    else if (form.id === 'settingsForm') {
      event.preventDefault();
      const data = new FormData(form);
      state.user.name = String(data.get('name') || 'Learner').trim() || 'Learner';
      state.settings.language = String(data.get('language') || 'English');
      state.settings.dailyGoal = clamp(Number(data.get('dailyGoal')) || 10, 1, 100);
      state.settings.difficulty = String(data.get('difficulty') || 'mixed');
      saveState(); toast('Preferences saved.', 'info', 2000); render();
    }
  });

  document.addEventListener('input', (event) => {
    if (event.target.id === 'studyAnswer' && ui.session) ui.session.answerText = event.target.value;
    if (['pasteText', 'focus', 'language', 'difficulty'].includes(event.target.id)) {
      ui.draft[event.target.id] = event.target.value;
    }
  });
  document.addEventListener('change', async (event) => {
    if (event.target.id === 'importInput') {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        const imported = JSON.parse(await file.text());
        if (!imported || !Array.isArray(imported.kits)) throw new Error('invalid backup');
        state = imported;
        ui.kitId = state.activeKitId || state.kits[0]?.id || null;
        saveState(); toast('Backup imported.', 'info', 2500); go('dashboard');
      } catch { toast('That file is not a valid Kawe backup.', 'error'); }
      event.target.value = '';
    }
  });
  document.addEventListener('blur', (event) => {
    const node = event.target;
    if (!node.matches?.('[data-guide-index]')) return;
    const k = kit();
    if (!k) return;
    const index = Number(node.dataset.guideIndex);
    if (k.studyGuide[index]) { k.studyGuide[index].body = node.textContent.trim(); saveState(); }
  }, true);

  /* ---------------------------------------------------------------- boot */
  function guideAsMarkdown(k) {
    return `# ${k.title}\n\n*${k.subject} · generated with Kawe*\n\n${arr(k.studyGuide).map((s) => `## ${s.heading}\n\n${s.body}`).join('\n\n')}\n\n## Key terms\n\n${arr(k.keyTerms).map((t) => `- **${t.term}:** ${t.definition}`).join('\n')}\n`;
  }
  function safeName(name) { return String(name || 'kawe').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

  async function boot() {
    await initCloud();
    const openedSample = seedSamples();
    ui.kitId = state.activeKitId || state.kits[0]?.id || null;
    await refreshHealth();
    if (openedSample) go('overview');
    else if (!location.hash) go('dashboard');
    else routeFromHash();
  }
  window.addEventListener('hashchange', routeFromHash);
  boot();
})();
