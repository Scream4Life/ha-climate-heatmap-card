import * as mdi from "@mdi/js";
const toKey = (n) => "mdi" + n.replace(/^mdi:/, "").split("-").map((p) => p[0].toUpperCase() + p.slice(1)).join("");
const svg = (name) => { const p = mdi[toKey(name || "mdi:help")] || mdi.mdiHelpCircleOutline; return `<svg viewBox="0 0 24 24" style="width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);fill:currentColor;display:block"><path d="${p}"/></svg>`; };
class HaIcon extends HTMLElement { set icon(v){ this._i=v; this.innerHTML=svg(v);} get icon(){return this._i;} connectedCallback(){ this.style.display="inline-flex"; } }
customElements.define("ha-icon", HaIcon);
const DEF={fan:"mdi:fan",binary_sensor:"mdi:checkbox-blank-circle-outline",sensor:"mdi:eye",switch:"mdi:toggle-switch"};
class HaStateIcon extends HTMLElement { set stateObj(s){ const d=s.entity_id.split(".")[0]; this.innerHTML=svg(s.attributes.icon||DEF[d]||"mdi:bookmark"); } set hass(h){} connectedCallback(){ this.style.display="inline-flex"; } }
customElements.define("ha-state-icon", HaStateIcon);
class HaCard extends HTMLElement { constructor(){super(); this.attachShadow({mode:"open"}).innerHTML='<style>:host{display:block;background:var(--ha-card-background,#fff);border-radius:12px;box-shadow:0 2px 4px rgba(0,0,0,.15)}</style><slot></slot>';}}
customElements.define("ha-card", HaCard);
