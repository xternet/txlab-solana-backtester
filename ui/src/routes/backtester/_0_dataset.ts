import { env } from '$env/dynamic/private';
import { resolve } from 'node:path';

export const isStarterDataset = () => !env.TXLAB_DATASET_DIR;
export const datasetRoot = () => resolve(env.TXLAB_DATASET_DIR ?? '../examples/offline/seed');
