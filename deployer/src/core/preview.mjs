// "What will be made", worked out from the option values while the person is still choosing.
// A target may export its own preview(ctx, values) with the same shape; this is the fallback.
import { L } from './text.mjs';

const NAME = 'material-radicle';

export async function defaultPreview(ctx, plugin, fields, values = {}) {
  const field = (name) => fields.find((f) => f.name === name);
  const value = (name) => values[name] ?? field(name)?.default ?? '';
  const local = !field('sshHost');
  const records = ctx.registry.list();

  // Free values for fields the target leaves empty. They are shown, and the plan still has the last word.
  const suggested = {};
  const empty = (name) => field(name) && field(name).default === undefined;
  if (empty('name')) {
    const used = new Set(records.map((r) => r.name));
    let name = NAME;
    for (let n = 2; used.has(name); n++) name = `${NAME}-${n}`;
    suggested.name = name;
  }
  const taken = local ? records.filter((r) => r.hostKey === 'local').flatMap((r) => Object.values(r.ports ?? {})) : [];
  for (const [name, start] of [['webPort', 8080], ['peerPort', 8776]]) {
    if (!empty(name)) continue;
    try { suggested[name] = await ctx.ports.free(start, { taken, local }); } catch { /* the plan will say why */ }
  }

  const name = value('name') || suggested.name || '';
  const stops = [];
  if (field('imageSource')) {
    const build = value('imageSource') === 'build';
    const commit = ctx.source.info()?.commit?.slice(0, 12);
    stops.push({
      icon: 'inventory_2', label: L('Image', '映像'), step: 'image',
      value: build ? L('Built from the included source', '用附帶原始碼建置') : L('Published image', '已發佈映像'),
      detail: build ? (commit ? L(`Commit ${commit}`, `提交 ${commit}`) : '') : L(`Tag ${value('tag') || 'latest'}`, `標籤 ${value('tag') || 'latest'}`),
    });
    if (name) stops.push({ icon: 'database', label: L('Keeps data in', '資料存放喺'), value: `${name}-data`, detail: L('Survives updates', '更新後仍然保留'), step: 'create' });
  }
  const server = value('sshHost');
  stops.push({
    icon: local ? 'deployed_code' : 'lan', label: L('Runs on', '執行位置'), step: 'create',
    value: server || plugin.title,
    detail: field('imageSource') ? L('Restarts with Docker', '隨 Docker 重新啟動') : '',
  });
  const port = value('webPort') || suggested.webPort;
  const reach = value('reach');
  let address = L('An address found after it starts', '啟動後先搵到嘅位址');
  if (port && reach) {
    if (reach === 'local') address = local ? `http://127.0.0.1:${port}` : L('Through an ssh tunnel', '經 ssh 通道');
    else address = `http://${server || ctx.lan()[0]?.address || '127.0.0.1'}:${port}`;
  }
  stops.push({
    icon: 'link', label: L('You open', '開啟位址'), value: address, step: 'address', pending: true,
    detail: reach === 'local' ? L('Only the computer that runs it', '只限執行嗰部電腦') : reach === 'lan' ? L('Devices on the same network', '同一網絡嘅裝置') : '',
  });
  return { stops, suggested };
}
