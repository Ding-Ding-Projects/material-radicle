// Copy for Encrypted storage that search needs in both languages. Each entry is [English, Hong Kong Cantonese].
export const STORAGE_COPY: Record<string, [string, string]> = {
  'nav.storage': ['Encrypted storage', '加密儲存'],
  'nav.backup': ['Backup and restore', '備份同還原'],
  'set.storage-open': ['Encrypted storage disks', '加密儲存磁碟'],
  'set.storage-open.help': ['Make a disk with your own password, add files, and sync it to Radicle in parts.', '用你自己嘅密碼整磁碟、加檔案，再一部分一部分咁同步去 Radicle。'],
  'set.storage-upload': ['Big files on this host', '主機上嘅大檔案'],
  'set.storage-upload.help': ['Upload a file bigger than one fetch; the host splits it into parts in the background.', '上載大過一次攞上限嘅檔案；主機會喺背後拆開。'],
  'set.storage-lock-all': ['Lock every disk now', '即刻鎖晒所有磁碟'],
  'set.storage-lock-all.help': ['Forgets every key held in memory. Each disk needs its password again.', '忘記記憶體入面所有密匙。每個磁碟都要再打密碼。'],
  'set.storage-lock-all.done': ['Every disk is locked.', '所有磁碟都鎖咗。'],
  'set.storage-lock-all.none': ['No disk was unlocked.', '冇磁碟解咗鎖。'],
  'x.storage-open': ['A storage disk keeps each file encrypted with AES-256-GCM under a key made from the password you choose. The password is never stored or sent; only the key is held in memory while the disk is unlocked. Syncing cuts the encrypted files into parts under the size one fetch takes, with one master repository whose list of parts is encrypted too. It is not mounted as a drive yet.', '儲存磁碟會用你揀嘅密碼整出嚟嘅密匙，以 AES-256-GCM 加密每個檔案。密碼唔會儲存或者傳出去；解咗鎖嘅時候淨係密匙喺記憶體入面。同步會將加密咗嘅檔案切成細過一次攞上限嘅部分，主倉庫入面嘅部分清單都係加密。暫時未掛載做磁碟機。'],
  'x.storage-upload': ['On the Docker host, a file is sent in pieces that continue after an interruption. When it is all there, the host cuts it into part repositories with one master, checks every part with SHA-256 and carries on after a restart from its journal.', '喺 Docker 主機，檔案會分件傳，斷咗可以繼續。收齊之後主機會切成部分倉庫加一個主倉庫，用 SHA-256 檢查每部分，重開之後跟紀錄繼續。'],
  'x.storage-lock-all': ['Locks every unlocked disk on this computer at once. A disk that is syncing locks when that sync finishes.', '一次過鎖晒呢部機所有解咗鎖嘅磁碟。同步緊嘅會喺同步完之後鎖。'],
};
