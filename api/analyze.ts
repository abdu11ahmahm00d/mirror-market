import "./resolve.mjs";

const { createApp } = await import("../04_BUILD/server/app");
const { PORT } = await import("../04_BUILD/server/config");

export default createApp(PORT);
