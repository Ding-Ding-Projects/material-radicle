// The text of a GitHub Actions workflow that rebuilds the image and updates one instance with
// GitHub's OIDC role. No keys are stored anywhere. The app only shows and saves it for review.
export const REPOSITORY = 'Ding-Ding-Projects/material-radicle';
const PARAMETERS = ['VpcId', 'SubnetA', 'SubnetB', 'Scheme', 'AllowedCidr', 'DesiredCount'];

export function workflowFiles(record) {
  const { account, region, stack, repository, id } = record;
  const role = `mrd-${id}-github`;
  const registry = `${account}.dkr.ecr.${region}.amazonaws.com`;
  const keep = [...PARAMETERS, ...(record.certificate ? ['CertificateArn'] : [])].map((p) => `ParameterKey=${p},UsePreviousValue=true`).join(' \\\n            ');
  const workflow = `# Review before committing. Save as .github/workflows/deploy-aws-${id}.yml
# Runs only when started by hand. Uses GitHub's OIDC role, with no stored AWS keys.
name: Deploy to AWS (${record.name})

on:
  workflow_dispatch:

permissions:
  contents: read
  id-token: write

concurrency:
  group: aws-${id}
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::${account}:role/${role}
          aws-region: ${region}
      - uses: aws-actions/amazon-ecr-login@v2
      - name: Build and push the image
        run: |
          set -eu
          image=${registry}/${repository}:\${GITHUB_SHA::12}
          docker build -f docker/Dockerfile -t "$image" .
          docker push "$image"
          echo "IMAGE=$image" >> "$GITHUB_ENV"
      - name: Update the service
        run: |
          aws cloudformation update-stack --stack-name ${stack} --use-previous-template \\
            --capabilities CAPABILITY_IAM \\
            --parameters ParameterKey=ImageUri,ParameterValue="$IMAGE" \\
            ${keep}
          aws cloudformation wait stack-update-complete --stack-name ${stack}
`;
  const trust = {
    Version: '2012-10-17',
    Statement: [{
      Effect: 'Allow',
      Principal: { Federated: `arn:aws:iam::${account}:oidc-provider/token.actions.githubusercontent.com` },
      Action: 'sts:AssumeRoleWithWebIdentity',
      Condition: { StringEquals: { 'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com', 'token.actions.githubusercontent.com:sub': `repo:${REPOSITORY}:ref:refs/heads/main` } },
    }],
  };
  const permissions = {
    Version: '2012-10-17',
    Statement: [
      { Effect: 'Allow', Action: 'ecr:GetAuthorizationToken', Resource: '*' },
      { Effect: 'Allow', Action: ['ecr:BatchCheckLayerAvailability', 'ecr:BatchGetImage', 'ecr:InitiateLayerUpload', 'ecr:UploadLayerPart', 'ecr:CompleteLayerUpload', 'ecr:PutImage'], Resource: `arn:aws:ecr:${region}:${account}:repository/${repository}` },
      { Effect: 'Allow', Action: ['cloudformation:UpdateStack', 'cloudformation:DescribeStacks', 'cloudformation:DescribeStackEvents'], Resource: `arn:aws:cloudformation:${region}:${account}:stack/${stack}/*` },
      { Effect: 'Allow', Action: ['ecs:RegisterTaskDefinition', 'ecs:DeregisterTaskDefinition', 'ecs:DescribeTaskDefinition', 'ecs:DescribeServices', 'ecs:UpdateService', 'ecs:TagResource', 'elasticloadbalancing:Describe*', 'ec2:Describe*'], Resource: '*' },
      { Effect: 'Allow', Action: 'iam:PassRole', Resource: `arn:aws:iam::${account}:role/${stack}-ExecutionRole-*` },
    ],
  };
  const text = `${workflow}
---- To set up in AWS before the first run (not done by this app) ----
1. Once per account, add the GitHub identity provider token.actions.githubusercontent.com with audience sts.amazonaws.com.
2. Create the role ${role} with this trust policy:
${JSON.stringify(trust, null, 2)}
3. Give it this permissions policy:
${JSON.stringify(permissions, null, 2)}
`;
  return { workflow, text };
}
