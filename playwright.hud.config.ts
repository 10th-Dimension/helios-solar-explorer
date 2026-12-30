import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Isolate the extra real-renderer guard without changing the stable main suite inventory.
export default defineConfig({ ...base, testDir: './tests/hud' });
