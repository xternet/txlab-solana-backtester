import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { readTxlabBase } from 'txlab-kit/base';

export default {
  preprocess: vitePreprocess(),
  kit: { adapter: adapter(), paths: { base: readTxlabBase(), relative: false } }
};
