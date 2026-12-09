// Stoic quotes in plain-English renderings of public-domain works, plus original "Inner Voice" lines.

const M = 'Marcus Aurelius', S = 'Seneca', E = 'Epictetus', V = 'Inner Voice';
const q = (text, by, ...tags) => ({ text, by, tags });

export const QUOTES = [
  q('The impediment to action advances action. What stands in the way becomes the way.', M, 'adversity'),
  q('You have power over your mind, not outside events. Realize this, and you will find strength.', M, 'self-control'),
  q('Waste no more time arguing what a good man should be. Be one.', M, 'discipline', 'effort'),
  q('At dawn, when you are reluctant to rise, tell yourself: I am rising to do the work of a human being.', M, 'discipline'),
  q('The happiness of your life depends on the quality of your thoughts.', M, 'self-control'),
  q('Do not act as if you had ten thousand years to live. Death hangs over you. While you live, be good.', M, 'time'),
  q('If it is not right, do not do it. If it is not true, do not say it.', M, 'self-control'),
  q('Confine yourself to the present.', M, 'time'),
  q('The best revenge is not to be like your enemy.', M, 'self-control'),
  q('Very little is needed to make a happy life; it is all within yourself, in your way of thinking.', M, 'self-control'),
  q('Never esteem anything as an advantage that makes you break your word or lose your self-respect.', M, 'discipline'),
  q('Think of yourself as dead. You have lived your life. Now take what is left and live it properly.', M, 'time'),
  q('What we do now echoes in how we become. Do each act as if it were your last.', M, 'time', 'effort'),
  q('Accept the things to which fate binds you, and love the people with whom fate brings you together.', M, 'adversity'),
  q('It is not death a man should fear, but never beginning to live.', M, 'time'),
  q('Loss is nothing else but change, and change is nature\'s delight.', M, 'adversity'),
  q('How much time he gains who does not look to see what his neighbour says or does.', M, 'time', 'self-control'),
  q('Be like the rocky headland on which the waves constantly break. It stands firm, and the water calms around it.', M, 'adversity'),
  q('Our life is what our thoughts make it.', M, 'self-control'),
  q('Let not your mind run on what you lack as much as on what you have already.', M, 'self-control'),

  q('We suffer more often in imagination than in reality.', S, 'adversity'),
  q('Luck is what happens when preparation meets opportunity.', S, 'effort'),
  q('It is not that we have a short time to live, but that we waste a lot of it.', S, 'time'),
  q('Difficulties strengthen the mind, as labour does the body.', S, 'adversity', 'effort'),
  q('No man is more unhappy than he who never faces adversity. He is not permitted to prove himself.', S, 'adversity'),
  q('Begin at once to live, and count each separate day as a separate life.', S, 'time'),
  q('He who is brave is free.', S, 'adversity'),
  q('While we wait for life, life passes.', S, 'time'),
  q('Fire tests gold; suffering tests brave men.', S, 'adversity'),
  q('A gem cannot be polished without friction, nor a man perfected without trials.', S, 'adversity', 'effort'),
  q('Most powerful is he who has himself in his own power.', S, 'self-control'),
  q('If a man knows not which port he sails to, no wind is favourable.', S, 'discipline'),
  q('Hang on to your youthful enthusiasms. You will be able to use them better when you are older.', S, 'effort'),
  q('Every new beginning comes from some other beginning\'s end.', S, 'time'),
  q('Associate with people who are likely to improve you.', S, 'discipline'),
  q('As long as you live, keep learning how to live.', S, 'discipline'),
  q('Nothing is so arduous that the human mind cannot conquer it, and constant practice makes it familiar.', S, 'effort'),
  q('Wherever there is a human being, there is an opportunity for kindness.', S, 'self-control'),

  q('No man is free who is not master of himself.', E, 'self-control'),
  q('First say to yourself what you would be; then do what you have to do.', E, 'discipline', 'effort'),
  q('It is not what happens to you, but how you react to it that matters.', E, 'adversity', 'self-control'),
  q('No great thing is created suddenly.', E, 'effort'),
  q('Difficulties are things that show what men are.', E, 'adversity'),
  q('Do not explain your philosophy. Embody it.', E, 'discipline'),
  q('Freedom is the only worthy goal in life. It is won by disregarding what lies beyond our control.', E, 'self-control'),
  q('He who laughs at himself never runs out of things to laugh at.', E, 'self-control'),
  q('Any person capable of angering you becomes your master.', E, 'self-control'),
  q('If you want to improve, be content to be thought foolish and stupid.', E, 'effort'),
  q('Wealth consists not in having great possessions, but in having few wants.', E, 'self-control'),
  q('The greater the difficulty, the more glory in surmounting it.', E, 'adversity', 'effort'),
  q('How long will you wait before you demand the best of yourself?', E, 'time', 'discipline'),

  q('Your limit is only where you stopped last time.', V, 'effort'),
  q('Nobody is coming. Get up anyway.', V, 'adversity', 'discipline'),
  q('The weight does not care how you feel. Lift it.', V, 'discipline', 'effort'),
  q('One more rep is how legends are built.', V, 'effort'),
  q('Discipline is choosing what you want most over what you want now.', V, 'discipline', 'self-control'),
  q('Fall seven times. Stand eight. Then train.', V, 'adversity'),
  q('The version of you that wins is forged on days like this.', V, 'effort'),
  q('You do not rise to the moment. You fall to your training.', V, 'discipline'),
  q('Quiet work. Loud results.', V, 'effort'),
  q('The pain of discipline weighs ounces. Regret weighs tons.', V, 'discipline'),
  q('Every streak starts with a single day. Make it today.', V, 'time', 'discipline'),
  q('Your shadow trained yesterday. Beat him.', V, 'effort'),
  q('Comfort is the enemy you can see. Excuses are the one you cannot.', V, 'self-control'),
  q('Bleed in training so you never break in battle.', V, 'effort', 'adversity'),
  q('Small daily wins become an unrecognizable you.', V, 'time', 'discipline'),
  q('The penalty is not punishment. It is proof you do not quit.', V, 'adversity'),
];

export const EPISODE_TITLES = [
  'The Weight Beneath', 'Iron Does Not Lie', 'First Blood on the Bar', 'The Quiet Hour', 'Forged at Dusk',
  'A Body Remembers', 'The Second Wind', 'Breaking the Floor', 'Shadow at My Back', 'The Grind Within',
  'Steel and Patience', 'Where the Burn Begins', 'Earth Answers Back', 'The Long Pull', 'Hands of Stone',
  'No Witnesses', 'The Last Rep', 'Heavier Than Yesterday', 'The Mountain Moves', 'Calm Before Iron',
  'A Promise Kept', 'Teeth Clenched, Eyes Forward', 'The Undertow Rises', 'Silent Ascent', 'Ashes and Chalk',
  'Through the Wall', 'The Crown of Sweat', 'Unbroken', 'Night Training', 'Becoming',
];

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function quoteOfDay(key) {
  return QUOTES[hash(key) % QUOTES.length];
}

export function quoteByTag(tag, seed = Date.now()) {
  const pool = QUOTES.filter((x) => x.tags.includes(tag));
  return pool[hash(String(seed) + tag) % pool.length];
}

export function randomQuote(exclude) {
  const pool = QUOTES.filter((x) => x !== exclude);
  return pool[Math.floor(Math.random() * pool.length)];
}
