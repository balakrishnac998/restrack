import { defineManifest } from '@crxjs/vite-plugin';
import packageJson from '../package.json' with { type: 'json' };
import {
  DEFAULT_SITES,
  PROVIDER_HOST_PATTERNS,
  CUSTOM_SITE_PERMISSION_PATTERNS,
} from './shared/constants/sites.ts';

const EXTENSION_PUBLIC_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEArwf5+edosw+2A2qiuSJ4FO3nA+QwMCk2S8+KQ03Vlj6NOP8vk4V8D1Hf8kDJvJE/ZC9CWcN2iE5MQH2nhRDtISD1c5N3f/80ev0vCj9dYhq8QbQwDLMtIin1wJ+KBQK5xPMWvjERaEjs3ZdcI1zExzdCPc4WiGFLKJopx4jyjGh+mZ8D6wZFKEM9Z+QQH/TG6xg26ejiXYQDrYkO42t5tUS8c2U8ZBHcE+KiTORWDmCruYJduFVOQo3MkovwttHmG0dP1dYGSSBjaoROyYTSjUhPjFR0dNivGUCd9gDMxTQoCbD6FN1P2xK593ufHTefH7bGc7+wX2LooNK1ZrrwhQIDAQAB';

const ICONS = {
  16: 'icons/icon-16.png',
  32: 'icons/icon-32.png',
  48: 'icons/icon-48.png',
  128: 'icons/icon-128.png',
};

export default defineManifest({
  manifest_version: 3,
  name: 'Restrack',
  version: packageJson.version,
  description: packageJson.description,
  key: EXTENSION_PUBLIC_KEY,
  minimum_chrome_version: '116',
  icons: ICONS,
  action: { default_title: 'Open Restrack', default_icon: ICONS },
  background: { service_worker: 'src/background/index.ts', type: 'module' },
  side_panel: { default_path: 'src/ui/sidepanel/index.html' },
  options_page: 'src/ui/app/index.html',
  permissions: [
    'storage',
    'scripting',
    'tabs',
    'sidePanel',
    'alarms',
    'notifications',
    'nativeMessaging',
    'contextMenus',
  ],
  host_permissions: [...PROVIDER_HOST_PATTERNS, ...DEFAULT_SITES.map((site) => site.pattern)],
  optional_host_permissions: [...CUSTOM_SITE_PERMISSION_PATTERNS],
  commands: {
    _execute_action: {
      suggested_key: { default: 'Alt+Shift+R', mac: 'Alt+Shift+R' },
      description: 'Open the Restrack side panel',
    },
    'fill-facts': {
      suggested_key: { default: 'Alt+Shift+F', mac: 'Alt+Shift+F' },
      description: 'Fill known details on this application form',
    },
    'save-job': {
      suggested_key: { default: 'Alt+Shift+S', mac: 'Alt+Shift+S' },
      description: 'Save this job to your tracker',
    },
  },
});
