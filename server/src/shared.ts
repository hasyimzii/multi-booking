// The server imports the shared package through a relative path on purpose.
// On Vercel, the `@mb/shared` workspace symlink is not carried into the function
// bundle ("Cannot find module '@mb/shared'"), but relative imports are traced.
export * from "../../shared/src/index";
