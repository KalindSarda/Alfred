// The web build is Vite, which can import a file as text. The tests use that to read the stylesheet and the web source.
declare module "*?raw" {
  const content: string;
  export default content;
}
interface ImportMeta {
  glob(pattern: string | string[], options: { query: "?raw"; import: "default"; eager: true }): Record<string, string>;
}
