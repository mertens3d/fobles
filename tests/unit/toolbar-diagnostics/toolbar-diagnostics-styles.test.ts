import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";
import { compileString } from "sass";

void test("toolbar diagnostics stay below buttons in flow and above visible worker iframes", async () => {
  const { css } = compileString(`
    @use "fobles-flyout";
    @use "../toolbar/diagnostics/toolbar-diagnostics";
    @use "../shared/ui/work-progress/work-progress";
    @use "iframe-workers";
  `, { loadPaths: [fileURLToPath(new URL("../../../src/content/styles/", import.meta.url))] });
  const win = new Window();
  try {
    const style = win.document.createElement("style");
    style.textContent = css;
    win.document.head.append(style);
    const rules = Array.from(style.sheet!.cssRules);
    function declarations(selector: string) {
      const rule = rules.find((entry) => "selectorText" in entry
        && String(entry.selectorText).replaceAll('"', "") === selector.replaceAll('"', ""));
      assert.ok(rule && "style" in rule);
      return (rule as unknown as CSSStyleRule).style;
    }
    const toolbar = declarations(".fobles-toolbar-container");
    const diagnostics = declarations(".fobles-toolbar-diagnostics");
    const workers = declarations(".fobles-worker-iframe-container--visible");
    const hiddenWorkers = declarations(".fobles-worker-iframe-container--hidden");
    assert.equal(hiddenWorkers.getPropertyValue("position"), "fixed");
    assert.equal(hiddenWorkers.getPropertyValue("top"), "0px");
    assert.equal(hiddenWorkers.getPropertyValue("left"), "0px");
    assert.equal(hiddenWorkers.getPropertyValue("width"), "1px");
    assert.equal(hiddenWorkers.getPropertyValue("height"), "1px");
    assert.equal(hiddenWorkers.getPropertyValue("overflow"), "hidden");
    assert.equal(toolbar.getPropertyValue("display"), "grid");
    assert.equal(diagnostics.getPropertyValue("grid-row"), "2");
    assert.equal(diagnostics.getPropertyValue("grid-column"), "2");
    assert.equal(diagnostics.getPropertyValue("contain"), "inline-size");
    assert.equal(diagnostics.getPropertyValue("position"), "relative");
    assert.equal(diagnostics.getPropertyValue("padding"), "");
    assert.equal(diagnostics.getPropertyValue("background"), "");
    const progress = declarations(".fobles-work-progress");
    assert.equal(progress.getPropertyValue("padding"), "5px 8px");
    assert.equal(progress.getPropertyValue("background"), "#f5f8fc");
    assert.equal(progress.getPropertyValue("cursor"), "pointer");
    assert.equal(declarations('.fobles-work-progress[data-mode="background"]').getPropertyValue("background"), "#ffedc7");
    assert.equal(declarations('.fobles-work-progress[data-mode="foreground"]').getPropertyValue("background"), "#ffd2c2");
    assert.equal(declarations(".fobles-work-progress:focus-visible").getPropertyValue("outline-offset"), "2px");
    assert.doesNotMatch(css, /\.fobles-toolbar-diagnostics-summary/);
    assert.doesNotMatch(css, /\[data-position[^}]+> \.fobles-toolbar-diagnostics/);
    assert.ok(Number(toolbar.getPropertyValue("z-index")) > Number(workers.getPropertyValue("z-index")));
  } finally {
    await win.happyDOM.close();
  }
});