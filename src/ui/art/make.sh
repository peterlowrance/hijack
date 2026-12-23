#!/usr/bin/env bash
# Cuts the pictures the menus use out of docs/concept. Run again after changing the art.
set -euo pipefail
cd "$(dirname "$0")"
C=../../../docs/concept
cut() { ffmpeg -v error -y -i "$C/$1" -vf "crop=$2,scale=$3:flags=lanczos" -c:v libwebp -quality "$4" "$5.webp"; }

# Crew faces.
cut 09-pilots/shock-static.jpg       720:720:410:40 224:224 82 static
cut 09-pilots/fire-cinder.jpg        720:720:410:40 224:224 82 cinder
cut 09-pilots/frost-whiteout.jpg     720:720:440:20 224:224 82 whiteout
cut 09-pilots/magnet-lodestone.jpg   720:720:390:10 224:224 82 lodestone
cut 09-pilots/overdrive-redline.jpg  640:640:680:10 224:224 82 redline

wide() { cut "$1" 1536:864:0:0 480:270 78 "$2"; }
wide 06-titans/minigun-brute.jpg     minigun
wide 06-titans/railgun-sniper.jpg    railgun
wide 02-variety/titan-furnace.jpg    furnace
wide 06-titans/missile-artillery.jpg artillery
wide 06-titans/sword-duelist.jpg     duelist
wide 06-titans/shield-bulwark.jpg    bulwark
wide 06-titans/tesla-walker.jpg      tesla
wide 02-variety/titan-meteor.jpg     bomber
wide 07-weapons/shotgun.jpg          shotgun
wide 07-weapons/burst-rifle.jpg      burst
wide 07-weapons/hand-cannon.jpg      handcannon
wide 07-weapons/machinegun.jpg          machinegun
wide 07-weapons/grenade-launcher.jpg grenade
wide 07-weapons/arc-bow.jpg          bow
wide 07-weapons/rocket-launcher.jpg  rpg


# What the upgrade cards are printed from. Grey, because card-art.ts puts the colours in: the three numbers
# are where shadow, dark, middle and light part in this picture, and they are moved to the same place in all.
# A sixth word goes before all that.
plate() {
  local a=$3 b=$4 c=$5
  local level="if(lt(val,$a),val*42/$a,if(lt(val,$b),42+(val-$a)*85/($b-$a),if(lt(val,$c),127+(val-$b)*85/($c-$b),212+(val-$c)*43/(255-$c))))"
  ffmpeg -v error -y -i "$C/$1" -vf "${7:+$7,}crop=$2,scale=480:282:flags=lanczos,format=gray,lut=y='$level'" -c:v libwebp -quality 84 "plate-$6.webp"
}
# The hatch turns from magenta to white, so that magenta can be printed on it again.
pink="geq=r='if(gt(r(X,Y),170)*lt(g(X,Y),70)*gt(b(X,Y),75),255,r(X,Y))':g='if(gt(r(X,Y),170)*lt(g(X,Y),70)*gt(b(X,Y),75),255,g(X,Y))':b='if(gt(r(X,Y),170)*lt(g(X,Y),70)*gt(b(X,Y),75),255,b(X,Y))'"
plate 07-weapons/burst-rifle.jpg    1360:800:120:50  28 110 205 gun
plate 07-weapons/hand-cannon.jpg    1240:729:180:0   30 100 200 cannon
plate 08-moments/wall-run.jpg       850:500:60:120   40 105 235 wall
plate 08-moments/hatch-rip.jpg      1300:764:100:60  50 112 185 steal "$pink"
plate 06-titans/minigun-brute.jpg   1250:735:0:20    50 115 195 titan
plate 02-variety/titan-meteor.jpg   880:517:330:190  60 150 225 stomp
plate 02-variety/moment-eject.jpg   1400:823:20:30   50 108 165 eject
plate 10-eject/4-grapple.jpg        1300:764:200:80  50 118 185 grapple
plate 10-eject/3-fall.jpg           1400:823:68:20   55 110 195 air
plate 10-eject/2-apex.jpg           1400:823:68:20   40 108 180 hands
plate 01-direction/e-print-cockpit.jpg 1160:682:200:20 22 60 130 cockpit
plate 05-enemies/grunt-rifle.jpg    1020:600:100:0   40 120 175 soldier
plate 05-enemies/climber-swarm.jpg  1020:600:0:264   40 130 212 crowd
