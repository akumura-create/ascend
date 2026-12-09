// What the app is built on: papers found on PubMed, what they say, and what the app does about it.
import { h } from './dom.js';
import { header } from './forms.js';

const PAPERS = [
  { title: 'Habits take about two months', cite: 'Singh et al., Healthcare, 2024 (systematic review and meta-analysis)', doi: '10.3390/healthcare12232488',
    finding: 'Median time to form a health habit was about 59–66 days, with a very wide range (4–335). Morning and self-chosen habits tended to be stronger.',
    app: 'Habits show a streak toward 66 days, and you choose your own.' },
  { title: 'Track it and record it', cite: 'Harkin et al., Psychological Bulletin, 2016 (138 randomised studies)', doi: '10.1037/bul0000025',
    finding: 'Prompting people to monitor progress improved goal attainment, with larger effects when progress was physically recorded or reported.',
    app: 'Daily check-ins, goal steps, reading log, Sunday Report and Yukino’s end-of-day review.' },
  { title: 'Decide in advance: if-then plans', cite: 'McWilliams et al., Health Psychology, 2019 (meta-analysis, smoking cessation)', doi: '10.1037/hea0000768',
    finding: 'Forming implementation intentions helped people quit smoking, though studies varied a lot. Evidence for other behaviours differs.',
    app: 'Each habit has an optional cue: when you will do it, decided in advance.' },
  { title: 'Sleep is training', cite: 'Bonnar et al., Sports Medicine, 2018 (systematic review, athletes)', doi: '10.1007/s40279-017-0832-x',
    finding: 'Of the sleep interventions reviewed, sleeping longer had the most beneficial effects on performance. The studies were small.',
    app: 'The schedule protects an 8.5 hour sleep window and a wind-down block.' },
  { title: 'Break up long sitting', cite: 'Chueh et al., BMJ Open, 2022 (systematic review)', doi: '10.1136/bmjopen-2021-050458',
    finding: 'Some trials found cognitive benefits from short activity breaks, but the evidence is limited and mixed.',
    app: 'Work-break quest and a daily walk block, without promising a sharper mind.' },
];

export function render(root) {
  root.append(header('From PubMed', 'Research'));
  root.append(h('div', { class: 'sub' }, 'Short summaries in plain words. Open the paper before treating any of it as settled.'));
  for (const p of PAPERS) {
    root.append(h('div', { class: 'card stack' },
      h('b', {}, p.title),
      h('div', {}, p.finding),
      h('div', { class: 'sub' }, `In the app: ${p.app}`),
      h('a', { class: 'small link', href: `https://doi.org/${p.doi}`, target: '_blank', rel: 'noopener' }, `${p.cite} · doi:${p.doi}`)));
  }
}
