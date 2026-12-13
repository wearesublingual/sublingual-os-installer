// Sublingual OS right-click menus. Opened as a popup with
// props { tab: "pane" | "tab" | "space", target }: the layout's terminal_menu
// (pane), our tab bar (tab), our spaces list (space). Modelled on Herdr's menu mod (0.1.21), with only
// what an operator needs: no splits, no right-click routing, no plain shells,
// no worktrees.
// ↑/↓ move, Return runs, Esc closes. An item is [label, command, args, icon, shortcut].

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, theme, appHome, shared, setShared, spaces } from "herdr";

const RUNNER = () => `${appHome()}/mods/sublingual-os/session`;
const ICON = (name) => `mods/workspace-chrome/${name}.svg`;
// Herdr's space colours (its sidebar's palette), stored in shared space.colors.
const COLORS = [["ansi6", "Cyan"], ["ansi3", "Yellow"], ["ansi4", "Blue"], ["ansi5", "Magenta"], ["ansi2", "Green"], ["ansi1", "Red"]];

function setColor(id, token) {
  if (spaces().some((s) => s.id === id)) setShared("space.colors", { ...(shared("space.colors") || {}), [id]: token });
}

function items(p) {
  const tg = (p && p.target) || {};
  switch (p && p.tab) {
    case "pane":
      return [
        ["Rename", "pane.rename", { pane: tg.pane }, ICON("square-pen")],
        ["Zoom", "pane.zoom", { pane: tg.pane }, "mods/pane/zoom.svg"],
        ["Close", "pane.close", { pane: tg.pane }, ICON("x")],
      ];
    case "tab":
      return [
        ["Rename", "tab.rename", { id: tg.id }, ICON("square-pen")],
        ["New session", "tab.new", { space: tg.space, argv: [RUNNER()] }, ICON("plus"), "⌘T"],
        ["Close", "tab.close", { id: tg.id }, ICON("x")],
      ];
    case "space":
      return [
        ["Rename", "space.rename", { id: tg.id }, ICON("square-pen")],
        ...COLORS.map(([token, name]) => [name, "color", { id: tg.id, token }, null]),
        ["Close", "space.close", { id: tg.id }, ICON("x")],
      ];
    default:
      return [];
  }
}

export default class SosMenu extends View {
  init(_props, cx) {
    this.at = 0;
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  choose(i) {
    const it = items(props())[i];
    if (!it) return;
    closeOverlay(props() && props().overlay);
    if (it[1] === "color") setColor(it[2].id, it[2].token);
    else run(it[1], it[2]);
  }

  render(_cx) {
    const t = theme();
    const list = items(props());
    return v_flex().id("sos-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "down") this.at = (this.at + 1) % list.length;
        else if (e.key === "up") this.at = (this.at + list.length - 1) % list.length;
        else if (e.key === "enter") this.choose(this.at);
        else if (e.key === "escape") closeOverlay(props().overlay);
        else return;
        cx.notify();
      })
      .children(list.map((it, i) => v_flex()
        .when(it[1].endsWith(".close"), (el) => el.child(div().mx(7).my(4).h(1).bg(t.border)))
        .child(h_flex().id(`sos-mi-${i}`).h(31).px(8).gap(9).rounded(7).items_center().text_color(t.foreground)
          .when(i === this.at, (el) => el.bg(t.selected))
          .hover((s) => s.bg(t.hover))
          .on_click(() => this.choose(i))
          .child(it[3] ? svg(it[3]).size(14).flex_none().text_color(t.muted)
            : div().size(14).flex_none().flex().items_center().justify_center()
              .child(div().size(9).rounded(5).bg(t[it[2].token]))) // a colour swatch
          .child(div().flex_1().child(it[0]))
          .child(div().text_size(11).text_color(t.dim).child(it[4] || "")))));
  }
}
