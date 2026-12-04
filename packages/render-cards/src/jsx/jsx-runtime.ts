// Tallied's own JSX runtime for cards: TSX compiles to calls to jsx() below (each card file names this module with a
// `@jsxImportSource @tallied/render-cards` pragma), which build a plain tree; render.ts turns the tree into an SVG
// string. It builds strings only: no DOM, no state, no events. It's the whole of what cards need from a JSX library,
// so they carry no framework.

import type { ELEMENT_NAMES } from "../check/allow.ts";

/** What can stand in a card's tree. Booleans, null and undefined render as nothing, so `cond && <x/>` works. */
export type Child = CardNode | Css | string | number | boolean | null | undefined | readonly Child[];

/** CSS for a `<style>` element (render.ts's css()), written out as escaped text. */
export interface Css {
  readonly css: string;
}

/** An element or a component call, as JSX builds it. */
export interface CardNode {
  readonly type: string | Component<never>;
  readonly props: Readonly<Record<string, unknown>> & { readonly children?: Child };
}

/** A function from props to a tree; it runs when the card renders. */
export type Component<P> = (props: P) => Child;

/** `<>…</>`: its children, with no element around them. */
export function Fragment(props: { readonly children?: Child }): Child {
  return props.children;
}

export function jsx(type: CardNode["type"], props: CardNode["props"]): CardNode {
  return { type, props };
}
export { jsx as jsxDEV, jsx as jsxs };

/** An attribute value: numbers are written as they are, strings are escaped, and false, null or undefined leaves it out. */
type Value = string | number | boolean | null | undefined;

/** The elements the card check allows (check/allow.ts → ELEMENT_NAMES). */
export type SvgElement = (typeof ELEMENT_NAMES)[number];

type Attributes = { readonly children?: Child; readonly [name: string]: Value | Child };

export namespace JSX {
  export type Element = CardNode;
  /** What may stand in a tag: an element the check allows, or a component returning any child, not only an element. */
  // biome-ignore lint/suspicious/noExplicitAny: a component's props are checked at its own call, as TypeScript does.
  export type ElementType = SvgElement | ((props: any) => Child);
  export interface ElementChildrenAttribute {
    // biome-ignore lint/complexity/noBannedTypes: TypeScript reads the children prop's name from this empty type.
    children: {};
  }
  export interface IntrinsicAttributes {
    readonly key?: string | number;
  }
  /**
   * Every element the card check allows takes any attribute here, and `<style>` takes only CSS or text. As it builds,
   * render.ts refuses event handlers, malformed attribute names and an `href` or `xlink:href` outside the card; the
   * card check refuses the rest.
   */
  export type IntrinsicElements = Record<Exclude<SvgElement, "style">, Attributes> & {
    readonly style: { readonly children?: Css | string };
  };
}
