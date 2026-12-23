// A fake AWS account: the aws CLI, ssh, ssh-keygen, curl and the image registry. Every call is
// recorded with its arguments. Used by the tests and the screen captures; nothing is contacted.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { StepError, CancelledError, sleep } from '../src/core/errors.mjs';
import { qcow2Fixture } from './qcow2-fixture.mjs';

export const ACCOUNT = '123456789012';
const sha = (data) => createHash('sha256').update(data).digest('hex');
const disk = qcow2Fixture();

// The published releases and the image registry, answered without any network.
export const COMMIT = 'abcabcabcabc';
const blobs = [Buffer.from('{"config":true}'), Buffer.from('layer-one')];
const manifest = JSON.stringify({ mediaType: 'application/vnd.oci.image.manifest.v1+json', config: { digest: `sha256:${sha(blobs[0])}`, size: blobs[0].length }, layers: [{ digest: `sha256:${sha(blobs[1])}`, size: blobs[1].length }] });
export const IMAGE_DIGEST = `sha256:${sha(manifest)}`;

export function fakeAwsFetch({ tag = `appliance-2-${COMMIT}`, reachable = () => true } = {}) {
  const state = { tag };
  const fetchImpl = async (input) => {
    const url = new URL(input);
    if (url.hostname === 'ghcr.io') {
      if (url.pathname === '/token') return Response.json({ token: 'anonymous' });
      if (url.pathname.includes('/manifests/')) return new Response(manifest);
      const blob = blobs.find((b) => url.pathname.endsWith(sha(b)));
      return blob ? new Response(blob) : new Response('', { status: 404 });
    }
    if (url.pathname.endsWith('/releases')) {
      return Response.json([{ tag_name: state.tag, assets: ['material-radicle-appliance.qcow2', 'APPLIANCE-SHA256SUMS.txt'].map((name) => ({ name, size: disk.length, browser_download_url: `https://example.test/${state.tag}/${name}` })) }]);
    }
    if (url.pathname.endsWith('.qcow2')) return new Response(disk);
    if (url.pathname.endsWith('SHA256SUMS.txt')) return new Response(`${sha(disk)}  material-radicle-appliance.qcow2\n`);
    if (!reachable(url)) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
    return new Response('{"id":"z6Mk","version":"1.2.0"}');
  };
  return Object.assign(fetchImpl, { state });
}

// fail: { 'service operation': stderr text }. delay: milliseconds for slow operations.
export function fakeAws({ fail = {}, delay = 0, signedIn = true, kinds = { default: 'login', work: 'sso' }, targetState = () => 'healthy', stackStatus = () => undefined, loginWorks = () => true, account = ACCOUNT } = {}) {
  const calls = [];
  const state = { signedIn, stacks: new Map(), buckets: new Set(), roles: new Set(), images: new Map(), snapshots: new Set(), volumes: new Set(), repositories: new Set(), hostKey: 1, running: 'running', tag: '' };
  let next = 1;
  const id = (prefix) => `${prefix}-0${String(next++).padStart(16, '0')}`;
  const say = (stdout = '', code = 0, stderr = '') => ({ code, stdout, stderr, lines: `${stdout}\n${stderr}`.split('\n').filter(Boolean) });
  const json = (value) => say(JSON.stringify(value));
  const gone = (what) => say('', 254, `An error occurred (NotFound): ${what} does not exist`);
  const value = (args, flag) => args[args.indexOf(flag) + 1];

  function aws(args) {
    if (args[0] === '--version') return say('aws-cli/2.31.0 Python/3.13.7 Windows/11 exe/AMD64');
    if (args[0] === 'configure') {
      if (args[1] === 'list-profiles') return say(Object.keys(kinds).join('\n'));
      const kind = kinds[value(args, '--profile')] ?? 'none';
      const key = args[2];
      return (kind === 'sso' && key === 'sso_session') || (kind === 'login' && key === 'login_session') || (kind === 'keys' && key === 'aws_access_key_id') ? say('set\n') : say('', 1);
    }
    const op = `${args[0]} ${args[1]}`;
    if (fail[op]) return say('', 254, fail[op]);
    if (op === 'sso login' || args[0] === 'login') { state.signedIn = true; return say('Open this link: https://signin.example.test/device'); }
    if (op === 'sso logout' || args[0] === 'logout') { state.signedIn = false; return say(''); }
    if (!state.signedIn) return say('', 255, 'Unable to locate credentials. Sign in to continue.');
    switch (op) {
      case 'sts get-caller-identity': return json({ Account: account, Arn: `arn:aws:iam::${account}:user/owner` });
      case 'ec2 describe-vpcs': return json({ Vpcs: [{ VpcId: 'vpc-0a1b' }] });
      case 'ec2 describe-subnets': return json({ Subnets: ['a', 'b'].map((z) => ({ SubnetId: `subnet-${z}`, AvailabilityZone: `us-east-1${z}`, MapPublicIpOnLaunch: true })) });
      case 'acm list-certificates': return json({ CertificateSummaryList: [{ CertificateArn: `arn:aws:acm:us-east-1:${account}:certificate/1111`, DomainName: 'code.example.test' }] });
      case 'ecr create-repository': state.repositories.add(value(args, '--repository-name')); return json({});
      case 'ecr batch-check-layer-availability': return json({ layers: [] });
      case 'ecr initiate-layer-upload': return json({ uploadId: 'u1' });
      case 'ecr upload-layer-part': case 'ecr complete-layer-upload': case 'ecr put-image': return json({});
      case 'ecr describe-images': return json({ imageDetails: [{ imageDigest: IMAGE_DIGEST }] });
      case 'ecr delete-repository': return state.repositories.delete(value(args, '--repository-name')) ? json({}) : gone('repository');
      case 'cloudformation create-stack': {
        const name = value(args, '--stack-name');
        const tags = JSON.parse(value(args, '--tags'));
        state.stacks.set(name, { tags, status: stackStatus(name) ?? 'CREATE_COMPLETE' });
        state.volumes.add('vol-0data');
        return json({ StackId: name });
      }
      case 'cloudformation update-stack': { state.stacks.get(value(args, '--stack-name')).status = 'UPDATE_COMPLETE'; return json({}); }
      case 'cloudformation describe-stacks': {
        const stack = state.stacks.get(value(args, '--stack-name'));
        if (!stack) return gone('stack');
        const outputs = { InstanceId: 'i-0abc', SecurityGroupId: 'sg-0abc', Address: 'mrd-lb.us-east-1.elb.example.test', FileSystemId: 'fs-0abc', ClusterName: 'mrd', ServiceName: 'mrd', TargetGroupArn: 'arn:aws:elasticloadbalancing:tg', LogGroup: '/material-radicle/x' };
        return json({ Stacks: [{ StackStatus: stack.status, Tags: stack.tags, Outputs: Object.entries(outputs).map(([OutputKey, OutputValue]) => ({ OutputKey, OutputValue })) }] });
      }
      case 'cloudformation describe-stack-events': return json({ StackEvents: [{ LogicalResourceId: 'Server', ResourceStatus: 'CREATE_FAILED', ResourceStatusReason: 'You are not authorized to perform this operation.' }] });
      case 'cloudformation describe-stack-resources': return json({ StackResources: [{ LogicalResourceId: 'Balancer', PhysicalResourceId: 'arn:balancer' }] });
      case 'cloudformation delete-stack': state.stacks.delete(value(args, '--stack-name')); return json({});
      case 'elbv2 describe-target-health': return json({ TargetHealthDescriptions: [{ TargetHealth: { State: targetState() } }] });
      case 'ecs update-service': return json({});
      case 'logs describe-log-streams': return json({ logStreams: [{ logStreamName: 'task/1' }] });
      case 'logs get-log-events': return json({ events: [{ message: 'Material Radicle on http://0.0.0.0:8080' }] });
      case 's3api create-bucket': state.buckets.add(value(args, '--bucket')); return json({});
      case 's3api put-bucket-tagging': case 's3api delete-object': return json({});
      case 's3api delete-bucket': return state.buckets.delete(value(args, '--bucket')) ? json({}) : gone('bucket');
      case 'iam create-role': state.roles.add(value(args, '--role-name')); return json({});
      case 'iam put-role-policy': case 'iam delete-role-policy': return json({});
      case 'iam delete-role': return state.roles.delete(value(args, '--role-name')) ? json({}) : gone('role NoSuchEntity');
      case 'ec2 import-snapshot': return json({ ImportTaskId: 'import-snap-0abc' });
      case 'ec2 describe-import-snapshot-tasks': { const snap = id('snap'); state.snapshots.add(snap); return json({ ImportSnapshotTasks: [{ SnapshotTaskDetail: { Status: 'completed', SnapshotId: snap, Progress: '100' } }] }); }
      case 'ec2 cancel-import-task': return json({});
      case 'ec2 create-tags': return json({});
      case 'ec2 register-image': { const image = id('ami'); state.images.set(image, JSON.parse(value(args, '--block-device-mappings'))); return json({ ImageId: image }); }
      case 'ec2 describe-images': { const map = state.images.get(value(args, '--image-ids')); return map ? json({ Images: [{ BlockDeviceMappings: map }] }) : gone('InvalidAMIID.Unavailable'); }
      case 'ec2 deregister-image': state.images.delete(value(args, '--image-id')); return json({});
      case 'ec2 delete-snapshot': return state.snapshots.delete(value(args, '--snapshot-id')) ? json({}) : gone('InvalidSnapshot.NotFound');
      case 'ebs start-snapshot': { const snap = id('snap'); state.snapshots.add(snap); return json({ SnapshotId: snap }); }
      case 'ebs put-snapshot-block': case 'ebs complete-snapshot': return json({});
      case 'ec2 describe-snapshots': return json({ Snapshots: [{ State: 'completed' }] });
      case 'ec2 modify-instance-attribute': return json({});
      case 'ec2 describe-instances': return json({ Reservations: [{ Instances: [{ PublicIpAddress: '203.0.113.40', State: { Name: state.running }, BlockDeviceMappings: [{ DeviceName: '/dev/sdf', Ebs: { VolumeId: 'vol-0data' } }] }] }] });
      case 'ec2 get-console-output': return json({ Output: `boot log\nMRD-HOSTKEY ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIhost${state.hostKey}\nMRD-DATA mounted\n` });
      case 'ec2 start-instances': state.running = 'running'; return json({});
      case 'ec2 stop-instances': state.running = 'stopped'; return json({});
      case 'ec2 reboot-instances': return json({});
      case 'ec2 create-replace-root-volume-task': state.hostKey++; return json({ ReplaceRootVolumeTask: { ReplaceRootVolumeTaskId: 'replacevol-0abc' } });
      case 'ec2 describe-replace-root-volume-tasks': return json({ ReplaceRootVolumeTasks: [{ TaskState: 'succeeded' }] });
      case 'ec2 describe-volumes': return json({ Volumes: [...state.volumes].map((VolumeId) => ({ VolumeId, State: 'available' })) });
      case 'ec2 delete-volume': state.volumes.delete(value(args, '--volume-id')); return json({});
      default:
        if (args[0] === 's3' && args[1] === 'cp') return say('');
        return say('', 252, `fake AWS does not know "${op}"`);
    }
  }

  function reply(tool, args, opts) {
    if (/aws(\.exe)?$/.test(tool)) return aws(args);
    if (tool === 'curl') return say('203.0.113.7\n');
    if (tool === 'icacls' || tool === 'cmd.exe') return say('');
    if (tool === 'ssh-keygen') {
      const file = value(args, '-f');
      writeFileSync(file, 'fake private half\n');
      writeFileSync(`${file}.pub`, 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIfake mrd\n');
      return say('');
    }
    if (tool === 'ssh') {
      if (args.includes('-N')) return new Promise((done) => opts.signal?.addEventListener('abort', () => done(say('')), { once: true }));
      if (!loginWorks()) return say('', 255, 'ssh: connect to host 203.0.113.40 port 22: Connection timed out');
      if (args.at(-1).startsWith('journalctl')) return say('Material Radicle on http://0.0.0.0:8080\n');
      return say('mrd-ok\n');
    }
    throw Object.assign(new StepError(`${tool} is not installed or not on PATH.`), { missing: true });
  }

  const run = async (tool, args, opts = {}) => {
    calls.push({ tool, args });
    if (opts.signal?.aborted) throw new CancelledError();
    if (delay && /aws(\.exe)?$/.test(tool) && /^(s3 cp|ec2 import-snapshot|cloudformation create-stack)$/.test(`${args[0]} ${args[1]}`)) await sleep(delay, opts.signal);
    const result = await reply(tool, args, opts);
    for (const line of result.lines) opts.onLine?.(line);
    if (result.code !== 0 && !opts.allowFail) throw new StepError(`${tool} failed with exit code ${result.code}.`, { command: `${tool} ${args.join(' ')}`, code: result.code, tail: result.lines, recovery: opts.recovery });
    return result;
  };
  // "service operation" of every aws call, in order.
  const ops = () => calls.filter((c) => /aws(\.exe)?$/.test(c.tool)).map((c) => `${c.args[0]} ${c.args[1]}`);
  return { run, calls, ops, state };
}
