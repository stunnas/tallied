import { describe, expect, test } from "bun:test";
import { ELEMENTS } from "../check/allow.ts";
import { type Child, Fragment, SVG_ELEMENTS } from "./jsx-runtime.ts";
import { css, renderSvg, round } from "./render.ts";

describe("rendering a tree", () => {
  test("the runtime's elements are exactly the card check's", () => {
    expect([...SVG_ELEMENTS].sort()).toEqual([...ELEMENTS].sort() as (typeof SVG_ELEMENTS)[number][]);
  });

  test("escapes text and attribute values, so outside text stays text", () => {
    const name = `<script>alert("x")</script> & 'y'`;
    expect(renderSvg(<text aria-label={name}>{name}</text>)).toBe(
      `<text aria-label="&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &apos;y&apos;">&lt;script&gt;alert("x")&lt;/script&gt; &amp; 'y'</text>`,
    );
  });

  test("writes numbers to three decimals, and leaves out false, null and undefined", () => {
    expect(renderSvg(<rect x={1.23456} y={-0.0001} width={2} height={null} rx={undefined} />)).toBe(
      `<rect x="1.235" y="0" width="2"/>`,
    );
    expect(round(10)).toBe("10");
    expect(
      renderSvg(
        <g>
          {false}
          {null}
          {undefined}
          {true}
        </g>,
      ),
    ).toBe("<g/>");
  });

  test("runs components and fragments, and flattens arrays", () => {
    const Label = (props: { readonly text: string }) => <tspan>{props.text}</tspan>;
    const tree: Child = (
      <>
        <text>
          {["a", "b"].map((t) => (
            <Label text={t} />
          ))}
        </text>
        <Fragment>
          <g />
          <g />
        </Fragment>
      </>
    );
    expect(renderSvg(tree)).toBe("<text><tspan>a</tspan><tspan>b</tspan></text><g/><g/>");
  });

  test("puts CSS only inside <style>, escaped", () => {
    expect(renderSvg(<style>{css("a>b{fill:#000}")}</style>)).toBe("<style>a&gt;b{fill:#000}</style>");
    expect(() => renderSvg(<g>{css("x")}</g>)).toThrow("only be a child of <style>");
  });

  test("refuses what the card check would refuse, where it's built", () => {
    const element = { type: "script", props: {} };
    expect(() => renderSvg(element)).toThrow("<script> isn't an element a card may hold");
    expect(() => renderSvg(<rect onload="x" />)).toThrow("event handler");
    expect(() => renderSvg(<use href="https://example.com/a.svg#x" />)).toThrow("same card");
    expect(renderSvg(<use href="#x" />)).toBe(`<use href="#x"/>`);
    expect(() => renderSvg(<rect {...{ 'x"y': 1 }} />)).toThrow("isn't an attribute name");
    expect(() => renderSvg(<rect x={Number.NaN} />)).toThrow("finite number");
    expect(() => renderSvg(<rect x={{} as unknown as string} />)).toThrow("string or a number");
    expect(() => renderSvg({ nope: 1 } as unknown as Child)).toThrow("holds only elements");
  });
});
