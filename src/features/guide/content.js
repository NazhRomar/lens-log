// Guide content. Each topic has an id (used in the URL), a section, and steps.
// A step may name an `art` key from ./illustrations.
//
// `section` is either a section id, or an object choosing the section by lens
// type ({ daily: ..., default: ... }); null hides the topic for that lens type.
//
// Writing style: one action per step, short sentences, imperative. Put the
// "why" in the tip, not the body.

export const DISCLAIMER = "General guidance only. Always follow your eye care professional's instructions.";

function newPairTitle(settings) {
  if (settings.lensType === 'biweekly') return 'Every 2 weeks';
  if (settings.lensType === 'monthly') return 'Every month';
  if (settings.lensType === 'quarterly') return 'Every 3 months';
  if (settings.lensType === 'yearly') return 'Every year';
  return `Every ${settings.replacementDays} days`;
}

const SECTIONS = [
  { id: 'routine', title: () => 'Daily routine' },
  { id: 'newPair', title: newPairTitle },
  { id: 'safety', title: () => 'Safety' },
  { id: 'know', title: () => 'Good to know' },
];

function sectionOf(topic, lensType) {
  const s = topic.section;
  if (s && typeof s === 'object') return lensType in s ? s[lensType] : s.default;
  return s;
}

// Topics and steps may have `when: (settings) => boolean` to show only for
// some users (e.g. colour lenses vs vision-correcting lenses).
const shown = (item, settings) => !item.when || item.when(settings);
const cosmetic = (s) => !!s.cosmetic;
const corrective = (s) => !s.cosmetic;

/** The guide's sections for the user's settings, each with its topics. Empty sections are left out. */
export function guideSections(settings) {
  return SECTIONS.map((section) => ({
    id: section.id,
    title: section.title(settings),
    topics: TOPICS.filter((t) => shown(t, settings) && sectionOf(t, settings.lensType) === section.id),
  })).filter((s) => s.topics.length > 0);
}

/** A topic's steps for the user's settings. */
export function topicSteps(topic, settings) {
  return settings ? topic.steps.filter((step) => shown(step, settings)) : topic.steps;
}

export const TOPICS = [
  {
    id: 'red-flags',
    section: null, // shown as its own card at the top
    title: 'Red flags',
    summary: 'Pain, redness, blur, light sensitivity',
    steps: [
      {
        title: 'Take your lenses out now',
        body: 'Pain, redness that stays, blurry vision, light sensitivity, discharge, or a feeling that something is stuck: remove both lenses.',
      },
      {
        title: 'Keep them out',
        body: 'Don’t put them back in, even if your eye feels better. Keep the lenses and case to show your eye doctor.',
      },
      {
        title: 'Call your eye doctor today',
        body: 'Lens-related infections can get worse within hours.',
        tip: 'Severe pain or sudden vision loss: go to urgent care.',
      },
    ],
  },

  // ---- Daily routine -------------------------------------------------------
  {
    id: 'before-you-start',
    section: 'routine',
    title: 'Before you start',
    summary: 'Clean, dry hands',
    steps: [
      {
        title: 'Wash your hands',
        body: 'Soap and water, 20 seconds. Use soap without moisturizer or perfume.',
      },
      {
        title: 'Dry them fully',
        body: 'Use a lint-free towel.',
        tip: 'Tap water must never touch your lenses or case.',
      },
      {
        title: 'Set up',
        body: 'Mirror, case and fresh solution within reach. Close the sink drain.',
      },
    ],
  },
  // Opening a pack: part of the daily routine for daily lenses (before putting in),
  // its own section for everyone else.
  {
    id: 'opening-pack',
    section: { daily: 'routine', default: 'newPair' },
    title: 'Opening a blister pack',
    summary: 'Check, peel, inspect',
    steps: [
      {
        title: 'Check the label',
        body: 'Right power for this eye, and not past the expiry date.',
        tip: 'Your left and right powers differ. Check every time.',
        when: corrective,
      },
      {
        title: 'Check the label',
        body: 'Right colour, and not past the expiry date.',
        when: cosmetic,
      },
      {
        title: 'Check the seal',
        body: 'Foil torn, or the pack leaked or dried out? Don’t use it.',
      },
      {
        title: 'Shake, then peel',
        body: 'Shake gently so the lens floats, hold the pack flat, peel the foil back slowly.',
      },
      {
        title: 'Slide the lens out',
        body: 'Use a clean fingertip, not nails or tweezers.',
      },
      {
        title: 'Inspect it',
        body: 'Torn, chipped or dirty: bin it and open another.',
        tip: 'Tap "Replace lenses" on Home so the countdown restarts.',
      },
    ],
  },

  {
    id: 'putting-in',
    section: 'routine',
    title: 'Putting lenses in',
    summary: '6 steps, same eye first every time',
    steps: [
      {
        title: 'Wash and dry your hands',
        body: 'Every time, no exceptions.',
        tip: 'Short, smooth nails avoid scratching the lens or your eye.',
      },
      {
        title: 'Check the lens',
        body: 'Rinse it with solution and look at it on your fingertip. Torn, chipped or dirty: throw it away.',
      },
      {
        title: 'Check it isn’t inside out',
        body: 'From the side it should look like a bowl. If the edges flare out like a lip, flip it.',
        art: 'insideOut',
      },
      {
        title: 'Hold your eye open',
        body: 'Pull the lower lid down with your middle finger. Hold the upper lid up with your other hand.',
      },
      {
        title: 'Place it and blink',
        body: 'Look up, set the lens on your eye, slowly let go, then blink a few times.',
        tip: 'Feels sharp or scratchy? Take it out, rinse it, try again.',
      },
      {
        title: 'Do the other eye',
        body: 'Always start with the same eye so left and right never get mixed up.',
      },
    ],
  },
  {
    id: 'taking-out',
    section: 'routine',
    title: 'Taking lenses out',
    summary: 'Look up, slide down, pinch',
    steps: [
      {
        title: 'Wash and dry your hands',
        body: 'Same as putting them in.',
      },
      {
        title: 'Look up and slide the lens down',
        body: 'Pull the lower lid down, then slide the lens onto the white of your eye with your index finger.',
        art: 'removePinch',
      },
      {
        title: 'Pinch it off',
        body: 'Use the pads of your thumb and index finger, not your nails.',
      },
      {
        title: 'Store it or bin it',
        body: 'Daily lenses: bin. Others: into a clean case with fresh solution, unless they’re due for replacement.',
        tip: 'Tap "Take lenses out" in Lens Log so your wear time is logged.',
      },
      {
        title: 'Stuck lens?',
        body: 'It’s usually dry. Blink, use lens-safe rewetting drops, wait a few minutes, try again.',
        tip: 'Can’t find it, or it hurts: see Red flags.',
      },
    ],
  },
  {
    id: 'cleaning',
    section: { daily: null, default: 'routine' }, // daily lenses are thrown away, not stored
    title: 'Cleaning and storage',
    summary: 'Rub, rinse, fresh solution, air-dry',
    steps: [
      {
        title: 'Rub and rinse',
        body: 'Lens in your palm, a few drops of solution, rub both sides gently. Rinse with more solution.',
        tip: 'Follow the rub and soak times on your solution’s label.',
      },
      {
        title: 'Fresh solution every time',
        body: 'Empty the case and refill it. Never top up old solution.',
      },
      {
        title: 'Solution only',
        body: 'No tap water, bottled water, homemade saline or saliva — ever.',
      },
      {
        title: 'Clean the case',
        body: 'After lenses go in: empty it, rinse with solution, wipe, and air-dry upside down with the caps off.',
        art: 'caseDry',
      },
      {
        title: 'Replace the case',
        body: 'At least every 3 months, or sooner if it’s cracked or dirty. Track it under Supplies.',
      },
      {
        title: 'Look after the bottle',
        body: 'Don’t let the tip touch anything. Close it after use. Bin it once it’s been open longer than the label says.',
        tip: 'Hydrogen peroxide solution: use only its own case, and never put it in your eye before it has finished neutralizing.',
      },
    ],
  },

  // ---- Safety --------------------------------------------------------------
  {
    id: 'sleep',
    section: 'safety',
    title: 'Sleeping and napping',
    summary: 'Lenses out before any sleep',
    steps: [
      {
        title: 'Out before any sleep',
        body: 'Including naps, the couch, buses and flights. Only exception: lenses your eye doctor prescribed for overnight wear.',
        tip: 'Lens Log asks if you slept in them when a session runs far past your limit.',
      },
      {
        title: 'Why',
        body: 'Closed eyes get less oxygen and germs get trapped under the lens. Sleeping in lenses makes a serious infection several times more likely.',
      },
      {
        title: 'Plan for long trips',
        body: 'Might fall asleep? Wear glasses. Carry glasses, a case and solution, or spare dailies.',
      },
      {
        title: 'Fell asleep in them?',
        body: 'Don’t pull them out dry. Use rewetting drops and blink until they move, then remove.',
      },
      {
        title: 'Rest your eyes',
        body: 'Glasses for the rest of the day. Bin dailies; clean and disinfect others before wearing again.',
      },
      {
        title: 'Watch for 2 days',
        body: 'Redness, pain, blur, light sensitivity or discharge: keep lenses out and call your eye doctor.',
        tip: 'See Red flags.',
      },
    ],
  },
  {
    id: 'never',
    section: 'safety',
    title: 'Never do this',
    summary: 'Sleep, water, sharing, overwearing',
    steps: [
      { title: 'Don’t sleep in them', body: 'Not even a short nap.' },
      {
        title: 'Keep water away',
        body: 'Take them out to shower, swim or use a hot tub. If water gets in: bin dailies, disinfect others.',
      },
      { title: 'Don’t overwear', body: 'Replace on schedule and stay under your daily limit.' },
      { title: 'Don’t share', body: 'Not even decorative lenses.' },
      { title: 'Don’t wear on a sore eye', body: 'Red, painful or blurry: lenses out. See Red flags.' },
    ],
  },
  {
    id: 'inside-out',
    section: 'safety',
    title: 'Inside-out check',
    summary: 'Edge shape and taco test',
    steps: [
      {
        title: 'Look at the edge',
        body: 'From the side: a smooth bowl is right. Edges flaring out like a lip means inside out.',
        art: 'insideOut',
      },
      {
        title: 'Taco test',
        body: 'Pinch it gently. Edges curl in like a taco: right way. Edges flop out: flip it.',
      },
      {
        title: 'Markings',
        body: 'Some lenses have tiny numbers near the edge. Readable from outside means it’s the right way.',
      },
      {
        title: 'Feels wrong in your eye?',
        body: 'Inside-out lenses feel uncomfortable or move around. Take it out, rinse, flip, retry.',
      },
    ],
  },
  {
    id: 'makeup',
    section: 'safety',
    title: 'Makeup and lenses',
    summary: 'Lenses in first, out first',
    steps: [
      { title: 'Lenses in first', body: 'Then makeup.' },
      { title: 'Eye-friendly products', body: 'No glitter or loose powder near the eyes. Keep eyeliner off the inner rim.' },
      { title: 'Sprays with eyes closed', body: 'Hairspray, setting spray, perfume.' },
      { title: 'Lenses out first', body: 'Then remove makeup.' },
      { title: 'Replace eye makeup', body: 'Mascara and liquid liner about every 3 months. Never share.' },
    ],
  },

  // ---- Good to know --------------------------------------------------------
  {
    id: 'storing',
    section: { daily: null, default: 'know' }, // daily lenses are never stored
    title: 'Storing unworn lenses',
    summary: 'Taking a break? How long they can stay in the case',
    steps: [
      {
        title: 'The clock keeps running',
        body: 'A 2-week or monthly lens expires that many days after opening, worn or not. Days in the case still count.',
      },
      {
        title: 'Up to a week: fine',
        body: 'Leave them closed in the case in fresh solution. Before wearing, rub, rinse and use fresh solution as usual.',
      },
      {
        title: 'Longer: check your solution',
        body: 'Each solution has a maximum storage time on its label, often between 7 and 30 days. Past that, replace the solution and disinfect again before wearing.',
        tip: 'Not sure? Refresh the solution at least once a week.',
      },
      {
        title: 'Hydrogen peroxide systems',
        body: 'Lenses can only sit in the neutralized solution for a limited time. Follow your system’s label exactly.',
      },
      {
        title: 'Long break? Start fresh',
        body: 'Away for weeks, or past the replacement date: bin the open pair and open a new pack when you’re back.',
        tip: 'Unopened blister packs keep until the expiry date on the box.',
      },
      {
        title: 'Always before wearing again',
        body: 'Check the lens isn’t dried out, torn or cloudy. If in doubt, throw it out.',
      },
    ],
  },
  {
    id: 'cosmetic',
    section: 'know',
    when: cosmetic,
    title: 'Colour and cosmetic lenses',
    summary: 'They expire, and need the same care',
    steps: [
      {
        title: 'They expire too',
        body: 'Every lens has a replacement schedule — daily, monthly, 3-month or yearly — printed on the box. Replace on time, even if it still looks fine.',
        tip: 'Unopened packs have their own expiry date on the box.',
      },
      {
        title: 'Same rules as any lens',
        body: 'Clean hands, fresh solution, no water, no sleeping in them. No correction doesn’t mean less risk.',
      },
      {
        title: 'Get them fitted',
        body: 'Lenses must fit the shape of your eye, even with zero power. In many countries they’re prescription-only.',
      },
      {
        title: 'Buy from a real supplier',
        body: 'Avoid costume shops, market stalls and unknown online sellers. Unregulated lenses are linked to serious eye injuries.',
      },
      {
        title: 'Vision can change a little',
        body: 'The coloured part can dim vision in low light or at the edges. Take care driving at night.',
      },
      {
        title: 'Never share',
        body: 'Not even for one evening. Lenses spread infections between eyes and people.',
      },
    ],
  },
  {
    id: 'common',
    section: 'know',
    title: 'Common knowledge',
    summary: 'Quick facts every wearer should know',
    steps: [
      {
        title: 'A lens can’t get lost behind your eye',
        body: 'A membrane covers the eye and stops it. It may slide under a lid; look the other way and it will come back.',
      },
      {
        title: 'Dropped a lens?',
        body: 'Daily: bin it. Others: rinse and disinfect it in fresh solution before wearing.',
      },
      {
        title: 'Only lens-safe eye drops',
        body: 'Use drops labelled for contact lenses. For any other drops, take lenses out first and wait as the label says.',
      },
      {
        title: 'Lenses and glasses prescriptions differ',
        body: 'Your glasses prescription can’t be used to buy lenses. Lenses need their own fitting.',
        when: corrective,
      },
      {
        title: 'Check-ups',
        body: 'See your eye doctor about once a year. Lens prescriptions usually expire after a year or two.',
      },
      {
        title: 'Keep glasses as backup',
        body: 'For sore eyes, illness, long trips, or when you run out of lenses.',
      },
      {
        title: 'Skip lenses when sick',
        body: 'With a cold, eye infection or pink eye, wear glasses until it clears. Start a fresh pair afterwards.',
      },
      {
        title: 'Screens dry your eyes',
        body: 'You blink less when focused. Every 20 minutes, look 20 feet away for 20 seconds, and blink fully.',
      },
      {
        title: 'Hands first, products after',
        body: 'Handle lenses before hand cream, sunscreen or anything oily. It smears onto the lens.',
      },
      {
        title: 'Dry air and smoke',
        body: 'Air conditioning, heaters, wind and smoke dry lenses out. Rewetting drops help.',
      },
    ],
  },
];

export function getTopic(id) {
  return TOPICS.find((t) => t.id === id);
}
