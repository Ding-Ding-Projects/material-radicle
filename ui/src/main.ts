import '@fontsource-variable/google-sans-flex/rond.css';
import '@fontsource-variable/google-sans-code';
import 'material-symbols/rounded.css';
import './md';
import modernCss from './styles/app.css?inline';
import hostCss from './styles/host.css?inline';
import peopleCss from './styles/people.css?inline';
import reviewCss from './styles/review.css?inline';
import gitCss from './styles/git.css?inline';
import shellCss from './styles/shell.css?inline';
import recordsCss from './styles/records.css?inline';
import wordsCss from './styles/words.css?inline';
import githubCss from './styles/github.css?inline';
import personalCss from './styles/personal.css?inline';
import lookCss from './styles/modern.css?inline';
import workspaceCss from './styles/workspace.css?inline';
import dockviewCss from './styles/dockview.css?inline';
import { applyTheme, watchSystem } from './theme';
import { settings } from './settings';
import { startShell, initTabs } from './shell';
import { saveVocabulary } from './vocab';
import { celebrate } from './celebrate';
import { sound, toast } from './ui';
import { maybeDimSum } from './dimsum';
import { startOnboarding } from './onboarding';
import { t } from './i18n';
import { startWatching } from './watch';
import { startCopies } from './copies';
import copiesCss from './styles/copies.css?inline';
import apiCss from './styles/api.css?inline';
import toolsCss from './styles/tools.css?inline';
import syncCss from './styles/github-sync.css?inline';
import storageCss from './styles/storage.css?inline';
import stepsCss from './styles/steps.css?inline';
import machinesCss from './styles/machines.css?inline';
import materialTokens from './styles/material-tokens.css?inline';
import materialCss from './styles/material.css?inline';
import meterCss from './styles/meter.css?inline';
import { startTabOverflow } from './tab-overflow';

const modern = document.createElement('style');
modern.id = 'modern-look';
modern.textContent = [modernCss, hostCss, peopleCss, reviewCss, gitCss, shellCss, recordsCss, lookCss, wordsCss, githubCss, personalCss, dockviewCss, workspaceCss, copiesCss, toolsCss, apiCss, syncCss, storageCss, machinesCss, stepsCss, meterCss, materialTokens, materialCss].join('\n');
document.head.append(modern);
applyTheme();
watchSystem();
settings.subscribe(() => applyTheme());
setInterval(() => applyTheme(), 60_000); // schedules can switch looks while the app is open
initTabs();
startShell(document.getElementById('app')!);

// Drop a personal-wording JSON anywhere on the window.
addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
addEventListener('drop', async (e) => {
  const f = e.dataTransfer?.files?.[0];
  if (!f || !/json$/i.test(f.name + f.type)) return;
  e.preventDefault();
  const r = saveVocabulary(await f.text());
  if (r.ok) celebrate(r.vocabulary.name);
  else { sound('invalid'); toast(`The dropped file was not used: ${r.error}`, { tone: 'error' }); }
});

startWatching();
startTabOverflow();
startCopies();
if (!settings.get().onboarded) startOnboarding();
else maybeDimSum();
