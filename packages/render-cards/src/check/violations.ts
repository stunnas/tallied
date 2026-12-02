// What the card check reports. A violation names the rule and the line, never the text that broke it: a card can hold
// outside text (repo names, user templates), and a run's log can be public.

export type CardRule =
  | "size"
  | "element-count"
  | "nesting"
  | "xml-syntax"
  | "xml-comment"
  | "xml-cdata"
  | "xml-processing-instruction"
  | "xml-doctype"
  | "xml-entity"
  | "xml-character"
  | "namespace"
  | "xml-attribute"
  | "element"
  | "attribute"
  | "attribute-value"
  | "text-outside-text"
  | "duplicate-id"
  | "reference"
  | "animation-target"
  | "animation-timing"
  | "css-syntax"
  | "css-comment"
  | "css-at-rule"
  | "css-selector"
  | "css-property"
  | "css-value"
  | "css-function"
  | "css-url"
  | "font-source"
  | "rewrite";

export interface CardViolation {
  readonly rule: CardRule;
  /**
   * The line in the card as given of the element or attribute that broke the rule (for CSS, the `<style>` element or
   * `style` attribute holding it); 1 for user CSS checked on its own; 0 when the rule is about the whole card.
   */
  readonly line: number;
}

/** Thrown by the readers when input can't be read the one way; the check turns it into a violation. */
export class CardSyntaxError extends Error {
  readonly rule: CardRule;
  readonly line: number;

  constructor(rule: CardRule, line: number) {
    super(rule);
    this.rule = rule;
    this.line = line;
  }
}
