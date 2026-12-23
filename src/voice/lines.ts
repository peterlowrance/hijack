// Every line the crew can say, in its final words. The id is also the name of its
// clip, public/voice/<id>.mp4. The clips are made by scripts/assets/voice.mjs, which
// renders a line again when its text has changed. Until then the game shows the new
// words as a subtitle without sound. When a moment has two lines from two people in a
// duo, the first one here speaks first.

export type Speaker = 'static' | 'cinder' | 'whiteout' | 'lodestone' | 'redline';

export interface Line {
  id: string;
  speaker: Speaker;
  /** What has to happen for this to be said. See moments.ts. */
  moment: string;
  /** What the player has just seen, in plain words. */
  situation: string;
  text: string;
  /** Makes a hacker joke. */
  callback: boolean;
}

export const LINES: readonly Line[] = [
  {
    id: 'first-steal-redline', speaker: 'redline', moment: 'first-steal', callback: false,
    situation: 'The player has just taken over their first titan of this run.',
    text: "First titan of the run, and it's yours! Now hit the gas!",
  },
  {
    id: 'first-steal-cinder', speaker: 'cinder', moment: 'first-steal', callback: false,
    situation: 'The player has just taken over their first titan of this run and is sitting in the cockpit.',
    text: 'Your first titan today, dear! Go and stomp on some soldiers.',
  },
  {
    id: 'steal-static', speaker: 'static', moment: 'steal', callback: true,
    situation: 'The player ripped the hatch off a titan, threw out the pilot and took the controls.',
    text: "You're in! They never changed the default password. Go wreck something!",
  },
  {
    id: 'steal-cinder', speaker: 'cinder', moment: 'steal', callback: true,
    situation: 'The player tore the hatch off a titan and climbed into the cockpit.',
    text: 'You tore the hatch right off, dear! Much quicker than guessing the password.',
  },
  {
    id: 'steal-static-2', speaker: 'static', moment: 'steal', callback: false,
    situation: 'The player threw the pilot out of a titan and is now driving it.',
    text: "You threw out the pilot! He's walking home tonight, folks. The titan's yours!",
  },
  {
    id: 'steal-whiteout', speaker: 'whiteout', moment: 'steal', callback: true,
    situation: 'The player plugged into a titan, and the pilot flew out through the open hatch.',
    text: 'The titan is yours. The pilot has been logged out. Through the roof.',
  },
  {
    id: 'steal-lodestone', speaker: 'lodestone', moment: 'steal', callback: false,
    situation: 'The player has just taken the controls of a titan.',
    text: "You're driving the titan now. Don't scratch it, I've already found a buyer!",
  },
  {
    id: 'steal-redline', speaker: 'redline', moment: 'steal', callback: false,
    situation: 'The player has just sat down at the controls of a titan.',
    text: "You've got the controls! The big pedal makes it go! Press that one!",
  },
  {
    id: 'steal-cinder-2', speaker: 'cinder', moment: 'steal', callback: false,
    situation: "The player threw the pilot out and sat down in the titan's seat.",
    text: "It's your titan now. The last pilot left the seat nice and warm.",
  },
  {
    id: 'steal-redline-2', speaker: 'redline', moment: 'steal', callback: true,
    situation: 'The player drove the plug of their grapple cable into a titan, and it now obeys them.',
    text: 'One cable, one plug, and the giant robot does what you say! Love it!',
  },
  {
    id: 'steal-furnace-static', speaker: 'static', moment: 'steal-furnace', callback: false,
    situation: 'The player stole the Furnace, the titan with twin flamethrowers.',
    text: "You're in! That's a flamethrower titan. Go burn something!",
  },
  {
    id: 'steal-furnace-cinder', speaker: 'cinder', moment: 'steal-furnace', callback: false,
    situation: 'The player hacked the Furnace, the titan with twin flamethrowers.',
    text: "You're in the flamethrower titan, dear. Point it at anything that looks cold.",
  },
  {
    id: 'steal-minigun-lodestone', speaker: 'lodestone', moment: 'steal-minigun', callback: false,
    situation: 'The player stole the Minigun Brute, the titan with a huge rotary cannon.',
    text: 'A titan with a giant machine gun, and we paid nothing for it!',
  },
  {
    id: 'steal-minigun-whiteout', speaker: 'whiteout', moment: 'steal-minigun', callback: false,
    situation: 'The player hacked the Minigun Brute, the titan with a huge rotary cannon.',
    text: "This titan's machine gun fires hundreds of bullets. One may even hit something.",
  },
  {
    id: 'steal-railgun-whiteout', speaker: 'whiteout', moment: 'steal-railgun', callback: false,
    situation: 'The player stole the Railgun Sniper, the titan with one very long, slow, powerful gun.',
    text: 'You hacked the sniper titan. One huge shot at a time. Try aiming.',
  },
  {
    id: 'steal-railgun-static', speaker: 'static', moment: 'steal-railgun', callback: false,
    situation: 'The player hacked the Railgun Sniper, the titan with one very long, slow, powerful gun.',
    text: 'The sniper titan! One shot, one enormous bang! Hush, everyone, our hacker is aiming!',
  },
  {
    id: 'steal-artillery-whiteout', speaker: 'whiteout', moment: 'steal-artillery', callback: false,
    situation: 'The player stole the Artillery titan, which carries missile racks on its shoulders.',
    text: 'You hacked the titan covered in missiles. Very subtle.',
  },
  {
    id: 'steal-artillery-redline', speaker: 'redline', moment: 'steal-artillery', callback: false,
    situation: 'The player hacked the Artillery titan, which carries missile racks on its shoulders.',
    text: "This titan's got missiles on both shoulders! Fire them all! Then fire more!",
  },
  {
    id: 'steal-duelist-cinder', speaker: 'cinder', moment: 'steal-duelist', callback: false,
    situation: 'The player stole the Duelist, the titan that fights with a giant blade.',
    text: 'That titan has a giant sword, dear. Carve them like a roast!',
  },
  {
    id: 'steal-duelist-lodestone', speaker: 'lodestone', moment: 'steal-duelist', callback: false,
    situation: 'The player hacked the Duelist, the titan that fights with a giant blade.',
    text: 'A titan with a sword bigger than my house! Swing it, then sell it!',
  },
  {
    id: 'steal-bulwark-lodestone', speaker: 'lodestone', moment: 'steal-bulwark', callback: false,
    situation: 'The player stole the Bulwark, the titan that carries a shield and a shotgun.',
    text: "This titan has a shield and a shotgun. I'll take both, thank you!",
  },
  {
    id: 'steal-bulwark-cinder', speaker: 'cinder', moment: 'steal-bulwark', callback: false,
    situation: 'The player hacked the Bulwark, the titan that carries a shield and a shotgun.',
    text: 'This titan carries a lovely big shield. Like an umbrella, but for bullets.',
  },
  {
    id: 'steal-tesla-static', speaker: 'static', moment: 'steal-tesla', callback: false,
    situation: 'The player stole the Tesla Walker, the four-legged titan that fires lightning.',
    text: 'You hacked the lightning titan! Zap everyone! Oh, I love this one!',
  },
  {
    id: 'steal-tesla-whiteout', speaker: 'whiteout', moment: 'steal-tesla', callback: false,
    situation: 'The player hacked the Tesla Walker, the four-legged titan that fires lightning.',
    text: 'This titan has four legs and shoots lightning. I never liked spiders.',
  },
  {
    id: 'steal-bomber-redline', speaker: 'redline', moment: 'steal-bomber', callback: false,
    situation: 'The player stole the Bomber, the titan with bombs and jump-jets.',
    text: 'This titan jumps and drops bombs! Get up there and flatten somebody!',
  },
  {
    id: 'steal-bomber-static', speaker: 'static', moment: 'steal-bomber', callback: false,
    situation: 'The player hacked the Bomber, the titan with bombs and jump-jets.',
    text: "It's the bomber titan! It jumps, it drops bombs, it ruins picnics!",
  },
  {
    id: 'steal-second-whiteout', speaker: 'whiteout', moment: 'steal-second', callback: true,
    situation: 'The player ejected from one titan and stole a second before touching the ground.',
    text: "Two titans, never touched the ground. That's called lateral movement.",
  },
  {
    id: 'steal-second-lodestone', speaker: 'lodestone', moment: 'steal-second', callback: false,
    situation: 'The player flew out of one titan and took another one before landing.',
    text: 'You hacked another titan before you even landed! Hack one, get one free!',
  },
  {
    id: 'steal-second-redline', speaker: 'redline', moment: 'steal-second', callback: false,
    situation: 'The player went straight from one titan to the next through the air.',
    text: "You changed titans in mid-air! Now that's a pit stop!",
  },
  {
    id: 'steal-second-cinder', speaker: 'cinder', moment: 'steal-second', callback: false,
    situation: 'The player left one titan and climbed into another without landing in between.',
    text: 'Straight from one titan into the next! Your feet never touched the floor.',
  },
  {
    id: 'steal-second-static', speaker: 'static', moment: 'steal-second', callback: false,
    situation: 'The player hacked a second titan before touching the ground.',
    text: "Two titans in one jump, folks! The ground hasn't seen you in ages!",
  },
  {
    id: 'steal-second-whiteout-2', speaker: 'whiteout', moment: 'steal-second', callback: false,
    situation: 'The player flew from an exploding titan straight into another one.',
    text: 'You left one titan and landed in another. Some people take the stairs.',
  },
  {
    id: 'steal-chain-whiteout', speaker: 'whiteout', moment: 'steal-chain', callback: false,
    situation: 'The player has stolen several titans in a row without landing, and the damage counter keeps climbing.',
    text: "Every titan you hack without landing makes you hit harder. So don't land.",
  },
  {
    id: 'steal-chain-lodestone', speaker: 'lodestone', moment: 'steal-chain', callback: false,
    situation: 'The player has stolen a long string of titans without once touching the ground.',
    text: 'Titan after titan, and you never landed! I want the complete collection!',
  },
  {
    id: 'steal-chain-static', speaker: 'static', moment: 'steal-chain', callback: false,
    situation: 'The player has hacked several titans without landing, and each one raises their damage.',
    text: "Another titan, still no landing! You're hitting harder every time! The phones are exploding!",
  },
  {
    id: 'steal-chain-redline', speaker: 'redline', moment: 'steal-chain', callback: false,
    situation: 'The player keeps going from titan to titan through the air, and the damage counter climbs.',
    text: "You still haven't landed! Your damage keeps going up! Never, ever touch the ground!",
  },
  {
    id: 'steal-chain-cinder', speaker: 'cinder', moment: 'steal-chain', callback: false,
    situation: 'The player has been in the air for several titans in a row and gets stronger with each.',
    text: 'Still up there, dear? Every titan makes you stronger. Supper can wait.',
  },
  {
    id: 'steal-chain-whiteout-2', speaker: 'whiteout', moment: 'steal-chain', callback: false,
    situation: 'The player hacked yet another titan without landing, which raised their damage again.',
    text: 'Yet another titan in mid-air. Your damage is up. The floor misses you.',
  },
  {
    id: 'titan-low-redline', speaker: 'redline', moment: 'titan-low', callback: false,
    situation: "The player's titan is badly damaged: the cockpit glass is cracked and alarms are flashing.",
    text: "Your titan's falling apart! So what? Drive it harder!",
  },
  {
    id: 'titan-low-lodestone', speaker: 'lodestone', moment: 'titan-low', callback: false,
    situation: "The player's titan has taken heavy damage and will not last much longer.",
    text: "Your titan's nearly wrecked! Start shopping for the next one.",
  },
  {
    id: 'titan-low-cinder', speaker: 'cinder', moment: 'titan-low', callback: false,
    situation: "The player's titan is badly damaged, and its eject code can already be typed.",
    text: "Oh, this titan won't last much longer. Get that eject code ready.",
  },
  {
    id: 'titan-low-whiteout', speaker: 'whiteout', moment: 'titan-low', callback: false,
    situation: "The player's titan is badly damaged: the cockpit glass is cracked and alarms are flashing.",
    text: 'Those alarms mean your titan is dying. The cracked glass was a hint.',
  },
  {
    id: 'titan-low-static', speaker: 'static', moment: 'titan-low', callback: false,
    situation: "The player's titan has taken heavy damage and pieces are coming off it.",
    text: "We're losing bits of your titan! If you find a leg, call the station!",
  },
  {
    id: 'titan-doomed-whiteout', speaker: 'whiteout', moment: 'titan-doomed', callback: false,
    situation: "The player's titan has no health left and a short countdown to its explosion is running.",
    text: "Your titan is about to explode. Enter the code. Or don't.",
  },
  {
    id: 'titan-doomed-static', speaker: 'static', moment: 'titan-doomed', callback: false,
    situation: "The player's titan is seconds from exploding and the code to fire its final attack is on screen.",
    text: "Your titan's about to blow! Enter the code to go out with a bang!",
  },
  {
    id: 'titan-doomed-redline', speaker: 'redline', moment: 'titan-doomed', callback: false,
    situation: 'The countdown to the titan exploding is running and the player has not finished the code.',
    text: "It's about to explode! Punch in the code! Quick, quick, quick!",
  },
  {
    id: 'titan-doomed-cinder', speaker: 'cinder', moment: 'titan-doomed', callback: false,
    situation: "The player's titan is seconds from exploding, and the code is on screen.",
    text: "Your titan's about to blow, dear. Type in the code, nice and quickly.",
  },
  {
    id: 'titan-doomed-lodestone', speaker: 'lodestone', moment: 'titan-doomed', callback: false,
    situation: 'The titan explodes in a few seconds. With the code it goes out in one last huge attack.',
    text: 'This titan explodes in seconds! Type the code and make it worth something!',
  },
  {
    id: 'titan-doomed-redline-2', speaker: 'redline', moment: 'titan-doomed', callback: false,
    situation: 'The countdown to the titan exploding is running and the player has not finished the code.',
    text: "Type the code! I could've typed it twice by now!",
  },
  {
    id: 'ult-first-cinder', speaker: 'cinder', moment: 'ult-first', callback: true,
    situation: "The player entered a titan's code for the first time, and the titan is destroying itself in one huge attack.",
    text: "It's supposed to explode, dear. That's not a bug, it's a feature!",
  },
  {
    id: 'ult-static', speaker: 'static', moment: 'ult', callback: true,
    situation: 'The player finished the code, and the titan fired its biggest attack, which destroys it.',
    text: 'Code accepted! Your titan just blew itself up in one giant attack!',
  },
  {
    id: 'ult-whiteout', speaker: 'whiteout', moment: 'ult', callback: false,
    situation: "The player's titan fired its one huge final attack and is being destroyed by it.",
    text: "That was your titan's biggest attack. It destroys the titan too. Worth it.",
  },
  {
    id: 'ult-cinder', speaker: 'cinder', moment: 'ult', callback: false,
    situation: 'The player entered the code, and the titan destroyed itself in one huge attack.',
    text: 'You entered the code and your titan went up beautifully. Such lovely colours.',
  },
  {
    id: 'ult-lodestone', speaker: 'lodestone', moment: 'ult', callback: false,
    situation: 'The titan was used up by its own biggest attack.',
    text: 'That one attack cost a whole titan! Luckily, somebody else was paying.',
  },
  {
    id: 'ult-redline', speaker: 'redline', moment: 'ult', callback: false,
    situation: 'The player typed the code and the titan blew up in one huge attack.',
    text: 'You typed the code and boom! Fastest way to get rid of a titan!',
  },
  {
    id: 'ult-whiteout-2', speaker: 'whiteout', moment: 'ult', callback: true,
    situation: 'The player finished the code, and the titan destroyed itself in one huge attack.',
    text: 'The code was correct. The titan is gone. So is everything near it.',
  },
  {
    id: 'eject-redline', speaker: 'redline', moment: 'eject', callback: false,
    situation: 'The player has been launched high into the air out of an exploding titan.',
    text: "You're out, and you're flying! Pick your next titan before you land!",
  },
  {
    id: 'eject-whiteout', speaker: 'whiteout', moment: 'eject', callback: true,
    situation: 'The player ejected, and the titan they were in blew up behind them.',
    text: "You're out. Your titan blew up. I hope you saved your work.",
  },
  {
    id: 'eject-cinder', speaker: 'cinder', moment: 'eject', callback: false,
    situation: 'The player has been launched high into the air and can see the whole place.',
    text: "Up you go! Look for another titan while you've got the view.",
  },
  {
    id: 'eject-static', speaker: 'static', moment: 'eject', callback: false,
    situation: 'The player was shot into the sky as the titan under them exploded.',
    text: "We have lift-off! You're in the sky, and your titan's in pieces!",
  },
  {
    id: 'eject-lodestone', speaker: 'lodestone', moment: 'eject', callback: false,
    situation: 'The player is flying high above the fight and can choose where to come down.',
    text: "You're flying! Look down and choose the next titan. The expensive one, please.",
  },
  {
    id: 'eject-redline-2', speaker: 'redline', moment: 'eject', callback: false,
    situation: 'The player has been launched very high and very fast out of an exploding titan.',
    text: 'Look how high you are! Nobody gives out speeding tickets up there! I checked!',
  },
  {
    id: 'thrown-out-redline', speaker: 'redline', moment: 'thrown-out', callback: true,
    situation: 'The countdown ran out before the player finished the code, so the exploding titan threw them out.',
    text: 'Too slow with the code! The titan blew up and kicked you out!',
  },
  {
    id: 'thrown-out-lodestone', speaker: 'lodestone', moment: 'thrown-out', callback: false,
    situation: 'The titan exploded without its final attack because the player did not enter the code.',
    text: 'You never entered the code! That titan blew up for nothing. Such waste!',
  },
  {
    id: 'thrown-out-cinder', speaker: 'cinder', moment: 'thrown-out', callback: false,
    situation: 'The titan blew up before the player had typed the code, and threw them out.',
    text: 'Oh, you ran out of time. Type the code a little sooner next time.',
  },
  {
    id: 'thrown-out-whiteout', speaker: 'whiteout', moment: 'thrown-out', callback: true,
    situation: 'The countdown ran out before the code was typed, and the explosion threw the player out.',
    text: 'You took too long, so the titan timed you out. With fire.',
  },
  {
    id: 'foot-low-cinder', speaker: 'cinder', moment: 'foot-low', callback: false,
    situation: 'The player is on foot with very little health left.',
    text: "You're badly hurt, dear. Kill someone up close to heal.",
  },
  {
    id: 'foot-low-static', speaker: 'static', moment: 'foot-low', callback: false,
    situation: 'The player is on foot, nearly dead, with enemies around.',
    text: "You're almost dead, and that's bad for ratings! Kill somebody close to heal!",
  },
  {
    id: 'foot-low-redline', speaker: 'redline', moment: 'foot-low', callback: false,
    situation: 'The player is on foot with very little health left.',
    text: "You're nearly dead! Finish a soldier up close and you'll heal! Now, now, now!",
  },
  {
    id: 'foot-low-whiteout', speaker: 'whiteout', moment: 'foot-low', callback: false,
    situation: 'The player is on foot, nearly dead, and only close kills give health back.',
    text: 'You are almost dead. Close kills heal you. Standing there does not.',
  },
  {
    id: 'foot-low-lodestone', speaker: 'lodestone', moment: 'foot-low', callback: false,
    situation: 'The player is on foot and almost out of health.',
    text: "Kill a soldier up close, quickly! It heals you, and it's free!",
  },
  {
    id: 'revive-static', speaker: 'static', moment: 'revive', callback: true,
    situation: 'The player died, but a revive put them back on their feet in the same fight.',
    text: 'You died, so we turned you off and on again. Welcome back!',
  },
  {
    id: 'revive-cinder', speaker: 'cinder', moment: 'revive', callback: false,
    situation: 'The player died, but a revive put them back on their feet in the same fight.',
    text: 'You died just now, dear. I gave you a thump and you started again.',
  },
  {
    id: 'revive-lodestone', speaker: 'lodestone', moment: 'revive', callback: false,
    situation: 'The player died and was brought back at once by a revive.',
    text: "You died, and we brought you back. I'm adding it to your bill.",
  },
  {
    id: 'revive-redline', speaker: 'redline', moment: 'revive', callback: false,
    situation: 'The player died and is already up and fighting again.',
    text: "You were dead for two seconds! That's my new favourite record! Get moving!",
  },
  {
    id: 'close-kill-save-lodestone', speaker: 'lodestone', moment: 'close-kill-save', callback: false,
    situation: 'The player was nearly dead, then killed an enemy at close range and got health back.',
    text: 'That close kill gave you health! Their loss, our profit!',
  },
  {
    id: 'close-kill-save-cinder', speaker: 'cinder', moment: 'close-kill-save', callback: false,
    situation: 'A close-range kill healed the player just before they would have died.',
    text: 'That close kill patched you right up, dear. Better than soup!',
  },
  {
    id: 'close-kill-save-static', speaker: 'static', moment: 'close-kill-save', callback: false,
    situation: 'The player was nearly dead, and a close-range kill gave them health back.',
    text: "Back from the brink! One close kill and your health's climbing the charts!",
  },
  {
    id: 'close-kill-save-whiteout', speaker: 'whiteout', moment: 'close-kill-save', callback: false,
    situation: 'The player was nearly dead, then finished somebody up close, which healed them.',
    text: 'You were nearly dead. Then you killed someone up close and felt better. Charming.',
  },
  {
    id: 'close-kill-save-redline', speaker: 'redline', moment: 'close-kill-save', callback: false,
    situation: 'A close-range kill healed the player in the middle of the fight.',
    text: "That close kill topped up your health! Refuelled without stopping! I'm so proud!",
  },
  {
    id: 'sniper-aim-whiteout', speaker: 'whiteout', moment: 'sniper-aim', callback: false,
    situation: "A sniper's laser line is pointing at the player and the shot is about to come.",
    text: 'That laser is a sniper aiming at you. Get behind something.',
  },
  {
    id: 'sniper-aim-redline', speaker: 'redline', moment: 'sniper-aim', callback: false,
    situation: 'A visible sniper laser has settled on the player.',
    text: "A sniper's laser is on you! Get behind something, move!",
  },
  {
    id: 'sniper-aim-cinder', speaker: 'cinder', moment: 'sniper-aim', callback: false,
    situation: "A sniper's laser line is pointing at the player and the shot is about to come.",
    text: "There's a sniper's laser on you. Step behind something solid, dear.",
  },
  {
    id: 'sniper-aim-static', speaker: 'static', moment: 'sniper-aim', callback: false,
    situation: 'A sniper is aiming a laser at the player and will fire in a moment.',
    text: "There's a sniper aiming at you! Hide! I'm not taking that call!",
  },
  {
    id: 'rocket-troopers-cinder', speaker: 'cinder', moment: 'rocket-troopers', callback: false,
    situation: "Soldiers with rocket launchers have joined the fight and are aiming at the player's titan.",
    text: 'Those soldiers have rockets, dear. Get them before they break your titan.',
  },
  {
    id: 'rocket-troopers-lodestone', speaker: 'lodestone', moment: 'rocket-troopers', callback: false,
    situation: 'Rockets fired by soldiers are hitting the titan the player is driving.',
    text: "Rocket soldiers! They're shooting at our titan. Kill them first!",
  },
  {
    id: 'rocket-troopers-redline', speaker: 'redline', moment: 'rocket-troopers', callback: false,
    situation: "Soldiers with rocket launchers are firing at the player's titan.",
    text: 'Rockets coming at your titan! Get the soldiers firing them, quick!',
  },
  {
    id: 'rocket-troopers-whiteout', speaker: 'whiteout', moment: 'rocket-troopers', callback: false,
    situation: 'Soldiers with rocket launchers are aiming at the player, who is in a titan.',
    text: 'Shoot the soldiers with rockets first. They brought those for your titan.',
  },
  {
    id: 'climbers-static', speaker: 'static', moment: 'climbers', callback: false,
    situation: "A swarm of soldiers has jumped onto the player's titan and is climbing up it.",
    text: 'Uninvited guests! Robots are climbing your titan, so shake them off!',
  },
  {
    id: 'climbers-whiteout', speaker: 'whiteout', moment: 'climbers', callback: true,
    situation: "Soldiers are crawling over the outside of the player's titan and damaging it.",
    text: 'Robots are climbing your titan. Think of them as bugs. Shake them off.',
  },
  {
    id: 'climbers-cinder', speaker: 'cinder', moment: 'climbers', callback: false,
    situation: "Small robots have jumped onto the player's titan and are climbing up it.",
    text: "Little robots are climbing your titan! Stomp hard and they'll drop off.",
  },
  {
    id: 'climbers-redline', speaker: 'redline', moment: 'climbers', callback: false,
    situation: "Small robots are crawling over the outside of the player's titan and damaging it.",
    text: "You've got robots all over your titan! Stomp or dash! Shake them loose!",
  },
  {
    id: 'elite-first-static', speaker: 'static', moment: 'elite-first', callback: false,
    situation: 'The first elite titan has just landed. It is gold, and its hatch only opens with a password.',
    text: 'That gold one has a lock. Hang on and type the code!',
  },
  {
    id: 'password-late-cinder', speaker: 'cinder', moment: 'password-late', callback: false,
    situation: 'The player was too slow to type the password of an elite titan, and it threw them off.',
    text: "Too slow, dear! Climb back on. It's still the same password.",
  },
  {
    id: 'password-late-redline', speaker: 'redline', moment: 'password-late', callback: false,
    situation: 'An elite titan has thrown the player off its hatch before they had typed its password.',
    text: 'It threw you off! Get back up there and type faster!',
  },
  {
    id: 'password-open-static', speaker: 'static', moment: 'password-open', callback: false,
    situation: 'The player typed the password of an elite titan in time and has taken it over.',
    text: 'Password accepted! The gold one is yours, and it hits harder now!',
  },
  {
    id: 'elite-titan-lodestone', speaker: 'lodestone', moment: 'elite-titan', callback: false,
    situation: 'An elite titan, tougher to steal and carrying a special weapon, has entered the fight.',
    text: 'That titan is harder to hack and better armed. I want it!',
  },
  {
    id: 'elite-titan-static', speaker: 'static', moment: 'elite-titan', callback: true,
    situation: 'An elite titan has appeared, and stealing it will take more work than usual.',
    text: "That titan's much harder to hack! This one actually has a good password!",
  },
  {
    id: 'elite-titan-cinder', speaker: 'cinder', moment: 'elite-titan', callback: true,
    situation: 'An elite titan has appeared. It takes longer to stun than the others.',
    text: "That titan's had extra security fitted, dear. It'll take longer to stun.",
  },
  {
    id: 'elite-titan-whiteout', speaker: 'whiteout', moment: 'elite-titan', callback: false,
    situation: 'An elite titan, tougher and better armed than the others, has entered the fight.',
    text: 'That titan is tougher than the others. Its pilot will mention it.',
  },
  {
    id: 'enter-shipyard-whiteout', speaker: 'whiteout', moment: 'enter-shipyard', callback: false,
    situation: 'The player has arrived in a frozen shipyard full of war machines.',
    text: 'This is the Frozen Shipyard. Ice everywhere, giant war machines. Cosy.',
  },
  {
    id: 'enter-shipyard-whiteout-2', speaker: 'whiteout', moment: 'enter-shipyard', callback: false,
    situation: 'The player has arrived in the frozen shipyard, where Whiteout once was a guard.',
    text: 'The Frozen Shipyard. I used to guard this place. It was quieter then.',
  },
  {
    id: 'enter-shipyard-cinder', speaker: 'cinder', moment: 'enter-shipyard', callback: false,
    situation: 'The player has arrived in a shipyard covered in snow and ice.',
    text: 'Welcome to the Frozen Shipyard. Do button up your coat.',
  },
  {
    id: 'enter-refinery-cinder', speaker: 'cinder', moment: 'enter-refinery', callback: false,
    situation: 'The player has arrived in an old refinery with plants growing over it.',
    text: 'The Overgrown Refinery, dear! Rusty pipes and weeds. Smells just like home.',
  },
  {
    id: 'enter-refinery-cinder-2', speaker: 'cinder', moment: 'enter-refinery', callback: false,
    situation: 'The player has arrived in the overgrown refinery, where Cinder worked all his life.',
    text: 'The refinery! I ran the furnace here for forty years. Mind the weeds.',
  },
  {
    id: 'enter-refinery-static', speaker: 'static', moment: 'enter-refinery', callback: false,
    situation: 'The player has arrived in an overgrown refinery with pools of acid on the ground.',
    text: 'Welcome to the Overgrown Refinery, folks! The puddles are acid, so no paddling!',
  },
  {
    id: 'enter-skycity-redline', speaker: 'redline', moment: 'enter-skycity', callback: false,
    situation: 'The player has arrived in a city in the sky, where the snipers come from.',
    text: 'Sky City, way up in the clouds! Snipers live here, so keep moving!',
  },
  {
    id: 'enter-skycity-redline-2', speaker: 'redline', moment: 'enter-skycity', callback: false,
    situation: 'The player has arrived in Sky City, where Redline used to race over the roofs.',
    text: 'Sky City! I raced across these roofs until they banned me for speeding!',
  },
  {
    id: 'enter-skycity-lodestone', speaker: 'lodestone', moment: 'enter-skycity', callback: false,
    situation: 'The player has arrived in a rich city high above the clouds.',
    text: "Sky City! Very rich people live here. I've sold them terrible things.",
  },
  {
    id: 'enter-graveyard-lodestone', speaker: 'lodestone', moment: 'enter-graveyard', callback: false,
    situation: 'The player has arrived in the last place, a desert littered with dead titans.',
    text: 'The Titan Graveyard! Dead war machines everywhere. Look at all that scrap!',
  },
  {
    id: 'enter-graveyard-lodestone-2', speaker: 'lodestone', moment: 'enter-graveyard', callback: false,
    situation: 'The player has arrived in the desert of dead titans, where Lodestone has his shop.',
    text: "My shop is here in the Titan Graveyard. Break nothing you can't afford.",
  },
  {
    id: 'enter-graveyard-whiteout', speaker: 'whiteout', moment: 'enter-graveyard', callback: false,
    situation: 'The player has arrived in the last place, a desert littered with dead titans.',
    text: 'The Titan Graveyard. Everything here is dead, except what is shooting at you.',
  },
  {
    id: 'icebreaker-appears-static', speaker: 'static', moment: 'icebreaker-appears', callback: false,
    situation: 'The boss of the shipyard, the Icebreaker, has appeared, with its weak points in bright pink.',
    text: "That giant is the Icebreaker! Shoot anything on it that's bright pink!",
  },
  {
    id: 'icebreaker-appears-whiteout', speaker: 'whiteout', moment: 'icebreaker-appears', callback: false,
    situation: 'The Icebreaker has appeared. It kept the harbour open in winter until Killswitch took it.',
    text: 'The Icebreaker. It used to clear ice for the ships. Now it clears people.',
  },
  {
    id: 'icebreaker-half-whiteout', speaker: 'whiteout', moment: 'icebreaker-half', callback: false,
    situation: 'The Icebreaker has lost half its health.',
    text: 'The Icebreaker is half dead. Keep shooting. You occasionally hit it.',
  },
  {
    id: 'icebreaker-half-redline', speaker: 'redline', moment: 'icebreaker-half', callback: false,
    situation: 'The Icebreaker has lost half its health and moves faster than before.',
    text: "Half the Icebreaker's health is gone! It's speeding up! So should you!",
  },
  {
    id: 'icebreaker-beaten-cinder', speaker: 'cinder', moment: 'icebreaker-beaten', callback: false,
    situation: 'The Icebreaker has collapsed, and three parts glow on the wreck for the player to choose from.',
    text: "The Icebreaker's dead, dear! Go and pull off a piece to keep.",
  },
  {
    id: 'icebreaker-beaten-lodestone', speaker: 'lodestone', moment: 'icebreaker-beaten', callback: false,
    situation: 'The Icebreaker has collapsed, and the player may take one of three glowing parts.',
    text: "The Icebreaker's finished! Climb up and take one glowing piece. Only one!",
  },
  {
    id: 'distiller-appears-cinder', speaker: 'cinder', moment: 'distiller-appears', callback: false,
    situation: 'The boss of the refinery, the Distiller, has appeared, a huge machine with a boiling core.',
    text: "That giant's the Distiller, dear. It boils over, just like my old kettle!",
  },
  {
    id: 'distiller-appears-cinder-2', speaker: 'cinder', moment: 'distiller-appears', callback: false,
    situation: 'The Distiller has appeared. It ran the refinery together with Cinder until Killswitch took it.',
    text: 'The Distiller ran this refinery with me. He was never this rude.',
  },
  {
    id: 'distiller-half-lodestone', speaker: 'lodestone', moment: 'distiller-half', callback: false,
    situation: 'The Distiller has lost half its health.',
    text: "The Distiller's half dead! I'm already pricing the spare parts!",
  },
  {
    id: 'distiller-half-cinder', speaker: 'cinder', moment: 'distiller-half', callback: false,
    situation: 'The Distiller, a machine Cinder worked with and is fond of, has lost half its health.',
    text: "The Distiller's half gone. Keep going, it's kinder to be quick.",
  },
  {
    id: 'distiller-beaten-static', speaker: 'static', moment: 'distiller-beaten', callback: true,
    situation: 'The Distiller has just been destroyed.',
    text: "The Distiller is down, folks, and this one won't be restarting!",
  },
  {
    id: 'distiller-beaten-cinder', speaker: 'cinder', moment: 'distiller-beaten', callback: false,
    situation: "The Distiller, Cinder's old machine, has collapsed, and the player may take one of its parts.",
    text: 'Rest now, Distiller, my boy. Take a piece of him with you, dear.',
  },
  {
    id: 'stormcaller-appears-static', speaker: 'static', moment: 'stormcaller-appears', callback: false,
    situation: 'The boss of Sky City, the Stormcaller, has appeared, hovering and crackling with lightning.',
    text: "That's the Stormcaller, and it throws lightning! It's stealing my whole act!",
  },
  {
    id: 'stormcaller-appears-redline', speaker: 'redline', moment: 'stormcaller-appears', callback: false,
    situation: 'The Stormcaller has appeared. It kept lightning away from Sky City until Killswitch took it.',
    text: 'The Stormcaller used to keep lightning off this city! Now it throws it!',
  },
  {
    id: 'stormcaller-half-redline', speaker: 'redline', moment: 'stormcaller-half', callback: false,
    situation: 'The Stormcaller has lost half its health.',
    text: "The Stormcaller's half dead! Don't slow down now, finish it!",
  },
  {
    id: 'stormcaller-half-static', speaker: 'static', moment: 'stormcaller-half', callback: false,
    situation: 'The Stormcaller has lost half its health.',
    text: "The Stormcaller's half beaten, folks! Keep shooting, and expect sunny spells!",
  },
  {
    id: 'stormcaller-beaten-whiteout', speaker: 'whiteout', moment: 'stormcaller-beaten', callback: false,
    situation: 'The Stormcaller has crashed, and its parts are glowing on the wreck, ready to be torn off.',
    text: 'The Stormcaller is dead. Skies are clear. Take a piece of it.',
  },
  {
    id: 'stormcaller-beaten-redline', speaker: 'redline', moment: 'stormcaller-beaten', callback: false,
    situation: 'The Stormcaller has crashed, and the player may take one of its parts before going on.',
    text: "The Stormcaller's down! Grab one of its parts and let's go, let's go!",
  },
  {
    id: 'colossus-appears-redline', speaker: 'redline', moment: 'colossus-appears', callback: false,
    situation: 'The final boss, a fortress on legs called the Colossus, has appeared.',
    text: 'That walking fortress is the Colossus! Last boss! Full speed at it!',
  },
  {
    id: 'colossus-appears-lodestone', speaker: 'lodestone', moment: 'colossus-appears', callback: false,
    situation: 'The Colossus has appeared. It built the city, and Killswitch is walking it back to flatten it.',
    text: 'The Colossus built our city. Now Killswitch is using it to flatten us!',
  },
  {
    id: 'colossus-half-cinder', speaker: 'cinder', moment: 'colossus-half', callback: false,
    situation: 'The Colossus has lost half its health.',
    text: "The Colossus is half dead, dear. It'll make a wonderful bonfire!",
  },
  {
    id: 'colossus-half-whiteout', speaker: 'whiteout', moment: 'colossus-half', callback: false,
    situation: 'The Colossus has lost half its health.',
    text: 'The Colossus is half destroyed. Sadly, that leaves the other half.',
  },
  {
    id: 'colossus-beaten-lodestone', speaker: 'lodestone', moment: 'colossus-beaten', callback: false,
    situation: 'The Colossus, the final and largest boss, has just been destroyed.',
    text: "You killed the Colossus! The biggest machine there is, and it's mine!",
  },
  {
    id: 'colossus-beaten-static', speaker: 'static', moment: 'colossus-beaten', callback: false,
    situation: 'The Colossus, which was walking toward the city to flatten it, has been destroyed.',
    text: "The Colossus has fallen! The city's still standing! Somebody ring the bells!",
  },
  {
    id: 'rip-arm-lodestone', speaker: 'lodestone', moment: 'rip-arm', callback: true,
    situation: 'The player tore an arm off a dead boss, and its weapon will now appear on every titan they steal.',
    text: "You tore its arm off! I'll copy that weapon onto every titan we hack!",
  },
  {
    id: 'rip-arm-static', speaker: 'static', moment: 'rip-arm', callback: true,
    situation: 'The player tore an arm off a dead boss, and its weapon will now appear on every titan they drive.',
    text: 'You tore off its arm! Now every titan you hack gets that weapon!',
  },
  {
    id: 'rip-core-cinder', speaker: 'cinder', moment: 'rip-core', callback: false,
    situation: "The player tore the power core out of a dead boss, which improves every titan's final attack.",
    text: 'You pulled out its heart, dear! Your titans will explode even better now.',
  },
  {
    id: 'rip-core-whiteout', speaker: 'whiteout', moment: 'rip-core', callback: false,
    situation: "The player tore the power core out of a dead boss, which improves every titan's final attack.",
    text: "That was its heart. Your titans' final attack is stronger now. Romantic.",
  },
  {
    id: 'rip-legs-redline', speaker: 'redline', moment: 'rip-legs', callback: false,
    situation: 'The player tore the legs off a dead boss and gained its movement ability, on foot and in titans.',
    text: "You took its legs! Now you've got its moves, even on foot!",
  },
  {
    id: 'rip-legs-lodestone', speaker: 'lodestone', moment: 'rip-legs', callback: false,
    situation: 'The player tore the legs off a dead boss and gained its movement ability, on foot and in titans.',
    text: 'You took its legs! Now you can move the way it did.',
  },
  {
    id: 'gamble-static', speaker: 'static', moment: 'gamble', callback: false,
    situation: 'The player chose the door that offers a strong reward with a serious drawback.',
    text: 'You took the risky deal! Big prize, big catch! Stay tuned, everyone!',
  },
  {
    id: 'gamble-whiteout', speaker: 'whiteout', moment: 'gamble', callback: true,
    situation: 'The player accepted a trade that makes them stronger in one way and weaker in another.',
    text: 'That deal helps and hurts you. You accepted without reading it.',
  },
  {
    id: 'gamble-lodestone', speaker: 'lodestone', moment: 'gamble', callback: true,
    situation: 'The player accepted a deal with a strong reward and a serious drawback.',
    text: 'This deal makes you stronger and hurts you. I wrote the small print myself.',
  },
  {
    id: 'gamble-redline', speaker: 'redline', moment: 'gamble', callback: false,
    situation: 'The player chose the door with a big reward and a big drawback.',
    text: "Huge reward, huge risk, and you didn't even think about it! Yes!",
  },
  {
    id: 'death-whiteout', speaker: 'whiteout', moment: 'death', callback: false,
    situation: 'The player has died and the run is over.',
    text: 'You died. I expected that. Try again, and aim this time.',
  },
  {
    id: 'death-cinder', speaker: 'cinder', moment: 'death', callback: true,
    situation: 'The player has died and can start again from the beginning.',
    text: 'You died, dear. Never mind, I always keep a backup.',
  },
  {
    id: 'death-static', speaker: 'static', moment: 'death', callback: true,
    situation: 'The player has died and the screen is cutting out.',
    text: "You died! Connection lost, folks. We'll be back after a quick restart!",
  },
  {
    id: 'death-redline', speaker: 'redline', moment: 'death', callback: false,
    situation: 'The player has died, and the crew will come and pick them up.',
    text: "You're dead! I'm racing your new body over, and I'm not using the brakes!",
  },
  {
    id: 'death-lodestone', speaker: 'lodestone', moment: 'death', callback: false,
    situation: 'The player has died, and the crew will bring them home.',
    text: 'You died! Another new body. Do you know what those cost me?',
  },
  {
    id: 'death-whiteout-2', speaker: 'whiteout', moment: 'death', callback: true,
    situation: 'The player has died, and the crew will patch them up for another try.',
    text: "You died. We'll load your backup into a new body. Same as any computer.",
  },
  {
    id: 'death-cinder-2', speaker: 'cinder', moment: 'death', callback: false,
    situation: 'The player has died, and the crew comes to carry them home.',
    text: 'You died, dear. Your new body will be ready before the kettle boils.',
  },
  {
    id: 'death-static-2', speaker: 'static', moment: 'death', callback: false,
    situation: 'The player has died and the run is over.',
    text: "You died live on air! That's our most popular segment, sadly!",
  },
  {
    id: 'death-redline-2', speaker: 'redline', moment: 'death', callback: false,
    situation: 'The player has died and can start again from the beginning.',
    text: "You died! Fine, everybody crashes! New body, same you, let's go again!",
  },
  {
    id: 'win-whiteout', speaker: 'whiteout', moment: 'win', callback: false,
    situation: 'The player has beaten the final boss and won the run.',
    text: 'You won. Every boss is dead. I am almost impressed.',
  },
  {
    id: 'win-lodestone', speaker: 'lodestone', moment: 'win', callback: true,
    situation: 'The player has beaten all four bosses and won the run.',
    text: 'You beat every boss! All their machines belong to me now!',
  },
  {
    id: 'win-static', speaker: 'static', moment: 'win', callback: false,
    situation: 'The player has destroyed the Colossus before it could reach the city.',
    text: 'You did it! The Colossus is down and the city is safe! Music, please!',
  },
  {
    id: 'win-cinder', speaker: 'cinder', moment: 'win', callback: false,
    situation: 'The player has beaten every boss and saved the city.',
    text: "You stopped them all. The city's safe. I'll put the kettle on.",
  },
  {
    id: 'win-redline', speaker: 'redline', moment: 'win', callback: false,
    situation: 'The player has beaten the final boss and won the run.',
    text: 'You won! You actually won! Do a victory lap! Do two!',
  },
  {
    id: 'win-whiteout-2', speaker: 'whiteout', moment: 'win', callback: false,
    situation: 'The player has beaten the final boss, and the city is saved.',
    text: 'The city is safe. Thousands of lives saved. I suppose you want a card.',
  },
  {
    id: 'new-run-redline', speaker: 'redline', moment: 'new-run', callback: true,
    situation: 'The player has started another run from the beginning.',
    text: 'New run, starting now! Why is everything always so slow to load?',
  },
  {
    id: 'new-run-cinder', speaker: 'cinder', moment: 'new-run', callback: false,
    situation: 'The player has come back to start another run.',
    text: "Back for another go, dear? Lovely. I've kept the furnace warm.",
  },
  {
    id: 'new-run-static', speaker: 'static', moment: 'new-run', callback: true,
    situation: 'The player has started another run, and all the titans are in enemy hands again.',
    text: "We're back on air! Every titan's locked again! Go out there and break in!",
  },
  {
    id: 'new-run-whiteout', speaker: 'whiteout', moment: 'new-run', callback: false,
    situation: 'The player has come back to start another run.',
    text: 'Another attempt. I cleared my afternoon for this. It was already clear.',
  },
  {
    id: 'new-run-lodestone', speaker: 'lodestone', moment: 'new-run', callback: false,
    situation: 'The player has started another run against Killswitch, the gang that holds all the titans.',
    text: 'Off you go again. Killswitch has all the titans, and I have empty shelves.',
  },
  {
    id: 'new-run-redline-2', speaker: 'redline', moment: 'new-run', callback: false,
    situation: 'The player has started another run from the beginning.',
    text: "Everybody ready? Too late, we're going! Climb a titan, plug in, drive!",
  },
  {
    id: 'harpooned-redline', speaker: 'redline', moment: 'harpooned', callback: false,
    situation: "A soldier has shot a harpoon on a cable into the player's titan, which slows it down.",
    text: "A soldier's got a harpoon in your titan! You're slow! Shoot him!",
  },
  {
    id: 'harpooned-whiteout', speaker: 'whiteout', moment: 'harpooned', callback: true,
    situation: "A soldier's harpoon cable is stuck in the player's titan and holds it back until he is killed.",
    text: 'Shoot the soldier with the harpoon. He is plugged into your titan.',
  },
  {
    id: 'harpooned-lodestone', speaker: 'lodestone', moment: 'harpooned', callback: false,
    situation: "A soldier has caught the player's titan with a harpoon and is holding on to the cable.",
    text: "That soldier hooked our titan like a fish! Shoot him and you're free!",
  },
  {
    id: 'jetpack-static', speaker: 'static', moment: 'jetpack', callback: false,
    situation: 'Soldiers with jetpacks are flying from roof to roof around the player.',
    text: 'Soldiers with jetpacks! They hop from roof to roof, so look up!',
  },
  {
    id: 'jetpack-whiteout', speaker: 'whiteout', moment: 'jetpack', callback: false,
    situation: 'A soldier with a jetpack flies between roofs and has to catch his breath each time he lands.',
    text: 'That soldier has a jetpack. When he lands, he rests. Shoot him then.',
  },
  {
    id: 'jetpack-redline', speaker: 'redline', moment: 'jetpack', callback: false,
    situation: 'A soldier with a jetpack is hovering in the air and shooting.',
    text: "They've got jetpacks! No fair, I want one! Shoot them out of the sky!",
  },
  {
    id: 'sprint-start-shipyard-redline', speaker: 'redline', moment: 'sprint-start-shipyard', callback: false,
    situation: 'The warship the player is standing on starts sliding into the sea. The way out is at the front.',
    text: "The ship's sliding into the sea, and you're on it! Run to the front!",
  },
  {
    id: 'sprint-start-shipyard-whiteout', speaker: 'whiteout', moment: 'sprint-start-shipyard', callback: false,
    situation: 'The warship the player is standing on starts sliding into the sea. The way out is at the front.',
    text: "The ship you're on is sliding into the sea. Perhaps run to the front.",
  },
  {
    id: 'sprint-start-refinery-cinder', speaker: 'cinder', moment: 'sprint-start-refinery', callback: false,
    situation: 'The Distiller, a huge machine, is breaking a tank of acid. The player has to climb a tower before the acid catches them.',
    text: "The Distiller's flooding the place with acid! Climb that tower, dear, quick!",
  },
  {
    id: 'sprint-start-refinery-static', speaker: 'static', moment: 'sprint-start-refinery', callback: false,
    situation: 'Acid is about to flood the pit the player runs through. The tower ahead is the only way up.',
    text: "The acid tank's breaking! Get up that tower, fast!",
  },
  {
    id: 'sprint-start-skycity-redline', speaker: 'redline', moment: 'sprint-start-skycity', callback: false,
    situation: 'The player is on the roof of a train at full speed above the clouds. The Stormcaller, a huge flying machine, is coming.',
    text: "You're on top of a speeding train! Run to the front!",
  },
  {
    id: 'sprint-start-skycity-lodestone', speaker: 'lodestone', moment: 'sprint-start-skycity', callback: false,
    situation: 'The player is on the roof of a train at full speed above the clouds, with no ticket. The way out is at the front.',
    text: 'You are on the roof of a train, without a ticket. Run!',
  },
  {
    id: 'sprint-start-graveyard-redline', speaker: 'redline', moment: 'sprint-start-graveyard', callback: false,
    situation: 'The Colossus, a walking fortress, crosses the horizon and shells the desert the player has to run across.',
    text: "The Colossus is walking away! Run after it! And dodge those shells!",
  },
  {
    id: 'sprint-start-graveyard-lodestone', speaker: 'lodestone', moment: 'sprint-start-graveyard', callback: false,
    situation: 'The Colossus, a walking fortress, crosses the horizon and shells the desert the player has to run across.',
    text: "See that giant on the horizon? Catch it. Red circles mean shells!",
  },
  {
    id: 'sprint-boss-icebreaker-static', speaker: 'static', moment: 'sprint-boss-icebreaker', callback: false,
    situation: 'The Icebreaker, a huge machine, smashes up through the deck ahead of the running player.',
    text: "Something huge just came up through the deck! It's the Icebreaker! Don't stop!",
  },
  {
    id: 'sprint-boss-icebreaker-cinder', speaker: 'cinder', moment: 'sprint-boss-icebreaker', callback: false,
    situation: 'The Icebreaker has smashed a hole in the deck ahead, and the grapple is the way across.',
    text: "Swing over that hole with your grapple, dear! The Icebreaker's coming through!",
  },
  {
    id: 'sprint-boss-distiller-static', speaker: 'static', moment: 'sprint-boss-distiller', callback: false,
    situation: 'The running player is on top of a tower. The Distiller, a huge machine, climbs up beside it and hammers the tower until it falls over.',
    text: "The Distiller's climbing up! It's knocking the tower over! Slide down it!",
  },
  {
    id: 'sprint-boss-distiller-whiteout', speaker: 'whiteout', moment: 'sprint-boss-distiller', callback: false,
    situation: 'The Distiller knocks the top of the tower over. The fallen tower becomes a slide down to safety.',
    text: "The Distiller is knocking the tower down. Good. We needed a slide.",
  },
  {
    id: 'sprint-boss-stormcaller-redline', speaker: 'redline', moment: 'sprint-boss-stormcaller', callback: false,
    situation: 'The player runs along the roof of a speeding train. The Stormcaller, a huge flying machine, races alongside and throws lightning.',
    text: "That's the Stormcaller, right beside the train! Lightning's coming! Keep running!",
  },
  {
    id: 'sprint-boss-stormcaller-lodestone', speaker: 'lodestone', moment: 'sprint-boss-stormcaller', callback: false,
    situation: 'The Stormcaller flies next to the speeding train and throws lightning at the roof the player runs on.',
    text: "The Stormcaller is chasing our train! Stay out of the red circles! Move!",
  },
  {
    id: 'sprint-boss-colossus-whiteout', speaker: 'whiteout', moment: 'sprint-boss-colossus', callback: false,
    situation: 'The Colossus, a machine as big as a fortress, lifts its foot over the road right in front of the running player.',
    text: "The Colossus is putting its foot down. Go under it. Do not stop to look.",
  },
  {
    id: 'sprint-boss-colossus-lodestone', speaker: 'lodestone', moment: 'sprint-boss-colossus', callback: false,
    situation: 'The foot of the Colossus comes down on the road ahead. The player has to slide under it.',
    text: "Its foot is coming down on the road! Run at it and slide under!",
  },
  {
    id: 'sprint-fell-whiteout', speaker: 'whiteout', moment: 'sprint-fell', callback: false,
    situation: 'The player fell off, lost some health, and was hauled back up by the crew.',
    text: 'You fell. We pulled you back up. It hurt you more than us.',
  },
  {
    id: 'sprint-fell-cinder', speaker: 'cinder', moment: 'sprint-fell', callback: false,
    situation: 'The player fell off and was hauled back up, and has to keep running.',
    text: "Whoops, down you went! We've pulled you back up. Keep running.",
  },
  {
    id: 'sprint-fell-lodestone', speaker: 'lodestone', moment: 'sprint-fell', callback: false,
    situation: 'The player fell off, was hauled back up, and lost some health for it.',
    text: 'You fell! We hauled you back, and it cost you some health. Fair price.',
  },
  {
    id: 'sprint-end-shipyard-redline', speaker: 'redline', moment: 'sprint-end-shipyard', callback: false,
    situation: 'The player reached the front of the ship. The Icebreaker waits behind the gate.',
    text: "You made it to the front! Through that gate, the Icebreaker's waiting! No rest!",
  },
  {
    id: 'sprint-end-refinery-whiteout', speaker: 'whiteout', moment: 'sprint-end-refinery', callback: false,
    situation: 'The player slid down a falling tower and got away from the acid. The Distiller waits behind the gate.',
    text: 'You slid down a falling tower. Very calm. The Distiller is next.',
  },
  {
    id: 'sprint-end-refinery-lodestone', speaker: 'lodestone', moment: 'sprint-end-refinery', callback: false,
    situation: 'The player is safe from the acid at the top. The fight against the Distiller is next.',
    text: 'You outran the acid! Now go in there and fight the Distiller!',
  },
  {
    id: 'sprint-end-skycity-static', speaker: 'static', moment: 'sprint-end-skycity', callback: false,
    situation: 'The train crashed into its last station. The player is safe at the front of it, and the Stormcaller waits behind the gate.',
    text: "Last stop! You made it! The Stormcaller's waiting behind that gate.",
  },
  {
    id: 'sprint-end-skycity-cinder', speaker: 'cinder', moment: 'sprint-end-skycity', callback: false,
    situation: 'The first train fell into the clouds, the second one reached the station. The Stormcaller waits behind the gate.',
    text: "One train fell, one arrived. Now for the Stormcaller, dear.",
  },
  {
    id: 'sprint-end-graveyard-redline', speaker: 'redline', moment: 'sprint-end-graveyard', callback: false,
    situation: 'The player slid under the foot of the Colossus just after it came down. The fight against it is next.',
    text: 'You slid under its foot! Its actual foot! Now take it down!',
  },
  {
    id: 'sprint-end-graveyard-whiteout', speaker: 'whiteout', moment: 'sprint-end-graveyard', callback: false,
    situation: 'The player has caught up with the Colossus by sliding under its foot. The last arena is behind the gate.',
    text: 'It stepped on you and missed. The Colossus will want another try.',
  },
  {
    id: 'back-same-whiteout', speaker: 'whiteout', moment: 'back-same', callback: false,
    situation: 'A new run starts. The last two runs were ended by the same enemy.',
    text: 'The same thing killed you twice in a row. It must feel flattered.',
  },
  {
    id: 'back-same-static', speaker: 'static', moment: 'back-same', callback: false,
    situation: 'A new run starts. The last two runs were ended by the same enemy.',
    text: 'Killed twice by the same thing! Folks, we have a rivalry!',
  },
  {
    id: 'back-boss-icebreaker-whiteout', speaker: 'whiteout', moment: 'back-boss-icebreaker', callback: false,
    situation: 'A new run starts. The Icebreaker, the giant in the shipyard, ended the last one.',
    text: 'The Icebreaker beat you last time. Shoot anything pink to disarm it.',
  },
  {
    id: 'back-boss-icebreaker-redline', speaker: 'redline', moment: 'back-boss-icebreaker', callback: false,
    situation: 'A new run starts. The Icebreaker ended the last one. A circle on the ground shows where it will slam.',
    text: 'The Icebreaker got you last time! See a circle on the ground? Dash out!',
  },
  {
    id: 'back-boss-distiller-cinder', speaker: 'cinder', moment: 'back-boss-distiller', callback: false,
    situation: 'A new run starts. The Distiller, which throws acid, ended the last one.',
    text: 'The Distiller got you last time. Keep your feet out of the acid.',
  },
  {
    id: 'back-boss-distiller-lodestone', speaker: 'lodestone', moment: 'back-boss-distiller', callback: false,
    situation: 'A new run starts. The Distiller ended the last one. Its boiler builds up before it blows.',
    text: 'The Distiller cost us a run! When it starts to boil over, back away.',
  },
  {
    id: 'back-boss-stormcaller-redline', speaker: 'redline', moment: 'back-boss-stormcaller', callback: false,
    situation: 'A new run starts. The Stormcaller, which shoots streams of lightning, ended the last one.',
    text: 'The Stormcaller zapped you last time! Keep running sideways and most of it misses!',
  },
  {
    id: 'back-boss-stormcaller-static', speaker: 'static', moment: 'back-boss-stormcaller', callback: false,
    situation: 'A new run starts. The flying Stormcaller ended the last one. It drops when a part breaks.',
    text: 'The Stormcaller cooked you! Shoot anything pink on it, and down it comes!',
  },
  {
    id: 'back-boss-colossus-lodestone', speaker: 'lodestone', moment: 'back-boss-colossus', callback: false,
    situation: 'A new run starts. The Colossus ended the last one. Two broken knees bring it down.',
    text: 'The Colossus beat you. Break two of its knees and it falls. Climb aboard!',
  },
  {
    id: 'back-boss-colossus-whiteout', speaker: 'whiteout', moment: 'back-boss-colossus', callback: false,
    situation: 'A new run starts. The Colossus ended the last one. Near the end it sends shockwaves along the ground.',
    text: 'The Colossus beat you. Jump over the rings it sends along the ground.',
  },
  {
    id: 'back-killer-grunt-whiteout', speaker: 'whiteout', moment: 'back-killer-grunt', callback: false,
    situation: 'A new run starts. An ordinary soldier with a rifle ended the last one.',
    text: 'An ordinary soldier killed you last time. Keep moving, and most bullets miss.',
  },
  {
    id: 'back-killer-shield-cinder', speaker: 'cinder', moment: 'back-killer-shield', callback: false,
    situation: 'A new run starts. A soldier behind a big shield ended the last one.',
    text: 'The soldier with the big shield got you. Walk round and shoot his back.',
  },
  {
    id: 'back-killer-climber-static', speaker: 'static', moment: 'back-killer-climber', callback: false,
    situation: 'A new run starts. A swarm of small climbing robots ended the last one.',
    text: 'Those little climbing robots bit you to death! Walk backwards while you shoot!',
  },
  {
    id: 'back-killer-rocket-redline', speaker: 'redline', moment: 'back-killer-rocket', callback: false,
    situation: 'A new run starts. A soldier with a rocket launcher ended the last one.',
    text: 'A rocket got you! They aim for ages, so dash just before they fire!',
  },
  {
    id: 'back-killer-drone-lodestone', speaker: 'lodestone', moment: 'back-killer-drone', callback: false,
    situation: 'A new run starts. A flying drone that dives at people ended the last one.',
    text: 'A drone dived on you. Step aside and it hits the floor. Cheap rubbish!',
  },
  {
    id: 'back-killer-sniper-whiteout', speaker: 'whiteout', moment: 'back-killer-sniper', callback: false,
    situation: 'A new run starts. A sniper ended the last one.',
    text: 'A sniper shot you last time. Hide when you see the laser. Professional advice.',
  },
  {
    id: 'back-killer-engineer-cinder', speaker: 'cinder', moment: 'back-killer-engineer', callback: false,
    situation: 'A new run starts. An engineer, who repairs titans, ended the last one.',
    text: 'You were shot by the man who repairs titans, dear! Always shoot him first.',
  },
  {
    id: 'back-killer-harpooner-lodestone', speaker: 'lodestone', moment: 'back-killer-harpooner', callback: false,
    situation: 'A new run starts. A soldier with a harpoon gun ended the last one.',
    text: "A soldier with a harpoon got you. Change direction before he fires. He'll miss.",
  },
  {
    id: 'back-killer-jetpack-static', speaker: 'static', moment: 'back-killer-jetpack', callback: false,
    situation: 'A new run starts. A soldier with a jetpack ended the last one.',
    text: 'A soldier with a jetpack got you! Wait until he lands, then shoot him!',
  },
  {
    id: 'back-killer-titan-cinder', speaker: 'cinder', moment: 'back-killer-titan', callback: false,
    situation: 'A new run starts. An ordinary titan ended the last one. Its back takes double damage.',
    text: 'A titan got you last time. Shoot their backs, it hurts them double.',
  },
  {
    id: 'back-killer-titan-redline', speaker: 'redline', moment: 'back-killer-titan', callback: false,
    situation: 'A new run starts. An ordinary titan ended the last one.',
    text: 'A titan flattened you! So stun the next one, climb in, and drive it!',
  },
  {
    id: 'back-killer-acid-cinder', speaker: 'cinder', moment: 'back-killer-acid', callback: false,
    situation: 'A new run starts. The player died standing in a pool of acid.',
    text: "You stood in acid last time. It looks like soup, I know. It isn't.",
  },
  {
    id: 'back-chain-static', speaker: 'static', moment: 'back-chain', callback: false,
    situation: 'A new run starts. In the last one the player hacked many titans in a row without landing.',
    text: 'Last time you hacked titan after titan without landing! Do that again, superstar!',
  },
  {
    id: 'back-best-lodestone', speaker: 'lodestone', moment: 'back-best', callback: false,
    situation: 'A new run starts. In the last one the player got further than ever before.',
    text: 'You got further than ever last time! Your value is going up.',
  },
  {
    id: 'back-best-redline', speaker: 'redline', moment: 'back-best', callback: false,
    situation: 'A new run starts. In the last one the player got further than ever before.',
    text: 'That was your longest run yet! New record! Now break it!',
  },
  {
    id: 'back-early-whiteout', speaker: 'whiteout', moment: 'back-early', callback: false,
    situation: 'A new run starts. In the last one the player died very soon.',
    text: "Last time was over quickly. I hadn't even sat down.",
  },
  {
    id: 'back-early-cinder', speaker: 'cinder', moment: 'back-early', callback: false,
    situation: 'A new run starts. In the last one the player died very soon.',
    text: "You weren't gone long last time. My tea was still hot.",
  },
  {
    id: 'back-early-redline', speaker: 'redline', moment: 'back-early', callback: false,
    situation: 'A new run starts. In the last one the player died very soon.',
    text: 'Last run was super short! I love fast, but not that kind of fast!',
  },
  {
    id: 'back-late-lodestone', speaker: 'lodestone', moment: 'back-late', callback: false,
    situation: 'A new run starts. In the last one the player died in the Titan Graveyard, the last place.',
    text: 'You died in the Graveyard, so close to the end! I could have wept.',
  },
  {
    id: 'back-late-static', speaker: 'static', moment: 'back-late', callback: false,
    situation: 'A new run starts. In the last one the player died in the last place before the end.',
    text: 'So close last time! You died in the very last place! Once more!',
  },
  {
    id: 'back-won-static', speaker: 'static', moment: 'back-won', callback: true,
    situation: 'A new run starts. The player won the last one, but Killswitch restored all its titans from a backup.',
    text: 'You beat the Colossus! Then Killswitch restored it. Of course they had a backup!',
  },
  {
    id: 'back-won-whiteout', speaker: 'whiteout', moment: 'back-won', callback: true,
    situation: 'A new run starts. The player won the last one, but Killswitch restored all its titans from a backup.',
    text: 'You won, so Killswitch loaded a backup. Every titan is back. Annoyingly professional.',
  },
  {
    id: 'back-won-cinder', speaker: 'cinder', moment: 'back-won', callback: true,
    situation: 'A new run starts. The player won the last one, but Killswitch restored all its titans from a backup.',
    text: "You won, but Killswitch had spares of everything. We'll do it all again.",
  },
  {
    id: 'back-won-again-lodestone', speaker: 'lodestone', moment: 'back-won-again', callback: true,
    situation: 'A new run starts. The player won again, and Killswitch restored all its titans again.',
    text: 'You won again, and Killswitch restored everything again. This is becoming a subscription.',
  },
  {
    id: 'back-won-again-redline', speaker: 'redline', moment: 'back-won-again', callback: false,
    situation: 'A new run starts. The player won again, and Killswitch brought all its titans back again.',
    text: "You beat them again, and they're all back again! Race you to the end!",
  },
  {
    id: 'back-won-again-whiteout', speaker: 'whiteout', moment: 'back-won-again', callback: true,
    situation: 'A new run starts. The player won again, and Killswitch restored all its titans from the backup again.',
    text: 'Another win. Another backup. Somewhere, a man at Killswitch is very tired.',
  },
  {
    id: 'back-quit-cinder', speaker: 'cinder', moment: 'back-quit', callback: false,
    situation: 'A new run starts. The player gave up the last one from the menu.',
    text: "You left early last time, dear. I've saved you some cake.",
  },
  {
    id: 'back-quit-whiteout', speaker: 'whiteout', moment: 'back-quit', callback: true,
    situation: 'A new run starts. The player gave up the last one from the menu.',
    text: "You disconnected last time. I didn't notice for an hour.",
  },
  {
    id: 'back-titan-minigun-lodestone', speaker: 'lodestone', moment: 'back-titan-minigun', callback: false,
    situation: 'A new run starts. The player has hacked the Minigun Brute more than any other titan.',
    text: 'You keep hacking the machine gun titan. Have you seen the price of bullets?',
  },
  {
    id: 'back-titan-railgun-whiteout', speaker: 'whiteout', moment: 'back-titan-railgun', callback: false,
    situation: 'A new run starts. The player has hacked the Railgun Sniper more than any other titan. Whiteout is a sniper.',
    text: "You keep choosing the sniper titan. I'm not proud. I'm just mentioning it.",
  },
  {
    id: 'back-titan-furnace-cinder', speaker: 'cinder', moment: 'back-titan-furnace', callback: false,
    situation: 'A new run starts. The player has hacked the Furnace, with its flamethrowers, more than any other titan.',
    text: 'You always pick the flamethrower titan, dear. You remind me of me.',
  },
  {
    id: 'back-titan-artillery-static', speaker: 'static', moment: 'back-titan-artillery', callback: false,
    situation: 'A new run starts. The player has hacked the Artillery titan more than any other.',
    text: 'You pick the missile titan again and again! The neighbours have complained!',
  },
  {
    id: 'back-titan-duelist-redline', speaker: 'redline', moment: 'back-titan-duelist', callback: false,
    situation: 'A new run starts. The player has hacked the Duelist, the fastest titan, more than any other.',
    text: "You always go for the sword titan! It's the fastest one! Good choice!",
  },
  {
    id: 'back-titan-bulwark-whiteout', speaker: 'whiteout', moment: 'back-titan-bulwark', callback: true,
    situation: 'A new run starts. The player has hacked the Bulwark, with its shield, more than any other titan.',
    text: 'The titan with the shield is your favourite. Security first. How sensible.',
  },
  {
    id: 'back-titan-tesla-static', speaker: 'static', moment: 'back-titan-tesla', callback: false,
    situation: 'A new run starts. The player has hacked the Tesla Walker, which shoots lightning, more than any other titan.',
    text: "The lightning titan's your favourite! Mine too! We should start a club!",
  },
  {
    id: 'back-titan-bomber-redline', speaker: 'redline', moment: 'back-titan-bomber', callback: false,
    situation: 'A new run starts. The player has hacked the Bomber more than any other titan.',
    text: 'You keep hacking the bomber titan! You just like jumping on people!',
  },
  {
    id: 'again-icebreaker-lost-cinder', speaker: 'cinder', moment: 'again-icebreaker-lost', callback: false,
    situation: 'The player meets the Icebreaker again after losing to it last time.',
    text: "The Icebreaker beat you last time, dear. Show it you've been practising.",
  },
  {
    id: 'again-distiller-lost-redline', speaker: 'redline', moment: 'again-distiller-lost', callback: false,
    situation: 'The player meets the Distiller, which throws acid, again after losing to it last time.',
    text: "The Distiller beat you last time! Rematch! Don't stand in the acid!",
  },
  {
    id: 'again-stormcaller-lost-whiteout', speaker: 'whiteout', moment: 'again-stormcaller-lost', callback: false,
    situation: 'The player meets the Stormcaller again after losing to it last time.',
    text: "The Stormcaller. You lost to it last time. Let's not make it a habit.",
  },
  {
    id: 'again-colossus-lost-static', speaker: 'static', moment: 'again-colossus-lost', callback: false,
    situation: 'The player meets the Colossus, the final boss, again after losing to it last time.',
    text: 'The Colossus beat you last time, folks! Here comes the rematch of the century!',
  },
  {
    id: 'again-icebreaker-won-lodestone', speaker: 'lodestone', moment: 'again-icebreaker-won', callback: false,
    situation: 'The player meets the Icebreaker again after destroying it last time.',
    text: "Didn't you break this Icebreaker already? Good. I needed a second one.",
  },
  {
    id: 'again-distiller-won-cinder', speaker: 'cinder', moment: 'again-distiller-won', callback: true,
    situation: 'The player meets the Distiller again after beating it last time. Killswitch restored it from a backup.',
    text: "They've restored the Distiller. He looks well. Beat him again, gently.",
  },
  {
    id: 'again-stormcaller-won-static', speaker: 'static', moment: 'again-stormcaller-won', callback: false,
    situation: 'The player meets the Stormcaller again after destroying it last time.',
    text: "The Stormcaller's back for an encore, folks! You beat it last time!",
  },
  {
    id: 'again-colossus-won-whiteout', speaker: 'whiteout', moment: 'again-colossus-won', callback: true,
    situation: 'The player meets the Colossus again after destroying it last time. Killswitch restored it from a backup.',
    text: "The Colossus, restored from a backup. You beat it once. It won't remember.",
  },
  {
    id: 'again-shipyard-static', speaker: 'static', moment: 'again-shipyard', callback: false,
    situation: 'The player enters the Frozen Shipyard, where they died last time.',
    text: 'You died here in the Shipyard last time! Our listeners demand a better ending!',
  },
  {
    id: 'again-refinery-lodestone', speaker: 'lodestone', moment: 'again-refinery', callback: false,
    situation: 'The player enters the refinery, where they died last time.',
    text: 'This refinery is where you died last time. I put up a small plaque.',
  },
  {
    id: 'again-skycity-redline', speaker: 'redline', moment: 'again-skycity', callback: false,
    situation: 'The player enters Sky City, where they died last time.',
    text: "Sky City got you last time! So go faster, and it can't catch you!",
  },
  {
    id: 'again-graveyard-cinder', speaker: 'cinder', moment: 'again-graveyard', callback: false,
    situation: 'The player enters the Titan Graveyard, where they died last time.',
    text: "You died in this graveyard last time. Please don't settle in.",
  },
  {
    id: 'mod-shock-gun-static', speaker: 'static', moment: 'mod-shock-gun', callback: false,
    situation: 'The player picked the Shock upgrade for their gun: shots arc to another enemy.',
    text: 'New gun mod! Shoot one enemy and lightning zaps the next one too!',
  },
  {
    id: 'mod-shock-move-static', speaker: 'static', moment: 'mod-shock-move', callback: false,
    situation: 'The player picked the Shock upgrade for movement: dashing shocks anyone they pass.',
    text: 'Dash past anyone now and they get zapped! Static shock, get it?',
  },
  {
    id: 'mod-shock-steal-static', speaker: 'static', moment: 'mod-shock-steal', callback: false,
    situation: 'The player picked the Shock upgrade for stealing: ripping off a hatch shocks everything nearby.',
    text: "Rip a hatch off now and lightning zaps everyone nearby! Shocking, isn't it?",
  },
  {
    id: 'mod-shock-titan-static', speaker: 'static', moment: 'mod-shock-titan', callback: true,
    situation: 'The player picked the Shock upgrade for titan weapons: hits chain to more enemies.',
    text: "Hit someone with your titan and lightning zaps their friends! We're going viral!",
  },
  {
    id: 'mod-shock-stomp-static', speaker: 'static', moment: 'mod-shock-stomp', callback: false,
    situation: 'The player picked the Shock upgrade for stomping: each stomp releases a lightning ring.',
    text: "Titan stomps send out a ring of lightning now! That's surround sound!",
  },
  {
    id: 'mod-shock-eject-static', speaker: 'static', moment: 'mod-shock-eject', callback: false,
    situation: 'The player picked the Shock upgrade for ejecting: a lightning storm strikes where the titan blows up.',
    text: 'Eject now and a lightning storm hits the crash site! Terrible weather, folks!',
  },
  {
    id: 'mod-fire-gun-cinder', speaker: 'cinder', moment: 'mod-fire-gun', callback: false,
    situation: 'The player picked the Fire upgrade for their gun: shots set enemies alight.',
    text: 'Here you are, dear. Now your bullets set people on fire.',
  },
  {
    id: 'mod-fire-move-cinder', speaker: 'cinder', moment: 'mod-fire-move', callback: false,
    situation: 'The player picked the Fire upgrade for movement: sliding leaves a trail of flames.',
    text: "Slide now, dear, and you'll leave flames behind you. Keeps the floor warm!",
  },
  {
    id: 'mod-fire-steal-cinder', speaker: 'cinder', moment: 'mod-fire-steal', callback: false,
    situation: 'The player picked the Fire upgrade for stealing: a stolen titan starts wreathed in flames that burn nearby enemies.',
    text: 'Every titan you hack catches fire, dear, and burns anyone standing close.',
  },
  {
    id: 'mod-fire-titan-cinder', speaker: 'cinder', moment: 'mod-fire-titan', callback: false,
    situation: 'The player picked the Fire upgrade for titan weapons: hits leave patches of burning ground.',
    text: "Your titan's shots leave the ground burning now. Mind the carpet, dear.",
  },
  {
    id: 'mod-fire-stomp-cinder', speaker: 'cinder', moment: 'mod-fire-stomp', callback: true,
    situation: 'The player picked the Fire upgrade for stomping: the ground erupts in flames.',
    text: 'Titan stomps throw up flames now, dear. I call that a firewall!',
  },
  {
    id: 'mod-fire-eject-cinder', speaker: 'cinder', moment: 'mod-fire-eject', callback: false,
    situation: 'The player picked the Fire upgrade for ejecting: the exploding titan leaves a burning crater.',
    text: 'Your exploding titan leaves a burning crater now. Bring marshmallows, dear!',
  },
  {
    id: 'mod-frost-gun-whiteout', speaker: 'whiteout', moment: 'mod-frost-gun', callback: false,
    situation: 'The player picked the Frost upgrade for their gun: repeated hits build up to a freeze.',
    text: 'Keep shooting someone and they freeze solid. Even you can hit them then.',
  },
  {
    id: 'mod-frost-move-whiteout', speaker: 'whiteout', moment: 'mod-frost-move', callback: false,
    situation: 'The player picked the Frost upgrade for movement: dashing freezes anyone they pass.',
    text: 'Dash past someone now and they freeze. It saves you aiming.',
  },
  {
    id: 'mod-frost-steal-whiteout', speaker: 'whiteout', moment: 'mod-frost-steal', callback: false,
    situation: 'The player picked the Frost upgrade for stealing: the grapple freezes the titan it hooks.',
    text: 'Your grapple freezes titans now. They hold still while you hack them.',
  },
  {
    id: 'mod-frost-titan-whiteout', speaker: 'whiteout', moment: 'mod-frost-titan', callback: false,
    situation: 'The player picked the Frost upgrade for titan weapons: hits freeze enemies.',
    text: "Your titan's shots freeze enemies now. At last, they will stop shouting.",
  },
  {
    id: 'mod-frost-stomp-whiteout', speaker: 'whiteout', moment: 'mod-frost-stomp', callback: false,
    situation: 'The player picked the Frost upgrade for stomping: frozen enemies break apart when stomped.',
    text: 'Stomp on frozen enemies and they shatter now. Sweep up afterwards.',
  },
  {
    id: 'mod-frost-eject-whiteout', speaker: 'whiteout', moment: 'mod-frost-eject', callback: false,
    situation: 'The player picked the Frost upgrade for ejecting: enemies who live through the blast are frozen.',
    text: 'Anyone who survives your titan exploding freezes now. Nobody leaves early.',
  },
  {
    id: 'mod-magnet-gun-lodestone', speaker: 'lodestone', moment: 'mod-magnet-gun', callback: false,
    situation: 'The player picked the Magnet upgrade for their gun: the last shot before reloading drags enemies together.',
    text: "Your gun's last bullet now pulls enemies into a pile. Worth every penny!",
  },
  {
    id: 'mod-magnet-move-lodestone', speaker: 'lodestone', moment: 'mod-magnet-move', callback: false,
    situation: 'The player picked the Magnet upgrade for movement: dashing pulls enemies along behind them.',
    text: 'Dash now, and enemies get dragged along behind you. Bring me everyone!',
  },
  {
    id: 'mod-magnet-steal-lodestone', speaker: 'lodestone', moment: 'mod-magnet-steal', callback: false,
    situation: 'The player picked the Magnet upgrade for stealing: the grapple has a much longer range.',
    text: 'Your grapple reaches much farther now. No titan is safely out of reach!',
  },
  {
    id: 'mod-magnet-titan-lodestone', speaker: 'lodestone', moment: 'mod-magnet-titan', callback: false,
    situation: 'The player picked the Magnet upgrade for titan weapons: shots curve toward targets.',
    text: "Your titan's shots bend toward enemies now. No more wasted bullets!",
  },
  {
    id: 'mod-magnet-stomp-lodestone', speaker: 'lodestone', moment: 'mod-magnet-stomp', callback: false,
    situation: "The player picked the Magnet upgrade for stomping: enemies are pulled to the titan's feet, then slammed.",
    text: 'Titan stomps pull everyone in, then squash them. Such good value!',
  },
  {
    id: 'mod-magnet-eject-lodestone', speaker: 'lodestone', moment: 'mod-magnet-eject', callback: false,
    situation: 'The player picked the Magnet upgrade for ejecting: nearby enemies are sucked in before the titan explodes.',
    text: 'New mod! Now ejecting drags everyone into the explosion. Lovely!',
  },
  {
    id: 'mod-overdrive-gun-redline', speaker: 'redline', moment: 'mod-overdrive-gun', callback: false,
    situation: 'The player picked the Overdrive upgrade for their gun: each kill raises its rate of fire.',
    text: 'Every kill makes your gun shoot faster now! So hurry up and kill!',
  },
  {
    id: 'mod-overdrive-move-redline', speaker: 'redline', moment: 'mod-overdrive-move', callback: false,
    situation: 'The player picked the Overdrive upgrade for movement: one more dash.',
    text: "You've got an extra dash now! Use it! Now use it again!",
  },
  {
    id: 'mod-overdrive-steal-redline', speaker: 'redline', moment: 'mod-overdrive-steal', callback: false,
    situation: 'The player picked the Overdrive upgrade for stealing: hatches come off with no wait.',
    text: 'Hatches rip off instantly now! Grab one, get in, go, go, go!',
  },
  {
    id: 'mod-overdrive-titan-redline', speaker: 'redline', moment: 'mod-overdrive-titan', callback: false,
    situation: 'The player picked the Overdrive upgrade for titan weapons: they speed up while the trigger is held.',
    text: 'Hold the trigger and your titan shoots faster and faster! Never let go!',
  },
  {
    id: 'mod-overdrive-stomp-redline', speaker: 'redline', moment: 'mod-overdrive-stomp', callback: false,
    situation: "The player picked the Overdrive upgrade for stomping: each stomp refills the titan's dash.",
    text: 'Every titan stomp gives you your dash back! Stomp, dash, stomp, dash!',
  },
  {
    id: 'mod-overdrive-eject-redline', speaker: 'redline', moment: 'mod-overdrive-eject', callback: false,
    situation: 'The player picked the Overdrive upgrade for ejecting: a higher launch with slow motion for choosing a target.',
    text: 'Ejecting throws you higher now! Time slows down, so pick a target fast!',
  },
  {
    id: 'duo-fire-frost-cinder', speaker: 'cinder', moment: 'duo-fire-frost', callback: false,
    situation: 'The player picked the shared Fire and Frost upgrade: shattering a frozen enemy releases a steam explosion. Cinder speaks first.',
    text: 'Shatter a frozen enemy now, dear, and out comes a big steam explosion!',
  },
  {
    id: 'duo-fire-frost-whiteout', speaker: 'whiteout', moment: 'duo-fire-frost', callback: false,
    situation: 'The player picked the shared Fire and Frost upgrade: shattering a frozen enemy releases a steam explosion. Whiteout answers Cinder.',
    text: 'Break a frozen enemy and it explodes into steam. Cinder ruined my ice.',
  },
  {
    id: 'duo-magnet-shock-static', speaker: 'static', moment: 'duo-magnet-shock', callback: false,
    situation: 'The player picked the shared Magnet and Shock upgrade: hurting one pulled enemy hurts the others. Static speaks first.',
    text: 'Pulled enemies are wired together now! Hurt one, and they all feel it!',
  },
  {
    id: 'duo-magnet-shock-lodestone', speaker: 'lodestone', moment: 'duo-magnet-shock', callback: false,
    situation: 'The player picked the shared Magnet and Shock upgrade: damage to one pulled enemy spreads to the others. Lodestone answers Static.',
    text: 'My magnets grab enemies. Hurt one, and they all hurt! Thank me, not Static!',
  },
  {
    id: 'duo-overdrive-shock-redline', speaker: 'redline', moment: 'duo-overdrive-shock', callback: false,
    situation: 'The player picked the shared Overdrive and Shock upgrade: moving fast charges their lightning. Redline speaks first.',
    text: 'Move fast and your lightning charges up! See? My speed does the work!',
  },
  {
    id: 'duo-overdrive-shock-static', speaker: 'static', moment: 'duo-overdrive-shock', callback: false,
    situation: 'The player picked the shared Overdrive and Shock upgrade: moving fast charges their lightning. Static answers Redline.',
    text: 'Running charges up your lightning! Redline did the running, I did the lightning!',
  },
  {
    id: 'duo-fire-shock-static', speaker: 'static', moment: 'duo-fire-shock', callback: false,
    situation: 'The player picked the shared Fire and Shock upgrade: a burning enemy that dies passes its flames to others by lightning. Static speaks first.',
    text: 'When a burning enemy dies, my lightning sets their friends on fire too!',
  },
  {
    id: 'duo-fire-shock-cinder', speaker: 'cinder', moment: 'duo-fire-shock', callback: false,
    situation: 'The player picked the shared Fire and Shock upgrade: a burning enemy that dies passes its flames to others by lightning. Cinder answers Static.',
    text: 'Burning enemies set others on fire when they die. Static only helps, dear.',
  },
  {
    id: 'duo-fire-magnet-lodestone', speaker: 'lodestone', moment: 'duo-fire-magnet', callback: false,
    situation: 'The player picked the shared Fire and Magnet upgrade: burning enemies dragged into one spot blow up. Lodestone speaks first.',
    text: 'Pull burning enemies together and they explode! Cinder, I wanted those in one piece!',
  },
  {
    id: 'duo-fire-magnet-cinder', speaker: 'cinder', moment: 'duo-fire-magnet', callback: false,
    situation: 'The player picked the shared Fire and Magnet upgrade: burning enemies dragged into one spot blow up. Lodestone has just complained, and Cinder answers.',
    text: "Pull burning enemies together, dear, and they become one big fireball. Lodestone's sulking.",
  },
  {
    id: 'duo-fire-overdrive-redline', speaker: 'redline', moment: 'duo-fire-overdrive', callback: false,
    situation: 'The player picked the shared Fire and Overdrive upgrade: dashing into someone who is on fire blows them up. Redline speaks first, teasing Cinder.',
    text: 'Dash into a burning enemy and they explode! Keep up, Cinder!',
  },
  {
    id: 'duo-fire-overdrive-cinder', speaker: 'cinder', moment: 'duo-fire-overdrive', callback: false,
    situation: 'The player picked the shared Fire and Overdrive upgrade: dashing into someone who is on fire blows them up. Cinder answers Redline.',
    text: 'Dash through a burning enemy and it explodes, dear. Redline, do slow down!',
  },
  {
    id: 'duo-frost-magnet-whiteout', speaker: 'whiteout', moment: 'duo-frost-magnet', callback: false,
    situation: 'The player picked the shared Frost and Magnet upgrade: a frozen soldier who gets hit is launched into the others. Whiteout speaks first.',
    text: "Shoot a frozen soldier and he flies off like a bowling ball. Lodestone's idea.",
  },
  {
    id: 'duo-frost-magnet-lodestone', speaker: 'lodestone', moment: 'duo-frost-magnet', callback: false,
    situation: 'The player picked the shared Frost and Magnet upgrade: a frozen soldier who gets hit is launched into the others. Lodestone answers Whiteout.',
    text: 'Whiteout, stop complaining! Frozen soldiers make great bowling balls. Hit one and see!',
  },
  {
    id: 'duo-frost-overdrive-redline', speaker: 'redline', moment: 'duo-frost-overdrive', callback: false,
    situation: 'The player picked the shared Frost and Overdrive upgrade: a quick run of kills turns all surrounding enemies to ice and speeds the player up. Redline speaks first.',
    text: 'Kill enemies fast and everyone nearby freezes! Not you, so keep running!',
  },
  {
    id: 'duo-frost-overdrive-whiteout', speaker: 'whiteout', moment: 'duo-frost-overdrive', callback: false,
    situation: 'The player picked the shared Frost and Overdrive upgrade: a quick run of kills turns all surrounding enemies to ice and speeds the player up. Whiteout answers Redline, who never stops moving.',
    text: 'Kill a few enemies quickly and the others nearby freeze. If only Redline would.',
  },
  {
    id: 'duo-frost-shock-static', speaker: 'static', moment: 'duo-frost-shock', callback: false,
    situation: 'The player picked the shared Frost and Shock upgrade: an enemy frozen by the player electrocutes others around it. Static speaks first.',
    text: "Frozen enemies shoot lightning at their friends now! Whiteout's ice, my fireworks!",
  },
  {
    id: 'duo-frost-shock-whiteout', speaker: 'whiteout', moment: 'duo-frost-shock', callback: false,
    situation: 'The player picked the shared Frost and Shock upgrade: a frozen enemy sends out lightning until it thaws. Whiteout answers Static.',
    text: 'Enemies you freeze now zap the ones nearby. Static made my ice noisy.',
  },
  {
    id: 'duo-magnet-overdrive-lodestone', speaker: 'lodestone', moment: 'duo-magnet-overdrive', callback: false,
    situation: 'The player picked the shared Magnet and Overdrive upgrade: for a moment after dashing, incoming shots are sent back. Lodestone speaks first.',
    text: "Right after a dash, bullets bounce back at enemies! I'd have kept them, Redline!",
  },
  {
    id: 'duo-magnet-overdrive-redline', speaker: 'redline', moment: 'duo-magnet-overdrive', callback: false,
    situation: 'The player picked the shared Magnet and Overdrive upgrade: for a moment after dashing, incoming shots are sent back. Redline answers Lodestone.',
    text: 'Dash, and bullets bounce right back at enemies! Lodestone wanted to keep them!',
  },
  {
    id: 'change-stacks-lodestone', speaker: 'lodestone', moment: 'change-shipyard.stacks', callback: false,
    situation: 'A siren goes. The big crane over the container yard is about to drop its load, and towers of containers will fall with it.',
    text: 'The crane is letting go of its load! Look out! Those containers were worth something!',
  },
  {
    id: 'change-stacks-static', speaker: 'static', moment: 'change-shipyard.stacks', callback: true,
    situation: 'A siren goes. The big crane over the container yard is about to drop its load, and towers of containers will fall with it.',
    text: 'I may have logged into the crane. Look up! It is about to drop everything!',
  },
  {
    id: 'change-drydock-static', speaker: 'static', moment: 'change-shipyard.drydock', callback: false,
    situation: 'A siren goes. The gates of the dry dock are about to burst, and the sea will flood the floor. Blocks of ice float in with it.',
    text: 'The gates are bursting! Water slows you down, so jump from ice to ice!',
  },
  {
    id: 'change-harbour-whiteout', speaker: 'whiteout', moment: 'change-shipyard.harbour', callback: false,
    situation: 'A siren goes. A big ship is about to ram through the gate into the harbour and stop there. Its deck is the best high ground.',
    text: 'Ship coming through the gate. Let it stop. Then take the deck.',
  },
  {
    id: 'change-slipway-whiteout', speaker: 'whiteout', moment: 'change-shipyard.slipway', callback: false,
    situation: 'A siren goes. The half-built ship is about to slide away down to the water. It leaves a wide ramp behind.',
    text: 'The ship is breaking loose. Let it go. Then run up behind it.',
  },
  {
    id: 'change-tankfarm-cinder', speaker: 'cinder', moment: 'change-refinery.tankfarm', callback: false,
    situation: 'A siren goes. The big tank in the middle is about to burst, and its acid will fill the street. Plates and pipes land across it as bridges.',
    text: 'The big tank is bursting! Acid everywhere! Use the bridges!',
  },
  {
    id: 'change-basin-whiteout', speaker: 'whiteout', moment: 'change-refinery.basin', callback: false,
    situation: 'A siren goes. The acid in all four pools drains away, and there is a deep pit underneath to fight in.',
    text: 'The acid is draining. There is a pit below. Go down and look.',
  },
  {
    id: 'change-pipeworks-cinder', speaker: 'cinder', moment: 'change-refinery.pipeworks', callback: false,
    situation: 'A siren goes. The big pipes are about to burst. Steam will throw everybody who stands on it high into the air.',
    text: 'My pipes are bursting! That steam throws you high, so ride it!',
  },
  {
    id: 'change-overgrowth-redline', speaker: 'redline', moment: 'change-refinery.overgrowth', callback: false,
    situation: 'A siren goes. The jungle is burning away, and a huge dead tree is about to fall against the tower: a new way up.',
    text: "The jungle's on fire! That tree is falling! Race up the trunk!",
  },
  {
    id: 'change-rooftops-static', speaker: 'static', moment: 'change-skycity.rooftops', callback: false,
    situation: 'A siren goes. A big airship is about to crash between the two roofs. Its hull becomes a bridge from one to the other.',
    text: 'That airship is crashing! Get clear, then run right across it!',
  },
  {
    id: 'change-expressway-cinder', speaker: 'cinder', moment: 'change-skycity.expressway', callback: false,
    situation: 'A siren goes. The middle of the flying road is about to fall into the clouds. It leaves a gap to jump over.',
    text: "The road is falling, dear! Jump the gap, and don't look down!",
  },
  {
    id: 'change-halo-lodestone', speaker: 'lodestone', moment: 'change-skycity.halo', callback: false,
    situation: 'A siren goes. Gravity is about to fail: everybody jumps twice as high, and big blocks float up as steps.',
    text: "Gravity is failing! Jump, and you'll fly! So will everything I own!",
  },
  {
    id: 'change-terraces-redline', speaker: 'redline', moment: 'change-skycity.terraces', callback: false,
    situation: 'A siren goes. The three decks are about to slide out like drawers and turn into one giant staircase.',
    text: 'The terraces are sliding out! Giant stairs! Race you to the top!',
  },
  {
    id: 'change-hand-lodestone', speaker: 'lodestone', moment: 'change-graveyard.hand', callback: false,
    situation: 'A siren goes. The giant metal hand is about to close. Its fingers fold down and become bridges to climb and run over.',
    text: 'The hand is closing! Climb its fingers, and keep yours out!',
  },
  {
    id: 'change-ribcage-cinder', speaker: 'cinder', moment: 'change-graveyard.ribcage', callback: false,
    situation: 'A siren goes. The huge ribs are about to fall one by one. They land leaning on things, as ramps to run up.',
    text: 'The ribs are coming down, dear! Run up them once they land!',
  },
  {
    id: 'change-dunes-lodestone', speaker: 'lodestone', moment: 'change-graveyard.dunes', callback: false,
    situation: 'A siren goes. The biggest dune is about to run away like sand in an hourglass. A giant titan is buried under it.',
    text: "A whole titan is under that sand! Climb it! I'm selling it!",
  },
  {
    id: 'change-canyon-redline', speaker: 'redline', moment: 'change-graveyard.canyon', callback: false,
    situation: 'A siren goes. The Colossus is about to step over the canyon and leave a deep footprint with a ramp in it.',
    text: 'Look up! The Colossus is stepping over! Then race through its footprint!',
  },
];
