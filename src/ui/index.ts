// Everything the app needs from the interface.
export { createHud, type Hud } from './hud/hud';
export { HudReader, wreckLabels, type HudData, type Look } from './hud/data';
export { Teacher, type LessonId } from './hud/teach';
export type { CrewLine, Sign } from './hud/talk';
export type { CrewId } from './look';
export { defaultSettings, readSettings, keyName, type KeyAction, type Keys, type Settings } from './settings';
export { createScreens, type Screen, type Screens, type UiSound } from './screens/stack';
export { loadingScreen, titleScreen } from './screens/title';
export { introScreen } from './screens/intro';
export { setupScreen } from './screens/setup';
export { cardScreen } from './screens/cards';
export { doorSign, partSign, placeName } from './screens/doors';
export { unlocksScreen } from './screens/unlocks';
export { settingsScreen } from './screens/settings';
export { pauseScreen, type Held } from './screens/pause';
export { resultsScreen } from './screens/results';
