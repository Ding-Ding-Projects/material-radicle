// One CloudFormation stack per server: a firewall group and one EC2 instance with a separate data
// disk for /var/lib/radicle and a small seed disk that carries the first-boot settings.
import { tags } from '../aws-container/aws.mjs';

const ref = (Ref) => ({ Ref });
const open = (port, CidrIp) => ({ IpProtocol: 'tcp', FromPort: port, ToPort: port, CidrIp });

// web: true when port 8080 is reachable from outside (otherwise it is used only through SSH).
export function applianceTemplate({ id, web }) {
  const tagged = tags(id);
  return {
    AWSTemplateFormatVersion: '2010-09-09',
    Description: `Material Radicle server ${id}`,
    Parameters: {
      VpcId: { Type: 'AWS::EC2::VPC::Id' },
      SubnetId: { Type: 'AWS::EC2::Subnet::Id' },
      ImageId: { Type: 'AWS::EC2::Image::Id' },
      InstanceType: { Type: 'String' },
      SeedSnapshot: { Type: 'String' },
      DataGb: { Type: 'Number', MinValue: 8, MaxValue: 1000 },
      SshCidr: { Type: 'String' },
      ...(web ? { WebCidr: { Type: 'String' } } : {}),
    },
    Resources: {
      Access: {
        Type: 'AWS::EC2::SecurityGroup',
        Properties: { GroupDescription: 'Who may reach the server', VpcId: ref('VpcId'), SecurityGroupIngress: [open(22, ref('SshCidr')), ...(web ? [open(8080, ref('WebCidr'))] : [])], Tags: tagged },
      },
      Server: {
        Type: 'AWS::EC2::Instance',
        Properties: {
          ImageId: ref('ImageId'),
          InstanceType: ref('InstanceType'),
          NetworkInterfaces: [{ DeviceIndex: '0', AssociatePublicIpAddress: true, SubnetId: ref('SubnetId'), GroupSet: [ref('Access')] }],
          // The data disk is kept on removal once the app has switched this off after creation.
          BlockDeviceMappings: [
            { DeviceName: '/dev/sdf', Ebs: { VolumeSize: ref('DataGb'), VolumeType: 'gp3', Encrypted: true, DeleteOnTermination: true } },
            { DeviceName: '/dev/sdg', Ebs: { SnapshotId: ref('SeedSnapshot'), VolumeType: 'gp3', DeleteOnTermination: true } },
          ],
          PropagateTagsToVolumeOnCreation: true,
          MetadataOptions: { HttpTokens: 'required' },
          Tags: tags(id, { Name: `mrd-${id}` }),
        },
      },
    },
    Outputs: { InstanceId: { Value: ref('Server') }, SecurityGroupId: { Value: ref('Access') } },
  };
}
