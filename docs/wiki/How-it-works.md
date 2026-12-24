# How peer-to-peer collaboration works

There is no central server. Each **node** keeps full copies of the repositories it **seeds** and passes them on to other nodes.

| Word | Meaning |
| --- | --- |
| DID | Your name as a key, such as `did:key:z6Mk...` |
| Node id | The same key as peers see it |
| Repository id | The name of a repository, starting with `rad:` |
| Delegate | A person who may change who controls a repository |
| Threshold | How many delegates must agree |
| Patch | A proposed change, stored in the repository |
| Seed | To keep a copy and serve it to others |

A patch goes like this: the author pushes a branch as a patch, their node announces it, peers who seed the repository fetch it, reviewers comment and accept or reject, and a delegate merges and pushes. The next sync carries the merge to everyone.
