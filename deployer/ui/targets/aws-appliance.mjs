// Sign-in and account confirmation for this AWS target.
import { mountAwsAccount } from '../aws-account.mjs';

export default { top: true, mount: (element, api) => mountAwsAccount(element, api, { certificates: false }) };
