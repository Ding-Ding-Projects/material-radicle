// The AWS bill, shown on the plan and again in the question before anything is created.
import { html, nothing } from 'lit';
import { tr, tx, open } from './common.mjs';

const usd = (amount) => `US$${amount.toFixed(2)}`;

export function billTable(bill) {
  if (!bill) return nothing;
  return html`<div class="bill">
    <dl class="facts"><dt>${tr('billAccount')}</dt><dd>${bill.account}</dd><dt>${tr('billRegion')}</dt><dd>${tx(bill.place)} (${bill.region})</dd></dl>
    <table><caption class="sr">${tr('billCaption')}</caption>
      <thead><tr><th scope="col">${tr('billItem')}</th><th scope="col" class="amount">${tr('billMonth')}</th></tr></thead>
      <tbody>${bill.rows.map((row) => html`<tr>
        <th scope="row"><strong>${tx(row.name)}</strong><span class="muted block">${tx(row.detail)}</span>
          <a href=${row.url} aria-label=${`${tr('billSee')}: ${tx(row.name)}`} @click=${(e) => { e.preventDefault(); open(row.url); }}>${tr('billSee')}</a></th>
        <td class="amount">${row.amount === null ? html`<span class="muted">${tr('billUnknown')}</span>` : usd(row.amount)}</td></tr>`)}</tbody>
      <tfoot><tr><th scope="row">${tr('billTotal')}</th><td class="amount">${bill.total === null ? tr('billUnknown') : usd(bill.total)}</td></tr></tfoot>
    </table>
    <p class="muted">${tr('billNote', bill.readOn)}</p></div>`;
}
