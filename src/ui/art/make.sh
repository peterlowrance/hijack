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
wide 07-weapons/nailgun.jpg          nailgun
wide 07-weapons/grenade-launcher.jpg grenade
wide 07-weapons/arc-bow.jpg          bow

# Behind the title screen.
cut 01-direction/e-print-leap.jpg 1536:864:0:0 1536:864 80 title
