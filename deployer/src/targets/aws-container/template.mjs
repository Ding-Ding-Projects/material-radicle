// One CloudFormation stack per instance: Fargate service behind a load balancer, with an
// encrypted EFS file system for /radicle. Exactly one task ever runs, because a Radicle node
// must not share its storage.
import { tags } from './aws.mjs';

const ref = (Ref) => ({ Ref });
const att = (name, attribute) => ({ 'Fn::GetAtt': [name, attribute] });

export function containerTemplate({ id, https }) {
  const tagged = tags(id);
  const keep = { DeletionPolicy: 'RetainExceptOnCreate', UpdateReplacePolicy: 'Retain' };
  const group = (description, ingress) => ({ Type: 'AWS::EC2::SecurityGroup', Properties: { GroupDescription: description, VpcId: ref('VpcId'), SecurityGroupIngress: ingress, Tags: tagged } });
  const from = (port, source) => ({ IpProtocol: 'tcp', FromPort: port, ToPort: port, SourceSecurityGroupId: ref(source) });
  const listenPort = https ? 443 : 80;
  const mount = (subnet) => ({ Type: 'AWS::EFS::MountTarget', Properties: { FileSystemId: ref('Files'), SubnetId: ref(subnet), SecurityGroups: [ref('FilesAccess')] } });
  return {
    AWSTemplateFormatVersion: '2010-09-09',
    Description: `Material Radicle host ${id}`,
    Parameters: {
      VpcId: { Type: 'AWS::EC2::VPC::Id' },
      SubnetA: { Type: 'AWS::EC2::Subnet::Id' },
      SubnetB: { Type: 'AWS::EC2::Subnet::Id' },
      ImageUri: { Type: 'String' },
      Scheme: { Type: 'String', AllowedValues: ['internet-facing', 'internal'] },
      AllowedCidr: { Type: 'String' },
      DesiredCount: { Type: 'Number', Default: 1, MinValue: 0, MaxValue: 1 },
      ...(https ? { CertificateArn: { Type: 'String' } } : {}),
    },
    Resources: {
      BalancerAccess: group('Who may open the load balancer', [{ IpProtocol: 'tcp', FromPort: listenPort, ToPort: listenPort, CidrIp: ref('AllowedCidr') }]),
      TaskAccess: group('Only the load balancer reaches the task', [from(8080, 'BalancerAccess')]),
      FilesAccess: group('Only the task reaches the file system', [from(2049, 'TaskAccess')]),
      Files: { Type: 'AWS::EFS::FileSystem', ...keep, Properties: { Encrypted: true, FileSystemTags: tags(id, { Name: `mrd-${id}-radicle` }) } },
      FilesA: mount('SubnetA'),
      FilesB: mount('SubnetB'),
      Logs: { Type: 'AWS::Logs::LogGroup', Properties: { LogGroupName: `/material-radicle/${id}`, RetentionInDays: 30, Tags: tagged } },
      ExecutionRole: {
        Type: 'AWS::IAM::Role',
        Properties: {
          AssumeRolePolicyDocument: { Version: '2012-10-17', Statement: [{ Effect: 'Allow', Principal: { Service: 'ecs-tasks.amazonaws.com' }, Action: 'sts:AssumeRole' }] },
          ManagedPolicyArns: [{ 'Fn::Sub': 'arn:${AWS::Partition}:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy' }],
          Tags: tagged,
        },
      },
      Cluster: { Type: 'AWS::ECS::Cluster', Properties: { Tags: tagged } },
      Task: {
        Type: 'AWS::ECS::TaskDefinition',
        Properties: {
          Family: `mrd-${id}`,
          RequiresCompatibilities: ['FARGATE'],
          NetworkMode: 'awsvpc',
          Cpu: '512',
          Memory: '1024',
          RuntimePlatform: { CpuArchitecture: 'X86_64', OperatingSystemFamily: 'LINUX' },
          ExecutionRoleArn: att('ExecutionRole', 'Arn'),
          Volumes: [{ Name: 'radicle', EFSVolumeConfiguration: { FilesystemId: ref('Files'), TransitEncryption: 'ENABLED' } }],
          ContainerDefinitions: [{
            Name: 'material-radicle',
            Image: ref('ImageUri'),
            Essential: true,
            PortMappings: [{ ContainerPort: 8080, Protocol: 'tcp' }],
            // The node's control socket stays on the task's own disk, not on the network drive.
            Environment: [{ Name: 'RAD_SOCKET', Value: '/tmp/radicle-control.sock' }, { Name: 'RAD_ALIAS', Value: 'material-radicle' }],
            MountPoints: [{ SourceVolume: 'radicle', ContainerPath: '/radicle' }],
            LogConfiguration: { LogDriver: 'awslogs', Options: { 'awslogs-group': ref('Logs'), 'awslogs-region': ref('AWS::Region'), 'awslogs-stream-prefix': 'host' } },
          }],
          Tags: tagged,
        },
      },
      Balancer: { Type: 'AWS::ElasticLoadBalancingV2::LoadBalancer', Properties: { Type: 'application', Scheme: ref('Scheme'), Subnets: [ref('SubnetA'), ref('SubnetB')], SecurityGroups: [ref('BalancerAccess')], Tags: tagged } },
      Targets: {
        Type: 'AWS::ElasticLoadBalancingV2::TargetGroup',
        Properties: {
          VpcId: ref('VpcId'), Port: 8080, Protocol: 'HTTP', TargetType: 'ip',
          HealthCheckPath: '/api/v1/node', HealthCheckIntervalSeconds: 15, HealthyThresholdCount: 2, UnhealthyThresholdCount: 5,
          TargetGroupAttributes: [{ Key: 'deregistration_delay.timeout_seconds', Value: '10' }],
          Tags: tagged,
        },
      },
      Listener: {
        Type: 'AWS::ElasticLoadBalancingV2::Listener',
        Properties: {
          LoadBalancerArn: ref('Balancer'), Port: listenPort, Protocol: https ? 'HTTPS' : 'HTTP',
          ...(https ? { Certificates: [{ CertificateArn: ref('CertificateArn') }], SslPolicy: 'ELBSecurityPolicy-TLS13-1-2-2021-06' } : {}),
          DefaultActions: [{ Type: 'forward', TargetGroupArn: ref('Targets') }],
        },
      },
      Service: {
        Type: 'AWS::ECS::Service',
        DependsOn: ['Listener', 'FilesA', 'FilesB'],
        Properties: {
          Cluster: ref('Cluster'),
          TaskDefinition: ref('Task'),
          LaunchType: 'FARGATE',
          PlatformVersion: 'LATEST',
          DesiredCount: ref('DesiredCount'),
          HealthCheckGracePeriodSeconds: 120,
          // Stop the old task before starting a new one: never two nodes on one storage.
          DeploymentConfiguration: { MinimumHealthyPercent: 0, MaximumPercent: 100, DeploymentCircuitBreaker: { Enable: true, Rollback: true } },
          LoadBalancers: [{ ContainerName: 'material-radicle', ContainerPort: 8080, TargetGroupArn: ref('Targets') }],
          NetworkConfiguration: { AwsvpcConfiguration: { AssignPublicIp: 'ENABLED', Subnets: [ref('SubnetA'), ref('SubnetB')], SecurityGroups: [ref('TaskAccess')] } },
          PropagateTags: 'SERVICE',
          Tags: tagged,
        },
      },
    },
    Outputs: {
      Address: { Value: att('Balancer', 'DNSName') },
      FileSystemId: { Value: ref('Files') },
      ClusterName: { Value: ref('Cluster') },
      ServiceName: { Value: att('Service', 'Name') },
      TargetGroupArn: { Value: ref('Targets') },
      LogGroup: { Value: ref('Logs') },
    },
  };
}
