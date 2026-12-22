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
    id: 'steal-furnace-static', speaker: 'static', moment: 'steal-furnace', callback: false,
    situation: 'The player stole the Furnace, the titan with twin flamethrowers.',
    text: "You're in! That's a flamethrower titan. Go burn something!",
  },
  {
    id: 'steal-minigun-lodestone', speaker: 'lodestone', moment: 'steal-minigun', callback: false,
    situation: 'The player stole the Minigun Brute, the titan with a huge rotary cannon.',
    text: 'A titan with a giant machine gun, and we paid nothing for it!',
  },
  {
    id: 'steal-railgun-whiteout', speaker: 'whiteout', moment: 'steal-railgun', callback: false,
    situation: 'The player stole the Railgun Sniper, the titan with one very long, slow, powerful gun.',
    text: 'You stole the sniper titan. One huge shot at a time. Try aiming.',
  },
  {
    id: 'steal-artillery-whiteout', speaker: 'whiteout', moment: 'steal-artillery', callback: false,
    situation: 'The player stole the Artillery titan, which carries missile racks on its shoulders.',
    text: 'You stole the titan covered in missiles. Very subtle.',
  },
  {
    id: 'steal-duelist-cinder', speaker: 'cinder', moment: 'steal-duelist', callback: false,
    situation: 'The player stole the Duelist, the titan that fights with a giant blade.',
    text: 'That titan has a giant sword, dear. Carve them like a roast!',
  },
  {
    id: 'steal-bulwark-lodestone', speaker: 'lodestone', moment: 'steal-bulwark', callback: false,
    situation: 'The player stole the Bulwark, the titan that carries a shield and a shotgun.',
    text: "This titan has a shield and a shotgun. I'll take both, thank you!",
  },
  {
    id: 'steal-tesla-static', speaker: 'static', moment: 'steal-tesla', callback: false,
    situation: 'The player stole the Tesla Walker, the four-legged titan that fires lightning.',
    text: 'You stole the lightning titan! Zap everyone! Oh, I love this one!',
  },
  {
    id: 'steal-bomber-redline', speaker: 'redline', moment: 'steal-bomber', callback: false,
    situation: 'The player stole the Bomber, the titan with bombs and jump-jets.',
    text: 'This titan jumps and drops bombs! Get up there and flatten somebody!',
  },
  {
    id: 'steal-second-whiteout', speaker: 'whiteout', moment: 'steal-second', callback: true,
    situation: 'The player ejected from one titan and stole a second before touching the ground.',
    text: "Two titans, never touched the ground. That's called lateral movement.",
  },
  {
    id: 'steal-second-lodestone', speaker: 'lodestone', moment: 'steal-second', callback: false,
    situation: 'The player flew out of one titan and took another one before landing.',
    text: 'You stole another titan before you even landed! Steal one, get one free!',
  },
  {
    id: 'steal-second-redline', speaker: 'redline', moment: 'steal-second', callback: false,
    situation: 'The player went straight from one titan to the next through the air.',
    text: "You changed titans in mid-air! Now that's a pit stop!",
  },
  {
    id: 'steal-chain-whiteout', speaker: 'whiteout', moment: 'steal-chain', callback: false,
    situation: 'The player has stolen several titans in a row without landing, and the damage counter keeps climbing.',
    text: "Every titan you steal without landing makes you hit harder. So don't land.",
  },
  {
    id: 'steal-chain-lodestone', speaker: 'lodestone', moment: 'steal-chain', callback: false,
    situation: 'The player has stolen a long string of titans without once touching the ground.',
    text: 'Titan after titan, and you never landed! I want the complete collection!',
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
    id: 'revive-static', speaker: 'static', moment: 'revive', callback: true,
    situation: 'The player died, but a revive put them back on their feet in the same fight.',
    text: 'You died, so we turned you off and on again. Welcome back!',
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
    id: 'elite-titan-lodestone', speaker: 'lodestone', moment: 'elite-titan', callback: false,
    situation: 'An elite titan, tougher to steal and carrying a special weapon, has entered the fight.',
    text: 'That titan is harder to steal and better armed. I want it!',
  },
  {
    id: 'elite-titan-static', speaker: 'static', moment: 'elite-titan', callback: true,
    situation: 'An elite titan has appeared, and stealing it will take more work than usual.',
    text: "That titan's much harder to steal! This one actually has a good password!",
  },
  {
    id: 'enter-shipyard-whiteout', speaker: 'whiteout', moment: 'enter-shipyard', callback: false,
    situation: 'The player has arrived in the first place, a frozen shipyard full of war machines.',
    text: 'This is the Frozen Shipyard. Ice everywhere, giant war machines. Cosy.',
  },
  {
    id: 'enter-refinery-cinder', speaker: 'cinder', moment: 'enter-refinery', callback: false,
    situation: 'The player has arrived in the second place, an old refinery with plants growing over it.',
    text: 'The Overgrown Refinery, dear! Rusty pipes and weeds. Smells just like home.',
  },
  {
    id: 'enter-skycity-redline', speaker: 'redline', moment: 'enter-skycity', callback: false,
    situation: 'The player has arrived in the third place, a city in the sky, where snipers first appear.',
    text: 'Sky City, way up in the clouds! Snipers live here, so keep moving!',
  },
  {
    id: 'enter-graveyard-lodestone', speaker: 'lodestone', moment: 'enter-graveyard', callback: false,
    situation: 'The player has arrived in the last place, a desert littered with dead titans.',
    text: 'The Titan Graveyard! Dead war machines everywhere. Look at all that scrap!',
  },
  {
    id: 'icebreaker-appears-static', speaker: 'static', moment: 'icebreaker-appears', callback: false,
    situation: 'The first boss, the Icebreaker, has appeared, with its weak points in bright pink.',
    text: "That giant is the Icebreaker! Shoot anything on it that's bright pink!",
  },
  {
    id: 'icebreaker-half-whiteout', speaker: 'whiteout', moment: 'icebreaker-half', callback: false,
    situation: 'The Icebreaker has lost half its health.',
    text: 'The Icebreaker is half dead. Keep shooting. You occasionally hit it.',
  },
  {
    id: 'icebreaker-beaten-cinder', speaker: 'cinder', moment: 'icebreaker-beaten', callback: false,
    situation: 'The Icebreaker has collapsed, and three parts glow on the wreck for the player to choose from.',
    text: "The Icebreaker's dead, dear! Go and pull off a piece to keep.",
  },
  {
    id: 'distiller-appears-cinder', speaker: 'cinder', moment: 'distiller-appears', callback: false,
    situation: 'The second boss, the Distiller, has appeared, a huge machine with a boiling core.',
    text: "That giant's the Distiller, dear. It boils over, just like my old kettle!",
  },
  {
    id: 'distiller-half-lodestone', speaker: 'lodestone', moment: 'distiller-half', callback: false,
    situation: 'The Distiller has lost half its health.',
    text: "The Distiller's half dead! I'm already pricing the spare parts!",
  },
  {
    id: 'distiller-beaten-static', speaker: 'static', moment: 'distiller-beaten', callback: true,
    situation: 'The Distiller has just been destroyed.',
    text: "The Distiller is down, folks, and this one won't be restarting!",
  },
  {
    id: 'stormcaller-appears-static', speaker: 'static', moment: 'stormcaller-appears', callback: false,
    situation: 'The third boss, the Stormcaller, has appeared, hovering and crackling with lightning.',
    text: "That's the Stormcaller, and it throws lightning! It's stealing my whole act!",
  },
  {
    id: 'stormcaller-half-redline', speaker: 'redline', moment: 'stormcaller-half', callback: false,
    situation: 'The Stormcaller has lost half its health.',
    text: "The Stormcaller's half dead! Don't slow down now, finish it!",
  },
  {
    id: 'stormcaller-beaten-whiteout', speaker: 'whiteout', moment: 'stormcaller-beaten', callback: false,
    situation: 'The Stormcaller has crashed, and its parts are glowing on the wreck, ready to be torn off.',
    text: 'The Stormcaller is dead. Skies are clear. Take a piece of it.',
  },
  {
    id: 'colossus-appears-redline', speaker: 'redline', moment: 'colossus-appears', callback: false,
    situation: 'The final boss, a fortress on legs called the Colossus, has appeared.',
    text: 'That walking fortress is the Colossus! Last boss! Full speed at it!',
  },
  {
    id: 'colossus-half-cinder', speaker: 'cinder', moment: 'colossus-half', callback: false,
    situation: 'The Colossus has lost half its health.',
    text: "The Colossus is half dead, dear. It'll make a wonderful bonfire!",
  },
  {
    id: 'colossus-beaten-lodestone', speaker: 'lodestone', moment: 'colossus-beaten', callback: false,
    situation: 'The Colossus, the final and largest boss, has just been destroyed.',
    text: "You killed the Colossus! The biggest machine there is, and it's mine!",
  },
  {
    id: 'rip-arm-lodestone', speaker: 'lodestone', moment: 'rip-arm', callback: true,
    situation: 'The player tore an arm off a dead boss, and its weapon will now appear on every titan they steal.',
    text: "You tore its arm off! I'll copy that weapon onto every titan we steal!",
  },
  {
    id: 'rip-core-cinder', speaker: 'cinder', moment: 'rip-core', callback: false,
    situation: "The player tore the power core out of a dead boss, which improves every titan's final attack.",
    text: 'You pulled out its heart, dear! Your titans will explode even better now.',
  },
  {
    id: 'rip-legs-redline', speaker: 'redline', moment: 'rip-legs', callback: false,
    situation: 'The player tore the legs off a dead boss and gained its movement ability, on foot and in titans.',
    text: "You took its legs! Now you've got its moves, even on foot!",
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
    text: 'Steal a titan now, dear, and its flames burn everyone standing nearby. Toasty!',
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
    text: 'Your grapple freezes titans now. They hold still while you steal them.',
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
];
