// What the crew tell each other, and you, when nobody is shooting. The story is in docs/STORY.md.
// Chapters are heard strictly in this order, each once, so each says again who and what it is about.
// Private stories are how you get to know one of them; they come in order too, one person at a time.
import type { Speaker } from './lines';

export interface Talk {
  id: string;
  kind: 'chapter' | 'private';
  /** Whose story it is. Null for chapters. */
  of: Speaker | null;
  /** The quiet moment it is for: the start of a run, open doors after a fight, or the results. */
  when: 'start' | 'doors' | 'results';
  /** Only once the player has won a run, beaten any boss, or reached the Graveyard. */
  needs?: 'won' | 'bossBeaten' | 'graveyard';
  lines: readonly { speaker: Speaker; text: string }[];
}

export const TALKS: readonly Talk[] = [
  // ---------- who we are up against ----------
  {
    id: 'chapter-01', kind: 'chapter', of: null, when: 'start',
    lines: [
      { speaker: 'static', text: 'A gang called Killswitch locked everybody out of their titans! They want money!' },
      { speaker: 'redline', text: 'Until we pay, the biggest one, the Colossus, keeps walking toward our city!' },
      { speaker: 'whiteout', text: 'So climb up, plug in by hand, and take the titans back.' },
      { speaker: 'whiteout', text: 'Next time, shoot it until it kneels. Then climb.' },
    ],
  },
  {
    id: 'chapter-02', kind: 'chapter', of: null, when: 'results',
    lines: [
      { speaker: 'cinder', text: 'Whenever you die, dear, we load a backup of you into a new body.' },
      { speaker: 'whiteout', text: 'The copy is from before the mission. That is why your upgrades are gone.' },
      { speaker: 'lodestone', text: "New bodies cost money. I'm keeping every receipt." },
    ],
  },
  {
    id: 'chapter-03', kind: 'chapter', of: null, when: 'start',
    lines: [
      { speaker: 'whiteout', text: 'Every titan you wreck is back the next day. Killswitch keeps a backup.' },
      { speaker: 'redline', text: 'A spare copy! Same trick we use on you! We break it, they load it!' },
      { speaker: 'static', text: 'Then we keep breaking things until we find that backup! Great radio!' },
    ],
  },

  // ---------- somebody gave them the password ----------
  {
    id: 'chapter-04', kind: 'chapter', of: null, when: 'doors',
    lines: [
      { speaker: 'static', text: 'How did Killswitch get into every titan? Somebody gave them the master password!' },
      { speaker: 'whiteout', text: 'Only five people knew it. All five are on this radio.' },
      { speaker: 'cinder', text: "Oh dear. That's us, isn't it?" },
    ],
  },
  {
    id: 'chapter-05', kind: 'chapter', of: null, when: 'results',
    lines: [
      { speaker: 'static', text: 'Somebody gave Killswitch the titan password. Cinder, do you ever lock your door?' },
      { speaker: 'cinder', text: 'Never in my life. How would the cat get in?' },
      { speaker: 'static', text: 'Folks, we have our first suspect!' },
    ],
  },
  {
    id: 'chapter-06', kind: 'chapter', of: null, when: 'start',
    lines: [
      { speaker: 'whiteout', text: "Somebody helped Killswitch break in. The refinery's back door was open that night." },
      { speaker: 'cinder', text: 'That was me, dear. The cat likes an evening walk.' },
      { speaker: 'redline', text: "I checked! The only footprints are the cat's! Cinder didn't do it!" },
    ],
  },
  {
    id: 'chapter-07', kind: 'chapter', of: null, when: 'doors',
    lines: [
      { speaker: 'lodestone', text: 'Redline, somebody gave Killswitch the titan password. Where were you that night?' },
      { speaker: 'redline', text: "Sorry, bad signal! I'm driving into a tunnel! Got to go, bye!" },
      { speaker: 'whiteout', text: 'She is on a roof. I can see her.' },
    ],
  },
  {
    id: 'chapter-08', kind: 'chapter', of: null, when: 'start',
    lines: [
      { speaker: 'redline', text: 'Fine! I never gave Killswitch the password! My secret is, I crashed the Stormcaller!' },
      { speaker: 'redline', text: "That giant lightning titan! I borrowed it for a race and blamed the wind!" },
      { speaker: 'cinder', text: 'We all knew, dear. You left your scarf on it.' },
    ],
  },
  {
    id: 'chapter-09', kind: 'chapter', of: null, when: 'doors',
    lines: [
      { speaker: 'static', text: 'Somebody helped Killswitch, and Lodestone sold them a whole box of keys! Explain!' },
      { speaker: 'lodestone', text: 'I never ask a customer what he wants to open. It would be rude.' },
      { speaker: 'whiteout', text: 'That is exactly what a guilty man would say.' },
    ],
  },
  {
    id: 'chapter-10', kind: 'chapter', of: null, when: 'results',
    lines: [
      { speaker: 'redline', text: "I found the keys Lodestone sold to Killswitch! They're tiny! What do they open?" },
      { speaker: 'lodestone', text: 'Bicycles. Four hundred bicycles. I charged them for titan keys.' },
      { speaker: 'cinder', text: 'You swindled the villains? Oh, well done!' },
    ],
  },
  {
    id: 'chapter-11', kind: 'chapter', of: null, when: 'start',
    lines: [
      { speaker: 'whiteout', text: 'I should have mentioned this sooner. I used to work for Killswitch.' },
      { speaker: 'redline', text: "The gang we're fighting? And you're telling us now?" },
      { speaker: 'whiteout', text: 'It was one week. I found out who they were and quit. Unpaid.' },
      { speaker: 'lodestone', text: 'They never paid you? Those monsters.' },
    ],
  },
  {
    id: 'chapter-12', kind: 'chapter', of: null, when: 'doors',
    lines: [
      { speaker: 'whiteout', text: 'I just remembered. Killswitch heard the titan password on the radio. On some show.' },
      { speaker: 'redline', text: "Static, you're the only one of us with a radio show!" },
      { speaker: 'static', text: 'I read it out live, as a joke! It was just the word password!' },
    ],
  },

  // ---------- how they take it ----------
  {
    id: 'chapter-13', kind: 'chapter', of: null, when: 'results',
    lines: [
      { speaker: 'static', text: 'I gave Killswitch the password live on air! But I only have one listener!' },
      { speaker: 'redline', text: 'You had two, Static! The other one was Killswitch!' },
      { speaker: 'cinder', text: 'You asked everybody except yourself, dear. Have some cake.' },
    ],
  },
  {
    id: 'chapter-14', kind: 'chapter', of: null, when: 'start',
    lines: [
      { speaker: 'whiteout', text: 'Static gave Killswitch the password, so we held a vote. He stays.' },
      { speaker: 'static', text: 'Really? Was it close?' },
      { speaker: 'whiteout', text: 'Nobody voted against you. Not even me. Do not read that out on air.' },
    ],
  },

  // ---------- the hunt for the backup ----------
  {
    id: 'chapter-15', kind: 'chapter', of: null, when: 'doors',
    lines: [
      { speaker: 'static', text: "I let Killswitch in, so I'll put it right! Let's delete their backup!" },
      { speaker: 'lodestone', text: 'The spare copy that brings every titan back? Where do they keep it?' },
      { speaker: 'static', text: 'No idea! But beat the Colossus, and I can trace them bringing it back!' },
    ],
  },
  {
    id: 'chapter-16', kind: 'chapter', of: null, when: 'start', needs: 'won',
    lines: [
      { speaker: 'static', text: 'You beat the Colossus, Killswitch loaded their backup, and I heard the signal!' },
      { speaker: 'redline', text: 'Where from? Say somewhere far, I want to drive!' },
      { speaker: 'static', text: 'The Titan Graveyard! The backup is hidden in the Graveyard!' },
      { speaker: 'lodestone', text: 'How odd. That is where I live.' },
    ],
  },
  {
    id: 'chapter-17', kind: 'chapter', of: null, when: 'doors',
    lines: [
      { speaker: 'redline', text: "Killswitch's backup is somewhere in the Graveyard! Lodestone, did you check your shop?" },
      { speaker: 'lodestone', text: 'My shop holds nothing but old titan parts. All of them quite dead.' },
      { speaker: 'cinder', text: 'What about the big humming one with the green light, dear?' },
    ],
  },
  {
    id: 'chapter-18', kind: 'chapter', of: null, when: 'results',
    lines: [
      { speaker: 'lodestone', text: "I have found Killswitch's backup. It was in my shop. They pay me rent." },
      { speaker: 'whiteout', text: 'You never asked what was in the box.' },
      { speaker: 'lodestone', text: 'They paid double for no questions! I was being professional!' },
    ],
  },
  {
    id: 'chapter-19', kind: 'chapter', of: null, when: 'start',
    lines: [
      { speaker: 'redline', text: "We've got the backup that brings Killswitch's titans back! Can I drive over it?" },
      { speaker: 'cinder', text: 'Pop it in my furnace, dear. Nothing has ever come back out.' },
      { speaker: 'lodestone', text: "Wait! They've paid until the end of the month!" },
    ],
  },
  {
    id: 'chapter-20', kind: 'chapter', of: null, when: 'start',
    lines: [
      { speaker: 'cinder', text: "We burned Killswitch's backup, dear. It turns out they had another one." },
      { speaker: 'whiteout', text: 'Careful people always do. But now they are scared of you.' },
      { speaker: 'lodestone', text: 'So scared, they have offered to pay us if we stop!' },
      { speaker: 'static', text: "Tell them no, live on air! And I've changed our password! It's password two!" },
    ],
  },

  // ---------- Static, and the one person who listens ----------
  {
    id: 'private-static-1', kind: 'private', of: 'static', when: 'doors',
    lines: [
      { speaker: 'static', text: 'I used to fix the radios inside titans! At night, I talked into them!' },
    ],
  },
  {
    id: 'private-static-2', kind: 'private', of: 'static', when: 'doors',
    lines: [
      { speaker: 'static', text: 'Nine years on air, every single night! And I have one listener! One!' },
      { speaker: 'lodestone', text: 'One customer is a start. Could you sell her something?' },
      { speaker: 'static', text: "I tried! She says she's happy with what she's got!" },
    ],
  },
  {
    id: 'private-static-3', kind: 'private', of: 'static', when: 'start',
    lines: [
      { speaker: 'static', text: 'My one listener wrote to me! She said, turn it down, I live upstairs!' },
      { speaker: 'static', text: 'I framed the letter! It hangs right over my desk!' },
    ],
  },
  {
    id: 'private-static-4', kind: 'private', of: 'static', when: 'doors',
    lines: [
      { speaker: 'static', text: "Know why I never stop talking? I don't like it when it's quiet." },
      { speaker: 'cinder', text: "Then don't stop. We'd only worry." },
    ],
  },
  {
    id: 'private-static-5', kind: 'private', of: 'static', when: 'results',
    lines: [
      { speaker: 'static', text: 'My one listener moved away. I still say good night to her, every show.' },
      { speaker: 'whiteout', text: 'I listen now. Every night. Do not make it a big thing.' },
    ],
  },

  // ---------- Cinder, his cat and his old machine ----------
  {
    id: 'private-cinder-1', kind: 'private', of: 'cinder', when: 'doors',
    lines: [
      { speaker: 'cinder', text: 'My cat is called Biscuit. He sleeps on the warm furnace, like a loaf.' },
    ],
  },
  {
    id: 'private-cinder-2', kind: 'private', of: 'cinder', when: 'doors',
    lines: [
      { speaker: 'cinder', text: 'Forty years I looked after one furnace, dear. People ask if I was lonely.' },
      { speaker: 'cinder', text: "A fire is good company. You feed it, and it's pleased to see you." },
    ],
  },
  {
    id: 'private-cinder-3', kind: 'private', of: 'cinder', when: 'start',
    lines: [
      { speaker: 'cinder', text: 'The Distiller is the big titan from my refinery. I call him my boy.' },
      { speaker: 'cinder', text: 'He used to hum when I came in each morning. I hummed back.' },
    ],
  },
  {
    id: 'private-cinder-4', kind: 'private', of: 'cinder', when: 'doors',
    lines: [
      { speaker: 'cinder', text: 'When the refinery closed, everybody went home. I stayed and watered the plants.' },
      { speaker: 'redline', text: 'Cinder, the whole place is a jungle now!' },
      { speaker: 'cinder', text: 'Yes, dear. I had rather a lot of time.' },
    ],
  },
  {
    id: 'private-cinder-5', kind: 'private', of: 'cinder', when: 'results',
    lines: [
      { speaker: 'cinder', text: "I can't watch when you fight the Distiller, dear. I raised that machine." },
      { speaker: 'cinder', text: 'But he would hate hurting people. So thank you, for stopping him.' },
    ],
  },

  // ---------- Whiteout and the shot he missed ----------
  {
    id: 'private-whiteout-1', kind: 'private', of: 'whiteout', when: 'doors',
    lines: [
      { speaker: 'whiteout', text: 'I have fired nine hundred shots in my life. I missed one.' },
      { speaker: 'redline', text: 'Which one? What happened? Tell me!' },
      { speaker: 'whiteout', text: 'No. It is still too soon.' },
    ],
  },
  {
    id: 'private-whiteout-2', kind: 'private', of: 'whiteout', when: 'doors',
    lines: [
      { speaker: 'whiteout', text: 'I guarded the shipyard for eleven years. Nothing ever happened. I loved it.' },
    ],
  },
  {
    id: 'private-whiteout-3', kind: 'private', of: 'whiteout', when: 'start',
    lines: [
      { speaker: 'whiteout', text: 'The only shot I ever missed was at a seagull. It had my sandwich.' },
      { speaker: 'cinder', text: 'Oh, you poor thing. What was in it?' },
      { speaker: 'whiteout', text: 'Cheese. It was very good cheese.' },
    ],
  },
  {
    id: 'private-whiteout-4', kind: 'private', of: 'whiteout', when: 'doors',
    lines: [
      { speaker: 'whiteout', text: 'That seagull I missed came back every day. I started packing two sandwiches.' },
    ],
  },
  {
    id: 'private-whiteout-5', kind: 'private', of: 'whiteout', when: 'results',
    lines: [
      { speaker: 'whiteout', text: 'That seagull I said I missed. I never miss. I let him go.' },
      { speaker: 'static', text: "That's beautiful! Can I tell my listeners?" },
      { speaker: 'whiteout', text: 'Certainly not. I have a reputation.' },
    ],
  },

  // ---------- Lodestone and his first medal ----------
  {
    id: 'private-lodestone-1', kind: 'private', of: 'lodestone', when: 'doors',
    lines: [
      { speaker: 'lodestone', text: 'Every medal on my chest is real. I should know. I paid for them.' },
    ],
  },
  {
    id: 'private-lodestone-2', kind: 'private', of: 'lodestone', when: 'doors',
    lines: [
      { speaker: 'lodestone', text: 'People ask why I wear a diving helmet. It was half price.' },
      { speaker: 'whiteout', text: 'He lives in a desert. There is no water.' },
    ],
  },
  {
    id: 'private-lodestone-3', kind: 'private', of: 'lodestone', when: 'start',
    lines: [
      { speaker: 'lodestone', text: 'Everything I own is for sale, except one small medal. Do not ask.' },
    ],
  },
  {
    id: 'private-lodestone-4', kind: 'private', of: 'lodestone', when: 'doors',
    lines: [
      { speaker: 'lodestone', text: 'Very well. The small medal I never sell is for swimming. I came third.' },
      { speaker: 'redline', text: 'Third is great! How many were swimming?' },
      { speaker: 'lodestone', text: 'Three. I did tell you that I came third.' },
    ],
  },
  {
    id: 'private-lodestone-5', kind: 'private', of: 'lodestone', when: 'results',
    lines: [
      { speaker: 'lodestone', text: 'When I won that swimming medal, my mother cheered until she lost her voice.' },
      { speaker: 'lodestone', text: 'I have bought sixty medals since then. Not one of them came with that.' },
    ],
  },

  // ---------- Redline and the ban ----------
  {
    id: 'private-redline-1', kind: 'private', of: 'redline', when: 'doors',
    lines: [
      { speaker: 'redline', text: 'They banned me from titan racing for speeding! In a race! Who does that?' },
    ],
  },
  {
    id: 'private-redline-2', kind: 'private', of: 'redline', when: 'doors',
    lines: [
      { speaker: 'redline', text: "Okay, the real reason I got banned? I didn't stop at the finish line!" },
      { speaker: 'redline', text: 'I stopped two towns later! They had to post me the trophy!' },
    ],
  },
  {
    id: 'private-redline-3', kind: 'private', of: 'redline', when: 'start',
    lines: [
      { speaker: 'redline', text: 'I put wheels on my school desk once! I was home before the bell!' },
      { speaker: 'cinder', text: 'And did you learn anything, dear?' },
      { speaker: 'redline', text: 'Yes! Corners!' },
    ],
  },
  {
    id: 'private-redline-4', kind: 'private', of: 'redline', when: 'doors',
    lines: [
      { speaker: 'redline', text: "Can you keep a secret? I'm scared of heights! I raced on rooftops!" },
      { speaker: 'redline', text: "That's why I go so fast! There's no time to look down!" },
    ],
  },
  {
    id: 'private-redline-5', kind: 'private', of: 'redline', when: 'results',
    lines: [
      { speaker: 'redline', text: 'After my ban, nobody would get in a car with me. Except Cinder.' },
      { speaker: 'cinder', text: 'I kept my eyes shut the whole way, dear.' },
      { speaker: 'redline', text: "And the next day he asked for another lift! So I'm staying with you." },
    ],
  },
];
