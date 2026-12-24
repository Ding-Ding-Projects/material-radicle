// Whether git actions can run. They go through the host, so for now this is the same as canAct().
import { canAct } from '../../bridge';

export const canGit = (): boolean => canAct();
// A re-export, so the reason stays current; a copy would keep the one from page load.
export { WHY_NO_BRIDGE as WHY_NO_GIT } from '../../bridge';
