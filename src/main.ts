import { App } from './app/app';
import { installHooks } from './app/hooks';
import { readAsk } from './app/scenarios';

const app = new App(document.getElementById('app'), document.getElementById('hud'), readAsk(location.search));
installHooks(app);
try {
  await app.load();
  app.run();
  await app.drawn();
  window.__gameReady = true;
} catch (e) {
  app.failed(e instanceof Error ? e.message : String(e));
  throw e;
}
