import { AppError, ErrorCode } from '@/shared/errors';
import type { BackgroundContracts } from '@/shared/messaging/contracts';
import type { HandlerMap } from '@/shared/messaging/router';
import type { Container } from './container';

const senderTabId = (sender: chrome.runtime.MessageSender): number => {
  if (sender.tab?.id === undefined) throw new AppError(ErrorCode.Validation, 'Message must come from a tab');
  return sender.tab.id;
};

/** Pages send a negative tab id to mean "the tab I'm in". */
const targetTabId = (tabId: number, sender: chrome.runtime.MessageSender): number =>
  tabId > 0 ? tabId : senderTabId(sender);

export const createHandlers = (c: Container): HandlerMap<BackgroundContracts> => ({
  'settings/get': () => c.settings.get(),
  'settings/update': (patch) => c.settings.update(patch),
  'sites/sync': () => c.settings.syncSites(),
  'sites/enable-tab': ({ tabId }) => c.pageAccess.enableTab(tabId),

  'providers/list': () => c.providers.list(),
  'providers/has-active': () => c.providers.hasActive(),
  'providers/save': ({ profile, apiKey }) => c.providers.save(profile, apiKey),
  'providers/delete': ({ id }) => c.providers.delete(id),
  'providers/test': ({ id }) => c.providers.test(id),
  'keychain/status': () => c.providers.keychainStatus(),
  'keychain/lock': () => c.providers.lock(),

  'facts/list': () => c.profile.listFacts(),
  'facts/save': (fact) => c.profile.saveFact(fact),
  'facts/delete': ({ id }) => c.profile.deleteFact(id),
  'addresses/list': () => c.profile.listAddresses(),
  'addresses/save': (address) => c.profile.saveAddress(address),
  'addresses/delete': ({ id }) => c.profile.deleteAddress(id),
  'skills/list': () => c.profile.listSkills(),
  'skills/save': (skill) => c.profile.saveSkill(skill),
  'skills/delete': ({ id }) => c.profile.deleteSkill(id),
  'narratives/list': () => c.profile.listNarratives(),
  'narratives/save': (narrative) => c.profile.saveNarrative(narrative),
  'narratives/delete': ({ id }) => c.profile.deleteNarrative(id),
  'personas/list': () => c.profile.listPersonas(),
  'personas/save': (persona) => c.profile.savePersona(persona),
  'personas/delete': ({ id }) => c.profile.deletePersona(id),
  'regions/list': () => c.profile.listRegions(),
  'regions/save': (region) => c.profile.saveRegion(region),
  'regions/delete': ({ id }) => c.profile.deleteRegion(id),
  'files/save': (file) => c.profile.saveFile(file),
  'files/get': ({ id }) => c.profile.getFile(id),
  'resume/extract': ({ text, personaId }) => c.resume.extract(text, personaId),

  'questions/list': () => c.memory.list(),
  'questions/delete': ({ id }) => c.memory.deleteQuestion(id),
  'answers/save': (answer) => c.memory.saveAnswer(answer),
  'answers/delete': ({ id }) => c.memory.deleteAnswer(id),
  'memory/remember': (request) => c.fill.remember(request),

  'fill/plan': ({ tabId }) => c.fill.plan(tabId),
  'fill/scan': ({ tabId }) => c.fill.scan(tabId),
  'fill/draft': (request) => c.answers.draft(request),
  'fill/preview-prompt': (request) => c.answers.previewPrompt(request),
  'fill/apply': ({ tabId, instructions }) => c.fill.apply(tabId, instructions),
  'fill/quick-facts': ({ tabId }, sender) => c.fill.quickFacts(targetTabId(tabId, sender)),
  'fill/undo': ({ tabId }, sender) => c.fill.undo(targetTabId(tabId, sender)),
  'fill/reveal': ({ tabId, ref }) => c.markers.reveal(tabId, ref),
  'fill/take-field-request': ({ tabId }) => c.menus.takeFieldRequest(tabId),
  'page/loaded': (_payload, sender) => c.applications.checkPage(senderTabId(sender)),
  'apply/get': ({ tabId }) => c.applyRuns.get(tabId),
  'apply/start': ({ tabId }) => c.applyRuns.start(tabId),
  'apply/continue': ({ tabId }) => c.applyRuns.resume(tabId),
  'apply/stop': ({ tabId }) => c.applyRuns.stop(tabId),

  'job/current': ({ tabId }) => c.applications.currentView(tabId),
  'job/save': async ({ tabId, job }) => c.applications.saveJob(await c.jobs.withGeography(job), tabId),
  'job/attach': ({ tabId, applicationId }) => c.applications.attachToTab(tabId, applicationId),
  'job/clear': ({ tabId }) => c.applications.detachFromTab(tabId),
  'job/update': ({ tabId, job }) => c.applications.updateTabJob(tabId, job),

  'applications/list': () => c.applications.list(),
  'applications/update': (application) => c.applications.update(application),
  'applications/status': ({ id, status, note }) => c.applications.changeStatus(id, status, note),
  'applications/delete': ({ id }) => c.applications.delete(id),
  'applications/export-csv': () => c.applications.exportCsv(),
  'applications/cover-letter': ({ id }) => c.insights.coverLetter(id),
  'applications/match': ({ id }) => c.insights.match(id),
  'applications/explain-gaps': ({ id }) => c.insights.explainGaps(id),
  'form/changed': (_change, sender) => c.broadcaster.formChanged(sender.tab?.id),
  'form/field-edited': (edit, sender) => c.broadcaster.fieldEdited(sender.tab?.id, sender.frameId, edit),
  'submission/record': (captured, sender) => c.applications.recordSubmission(captured, sender.tab?.id),

  'usage/list': () => c.usage.list(),
  'logs/list': () => c.logBuffer.snapshot(),
  'backup/export': ({ passphrase }) => c.backup.export(passphrase),
  'backup/import': ({ passphrase, content }) => c.backup.import(passphrase, content),

  'chat/list': () => c.agent.list(),
  'chat/get': ({ id }) => c.agent.get(id),
  'chat/send': ({ sessionId, text, tabId }) => c.agent.send(sessionId, text, tabId),
  'chat/approve': ({ sessionId, toolCallId, approved }) =>
    c.agent.resolveApproval(sessionId, toolCallId, approved),
  'chat/delete': ({ id }) => c.agent.delete(id),

  'ui/open-side-panel': async (_payload, sender) => {
    await chrome.sidePanel.open({ tabId: senderTabId(sender) });
  },
});
