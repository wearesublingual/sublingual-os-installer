// Herdr Dev's list of decks, opened by the + beside "Thinking spaces".
// Type to filter, ↑/↓ to move, Return to open, Esc to close. In the style of
// Herdr's own "Go to…" (⌘P). props: { decks: [{ path, name, open }] }

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { props, closeOverlay, theme } from "herdr";
import { openDeck, ROW, ROWS } from "./dev.js";

export default class SosDevDecks extends View {
  init(_props, cx) {
    this.at = 0;
    this.filter = "";
    this.scroll = ScrollHandle.new();
    this.handle = cx.focus_handle();
    this.input = InputState.new({ placeholder: "Open a deck…" });
    this.input.on("change", (_e, cx) => {
      this.filter = this.input.value();
      this.at = 0;
      this.scroll.scroll_to_item(0);
      cx.notify();
    });
    this.input.on("submit", () => this.choose(this.decks()[this.at]));
    this.input.focus();
  }

  // Every word typed must be in the name: "os de" finds os-deck.
  decks() {
    const words = this.filter.toLowerCase().split(/\s+/).filter(Boolean);
    return ((props() && props().decks) || []).filter((d) => words.every((w) => d.name.toLowerCase().includes(w)));
  }

  close() { closeOverlay(props() && props().overlay); }

  choose(deck) {
    if (!deck) return;
    this.close();
    openDeck(deck.path);
  }

  render(_cx) {
    const t = theme();
    const decks = this.decks();
    const row = (d, i) => h_flex().id(`deck-${d.name}`).h(ROW).px(10).gap(8).rounded(7).items_center().flex_none().cursor_pointer()
      .when(i === this.at, (el) => el.bg(t.selected)).hover((s) => s.bg(t.hover))
      .on_click(() => this.choose(d))
      .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(d.name))
      .when(d.open, (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child("open")));
    return v_flex().id("sos-dev-decks").track_focus(this.handle).size_full().min_h(0).p(8).gap(8).bg(t.popover).text_size(13)
      .on_key_down((e, cx) => {
        if (e.key === "escape") this.close();
        else if (e.key === "down" && decks.length) this.at = (this.at + 1) % decks.length;
        else if (e.key === "up" && decks.length) this.at = (this.at + decks.length - 1) % decks.length;
        else return;
        this.scroll.scroll_to_item(this.at);
        cx.stop_propagation();
        cx.notify();
      })
      .child(h_flex().h(34).flex_none().px(10).gap(8).items_center().rounded(8).border_1().border_color(t.accent).bg(t.background)
        .child(svg("mods/workspace-chrome/search.svg").size(14).flex_none().text_color(t.dim))
        .child(Input.new(this.input).flex_1().h_full().text_size(13).text_color(t.foreground)))
      .child(decks.length
        ? v_flex().id("sos-dev-deck-list").h(ROW * Math.min(ROWS, decks.length)).flex_none().overflow_y_scrollbar().mode("hover").track_scroll(this.scroll).children(decks.map(row))
        : div().px(10).py(8).text_color(t.dim).child("No deck by that name"));
  }
}
