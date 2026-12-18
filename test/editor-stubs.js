// Minimal stand-ins for HA's ha-form / ha-switch so the editor can be rendered and driven in tests.
import { LitElement, html, css, nothing } from "lit";

const name = (hass, id) => hass?.states?.[id]?.attributes?.friendly_name || id;

class HaSwitch extends LitElement {
  static properties = { checked: { type: Boolean } };
  static styles = css`:host{display:inline-flex;cursor:pointer}.t{width:36px;height:14px;border-radius:7px;background:#9e9e9e;position:relative;margin:8px 4px}
  .k{position:absolute;top:-3px;left:-2px;width:20px;height:20px;border-radius:50%;background:#fafafa;box-shadow:0 1px 3px rgba(0,0,0,.4);transition:left .1s}
  :host([checked]) .t{background:rgba(3,169,244,.5)} :host([checked]) .k{left:18px;background:#03a9f4}`;
  render() { return html`<div class="t" @click=${this._c}><div class="k"></div></div>`; }
  updated() { this.toggleAttribute("checked", !!this.checked); }
  _c(e) { e.stopPropagation(); this.checked = !this.checked; this.dispatchEvent(new Event("change", { bubbles: true, composed: true })); }
}
customElements.define("ha-switch", HaSwitch);

class HaForm extends LitElement {
  static properties = { hass: {}, data: {}, schema: {}, computeLabel: {}, computeHelper: {} };
  static styles = css`
    :host{display:block}
    .f{margin:8px 0}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:0 12px}
    .box{position:relative;border:1px solid var(--divider-color,#bbb);border-radius:6px;padding:14px 10px 6px;min-height:22px;background:var(--card-background-color)}
    .box label{position:absolute;top:2px;left:10px;font-size:11px;color:var(--secondary-text-color,#666)}
    .box input,.box select{all:unset;width:100%;font-size:15px;color:var(--primary-text-color)}
    .helper{font-size:12px;color:var(--secondary-text-color,#666);margin:3px 10px 0}
    .bool{display:flex;align-items:center;gap:8px;min-height:40px;font-size:14px}
    .chips{display:flex;flex-wrap:wrap;gap:6px}
    .chip{display:inline-flex;align-items:center;gap:4px;background:rgba(127,127,127,.18);border-radius:14px;padding:2px 10px;font-size:13px}
    .ph{color:var(--secondary-text-color,#888);font-size:14px}
    .ent{display:flex;align-items:center;gap:8px;font-size:14px}
    .ent small{color:var(--secondary-text-color,#888)}
    .sl{display:flex;align-items:center;gap:10px;font-size:14px}.sl input{flex:1}
    ha-icon{--mdc-icon-size:20px}
  `;
  _emit(key, val) {
    this.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { ...this.data, [key]: val } }, bubbles: true, composed: true }));
  }
  _item(s) {
    if (s.type === "grid") return html`<div class="grid">${s.schema.map((x) => this._item(x))}</div>`;
    const label = this.computeLabel ? this.computeLabel(s) : s.name;
    const helper = this.computeHelper ? this.computeHelper(s) : undefined;
    const v = this.data?.[s.name];
    const sel = s.selector || {};
    const key = Object.keys(sel)[0];
    const o = sel[key] || {};
    let body;
    if (key === "boolean") {
      return html`<div class="f"><div class="bool"><ha-switch .checked=${!!v} @change=${(e) => this._emit(s.name, e.target.checked)}></ha-switch>${label}</div>${helper ? html`<div class="helper">${helper}</div>` : nothing}</div>`;
    }
    if (key === "number" && o.mode === "slider") {
      return html`<div class="f"><div class="ph">${label}</div><div class="sl"><input type="range" min=${o.min} max=${o.max} step=${o.step} .value=${String(v ?? "")} @change=${(e) => this._emit(s.name, Number(e.target.value))}><span>${v} ${o.unit_of_measurement || ""}</span></div>${helper ? html`<div class="helper">${helper}</div>` : nothing}</div>`;
    }
    if (key === "select") {
      body = html`<select @change=${(e) => this._emit(s.name, e.target.value)}>${o.options.map((op) => html`<option value=${op.value} ?selected=${op.value === v}>${op.label}</option>`)}</select>`;
    } else if (key === "entity" && o.multiple) {
      body = html`<div class="chips">${(v || []).map((id) => html`<span class="chip">${name(this.hass, id)}</span>`)}<span class="ph">+ Entität</span></div>`;
    } else if (key === "entity") {
      body = v ? html`<div class="ent">${name(this.hass, v)} <small>${v}</small></div>` : html`<span class="ph">Entität auswählen</span>`;
    } else if (key === "area" || key === "floor") {
      const reg = key === "area" ? this.hass.areas : this.hass.floors;
      body = html`<div class="chips">${(v || []).map((id) => html`<span class="chip">${reg[id]?.name || id}</span>`)}<span class="ph">+ ${key === "area" ? "Bereich" : "Etage"}</span></div>`;
    } else if (key === "ui_action") {
      body = v ? html`<span>${v.action}${v.navigation_path ? " → " + v.navigation_path : ""}</span>` : html`<span class="ph">Standard</span>`;
    } else if (key === "icon") {
      body = html`<div class="ent"><ha-icon .icon=${v || o.placeholder || "mdi:help"} style=${v ? "" : "opacity:.4"}></ha-icon><input .value=${v || ""} placeholder=${o.placeholder || ""} @change=${(e) => this._emit(s.name, e.target.value)}></div>`;
    } else {
      body = html`<input .value=${v ?? ""} @change=${(e) => this._emit(s.name, e.target.value)}>`;
    }
    return html`<div class="f"><div class="box"><label>${label}</label>${body}</div>${helper ? html`<div class="helper">${helper}</div>` : nothing}</div>`;
  }
  render() { return html`${(this.schema || []).map((s) => this._item(s))}`; }
}
customElements.define("ha-form", HaForm);
