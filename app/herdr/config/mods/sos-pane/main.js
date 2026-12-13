// Sublingual OS pane header: across the top of each tab.
//   [mark] Sublingual OS  ~/decks/<deck>        working · Needs you · done   [✕ on hover]
// No program name (it's always a Sublingual OS session), no git branch, no
// split or zoom buttons: one pane per tab, and close.
// Modelled on Herdr's sheet-pane (0.1.21); the layout's pane.header points here.

import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, theme, home } from "herdr";

const NAME = "Sublingual OS";
const MARK = "mods/sublingual-os/mark.svg";

// "~/decks/x" for a folder in the home folder.
function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

export default class SosPane extends View {
  init() { this.hovered = false; }

  render() {
    const pane = props() && props().pane;
    const p = panes().find((x) => x.pane === pane);
    if (!p) return div();
    const t = theme();
    const st = p.status;
    return h_flex().id(`sos-pane-${pane}`).size_full().px(14).gap(8).items_center().bg(t.background).text_size(12.5)
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .child(image(MARK).w(14).h(14).flex_none().opacity(p.focused ? 1 : 0.6))
      .child(div().flex_none().font_medium().text_color(p.focused ? t.foreground : t.muted).child(NAME))
      .child(div().flex_1().truncate().text_color(t.dim).child(folder(p.cwd)))
      .when(st === "working", (el) => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
      .when(st === "blocked", (el) => el.child(div().flex_none().px(6).h(18).flex().items_center().rounded(5)
        .bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).child("Needs you")))
      .when(st === "done", (el) => el.child(div().size(7).flex_none().rounded(4).bg(t.done)))
      .when(this.hovered, (el) => el.child(div().id(`sos-close-${pane}`).p(3).rounded(4).text_color(t.dim)
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Close")
        .on_click((_e, cx) => { cx.stop_propagation(); run("pane.close", { pane }); })
        .child(svg("mods/pane/close.svg").size(14))));
  }
}
