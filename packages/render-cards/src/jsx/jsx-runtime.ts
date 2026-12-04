// Tallied's own JSX runtime for cards: TSX compiles to calls to jsx() below (tsconfig's jsxImportSource), which build
// a plain tree; render.ts turns the tree into an SVG string. It builds strings only: no DOM, no state, no events. It's
// the whole of what cards need from a JSX library, so they carry no framework.

/** What can stand in a card's tree. Booleans, null and undefined render as nothing, so `cond && <x/>` works. */
export type Child = Node | Css | string | number | boolean | null | undefined | readonly Child[];

/** CSS for a `<style>` element (render.ts's css()), written out as escaped text. */
export interface Css {
  readonly css: string;
}

/** An element or a component call, as JSX builds it. */
export interface Node {
  readonly type: string | Component<never>;
  readonly props: Readonly<Record<string, unknown>> & { readonly children?: Child };
}

/** A function from props to a tree; it runs when the card renders. */
export type Component<P> = (props: P) => Child;

/** `<>…</>`: its children, with no element around them. */
export function Fragment(props: { readonly children?: Child }): Child {
  return props.children;
}

export function jsx(type: Node["type"], props: Node["props"]): Node {
  return { type, props };
}
export { jsx as jsxDEV, jsx as jsxs };

/** An attribute value: numbers are written as they are, strings are escaped, and false, null or undefined leaves it out. */
type Value = string | number | boolean | null | undefined;
/** The elements the card check allows (check/allow.ts → ELEMENTS); a test keeps the two lists the same. */
export const SVG_ELEMENTS = [
  "svg",
  "g",
  "defs",
  "title",
  "desc",
  "style",
  "symbol",
  "use",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "path",
  "text",
  "tspan",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
  "pattern",
  "filter",
  "feBlend",
  "feColorMatrix",
  "feComposite",
  "feDropShadow",
  "feFlood",
  "feGaussianBlur",
  "feMerge",
  "feMergeNode",
  "feOffset",
  "animate",
  "animateTransform",
  "set",
] as const;
export type SvgElement = (typeof SVG_ELEMENTS)[number];

export namespace JSX {
  export type Element = Node;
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
  /** Every SVG element the card check allows takes any attribute; render.ts refuses the ones a card can't have. */
  export type IntrinsicElements = Record<
    SvgElement,
    { readonly children?: Child; readonly [name: string]: Value | Child }
  >;
}
