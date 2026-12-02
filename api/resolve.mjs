// Registers ts-hooks.mjs before any product module is imported.
// The static import below exists so the file tracer includes the hook module
// in the lambda; the register() call installs it for subsequent imports.
import { register } from "node:module";
import "./ts-hooks.mjs";

register(new URL("./ts-hooks.mjs", import.meta.url));
