// Whether git actions can run. They go through the host, so for now this is the same as canAct().
import { canAct, WHY_NO_BRIDGE } from '../../bridge';

export const canGit = (): boolean => canAct();
export const WHY_NO_GIT = WHY_NO_BRIDGE;
