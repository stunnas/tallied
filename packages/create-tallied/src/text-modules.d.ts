// The template files template.ts imports as text (Bun's `with { type: "text" }`).
declare module "*.yml" {
  const text: string;
  export default text;
}
