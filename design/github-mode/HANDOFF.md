# GitHub mode: handoff

A setting that makes the whole app use the words and page layouts GitHub users know. It is off by default, it can be switched at any time, and nothing is lost in either mode. The words are in `docs/github-mode-words.json`. The boards are in `canvas/`, with a picture of each in `frames/`.

Nothing here is built yet. File names below refer to `ui/src` with the review, git and host branches merged in.

## Decisions

| Question | Answer |
| --- | --- |
| Name in the app | "Words the app uses", with "Radicle words" and "GitHub words" |
| Setting | `words: 'radicle' \| 'github'` in `settings.ts`, default `'radicle'`. An unknown value becomes `'radicle'` |
| Where | Settings, Language and wording, first item. Also a new fourth step in first-run setup, so setup has five |
| When it applies | At once, without a reload. A message with Undo follows |
| Reset settings | Goes back to Radicle words, like every other setting |
| School mode | Keeps the choice. It turns off playful text and the personal wording file, and this is neither |
| Personal wording file | Applied after GitHub words, so a person's own words always win |
| Addresses | None changes. Every link and saved tab works in both modes. Two new ones are added for both |

## How the words are swapped

One new module, `ui/src/words.ts`, is the only place that knows both wordings.

1. It imports `docs/github-mode-words.json`. The build must include only `phrases`, not the notes and line numbers.
2. `t()` and `tParts()` in `i18n.ts` ask it first. A phrase with a `key` replaces that entry, in English and in Chinese. An array holds the five tone levels.
3. Text written directly in a view goes through it as well. Many views do this today, so `t()` alone is not enough:
   - `words.ts` exports its own `html`. It takes the fixed parts of a template, swaps the phrases, and hands the result to Lit. Keep one swapped copy per template and mode in a `WeakMap`, with `raw` copied, or Lit rebuilds the page on every draw. Values between the parts are never touched, so a repository called "seed" stays "seed".
   - `say('Stop seeding')` is for text passed to a helper such as `btn`, `chip`, `panel`, `confirm`, `act` or `empty`. `` say`Revision ${n}` `` is for text with a value in it. Its holes match the `{holes}` in the JSON by position.
4. Matching is by whole piece of text. A phrase may match inside a longer piece only when it has a space in it. Longest first.
5. There is no word-by-word replacement. "Stop the node" would become "Stop the your server". If a sentence has no phrase, the test fails.

Chinese: phrases carry written Chinese for GitHub mode. Views with hard-coded English have no Chinese in either mode today. When such a view gets Chinese, the phrase is ready.

### A missed word is a test failure

Add `ui/test/words.test.ts` with three checks.

1. **Source check.** Run the scan in `scripts/words/words.mjs` over `ui/src`. It reads every string with the TypeScript parser, applies the phrases, and lists any sentence that still has a word from `forbiddenInGitHubMode`. The list must be empty. It also fails if a phrase no longer matches anything in the app, so old entries do not pile up. Move the script to `scripts/` when you do this.
2. **Screen check.** With demo data and `words: 'github'`, draw every page in `catalog.ts` and every repository section and tab. Read the text, `aria-label`, `title`, `placeholder` and `alt`. Skip `code`, `pre` and anything marked `data-user-text` (titles, bodies, names, branch names, commit messages, original output). No forbidden word may remain.
3. **Break it on purpose.** Remove one phrase in the test and expect check 1 to name the file and line.

Today the scan reads 2,656 pieces of text and reports none without GitHub wording. Run it with:

```sh
node scripts/words/words.mjs            # reads ui/src
node scripts/words/words.mjs <folder>   # reads another copy of the source
```

It writes `docs/github-mode-words.json` from `words-data.mjs` and `words-more.mjs`. Edit those two, not the JSON. The scan also writes `ui/src/words.json`, which the app reads, so run it after any wording change. `ui/test/words.test.ts` and `ui/test/words-pages.test.ts` fail when a word is missed.

## Pages

Order the tabs and pages like this in GitHub mode. The ids in the address stay the same.

| Board | Route | Changes in |
| --- | --- | --- |
| `Main` | `#/settings/language` | `views/settings-items.ts`, `settings.ts` |
| `First-Run` | first-run dialog | `onboarding.ts`, new step after the look |
| `Dashboard` | `#/home` | `views/home.ts` |
| `Code` | `#/repo/<id>/source` | `views/repo/index.ts`, `views/repo/source.ts` |
| `Issues` | `#/repo/<id>/issues` | `views/repo/lists.ts`, `views/repo/filters.ts` |
| `Issue` | `#/repo/<id>/issue/<issue>` | `views/repo/issue.ts`, `views/repo/people.ts` |
| `Pull-Requests` | `#/repo/<id>/patches` | `views/repo/lists.ts`, `views/repo/filters.ts` |
| `Pull-Request` | `#/repo/<id>/patch/<patch>/talk`, `/commits`, `/changes` | `views/repo/patch.ts`, `views/repo/patch-merge.ts` |
| `Notifications` | `#/inbox`, with `#/notifications` as its second list | `views/node/inbox.ts`, `views/notifications.ts`, `pages.ts` |
| `Profile` | `#/identity`, and `#/user/<account>` for others | `views/node/identity.ts`, `views/user.ts` |
| `Repository-Settings` | `#/repo/<id>/settings`, new section | `views/repo/index.ts`, `views/node/identity-doc.ts`, `views/node/policies.ts` |
| `New-Repository` | `#/git/new`, a new page inside Git | `views/git.ts`, `views/git/share.ts` |
| `Your-Server` | `#/nodes` | `views/node/nodes.ts`, `peers.ts`, `policies.ts` |
| `Command-Palette` | any page | `palette.ts`, `commands.ts`, `views/search.ts`, `catalog.ts` |
| `Phone-Code`, `Phone-Pull-Request` | as above, 390px | the same files and the stylesheet |

The two new addresses, repository settings and new repository, exist in both modes. With Radicle words the first is called "Identity document" and keeps its present form.

### Repository header and tabs

- The title is the first maintainer, a slash and the name. It is a label, not an address. Two repositories can have the same title, so the repository ID stays in About.
- Watch, Fork, Mirror and Favourite sit on the right. Watch and Favourite stay on this device and have no count. Fork shows the number of accounts that pushed. Mirror shows the number of servers that hold a copy.
- Tabs: Code, Issues, Pull requests, Forks (`peers`), Activity, Mirrors (`network`), Local clone (`git`), Settings.
- Commits (`commits`) has no tab, as on GitHub. The commit count above the file table opens it. With Radicle words it keeps its tab.
- On a phone the tabs scroll sideways and the four buttons move into the menu, except Watch and Mirror on Code.

### Pull request page

- Tabs: Conversation (`talk`), Commits (`commits`), Files changed (`changes`). The Merge tab (`merge`) goes away in GitHub mode, and its address opens Conversation at the merge box.
- The review form opens from "Review changes" on Files changed. It keeps the same three choices.
- The merge box lists every condition and names what is missing:

| Line | Missing when | Way out |
| --- | --- | --- |
| State | Draft, closed or already merged | Ready for review, or Reopen |
| Local clone | None on this computer | Clone |
| Local clone is clean | Changes that are not committed | Open local clone |
| You are a maintainer | Your account is not in the list | None. Say who can merge |
| Reviews | Never missing. Shows the counts | None |
| Conflicts | Known only while merging. Everything is put back | The steps already in the merge view |
| Maintainers needed | Fewer have pushed the merge than the repository needs | Copy the steps for the others |

- Reviews never turn the merge button off. Radicle does not count them.

### Repository settings

Radicle has two different numbers, and this page must not mix them:

- **Maintainers needed to merge** is the threshold. It counts maintainers who pushed the same commit to the default branch.
- **A change to these settings** needs more than half of the maintainers, whatever the threshold is. This is how Radicle's own code decides it (`majority` in its identity document).

The app says today that the threshold is "How many delegates must accept a change". That is wrong for settings changes in Radicle words too, and is worth fixing in both modes.

Mirroring is a choice of this server only. It applies at once and is not part of the signed change, so it has its own panel below the "Propose changes" bar.

### Search

Every command, page and setting is indexed with its Radicle and GitHub words in both modes. A result found by its other name says so, for example "Radicle: seed". The regex builder searches both as well.

## Honest sentences

Each term in the JSON may have a `truth`: one sentence where Radicle differs. Show it once, on the page where it matters, with the info icon as on the boards. Do not put it in a tooltip only. `neverClaim` lists what the app must not suggest: stars, organisations, checks, releases, branch protection, squash merges, password reset and issue numbers.

## Data the boards need and the app does not have

| Board | Missing |
| --- | --- |
| `Code` | The last commit of each file. The node gives one commit per folder. A local clone can answer with `git log -1 -- <path>`. Without a clone, leave the column out |
| `Dashboard` | Pull requests across repositories. Ask each mirrored repository for its open ones, a few at a time |
| `Pull-Request` | How many maintainers pushed the merge. Compare the default branch of each maintainer's fork |
| `Pull-Request` | "Viewed" on a file. Keep it on this device, by update and file |
| `Issue` | Label and assignee changes in order. The stored issue has them, the present page does not read them |
| `Your-Server` | Up to date or not for each mirrored repository. `rad sync status` can tell, one repository at a time |

Build the page without the missing part first, rather than showing a guess.

## What stays the same

- Commands, IDs, setting keys and original output, on screen and when copied. `rad patch checkout` stays `rad patch checkout`.
- Anything a person wrote: titles, descriptions, comments, commit messages, names and branches.
- Every action, setting and tool. A page that is not in GitHub's layout (Right now, History, Help, Look up, Advanced) keeps its place.
- Product name, icon, colours, shapes and motion. There is no GitHub logo, artwork or styling. The Code button uses the theme colour.
- Tabs, favourites, drafts and history when the mode changes. Tab titles are drawn from the page, so they change by themselves.
- History and the changelog keep the words they were written with.

## Boards

```sh
node design/github-mode/tools/build.mjs    # writes canvas/
node design/github-mode/tools/render.mjs   # checks every board and writes frames/
```

`render.mjs` opens each board in a browser with no window. It checks sideways scrolling, contrast, one main heading, one main action, dark colours, motion off, reduced motion, 44px targets on phones, and that every button can be pressed without an error. All sixteen boards pass. Boards with several states, such as the merge box, have a frame for each, listed in `tools/views.json`.

All names and numbers on the boards are sample data.
