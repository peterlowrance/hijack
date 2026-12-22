// Who the crew are, for the video model: the square cut from the portrait, and the
// words for face, manner and voice. These words are part of every prompt, so one
// specialist looks and sounds the same in every clip. `sample` is what they say when
// a new reference voice is made for them. Say what you want, never what you do not
// want: the model paints every noun it reads.

const PORTRAITS = 'docs/concept/09-pilots';

export const CAST = {
  static: {
    portrait: `${PORTRAITS}/shock-static.jpg`, crop: [864, 336, 0], seed: 777,
    colours: 'electric yellow, black and dark indigo',
    who: 'a wiry radio pirate with wild hair, a headset and round lightning-bolt goggles',
    acts: 'leans toward the camera, head twitching, grinning wide, eyebrows jumping',
    voice: 'manic, middle-aged man with a raspy, fast, crackling pirate-radio-host voice', mood: 'with gleeful excitement',
    sample: "You're in! They never changed the default password. Go wreck something!",
  },
  cinder: {
    portrait: `${PORTRAITS}/fire-cinder.jpg`, crop: [864, 336, 0], seed: 777,
    colours: 'ember orange, deep maroon and black',
    who: 'a round-faced old furnace operator with bushy white eyebrows and a raised welding mask',
    acts: 'smiles warmly at the camera, eyes crinkling, nodding along',
    voice: 'kindly man in his seventies with a low, soft, husky grandfatherly voice, slow and gentle, with a mild English accent', mood: 'with cosy warmth',
    sample: "You tore the hatch right off, dear! Much quicker than guessing the password.",
  },
  whiteout: {
    portrait: `${PORTRAITS}/frost-whiteout.jpg`, crop: [864, 378, 0], seed: 777,
    colours: 'icy blue, white and black',
    who: 'a gaunt sniper in a fur-lined hood with a round scope over one eye',
    acts: 'looks straight into the camera, face almost still, one eyelid lowering slowly',
    voice: 'calm man in his forties with a low, quiet, dry, flat voice and an even pace', mood: 'in a bored deadpan',
    sample: "Your titan is about to explode. Enter the code. Or don't.",
  },
  lodestone: {
    portrait: `${PORTRAITS}/magnet-lodestone.jpg`, crop: [864, 318, 0], seed: 777,
    colours: 'violet, pale lilac and black',
    who: 'a heavy-jawed collector in a big round diving helmet with a monocle behind the glass, chest covered in medals',
    acts: 'presses close to the camera, mouth moving clearly behind the glass, monocle glinting, medals swinging',
    voice: 'huge old man with a very low, gravelly bass voice, slow and smug like a wealthy villain', mood: 'in a low purr',
    sample: "A titan with a giant machine gun. And we paid nothing for it.",
  },
  redline: {
    portrait: `${PORTRAITS}/overdrive-redline.jpg`, crop: [660, 690, 10], seed: 777,
    colours: 'white, cool grey and black',
    who: 'a young racer in a round helmet and goggles, dark hair and scarf whipping in the wind',
    acts: 'bounces in the seat, turning to the camera with a huge open grin, scarf flapping',
    voice: 'young woman with a bright, loud, breathless, rapid voice', mood: 'with reckless excitement',
    sample: "It's about to explode! Punch in the code! Quick, quick, quick!",
  },
};

/** For generate_video: the portrait is the exact first frame, and words alone describe the voice. */
export function framePrompt(speaker, text) {
  const c = CAST[speaker];
  return `For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.

integrated_multimodal_description: [Shot 1] 2D-animated, bold screen-printed comic-book style in ${c.colours}, a locked-off close-up of ${c.who}, as in <Picture 1>. The figure ${c.acts}. The ${c.voice} (S1) starts speaking at once, ${c.mood}: <d>[English] ${text}</d> The figure holds the expression, still facing the camera.

overall_soundscape: A single close voice through a small radio speaker with light, steady crackle.

non_diegetic_music: N/A`;
}

/** For generate_video_from_refs: the portrait gives the face, a recording gives the voice. */
export function refsPrompt(speaker, text) {
  const c = CAST[speaker];
  return `subject_definitions:
<Subject 1> is ${c.who}, in <Picture 1>.
<Audio 1> is the voice-timbre reference for <Subject 1> (S1).

summary:
[reference generation + audio reference] The target video shows <Subject 1> in one locked-off close-up, speaking one line to the camera.

retention_analysis:
<Subject 1> (appears in [Shot 1]): fully_preserved - the face, headgear, drawing style, colours and framing of <Picture 1> are retained.
<Audio 1>: reference - its vocal timbre guides the dialogue delivery of <Subject 1> without copying the original signal.

detailed_description:
The target video is 2D-animated, in the bold screen-printed comic-book style of <Picture 1>, in ${c.colours}.
[Shot 1] A locked-off close-up frames <Subject 1> exactly as in <Picture 1>. <Subject 1> ${c.acts}. The ${c.voice}, <Subject 1> (S1), starts speaking at once, ${c.mood}: <d>[English] ${text}</d> <Subject 1> holds the expression, still facing the camera.

overall_soundscape: A single close voice through a small radio speaker with light, steady crackle.

non_diegetic_music: N/A`;
}
