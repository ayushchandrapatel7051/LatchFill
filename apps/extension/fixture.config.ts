import { defineConfig } from 'wxt';
import config from './wxt.config';

export default defineConfig({ ...config, outDir: '.fixture-output' });
