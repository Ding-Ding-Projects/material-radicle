// A new Windows test machine for VMware: choose the system and media, press once, and it is made
// and left off.
import { TemplateResult } from 'lit';
import { html } from '../../words';
import { tp } from '../../i18n';
import { btn, textField } from '../../c';
import { redraw } from '../../load';
import { pathField } from '../../pathfield';
import { note, panel, seg } from './parts';

type Act = <T>(what: string, request: object, done: (value: T) => string) => Promise<void>;

const form = { name: 'test-windows', system: 'win11', account: 'tester', cores: '4', memoryGb: '8', diskGb: '80', from: 'link', link: '', path: '', sha256: '' };
const set = (key: keyof typeof form) => (v: string) => { form[key] = v; redraw(); };

export function newTestMachine(act: Act, busy: boolean): TemplateResult {
  const source = form.from === 'link' ? form.link.trim() : form.path.trim();
  const ready = !!form.name.trim() && !!source && /^[0-9a-f]{64}$/i.test(form.sha256.trim()) && (form.system !== 'win11' || !!form.account.trim());
  const make = () => void act<{ path: string }>(tp('Checking the media and making the machine. A download takes a long time.', '驗緊安裝檔同整緊部機。下載要好耐。'),
    { op: 'vm-create', name: form.name, system: form.system, account: form.account, cores: Number(form.cores), memoryGb: Number(form.memoryGb), diskGb: Number(form.diskGb), link: form.from === 'link' ? form.link.trim() : '', path: form.from === 'file' ? form.path.trim() : '', sha256: form.sha256 },
    () => tp(`${form.name} is made and left off. Press "Open its screen", then press a key to start from the disc.`, `${form.name} 整好喇，未開機。撳「開機睇畫面」，跟住撳任何掣由光碟開機。`));
  return panel(tp('New test machine', '新測試機'), html`<div class="t-pad t-stack">
    ${textField(tp('Name', '名'), form.name, set('name'))}
    ${seg(tp('System', '系統'), form.system, [['win11', 'Windows 11'], ['server2025', 'Windows Server 2025']], set('system'))}
    ${form.system === 'win11'
      ? textField(tp('Account name in the machine', '部機入面嘅帳戶名'), form.account, set('account'), { supporting: tp('The account has no password. Set one inside the machine if you want it.', '個帳戶冇密碼，想要就喺部機入面自己設。') })
      : html`<p class="muted">${tp('The server asks you to choose its Administrator password inside the machine.', '伺服器會喺部機入面叫你自己設 Administrator 密碼。')}</p>`}
    <div class="m-three">${textField(tp('Cores', '核心'), form.cores, set('cores'), { type: 'number' })}${textField(tp('Memory in GB', '記憶體（GB）'), form.memoryGb, set('memoryGb'), { type: 'number' })}${textField(tp('Disk in GB', '磁碟（GB）'), form.diskGb, set('diskGb'), { type: 'number' })}</div>
    ${seg(tp('Installation media', '安裝檔'), form.from, [['link', tp('Download from Microsoft', '由 Microsoft 下載')], ['file', tp('A file I have', '我有檔案')]], set('from'))}
    ${form.from === 'link'
      ? textField(tp('Download link from microsoft.com', 'microsoft.com 嘅下載連結'), form.link, set('link'), { type: 'url' })
      : pathField({ id: 'vm-media', label: tp('ISO file', 'ISO 檔'), value: form.path, kind: 'file', extensions: ['.iso'], onChange: set('path'), update: redraw })}
    ${textField(tp('SHA-256 from Microsoft’s page', 'Microsoft 頁面嘅 SHA-256'), form.sha256, set('sha256'), { supporting: tp('The file is used only when it matches.', '啱晒先會用個檔案。') })}
    ${note('plain', tp('Setup erases the new virtual disk only. You read and accept the Windows licence yourself inside the machine. Windows 11 is told not to require a security chip, because this test machine has none. Nothing is started until you press.', '安裝程式淨係清新嘅虛擬磁碟。Windows 授權條款要你喺部機入面自己睇、自己接受。部測試機冇安全晶片，所以叫 Windows 11 唔好要求。你唔撳就乜都唔會開。'))}
    <div class="row">${btn(tp('Make the machine', '整部機'), make, { important: true, kind: 'filled', icon: 'add', disabled: busy || !ready })}</div></div>`);
}
