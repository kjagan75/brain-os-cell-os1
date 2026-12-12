import { NeuralLanguageBrain } from './language-brain.mjs';

const trainingPairs = [
  ['மரம்', 'tree'],
  ['நீர்', 'water'],
  ['வீடு', 'house'],
  ['பூ', 'flower'],
  ['நிலா', 'moon'],
  ['சூரியன்', 'sun'],
  ['பறவை', 'bird'],
  ['மீன்', 'fish']
];

const kural = 'அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு';
const dbPath = process.env.BRAIN_OS_NLE_DB || ':memory:';
const brain = new NeuralLanguageBrain({ dbPath });

try {
  const learned = trainingPairs.map(([ta, en]) => brain.trainAlignedPair(ta, en));
  const probe = brain.probeSentence(kural);
  const unknown = probe.filter((item) => !item.known).map((item) => item.input);
  const translated = probe.map((item) => item.outputs[0]?.token ?? '[no learned output]').join(' ');

  console.log(JSON.stringify({
    experiment: 'EHN Neural Language Experiment NLE-1',
    legacyThirukkuralEngineUsed: false,
    llmUsed: false,
    training: { type: 'explicitly aligned token pairs', examples: learned },
    heldOutInput: kural,
    predictedOutput: translated,
    unknownTamilTokens: unknown,
    interpretation: unknown.length === probe.length
      ? 'No translation learned: all Kural tokens are unseen by this direct-association baseline.'
      : 'Partial associative outputs only; not a validated translation.',
    metrics: brain.summary()
  }, null, 2));
} finally {
  brain.close();
}
