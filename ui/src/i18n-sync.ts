// Copy for Sync from GitHub that search needs in both languages. Each entry is [English, Hong Kong Cantonese].
export const SYNC_COPY: Record<string, [string, string]> = {
  'nav.githubSync': ['Sync from GitHub', '由 GitHub 同步'],
  'set.gh-sync-private': ['Sync private GitHub repositories', '同步私人 GitHub 倉庫'],
  'set.gh-sync-private.help': ['They become private Radicle repositories that only allowed computers can fetch.', '佢哋會變成私人 Radicle 倉庫，只有准許嘅電腦先攞得到。'],
  'set.gh-sync-ask': ['Ask before each new private repository is synced', '每個新嘅私人倉庫同步之前都問'],
  'set.gh-sync-ask.help': ['The sync waits on the Sync from GitHub page until you say yes or leave it out.', '同步會喺「由 GitHub 同步」頁等，直到你批准或者唔包括。'],
  'set.gh-sync-open': ['GitHub accounts and sync rules', 'GitHub 帳戶同同步規則'],
  'set.gh-sync-open.help': ['Add a GitHub token, choose repositories and see the queue.', '加 GitHub token、揀倉庫同睇隊伍。'],
  'x.gh-sync-private': ['A private repository on GitHub stays private on Radicle: it is made with rad init --private, never shared publicly, and only the computers on the allow list of the Sync from GitHub page can fetch it. Switch this off to leave every private repository out.', 'GitHub 上面嘅私人倉庫喺 Radicle 都係私人：用 rad init --private 開，唔會公開分享，只有「由 GitHub 同步」頁准許名單上面嘅電腦先攞得到。關咗就唔會包括任何私人倉庫。'],
  'x.gh-sync-ask': ['Before the first sync of each private repository, the queue stops at it and asks on the Sync from GitHub page. The rest of the queue carries on. A yes is remembered for that repository.', '每個私人倉庫第一次同步之前，隊伍會喺嗰度停低，喺「由 GitHub 同步」頁問你。其他嘅照做。批准咗嘅倉庫會記住。'],
  'x.gh-sync-open': ['The Sync from GitHub page holds the GitHub accounts, the list of repositories with bulk and rule-based selection, and the queue that keeps its place on disk.', '「由 GitHub 同步」頁有 GitHub 帳戶、可以一次過或者用規則揀嘅倉庫清單，同埋喺磁碟記住位嘅隊伍。'],
};
