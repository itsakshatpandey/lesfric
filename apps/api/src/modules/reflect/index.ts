import { Router } from 'express';
import type { Job } from '../../shared/scheduler/scheduler.js';

export interface ReflectModule {
  router: Router;
  jobs: Job[];
}

export function createReflectModule(): ReflectModule {
  return { router: Router(), jobs: [] };
}
